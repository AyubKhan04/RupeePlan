"""Request and response shapes, with strict limits on every input."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Stage = Literal["student", "early", "mid", "retired"]
InvestType = Literal["monthly", "onetime"]
Answer = Literal["yes", "no", "unsure"]

FIXED_KEYS = ("bank_fd", "bank_rd", "po_rd", "ppf", "nsc", "scss", "savings")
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
    years: Literal[1, 3, 5, 10]
    risk: Literal[0, 1, 2] = Field(description="0 = can't lose money, 1 = small ups and downs, 2 = big ups and downs")
    readiness: Readiness = Field(default_factory=Readiness)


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


class RatesDoc(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: int = 1
    updated_on: date
    fixed: dict[str, FixedRate]
    market: dict[str, MarketRate]
    inflation: FixedRate
    limits: Limits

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
