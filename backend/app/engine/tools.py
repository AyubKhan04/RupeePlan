"""Stage-specific calculators (Week 4).

* Retirement monthly income: turn savings into a safe monthly income, and
  check how long savings last at a chosen monthly spend.
* Rent or buy: compare wealth after N years for a buyer and a renter who
  invests the difference.
* Loan or invest: compare prepaying a loan with investing the same money.
* Gold indicator: how today's gold price compares with a year ago. An
  indicator only, never a buy or sell call.
"""

from __future__ import annotations

from datetime import date, timedelta

from ..schemas import RatesDoc
from . import instruments as ins
from .money import to_rupees
from .tax import after_tax_total, slab_rate


# ---------------------------------------------------------------- loans


def emi(principal: float, rate_pct: float, months: int) -> float:
    """Monthly instalment for a loan (reducing balance, monthly rest)."""
    if months <= 0:
        return 0.0
    r = rate_pct / 100 / 12
    if r == 0:
        return principal / months
    return principal * r * (1 + r) ** months / ((1 + r) ** months - 1)


def loan_schedule(principal: float, rate_pct: float, payment: float, extra_monthly: float = 0.0) -> tuple[int, float]:
    """Months to repay and total interest paid, paying `payment` (+ extra) each month."""
    r = rate_pct / 100 / 12
    balance = principal
    months = 0
    interest_total = 0.0
    while balance > 0.005 and months < 1200:
        interest = balance * r
        pay = payment + extra_monthly
        if pay <= interest:
            raise ValueError("Payment doesn't cover the interest")
        interest_total += interest
        balance = balance + interest - pay
        months += 1
    return months, interest_total


def outstanding(principal: float, rate_pct: float, payment: float, months_paid: int) -> float:
    r = rate_pct / 100 / 12
    balance = principal
    for _ in range(months_paid):
        balance = balance * (1 + r) - payment
        if balance <= 0:
            return 0.0
    return balance


# ---------------------------------------------------------------- retirement income


def months_money_lasts(corpus: float, monthly_spend: float, yearly_return_pct: float, inflation_pct: float, cap_years: int = 60) -> int | None:
    """Months until savings run out, with spending rising with inflation each year. None = lasts beyond the cap."""
    r = (1 + yearly_return_pct / 100) ** (1 / 12) - 1
    balance = corpus
    spend = monthly_spend
    for month in range(1, cap_years * 12 + 1):
        balance = balance * (1 + r) - spend
        if balance < 0:
            return month
        if month % 12 == 0:
            spend *= 1 + inflation_pct / 100
    return None


