from __future__ import annotations

from pathlib import Path

from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

from .models import Base


def build_engine_and_session(database_url: str) -> tuple[Engine, sessionmaker[Session]]:
    """Create a SQLAlchemy Engine and session factory for SQLite or PostgreSQL."""
    url = make_url(database_url)
    if url.drivername.startswith("sqlite"):
        db_path = url.database
        if db_path and db_path != ":memory:" and not db_path.startswith("file::memory:"):
            Path(db_path).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)
        engine = create_engine(
            database_url,
            connect_args={"check_same_thread": False},
            future=True,
        )
    else:
        engine = create_engine(
            database_url,
            pool_pre_ping=True,
            future=True,
        )

    session_factory = sessionmaker(
        bind=engine,
        autoflush=False,
        expire_on_commit=False,
    )
    return engine, session_factory


def init_db(engine: Engine) -> None:
    """Create all database tables defined on Base metadata."""
    Base.metadata.create_all(bind=engine)
