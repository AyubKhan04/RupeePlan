"""Week 4: retirement income, rent or buy, loan or invest, gold indicator."""

from datetime import date

import pytest

from app.engine import tools
from app.schemas import GoldPoint


# ---------- loan maths ----------

def test_emi_matches_bank_calculators():
    # ₹10 lakh at 8.5% for 20 years -> ₹8,678 a month (SBI / HDFC EMI calculators)
    assert round(tools.emi(1000000, 8.5, 240)) == 8678
    # ₹5 lakh at 10% for 5 years -> ₹10,624
    assert round(tools.emi(500000, 10, 60)) == 10624


def test_emi_zero_rate():
    assert tools.emi(120000, 0, 12) == 10000


def test_schedule_repays_in_tenure():
    pay = tools.emi(1000000, 8.5, 240)
    months, interest = tools.loan_schedule(1000000, 8.5, pay)
    assert months == 240
    assert interest == pytest.approx(pay * 240 - 1000000, rel=1e-6)


def test_outstanding_after_full_tenure_is_zero():
    pay = tools.emi(1000000, 8.5, 240)
    assert tools.outstanding(1000000, 8.5, pay, 240) == pytest.approx(0, abs=1)
    assert 0 < tools.outstanding(1000000, 8.5, pay, 60) < 1000000


# ---------- retirement ----------

def test_retirement_ladder_fills_scss_then_pomis(rates):
    out = tools.retirement_income(5000000, None, "upto12", rates)
    safe = out["options"][0]
    parts = {p["product"]: p for p in safe["parts"]}
    assert parts["scss"]["amount"] == 3000000
    assert parts["pomis"]["amount"] == 900000
    assert parts["bank_fd"]["amount"] == 1100000
    assert parts["scss"]["monthly"] == round(3000000 * 0.082 / 12)  # ₹20,500
    assert parts["pomis"]["monthly"] == round(900000 * 0.074 / 12)  # ₹5,550
    assert "joint_accounts" in out["notes"]


def test_retirement_tax_reduces_income(rates):
    a = tools.retirement_income(2000000, None, "upto12", rates)["options"][0]
    b = tools.retirement_income(2000000, None, "above24", rates)["options"][0]
    assert b["monthly_after_tax"] < a["monthly_after_tax"] == a["monthly"]


def test_money_lasts():
    # Spending nothing lasts forever; spending everything at once runs out in month 1.
    assert tools.months_money_lasts(1000000, 0.0001, 6, 5) is None
    assert tools.months_money_lasts(1000000, 2000000, 6, 5) == 1
    # ₹20 lakh, ₹20,000 a month rising 5% a year, 7% return: runs out between 8 and 12 years.
    m = tools.months_money_lasts(2000000, 20000, 7, 5)
    assert 8 * 12 < m < 12 * 12


def test_retirement_lasts_per_option(rates):
    out = tools.retirement_income(3000000, 25000, "upto12", rates)
    assert set(out["lasts_months"]) == {"safe", "balanced", "growth"}


# ---------- rent or buy ----------

def test_cheap_rent_favours_renting():
    out = tools.rent_or_buy(price=10000000, down_pct=20, loan_rate=8.5, loan_years=20, rent=20000, years=15,
                            rent_growth=5, price_growth=4, invest_return=11)
    assert out["verdict"] == "rent"
    assert out["emi"] == round(tools.emi(8000000, 8.5, 240))


def test_expensive_rent_favours_buying():
    out = tools.rent_or_buy(price=5000000, down_pct=20, loan_rate=8, loan_years=15, rent=40000, years=20,
                            rent_growth=7, price_growth=7, invest_return=9)
    assert out["verdict"] == "buy"
    assert out["loan_left"] == 0


def test_rent_or_buy_same_spending():
    # With everything equal and zero growth, wealth difference is just upfront cost and upkeep.
    out = tools.rent_or_buy(price=1000000, down_pct=100, loan_rate=0, loan_years=1, rent=0 + 500, years=1,
                            rent_growth=0, price_growth=0, invest_return=0, upfront_pct=0, upkeep_pct=0)
    # Buyer owns ₹10 lakh home + saved ₹500 x 12 rent. Renter has ₹10 lakh invested at 0%.
    assert out["buyer_wealth"] == 1006000
    assert out["renter_wealth"] == 1000000


# ---------- loan or invest ----------

def test_expensive_loan_prepay(rates):
    out = tools.loan_or_invest(500000, 14, 60, 100000, "onetime", 7, "upto12", rates, "debt_fund")
    assert out["verdict"] == "prepay"
    assert out["interest_saved"] > 0 and out["months_saved"] > 0


def test_cheap_loan_invest(rates):
    out = tools.loan_or_invest(3000000, 7, 240, 200000, "onetime", 12, "upto12", rates, "index_fund")
    assert out["verdict"] == "invest"


def test_monthly_extra(rates):
    out = tools.loan_or_invest(1000000, 9, 120, 5000, "monthly", 11, "upto12", rates, "index_fund")
    assert out["months_saved"] > 12
    assert out["verdict"] in {"invest", "prepay", "close"}


def test_prepay_everything(rates):
    out = tools.loan_or_invest(100000, 10, 24, 200000, "onetime", 6, "upto12", rates, "debt_fund")
    assert out["closed_after_months"] == 0 and out["months_saved"] == 24


# ---------- gold ----------

def test_gold_seeded(rates):
    out = tools.gold_indicator(rates)
    assert out["status"] == "ok"
    assert out["latest"]["price"] == 131505
    assert out["change_pct"] == round((131505 - 122010) / 122010 * 100, 1)
    assert out["level"] == "normal"


def test_gold_levels(rates):
    doc = rates.model_copy(deep=True)
    doc.gold.history = [GoldPoint(date=date(2025, 1, 1), price=60000), GoldPoint(date=date(2026, 1, 1), price=90000)]
    assert tools.gold_indicator(doc)["level"] == "high"
    doc.gold.history = [GoldPoint(date=date(2025, 1, 1), price=90000), GoldPoint(date=date(2026, 1, 1), price=80000)]
    assert tools.gold_indicator(doc)["level"] == "low"
    doc.gold.history = [GoldPoint(date=date(2026, 1, 1), price=80000)]
    assert tools.gold_indicator(doc)["status"] == "short_history"
    doc.gold.history = []
    assert tools.gold_indicator(doc)["status"] == "no_data"
