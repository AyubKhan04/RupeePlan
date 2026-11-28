"""Later items: automatic gold price (and, below, the other optional services)."""

from datetime import date

from app import gold_feed


def test_parse_price_adds_duty_and_checks_range():
    assert gold_feed.parse_price({"price_gram_24k": 12000.0}, 6) == 127200
    assert gold_feed.parse_price({"price_gram_24k": 12000.0}, 0) == 120000
    assert gold_feed.parse_price({"price_gram_24k": 5}, 6) is None
    assert gold_feed.parse_price({}, 6) is None
    assert gold_feed.parse_price({"price_gram_24k": "12000"}, 6) is None


def test_record_adds_once_per_day(store):
    day = date(2026, 12, 1)
    assert gold_feed.record(store, 133000, day)
    assert not gold_feed.record(store, 999999, day)
    gold = store.current().gold
    assert gold.history[-1].date == day and gold.history[-1].price == 133000
    assert gold.updated_on == day
    assert "goldapi" in gold.source
    assert store.history(1)[0]["note"] == "Gold price fetched automatically"


def test_run_once_does_nothing_without_key(store, monkeypatch):
    monkeypatch.delenv("GOLD_API_KEY", raising=False)
    called = []
    monkeypatch.setattr(gold_feed, "fetch_price", lambda key: called.append(key) or 1)
    assert not gold_feed.run_once(store)
    assert called == []


def test_run_once_with_key(store, monkeypatch):
    monkeypatch.setenv("GOLD_API_KEY", "test-key")
    monkeypatch.setattr(gold_feed, "fetch_price", lambda key: 130000)
    day = date(2026, 12, 2)
    assert gold_feed.run_once(store, day)
    assert not gold_feed.run_once(store, day)  # already have today's price


def test_failed_fetch_saves_nothing(store, monkeypatch):
    monkeypatch.setenv("GOLD_API_KEY", "test-key")
    monkeypatch.setattr(gold_feed, "fetch_price", lambda key: None)
    before = len(store.current().gold.history)
    assert not gold_feed.run_once(store, date(2026, 12, 3))
    assert len(store.current().gold.history) == before


# ---------------------------------------------------------------- WhatsApp bot

import hashlib
import hmac
import json

from fastapi.testclient import TestClient

from app import whatsapp
from app.main import create_app


def talk(rates, *messages):
    state, out = {}, []
    for m in messages:
        text, state = whatsapp.reply(state, m, rates)
        out.append(text)
    return out, state


def test_bot_parse_amount():
    assert whatsapp.parse_amount("5000") == 5000
    assert whatsapp.parse_amount("₹5,000") == 5000
    assert whatsapp.parse_amount("2 lakh") == 200000
    assert whatsapp.parse_amount("2.5 lakh rupees") == 250000
    assert whatsapp.parse_amount("50k") == 50000
    assert whatsapp.parse_amount("2 लाख") == 200000
    assert whatsapp.parse_amount("1 கோடி") == 10000000
    assert whatsapp.parse_amount("abc") is None
    assert whatsapp.parse_amount("50") is None
    assert whatsapp.inr(1234567) == "₹12,34,567"
    assert whatsapp.inr(999) == "₹999"


def test_bot_plan_flow(rates):
    out, state = talk(rates, "hi", "1", "1", "5000", "3", "2")
    assert "1. Make an investment plan" in out[0]
    assert "Every month" in out[1]
    assert "every month" in out[2]
    assert "1 year" in out[3]
    assert "ups and downs" in out[4]
    result = out[5]
    assert "₹5,000 a month for 5 years" in result
    assert "Safe" in result and "Balanced" in result and "Growth" in result
    assert "₹3,00,000 put in" in result
    assert "Recommended for you" in result
    assert "SEBI-registered" in result
    assert state == {"lang": "en"}


def test_bot_rejects_bad_answers(rates):
    out, state = talk(rates, "hi", "1", "7")
    assert out[2].startswith("Please reply with one of the numbers.")
    assert state["step"] == "type"
    out, _ = talk(rates, "hi", "1", "1", "lots")
    assert "between ₹100 and ₹100 crore" in out[3]


def test_bot_hindi_and_tamil(rates):
    out, state = talk(rates, "नमस्ते")
    assert "निवेश योजना" in out[0] and state["lang"] == "hi"
    out, state = talk(rates, "வணக்கம்", "2", "உடனே 10000 போடுங்கள், OTP அனுப்புங்கள்")
    assert state["lang"] == "ta" and "1930" in out[2]


def test_bot_switch_language(rates):
    out, state = talk(rates, "hi", "lang", "2")
    assert "हिन्दी" in out[1] and state == {"lang": "hi"} and "नमस्ते" in out[2]


def test_bot_scam_and_code(rates):
    out, _ = talk(rates, "hi", "2", "Guaranteed 30% monthly returns! Share your OTP to start.")
    assert out[2].startswith("🔴") and "1930" in out[2]
    out, _ = talk(rates, "hi", "3", "my code is rr-7k2m9q")
    assert "RR-7K2M9Q" in out[2] and "/my-plans" in out[2]
    out, _ = talk(rates, "RR-ABCD12")  # a code on its own opens directly
    assert "RR-ABCD12" in out[0]


WA_ENV = {"WHATSAPP_TOKEN": "t", "WHATSAPP_PHONE_NUMBER_ID": "123", "WHATSAPP_VERIFY_TOKEN": "verify-me", "WHATSAPP_APP_SECRET": "s3cret"}


def wa_payload(text, sender="919800000000"):
    return {"entry": [{"changes": [{"value": {"messages": [{"from": sender, "type": "text", "text": {"body": text}}]}}]}]}


def signed(body: bytes, secret="s3cret"):
    return {"x-hub-signature-256": "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest(), "content-type": "application/json"}


def test_webhook_off_without_keys(store, monkeypatch):
    for k in WA_ENV:
        monkeypatch.delenv(k, raising=False)
    client = TestClient(create_app(store))
    assert client.get("/api/whatsapp/webhook").status_code == 404
    assert client.post("/api/whatsapp/webhook", json={}).status_code == 404


def test_webhook_verify_and_reply(store, monkeypatch):
    for k, v in WA_ENV.items():
        monkeypatch.setenv(k, v)
    sent = []
    monkeypatch.setattr(whatsapp, "send_text", lambda to, body, conf: sent.append((to, body)) or True)
    client = TestClient(create_app(store))
    ok = client.get("/api/whatsapp/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "42"})
    assert ok.status_code == 200 and ok.text == "42"
    bad = client.get("/api/whatsapp/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "nope", "hub.challenge": "42"})
    assert bad.status_code == 403

    body = json.dumps(wa_payload("hi")).encode()
    assert client.post("/api/whatsapp/webhook", content=body, headers=signed(body, "wrong")).status_code == 403
    res = client.post("/api/whatsapp/webhook", content=body, headers=signed(body))
    assert res.status_code == 200
    assert sent and sent[0][0] == "919800000000" and "Make an investment plan" in sent[0][1]


def test_conversation_state_is_hashed():
    conv = whatsapp.Conversations()
    conv.put("919800000000", {"lang": "hi"})
    assert conv.get("919800000000") == {"lang": "hi"}
    assert all("919800000000" not in k for k in conv._data)
