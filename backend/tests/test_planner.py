import itertools

import pytest

from app.engine.planner import ALLOCATIONS, RETIRED_MONTHLY, RETIRED_ONETIME, build_all, recommend
from app.schemas import PlanRequest

STAGES = ["student", "early", "mid", "retired"]
TYPES = ["monthly", "onetime"]
YEARS = [1, 3, 5, 10]
RISKS = [0, 1, 2]


def req(**kw):
    base = dict(stage="early", invest_type="monthly", amount=5000, years=5, risk=1)
    base.update(kw)
    return PlanRequest(**base)


@pytest.mark.parametrize("table", [ALLOCATIONS, RETIRED_ONETIME, RETIRED_MONTHLY])
def test_weights_add_to_100(table):
    for plan, by_years in table.items():
        for years, lines in by_years.items():
            assert sum(w for _, w in lines) == 100, (plan, years)


@pytest.mark.parametrize("stage, kind, years, risk", list(itertools.product(STAGES, TYPES, YEARS, RISKS)))
def test_every_combination_is_consistent(rates, stage, kind, years, risk):
    amount = 7777 if kind == "monthly" else 345678
    out = build_all(req(stage=stage, invest_type=kind, years=years, risk=risk, amount=amount), rates)
    assert [p["id"] for p in out["plans"]] == ["safe", "balanced", "growth"]
    assert out["recommended"] in {"safe", "balanced", "growth"}
    for plan in out["plans"]:
        # The rupee split adds back to exactly what the person puts in.
        assert sum(line["amount"] for line in plan["lines"]) == amount
        months = years * 12 if kind == "monthly" else 1
        assert plan["total_invested"] == amount * months
        if plan["has_market"]:
            t = plan["totals"]
            assert t["bad"] <= t["normal"] <= t["good"]
            assert "past_returns" in plan["notes"]
        else:
            assert set(plan["totals"]) == {"fixed"}
            # Safe plans never lose money.
            assert plan["totals"]["fixed"] >= plan["total_invested"]
        # PPF only for monthly 10+ years; SCSS only for retired one-time 5+ years.
        products = {line["product"] for line in plan["lines"]}
        if "ppf" in products:
            assert kind == "monthly" and years == 10
        if "scss" in products:
            assert stage == "retired" and kind == "onetime" and years >= 5


def test_safe_plan_has_no_market_products(rates):
    for years in YEARS:
        out = build_all(req(years=years), rates)
        assert out["plans"][0]["has_market"] is False


def test_ppf_cap_moves_extra_to_bank_rd(rates):
    # ₹50,000 a month for 10 years: Safe plan puts 60% (₹30,000) in PPF, but PPF allows ₹12,500 a month.
    out = build_all(req(amount=50000, years=10), rates)
    safe = {line["product"]: line for line in out["plans"][0]["lines"]}
    assert safe["ppf"]["amount"] == 12500
    assert safe["bank_rd"]["amount"] == 50000 - 12500
    assert "ppf_cap_overflow" in out["plans"][0]["notes"]


def test_scss_cap(rates):
    out = build_all(req(stage="retired", invest_type="onetime", amount=1_00_00_000, years=5, risk=0), rates)
    safe = {line["product"]: line for line in out["plans"][0]["lines"]}
    assert safe["scss"]["amount"] == 30_00_000
    assert safe["bank_fd"]["amount"] == 70_00_000
    assert safe["scss"]["payout_quarterly"] == 61500  # 30 lakh * 8.2% / 4


def test_one_year_market_shows_possible_loss(rates):
    out = build_all(req(years=1, risk=2, invest_type="onetime", amount=100000), rates)
    growth = out["plans"][2]
    assert growth["totals"]["bad"] < growth["total_invested"]
    assert "bad_year_loss" in growth["notes"]
    assert "short_horizon_market" in growth["notes"]


def test_known_safe_plan_value(rates):
    # ₹1 lakh one time, 3 years, Safe = 100% bank FD at 6.25% quarterly.
    out = build_all(req(invest_type="onetime", amount=100000, years=3, risk=0), rates)
    assert out["plans"][0]["totals"]["fixed"] == 120448


@pytest.mark.parametrize(
    "risk, years, expected",
    [(0, 10, "safe"), (1, 1, "safe"), (1, 3, "balanced"), (2, 3, "balanced"), (2, 5, "growth"), (2, 1, "safe")],
)
def test_recommendation(risk, years, expected):
    assert recommend(req(risk=risk, years=years))[0] == expected


def test_no_emergency_fund_holds_back_growth():
    r = req(risk=2, years=10, readiness={"emergency_fund": "no"})
    choice, reasons = recommend(r)
    assert choice == "balanced" and "rec_no_emergency" in reasons


def test_readiness_steps(rates):
    out = build_all(req(readiness={"emergency_fund": "no", "health_insurance": "yes", "term_insurance": "unsure"}), rates)
    assert out["readiness_steps"] == ["step_emergency_fund", "step_term_insurance"]
    # Students and retired people aren't asked about term insurance.
    out = build_all(req(stage="student", readiness={"term_insurance": "no"}), rates)
    assert out["readiness_steps"] == []
