"""SQLAlchemy database engine and session management for ExamRank Test Studio.

Supports PostgreSQL (`DATABASE_URL` / `TEST_STUDIO_DATABASE_URL`) in production
and local SQLite (`DATA_DIR / test_studio.db`) for local development and tests.
"""

from __future__ import annotations

import os
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from backend.app.config import DATA_DIR


def resolve_database_url(db_url: str | None = None) -> str:
    raw = (
        db_url
        or os.getenv("TEST_STUDIO_DATABASE_URL")
        or os.getenv("DATABASE_URL")
        or ""
    ).strip()

    if raw:
        if raw.startswith("postgres://"):
            return raw.replace("postgres://", "postgresql+psycopg://", 1)
        if raw.startswith("postgresql://") and "+psycopg" not in raw:
            return raw.replace("postgresql://", "postgresql+psycopg://", 1)
        return raw

    if os.environ.get("VERCEL") or not os.access(DATA_DIR, os.W_OK):
        default_sqlite = Path("/tmp/examrank_test_studio.db")
    else:
        default_sqlite = Path(DATA_DIR) / "test_studio.db"
    default_sqlite.parent.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{default_sqlite.as_posix()}"


def create_studio_engine(db_url: str | None = None) -> Engine:
    url = resolve_database_url(db_url)
    if url.startswith("sqlite:"):
        engine = create_engine(
            url,
            connect_args={"check_same_thread": False, "timeout": 30.0},
            future=True,
        )

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys = ON;")
            cursor.execute("PRAGMA journal_mode = WAL;")
            cursor.close()

        return engine

    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=5,
        max_overflow=10,
        future=True,
    )


_DEFAULT_ENGINE: Engine | None = None
_DEFAULT_SESSION_FACTORY: sessionmaker[Session] | None = None


def get_engine() -> Engine:
    global _DEFAULT_ENGINE, _DEFAULT_SESSION_FACTORY
    if _DEFAULT_ENGINE is None:
        _DEFAULT_ENGINE = create_studio_engine()
        _DEFAULT_SESSION_FACTORY = sessionmaker(
            bind=_DEFAULT_ENGINE,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
            future=True,
        )
    return _DEFAULT_ENGINE


def reset_engine_cache() -> None:
    """Reset cached SQLAlchemy engine (useful in isolated pytest fixtures)."""
    global _DEFAULT_ENGINE, _DEFAULT_SESSION_FACTORY
    if _DEFAULT_ENGINE is not None:
        _DEFAULT_ENGINE.dispose()
    _DEFAULT_ENGINE = None
    _DEFAULT_SESSION_FACTORY = None


@contextmanager
def get_db_session(engine: Engine | None = None) -> Iterator[Session]:
    if engine is not None:
        factory = sessionmaker(
            bind=engine,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
            future=True,
        )
        session = factory()
    else:
        get_engine()
        assert _DEFAULT_SESSION_FACTORY is not None
        session = _DEFAULT_SESSION_FACTORY()

    try:
        yield session
    finally:
        session.close()
