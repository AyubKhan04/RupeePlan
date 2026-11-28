"""Trip budget: getting there, stay, food, local travel, tickets, hidden costs, totals and a day plan.

All amounts are estimates from the curated table in data/travel.seed.json (editable on
the admin page). They are meant to be within about ±15% of real spending for a typical
trip booked a few weeks ahead. Live prices come later.
"""

from __future__ import annotations

import math
from concurrent.futures import ThreadPoolExecutor

from ..travel_schemas import City, Fares, TravelDoc, TripRequest

TRAIN_CLASS = {"budget": "sleeper", "mid": "3ac", "comfort": "2ac"}
BUS_CLASS = {"budget": "ordinary", "mid": "ac_sleeper", "comfort": "ac_sleeper"}
# How much an hour of travel time is "worth" to each traveller when picking the best option.
TIME_VALUE = {"budget": 40, "mid": 150, "comfort": 400}
MIN_FLIGHT_KM = 300
CAB_SEATS = 4
ROOM_SIZE = 2


def distance_km(a: City, b: City) -> float:
    """Straight-line (great-circle) distance."""
    r = 6371.0
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    dp, dl = p2 - p1, math.radians(b.lon - a.lon)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def round10(x: float) -> int:
    return int(round(x / 10.0)) * 10


def round100(x: float) -> int:
    return int(round(x / 100.0)) * 100


def season(city: City, month: int) -> str:
    if str(month) in city.avoid:
        return "avoid"
    if month in city.peak_months:
        return "peak"
    if month in city.best_months:
        return "best"
    return "ok"


def leg_options(frm: City, to: City, level: str, people: int, fares: Fares, fare_mult: float) -> list[dict]:
    """Ways to get from one place to the next, cost per person one way."""
    straight = distance_km(frm, to)
    road = straight * fares.road_factor
    vehicles = math.ceil(people / CAB_SEATS)
    opts: list[dict] = []

    if straight < 40:
        # Next door: a shared cab.
        cost = road * fares.airport_transfer_per_km * vehicles / people
        opts.append({"mode": "cab", "class": None, "per_person": round10(max(cost, 100)), "hours": round(road / 35, 1), "km": round(road)})
        return _pick(opts, level)

    if frm.rail_km is not None and to.rail_km is not None and not frm.island and not to.island:
        cls = TRAIN_CLASS[level]
        rail_km = max(road - frm.rail_km - to.rail_km, road * 0.5)
        fare = max(fares.train_min[cls], fares.train_per_km[cls] * rail_km)
        connect_km = frm.rail_km + to.rail_km
        connect = connect_km * fares.bus_per_km["ordinary"]
        opts.append({
            "mode": "train", "class": cls,
            "per_person": round10(fare + connect + fares.booking_fee_train),  # train fares are fixed by Indian Railways
            "hours": round(rail_km / fares.train_kmph + connect_km / fares.bus_kmph + (1 if connect_km else 0), 1),
            "km": round(rail_km + connect_km),
            "connect_km": round(connect_km),
        })

    if not frm.island and not to.island and road <= fares.bus_max_km:
        cls = BUS_CLASS[level]
        opts.append({
            "mode": "bus", "class": cls,
            "per_person": round10(fares.bus_per_km[cls] * road + fares.booking_fee_bus),
            "hours": round(road / fares.bus_kmph, 1),
            "km": round(road),
        })

    if straight >= MIN_FLIGHT_KM or frm.island or to.island:
        transfer_km = frm.airport_km + to.airport_km
        transfer = (transfer_km + 30) * fares.airport_transfer_per_km * vehicles / people  # +30 km for city-to-airport rides
        fare = (fares.flight_base + fares.flight_per_km * straight) * fare_mult
        opts.append({
            "mode": "flight", "class": None,
            "per_person": round10(fare + transfer + fares.booking_fee_flight),
            "hours": round(straight / fares.flight_kmph + fares.flight_overhead_hours + transfer_km / 40, 1),
            "km": round(straight),
            "air_fare": round10(fare),
        })
    return _pick(opts, level)


