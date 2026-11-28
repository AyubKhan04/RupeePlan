"""Database connections.

Locally (and in tests) every store uses a plain SQLite file.

When TURSO_DATABASE_URL is set, the same SQL runs against a free hosted Turso
database instead, so the API can run on a free host whose disk is wiped on
every restart. libsql keeps a local copy of the database in the file at
RATES_DB_PATH, pulls the hosted data once at start-up, and sends every write
to Turso. One shared connection is used, one request at a time, which is
plenty for this site.
"""

from __future__ import annotations

import os
import sqlite3
import threading
from pathlib import Path

_shared: dict[str, "_Shared"] = {}
_shared_lock = threading.Lock()


def hosted() -> bool:
    return bool(os.environ.get("TURSO_DATABASE_URL", "").strip())


def connect(path: Path | str):
    """Return a connection usable as `with connect(p) as con: con.execute(...)`."""
    if not hosted() and os.environ.get("RR_DB_DRIVER") != "libsql":
        return sqlite3.connect(path, timeout=10)
    key = str(path)
    with _shared_lock:
        if key not in _shared:
            _shared[key] = _Shared(key)
        return _shared[key]


class _Shared:
    """A single libsql connection that behaves like sqlite3's in a `with` block."""

    def __init__(self, path: str):
        import libsql  # only needed when the hosted database is switched on

        Path(path).parent.mkdir(parents=True, exist_ok=True)
        url = os.environ.get("TURSO_DATABASE_URL", "").strip()
        if url:
            self._con = libsql.connect(path, sync_url=url, auth_token=os.environ.get("TURSO_AUTH_TOKEN", "").strip())
            self._con.sync()
        else:  # RR_DB_DRIVER=libsql without a URL: local libsql file, used to test this code path
            self._con = libsql.connect(path)
        self._lock = threading.RLock()

    def __enter__(self):
        self._lock.acquire()
        return self

    def __exit__(self, exc_type, exc, tb):
        try:
            if exc_type is None:
                self._con.commit()
            else:
                self._con.rollback()
        finally:
            self._lock.release()
        return False

    def execute(self, sql: str, params=()):
        try:
            return self._con.execute(sql, params)
        except ValueError as e:  # libsql reports constraint errors as ValueError
            if "constraint" in str(e).lower():
                raise sqlite3.IntegrityError(str(e)) from e
            raise

    def executemany(self, sql: str, rows):
        return self._con.executemany(sql, rows)

    def executescript(self, sql: str):
        return self._con.executescript(sql)

    def commit(self):
        self._con.commit()

    def close(self):  # the shared connection stays open for the life of the process
        pass
