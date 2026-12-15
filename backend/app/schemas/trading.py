from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class AccountCreateRequest(BaseModel):
    """Validated starting currency and cash for a new paper account."""

    base_currency: str = Field(min_length=3, max_length=3)
    starting_cash: float = Field(default=100_000, gt=0, allow_inf_nan=False)

    @field_validator("base_currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        """Return a three-letter uppercase currency code."""
        currency = value.strip().upper()
        if len(currency) != 3 or not currency.isalpha():
            raise ValueError("base_currency must be a three-letter currency code.")
        return currency


class AccountCreateResponse(BaseModel):
    """New account identifier and private device token."""

    account_id: int
    device_token: str


class PositionSummary(BaseModel):
    """A current holding priced at the latest adjusted close."""

    symbol: str
    quantity: float
    avg_price: float
    latest_price: float
    market_value: float
    unrealized_pnl: float


class AccountSummaryResponse(BaseModel):
    """Cash, current holdings, unrealized P&L, and total account value."""

    account_id: int
    base_currency: str
    cash: float
    positions: list[PositionSummary]
    total_value: float


class TradeCreateRequest(BaseModel):
    """Validated buy or sell request executed at the latest market close."""

    account_id: int = Field(ge=1)
    symbol: str = Field(min_length=1, max_length=32)
    side: Literal["buy", "sell"]
    quantity: float = Field(gt=0, allow_inf_nan=False)
    snapshot_id: int | None = Field(default=None, ge=1)

    @field_validator("symbol")
    @classmethod
    def normalize_symbol(cls, value: str) -> str:
        """Return a non-blank uppercase market symbol."""
        symbol = value.strip().upper()
        if not symbol:
            raise ValueError("symbol must not be blank.")
        return symbol


class TradeResponse(BaseModel):
    """Executed trade details and the linked risk score, if available."""

    id: int
    account_id: int
    symbol: str
    side: Literal["buy", "sell"]
    quantity: float
    price: float
    executed_at: datetime
    snapshot_id: int | None
    risk_score: int | None
    disclaimer: str = (
        "Educational simulation only using virtual money; not investment advice "
        "or a buy/sell recommendation."
    )


class FanChartBand(BaseModel):
    """A percentile path of position values from the original simulation."""

    percentile: float
    position_values: list[float]


class TradeReviewResponse(BaseModel):
    """Stored forecast bands and actual values for a paper-trade review."""

    trade_id: int
    symbol: str
    snapshot_available: bool
    confidence: Literal["High", "Medium", "Low"] | None
    horizon_days: int | None
    forecast_created_at: datetime | None
    forecast_fan_chart_bands: list[FanChartBand]
    actual_path: list[float]
    actual_dates: list[str]
    actual_final_value: float | None
    holding_period_ended: bool
    inside_90_percent_range: bool | None
    disclaimer: str