def _pick(opts: list[dict], level: str) -> list[dict]:
    if not opts:
        return opts
    best = min(opts, key=lambda o: o["per_person"] + o["hours"] * TIME_VALUE[level])
    for o in opts:
        o["recommended"] = o is best
    return sorted(opts, key=lambda o: o["per_person"])


def apply_live_fares(legs_opts: list[tuple[str, str, list[dict]]], month: int, level: str, live_fare) -> None:  # noqa: ANN001
    """Swap the estimated air fare for a live one where the provider has it (fetched in parallel)."""
    wanted = [(a, b, o) for a, b, opts in legs_opts for o in opts if o["mode"] == "flight"]
    if not wanted:
        return
    with ThreadPoolExecutor(max_workers=min(6, len(wanted))) as pool:
        found = list(pool.map(lambda w: live_fare(w[0], w[1], month), wanted))
    for (_, _, o), live in zip(wanted, found):
        if live:
            o["per_person"] = round10(o["per_person"] - o["air_fare"] + live["fare"])
            o["air_fare"] = live["fare"]
            o["live"] = {"date": live["date"], "source": live["source"]}
    for _, _, opts in legs_opts:
        opts[:] = _pick(opts, level)


def plan_trip(req: TripRequest, doc: TravelDoc, live_fare=None) -> dict:  # noqa: ANN001
    """live_fare(from_id, to_id, month) -> {"fare", "date", "source"} or None, when live prices are on."""
    cities = doc.cities
    for cid in [req.origin] + [s.city for s in req.stops]:
        if cid not in cities:
            raise ValueError(f"Unknown place: {cid}")
    c, f = doc.costs, doc.fares
    people, level = req.people, req.level
    rooms = math.ceil(people / ROOM_SIZE)
    vehicles = math.ceil(people / CAB_SEATS)
    total_days = sum(s.days for s in req.stops)

    # ---- getting there, between places, and back home
    route = [req.origin] + [s.city for s in req.stops] + [req.origin]
    legs = []
    all_opts = []
    for i in range(len(route) - 1):
        a, b = cities[route[i]], cities[route[i + 1]]
        # Fares rise when either end is in its busy season.
        busy = season(a, req.month) == "peak" or season(b, req.month) == "peak"
        all_opts.append((route[i], route[i + 1], leg_options(a, b, level, people, f, c.peak_stay_multiplier if busy else 1.0)))
    if live_fare:
        apply_live_fares(all_opts, req.month, level, live_fare)
    for i, (_, _, opts) in enumerate(all_opts):
        chosen = next((o for o in opts if o.get("recommended")), None)
        legs.append({
            "from": route[i], "to": route[i + 1], "options": opts,
            "chosen": chosen["mode"] if chosen else None,
            "total": round10(chosen["per_person"] * people) if chosen else 0,
            "hours": chosen["hours"] if chosen else None,
        })

    # ---- each place
    places = []
    for s in req.stops:
        city = cities[s.city]
        ci = city.cost_index
        sea = season(city, req.month)
        stay_mult = c.peak_stay_multiplier if sea == "peak" else c.off_season_stay_multiplier if sea == "avoid" else 1.0
        room_rate = c.stay_per_room_night[level] * ci * stay_mult
        gst_pct = c.hotel_gst_low_pct if room_rate <= c.hotel_gst_threshold else c.hotel_gst_high_pct
        stay_base = room_rate * rooms * s.days
        gst = stay_base * gst_pct / 100
        food = c.food_per_person_day[level] * ci * people * s.days
        if level == "comfort":
            local = c.cab_per_day * ci * vehicles * s.days
        else:
            local = c.local_per_person_day[level] * ci * people * s.days
        sights = city.sights_per_day * c.sights_multiplier[level] * people * s.days
        extras = c.small_extras_per_person_day * people * s.days
        items = {
            "stay": round10(stay_base), "food": round10(food), "local": round10(local),
            "sights": round10(sights), "hotel_tax": round10(gst), "extras": round10(extras),
        }
        places.append({
            "city": s.city, "days": s.days, "season": sea, "avoid_reason": city.avoid.get(str(req.month)),
            "best_months": city.best_months, "room_rate": round10(room_rate), "rooms": rooms, "gst_pct": gst_pct,
            "items": items, "total": sum(items.values()),
            "shared": round10(stay_base + gst + (local if level == "comfort" else 0)),
        })

    travel_total = sum(l["total"] for l in legs)
    places_total = sum(p["total"] for p in places)
    booking_fees = sum(
        {"train": f.booking_fee_train, "bus": f.booking_fee_bus, "flight": f.booking_fee_flight}.get(l["chosen"] or "", 0) * people for l in legs
    )
    subtotal = travel_total + places_total
    buffer = round100(subtotal * c.buffer_pct / 100)
    total = round100(subtotal + buffer)
    shared = sum(p["shared"] for p in places)

    return {
        "people": people, "level": level, "month": req.month, "rooms": rooms, "days": total_days,
        "legs": legs, "places": places,
        "totals": {
            "travel": travel_total, "places": places_total, "buffer": buffer, "buffer_pct": c.buffer_pct, "total": total,
            "per_person": round100(total / people), "per_day": round100(total / total_days),
            "per_person_day": round10(total / people / total_days),
        },
        "hidden": {
            "hotel_tax": sum(p["items"]["hotel_tax"] for p in places),
            "extras": sum(p["items"]["extras"] for p in places),
            "booking_fees": round10(booking_fees),
            "buffer": buffer,
        },
        "split": {
            "per_person": round100(total / people),
            "shared_per_person": round10(shared / people),
            "own_per_person": round10((total - shared) / people),
            "per_room": round100(total / rooms) if rooms > 1 else None,
        },
        "day_plan": day_plan(req, doc, legs),
        "updated_on": doc.updated_on.isoformat(),
    }


