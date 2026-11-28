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
