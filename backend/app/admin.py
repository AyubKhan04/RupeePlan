"""Password-protected admin page for updating rates without touching code.

* The password comes from the ADMIN_PASSWORD environment variable and is
  never stored in the code or the repository. If it is missing or shorter
  than 12 characters the admin page stays switched off.
* After login, a random session token is kept in memory and sent as an
  HttpOnly, SameSite=Strict cookie. Every form also carries a CSRF token.
* Five wrong passwords from one address lock it out for 15 minutes.
* Every save is a new version in the rates database, and any older version
  can be restored.
"""

from __future__ import annotations

import os
import secrets
import threading
import time
from datetime import date
from pathlib import Path

from fastapi import APIRouter, Form, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates
from pydantic import ValidationError

from .schemas import HORIZONS, RatesDoc
from .travel_schemas import TravelDoc
from .security import SlidingWindowLimiter, client_ip

SESSION_COOKIE = "rr_admin"
SESSION_SECONDS = 60 * 60  # 1 hour
MIN_PASSWORD_LENGTH = 12

templates = Jinja2Templates(directory=str(Path(__file__).parent / "templates"))
router = APIRouter(prefix="/admin", include_in_schema=False)

failed_logins = SlidingWindowLimiter(limit=5, window=15 * 60)
_sessions: dict[str, tuple[float, str]] = {}  # token -> (expires_at, csrf)
_sessions_lock = threading.Lock()

FIXED_LABELS = {
    "bank_fd": "Bank fixed deposit (FD)",
    "bank_rd": "Bank recurring deposit (RD)",
    "po_rd": "Post Office RD",
    "ppf": "Public Provident Fund (PPF)",
    "nsc": "National Savings Certificate (NSC)",
    "scss": "Senior Citizens Savings Scheme (SCSS)",
    "pomis": "Post Office Monthly Income Scheme (POMIS)",
    "savings": "Savings account",
}
MARKET_LABELS = {
    "index_fund": "Nifty 50 index fund",
    "flexi_cap": "Flexi-cap fund",
    "hybrid_fund": "Hybrid / balanced advantage fund",
    "debt_fund": "Short-duration debt fund",
    "gold_fund": "Gold ETF / gold fund",
}


def admin_password() -> str | None:
    pw = os.environ.get("ADMIN_PASSWORD", "")
    return pw if len(pw) >= MIN_PASSWORD_LENGTH else None


def cookie_secure() -> bool:
    return os.environ.get("COOKIE_SECURE", "1") != "0"


def _new_session() -> tuple[str, str]:
    token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(24)
    with _sessions_lock:
        now = time.time()
        for t in [t for t, (exp, _) in _sessions.items() if exp < now]:
            _sessions.pop(t, None)
        _sessions[token] = (now + SESSION_SECONDS, csrf)
    return token, csrf


def _session(request: Request) -> str | None:
    """Return the CSRF token of a valid session, or None."""
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        return None
    with _sessions_lock:
        entry = _sessions.get(token)
        if not entry or entry[0] < time.time():
            _sessions.pop(token, None)
            return None
        return entry[1]


def _require(request: Request, csrf_token: str | None = None) -> str:
    csrf = _session(request)
    if csrf is None:
        raise HTTPException(status_code=303, headers={"Location": "/admin/login"})
    if csrf_token is not None and not secrets.compare_digest(csrf, csrf_token):
        raise HTTPException(status_code=403, detail="Form expired. Reload the page and try again.")
    return csrf


def _store(request: Request):  # noqa: ANN202
    return request.app.state.rates_store


def _disabled() -> HTMLResponse:
    return HTMLResponse(
        "<h1>Admin page is switched off</h1><p>Set ADMIN_PASSWORD (at least 12 characters) "
        "in the server's environment to switch it on.</p>",
        status_code=503,
    )


@router.get("/login", response_class=HTMLResponse)
def login_page(request: Request):  # noqa: ANN201
    if admin_password() is None:
        return _disabled()
    return templates.TemplateResponse(request, "login.html", {"error": None})


