from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, DateTime, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class Account(Base):
    """A virtual-money account keyed by an unguessable device token."""

    __tablename__ = "accounts"
    __table_args__ = (
        CheckConstraint("starting_cash > 0", name="ck_accounts_positive_starting_cash"),
        CheckConstraint("cash >= 0", name="ck_accounts_non_negative_cash"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    device_token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    base_currency: Mapped[str] = mapped_column(String(3))
    starting_cash: Mapped[Decimal] = mapped_column(Numeric(20, 8))
    cash: Mapped[Decimal] = mapped_column(Numeric(20, 8))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(UTC),
    )
