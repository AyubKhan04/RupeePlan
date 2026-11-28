"""Live flight fares for the trip planner, when a provider key is set.

Off unless DUFFEL_ACCESS_TOKEN is set; then the cheapest economy fare for one adult on the
15th of the travel month (or the next year's, if that's under a week away) replaces the
estimate for flight legs. Anything that fails, is slow, or isn't in rupees falls back to
the estimate quietly. Results are cached for 6 hours to keep costs and waiting down.

Trains, buses and hotels stay estimates: there is no open live-price service for them in
India; the planner links to IRCTC, redBus and Google Hotels to check.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
import urllib.error
import urllib.request
from datetime import date, timedelta

log = logging.getLogger(__name__)

DUFFEL_URL = "https://api.duffel.com/air/offer_requests?return_offers=true&supplier_timeout=8000"
CACHE_SECONDS = 6 * 60 * 60
TIMEOUT = 12

# Nearest airport with regular flights, for each place in the travel data.
AIRPORTS = {
    "chennai": "MAA", "mumbai": "BOM", "delhi": "DEL", "bengaluru": "BLR", "hyderabad": "HYD",
    "kolkata": "CCU", "pune": "PNQ", "ahmedabad": "AMD", "jaipur": "JAI", "kochi": "COK",
    "coimbatore": "CJB", "madurai": "IXM", "lucknow": "LKO", "chandigarh": "IXC", "bhubaneswar": "BBI",
    "guwahati": "GAU", "thiruvananthapuram": "TRV", "goa": "GOI", "mysuru": "MYQ", "ooty": "CJB",
    "munnar": "COK", "alleppey": "COK", "kodaikanal": "IXM", "pondicherry": "MAA", "kanyakumari": "TRV",
    "rameswaram": "IXM", "hampi": "HBX", "coorg": "MYQ", "udaipur": "UDR", "jaisalmer": "JSA",
    "agra": "AGR", "varanasi": "VNS", "rishikesh": "DED", "manali": "KUU", "shimla": "IXC",
    "darjeeling": "IXB", "gangtok": "IXB", "leh": "IXL", "srinagar": "SXR", "amritsar": "ATQ",
    "port_blair": "IXZ",
}

_cache: dict[tuple[str, str, str], tuple[float, int | None]] = {}
_lock = threading.Lock()


def enabled() -> bool:
    return bool(os.environ.get("DUFFEL_ACCESS_TOKEN"))


def travel_date(month: int, today: date | None = None) -> date:
    today = today or date.today()
    d = date(today.year, month, 15)
    if d < today + timedelta(days=7):
        d = date(today.year + 1, month, 15)
    return d


def cheapest_inr(payload: dict) -> int | None:
    offers = ((payload.get("data") or {}).get("offers")) or []
    prices = []
    for o in offers:
        try:
            if o.get("total_currency") == "INR":
                prices.append(float(o["total_amount"]))
        except (KeyError, TypeError, ValueError):
            continue
    best = min(prices, default=None)
    return round(best) if best and 500 <= best <= 5_00_000 else None


def _fetch(origin: str, dest: str, day: str) -> int | None:
    body = json.dumps({"data": {"slices": [{"origin": origin, "destination": dest, "departure_date": day}], "passengers": [{"type": "adult"}], "cabin_class": "economy"}}).encode()
    req = urllib.request.Request(
        DUFFEL_URL, data=body, method="POST",
        headers={
            "Authorization": f"Bearer {os.environ['DUFFEL_ACCESS_TOKEN']}",
            "Duffel-Version": "v2", "Accept": "application/json", "Content-Type": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as res:  # noqa: S310 (fixed https URL)
            return cheapest_inr(json.loads(res.read().decode("utf-8")))
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        log.warning("Live fare %s-%s failed: %s", origin, dest, exc)
        return None


def live_fare(frm: str, to: str, month: int) -> dict | None:
    if not enabled():
        return None
    origin, dest = AIRPORTS.get(frm), AIRPORTS.get(to)
    if not origin or not dest or origin == dest:
        return None
    day = travel_date(month).isoformat()
    key = (origin, dest, day)
    now = time.time()
    with _lock:
        hit = _cache.get(key)
    if hit and now - hit[0] < CACHE_SECONDS:
        fare = hit[1]
    else:
        fare = _fetch(origin, dest, day)
        with _lock:
            _cache[key] = (now, fare)
            if len(_cache) > 2000:
                _cache.pop(next(iter(_cache)))
    return {"fare": fare, "date": day, "source": "Duffel"} if fare else None