@router.post("/login")
def login(request: Request, password: str = Form(..., max_length=200)):  # noqa: ANN201
    expected = admin_password()
    if expected is None:
        return _disabled()
    ip = client_ip(request)
    if failed_logins.count(ip) >= failed_logins.limit:
        return templates.TemplateResponse(
            request, "login.html", {"error": "Too many wrong tries. Wait 15 minutes."}, status_code=429
        )
    if not secrets.compare_digest(password.encode(), expected.encode()):
        failed_logins.hit(ip)
        return templates.TemplateResponse(request, "login.html", {"error": "Wrong password."}, status_code=401)
    failed_logins.reset(ip)
    token, _ = _new_session()
    resp = RedirectResponse("/admin", status_code=303)
    resp.set_cookie(
        SESSION_COOKIE, token, max_age=SESSION_SECONDS, httponly=True, samesite="strict",
        secure=cookie_secure(), path="/admin",
    )
    return resp


@router.post("/logout")
def logout(request: Request, csrf_token: str = Form("")):  # noqa: ANN201
    token = request.cookies.get(SESSION_COOKIE)
    if token and _session(request) and secrets.compare_digest(_session(request) or "", csrf_token):
        with _sessions_lock:
            _sessions.pop(token, None)
    resp = RedirectResponse("/admin/login", status_code=303)
    resp.delete_cookie(SESSION_COOKIE, path="/admin")
    return resp


def _render(request: Request, csrf: str, doc: RatesDoc, message: str | None = None, error: str | None = None, status: int = 200):  # noqa: ANN202
    return templates.TemplateResponse(
        request,
        "admin.html",
        {
            "csrf": csrf,
            "doc": doc,
            "fixed_labels": FIXED_LABELS,
            "market_labels": MARKET_LABELS,
            "horizons": HORIZONS,
            "history": _store(request).history(),
            "message": message,
            "error": error,
        },
        status_code=status,
    )


@router.get("", response_class=HTMLResponse)
def admin_home(request: Request):  # noqa: ANN201
    if admin_password() is None:
        return _disabled()
    csrf = _require(request)
    return _render(request, csrf, _store(request).current())


@router.post("/rates", response_class=HTMLResponse)
async def save_rates(request: Request):  # noqa: ANN201
    if admin_password() is None:
        return _disabled()
    form = await request.form()
    csrf = _require(request, str(form.get("csrf_token", "")))
    current = _store(request).current()
    today = date.today().isoformat()
    data = current.model_dump(mode="json")

    def num(name: str) -> float:
        raw = str(form.get(name, "")).strip().replace(",", "")
        try:
            return float(raw)
        except ValueError as exc:
            raise ValueError(f"'{name}' must be a number") from exc

    def text(name: str, old: str) -> str:
        return str(form.get(name, old)).strip()[:300] or old

    try:
        changed = False
        for key, item in data["fixed"].items():
            new_rate, new_source = num(f"fixed.{key}.rate"), text(f"fixed.{key}.source", item["source"])
            if new_rate != item["rate"] or new_source != item["source"]:
                item.update(rate=new_rate, source=new_source, updated_on=today)
                changed = True
        for key, item in data["market"].items():
            new_source = text(f"market.{key}.source", item["source"])
            new_returns = {
                h: {c: num(f"market.{key}.{h}.{c}") for c in ("bad", "normal", "good")} for h in HORIZONS
            }
            if new_returns != item["returns"] or new_source != item["source"]:
                item.update(returns=new_returns, source=new_source, updated_on=today)
                changed = True
        inf = data["inflation"]
        new_inf, inf_src = num("inflation.rate"), text("inflation.source", inf["source"])
        if new_inf != inf["rate"] or inf_src != inf["source"]:
            inf.update(rate=new_inf, source=inf_src, updated_on=today)
            changed = True
        tax = data["tax"]
        new_tax = {
            "equity_ltcg": num("tax.equity_ltcg"),
            "equity_stcg": num("tax.equity_stcg"),
            "equity_ltcg_exemption": int(num("tax.equity_ltcg_exemption")),
            "gold_ltcg": num("tax.gold_ltcg"),
            "cess": num("tax.cess"),
        }
        if any(new_tax[k] != tax[k] for k in new_tax):
            tax.update(new_tax, updated_on=today)
            changed = True
        limits = {
            "ppf_max_per_year": int(num("limits.ppf_max_per_year")),
            "scss_max": int(num("limits.scss_max")),
            "pomis_max": int(num("limits.pomis_max")),
        }
        if limits != data["limits"]:
            data["limits"] = limits
            changed = True
        gold_price = str(form.get("gold.new_price", "")).strip().replace(",", "")
        if gold_price:
            point = {"date": str(form.get("gold.new_date", "")).strip() or today, "price": int(num("gold.new_price"))}
            history = [h for h in data["gold"]["history"] if str(h["date"]) != point["date"]] + [point]
            data["gold"]["history"] = sorted(history, key=lambda h: str(h["date"]))[-2000:]
            data["gold"]["updated_on"] = today
            changed = True
        if not changed:
            return _render(request, csrf, current, message="Nothing changed.")
        data["updated_on"] = today
        doc = RatesDoc.model_validate(data)
    except (ValueError, ValidationError) as exc:
        msg = str(exc) if isinstance(exc, ValueError) and not isinstance(exc, ValidationError) else "; ".join(
            f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors()  # type: ignore[union-attr]
        )
        return _render(request, csrf, current, error=f"Not saved. {msg}", status=400)

    note = text("note", "Updated from admin page")
    _store(request).save(doc, note=note)
    return _render(request, csrf, doc, message="Saved. The website uses the new rates now.")


