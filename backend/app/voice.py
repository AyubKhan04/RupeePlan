"""Optional speech services for Indian languages: speech to text and read aloud.

Switched on only when SARVAM_API_KEY is set. Without it the website uses the
browser's own speech features where they exist, and hides the buttons otherwise.
Uses only the Python standard library to call the API.

Limits keep costs predictable: VOICE_PER_IP_PER_DAY per address (default 30) and
VOICE_PER_DAY for the whole site (default 1000). Read-aloud audio is cached in memory.
"""

from __future__ import annotations

import base64
import hashlib
import json
import logging
import os
import threading
import urllib.error
import urllib.request
import uuid
from collections import OrderedDict

from .ai import DailyCounter

log = logging.getLogger("rupeeroute.voice")

STT_URL = "https://api.sarvam.ai/speech-to-text"
TTS_URL = "https://api.sarvam.ai/text-to-speech"
# Our language code -> provider's code. Others fall back to the browser.
SARVAM_LANGS = {
    "en": "en-IN", "hi": "hi-IN", "ta": "ta-IN", "te": "te-IN", "kn": "kn-IN", "ml": "ml-IN",
    "mr": "mr-IN", "bn": "bn-IN", "gu": "gu-IN", "pa": "pa-IN", "or": "od-IN",
}
MAX_AUDIO_BYTES = 2_000_000  # about a minute of compressed speech
MAX_TTS_CHARS = 1500
TIMEOUT = 25


def enabled() -> bool:
    return bool(os.environ.get("SARVAM_API_KEY"))


def make_counter() -> DailyCounter:
    return DailyCounter(
        per_key=int(os.environ.get("VOICE_PER_IP_PER_DAY", "30")),
        total=int(os.environ.get("VOICE_PER_DAY", "1000")),
    )


def _headers(extra: dict | None = None) -> dict:
    h = {"api-subscription-key": os.environ.get("SARVAM_API_KEY", "")}
    h.update(extra or {})
    return h


def _post(req: urllib.request.Request) -> dict | None:
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:  # noqa: S310 (fixed https URL)
            return json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as exc:
        log.warning("Speech service failed: %s", exc)
        return None


def speech_to_text(audio: bytes, content_type: str, lang: str) -> str | None:
    if not enabled() or not audio or len(audio) > MAX_AUDIO_BYTES:
        return None
    boundary = uuid.uuid4().hex
    ext = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/wav": "wav", "audio/mpeg": "mp3", "audio/mp4": "m4a"}.get(
        content_type.split(";")[0].strip(), "webm"
    )
    fields = {"language_code": SARVAM_LANGS.get(lang, "unknown"), "model": os.environ.get("SARVAM_STT_MODEL", "saaras:v4")}
    body = b""
    for k, v in fields.items():
        body += f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    body += (
        f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="speech.{ext}"\r\n'
        f"Content-Type: {content_type.split(';')[0]}\r\n\r\n"
    ).encode() + audio + f"\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(STT_URL, data=body, method="POST",
                                 headers=_headers({"Content-Type": f"multipart/form-data; boundary={boundary}"}))
    out = _post(req)
    text = out.get("transcript") if isinstance(out, dict) else None
    return text.strip()[:5000] if isinstance(text, str) and text.strip() else None


class _Cache:
    def __init__(self, size: int = 200):
        self.size = size
        self._d: OrderedDict[str, bytes] = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: str) -> bytes | None:
        with self._lock:
            if key in self._d:
                self._d.move_to_end(key)
                return self._d[key]
            return None

    def put(self, key: str, value: bytes) -> None:
        with self._lock:
            self._d[key] = value
            self._d.move_to_end(key)
            while len(self._d) > self.size:
                self._d.popitem(last=False)


tts_cache = _Cache()


def cache_key(text: str, lang: str) -> str:
    return hashlib.sha256(f"{lang}\n{text}".encode()).hexdigest()


def text_to_speech(text: str, lang: str) -> bytes | None:
    """WAV audio for the text, or None. Check tts_cache first to avoid paying twice."""
    if not enabled() or lang not in SARVAM_LANGS:
        return None
    payload = {"text": text[:MAX_TTS_CHARS], "language_code": SARVAM_LANGS[lang]}
    model = os.environ.get("SARVAM_TTS_MODEL")
    if model:
        payload["model"] = model
    req = urllib.request.Request(TTS_URL, data=json.dumps(payload).encode(), method="POST",
                                 headers=_headers({"Content-Type": "application/json"}))
    out = _post(req)
    audios = out.get("audios") if isinstance(out, dict) else None
    if not audios or not isinstance(audios[0], str):
        return None
    try:
        return base64.b64decode(audios[0])  # text is under the provider's single-clip limit
    except ValueError:
        return None
