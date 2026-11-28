"""Maths tests for each product formula.

Reference values are the results the issuers' public calculators give for
the same inputs (same compounding method). If a formula changes, these
fail and the change can't go live. See docs/maths-references.md.
"""

import pytest

from app.engine import instruments as ins
from app.engine.money import format_inr, in_words_short, to_rupees


# ---- Bank FD: quarterly compounding (SBI / HDFC / ICICI calculators) ----
@pytest.mark.parametrize(
    "principal, rate, years, expected",
    [
        (100000, 7.0, 5, 141478),   # ₹1 lakh, 7%, 5 years
        (100000, 6.5, 1, 106660),   # ₹1 lakh, 6.5%, 1 year
        (50000, 6.25, 3, 60224),    # ₹50,000, 6.25%, 3 years
    ],
)
def test_fd_quarterly(principal, rate, years, expected):
    assert to_rupees(ins.fd_maturity(principal, rate, years)) == expected


# ---- RD: each instalment compounds quarterly (RBI / India Post method) ----
def test_rd_matches_closed_form():
    # Closed form used by bank RD calculators: M = R * ((1+i)^n - 1) / (1 - (1+i)^(-1/3)), i = r/400, n = quarters
    R, r, months = 1000, 7.0, 12
    i, n = r / 400, months / 3
    closed = R * ((1 + i) ** n - 1) / (1 - (1 + i) ** (-1 / 3))
    assert ins.rd_maturity(R, r, months) == pytest.approx(closed, rel=1e-12)


@pytest.mark.parametrize(
    "monthly, rate, months, expected",
    [
        (1000, 7.0, 12, 12462),     # ₹1,000 a month, 7%, 1 year
        (5000, 6.25, 36, 198345),   # ₹5,000 a month, 6.25%, 3 years
        (100, 6.7, 60, 7137),       # Post Office RD ₹100 a month, 6.7%, 5 years
    ],
)
def test_rd_values(monthly, rate, months, expected):
    assert to_rupees(ins.rd_maturity(monthly, rate, months)) == expected


# ---- PPF: yearly deposit at start of year, yearly compounding ----
def test_ppf_full_limit_15_years():
    # ₹1.5 lakh every year for 15 years at 7.1% -> ₹40,68,209 (standard PPF calculator)
    assert to_rupees(ins.ppf_maturity(150000, 7.1, 15)) == 4068209


def test_ppf_one_year():
    assert to_rupees(ins.ppf_maturity(10000, 7.1, 1)) == 10710


# ---- NSC: yearly compounding over 5 years ----
def test_nsc_5_years():
    assert to_rupees(ins.nsc_maturity(1000, 7.7, 5)) == 1449
    assert to_rupees(ins.nsc_maturity(100000, 7.7, 5)) == 144903


# ---- SCSS: simple interest paid each quarter ----
def test_scss_payout_and_total():
    assert ins.scss_quarterly_payout(1000000, 8.2) == pytest.approx(20500)
    assert to_rupees(ins.scss_total_value(1000000, 8.2, 5)) == 1410000


# ---- SIP: monthly rate = yearly / 12, instalment at start of month ----
@pytest.mark.parametrize(
    "monthly, rate, months, expected",
    [
        (10000, 12, 120, 2323391),  # ₹10,000 a month, 12%, 10 years -> ₹23.23 lakh
        (5000, 12, 60, 412432),     # ₹5,000 a month, 12%, 5 years
        (1000, 0, 12, 12000),       # zero return gives back the deposits
    ],
)
def test_sip(monthly, rate, months, expected):
    assert to_rupees(ins.sip_future_value(monthly, rate, months)) == expected


def test_sip_negative_return_loses_money():
    assert ins.sip_future_value(1000, -25, 12) < 12000


def test_lumpsum():
    assert to_rupees(ins.lumpsum_future_value(100000, 12, 10)) == 310585
    assert to_rupees(ins.lumpsum_future_value(100000, -25, 1)) == 75000


# ---- Money formatting ----
@pytest.mark.parametrize(
    "amount, text",
    [
        (0, "₹0"), (999, "₹999"), (1000, "₹1,000"), (100000, "₹1,00,000"),
        (1234567, "₹12,34,567"), (10000000, "₹1,00,00,000"), (-150000, "-₹1,50,000"),
    ],
)
def test_format_inr(amount, text):
    assert format_inr(amount) == text


def test_in_words_short():
    assert in_words_short(250000) == "₹2.5 lakh"
    assert in_words_short(12000000) == "₹1.2 crore"
    assert in_words_short(5000) == "₹5,000"


def test_rounding_half_up():
    assert to_rupees(10.5) == 11
    assert to_rupees(10.49) == 10
