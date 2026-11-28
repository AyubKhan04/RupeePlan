"""Builds the three plans (Safe, Balanced, Growth) from the person's answers.

The output contains only numbers and short codes (product ids, note ids,
risk ids). The website turns codes into words in the chosen language, so the
maths is exactly the same in every language.
"""

from __future__ import annotations

from dataclasses import dataclass

import math

from ..schemas import GoalRequest, PlanRequest, RatesDoc
from . import instruments as ins
from .money import to_rupees
from .tax import after_tax_total

PLAN_IDS = ("safe", "balanced", "growth")

FIXED_PRODUCTS = {"bank_fd", "bank_rd", "po_rd", "ppf", "nsc", "scss"}
MARKET_PRODUCTS = {"index_fund", "flexi_cap", "hybrid_fund", "debt_fund", "gold_fund"}

# Placeholders swapped for a real product depending on monthly / one-time:
#   DEP  -> bank RD (monthly) or bank FD (one-time)
#   POST -> Post Office RD (monthly) or NSC (one-time)
#   LONG -> PPF (monthly) or NSC (one-time)
# Weights are percentages and add up to 100.
ALLOCATIONS: dict[str, dict[int, list[tuple[str, int]]]] = {
    "safe": {
        1: [("DEP", 100)],
        3: [("DEP", 100)],
        5: [("DEP", 50), ("POST", 50)],
        10: [("LONG", 60), ("DEP", 40)],
    },
    "balanced": {
        1: [("DEP", 70), ("debt_fund", 30)],
        3: [("DEP", 40), ("debt_fund", 30), ("hybrid_fund", 30)],
        5: [("POST", 30), ("debt_fund", 20), ("index_fund", 50)],
        10: [("LONG", 30), ("debt_fund", 20), ("index_fund", 50)],
    },
    "growth": {
        1: [("DEP", 50), ("debt_fund", 30), ("index_fund", 20)],
        3: [("debt_fund", 30), ("index_fund", 50), ("flexi_cap", 20)],
        5: [("debt_fund", 10), ("index_fund", 50), ("flexi_cap", 30), ("gold_fund", 10)],
        10: [("index_fund", 50), ("flexi_cap", 35), ("gold_fund", 15)],
    },
}

# Retired people need safety and income first, so less in shares.
RETIRED_ONETIME: dict[str, dict[int, list[tuple[str, int]]]] = {
    "safe": {
        1: [("bank_fd", 100)],
        3: [("bank_fd", 100)],
        5: [("scss", 60), ("bank_fd", 40)],
        10: [("scss", 60), ("bank_fd", 40)],
    },
    "balanced": {
        1: [("bank_fd", 80), ("debt_fund", 20)],
        3: [("bank_fd", 60), ("debt_fund", 25), ("hybrid_fund", 15)],
        5: [("scss", 50), ("debt_fund", 25), ("hybrid_fund", 25)],
        10: [("scss", 40), ("debt_fund", 30), ("index_fund", 30)],
    },
    "growth": {
        1: [("bank_fd", 70), ("debt_fund", 30)],
        3: [("bank_fd", 40), ("debt_fund", 30), ("hybrid_fund", 30)],
        5: [("scss", 40), ("debt_fund", 20), ("hybrid_fund", 20), ("index_fund", 20)],
        10: [("scss", 30), ("debt_fund", 20), ("hybrid_fund", 20), ("index_fund", 30)],
    },
}

RETIRED_MONTHLY: dict[str, dict[int, list[tuple[str, int]]]] = {
    "safe": ALLOCATIONS["safe"],
    "balanced": {
        1: [("DEP", 80), ("debt_fund", 20)],
        3: [("DEP", 50), ("debt_fund", 30), ("hybrid_fund", 20)],
        5: [("POST", 40), ("debt_fund", 30), ("hybrid_fund", 30)],
        10: [("LONG", 40), ("debt_fund", 30), ("index_fund", 30)],
    },
    "growth": {
        1: [("DEP", 70), ("debt_fund", 30)],
        3: [("DEP", 30), ("debt_fund", 40), ("hybrid_fund", 30)],
        5: [("POST", 30), ("debt_fund", 30), ("hybrid_fund", 20), ("index_fund", 20)],
        10: [("LONG", 30), ("debt_fund", 20), ("hybrid_fund", 20), ("index_fund", 30)],
    },
}

