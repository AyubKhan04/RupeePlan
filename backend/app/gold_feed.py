"""Daily gold price, fetched automatically when GOLD_API_KEY is set.

Without a key nothing runs and the price is entered on the admin rates sheet, as before.

Source: goldapi.io (XAU in INR, free plan). Its price is the international price, which
leaves out India's import duty. GOLD_PRICE_ADJUST_PCT (default 6) adds the duty so the
number lands close to the IBJA benchmark used elsewhere on the site. Compare with IBJA
after the first fetch and adjust the setting if they differ by more than about 1%.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import urllib.error
import urllib.request
from datetime import date

from .rates_store import RatesStore
from .schemas import GoldPoint

log = logging.getLogger(__name__)

URL = "https://www.goldapi.io/api/XAU/INR"
CHECK_EVERY_SECONDS = 6 * 60 * 60  # look every 6 hours; save at most once a day
KEEP_POINTS = 800


def api_key() -> str | None:
    return os.environ.get("GOLD_API_KEY") or None


def adjust_pct() -> float:
    try:
        return float(os.environ.get("GOLD_PRICE_ADJUST_PCT", "6"))
    except ValueError:
        return 6.0


def parse_price(payload: dict, adjust: float) -> int | None:
    """Price of 10 g of 24 carat gold in rupees, or None if the answer looks wrong."""
    gram = payload.get("price_gram_24k")
    if not isinstance(gram, (int, float)) or not 1000 <= gram <= 100_000:
        return None
    return round(gram * 10 * (1 + adjust / 100))


def fetch_price(key: str, timeout: float = 15) -> int | None:
    req = urllib.request.Request(URL, headers={"x-access-token": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:  # noqa: S310 (fixed https URL)
            return parse_price(json.loads(res.read().decode("utf-8")), adjust_pct())
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        log.warning("Gold price fetch failed: %s", exc)
        return None


def record(store: RatesStore, price: int, today: date | None = None) -> bool:
    """Add today's price to the rates. Returns False if today already has a price."""
    today = today or date.today()
    doc = store.current()
    if any(p.date == today for p in doc.gold.history):
        return False
    history = sorted([*doc.gold.history, GoldPoint(date=today, price=price)], key=lambda p: p.date)[-KEEP_POINTS:]
    source = doc.gold.source
    if "goldapi" not in source:
        source = f"{source}; from {today.isoformat()} fetched daily from goldapi.io plus import duty"[:300]
    gold = doc.gold.model_copy(update={"history": history, "updated_on": today, "source": source})
    store.save(doc.model_copy(update={"gold": gold}), note="Gold price fetched automatically")
    return True


def run_once(store: RatesStore, today: date | None = None) -> bool:
    key = api_key()
    if not key:
        return False
    today = today or date.today()
    if any(p.date == today for p in store.current().gold.history):
        return False
    price = fetch_price(key)
    return price is not None and record(store, price, today)


def start(store: RatesStore) -> None:
    """Check now and then every 6 hours, in a background thread. Does nothing without a key."""
    if not api_key():
        return

    def tick() -> None:
        try:
            run_once(store)
        except Exception:  # noqa: BLE001 (never let the loop die)
            log.exception("Gold price update failed")
        timer = threading.Timer(CHECK_EVERY_SECONDS, tick)
        timer.daemon = True
        timer.start()

    threading.Thread(target=tick, daemon=True).start()
