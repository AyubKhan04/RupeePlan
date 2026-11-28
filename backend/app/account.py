"""Optional phone (OTP) login: keeps saved plans in sync across devices and can send a
monthly "time to invest" SMS.

Off unless an SMS provider is set up (SMS_PROVIDER=msg91 with its keys). For local testing,
OTP_DEV_MODE=1 writes the code to the server log instead; it only works with COOKIE_SECURE=0,
so it can't be switched on by mistake on the live site.

What is stored (plan section 7: phone number and plans only, never PAN, Aadhaar or bank details):
  * a hash of the phone number, as the account key;
  * the saved plans (only planner answers and a name);
  * the phone number itself only while monthly reminders are on, because the SMS needs it.
"Delete my data" removes all of it.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import sqlite3
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from . import db
from .admin import cookie_secure
from .schemas import SavedAnswers
from .security import SlidingWindowLimiter, client_ip

log = logging.getLogger(__name__)

COOKIE = "rr_session"
SESSION_DAYS = 90
OTP_SECONDS = 10 * 60
OTP_TRIES = 5
MAX_PLANS = 20
IST = timezone(timedelta(hours=5, minutes=30))
PHONE_RE = re.compile(r"^[6-9]\d{9}$")
MSG91_URL = "https://control.msg91.com/api/v5/flow"


# ------------------------------------------------------------------ settings


def provider() -> str | None:
    if os.environ.get("SMS_PROVIDER") == "msg91" and os.environ.get("MSG91_AUTH_KEY") and os.environ.get("MSG91_OTP_TEMPLATE_ID"):
        return "msg91"
    if os.environ.get("OTP_DEV_MODE") == "1" and not cookie_secure():
        return "dev"
    return None


def enabled() -> bool:
    return provider() is not None


def _secret() -> bytes:
    # Hashes of phone numbers use a server secret, so a copied database can't be matched to numbers.
    s = os.environ.get("ACCOUNT_HASH_SECRET") or os.environ.get("ADMIN_PASSWORD") or "local-only-secret"
    return s.encode()


def normalise_phone(raw: str) -> str | None:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits if PHONE_RE.match(digits) else None


def phone_key(phone: str) -> str:
    return hmac.new(_secret(), phone.encode(), hashlib.sha256).hexdigest()


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def mask(phone: str) -> str:
    return f"+91 ••••••{phone[-4:]}"


# ------------------------------------------------------------------ SMS


def send_sms(phone: str, template_env: str, variables: dict) -> bool:
    kind = provider()
    if kind == "dev":
        log.warning("OTP_DEV_MODE: SMS to %s: %s", mask(phone), variables)
        return True
    template = os.environ.get(template_env)
    if kind != "msg91" or not template:
        return False
    body = json.dumps({"template_id": template, "short_url": "0", "recipients": [{"mobiles": f"91{phone}", **variables}]}).encode()
    req = urllib.request.Request(MSG91_URL, data=body, method="POST", headers={"authkey": os.environ["MSG91_AUTH_KEY"], "Content-Type": "application/json", "accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as res:  # noqa: S310 (fixed https URL)
            return 200 <= res.status < 300
    except (urllib.error.URLError, TimeoutError) as exc:
        log.warning("SMS send failed: %s", exc)
        return False


# ------------------------------------------------------------------ storage


class AccountStore:
    def __init__(self, db_path: Path | str):
        self.db_path = Path(db_path)
        with self._connect() as con:
            con.executescript(
                """
                CREATE TABLE IF NOT EXISTS otp_codes (
                    phone_key TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires REAL NOT NULL, tries INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY, phone_key TEXT NOT NULL, expires REAL NOT NULL
                );
                CREATE TABLE IF NOT EXISTS accounts (
                    phone_key TEXT PRIMARY KEY,
                    last4 TEXT NOT NULL,
                    plans TEXT NOT NULL DEFAULT '[]',
                    updated_at TEXT,
                    remind_day INTEGER NOT NULL DEFAULT 0,
                    remind_phone TEXT,
                    last_reminded TEXT
                );
                """
            )

    def _connect(self) -> sqlite3.Connection:
        return db.connect(self.db_path)

    # OTP
    def new_code(self, key: str) -> str:
        code = f"{secrets.randbelow(1_000_000):06d}"
        with self._connect() as con:
            con.execute("REPLACE INTO otp_codes VALUES (?, ?, ?, 0)", (key, _hash(key + code), time.time() + OTP_SECONDS))
        return code

    def check_code(self, key: str, code: str) -> bool:
        with self._connect() as con:
            row = con.execute("SELECT code_hash, expires, tries FROM otp_codes WHERE phone_key = ?", (key,)).fetchone()
            if not row or row[1] < time.time() or row[2] >= OTP_TRIES:
                return False
            if hmac.compare_digest(row[0], _hash(key + code)):
                con.execute("DELETE FROM otp_codes WHERE phone_key = ?", (key,))
                return True
            con.execute("UPDATE otp_codes SET tries = tries + 1 WHERE phone_key = ?", (key,))
            return False

    # sessions
    def new_session(self, key: str, last4: str) -> str:
        token = secrets.token_urlsafe(32)
        with self._connect() as con:
            con.execute("INSERT INTO sessions VALUES (?, ?, ?)", (_hash(token), key, time.time() + SESSION_DAYS * 86400))
            con.execute("INSERT OR IGNORE INTO accounts (phone_key, last4) VALUES (?, ?)", (key, last4))
            con.execute("DELETE FROM sessions WHERE expires < ?", (time.time(),))
        return token

    def session_key(self, token: str | None) -> str | None:
        if not token:
            return None
        with self._connect() as con:
            row = con.execute("SELECT phone_key, expires FROM sessions WHERE token_hash = ?", (_hash(token),)).fetchone()
        return row[0] if row and row[1] > time.time() else None

    def end_session(self, token: str) -> None:
        with self._connect() as con:
            con.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash(token),))

    # account data
    def get(self, key: str) -> dict:
        with self._connect() as con:
            row = con.execute("SELECT last4, plans, updated_at, remind_day FROM accounts WHERE phone_key = ?", (key,)).fetchone()
        if not row:
            return {"last4": "", "plans": [], "updated_at": None, "remind_day": 0}
        return {"last4": row[0], "plans": json.loads(row[1]), "updated_at": row[2], "remind_day": row[3]}

    def set_plans(self, key: str, plans: list[dict]) -> str:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._connect() as con:
            con.execute("UPDATE accounts SET plans = ?, updated_at = ? WHERE phone_key = ?", (json.dumps(plans, ensure_ascii=False), now, key))
        return now

    def set_reminder(self, key: str, day: int, phone: str | None) -> None:
        with self._connect() as con:
            con.execute("UPDATE accounts SET remind_day = ?, remind_phone = ? WHERE phone_key = ?", (day, phone if day else None, key))

    def delete(self, key: str) -> None:
        with self._connect() as con:
            con.execute("DELETE FROM accounts WHERE phone_key = ?", (key,))
            con.execute("DELETE FROM sessions WHERE phone_key = ?", (key,))
            con.execute("DELETE FROM otp_codes WHERE phone_key = ?", (key,))

    def due_reminders(self, today: str, day: int) -> list[tuple[str, str]]:
        with self._connect() as con:
            return con.execute(
                "SELECT phone_key, remind_phone FROM accounts WHERE remind_day = ? AND remind_phone IS NOT NULL AND (last_reminded IS NULL OR last_reminded != ?)",
                (day, today),
            ).fetchall()

    def mark_reminded(self, key: str, today: str) -> None:
        with self._connect() as con:
            con.execute("UPDATE accounts SET last_reminded = ? WHERE phone_key = ?", (today, key))


def send_due_reminders(store: AccountStore, now: datetime | None = None) -> int:
    """Send this month's reminders for accounts whose day is today (India time, from 10 AM)."""
    now = (now or datetime.now(timezone.utc)).astimezone(IST)
    if now.hour < 10:
        return 0
    today = now.date().isoformat()
    sent = 0
    for key, phone in store.due_reminders(today, now.day):
        if send_sms(phone, "MSG91_REMINDER_TEMPLATE_ID", {"day": str(now.day)}):
            store.mark_reminded(key, today)
            sent += 1
    return sent