def day_plan(req: TripRequest, doc: TravelDoc, legs: list[dict]) -> list[dict]:
    """One line per day: travel in, a highlight to see, and the trip home on the last day."""
    days = []
    n = 1
    for i, s in enumerate(req.stops):
        city = doc.cities[s.city]
        arrive_hours = legs[i]["hours"] or 0
        hl = city.highlights
        for d in range(s.days):
            entry = {"day": n, "city": s.city, "travel_from": None, "highlight": None, "depart": False}
            if d == 0:
                entry["travel_from"] = legs[i]["from"]
                entry["travel_hours"] = arrive_hours
                # After a long journey, only a light first day.
                entry["highlight"] = hl[0] if arrive_hours <= 8 else None
            else:
                idx = d if arrive_hours <= 8 else d - 1
                entry["highlight"] = hl[idx % len(hl)]
            if i == len(req.stops) - 1 and d == s.days - 1:
                entry["depart"] = True
            days.append(entry)
            n += 1
    return days


def places_list(doc: TravelDoc) -> list[dict]:
    """Places for the form, sorted by name."""
    return sorted(
        ({"id": cid, "name": c.name, "state": c.state, "best_months": c.best_months} for cid, c in doc.cities.items()),
        key=lambda x: x["name"],
    )


def save_for_trip(target: int, months: int, rd_rate: float, savings_rate: float) -> dict:
    """Monthly amount to reach a trip budget: a bank RD for 6 months or more, else a savings account.

    Rounded up to the next ₹100 so the goal is always reached.
    """
    from .instruments import rd_maturity

    if months >= 6:
        product, rate = "bank_rd", rd_rate
        per_rupee = rd_maturity(1, rate, months)
    else:
        product, rate = "savings", savings_rate
        per_rupee = months * (1 + savings_rate / 100 * months / 24)  # simple interest, money in for half the time on average
    monthly = math.ceil(target / per_rupee / 100) * 100
    final = rd_maturity(monthly, rate, months) if product == "bank_rd" else monthly * per_rupee
    return {
        "product": product, "rate": rate, "months": months, "target": target, "monthly": monthly,
        "paid_in": monthly * months, "final": round10(final), "interest": round10(final - monthly * months),
    }
