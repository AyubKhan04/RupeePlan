"""Week 5: scam checker, optional AI, plan codes, feedback, usage counts."""

from datetime import date, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import admin, ai
from app.app_store import AppStore, normalise_code
from app.engine import scam
from app.main import create_app

PASSWORD = "correct-horse-battery-staple"


@pytest.fixture()
def client(store, monkeypatch):
    monkeypatch.setenv("ADMIN_PASSWORD", PASSWORD)
    monkeypatch.setenv("COOKIE_SECURE", "0")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    admin.failed_logins.reset()
    return TestClient(create_app(store))


# ---------------------------------------------------------------- rules

@pytest.mark.parametrize(
    "text, flag",
    [
        ("Guaranteed returns of 4% every month, no risk at all!", "guaranteed_returns"),
        ("Invest 10,000 and double your money in 30 days", "doubling"),
        ("Please share the OTP you just received to complete KYC", "otp_pin"),
        ("Pay a registration fee of Rs 999 to get the job", "advance_fee"),
        ("This is CBI officer. You are under digital arrest", "digital_arrest"),
        ("Part time job: like YouTube videos and earn ₹3000 per day", "task_job"),
        ("Congratulations, you have won the KBC lottery", "lottery_prize"),
        ("Your KYC is pending, your account will be blocked. Click this link bit.ly/abc", "kyc_link"),
        ("Earn 3% daily from our fund", "high_return"),
        ("Urgent! Limited slots, act now", "urgency"),
        ("Don't tell anyone about this scheme", "secrecy"),
        ("Join our crypto USDT trading bot", "crypto_forex"),
        ("Refer 5 friends and earn level income", "referral_mlm"),
        ("Join our Telegram group for intraday tips", "tips_group"),
        ("Download this app: offer.apk", "unknown_app"),
        ("Send money to rahul99@ybl to confirm", "pay_personal"),
        # Hindi
        ("सिर्फ 30 दिन में पैसा दोगुना करें, गारंटी के साथ", "doubling"),
        ("अपना ओटीपी बताएं", "otp_pin"),
        ("आप डिजिटल अरेस्ट में हैं", "digital_arrest"),
        ("हर महीने 10% रिटर्न", "high_return"),
        ("तुरंत निवेश करें", "urgency"),
        # Tamil
        ("உங்கள் பணம் 40 நாளில் இரட்டிப்பு", "doubling"),
        ("ஓடிபி அனுப்புங்கள்", "otp_pin"),
        ("உத்தரவாத வருமானம்", "guaranteed_returns"),
        ("இன்று மட்டும் சிறப்பு சலுகை", "urgency"),
    ],
)
def test_rule_finds_warning(text, flag):
    assert flag in scam.check_rules(text)["flags"]


def test_ordinary_messages_are_green():
    for text in [
        "Your SBI FD of Rs 50,000 has been renewed at 6.5% per year.",
        "Hi, are we meeting for lunch tomorrow?",
        "Your SIP of Rs 2,000 in an index fund was processed on 5 Nov.",
        "PPF interest rate for this quarter is 7.1% per annum.",
    ]:
        out = scam.check_rules(text)
        assert out["level"] == "green", (text, out)
        assert out["flags"] == []


def test_levels():
    assert scam.level_for([]) == "green"
    assert scam.level_for(["urgency"]) == "yellow"
    assert scam.level_for(["urgency", "secrecy", "crypto_forex"]) == "red"
    assert scam.level_for(["otp_pin"]) == "red"


def test_high_return_maths():
    assert scam.high_return_found("2% per month") == 24
    assert scam.high_return_found("1% daily") == 365
    assert scam.high_return_found("12% per year") is None
    assert scam.high_return_found("36% p.a.") == 36
    out = scam.check_rules("Get 5% monthly returns")
    assert out["promised_yearly_pct"] == 60


def test_most_serious_first():
    out = scam.check_rules("Hurry! Guaranteed returns. Join our telegram group")
    assert out["flags"][0] == "guaranteed_returns"
    assert out["level"] == "red"


