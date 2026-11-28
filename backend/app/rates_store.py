"""Rates database.

A small SQLite file keeps every version of the rates the admin has saved,
so any change can be traced and undone. The first run is seeded from
data/rates.seed.json, which lives in git.
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

from . import db
from .schemas import RatesDoc

BASE_DIR = Path(__file__).resolve().parent.parent
SEED_FILE = BASE_DIR / "data" / "rates.seed.json"


def default_db_path() -> Path:
    return Path(os.environ.get("RATES_DB_PATH", BASE_DIR / "data" / "rupeeroute.db"))


class RatesStore:
    def __init__(self, db_path: Path | str | None = None, seed_file: Path = SEED_FILE):
        self.db_path = Path(db_path) if db_path else default_db_path()
        self.seed_file = seed_file
        self._lock = threading.Lock()
        self._cache: RatesDoc | None = None
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        return db.connect(self.db_path)

    def _init_db(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as con:
            con.execute(
                """CREATE TABLE IF NOT EXISTS rate_versions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    saved_at TEXT NOT NULL,
                    note TEXT NOT NULL,
                    data TEXT NOT NULL
                )"""
            )
            (count,) = con.execute("SELECT COUNT(*) FROM rate_versions").fetchone()
        if count == 0:
            seed = RatesDoc.model_validate_json(self.seed_file.read_text(encoding="utf-8"))
            self.save(seed, note="Seeded from rates.seed.json")

    def current(self) -> RatesDoc:
        with self._lock:
            if self._cache is None:
                with self._connect() as con:
                    row = con.execute("SELECT data FROM rate_versions ORDER BY id DESC LIMIT 1").fetchone()
                self._cache = RatesDoc.model_validate(self._fill_missing(json.loads(row[0])))
            return self._cache

    def _fill_missing(self, data: dict) -> dict:
        """Older saved versions may lack items added later; take those from the seed file."""
        seed = json.loads(self.seed_file.read_text(encoding="utf-8"))
        for key, value in seed.items():
            if key not in data:
                data[key] = value
            elif isinstance(value, dict) and isinstance(data[key], dict) and key in ("fixed", "market", "limits"):
                for sub, sub_value in value.items():
                    data[key].setdefault(sub, sub_value)
        return data

    def save(self, doc: RatesDoc, note: str) -> int:
        with self._lock:
            payload = doc.model_dump_json()
            with self._connect() as con:
                cur = con.execute(
                    "INSERT INTO rate_versions (saved_at, note, data) VALUES (?, ?, ?)",
                    (datetime.now(timezone.utc).isoformat(timespec="seconds"), note[:200], payload),
                )
                new_id = cur.lastrowid
            self._cache = doc
            return int(new_id)

    def history(self, limit: int = 20) -> list[dict]:
        with self._connect() as con:
            rows = con.execute(
                "SELECT id, saved_at, note FROM rate_versions ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        return [{"id": r[0], "saved_at": r[1], "note": r[2]} for r in rows]

    def restore(self, version_id: int) -> RatesDoc:
        with self._connect() as con:
            row = con.execute("SELECT data FROM rate_versions WHERE id = ?", (version_id,)).fetchone()
        if row is None:
            raise KeyError(version_id)
        doc = RatesDoc.model_validate(self._fill_missing(json.loads(row[0])))
        self.save(doc, note=f"Restored version {version_id}")
        return doc
