"""Week 3: after-tax returns, goal mode, any number of years, inflation check."""

import pytest

from app.engine.planner import build_all, bucket, solve_goal
from app.engine.tax import after_tax_total, slab_rate
from app.schemas import GoalRequest, PlanRequest, TaxRules

RULES = TaxRules()


def req(**kw):
    base = dict(stage="early", invest_type="monthly", amount=5000, years=5, risk=1)
    base.update(kw)
    return PlanRequest(**base)


# ---------- tax ----------

def test_no_tax_up_to_12_lakh():
    assert after_tax_total([("bank_fd", 100000, 120000)], 3, "upto12", RULES) == pytest.approx(120000)


def test_fd_interest_taxed_at_slab_plus_cess():
    # ₹20,000 interest at 30% + 4% cess = ₹6,240 tax
    assert after_tax_total([("bank_fd", 100000, 120000)], 3, "above24", RULES) == pytest.approx(113760)


def test_ppf_tax_free():
    assert after_tax_total([("ppf", 100000, 150000)], 15, "above24", RULES) == pytest.approx(150000)


def test_equity_ltcg_exemption_used_once():
    # Gains ₹2,00,000 across two equity funds; ₹1,25,000 exempt; ₹75,000 at 12.5% + 4% cess = ₹9,750
    lines = [("index_fund", 100000, 250000), ("flexi_cap", 100000, 150000)]
    assert after_tax_total(lines, 5, "upto12", RULES) == pytest.approx(400000 - 9750)


def test_equity_short_term():
    # ₹10,000 gain within 1 year at 20% + 4% cess = ₹2,080
    assert after_tax_total([("index_fund", 100000, 110000)], 1, "upto12", RULES) == pytest.approx(107920)


def test_debt_fund_at_slab_and_gold_long_term():
    assert after_tax_total([("debt_fund", 100000, 130000)], 5, "16to20", RULES) == pytest.approx(130000 - 30000 * 0.208)
    assert after_tax_total([("gold_fund", 100000, 150000)], 5, "above24", RULES) == pytest.approx(150000 - 50000 * 0.13)


def test_losses_not_taxed():
    assert after_tax_total([("index_fund", 100000, 80000)], 1, "above24", RULES) == pytest.approx(80000)


def test_unsure_band_assumes_20():
    assert slab_rate("unsure") == 20.0


def test_plan_after_tax_never_above_pre_tax(rates):
    for band in ["upto12", "12to16", "above24", "unsure"]:
        out = build_all(req(tax=band, years=10, risk=2), rates)
        for plan in out["plans"]:
            for case, value in plan["after_tax"].items():
                assert value <= plan["totals"][case]
    out = build_all(req(), rates)
    assert all(p["after_tax"] is None for p in out["plans"])


def test_high_earner_safe_plan_after_tax(rates):
    # ₹1 lakh one time, 3 years, Safe = bank FD: ₹1,20,448 before tax.
    out = build_all(req(invest_type="onetime", amount=100000, years=3, risk=0, tax="above24"), rates)
    safe = out["plans"][0]
    assert safe["totals"]["fixed"] == 120448
    assert safe["after_tax"]["fixed"] == round(120448 - 20448 * 0.312)
    assert "tax_assumptions" in out["notes"]


# ---------- years and inflation ----------

@pytest.mark.parametrize("years, b", [(1, 1), (2, 1), (3, 3), (4, 3), (5, 5), (9, 5), (10, 10), (25, 10)])
def test_bucket(years, b):
    assert bucket(years) == b


@pytest.mark.parametrize("years", [2, 4, 7, 15, 20, 30])
def test_any_number_of_years(rates, years):
    out = build_all(req(years=years), rates)
    for plan in out["plans"]:
        assert plan["total_invested"] == 5000 * 12 * years


def test_longer_means_more(rates):
    vals = [build_all(req(years=y, risk=0), rates)["plans"][0]["totals"]["fixed"] for y in (3, 4, 5)]
    assert vals[0] < vals[1] < vals[2]


def test_in_todays_money(rates):
    out = build_all(req(invest_type="onetime", amount=100000, years=10, risk=0), rates)
    safe = out["plans"][0]
    expected = round(safe["totals"]["fixed"] / 1.05 ** 10)
    assert abs(safe["in_todays_money"]["fixed"] - expected) <= 1
    assert out["savings_account_today"] < out["savings_account_value"]
    assert out["inflation_rate"] == 5.0


# ---------- goal mode ----------

def test_goal_bike(rates):
    # "₹3 lakh for a bike in 3 years"
    g = GoalRequest(stage="student", target=300000, years=3, risk=1)
    out = solve_goal(g, rates)
    assert out["target"] == 300000
    for plan in out["plans"]:
        metric = plan["totals"].get("normal", plan["totals"].get("fixed"))
        assert metric >= 300000
        # ₹100 less would not be enough.
        smaller = build_all(req(stage="student", amount=plan["needed"] - 100, years=3, risk=1), rates)
        other = next(p for p in smaller["plans"] if p["id"] == plan["id"])
        assert other["totals"].get("normal", other["totals"].get("fixed")) < 300000
    # Monthly need is below simply dividing by 36 months, because money grows.
    assert out["needed"]["safe"] < 300000 / 36 + 100
    assert out["needed"]["growth"] <= out["needed"]["safe"]


def test_goal_after_tax_needs_more(rates):
    plain = solve_goal(GoalRequest(stage="mid", target=2000000, years=10, risk=2), rates)
    taxed = solve_goal(GoalRequest(stage="mid", target=2000000, years=10, risk=2, tax="above24"), rates)
    assert taxed["needed"]["safe"] >= plain["needed"]["safe"]
    assert taxed["today_value_of_target"] == round(2000000 / 1.05 ** 10)


def test_goal_one_time(rates):
    out = solve_goal(GoalRequest(stage="retired", invest_type="onetime", target=1000000, years=5, risk=0), rates)
    assert out["needed"]["safe"] < 1000000
    assert out["plans"][0]["totals"]["fixed"] >= 1000000
