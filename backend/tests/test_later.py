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


# ---------------------------------------------------------------- OTP login and sync

from datetime import datetime, timezone

from app import account


def login_env(monkeypatch):
    monkeypatch.setenv("OTP_DEV_MODE", "1")
    monkeypatch.setenv("COOKIE_SECURE", "0")
    monkeypatch.delenv("SMS_PROVIDER", raising=False)
    for lim in (account.otp_ip_limiter, account.otp_phone_limiter, account.verify_limiter):
        lim._events.clear()


def test_login_off_by_default(store, monkeypatch):
    monkeypatch.delenv("OTP_DEV_MODE", raising=False)
    monkeypatch.delenv("SMS_PROVIDER", raising=False)
    client = TestClient(create_app(store))
    assert client.get("/api/account/status").json() == {"enabled": False, "signed_in": False}
    assert client.post("/api/account/otp", json={"phone": "9876543210"}).status_code == 404


def test_dev_mode_needs_insecure_cookies(monkeypatch):
    monkeypatch.setenv("OTP_DEV_MODE", "1")
    monkeypatch.delenv("SMS_PROVIDER", raising=False)
    monkeypatch.setenv("COOKIE_SECURE", "1")
    assert not account.enabled()
    monkeypatch.setenv("COOKIE_SECURE", "0")
    assert account.enabled()


def test_phone_rules():
    assert account.normalise_phone("+91 98765 43210") == "9876543210"
    assert account.normalise_phone("09876543210") == "9876543210"
    assert account.normalise_phone("1234567890") is None
    assert account.normalise_phone("98765") is None


def sign_in(client, monkeypatch, phone="9876543210"):
    codes = []
    monkeypatch.setattr(account, "send_sms", lambda p, tpl, v: codes.append(v.get("otp")) or True)
    assert client.post("/api/account/otp", json={"phone": phone}).status_code == 200
    return codes[-1]


def test_login_sync_reminder_delete(store, monkeypatch):
    login_env(monkeypatch)
    client = TestClient(create_app(store))
    code = sign_in(client, monkeypatch)
    wrong = "000000" if code != "000000" else "111111"
    assert client.post("/api/account/verify", json={"phone": "9876543210", "code": wrong}).status_code == 400
    res = client.post("/api/account/verify", json={"phone": "+919876543210", "code": code})
    assert res.status_code == 200 and res.json()["phone"].endswith("3210")
    # a code works only once
    assert client.post("/api/account/verify", json={"phone": "9876543210", "code": code}).status_code == 400

    st = client.get("/api/account/status").json()
    assert st["signed_in"] and st["remind_day"] == 0 and st["phone"].endswith("3210")

    plan = {"id": "p1", "name": "Bike", "savedAt": "2026-11-28T10:00:00Z", "answers": {"mode": "invest", "amount": 5000, "years": 5}}
    assert client.put("/api/account/plans", json={"plans": [plan]}).status_code == 200
    assert client.get("/api/account/plans").json()["plans"] == [plan]
    bad = {**plan, "answers": {"pan": "ABCDE1234F"}}
    assert client.put("/api/account/plans", json={"plans": [bad]}).status_code == 422

    assert client.post("/api/account/reminder", json={"day": 5, "phone": "9999999999"}).status_code == 422
    assert client.post("/api/account/reminder", json={"day": 5, "phone": "9876543210"}).status_code == 200
    acc_store = client.app.state.account_store
    sent = []
    monkeypatch.setattr(account, "send_sms", lambda p, tpl, v: sent.append((p, tpl)) or True)
    when = datetime(2026, 12, 5, 6, 0, tzinfo=timezone.utc)  # 11:30 AM in India
    assert account.send_due_reminders(acc_store, when) == 1
    assert account.send_due_reminders(acc_store, when) == 0  # once a month
    assert sent == [("9876543210", "MSG91_REMINDER_TEMPLATE_ID")]
    assert client.post("/api/account/reminder", json={"day": 0}).status_code == 200
    with acc_store._connect() as con:
        assert con.execute("SELECT remind_phone FROM accounts").fetchone()[0] is None  # number not kept

    assert client.delete("/api/account").status_code == 200
    assert client.get("/api/account/status").json()["signed_in"] is False
    with acc_store._connect() as con:
        assert con.execute("SELECT COUNT(*) FROM accounts").fetchone()[0] == 0


def test_code_attempts_are_limited(store, monkeypatch):
    login_env(monkeypatch)
    client = TestClient(create_app(store))
    code = sign_in(client, monkeypatch, "9123456780")
    wrong = "000000" if code != "000000" else "111111"
    for _ in range(account.OTP_TRIES):
        client.post("/api/account/verify", json={"phone": "9123456780", "code": wrong})
    assert client.post("/api/account/verify", json={"phone": "9123456780", "code": code}).status_code == 400


def test_signed_out_cannot_read_plans(store, monkeypatch):
    login_env(monkeypatch)
    client = TestClient(create_app(store))
    assert client.get("/api/account/plans").status_code == 401


# ---------------------------------------------------------------- live travel prices

from app import live_fares
from app.engine import travel as travel_engine
from app.travel_schemas import TripRequest
from app.travel_store import TravelStore


def test_every_place_has_an_airport():
    import json as _json
    from pathlib import Path
    cities = _json.loads((Path(__file__).parent.parent / "data" / "travel.seed.json").read_text())["cities"]
    assert set(cities) <= set(live_fares.AIRPORTS)


def test_travel_date_and_cheapest():
    assert live_fares.travel_date(1, date(2026, 11, 28)) == date(2027, 1, 15)
    assert live_fares.travel_date(12, date(2026, 11, 28)) == date(2026, 12, 15)
    assert live_fares.travel_date(12, date(2026, 12, 10)) == date(2027, 12, 15)
    payload = {"data": {"offers": [{"total_amount": "5400.50", "total_currency": "INR"}, {"total_amount": "4200", "total_currency": "INR"}, {"total_amount": "40", "total_currency": "USD"}]}}
    assert live_fares.cheapest_inr(payload) == 4200
    assert live_fares.cheapest_inr({"data": {"offers": [{"total_amount": "40", "total_currency": "USD"}]}}) is None
    assert live_fares.cheapest_inr({}) is None


def test_live_fare_off_without_key(monkeypatch):
    monkeypatch.delenv("DUFFEL_ACCESS_TOKEN", raising=False)
    assert live_fares.live_fare("chennai", "delhi", 1) is None


def test_trip_uses_live_fare(tmp_path):
    doc = TravelStore(tmp_path / "t.db").current()
    req = TripRequest(origin="chennai", stops=[{"city": "delhi", "days": 3}], people=2, level="comfort", month=1)
    plain = travel_engine.plan_trip(req, doc)
    calls = []

    def fake(frm, to, month):
        calls.append((frm, to, month))
        return {"fare": 2000, "date": "2027-01-15", "source": "Test"}

    live = travel_engine.plan_trip(req, doc, live_fare=fake)
    assert ("chennai", "delhi", 1) in calls and ("delhi", "chennai", 1) in calls
    flight = next(o for o in live["legs"][0]["options"] if o["mode"] == "flight")
    old = next(o for o in plain["legs"][0]["options"] if o["mode"] == "flight")
    assert flight["live"] == {"date": "2027-01-15", "source": "Test"}
    assert flight["air_fare"] == 2000
    assert flight["per_person"] == old["per_person"] - old["air_fare"] + 2000
    # a provider that finds nothing leaves the estimate alone
    none = travel_engine.plan_trip(req, doc, live_fare=lambda *a: None)
    assert none["legs"] == plain["legs"]