def test_word_boundary_avoids_false_alarm():
    assert "digital_arrest" not in scam.check_rules("A trained officer will call you about your FD")["flags"]


# ---------------------------------------------------------------- API + AI

def test_scam_api_without_ai(client):
    r = client.post("/api/scam-check", json={"text": "Double your money in 10 days, guaranteed!", "lang": "en"})
    assert r.status_code == 200
    body = r.json()
    assert body["level"] == "red" and body["ai"] is None and body["ai_available"] is False


def test_scam_api_validates(client):
    assert client.post("/api/scam-check", json={"text": "hi"}).status_code == 422
    assert client.post("/api/scam-check", json={"text": "x" * 5001}).status_code == 422
    assert client.post("/api/scam-check", json={"text": "hello there", "lang": "<script>"}).status_code == 422


def test_ai_can_only_raise(client, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(ai, "scam_opinion", lambda text, lang: {"level": "green", "flags": [], "explanation": "Looks fine"})
    r = client.post("/api/scam-check", json={"text": "Share your UPI PIN to receive money"}).json()
    assert r["level"] == "red"  # rules said red, AI said green: red stays

    monkeypatch.setattr(ai, "scam_opinion", lambda text, lang: {"level": "red", "flags": ["advance_fee"], "explanation": "Fee first"})
    r = client.post("/api/scam-check", json={"text": "Hello, please contact me about an opportunity"}).json()
    assert r["level"] == "red" and "advance_fee" in r["flags"] and r["ai"]["explanation"] == "Fee first"


def test_ai_failure_falls_back(client, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(ai, "scam_opinion", lambda text, lang: None)
    r = client.post("/api/scam-check", json={"text": "Urgent! act now"}).json()
    assert r["level"] == "yellow" and r["ai"] is None


def test_ai_daily_limit(store, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setenv("AI_CHECKS_PER_IP_PER_DAY", "2")
    calls = []
    monkeypatch.setattr(ai, "scam_opinion", lambda text, lang: calls.append(1) or {"level": "yellow", "flags": [], "explanation": ""})
    c = TestClient(create_app(store))
    for i in range(3):
        last = c.post("/api/scam-check", json={"text": f"hello friend number {i}, how are you"}).json()
    assert len(calls) == 2 and last.get("ai_limited") is True
    # The same message again is answered from the cache, without using the limit.
    again = c.post("/api/scam-check", json={"text": "hello friend number 0, how are you"}).json()
    assert len(calls) == 2 and again["ai"] is not None


def test_daily_counter_resets():
    counter = ai.DailyCounter(per_key=1, total=5)
    assert counter.take("a") and not counter.take("a")
    counter._day = date.today() - timedelta(days=1)
    assert counter.take("a")


def test_ai_clean_drops_bad_fields():
    assert ai.clean({"level": "purple"}) is None
    assert ai.clean("nope") is None
    out = ai.clean({"level": "red", "flags": ["otp_pin", "made_up", "otp_pin"], "explanation": " x " * 1000})
    assert out["flags"] == ["otp_pin"] and len(out["explanation"]) <= ai.MAX_EXPLANATION


def test_ai_opinion_uses_sdk(monkeypatch):
    """The SDK call is made with structured output and the reply is parsed."""
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    seen = {}

    class FakeMessages:
        def create(self, **kwargs):
            seen.update(kwargs)
            return SimpleNamespace(
                stop_reason="end_turn",
                content=[SimpleNamespace(type="text", text='{"level":"red","flags":["otp_pin"],"explanation":"Never share OTP."}')],
            )

    monkeypatch.setattr(ai, "_get_client", lambda: SimpleNamespace(messages=FakeMessages()))
    out = ai.scam_opinion("share otp", "ta")
    assert out == {"level": "red", "flags": ["otp_pin"], "explanation": "Never share OTP."}
    assert seen["output_config"]["format"]["type"] == "json_schema"
    assert "Tamil" in seen["messages"][0]["content"]


def test_ai_refusal_is_none(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")

    class FakeMessages:
        def create(self, **kwargs):
            return SimpleNamespace(stop_reason="refusal", content=[])

    monkeypatch.setattr(ai, "_get_client", lambda: SimpleNamespace(messages=FakeMessages()))
    assert ai.scam_opinion("text", "en") is None


# ---------------------------------------------------------------- plan codes

def test_normalise_code():
    assert normalise_code("rr-abc123") == "RR-ABC123"
    assert normalise_code("RR ABC 12O") == "RR-ABC120"
    assert normalise_code("abcd1l") == "RR-ABCD11"
    assert normalise_code("RR-ABC") is None
    assert normalise_code("RR-ABCU12") is None  # U not used


def test_plan_code_round_trip(client):
    answers = {"mode": "invest", "stage": "early", "invest_type": "monthly", "amount": 5000, "years": 5, "risk": 1, "tax": "12to16"}
    r = client.post("/api/plan-codes", json={"data": answers})
    assert r.status_code == 201
    code = r.json()["code"]
    assert code.startswith("RR-") and len(code) == 9
    got = client.get(f"/api/plan-codes/{code.lower()}")
    assert got.status_code == 200 and got.json()["data"] == answers


def test_plan_code_rejects_personal_or_bad_data(client):
    assert client.post("/api/plan-codes", json={"data": {"name": "Ravi"}}).status_code == 422
    assert client.post("/api/plan-codes", json={"data": {"amount": 5}}).status_code == 422
    assert client.get("/api/plan-codes/RR-ZZZZZZ").status_code == 404
    assert client.get("/api/plan-codes/garbage").status_code == 404


def test_plan_code_expiry(tmp_path):
    st = AppStore(tmp_path / "x.db")
    old = date.today() - timedelta(days=400)
    code = st.create_code("plan", {"stage": "early"}, today=old)
    assert st.get_code(code) is None
    st.create_code("plan", {"stage": "mid"})  # cleans up old codes
    assert st.get_code(code, today=old) is None


def test_plan_code_limits(client):
    for _ in range(20):
        assert client.post("/api/plan-codes", json={"data": {"stage": "early"}}).status_code == 201
    assert client.post("/api/plan-codes", json={"data": {"stage": "early"}}).status_code == 429


# ---------------------------------------------------------------- feedback + usage

def test_feedback_and_usage_in_admin(client):
    assert client.post("/api/feedback", json={"page": "/", "vote": 1, "comment": "Very  clear\nthanks", "lang": "ta"}).status_code == 201
    assert client.post("/api/feedback", json={"page": "/tools/gold", "vote": -1}).status_code == 201
    assert client.post("/api/feedback", json={"page": "http://x", "vote": 1}).status_code == 422
    assert client.post("/api/feedback", json={"page": "/", "vote": 5}).status_code == 422
    assert client.post("/api/events", json={"name": "plan_shown"}).status_code == 204
    assert client.post("/api/events", json={"name": "plan_shown"}).status_code == 204
    assert client.post("/api/events", json={"name": "evil"}).status_code == 422

    assert client.get("/admin/insights", follow_redirects=False).status_code == 303
    client.post("/admin/login", data={"password": PASSWORD}, follow_redirects=False)
    page = client.get("/admin/insights").text
    assert "Very clear thanks" in page and "plan_shown" in page and "/tools/gold" in page


def test_feedback_comment_is_escaped(client):
    client.post("/api/feedback", json={"page": "/", "vote": -1, "comment": "<script>alert(1)</script>"})
    client.post("/admin/login", data={"password": PASSWORD}, follow_redirects=False)
    page = client.get("/admin/insights").text
    assert "<script>alert(1)</script>" not in page and "&lt;script&gt;" in page


def test_about_endpoint(client):
    body = client.get("/api/about").json()
    assert body["ai_scam_check"] is False and "fixed" in body["rates"]


def test_yearly_return_severity():
    assert scam.check_rules("This fund gave 25% per year")["flags"] == ["unusual_return"]
    assert scam.check_rules("This fund gave 25% per year")["level"] == "yellow"
    assert scam.check_rules("Earn 80% per annum")["flags"] == ["high_return"]
    assert scam.check_rules("Earn 3% per month")["flags"] == ["high_return"]
