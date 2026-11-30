from __future__ import annotations

import os
from pathlib import Path

from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

from .models import Base


def normalize_database_url(database_url: str) -> str:
    """Normalize postgres:// / postgresql:// URLs to use psycopg v3 driver."""
    trimmed = (database_url or "").strip()
    if trimmed.startswith("postgres://"):
        return "postgresql+psycopg://" + trimmed[len("postgres://") :]
    if trimmed.startswith("postgresql://"):
        return "postgresql+psycopg://" + trimmed[len("postgresql://") :]
    return trimmed


def build_engine_and_session(
    database_url: str, *, serverless: bool = False
) -> tuple[Engine, sessionmaker[Session]]:
    """Create a SQLAlchemy Engine and session factory for SQLite or PostgreSQL."""
    normalized_url = normalize_database_url(database_url)
    url = make_url(normalized_url)
    if url.drivername.startswith("sqlite"):
        db_path = url.database
        if db_path and db_path != ":memory:" and not db_path.startswith("file::memory:"):
            Path(db_path).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)
        engine = create_engine(
            normalized_url,
            connect_args={"check_same_thread": False},
            future=True,
        )
    else:
        use_null_pool = serverless or bool(os.environ.get("VERCEL"))
        kwargs: dict[str, object] = {"pool_pre_ping": True, "future": True}
        if url.drivername == "postgresql+psycopg":
            # Disable server-side prepared statements for PgBouncer/Supavisor transaction pooler (:6543)
            kwargs["connect_args"] = {"prepare_threshold": None}
        if use_null_pool:
            kwargs["poolclass"] = NullPool
        engine = create_engine(normalized_url, **kwargs)

    session_factory = sessionmaker(
        bind=engine,
        autoflush=False,
        expire_on_commit=False,
    )
    return engine, session_factory


def init_db(engine: Engine) -> None:
    """Create all database tables defined on Base metadata."""
    Base.metadata.create_all(bind=engine)