@router.post("/restore/{version_id}", response_class=HTMLResponse)
def restore(request: Request, version_id: int, csrf_token: str = Form("")):  # noqa: ANN201
    if admin_password() is None:
        return _disabled()
    csrf = _require(request, csrf_token)
    try:
        doc = _store(request).restore(version_id)
    except KeyError:
        return _render(request, csrf, _store(request).current(), error="That version doesn't exist.", status=404)
    return _render(request, csrf, doc, message=f"Restored version {version_id}.")


@router.get("/insights", response_class=HTMLResponse)
def insights(request: Request):  # noqa: ANN201
    """Feedback and anonymous usage counts. Read only."""
    if admin_password() is None:
        return _disabled()
    csrf = _require(request)
    st = request.app.state.app_store
    return templates.TemplateResponse(
        request,
        "insights.html",
        {"csrf": csrf, "feedback": st.feedback(), "summary": st.feedback_summary(), "usage": st.usage(30)},
    )


# ---------------------------------------------------------------- travel estimates (Week 6)

TRAVEL_LABELS = {
    "stay_per_room_night": "Hotel room per night (₹, average city)",
    "food_per_person_day": "Food per person per day (₹)",
    "local_per_person_day": "Local travel per person per day (₹: autos, buses, shared cabs)",
    "cab_per_day": "Private cab per day, comfort level (₹ per car)",
    "sights_multiplier": "Tickets and activities multiplier",
    "peak_stay_multiplier": "Busy-season price multiplier (hotels and flights)",
    "off_season_stay_multiplier": "Off-season hotel multiplier",
    "small_extras_per_person_day": "Water, snacks, tips per person per day (₹)",
    "buffer_pct": "Surprise buffer (%)",
    "hotel_gst_low_pct": "Hotel GST at or below the threshold (%)",
    "hotel_gst_high_pct": "Hotel GST above the threshold (%)",
    "hotel_gst_threshold": "Hotel GST threshold (₹ per night)",
    "train_per_km": "Train fare per km (₹)",
    "train_min": "Lowest train fare (₹)",
    "bus_per_km": "Bus fare per km (₹)",
    "flight_base": "Flight base fare (₹)",
    "flight_per_km": "Flight fare per km (₹)",
    "airport_transfer_per_km": "Cab per km (airport and short hops, ₹)",
    "booking_fee_train": "Booking fee per train ticket (₹)",
    "booking_fee_bus": "Booking fee per bus ticket (₹)",
    "booking_fee_flight": "Booking, seat and convenience fees per flight ticket (₹)",
    "road_factor": "Road km ÷ straight-line km",
    "train_kmph": "Average train speed (km/h)",
    "bus_kmph": "Average bus speed (km/h)",
    "flight_kmph": "Average flight speed (km/h)",
    "flight_overhead_hours": "Airport time per flight (hours)",
    "bus_max_km": "Longest bus ride shown (km)",
}


def _flat_numbers(prefix: str, data: dict) -> list[tuple[str, str, float]]:
    """(form name, label, value) for every number in a costs/fares block."""
    rows = []
    for key, value in data.items():
        label = TRAVEL_LABELS.get(key, key)
        if isinstance(value, dict):
            for sub, v in value.items():
                rows.append((f"{prefix}.{key}.{sub}", f"{label}: {sub}", v))
        else:
            rows.append((f"{prefix}.{key}", label, value))
    return rows


