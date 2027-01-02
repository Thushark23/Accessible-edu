from array import array
import io
import wave

from app import speech
from .test_flow import c


def test_speech_english_kannada_and_speed():
    def clip(text, language, speed):
        res = c.post("/api/speech", json=dict(text=text, language=language, speed=speed))
        assert res.status_code == 200 and res.headers["content-type"] == "audio/wav"
        assert res.headers["cache-control"] == "no-store"
        if speech.model_path(language).is_file():
            assert res.headers["x-speech-engine"] == "piper"
        with wave.open(io.BytesIO(res.content)) as audio:
            assert audio.getnchannels() == 1 and audio.getsampwidth() == 2
            samples = array("h", audio.readframes(audio.getnframes()))
            assert max(samples) > 100 and min(samples) < -100
            return audio.getnframes() / audio.getframerate()

    english = "A router forwards packets between networks."
    assert clip(english, "en", 1) > clip(english, "en", 2)
    assert clip("ಇದು ಕನ್ನಡದ ಪಾಠ.", "kn", 1) > 0.4
    assert clip("DHCP ಸಾಧನಗಳಿಗೆ IP ವಿಳಾಸವನ್ನು ನೀಡುತ್ತದೆ.", "kn", 1) > 1


def test_kannada_terms():
    assert speech._kannada_initials("DHCP ಮೂಲಕ IP") == "ಡಿ ಎಚ್ ಸಿ ಪಿ ಮೂಲಕ ಐ ಪಿ"
    assert speech._kannada_initials("Router ಮತ್ತು LAN") == "Router ಮತ್ತು LAN"


def test_backup_voice_without_downloads(monkeypatch):
    monkeypatch.setattr(speech, "_voice", lambda _: None)
    for language, text in [("kn", "ಇದು ಕನ್ನಡದ ಪಾಠ."), ("en", "Read the text.")]:
        res = c.post("/api/speech", json=dict(text=text, language=language))
        assert res.status_code == 200
        assert res.headers["x-speech-engine"] == "espeak"
        assert res.content.startswith(b"RIFF") and len(res.content) > 1000


def test_speech_rejects_bad_input():
    for text in ("", "  ", "a" * 301, "a\x01b"):
        assert c.post("/api/speech", json=dict(text=text, language="en")).status_code == 422
    assert c.post("/api/speech", json=dict(text="hello", language="xx")).status_code == 422
