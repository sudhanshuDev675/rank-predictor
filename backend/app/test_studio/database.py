"""SQLAlchemy database engine and session management for ExamRank Test Studio.

Supports PostgreSQL (`DATABASE_URL` / `TEST_STUDIO_DATABASE_URL`) in production
and local SQLite (`DATA_DIR / test_studio.db`) for local development and tests.
"""

from __future__ import annotations

import os
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from backend.app.config import DATA_DIR, ROOT_DIR

_ENV_LOADED = False


def _load_local_env_once() -> None:
    """Safely load .env.local / .env for local dev CLI/Alembic runs without overriding explicit shell/test env vars."""
    global _ENV_LOADED
    if _ENV_LOADED or os.environ.get("VERCEL") or os.environ.get("PYTEST_CURRENT_TEST"):
        _ENV_LOADED = True
        return
    _ENV_LOADED = True
    for filename in (".env.local", ".env"):
        env_file = ROOT_DIR / filename
        if not env_file.is_file():
            continue
        for raw_line in env_file.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
                val = val[1:-1]
            if val and val != "[SENSITIVE]":
                os.environ.setdefault(key, val)


def _normalize_db_url(raw: str) -> str:
    if raw.startswith("postgres://"):
        return raw.replace("postgres://", "postgresql+psycopg://", 1)
    if raw.startswith("postgresql://") and "+psycopg" not in raw:
        return raw.replace("postgresql://", "postgresql+psycopg://", 1)
    return raw


def resolve_database_url(db_url: str | None = None) -> str:
    _load_local_env_once()
    raw = (
        db_url
        or os.getenv("TEST_STUDIO_DATABASE_URL")
        or os.getenv("DATABASE_URL")
        or os.getenv("POSTGRES_URL")
        or ""
    ).strip()

    if raw:
        return _normalize_db_url(raw)

    if os.environ.get("VERCEL") or not os.access(DATA_DIR, os.W_OK):
        default_sqlite = Path("/tmp/examrank_test_studio.db")
    else:
        default_sqlite = Path(DATA_DIR) / "test_studio.db"
    default_sqlite.parent.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{default_sqlite.as_posix()}"


def resolve_migration_database_url(db_url: str | None = None) -> str:
    """Resolve unpooled/direct PostgreSQL URL for Alembic DDL when available, keeping runtime URL as fallback."""
    _load_local_env_once()
    raw = (
        db_url
        or os.getenv("TEST_STUDIO_DATABASE_URL")
        or os.getenv("DATABASE_URL_UNPOOLED")
        or os.getenv("POSTGRES_URL_NON_POOLING")
        or os.getenv("DATABASE_URL")
        or os.getenv("POSTGRES_URL")
        or ""
    ).strip()
    if raw:
        return _normalize_db_url(raw)
    return resolve_database_url()


def check_database_health() -> dict[str, Any]:
    """Run a non-destructive SELECT 1 + schema readiness probe without returning any credentials."""
    url = resolve_database_url()
    is_postgres = url.startswith("postgresql")
    t0 = time.perf_counter()
    try:
        engine = get_engine()
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            alembic_rev: str | None = None
            try:
                alembic_rev = conn.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).scalar()
            except Exception:
                alembic_rev = None
            exam_count = 0
            try:
                exam_count = int(conn.execute(text("SELECT COUNT(*) FROM ts_examinations")).scalar() or 0)
            except Exception:
                exam_count = 0
        return {
            "driver": "postgresql" if is_postgres else "sqlite",
            "persistent": is_postgres,
            "connected": True,
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            "alembic_revision": alembic_rev,
            "examinations_count": exam_count,
        }
    except Exception as exc:
        return {
            "driver": "postgresql" if is_postgres else "sqlite",
            "persistent": is_postgres,
            "connected": False,
            "latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
            "alembic_revision": None,
            "examinations_count": 0,
            "error_type": type(exc).__name__,
        }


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
        pool_use_lifo=True,
        pool_size=5,
        max_overflow=10,
        connect_args={"connect_timeout": 10},
        future=True,
    )


_DEFAULT_ENGINE: Engine | None = None
_DEFAULT_SESSION_FACTORY: sessionmaker[Session] | None = None
_INIT_LOCK = threading.Lock()
_INITIALIZED_ENGINE_IDS: set[int] = set()
_SEEDED_ENGINE_IDS: set[int] = set()


def ensure_schema_initialized(engine: Engine, *, expected_exams: int | None = None) -> None:
    """Ensure ORM tables & additive columns exist cleanly using 1 fast probe query and Postgres advisory lock."""
    eid = id(engine)
    if eid in _INITIALIZED_ENGINE_IDS:
        return
    with _INIT_LOCK:
        if id(engine) in _INITIALIZED_ENGINE_IDS:
            return
        try:
            with engine.connect() as conn:
                # Check required columns without scanning subscriptions or usage
                # history. On cold starts also check the seed in this round trip.
                row = conn.execute(
                    text(
                        "SELECT (SELECT COUNT(daily_test_limit) FROM ts_examinations), "
                        "(SELECT COUNT(*) FROM (SELECT 1 FROM ts_chapters LIMIT 12) AS sample), "
                        "(SELECT is_legacy_all_exam FROM ts_subscriptions LIMIT 1), "
                        "(SELECT 1 FROM ts_daily_test_allowances LIMIT 1)"
                    )
                ).one()
                if expected_exams is not None and row[0] >= expected_exams and row[1] >= 12:
                    _SEEDED_ENGINE_IDS.add(eid)
            _INITIALIZED_ENGINE_IDS.add(id(engine))
            return
        except Exception:
            pass

        from backend.app.test_studio.models import Base

        with engine.begin() as conn:
            if engine.dialect.name == "postgresql":
                conn.execute(text("SELECT pg_advisory_xact_lock(88421077)"))
            Base.metadata.create_all(bind=conn)
        ensure_non_destructive_schema_upgrades(engine)
        _INITIALIZED_ENGINE_IDS.add(id(engine))


