from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.engine.interfaces import DBAPIConnection
from sqlalchemy.orm import Session, sessionmaker

from app.models.base import Base

_DATABASE_PATH = Path(__file__).resolve().parents[1] / "risk_meter.db"
engine = create_engine(
    f"sqlite:///{_DATABASE_PATH.as_posix()}",
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    expire_on_commit=False,
)


@event.listens_for(engine, "connect")
def _enable_sqlite_foreign_keys(
    connection: DBAPIConnection,
    record: object,
) -> None:
    """Enable SQLite foreign-key enforcement for each new connection."""
    cursor = connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


def init_db() -> None:
    """Create missing tables for the registered trading models."""
    from app.models.account import Account
    from app.models.sim_snapshot import SimSnapshot
    from app.models.trade import Position, Trade

    _ = (Account, SimSnapshot, Position, Trade)
    Base.metadata.create_all(bind=engine)


def get_db() -> Generator[Session, None, None]:
    """Yield a request-scoped database session and close it after use."""
    with SessionLocal() as session:
        yield session