def start_reminders(store: AccountStore) -> None:
    if not enabled():
        return

    def tick() -> None:
        try:
            send_due_reminders(store)
        except Exception:  # noqa: BLE001
            log.exception("Reminder run failed")
        timer = threading.Timer(60 * 60, tick)
        timer.daemon = True
        timer.start()

    threading.Thread(target=tick, daemon=True).start()


# ------------------------------------------------------------------ API


class PhoneRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    phone: str = Field(max_length=20)


class VerifyRequest(PhoneRequest):
    code: str = Field(min_length=6, max_length=6, pattern=r"^\d{6}$")


class SyncedPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    name: str = Field(max_length=60)
    savedAt: str = Field(max_length=40)  # noqa: N815 (same name as in the browser)
    answers: SavedAnswers


class PlansRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    plans: list[SyncedPlan] = Field(max_length=MAX_PLANS)


class ReminderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    day: int = Field(ge=0, le=28, description="Day of the month, 0 = off")
    phone: str = Field(default="", max_length=20, description="Typed again to turn reminders on; not kept otherwise")


router = APIRouter()
otp_ip_limiter = SlidingWindowLimiter(limit=10, window=60 * 60)
otp_phone_limiter = SlidingWindowLimiter(limit=3, window=60 * 60)
verify_limiter = SlidingWindowLimiter(limit=20, window=60 * 60)