def is_test_studio_seeded() -> bool:
    return _DEFAULT_ENGINE is not None and id(_DEFAULT_ENGINE) in _SEEDED_ENGINE_IDS


def ensure_test_studio_ready(registry: Any | None = None) -> None:
    """Lazy, race-free Test Studio bootstrap invoked on first /api/test-studio request (never blocking $PORT)."""
    expected_exams = len(registry.list_exams(include_inactive=True)) if registry is not None else 12
    engine = get_engine(expected_exams=expected_exams)
    eid = id(engine)
    if eid in _SEEDED_ENGINE_IDS:
        return
    with _INIT_LOCK:
        if id(engine) in _SEEDED_ENGINE_IDS:
            return
        try:
            with engine.connect() as conn:
                row = conn.execute(
                    text(
                        "SELECT (SELECT COUNT(*) FROM ts_examinations) AS ex_cnt, "
                        "(SELECT COUNT(*) FROM ts_chapters) AS ch_cnt"
                    )
                ).first()
                if row and int(row[0] or 0) >= expected_exams and int(row[1] or 0) >= 12:
                    _SEEDED_ENGINE_IDS.add(id(engine))
                    return
        except Exception:
            pass

        if registry is None:
            _SEEDED_ENGINE_IDS.add(id(engine))
            return

        from backend.app.test_studio.exam_engine import sync_examinations_from_registry
        from backend.app.test_studio.syllabus import ensure_all_syllabuses_seeded

        assert _DEFAULT_SESSION_FACTORY is not None
        with _DEFAULT_SESSION_FACTORY() as session:
            if engine.dialect.name == "postgresql":
                session.execute(text("SELECT pg_advisory_xact_lock(88421078)"))
            sync_examinations_from_registry(session, registry, commit=False)
            ensure_all_syllabuses_seeded(session, commit=False)
            session.commit()
        _SEEDED_ENGINE_IDS.add(id(engine))


def get_engine(*, expected_exams: int | None = None) -> Engine:
    global _DEFAULT_ENGINE, _DEFAULT_SESSION_FACTORY
    if _DEFAULT_ENGINE is None:
        with _INIT_LOCK:
            if _DEFAULT_ENGINE is None:
                _DEFAULT_ENGINE = create_studio_engine()
                _DEFAULT_SESSION_FACTORY = sessionmaker(
                    bind=_DEFAULT_ENGINE,
                    autoflush=False,
                    autocommit=False,
                    expire_on_commit=False,
                    future=True,
                )
    ensure_schema_initialized(_DEFAULT_ENGINE, expected_exams=expected_exams)
    return _DEFAULT_ENGINE


def reset_engine_cache() -> None:
    """Reset cached SQLAlchemy engine (useful in isolated pytest fixtures)."""
    global _DEFAULT_ENGINE, _DEFAULT_SESSION_FACTORY
    if _DEFAULT_ENGINE is not None:
        _DEFAULT_ENGINE.dispose()
    _DEFAULT_ENGINE = None
    _DEFAULT_SESSION_FACTORY = None
    _INITIALIZED_ENGINE_IDS.clear()
    _SEEDED_ENGINE_IDS.clear()


def ensure_non_destructive_schema_upgrades(engine: Engine) -> None:
    """Safely backfill exam-specific subscription columns on pre-existing DBs without destructive drops."""
    insp = inspect(engine)
    existing_tables = set(insp.get_table_names())
    with engine.begin() as conn:
        if "ts_examinations" in existing_tables:
            cols = {c["name"] for c in insp.get_columns("ts_examinations")}
            if "daily_test_limit" not in cols:
                conn.execute(text("ALTER TABLE ts_examinations ADD COLUMN daily_test_limit INTEGER NOT NULL DEFAULT 5"))

        if "ts_subscriptions" in existing_tables:
            sub_cols = {c["name"] for c in insp.get_columns("ts_subscriptions")}
            alters = {
                "examination_id": "INTEGER",
                "pending_examination_id": "INTEGER",
                "razorpay_payment_id": "VARCHAR(120)",
                "next_billing_at": "TIMESTAMP",
                "is_legacy_all_exam": "BOOLEAN NOT NULL DEFAULT FALSE",
                "exam_switch_requested_at": "TIMESTAMP",
            }
            for col_name, col_type in alters.items():
                if col_name not in sub_cols:
                    conn.execute(text(f"ALTER TABLE ts_subscriptions ADD COLUMN {col_name} {col_type}"))

            # Preserve existing active/cancelled paid subscribers purchased prior to exam-specific launch
            conn.execute(
                text(
                    "UPDATE ts_subscriptions SET is_legacy_all_exam = TRUE, "
                    "next_billing_at = COALESCE(next_billing_at, current_period_end) "
                    "WHERE examination_id IS NULL AND status IN ('active', 'cancelled')"
                )
            )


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
