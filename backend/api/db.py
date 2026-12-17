from __future__ import annotations

import os
from contextlib import contextmanager
from pathlib import Path

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


SCHEMA_PATH = Path(__file__).resolve().parents[1] / "database" / "schema.sql"
_pool: ConnectionPool | None = None


def open_pool() -> None:
    global _pool
    if _pool is not None:
        return
    _pool = ConnectionPool(
        conninfo=os.environ.get(
            "DATABASE_URL",
            "postgresql://tuxia:change-me-local@localhost:5433/tuxia",
        ),
        min_size=1,
        max_size=int(os.environ.get("DB_POOL_MAX_SIZE", "10")),
        kwargs={"row_factory": dict_row},
        open=False,
    )
    _pool.open(wait=True)
    with _pool.connection() as connection:
        connection.execute(SCHEMA_PATH.read_text(encoding="utf-8"))


def close_pool() -> None:
    global _pool
    if _pool is not None:
        _pool.close()
        _pool = None


@contextmanager
def connection():
    if _pool is None:
        raise RuntimeError("Pool PostgreSQL não inicializado")
    with _pool.connection() as conn:
        yield conn
