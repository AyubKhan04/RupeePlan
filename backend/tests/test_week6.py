"""Week 6: travel planner."""

import re

import pytest
from fastapi.testclient import TestClient

from app import admin
from app.engine import travel
from app.main import create_app
from app.travel_schemas import TripRequest
from app.travel_store import TravelStore

PASSWORD = "correct-horse-battery-staple"


@pytest.fixture()
def tstore(tmp_path):
    return TravelStore(tmp_path / "t.db")


@pytest.fixture()
def doc(tstore):
    return tstore.current()


@pytest.fixture()
def client(store, tstore, monkeypatch):
    monkeypatch.setenv("ADMIN_PASSWORD", PASSWORD)
    monkeypatch.setenv("COOKIE_SECURE", "0")
    admin.failed_logins.reset()
    return TestClient(create_app(store, travel_store=tstore))


def trip(**kw):
    base = dict(origin="chennai", stops=[{"city": "munnar", "days": 3}, {"city": "alleppey", "days": 2}], people=2, level="mid", month=12)
    base.update(kw)
    return TripRequest(**base)


def test_seed_is_valid(doc):
    assert len(doc.cities) >= 40
    for cid, c in doc.cities.items():
        assert c.highlights, cid
        assert c.best_months, cid


def test_distance(doc):
    d = travel.distance_km(doc.cities["chennai"], doc.cities["bengaluru"])
    assert 280 < d < 300  # straight line is about 290 km
    d = travel.distance_km(doc.cities["delhi"], doc.cities["mumbai"])
    assert 1130 < d < 1170


def test_totals_add_up(doc):
    r = travel.plan_trip(trip(), doc)
    t = r["totals"]
    assert t["travel"] == sum(l["total"] for l in r["legs"])
    assert t["places"] == sum(p["total"] for p in r["places"])
    assert abs(t["total"] - (t["travel"] + t["places"] + t["buffer"])) <= 100
    assert t["per_person"] == pytest.approx(t["total"] / 2, abs=100)
    assert r["days"] == 5 and len(r["day_plan"]) == 5
    assert r["day_plan"][-1]["depart"] is True
    for p in r["places"]:
        assert p["total"] == sum(p["items"].values())


def test_route_goes_home(doc):
    r = travel.plan_trip(trip(), doc)
    assert [(l["from"], l["to"]) for l in r["legs"]] == [("chennai", "munnar"), ("munnar", "alleppey"), ("alleppey", "chennai")]


def test_more_people_cost_more_but_less_each(doc):
    two = travel.plan_trip(trip(people=2), doc)["totals"]
    four = travel.plan_trip(trip(people=4), doc)["totals"]
    assert four["total"] > two["total"]
    assert four["per_person"] <= two["per_person"] * 1.05


def test_levels_ordered(doc):
    totals = [travel.plan_trip(trip(level=lvl), doc)["totals"]["total"] for lvl in ("budget", "mid", "comfort")]
    assert totals[0] < totals[1] < totals[2]


def test_peak_season_costs_more(doc):
    peak = travel.plan_trip(trip(stops=[{"city": "goa", "days": 4}], month=12), doc)
    calm = travel.plan_trip(trip(stops=[{"city": "goa", "days": 4}], month=3), doc)
    assert peak["places"][0]["season"] == "peak" and calm["places"][0]["season"] == "best"
    assert peak["places"][0]["items"]["stay"] > calm["places"][0]["items"]["stay"]


def test_avoid_month_flagged(doc):
    r = travel.plan_trip(trip(stops=[{"city": "goa", "days": 3}], month=7), doc)
    assert r["places"][0]["season"] == "avoid" and r["places"][0]["avoid_reason"] == "monsoon"


def test_island_is_flight_only(doc):
    r = travel.plan_trip(trip(origin="bengaluru", stops=[{"city": "port_blair", "days": 4}]), doc)
    assert {o["mode"] for o in r["legs"][0]["options"]} == {"flight"}


def test_no_railway_means_no_train(doc):
    opts = travel.plan_trip(trip(origin="delhi", stops=[{"city": "leh", "days": 5}], month=7), doc)["legs"][0]["options"]
    modes = {o["mode"] for o in opts}
    assert "train" not in modes and "flight" in modes