def retirement_income(corpus: int, monthly_need: int | None, tax_band: str | None, rates: RatesDoc) -> dict:
    """Three ways to get a monthly income from savings."""
    slab = slab_rate(tax_band) / 100 * (1 + rates.tax.cess / 100)
    scss_rate = rates.fixed["scss"].rate
    pomis_rate = rates.fixed["pomis"].rate
    fd_rate = rates.fixed["bank_fd"].rate

    def ladder(amount: float) -> list[dict]:
        """Fill SCSS first, then POMIS, then a bank FD paying monthly interest."""
        parts = []
        left = amount
        for product, cap, rate in (
            ("scss", rates.limits.scss_max, scss_rate),
            ("pomis", rates.limits.pomis_max, pomis_rate),
            ("bank_fd", None, fd_rate),
        ):
            put = min(left, cap) if cap is not None else left
            if put <= 0:
                continue
            gross = put * rate / 100 / 12
            parts.append({"product": product, "amount": to_rupees(put), "rate": rate, "monthly": to_rupees(gross),
                          "monthly_after_tax": to_rupees(gross * (1 - slab))})
            left -= put
        return parts

    def swp(product: str, amount: float, withdraw_pct: float) -> dict:
        gross = amount * withdraw_pct / 100 / 12
        rng = rates.market[product].returns["10"]
        # Each withdrawal is mostly your own money back; roughly 30% of it is gain that gets taxed.
        gain_tax = slab if product == "debt_fund" else rates.tax.equity_ltcg / 100 * (1 + rates.tax.cess / 100)
        return {"product": product, "amount": to_rupees(amount), "rate": rng.model_dump(), "monthly": to_rupees(gross),
                "monthly_after_tax": to_rupees(gross * (1 - 0.3 * gain_tax)), "withdraw_pct": withdraw_pct}

    options = []
    safe_parts = ladder(corpus)
    options.append({"id": "safe", "parts": safe_parts})
    bal_parts = ladder(corpus * 0.7) + [swp("debt_fund", corpus * 0.3, 6.0)]
    options.append({"id": "balanced", "parts": bal_parts})
    gro_parts = ladder(corpus * 0.5) + [swp("debt_fund", corpus * 0.2, 6.0), swp("hybrid_fund", corpus * 0.3, 5.0)]
    options.append({"id": "growth", "parts": gro_parts})
    for o in options:
        o["monthly"] = sum(p["monthly"] for p in o["parts"])
        o["monthly_after_tax"] = sum(p["monthly_after_tax"] for p in o["parts"])

    lasts = None
    if monthly_need:
        lasts = {}
        for o in options:
            # Average yearly return of this option's mix (normal case for funds).
            weighted = sum(
                p["amount"] * (p["rate"] if isinstance(p["rate"], (int, float)) else p["rate"]["normal"]) for p in o["parts"]
            ) / max(1, sum(p["amount"] for p in o["parts"]))
            lasts[o["id"]] = months_money_lasts(corpus, monthly_need, weighted, rates.inflation.rate)
    notes = ["scss_age", "income_taxable"] if slab > 0 else ["scss_age"]
    if corpus > rates.limits.scss_max + rates.limits.pomis_max:
        notes.append("joint_accounts")
    return {"corpus": corpus, "options": options, "lasts_months": lasts, "monthly_need": monthly_need,
            "inflation_rate": rates.inflation.rate, "notes": notes}


# ---------------------------------------------------------------- rent or buy


def rent_or_buy(
    price: int, down_pct: float, loan_rate: float, loan_years: int, rent: int, years: int,
    rent_growth: float, price_growth: float, invest_return: float, upfront_pct: float = 7.0, upkeep_pct: float = 0.5,
) -> dict:
    """Wealth after `years` for buying with a loan versus renting and investing the difference.

    Each month both people spend the same total. Whoever spends less on the home invests the
    difference at `invest_return`. Upfront costs (stamp duty, registration, etc.) are `upfront_pct`.
    """
    down = price * down_pct / 100
    upfront = price * upfront_pct / 100
    loan = price - down
    months = loan_years * 12
    pay = emi(loan, loan_rate, months)
    r_inv = (1 + invest_return / 100) ** (1 / 12) - 1

    renter_pot = down + upfront  # the renter invests what the buyer paid upfront
    buyer_pot = 0.0
    monthly_rent = float(rent)
    home_value = float(price)
    for m in range(1, years * 12 + 1):
        buyer_cost = (pay if m <= months else 0.0) + home_value * upkeep_pct / 100 / 12
        renter_cost = monthly_rent
        renter_pot *= 1 + r_inv
        buyer_pot *= 1 + r_inv
        if buyer_cost > renter_cost:
            renter_pot += buyer_cost - renter_cost
        else:
            buyer_pot += renter_cost - buyer_cost
        if m % 12 == 0:
            monthly_rent *= 1 + rent_growth / 100
            home_value *= 1 + price_growth / 100

    loan_left = outstanding(loan, loan_rate, pay, min(years * 12, months))
    buyer_wealth = home_value - loan_left + buyer_pot
    renter_wealth = renter_pot
    diff = buyer_wealth - renter_wealth
    if abs(diff) <= 0.05 * max(buyer_wealth, renter_wealth):
        verdict = "close"
    else:
        verdict = "buy" if diff > 0 else "rent"
    return {
        "emi": to_rupees(pay),
        "down_payment": to_rupees(down),
        "upfront_costs": to_rupees(upfront),
        "first_rent": rent,
        "home_value_end": to_rupees(home_value),
        "loan_left": to_rupees(loan_left),
        "buyer_wealth": to_rupees(buyer_wealth),
        "renter_wealth": to_rupees(renter_wealth),
        "verdict": verdict,
        "rent_to_price_yearly_pct": round(rent * 12 / price * 100, 2),
    }


