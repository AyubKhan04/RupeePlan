"""After-tax value of a plan, under the new tax regime (Budget 2025 rules).

Simplifications, stated on the website:
* Interest from FD, RD, NSC, SCSS and savings is taxed at the person's
  marginal slab rate, plus cess.
* PPF is fully tax-free.
* Equity funds (index, flexi-cap, hybrid): sold after more than 1 year, gains
  above the yearly exemption are taxed at the long-term rate; within 1 year at
  the short-term rate. We assume everything is sold in the same year, so the
  exemption is used once.
* Debt fund gains are taxed at the slab rate however long they are held.
* Gold ETF gains: long-term rate after 1 year, slab rate before.
* Losses are not taxed (and not set off against other income here).
"""

from __future__ import annotations

from ..schemas import TaxRules

# Marginal slab rate for each yearly income band (new regime, FY 2025-26).
# Up to ₹12 lakh, the rebate under section 87A means no tax.
SLAB_FOR_BAND = {
    "upto12": 0.0,
    "12to16": 15.0,
    "16to20": 20.0,
    "20to24": 25.0,
    "above24": 30.0,
    "unsure": 20.0,  # a middle assumption, flagged to the person
}

SLAB_TAXED = {"bank_fd", "bank_rd", "po_rd", "nsc", "scss", "savings", "debt_fund"}
TAX_FREE = {"ppf"}
EQUITY = {"index_fund", "flexi_cap", "hybrid_fund"}
GOLD = {"gold_fund"}


def slab_rate(band: str | None) -> float:
    return SLAB_FOR_BAND.get(band or "upto12", 0.0)


def after_tax_total(
    lines: list[tuple[str, float, float]], years: int, band: str | None, rules: TaxRules
) -> float:
    """lines: (product, invested, value) for one scenario. Returns the total value after tax."""
    cess = 1 + rules.cess / 100
    slab = slab_rate(band) / 100 * cess
    total = 0.0
    equity_gain = 0.0
    for product, invested, value in lines:
        gain = value - invested
        if gain <= 0 or product in TAX_FREE:
            total += value
        elif product in SLAB_TAXED:
            total += value - gain * slab
        elif product in GOLD:
            rate = rules.gold_ltcg / 100 * cess if years > 1 else slab
            total += value - gain * rate
        elif product in EQUITY:
            total += value
            equity_gain += gain
        else:  # pragma: no cover
            raise ValueError(product)
    if equity_gain > 0:
        if years > 1:
            taxable = max(0.0, equity_gain - rules.equity_ltcg_exemption)
            total -= taxable * rules.equity_ltcg / 100 * cess
        else:
            total -= equity_gain * rules.equity_stcg / 100 * cess
    return total
