"""Request and response shapes, with strict limits on every input."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Stage = Literal["student", "early", "mid", "retired"]
InvestType = Literal["monthly", "onetime"]
Answer = Literal["yes", "no", "unsure"]
TaxBand = Literal["upto12", "12to16", "16to20", "20to24", "above24", "unsure"]

FIXED_KEYS = ("bank_fd", "bank_rd", "po_rd", "ppf", "nsc", "scss", "pomis", "savings")
MARKET_KEYS = ("index_fund", "flexi_cap", "hybrid_fund", "debt_fund", "gold_fund")
HORIZONS = ("1", "3", "5", "10")


class Readiness(BaseModel):
    model_config = ConfigDict(extra="forbid")
    emergency_fund: Answer | None = None
    health_insurance: Answer | None = None
    term_insurance: Answer | None = None


class PlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    stage: Stage
    invest_type: InvestType
    amount: int = Field(ge=100, le=10_00_00_000, description="Rupees, per month or one time")
    years: int = Field(ge=1, le=30)
    risk: Literal[0, 1, 2] = Field(description="0 = can't lose money, 1 = small ups and downs, 2 = big ups and downs")
    readiness: Readiness = Field(default_factory=Readiness)
    tax: TaxBand | None = Field(default=None, description="Yearly income band, for after-tax returns")


class GoalRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    stage: Stage
    invest_type: InvestType = "monthly"
    target: int = Field(ge=1000, le=100_00_00_000, description="Rupees needed at the end")
    years: int = Field(ge=1, le=30)
    risk: Literal[0, 1, 2] = 1
    readiness: Readiness = Field(default_factory=Readiness)
    tax: TaxBand | None = None


# ---------- Rates document (what the admin page edits) ----------


class FixedRate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    rate: float = Field(ge=0, le=20)
    source: str = Field(min_length=1, max_length=300)
    updated_on: date


class Range(BaseModel):
    model_config = ConfigDict(extra="forbid")
    bad: float = Field(ge=-60, le=60)
    normal: float = Field(ge=-60, le=60)
    good: float = Field(ge=-60, le=80)

    @field_validator("good")
    @classmethod
    def ordered(cls, good: float, info):  # noqa: ANN001
        bad = info.data.get("bad")
        normal = info.data.get("normal")
        if bad is not None and normal is not None and not (bad <= normal <= good):
            raise ValueError("Bad year must be ≤ normal year ≤ good year")
        return good


class MarketRate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(min_length=1, max_length=300)
    updated_on: date
    returns: dict[Literal["1", "3", "5", "10"], Range]

    @field_validator("returns")
    @classmethod
    def all_horizons(cls, v: dict) -> dict:
        missing = [h for h in HORIZONS if h not in v]
        if missing:
            raise ValueError(f"Missing horizons: {missing}")
        return v


class Limits(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ppf_max_per_year: int = Field(ge=500, le=10_00_000)
    scss_max: int = Field(ge=1000, le=1_00_00_000)
    pomis_max: int = Field(default=900000, ge=1000, le=1_00_00_000)


class GoldPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: date
    price: int = Field(ge=1000, le=10_00_000, description="₹ per 10 g, 24 carat")


class Gold(BaseModel):
    model_config = ConfigDict(extra="forbid")
    source: str = Field(default="IBJA 24K benchmark per 10 g", max_length=300)
    updated_on: date = date(2026, 11, 28)
    history: list[GoldPoint] = Field(default_factory=list, max_length=2000)


class TaxRules(BaseModel):
    """Tax rules as of Budget 2025 (new regime). Editable on the admin page after each Budget."""

    model_config = ConfigDict(extra="forbid")
    equity_ltcg: float = Field(default=12.5, ge=0, le=50)
    equity_stcg: float = Field(default=20.0, ge=0, le=50)
    equity_ltcg_exemption: int = Field(default=125000, ge=0, le=10_00_000)
    gold_ltcg: float = Field(default=12.5, ge=0, le=50)
    cess: float = Field(default=4.0, ge=0, le=10)
    source: str = Field(default="Income Tax Act as amended by the Finance Act 2025 (new regime)", max_length=300)
    updated_on: date = date(2026, 11, 28)


class RatesDoc(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = 1
    updated_on: date
    fixed: dict[str, FixedRate]
    market: dict[str, MarketRate]
    inflation: FixedRate
    limits: Limits
    tax: TaxRules = Field(default_factory=TaxRules)
    gold: Gold = Field(default_factory=Gold)

    @field_validator("fixed")
    @classmethod
    def fixed_keys(cls, v: dict) -> dict:
        if set(v) != set(FIXED_KEYS):
            raise ValueError(f"Fixed rates must be exactly {FIXED_KEYS}")
        return v

    @field_validator("market")
    @classmethod
    def market_keys(cls, v: dict) -> dict:
        if set(v) != set(MARKET_KEYS):
            raise ValueError(f"Market rates must be exactly {MARKET_KEYS}")
        return v


# ---------- Week 4 tools ----------


class RetirementRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    corpus: int = Field(ge=10_000, le=100_00_00_000)
    monthly_need: int | None = Field(default=None, ge=1000, le=1_00_00_000)
    tax: TaxBand | None = None


class RentBuyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    price: int = Field(ge=1_00_000, le=100_00_00_000)
    down_pct: float = Field(default=20, ge=0, le=100)
    loan_rate: float = Field(default=8.5, ge=0, le=25)
    loan_years: int = Field(default=20, ge=1, le=30)
    rent: int = Field(ge=500, le=1_00_00_000)
    years: int = Field(default=15, ge=1, le=30)
    rent_growth: float = Field(default=5, ge=0, le=20)
    price_growth: float = Field(default=5, ge=-10, le=20)
    invest_return: float = Field(default=10, ge=0, le=20)


class LoanInvestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    balance: int = Field(ge=10_000, le=100_00_00_000)
    loan_rate: float = Field(ge=0, le=36)
    months_left: int = Field(ge=1, le=360)
    extra: int = Field(ge=100, le=100_00_00_000)
    extra_type: Literal["onetime", "monthly"] = "onetime"
    risk: Literal[0, 1, 2] = 1
    tax: TaxBand | None = None


# ---------- Week 5: scam check, plan codes, feedback, usage counts ----------

class ScamCheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=5, max_length=5000)
    lang: str = Field(default="en", pattern=r"^[a-z]{2,3}$")
    use_ai: bool = True


class SavedAnswers(BaseModel):
    """Only the choices made in the planner. Nothing that identifies a person."""

    model_config = ConfigDict(extra="forbid")
    mode: Literal["invest", "goal"] | None = None
    stage: Stage | None = None
    emergency_fund: Answer | None = None
    health_insurance: Answer | None = None
    term_insurance: Answer | None = None
    invest_type: InvestType | None = None
    amount: int | None = Field(default=None, ge=100, le=10_00_00_000)
    years: int | None = Field(default=None, ge=1, le=30)
    risk: Literal[0, 1, 2] | None = None
    tax: TaxBand | None = None
    goal: Literal["bike", "laptop", "education", "home", "trip", "wedding", "other"] | None = None
    target: int | None = Field(default=None, ge=1000, le=100_00_00_000)


class PlanCodeRequest(BaseModel):
    """kind "plan": investment answers. kind "trip": a trip request (checked against TripRequest)."""

    model_config = ConfigDict(extra="forbid")
    kind: Literal["plan", "trip"] = "plan"
    data: dict


class FeedbackRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    page: str = Field(pattern=r"^/[a-z0-9/\-]{0,60}$")
    vote: Literal[1, -1]
    comment: str = Field(default="", max_length=500)
    lang: str = Field(default="en", pattern=r"^[a-z]{2,3}$")


class EventRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(max_length=40)


# ---------- Week 7: save for a trip, read aloud ----------


class TripSaveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target: int = Field(ge=500, le=1_00_00_000)
    months: int = Field(ge=1, le=60)


class TtsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(min_length=1, max_length=1500)
    lang: str = Field(default="en", pattern=r"^[a-z]{2,3}$")
