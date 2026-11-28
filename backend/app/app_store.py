"""Plan codes, feedback and anonymous usage counts, in the same SQLite file as the rates.

Privacy:
* A plan code stores only the answers chosen (no name, phone or address).
* Feedback stores the page, a thumbs up or down, an optional comment and the language.
* Usage is daily counts per event name only. No IP addresses or user ids are stored anywhere.
"""

from __future__ import annotations

import json
import secrets
import sqlite3
import threading
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from . import db
from .rates_store import default_db_path

# Crockford base32 without I, L, O, U: easy to read out over the phone.
CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
CODE_LENGTH = 6
CODE_DAYS = 365

EVENT_NAMES = (
    "plan_shown", "goal_shown", "plan_saved", "plan_code_made", "plan_code_opened", "plan_file_saved", "plan_printed",
    "plan_shared", "scam_checked", "tool_retirement", "tool_rentbuy", "tool_loan", "tool_gold", "tool_taxtips",
    "glossary_opened", "trip_planned", "voice_used", "read_aloud_used", "language_changed",
)


def normalise_code(code: str) -> str | None:
    """Accept 'rr-abc123', 'RR ABC123', 'abc123', with O→0 and I/L→1 like Crockford."""
    c = code.strip().upper().replace(" ", "").replace("-", "")
    if c.startswith("RR"):
        c = c[2:]
    c = c.replace("O", "0").replace("I", "1").replace("L", "1")
    if len(c) != CODE_LENGTH or any(ch not in CODE_ALPHABET for ch in c):
        return None
    return "RR-" + c


class AppStore:
    def __init__(self, db_path: Path | str | None = None):
        self.db_path = Path(db_path) if db_path else default_db_path()
        self._lock = threading.Lock()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as con:
            con.executescript(
                """
                CREATE TABLE IF NOT EXISTS plan_codes (
                    code TEXT PRIMARY KEY,
                    kind TEXT NOT NULL,
                    created_on TEXT NOT NULL,
                    data TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS feedback (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    page TEXT NOT NULL,
                    vote INTEGER NOT NULL,
                    comment TEXT NOT NULL,
                    lang TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS usage_counts (
                    day TEXT NOT NULL,
                    name TEXT NOT NULL,
                    count INTEGER NOT NULL,
                    PRIMARY KEY (day, name)
                );
                """
            )

    def _connect(self) -> sqlite3.Connection:
        return db.connect(self.db_path)

    # ------------------------------------------------------------ plan codes

    def create_code(self, kind: str, data: dict, today: date | None = None) -> str:
        today = today or date.today()
        payload = json.dumps(data, sort_keys=True, ensure_ascii=False)
        with self._lock, self._connect() as con:
            con.execute("DELETE FROM plan_codes WHERE created_on < ?", ((today - timedelta(days=CODE_DAYS)).isoformat(),))
            for _ in range(20):
                code = "RR-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
                try:
                    con.execute("INSERT INTO plan_codes VALUES (?, ?, ?, ?)", (code, kind, today.isoformat(), payload))
                    return code
                except sqlite3.IntegrityError:
                    continue
        raise RuntimeError("Could not make a unique code")

    def get_code(self, code: str, today: date | None = None) -> dict | None:
        norm = normalise_code(code)
        if norm is None:
            return None
        today = today or date.today()
        with self._connect() as con:
            row = con.execute("SELECT kind, created_on, data FROM plan_codes WHERE code = ?", (norm,)).fetchone()
        if not row:
            return None
        kind, created_on, data = row
        if date.fromisoformat(created_on) < today - timedelta(days=CODE_DAYS):
            return None
        expires = date.fromisoformat(created_on) + timedelta(days=CODE_DAYS)
        return {"code": norm, "kind": kind, "data": json.loads(data), "expires_on": expires.isoformat()}

    # ------------------------------------------------------------ feedback

    def add_feedback(self, page: str, vote: int, comment: str, lang: str) -> None:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        with self._lock, self._connect() as con:
            con.execute("INSERT INTO feedback (created_at, page, vote, comment, lang) VALUES (?, ?, ?, ?, ?)",
                        (now, page, vote, comment, lang))

    def feedback(self, limit: int = 200) -> list[dict]:
        with self._connect() as con:
            rows = con.execute("SELECT created_at, page, vote, comment, lang FROM feedback ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [{"created_at": r[0], "page": r[1], "vote": r[2], "comment": r[3], "lang": r[4]} for r in rows]

    def feedback_summary(self) -> list[dict]:
        with self._connect() as con:
            rows = con.execute(
                "SELECT page, SUM(vote = 1), SUM(vote = -1) FROM feedback GROUP BY page ORDER BY COUNT(*) DESC"
            ).fetchall()
        return [{"page": r[0], "up": r[1] or 0, "down": r[2] or 0} for r in rows]

    # ------------------------------------------------------------ usage counts

    def count_event(self, name: str, today: date | None = None) -> None:
        day = (today or date.today()).isoformat()
        with self._lock, self._connect() as con:
            con.execute(
                "INSERT INTO usage_counts VALUES (?, ?, 1) ON CONFLICT(day, name) DO UPDATE SET count = count + 1",
                (day, name),
            )

    def usage(self, days: int = 30, today: date | None = None) -> dict:
        today = today or date.today()
        start = (today - timedelta(days=days - 1)).isoformat()
        with self._connect() as con:
            rows = con.execute("SELECT name, SUM(count) FROM usage_counts WHERE day >= ? GROUP BY name ORDER BY 2 DESC", (start,)).fetchall()
            daily = con.execute("SELECT day, SUM(count) FROM usage_counts WHERE day >= ? GROUP BY day ORDER BY day", (start,)).fetchall()
        return {"totals": [{"name": r[0], "count": r[1]} for r in rows], "daily": [{"day": r[0], "count": r[1]} for r in daily]}