def _store(request: Request) -> AccountStore:
    return request.app.state.account_store


def _need_enabled() -> None:
    if not enabled():
        raise HTTPException(status_code=404, detail="Login is not switched on.")


def _signed_in(request: Request) -> str:
    _need_enabled()
    key = _store(request).session_key(request.cookies.get(COOKIE))
    if not key:
        raise HTTPException(status_code=401, detail="Please sign in again.")
    return key


@router.get("/api/account/status")
def status(request: Request) -> dict:
    if not enabled():
        return {"enabled": False, "signed_in": False}
    key = _store(request).session_key(request.cookies.get(COOKIE))
    if not key:
        return {"enabled": True, "signed_in": False}
    acc = _store(request).get(key)
    return {"enabled": True, "signed_in": True, "phone": f"+91 ••••••{acc['last4']}", "remind_day": acc["remind_day"], "updated_at": acc["updated_at"]}


@router.post("/api/account/otp")
def start_otp(req: PhoneRequest, request: Request) -> dict:
    _need_enabled()
    phone = normalise_phone(req.phone)
    if not phone:
        raise HTTPException(status_code=422, detail="Please type a 10-digit Indian mobile number.")
    key = phone_key(phone)
    if not otp_ip_limiter.hit(client_ip(request)) or not otp_phone_limiter.hit(key):
        raise HTTPException(status_code=429, detail="Too many codes. Please try again later.")
    code = _store(request).new_code(key)
    if not send_sms(phone, "MSG91_OTP_TEMPLATE_ID", {"otp": code}):
        raise HTTPException(status_code=502, detail="We couldn't send the SMS. Please try again.")
    return {"ok": True}


@router.post("/api/account/verify")
def verify_otp(req: VerifyRequest, request: Request, response: Response) -> dict:
    _need_enabled()
    phone = normalise_phone(req.phone)
    if not phone or not verify_limiter.hit(client_ip(request)):
        raise HTTPException(status_code=400, detail="Wrong or expired code.")
    key = phone_key(phone)
    if not _store(request).check_code(key, req.code):
        raise HTTPException(status_code=400, detail="Wrong or expired code.")
    token = _store(request).new_session(key, phone[-4:])
    response.set_cookie(COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax", secure=cookie_secure(), path="/")
    return {"ok": True, "phone": mask(phone)}


@router.get("/api/account/plans")
def get_plans(request: Request) -> dict:
    acc = _store(request).get(_signed_in(request))
    return {"plans": acc["plans"], "updated_at": acc["updated_at"]}


@router.put("/api/account/plans")
def put_plans(req: PlansRequest, request: Request) -> dict:
    key = _signed_in(request)
    plans = [p.model_dump(mode="json", exclude_none=True) for p in req.plans]
    return {"ok": True, "updated_at": _store(request).set_plans(key, plans)}


@router.post("/api/account/reminder")
def reminder(req: ReminderRequest, request: Request) -> dict:
    key = _signed_in(request)
    phone = normalise_phone(req.phone) if req.day else None
    if req.day and (not phone or phone_key(phone) != key):
        raise HTTPException(status_code=422, detail="Please type the same mobile number you signed in with.")
    _store(request).set_reminder(key, req.day, phone)
    return {"ok": True, "remind_day": req.day}


@router.post("/api/account/logout")
def logout(request: Request, response: Response) -> dict:
    token = request.cookies.get(COOKIE)
    if token:
        _store(request).end_session(token)
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.delete("/api/account")
def delete_account(request: Request, response: Response) -> dict:
    key = _signed_in(request)
    _store(request).delete(key)
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}