# ---------------------------------------------------------------- loan or invest


def loan_or_invest(
    balance: int, loan_rate: float, months_left: int, extra: int, extra_type: str, invest_return: float,
    tax_band: str | None, rates: RatesDoc, product: str = "index_fund",
) -> dict:
    """Prepay the loan with `extra` (one time or monthly) or invest it. Wealth compared at the loan's original end.

    After the loan is gone early, the freed-up EMI is invested too, so both sides
    spend exactly the same money each month.
    """
    pay = emi(balance, loan_rate, months_left)
    r_inv = invest_return / 100 / 12

    # A: prepay
    bal = float(balance) - (extra if extra_type == "onetime" else 0)
    leftover = max(0.0, -bal)  # one-time extra bigger than the loan: the rest is invested
    bal = max(bal, 0.0)
    r = loan_rate / 100 / 12
    pot_a = leftover
    interest_a = 0.0
    closed_at = 0 if bal <= 0 else None
    invested_a = leftover
    for m in range(1, months_left + 1):
        pot_a *= 1 + r_inv
        budget = pay + (extra if extra_type == "monthly" else 0)
        if bal > 0:
            interest = bal * r
            interest_a += interest
            bal = bal + interest - budget
            if bal <= 0:
                pot_a += -bal  # the part of this month's budget not needed
                invested_a += -bal
                bal = 0.0
                closed_at = m
        else:
            pot_a += budget
            invested_a += budget

    # B: invest
    months_b, interest_b = loan_schedule(balance, loan_rate, pay)
    if extra_type == "onetime":
        pot_b = ins.lumpsum_future_value(extra, invest_return, months_left / 12)
        invested_b = float(extra)
    else:
        pot_b = ins.sip_future_value(extra, invest_return, months_left) if extra else 0.0
        invested_b = float(extra) * months_left

    years = max(1, round(months_left / 12))
    pot_a_tax = after_tax_total([(product, invested_a, pot_a)], years, tax_band, rates.tax)
    pot_b_tax = after_tax_total([(product, invested_b, pot_b)], years, tax_band, rates.tax)
    diff = pot_b_tax - pot_a_tax
    if abs(diff) <= 0.05 * max(pot_a_tax, pot_b_tax, 1):
        verdict = "close"
    else:
        verdict = "invest" if diff > 0 else "prepay"
    return {
        "emi": to_rupees(pay),
        "interest_saved": to_rupees(interest_b - interest_a),
        "months_saved": months_left - (closed_at if closed_at is not None else months_left),
        "closed_after_months": closed_at,
        "prepay_wealth": to_rupees(pot_a_tax),
        "invest_wealth": to_rupees(pot_b_tax),
        "verdict": verdict,
        "invest_return": invest_return,
    }


# ---------------------------------------------------------------- gold


def gold_indicator(rates: RatesDoc, today: date | None = None) -> dict:
    """Compare the latest gold price with the price about a year earlier. Indicator only."""
    hist = sorted(rates.gold.history, key=lambda h: h.date)
    if not hist:
        return {"status": "no_data"}
    latest = hist[-1]
    target = latest.date - timedelta(days=365)
    year_ago = min(hist, key=lambda h: abs((h.date - target).days))
    if abs((year_ago.date - target).days) > 45 or year_ago is latest:
        return {"status": "short_history", "latest": latest.model_dump(mode="json")}
    change = (latest.price - year_ago.price) / year_ago.price * 100
    long_run = rates.market["gold_fund"].returns["10"].normal
    if change > long_run + 15:
        level = "high"
    elif change < 0:
        level = "low"
    else:
        level = "normal"
    return {
        "status": "ok",
        "latest": latest.model_dump(mode="json"),
        "year_ago": year_ago.model_dump(mode="json"),
        "change_pct": round(change, 1),
        "long_run_pct": long_run,
        "level": level,
        "suggested_share": [5, 15],
        "source": rates.gold.source,
    }