RISK_LINE = {"safe": "risk_safe", "balanced": "risk_balanced", "growth": "risk_growth"}


@dataclass
class Line:
    product: str
    weight: int
    amount: int
    kind: str  # "fixed" or "market"
    invested: int
    value: dict  # {"fixed": n} or {"bad": n, "normal": n, "good": n}
    rate: float | dict
    notes: list[str]
    payout_quarterly: int | None = None


def bucket(years: int) -> int:
    """Market ranges and allocations are set for 1, 3, 5 and 10+ years."""
    if years >= 10:
        return 10
    if years >= 5:
        return 5
    if years >= 3:
        return 3
    return 1


def _resolve(placeholder: str, invest_type: str) -> str:
    monthly = invest_type == "monthly"
    return {
        "DEP": "bank_rd" if monthly else "bank_fd",
        "POST": "po_rd" if monthly else "nsc",
        "LONG": "ppf" if monthly else "nsc",
    }.get(placeholder, placeholder)


def _template(req: PlanRequest, plan_id: str) -> list[tuple[str, int]]:
    if req.stage == "retired":
        table = RETIRED_ONETIME if req.invest_type == "onetime" else RETIRED_MONTHLY
    else:
        table = ALLOCATIONS
    return [(_resolve(p, req.invest_type), w) for p, w in table[plan_id][bucket(req.years)]]