def _months_text(months: list[int]) -> str:
    return ", ".join(str(m) for m in months)


def _render_travel(request: Request, csrf: str, message: str | None = None, error: str | None = None, status: int = 200):  # noqa: ANN202
    st = request.app.state.travel_store
    doc = st.current()
    return templates.TemplateResponse(
        request,
        "travel_admin.html",
        {
            "csrf": csrf, "doc": doc, "message": message, "error": error, "history": st.history(),
            "costs": _flat_numbers("costs", doc.costs.model_dump()), "fares": _flat_numbers("fares", doc.fares.model_dump()),
            "months_text": _months_text,
            "avoid_text": lambda a: ", ".join(f"{k}:{v}" for k, v in sorted(a.items(), key=lambda kv: int(kv[0]))),
        },
        status_code=status,
    )


@router.get("/travel", response_class=HTMLResponse)
def travel_home(request: Request):  # noqa: ANN201
    if admin_password() is None:
        return _disabled()
    return _render_travel(request, _require(request))


@router.post("/travel", response_class=HTMLResponse)
async def travel_save(request: Request):  # noqa: ANN201
    if admin_password() is None:
        return _disabled()
    form = await request.form()
    csrf = _require(request, str(form.get("csrf_token", "")))
    st = request.app.state.travel_store
    data = st.current().model_dump(mode="json")

    def num(name: str) -> float:
        raw = str(form.get(name, "")).strip().replace(",", "")
        try:
            return float(raw)
        except ValueError as exc:
            raise ValueError(f"'{name}' must be a number") from exc

    def months(name: str) -> list[int]:
        raw = str(form.get(name, "")).replace(" ", "")
        try:
            return [int(x) for x in raw.split(",") if x]
        except ValueError as exc:
            raise ValueError(f"'{name}' must be month numbers like 10, 11, 12") from exc

    try:
        for block in ("costs", "fares"):
            for key, value in data[block].items():
                if isinstance(value, dict):
                    for sub, old in value.items():
                        new = num(f"{block}.{key}.{sub}")
                        value[sub] = int(new) if isinstance(old, int) and new.is_integer() else new
                else:
                    new = num(f"{block}.{key}")
                    data[block][key] = int(new) if isinstance(value, int) and new.is_integer() else new
        for cid, city in data["cities"].items():
            p = f"city.{cid}."
            city["cost_index"] = num(p + "cost_index")
            city["sights_per_day"] = int(num(p + "sights_per_day"))
            city["airport_km"] = num(p + "airport_km")
            rail = str(form.get(p + "rail_km", "")).strip()
            city["rail_km"] = None if rail == "" else num(p + "rail_km")
            city["best_months"] = months(p + "best_months")
            city["peak_months"] = months(p + "peak_months")
            avoid = {}
            for part in str(form.get(p + "avoid", "")).replace(" ", "").split(","):
                if part:
                    m, _, reason = part.partition(":")
                    avoid[m] = reason
            city["avoid"] = avoid
        data["updated_on"] = date.today().isoformat()
        doc = TravelDoc.model_validate(data)
    except (ValueError, ValidationError) as exc:
        msg = str(exc) if not isinstance(exc, ValidationError) else "; ".join(
            f"{'.'.join(str(p) for p in e['loc'])}: {e['msg']}" for e in exc.errors()
        )
        return _render_travel(request, csrf, error=f"Not saved. {msg}", status=400)
    note = str(form.get("note", "")).strip()[:200] or "Travel estimates updated from admin page"
    st.save(doc, note)
    return _render_travel(request, csrf, message="Saved. Trip budgets use the new estimates now.")


@router.post("/travel/restore/{version_id}", response_class=HTMLResponse)
def travel_restore(request: Request, version_id: int, csrf_token: str = Form("")):  # noqa: ANN201
    if admin_password() is None:
        return _disabled()
    csrf = _require(request, csrf_token)
    try:
        request.app.state.travel_store.restore(version_id)
    except KeyError:
        return _render_travel(request, csrf, error="That version doesn't exist.", status=404)
    return _render_travel(request, csrf, message=f"Restored version {version_id}.")