def test_short_hop_and_long_trip_options(doc):
    near = travel.leg_options(doc.cities["chennai"], doc.cities["pondicherry"], "mid", 2, doc.fares, 1.0)
    assert "flight" not in {o["mode"] for o in near}
    far = travel.leg_options(doc.cities["delhi"], doc.cities["kochi"], "comfort", 2, doc.fares, 1.0)
    assert "bus" not in {o["mode"] for o in far}  # over the bus limit
    assert sum(o["recommended"] for o in far) == 1
    rec = next(o for o in far if o["recommended"])
    assert rec["mode"] == "flight"  # comfort values time over a 40-hour train ride


def test_hotel_gst_switches(doc):
    cheap = travel.plan_trip(trip(level="budget"), doc)["places"][0]
    dear = travel.plan_trip(trip(level="comfort", stops=[{"city": "goa", "days": 2}], month=12), doc)["places"][0]
    assert cheap["gst_pct"] == 5 and dear["gst_pct"] == 18


def test_realistic_ranges(doc):
    """Sanity bounds so a bad edit to the estimates is caught."""
    r = travel.plan_trip(trip(), doc)  # Kerala 5 days, 2 people, mid, December
    assert 35_000 < r["totals"]["total"] < 90_000
    goa = travel.plan_trip(trip(origin="delhi", stops=[{"city": "goa", "days": 5}], people=4, level="budget", month=2), doc)
    assert 2000 < goa["totals"]["per_person_day"] < 5000


def test_long_journey_gives_light_first_day(doc):
    r = travel.plan_trip(trip(origin="delhi", stops=[{"city": "goa", "days": 3}], level="budget"), doc)
    assert r["day_plan"][0]["highlight"] is None and r["day_plan"][1]["highlight"]


def test_request_limits():
    with pytest.raises(ValueError):
        trip(stops=[{"city": "goa", "days": 15}, {"city": "ooty", "days": 15}, {"city": "munnar", "days": 1}])
    with pytest.raises(ValueError):
        trip(people=0)
    with pytest.raises(ValueError):
        trip(stops=[])


def test_api(client):
    places = client.get("/api/travel/places").json()["places"]
    assert any(p["id"] == "goa" for p in places)
    r = client.post("/api/travel/plan", json=trip().model_dump())
    assert r.status_code == 200 and r.json()["totals"]["total"] > 0
    bad = trip().model_dump()
    bad["origin"] = "atlantis"
    assert client.post("/api/travel/plan", json=bad).status_code == 422
    bad["origin"] = "chennai"
    bad["extra"] = 1
    assert client.post("/api/travel/plan", json=bad).status_code == 422


def test_trip_plan_code(client):
    data = trip().model_dump()
    r = client.post("/api/plan-codes", json={"kind": "trip", "data": data})
    assert r.status_code == 201
    got = client.get(f"/api/plan-codes/{r.json()['code']}").json()
    assert got["kind"] == "trip" and got["data"] == data
    assert client.post("/api/plan-codes", json={"kind": "trip", "data": {**data, "origin": "nowhere"}}).status_code == 422
    assert client.post("/api/plan-codes", json={"kind": "plan", "data": {"name": "x"}}).status_code == 422


def test_admin_travel_edit_and_restore(client, tstore):
    client.post("/admin/login", data={"password": PASSWORD}, follow_redirects=False)
    page = client.get("/admin/travel").text
    csrf = re.search(r'name="csrf_token" value="([^"]+)"', page).group(1)
    fields = dict(re.findall(r'name="((?:costs|fares|city)\.[a-z_.0-9]+)" value="([^"]*)"', page))
    fields["city.goa.cost_index"] = "1.5"
    fields["city.goa.avoid"] = "6:monsoon, 7:monsoon"
    r = client.post("/admin/travel", data={**fields, "csrf_token": csrf, "note": "Goa check"})
    assert r.status_code == 200 and "Saved" in r.text
    assert tstore.current().cities["goa"].cost_index == 1.5
    assert tstore.current().cities["goa"].avoid == {"6": "monsoon", "7": "monsoon"}
    assert tstore.current().cities["leh"].rail_km is None  # empty box stays "no railway"

    bad = {**fields, "csrf_token": csrf, "city.goa.best_months": "13"}
    assert client.post("/admin/travel", data=bad).status_code == 400
    assert client.post("/admin/travel", data={**fields, "csrf_token": "wrong"}).status_code == 403

    first = tstore.history()[-1]["id"]
    client.post(f"/admin/travel/restore/{first}", data={"csrf_token": csrf})
    assert tstore.current().cities["goa"].cost_index == 1.35