def _split(total: int, weights: list[int]) -> list[int]:
    """Split rupees by percentage. Whole rupees; the last part takes the remainder."""
    parts = [total * w // 100 for w in weights]
    parts[-1] += total - sum(parts)
    return parts


def _apply_caps(req: PlanRequest, rates: RatesDoc, lines: list[tuple[str, int, int]]) -> tuple[list[tuple[str, int, int]], list[str]]:
    """Move money over legal limits (PPF yearly cap, SCSS cap) into a bank deposit."""
    notes: list[str] = []
    out: list[tuple[str, int, int]] = []
    overflow = 0
    for product, weight, amount in lines:
        if product == "ppf" and req.invest_type == "monthly":
            cap = rates.limits.ppf_max_per_year // 12
            if amount > cap:
                overflow += amount - cap
                amount = cap
                notes.append("ppf_cap_overflow")
        if product == "scss":
            cap = rates.limits.scss_max
            if amount > cap:
                overflow += amount - cap
                amount = cap
                notes.append("scss_cap_overflow")
        out.append((product, weight, amount))
    if overflow:
        dep = "bank_rd" if req.invest_type == "monthly" else "bank_fd"
        for i, (product, weight, amount) in enumerate(out):
            if product == dep:
                out[i] = (product, weight, amount + overflow)
                break
        else:
            out.append((dep, 0, overflow))
    return out, notes


def _fixed_value(product: str, amount: int, req: PlanRequest, rates: RatesDoc) -> tuple[float, float, list[str], int | None]:
    rate = rates.fixed[product].rate
    months = req.years * 12
    notes: list[str] = []
    payout = None
    if req.invest_type == "monthly":
        if product == "ppf":
            value = ins.ppf_maturity(amount * 12, rate, req.years)
            notes.append("ppf_lockin")
        else:
            value = ins.rd_maturity(amount, rate, months)
            if product == "po_rd" and req.years > 5:
                notes.append("renew_assumed")
    else:
        if product == "bank_fd":
            value = ins.fd_maturity(amount, rate, req.years)
            if req.years > 5:
                notes.append("renew_assumed")
        elif product == "nsc":
            value = ins.nsc_maturity(amount, rate, req.years)
            if req.years > 5:
                notes.append("renew_assumed")
        elif product == "scss":
            value = ins.scss_total_value(amount, rate, req.years)
            payout = to_rupees(ins.scss_quarterly_payout(amount, rate))
            notes.append("scss_payout")
            if req.years > 5:
                notes.append("renew_assumed")
        else:  # pragma: no cover - guarded by templates
            raise ValueError(product)
    return value, rate, notes, payout


def _market_value(product: str, amount: int, req: PlanRequest, rates: RatesDoc) -> tuple[dict, dict]:
    rng = rates.market[product].returns[str(bucket(req.years))]
    out = {}
    for case in ("bad", "normal", "good"):
        r = getattr(rng, case)
        if req.invest_type == "monthly":
            out[case] = ins.sip_future_value(amount, r, req.years * 12)
        else:
            out[case] = ins.lumpsum_future_value(amount, r, req.years)
    return out, rng.model_dump()


def build_plan(req: PlanRequest, rates: RatesDoc, plan_id: str) -> dict:
    template = _template(req, plan_id)
    amounts = _split(req.amount, [w for _, w in template])
    raw = [(p, w, a) for (p, w), a in zip(template, amounts)]
    raw, cap_notes = _apply_caps(req, rates, raw)

    months = req.years * 12
    lines: list[Line] = []
    for product, weight, amount in raw:
        if amount <= 0:
            continue
        invested = amount * months if req.invest_type == "monthly" else amount
        if product in FIXED_PRODUCTS:
            value, rate, notes, payout = _fixed_value(product, amount, req, rates)
            lines.append(Line(product, weight, amount, "fixed", invested, {"fixed": to_rupees(value)}, rate, notes, payout))
        else:
            values, rng = _market_value(product, amount, req, rates)
            lines.append(
                Line(product, weight, amount, "market", invested, {k: to_rupees(v) for k, v in values.items()}, rng, [])
            )

    total_invested = sum(line.invested for line in lines)
    fixed_total = sum(line.value["fixed"] for line in lines if line.kind == "fixed")
    totals = {}
    for case in ("bad", "normal", "good"):
        totals[case] = fixed_total + sum(line.value[case] for line in lines if line.kind == "market")
    has_market = any(line.kind == "market" for line in lines)

    cases = ("bad", "normal", "good") if has_market else ("fixed",)
    after_tax = None
    if req.tax is not None:
        after_tax = {}
        for case in cases:
            key = case if has_market else "fixed"
            rows = [
                (line.product, line.invested, line.value["fixed"] if line.kind == "fixed" else line.value[key])
                for line in lines
            ]
            after_tax[case] = to_rupees(after_tax_total(rows, req.years, req.tax, rates.tax))

    inflation = rates.inflation.rate
    deflator = (1 + inflation / 100) ** req.years
    reported_pre = {"fixed": fixed_total} if not has_market else totals
    in_todays_money = {k: to_rupees(v / deflator) for k, v in (after_tax or reported_pre).items()}

    plan_notes = list(dict.fromkeys(cap_notes))
    if has_market:
        plan_notes.append("past_returns")
        if req.years < 3:
            plan_notes.append("short_horizon_market")
        if totals["bad"] < total_invested:
            plan_notes.append("bad_year_loss")

    reported = {"fixed": fixed_total} if not has_market else totals
    return {
        "id": plan_id,
        "risk_line": RISK_LINE[plan_id],
        "lines": [line.__dict__ for line in lines],
        "total_invested": total_invested,
        "has_market": has_market,
        "totals": reported,
        "gain": {k: v - total_invested for k, v in reported.items()},
        "after_tax": after_tax,
        "in_todays_money": in_todays_money,
        "notes": plan_notes,
    }


def recommend(req: PlanRequest) -> tuple[str, list[str]]:
    reasons: list[str] = []
    if req.risk == 0:
        choice = "safe"
        reasons.append("rec_cant_lose")
    elif req.risk == 1:
        choice = "balanced" if req.years >= 3 else "safe"
    else:
        choice = "growth" if req.years >= 5 else ("balanced" if req.years >= 3 else "safe")
    if req.years < 3 and req.risk > 0:
        reasons.append("rec_short_time")
    if req.readiness.emergency_fund in ("no", "unsure") and choice == "growth":
        choice = "balanced"
        reasons.append("rec_no_emergency")
    if not reasons:
        reasons.append(f"rec_match_{choice}")
    return choice, reasons


def readiness_steps(req: PlanRequest) -> list[str]:
    """Things to fix before investing. Empty list means ready."""
    steps = []
    r = req.readiness
    if r.emergency_fund in ("no", "unsure"):
        steps.append("step_emergency_fund")
    if r.health_insurance in ("no", "unsure"):
        steps.append("step_health_insurance")
    if req.stage in ("early", "mid") and r.term_insurance in ("no", "unsure"):
        steps.append("step_term_insurance")
    return steps


def build_all(req: PlanRequest, rates: RatesDoc) -> dict:
    return _response(req, rates, [build_plan(req, rates, pid) for pid in PLAN_IDS])


def _savings(req: PlanRequest, rates: RatesDoc, amount: int) -> dict:
    rate = rates.fixed["savings"].rate
    if req.invest_type == "monthly":
        value = ins.rd_maturity(amount, rate, req.years * 12)
        invested = amount * req.years * 12
    else:
        value = ins.fd_maturity(amount, rate, req.years)
        invested = amount
    if req.tax is not None:
        value = after_tax_total([("savings", invested, value)], req.years, req.tax, rates.tax)
    deflator = (1 + rates.inflation.rate / 100) ** req.years
    return {"value": to_rupees(value), "in_todays_money": to_rupees(value / deflator), "invested": invested}


def _response(req: PlanRequest, rates: RatesDoc, plans: list[dict]) -> dict:
    recommended, reasons = recommend(req)
    savings = _savings(req, rates, req.amount)
    notes = []
    if req.tax == "unsure":
        notes.append("tax_unsure")
    if req.tax is not None:
        notes.append("tax_assumptions")
    return {
        "input": req.model_dump(),
        "plans": plans,
        "recommended": recommended,
        "recommended_reasons": reasons,
        "readiness_steps": readiness_steps(req),
        "savings_account_value": savings["value"],
        "savings_account_today": savings["in_todays_money"],
        "inflation_rate": rates.inflation.rate,
        "today_value_of_target": None,
        "notes": notes,
        "rates_updated_on": rates.updated_on.isoformat(),
    }


def _goal_metric(plan: dict) -> int:
    """What a goal is measured against: the normal case, after tax when known."""
    source = plan["after_tax"] or plan["totals"]
    return source.get("normal", source.get("fixed"))


def solve_goal(goal: GoalRequest, rates: RatesDoc) -> dict:
    """Find, for each plan, the smallest amount (rounded up to ₹100) that reaches the target."""
    base = dict(
        stage=goal.stage, invest_type=goal.invest_type, years=goal.years, risk=goal.risk,
        readiness=goal.readiness, tax=goal.tax,
    )
    plans = []
    needed: dict[str, int] = {}
    for pid in PLAN_IDS:
        trial = 100_000
        for _ in range(8):
            plan = build_plan(PlanRequest(amount=trial, **base), rates, pid)
            got = _goal_metric(plan)
            if got <= 0:
                break
            guess = math.ceil(trial * goal.target / got / 100) * 100
            guess = max(100, min(guess, 10_00_00_000))
            if guess == trial:
                break
            trial = guess
        plan = build_plan(PlanRequest(amount=trial, **base), rates, pid)
        while _goal_metric(plan) < goal.target and trial < 10_00_00_000:
            trial += 100
            plan = build_plan(PlanRequest(amount=trial, **base), rates, pid)
        plan["needed"] = trial
        needed[pid] = trial
        plans.append(plan)

    rec_req = PlanRequest(amount=needed["safe"], **base)
    out = _response(rec_req, rates, plans)
    rec = out["recommended"]
    out["input"] = goal.model_dump()
    out["needed"] = needed
    out["target"] = goal.target
    deflator = (1 + rates.inflation.rate / 100) ** goal.years
    out["today_value_of_target"] = to_rupees(goal.target / deflator)
    savings = _savings(PlanRequest(amount=needed[rec], **base), rates, needed[rec])
    out["savings_account_value"] = savings["value"]
    out["savings_account_today"] = savings["in_todays_money"]
    return out
