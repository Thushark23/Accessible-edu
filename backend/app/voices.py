"""Install the two pinned Piper voices locally with python -m app.voices."""

import hashlib
from pathlib import Path
from tempfile import NamedTemporaryFile


DIRECTORY = Path(__file__).resolve().parents[1] / "voices"
# Hugging Face repository, immutable revision, file path, model and config SHA-256.
VOICES = {
    "en": (
        "rhasspy/piper-voices",
        "8d2c956a41f53fda9e69322732b123196795ab29",
        "en/en_US/ljspeech/medium/en_US-ljspeech-medium.onnx",
        "6f52a751e2349abe7a76735eb09dc1875298c77ea2342ffd2fef79ff81b87f22",
        "141d612cc0a95ed7efc1ca936b845c2364967f2e9217c5dbfcf69fc4d6c65860",
    ),
    "kn": (
        "micahchoo/piper-kn",
        "c73546cb70012e28f6093a61c71162924398fee1",
        "kn_IN-syspin_male-medium.onnx",
        "bff423259625c0c1182e5b417f68560b6a55f3c4d27557a6abf2fbe51e7e00ee",
        "feaf88702f1f045fdf4bd23606267344afb96141291de8a8118cdef125daf302",
    ),
}


def model_path(language):
    return DIRECTORY / Path(VOICES[language][2]).name


def install(client, url, dest, expected):
    if dest.is_file():
        with dest.open("rb") as existing:
            if hashlib.file_digest(existing, "sha256").hexdigest() == expected:
                return
    print(f"Downloading {dest.name} for offline reading...", flush=True)
    digest = hashlib.sha256()
    with NamedTemporaryFile(dir=DIRECTORY, delete=False) as file:
        temp = Path(file.name)
    try:
        with client.stream("GET", url) as response, temp.open("wb") as output:
            response.raise_for_status()
            for block in response.iter_bytes(65536):
                output.write(block)
                digest.update(block)
        if digest.hexdigest() != expected:
            raise ValueError("Voice download failed verification")
        temp.replace(dest)
    finally:
        temp.unlink(missing_ok=True)


def main():
    import httpx

    DIRECTORY.mkdir(exist_ok=True)
    success = True
    with httpx.Client(follow_redirects=True, timeout=25) as client:
        for language, (repo, revision, path, model, config) in VOICES.items():
            url = f"https://huggingface.co/{repo}/resolve/{revision}/{path}"
            dest = model_path(language)
            try:
                install(client, url + ".json", dest.with_suffix(".onnx.json"), config)
                install(client, url, dest, model)
            except (httpx.HTTPError, OSError, ValueError) as exc:
                print(f"Could not install {language} voice ({type(exc).__name__}).")
                success = False
    return 0 if success else 1


if __name__ == "__main__":
    raise SystemExit(main())
