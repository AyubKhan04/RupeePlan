"""Maturity value formulas for each kind of product.

Each formula follows the method the issuer's own calculator uses:

* Bank FD: interest compounded quarterly (SBI, HDFC, ICICI calculators).
* Bank and Post Office RD: each monthly instalment compounds quarterly
  until maturity (RBI / India Post method).
* PPF: yearly deposit at the start of the year, compounded yearly.
* NSC: compounded yearly, paid at maturity.
* SCSS: simple interest paid out every quarter; principal returned at the end.
* Mutual fund SIP: monthly instalment at the start of each month, monthly
  rate = yearly rate / 12 (the method used by AMFI-style SIP calculators).
* One-time market investment: compounded yearly at the chosen yearly return.

Rates are given in percent per year, e.g. 7.1 for 7.1%.
"""

from __future__ import annotations


def fd_maturity(principal: float, rate_pct: float, years: float, compounding_per_year: int = 4) -> float:
    r = rate_pct / 100
    m = compounding_per_year
    return principal * (1 + r / m) ** (m * years)


def rd_maturity(monthly: float, rate_pct: float, months: int) -> float:
    """Sum of every instalment, each compounding quarterly for the time it stays in."""
    r = rate_pct / 100
    total = 0.0
    for k in range(months):
        months_in = months - k
        total += monthly * (1 + r / 4) ** (months_in / 3)
    return total


def ppf_maturity(yearly: float, rate_pct: float, years: int) -> float:
    r = rate_pct / 100
    if r == 0:
        return yearly * years
    return yearly * (((1 + r) ** years - 1) / r) * (1 + r)


def nsc_maturity(principal: float, rate_pct: float, years: float) -> float:
    return principal * (1 + rate_pct / 100) ** years


def scss_quarterly_payout(principal: float, rate_pct: float) -> float:
    return principal * rate_pct / 100 / 4


def scss_total_value(principal: float, rate_pct: float, years: float) -> float:
    """Principal back plus all quarterly payouts received (not reinvested)."""
    quarters = int(round(years * 4))
    return principal + scss_quarterly_payout(principal, rate_pct) * quarters


def sip_future_value(monthly: float, yearly_return_pct: float, months: int) -> float:
    i = yearly_return_pct / 100 / 12
    if i == 0:
        return monthly * months
    return monthly * (((1 + i) ** months - 1) / i) * (1 + i)


def lumpsum_future_value(principal: float, yearly_return_pct: float, years: float) -> float:
    return principal * (1 + yearly_return_pct / 100) ** years


def monthly_deposit_fixed_value(monthly: float, rate_pct: float, months: int, kind: str) -> float:
    """Value of monthly deposits into a fixed product over `months`."""
    if kind == "ppf":
        years = months // 12
        return ppf_maturity(monthly * 12, rate_pct, years)
    return rd_maturity(monthly, rate_pct, months)
