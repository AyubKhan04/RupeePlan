"""Travel estimates (what the admin page edits) and trip requests."""

from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

Level = Literal["budget", "mid", "comfort"]
AvoidReason = Literal["monsoon", "hot", "snow"]


class City(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=60)
    state: str = Field(max_length=60)
    lat: float = Field(ge=5, le=38)
    lon: float = Field(ge=67, le=98)
    airport_km: float = Field(ge=0, le=500, description="Road km to the nearest airport (0 = in the city)")
    rail_km: float | None = Field(ge=0, le=800, description="Road km to the nearest railway station; None = no railway")
    island: bool = False
    cost_index: float = Field(ge=0.5, le=2.5, description="How costly the place is compared with an average city (1.0)")
    sights_per_day: int = Field(ge=0, le=10000, description="Entry tickets and activities per person per day (budget level)")
    best_months: list[int] = Field(default_factory=list)
    peak_months: list[int] = Field(default_factory=list)
    avoid: dict[str, AvoidReason] = Field(default_factory=dict)
    highlights: list[str] = Field(min_length=1, max_length=8)

    @field_validator("best_months", "peak_months")
    @classmethod
    def _months(cls, v: list[int]) -> list[int]:
        if any(m < 1 or m > 12 for m in v):
            raise ValueError("months are 1 to 12")
        return sorted(set(v))

    @field_validator("avoid")
    @classmethod
    def _avoid(cls, v: dict[str, str]) -> dict[str, str]:
        if any(not k.isdigit() or not 1 <= int(k) <= 12 for k in v):
            raise ValueError("months are 1 to 12")
        return v


class Costs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    stay_per_room_night: dict[Level, int]
    food_per_person_day: dict[Level, int]
    local_per_person_day: dict[Literal["budget", "mid"], int]
    cab_per_day: int = Field(ge=0)
    sights_multiplier: dict[Level, float]
    peak_stay_multiplier: float = Field(ge=1, le=3)
    off_season_stay_multiplier: float = Field(ge=0.3, le=1)
    small_extras_per_person_day: int = Field(ge=0)
    buffer_pct: float = Field(ge=0, le=50)
    hotel_gst_low_pct: float = Field(ge=0, le=30)
    hotel_gst_high_pct: float = Field(ge=0, le=30)
    hotel_gst_threshold: int = Field(ge=0)


class Fares(BaseModel):
    model_config = ConfigDict(extra="forbid")
    train_per_km: dict[Literal["sleeper", "3ac", "2ac"], float]
    train_min: dict[Literal["sleeper", "3ac", "2ac"], int]
    bus_per_km: dict[Literal["ordinary", "ac_sleeper"], float]
    flight_base: int = Field(ge=0)
    flight_per_km: float = Field(ge=0)
    airport_transfer_per_km: float = Field(ge=0)
    booking_fee_train: int = Field(ge=0)
    booking_fee_bus: int = Field(ge=0)
    booking_fee_flight: int = Field(ge=0)
    road_factor: float = Field(ge=1, le=2)
    train_kmph: float = Field(gt=0)
    bus_kmph: float = Field(gt=0)
    flight_kmph: float = Field(gt=0)
    flight_overhead_hours: float = Field(ge=0)
    bus_max_km: float = Field(ge=0)


class TravelDoc(BaseModel):
    model_config = ConfigDict(extra="forbid")
    updated_on: date
    note: str = ""
    costs: Costs
    fares: Fares
    cities: dict[str, City]

    @model_validator(mode="after")
    def _ids(self) -> "TravelDoc":
        for cid in self.cities:
            if not cid.replace("_", "").isalnum() or not cid.islower():
                raise ValueError(f"bad city id {cid}")
        return self


class Stop(BaseModel):
    model_config = ConfigDict(extra="forbid")
    city: str = Field(max_length=40)
    days: int = Field(ge=1, le=15)


class TripRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    origin: str = Field(max_length=40)
    stops: list[Stop] = Field(min_length=1, max_length=5)
    people: int = Field(ge=1, le=20)
    level: Level = "mid"
    month: int = Field(ge=1, le=12)

    @model_validator(mode="after")
    def _total(self) -> "TripRequest":
        if sum(s.days for s in self.stops) > 30:
            raise ValueError("A trip can be at most 30 days")
        return self
