"""Local neural speech, with basic synthesis when a voice pack is missing."""

import ctypes as c
from functools import lru_cache
from io import BytesIO
import logging
import os
from pathlib import Path
import re
import threading
from typing import Literal
import wave

from fastapi import HTTPException
from pydantic import BaseModel, Field

from .voices import model_path

log = logging.getLogger(__name__)


class SpeechRequest(BaseModel):
    text: str = Field(min_length=1, max_length=300)
    language: Literal["en", "kn"]
    speed: float = Field(default=1, ge=0.5, le=2)


# Serialize synthesis to bound CPU and protect eSpeak's process-wide callback.
_lock = threading.Lock()
_callback = c.CFUNCTYPE(c.c_int, c.POINTER(c.c_short), c.c_int, c.c_void_p)

# Pronounce initialisms as letter names without switching out of Kannada.
# Leave pronounceable words such as RAM and LAN to the voice.
_initials = re.compile(r"(?<![A-Za-z])(?:[B-DF-HJ-NP-TV-Z]{2,6}|IP|IT|AI|API|CPU|GPU|UI|USB|UDP|URL|HTML|HTTPS?)(?![A-Za-z])")
_letters = dict(zip(
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    "ಏ ಬಿ ಸಿ ಡಿ ಈ ಎಫ್ ಜಿ ಎಚ್ ಐ ಜೆ ಕೆ ಎಲ್ ಎಮ್ ಎನ್ ಓ ಪಿ ಕ್ಯೂ ಆರ್ ಎಸ್ ಟಿ ಯು ವಿ ಡಬ್ಲ್ಯೂ ಎಕ್ಸ್ ವೈ ಝೆಡ್".split(),
))


def _kannada_initials(text):
    return _initials.sub(lambda match: " ".join(_letters[ch] for ch in match[0]), text)


@lru_cache(maxsize=2)
def _voice(language):
    path = model_path(language)
    if not path.is_file() or not path.with_suffix(".onnx.json").is_file():
        return None
    from piper_tts import PiperVoice

    return PiperVoice.load(path)


def _neural(text, request):
    voice = _voice(request.language)
    if voice is None:
        return None
    from piper_tts import SynthesisConfig

    # Adjust phoneme durations instead of shifting the speaker's pitch.
    settings = SynthesisConfig(
        length_scale=voice.config.length_scale / request.speed,
        sentence_silence=0.16 / request.speed,
        volume=0.92,
    )
    output = BytesIO()
    with wave.open(output, "wb") as wav:
        voice.synthesize_wav(text, wav, syn_config=settings)
        if not wav.getnframes():
            return None
    return output.getvalue()


@lru_cache(maxsize=1)
def _engine():
    import espeakng_loader

    lib = c.CDLL(espeakng_loader.get_library_path())
    lib.espeak_Initialize.argtypes = [c.c_int, c.c_int, c.c_char_p, c.c_int]
    lib.espeak_SetSynthCallback.argtypes = [_callback]
    lib.espeak_SetSynthCallback.restype = None
    lib.espeak_SetVoiceByName.argtypes = [c.c_char_p]
    lib.espeak_SetParameter.argtypes = [c.c_int, c.c_int, c.c_int]
    lib.espeak_Synth.argtypes = [
        c.c_char_p, c.c_size_t, c.c_uint, c.c_int, c.c_uint, c.c_uint,
        c.c_void_p, c.c_void_p,
    ]
    data = os.fsencode(Path(espeakng_loader.get_data_path()).parent)
    # Synchronous callbacks, no sound device on the server, never exit on error.
    hz = lib.espeak_Initialize(2, 0, data, 0x8000)
    if hz <= 0:
        raise RuntimeError("Speech engine initialization failed")
    return lib, hz


def _basic(text, request):
    pcm = bytearray()

    @_callback
    def collect(samples, count, _events):
        if samples and count > 0:
            pcm.extend(c.string_at(samples, count * 2))
        return 0

    lib, hz = _engine()
    if lib.espeak_SetVoiceByName(request.language.encode()):
        raise RuntimeError("Voice unavailable")
    lib.espeak_SetParameter(1, round(165 * request.speed), 0)
    lib.espeak_SetSynthCallback(collect)
    raw = text.encode("utf-8")
    try:
        status = lib.espeak_Synth(raw, len(raw) + 1, 0, 1, 0, 1, None, None)
    finally:
        lib.espeak_SetSynthCallback(_callback())
    if status or not pcm:
        raise RuntimeError("No speech generated")
    output = BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setparams((1, 2, hz, 0, "NONE", ""))
        wav.writeframes(pcm)
    return output.getvalue()


def render(request: SpeechRequest) -> tuple[bytes, str]:
    # Uploaded notes are plain text. Do not accept Piper's raw phoneme markup.
    text = " ".join(request.text.replace("[[", " ").replace("]]", " ").split())
    if not text or any(ord(ch) < 32 for ch in text):
        raise HTTPException(422, "Choose readable text.")
    if request.language == "kn":
        text = _kannada_initials(text)
    with _lock:
        try:
            clip = _neural(text, request)
            if clip:
                return clip, "piper"
        except Exception as exc:
            # ONNX errors can include private text. Only record the error type.
            log.warning("Neural speech unavailable (%s): %s", request.language, type(exc).__name__)
        return _basic(text, request), "espeak"
