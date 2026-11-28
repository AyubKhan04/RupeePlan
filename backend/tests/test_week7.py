"""Week 7: save for a trip, optional voice services and their limits."""

import base64
import json

import pytest
from fastapi.testclient import TestClient

from app import voice
from app.engine import instruments as ins
from app.engine.travel import save_for_trip
from app.main import create_app


@pytest.fixture()
def client(store, monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    return TestClient(create_app(store))


def test_save_for_trip_rd():
    out = save_for_trip(40_000, 10, 6.25, 2.5)
    assert out["product"] == "bank_rd" and out["monthly"] % 100 == 0
    assert ins.rd_maturity(out["monthly"], 6.25, 10) >= 40_000  # always reaches the goal
    assert ins.rd_maturity(out["monthly"] - 100, 6.25, 10) < 40_000  # and is the smallest such amount
    assert out["interest"] > 0 and out["paid_in"] == out["monthly"] * 10


def test_save_for_trip_short_uses_savings():
    out = save_for_trip(12_000, 3, 6.25, 2.5)
    assert out["product"] == "savings" and out["monthly"] == 4000


def test_save_api(client):
    r = client.post("/api/travel/save", json={"target": 40000, "months": 10})
    assert r.status_code == 200 and r.json()["product"] == "bank_rd"
    assert client.post("/api/travel/save", json={"target": 40000, "months": 0}).status_code == 422


def test_voice_off_without_key(client):
    assert client.get("/api/voice/status").json() == {"stt": False, "tts_langs": []}
    assert client.post("/api/voice/tts", json={"text": "hello", "lang": "ta"}).status_code == 503
    r = client.post("/api/voice/stt", files={"file": ("a.webm", b"123", "audio/webm")}, data={"lang": "ta"})
    assert r.status_code == 503


class FakeResp:
    def __init__(self, payload):
        self.payload = payload

    def read(self):
        return json.dumps(self.payload).encode()

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_tts_and_stt_with_key(store, monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test")
    monkeypatch.setenv("VOICE_PER_IP_PER_DAY", "2")
    seen = []

    def fake_urlopen(req, timeout):
        seen.append(req)
        if req.full_url.endswith("text-to-speech"):
            body = json.loads(req.data)
            assert body["language_code"] == "ta-IN"
            return FakeResp({"audios": [base64.b64encode(b"RIFFwav").decode()]})
        assert b'name="language_code"' in req.data and b"ta-IN" in req.data
        return FakeResp({"transcript": " வணக்கம் "})

    monkeypatch.setattr(voice.urllib.request, "urlopen", fake_urlopen)
    voice.tts_cache._d.clear()
    c = TestClient(create_app(store))
    assert c.get("/api/voice/status").json()["stt"] is True
    r = c.post("/api/voice/tts", json={"text": "வணக்கம்", "lang": "ta"})
    assert r.status_code == 200 and r.content == b"RIFFwav" and r.headers["content-type"] == "audio/wav"
    # Same text again comes from the cache: no new call, no limit used.
    assert c.post("/api/voice/tts", json={"text": "வணக்கம்", "lang": "ta"}).status_code == 200
    assert len(seen) == 1
    assert seen[0].headers["Api-subscription-key"] == "test"

    r = c.post("/api/voice/stt", files={"file": ("a.webm", b"audio-bytes", "audio/webm")}, data={"lang": "ta"})
    assert r.json() == {"text": "வணக்கம்"}
    # Third paid call is over the per-address limit.
    assert c.post("/api/voice/tts", json={"text": "another", "lang": "ta"}).status_code == 429
    # Unsupported language for read aloud.
    assert c.post("/api/voice/tts", json={"text": "x", "lang": "sa"}).status_code == 503


def test_stt_rejects_bad_uploads(store, monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test")
    c = TestClient(create_app(store))
    assert c.post("/api/voice/stt", files={"file": ("a.txt", b"x", "text/plain")}).status_code == 415
    big = b"0" * (voice.MAX_AUDIO_BYTES + 10)
    assert c.post("/api/voice/stt", files={"file": ("a.webm", big, "audio/webm")}).status_code == 413


def test_provider_failure_is_graceful(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "test")

    def boom(req, timeout):
        raise voice.urllib.error.URLError("down")

    monkeypatch.setattr(voice.urllib.request, "urlopen", boom)
    assert voice.text_to_speech("hi", "hi") is None
    assert voice.speech_to_text(b"x", "audio/webm", "hi") is None
