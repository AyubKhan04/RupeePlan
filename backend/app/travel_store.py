"""Travel estimates, versioned in the same SQLite file as the rates, like the rates."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

from . import db
from .rates_store import BASE_DIR, default_db_path
from .travel_schemas import TravelDoc

TRAVEL_SEED = BASE_DIR / "data" / "travel.seed.json"


class TravelStore:
    def __init__(self, db_path: Path | str | None = None, seed_file: Path = TRAVEL_SEED):
        self.db_path = Path(db_path) if db_path else default_db_path()
        self.seed_file = seed_file
        self._lock = threading.Lock()
        self._cache: TravelDoc | None = None
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as con:
            con.execute(
                "CREATE TABLE IF NOT EXISTS travel_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, saved_at TEXT NOT NULL, note TEXT NOT NULL, data TEXT NOT NULL)"
            )
            (count,) = con.execute("SELECT COUNT(*) FROM travel_versions").fetchone()
        if count == 0:
            self.save(TravelDoc.model_validate_json(self.seed_file.read_text(encoding="utf-8")), "Seeded from travel.seed.json")

    def _connect(self) -> sqlite3.Connection:
        return db.connect(self.db_path)

    def _fill_missing(self, data: dict) -> dict:
        """Cities added to the seed file later appear even if the admin saved an older version."""
        seed = json.loads(self.seed_file.read_text(encoding="utf-8"))
        for key, value in seed.items():
            data.setdefault(key, value)
        for cid, city in seed["cities"].items():
            data["cities"].setdefault(cid, city)
        return data

    def current(self) -> TravelDoc:
        with self._lock:
            if self._cache is None:
                with self._connect() as con:
                    row = con.execute("SELECT data FROM travel_versions ORDER BY id DESC LIMIT 1").fetchone()
                self._cache = TravelDoc.model_validate(self._fill_missing(json.loads(row[0])))
            return self._cache

    def save(self, doc: TravelDoc, note: str) -> int:
        with self._lock:
            with self._connect() as con:
                cur = con.execute(
                    "INSERT INTO travel_versions (saved_at, note, data) VALUES (?, ?, ?)",
                    (datetime.now(timezone.utc).isoformat(timespec="seconds"), note[:200], doc.model_dump_json()),
                )
                new_id = int(cur.lastrowid)
            self._cache = doc
            return new_id

    def history(self, limit: int = 20) -> list[dict]:
        with self._connect() as con:
            rows = con.execute("SELECT id, saved_at, note FROM travel_versions ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        return [{"id": r[0], "saved_at": r[1], "note": r[2]} for r in rows]

    def restore(self, version_id: int) -> TravelDoc:
        with self._connect() as con:
            row = con.execute("SELECT data FROM travel_versions WHERE id = ?", (version_id,)).fetchone()
        if row is None:
            raise KeyError(version_id)
        doc = TravelDoc.model_validate(self._fill_missing(json.loads(row[0])))
        self.save(doc, f"Restored version {version_id}")
        return doc
