import re

import pytest
from fastapi.testclient import TestClient

from app import admin
from app.main import create_app

PASSWORD = "correct-horse-battery-staple"


@pytest.fixture()
def client(store, monkeypatch):
    monkeypatch.setenv("ADMIN_PASSWORD", PASSWORD)
    monkeypatch.setenv("COOKIE_SECURE", "0")
    admin.failed_logins.reset()
    return TestClient(create_app(store))


def test_health_and_headers(client):
    r = client.get("/api/health")
    assert r.json() == {"ok": True}
    assert r.headers["x-frame-options"] == "DENY"
    assert r.headers["x-content-type-options"] == "nosniff"


def test_plan_endpoint(client):
    r = client.post("/api/plan", json={"stage": "student", "invest_type": "monthly", "amount": 1000, "years": 3, "risk": 1})
    assert r.status_code == 200
    body = r.json()
    assert len(body["plans"]) == 3 and body["rates_updated_on"]


@pytest.mark.parametrize(
    "bad",
    [
        {"amount": 50},                 # too small
        {"amount": 10**12},             # too big
        {"years": 31},                  # longer than 30 years
        {"years": 0},
        {"tax": "lots"},
        {"risk": 5},
        {"stage": "alien"},
        {"surprise": "field"},          # unknown fields rejected
    ],
)
def test_plan_rejects_bad_input(client, bad):
    payload = {"stage": "early", "invest_type": "monthly", "amount": 5000, "years": 5, "risk": 1, **bad}
    assert client.post("/api/plan", json=payload).status_code == 422


def test_plan_rate_limit(client):
    client.app.state.plan_limiter.limit = 3
    payload = {"stage": "early", "invest_type": "monthly", "amount": 5000, "years": 5, "risk": 1}
    codes = [client.post("/api/plan", json=payload).status_code for _ in range(4)]
    assert codes == [200, 200, 200, 429]


def test_docs_hidden_by_default(client):
    assert client.get("/api/docs").status_code == 404


# ---------------- admin ----------------

def login(client, password=PASSWORD):
    return client.post("/admin/login", data={"password": password}, follow_redirects=False)


def csrf_of(html: str) -> str:
    return re.search(r'name="csrf_token" value="([^"]+)"', html).group(1)


def form_from_page(html: str) -> dict:
    fields = dict(re.findall(r'name="([a-z_.0-9]+)" value="([^"]*)"', html))
    return fields


def test_admin_disabled_without_password(store, monkeypatch):
    monkeypatch.delenv("ADMIN_PASSWORD", raising=False)
    c = TestClient(create_app(store))
    assert c.get("/admin/login").status_code == 503
    monkeypatch.setenv("ADMIN_PASSWORD", "short")
    assert c.get("/admin/login").status_code == 503


def test_admin_requires_login(client):
    r = client.get("/admin", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/admin/login"


def test_admin_wrong_password_and_lockout(client):
    for _ in range(5):
        assert login(client, "wrong-password-123").status_code == 401
    assert login(client).status_code == 429  # locked even with the right password


def test_admin_update_rate_flow(client):
    assert login(client).status_code == 303
    page = client.get("/admin").text
    fields = form_from_page(page)
    fields["fixed.bank_fd.rate"] = "7.0"
    fields["note"] = "Test change"
    r = client.post("/admin/rates", data=fields)
    assert r.status_code == 200 and "Saved" in r.text
    assert client.get("/api/rates").json()["fixed"]["bank_fd"]["rate"] == 7.0

    # The new rate is used straight away.
    plan = client.post("/api/plan", json={"stage": "early", "invest_type": "onetime", "amount": 100000, "years": 5, "risk": 0}).json()
    assert plan["plans"][0]["lines"][0]["product"] == "bank_fd"
    assert plan["plans"][0]["lines"][0]["rate"] == 7.0

    # Restore the first version.
    page = client.get("/admin").text
    r = client.post("/admin/restore/1", data={"csrf_token": csrf_of(page)})
    assert r.status_code == 200
    assert client.get("/api/rates").json()["fixed"]["bank_fd"]["rate"] == 6.25


def test_admin_rejects_bad_values(client):
    login(client)
    fields = form_from_page(client.get("/admin").text)
    fields["market.index_fund.5.bad"] = "50"  # bad year above normal year
    r = client.post("/admin/rates", data=fields)
    assert r.status_code == 400 and "Not saved" in r.text
    fields = form_from_page(client.get("/admin").text)
    fields["fixed.ppf.rate"] = "abc"
    assert client.post("/admin/rates", data=fields).status_code == 400


def test_admin_csrf_required(client):
    login(client)
    fields = form_from_page(client.get("/admin").text)
    fields["csrf_token"] = "forged"
    assert client.post("/admin/rates", data=fields).status_code == 403


def test_goal_endpoint(client):
    r = client.post("/api/goal", json={"stage": "student", "target": 300000, "years": 3, "risk": 1})
    assert r.status_code == 200
    body = r.json()
    assert set(body["needed"]) == {"safe", "balanced", "growth"}
    assert client.post("/api/goal", json={"stage": "student", "target": 5, "years": 3}).status_code == 422


def test_admin_updates_tax_rules(client):
    login(client)
    fields = form_from_page(client.get("/admin").text)
    fields["tax.equity_ltcg"] = "15"
    assert client.post("/admin/rates", data=fields).status_code == 200
    assert client.get("/api/rates").json()["tax"]["equity_ltcg"] == 15


def test_tool_endpoints(client):
    assert client.post("/api/tools/retirement-income", json={"corpus": 2500000, "monthly_need": 20000}).status_code == 200
    r = client.post("/api/tools/rent-or-buy", json={"price": 8000000, "rent": 25000})
    assert r.status_code == 200 and r.json()["verdict"] in {"rent", "buy", "close"}
    r = client.post("/api/tools/loan-or-invest", json={"balance": 1000000, "loan_rate": 9, "months_left": 120, "extra": 100000})
    assert r.status_code == 200 and r.json()["product"] == "hybrid_fund"
    assert client.get("/api/tools/gold").json()["status"] == "ok"
    assert client.post("/api/tools/rent-or-buy", json={"price": 10, "rent": 25000}).status_code == 422


def test_admin_adds_gold_price(client):
    login(client)
    fields = form_from_page(client.get("/admin").text)
    fields["gold.new_date"] = "2026-11-27"
    fields["gold.new_price"] = "133000"
    assert client.post("/admin/rates", data=fields).status_code == 200
    assert client.get("/api/tools/gold").json()["latest"] == {"date": "2026-11-27", "price": 133000}
