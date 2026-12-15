import secrets
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import TypedDict

import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.account import Account
from app.models.sim_snapshot import SimSnapshot
from app.models.trade import Position, Trade
from app.services.market_data import get_price_history

_ZERO = Decimal(0)


class TradingError(Exception):
    """Base class for expected paper-trading service errors."""


class AccountNotFoundError(TradingError):
    """Raised when an account id does not exist."""


class SnapshotNotFoundError(TradingError):
    """Raised when a requested simulation snapshot does not exist."""


class TradeNotFoundError(TradingError):
    """Raised when a trade does not exist for the requested account."""


class InsufficientCashError(TradingError):
    """Raised when an account cannot afford a requested buy."""


class InsufficientSharesError(TradingError):
    """Raised when an account cannot sell more shares than it owns."""


class TradingValidationError(TradingError):
    """Raised when a direct trading-service call has invalid trade values."""


class PositionValuation(TypedDict):
    """Market value and unrealized P&L for one account position."""

    symbol: str
    quantity: float
    avg_price: float
    latest_price: float
    market_value: float
    unrealized_pnl: float


class AccountSummary(TypedDict):
    """Account cash, current position values, and total virtual value."""

    account_id: int
    base_currency: str
    cash: float
    positions: list[PositionValuation]
    total_value: float


class TradeHistoryItem(TypedDict):
    """Executed trade details joined to its stored risk score."""

    id: int
    account_id: int
    symbol: str
    side: str
    quantity: float
    price: float
    executed_at: datetime
    snapshot_id: int | None
    risk_score: int | None


class TradeReviewData(TypedDict):
    """Original forecast and observed outcome for one completed or open trade."""

    trade_id: int
    symbol: str
    snapshot_available: bool
    confidence: str | None
    horizon_days: int | None
    forecast_created_at: datetime | None
    forecast_fan_chart_bands: list[dict[str, object]]
    actual_path: list[float]
    actual_dates: list[str]
    actual_final_value: float | None
    holding_period_ended: bool
    inside_90_percent_range: bool | None
    disclaimer: str


def _decimal(value: float | Decimal) -> Decimal:
    """Convert a numeric trade value to a finite Decimal."""
    try:
        converted = Decimal(str(value))
    except InvalidOperation as error:
        raise TradingValidationError("Trade values must be valid numbers.") from error
    if not converted.is_finite():
        raise TradingValidationError("Trade values must be finite.")
    return converted


def _latest_close(symbol: str) -> Decimal:
    """Fetch a symbol's latest adjusted close through the market data service."""
    prices = get_price_history(symbol)
    if prices.empty:
        raise TradingValidationError(f"No latest price is available for '{symbol}'.")
    price = _decimal(float(prices.iloc[-1]))
    if price <= _ZERO:
        raise TradingValidationError(f"Latest price for '{symbol}' must be positive.")
    return price


def create_account(
    session: Session,
    base_currency: str,
    starting_cash: float,
) -> Account:
    """Persist an account from currency and cash, returning it with a new token.

    Assumes the currency is validated and starting cash is positive.
    """
    cash = _decimal(starting_cash)
    if cash <= _ZERO:
        raise TradingValidationError("starting_cash must be greater than zero.")
    account = Account(
        device_token=secrets.token_urlsafe(32),
        base_currency=base_currency,
        starting_cash=cash,
        cash=cash,
    )
    with session.begin():
        session.add(account)
        session.flush()
    return account


def get_account_summary(session: Session, account_id: int) -> AccountSummary:
    """Return cash, market-valued positions, unrealized P&L, and total value.

    Assumes each held symbol has a latest close available from the market service.
    """
    account = session.get(Account, account_id)
    if account is None:
        raise AccountNotFoundError(f"Account {account_id} was not found.")

    positions = session.scalars(
        select(Position)
        .where(Position.account_id == account_id)
        .order_by(Position.symbol)
    ).all()
    position_summaries: list[PositionValuation] = []
    total_positions_value = _ZERO
    for position in positions:
        latest_price = _latest_close(position.symbol)
        market_value = position.quantity * latest_price
        unrealized_pnl = (latest_price - position.avg_price) * position.quantity
        total_positions_value += market_value
        position_summaries.append(
            {
                "symbol": position.symbol,
                "quantity": float(position.quantity),
                "avg_price": float(position.avg_price),
                "latest_price": float(latest_price),
                "market_value": float(market_value),
                "unrealized_pnl": float(unrealized_pnl),
            }
        )

    return {
        "account_id": account.id,
        "base_currency": account.base_currency,
        "cash": float(account.cash),
        "positions": position_summaries,
        "total_value": float(account.cash + total_positions_value),
    }


def execute_trade(
    session: Session,
    account_id: int,
    symbol: str,
    side: str,
    quantity: float,
    snapshot_id: int | None = None,
) -> tuple[Trade, int | None]:
    """Atomically execute a trade at the latest close and return its risk score.

    Assumes the account has enough cash or shares and any snapshot exists.
    """
    if side not in {"buy", "sell"}:
        raise TradingValidationError("side must be 'buy' or 'sell'.")
    trade_quantity = _decimal(quantity)
    if trade_quantity <= _ZERO:
        raise TradingValidationError("quantity must be greater than zero.")

    normalized_symbol = symbol.strip().upper()
    if not normalized_symbol:
        raise TradingValidationError("symbol must not be blank.")
    price = _latest_close(normalized_symbol)
    trade_value = trade_quantity * price
    snapshot_risk_score: int | None = None

    with session.begin():
        account = session.get(Account, account_id)
        if account is None:
            raise AccountNotFoundError(f"Account {account_id} was not found.")

        if snapshot_id is not None:
            snapshot = session.get(SimSnapshot, snapshot_id)
            if snapshot is None:
                raise SnapshotNotFoundError(
                    f"Simulation snapshot {snapshot_id} was not found."
                )
            snapshot_risk_score = snapshot.risk_score

        position = session.scalar(
            select(Position).where(
                Position.account_id == account_id,
                Position.symbol == normalized_symbol,
            )
        )

        if side == "buy":
            if account.cash < trade_value:
                raise InsufficientCashError(
                    "Insufficient cash to complete this buy trade."
                )
            account.cash -= trade_value
            if position is None:
                position = Position(
                    account_id=account_id,
                    symbol=normalized_symbol,
                    quantity=trade_quantity,
                    avg_price=price,
                )
                session.add(position)
            else:
                previous_value = position.quantity * position.avg_price
                position.quantity += trade_quantity
                position.avg_price = (previous_value + trade_value) / position.quantity
        else:
            if position is None or position.quantity < trade_quantity:
                raise InsufficientSharesError(
                    f"Insufficient shares of '{normalized_symbol}' to complete this sell."
                )
            account.cash += trade_value
            position.quantity -= trade_quantity
            if position.quantity == _ZERO:
                session.delete(position)

        trade = Trade(
            account_id=account_id,
            symbol=normalized_symbol,
            side=side,
            quantity=trade_quantity,
            price=price,
            snapshot_id=snapshot_id,
        )
        session.add(trade)
        session.flush()

    return trade, snapshot_risk_score


def get_trade_history(
    session: Session,
    account_id: int,
) -> list[TradeHistoryItem]:
    """Return newest-first trades with linked risk scores for an account.

    Assumes the requested account exists.
    """
    if session.get(Account, account_id) is None:
        raise AccountNotFoundError(f"Account {account_id} was not found.")

    rows = session.execute(
        select(Trade, SimSnapshot.risk_score)
        .outerjoin(SimSnapshot, Trade.snapshot_id == SimSnapshot.id)
        .where(Trade.account_id == account_id)
        .order_by(Trade.executed_at.desc(), Trade.id.desc())
    ).all()
    return [
        {
            "id": trade.id,
            "account_id": trade.account_id,
            "symbol": trade.symbol,
            "side": trade.side,
            "quantity": float(trade.quantity),
            "price": float(trade.price),
            "executed_at": trade.executed_at,
            "snapshot_id": trade.snapshot_id,
            "risk_score": risk_score,
        }
        for trade, risk_score in rows
    ]


def get_trade_review(
    session: Session,
    account_id: int,
    trade_id: int,
) -> TradeReviewData:
    """Return a trade's stored fan chart and its observed price path.

    The saved forecast is rescaled to the executed position value. Actual
    closes begin at the last available close on or before execution; a horizon
    is complete only when all subsequent trading-day closes are available.
    """
    if session.get(Account, account_id) is None:
        raise AccountNotFoundError(f"Account {account_id} was not found.")
    trade = session.scalar(
        select(Trade).where(
            Trade.id == trade_id,
            Trade.account_id == account_id,
        )
    )
    if trade is None:
        raise TradeNotFoundError(
            f"Trade {trade_id} was not found for account {account_id}."
        )

    empty_review: TradeReviewData = {
        "trade_id": trade.id,
        "symbol": trade.symbol,
        "snapshot_available": False,
        "confidence": None,
        "horizon_days": None,
        "forecast_created_at": None,
        "forecast_fan_chart_bands": [],
        "actual_path": [],
        "actual_dates": [],
        "actual_final_value": None,
        "holding_period_ended": False,
        "inside_90_percent_range": None,
        "disclaimer": (
            "Educational simulation only using virtual money; not investment "
            "advice or a buy/sell recommendation."
        ),
    }
    if trade.snapshot_id is None:
        return empty_review
    snapshot = session.get(SimSnapshot, trade.snapshot_id)
    if snapshot is None or not isinstance(snapshot.metrics_json, dict):
        return empty_review

    metrics = snapshot.metrics_json
    raw_bands = metrics.get("fan_chart_bands")
    raw_params = snapshot.params_json
    if not isinstance(raw_bands, list) or not isinstance(raw_params, dict):
        return empty_review
    stored_position_value = raw_params.get("position_value")
    if (
        not isinstance(stored_position_value, (int, float))
        or stored_position_value <= 0
    ):
        return empty_review
    scale = float(trade.quantity * trade.price) / float(stored_position_value)
    bands: list[dict[str, object]] = []
    for band in raw_bands:
        if not isinstance(band, dict):
            continue
        percentile = band.get("percentile")
        values = band.get("position_values")
        if (
            isinstance(percentile, (int, float))
            and isinstance(values, list)
            and all(isinstance(value, (int, float)) for value in values)
        ):
            bands.append(
                {
                    "percentile": float(percentile),
                    "position_values": [float(value) * scale for value in values],
                }
            )
    if not bands:
        return empty_review

    horizon_days = snapshot.horizon_days
    prices = get_price_history(trade.symbol, period="max").dropna().sort_index()
    if prices.empty:
        return {
            **empty_review,
            "snapshot_available": True,
            "confidence": snapshot.confidence,
            "horizon_days": horizon_days,
            "forecast_created_at": snapshot.created_at,
            "forecast_fan_chart_bands": bands,
        }

    index = pd.DatetimeIndex(prices.index)
    if index.tz is not None:
        index = index.tz_localize(None)
    normalized = (
        pd.Series(
            prices.to_numpy(dtype=np.float64),
            index=index.normalize(),
        )
        .groupby(level=0)
        .last()
    )
    trade_date = pd.Timestamp(trade.executed_at)
    if trade_date.tzinfo is not None:
        trade_date = trade_date.tz_localize(None)
    start_index = (
        int(normalized.index.searchsorted(trade_date.normalize(), side="right")) - 1
    )
    if start_index < 0:
        return {
            **empty_review,
            "snapshot_available": True,
            "confidence": snapshot.confidence,
            "horizon_days": horizon_days,
            "forecast_created_at": snapshot.created_at,
            "forecast_fan_chart_bands": bands,
        }

    end_index = min(start_index + horizon_days, len(normalized) - 1)
    actual_closes = normalized.iloc[start_index : end_index + 1]
    actual_path = (
        actual_closes.to_numpy(dtype=np.float64) * float(trade.quantity)
    ).tolist()
    actual_dates = [value.date().isoformat() for value in actual_closes.index]
    holding_period_ended = start_index + horizon_days < len(normalized)
    actual_final_value = actual_path[-1] if holding_period_ended else None
    inside_range: bool | None = None
    if holding_period_ended:
        lower = next(
            (band["position_values"][-1] for band in bands if band["percentile"] == 5),
            None,
        )
        upper = next(
            (band["position_values"][-1] for band in bands if band["percentile"] == 95),
            None,
        )
        if isinstance(lower, (int, float)) and isinstance(upper, (int, float)):
            inside_range = lower <= actual_path[-1] <= upper

    return {
        "trade_id": trade.id,
        "symbol": trade.symbol,
        "snapshot_available": True,
        "confidence": snapshot.confidence,
        "horizon_days": horizon_days,
        "forecast_created_at": snapshot.created_at,
        "forecast_fan_chart_bands": bands,
        "actual_path": actual_path,
        "actual_dates": actual_dates,
        "actual_final_value": actual_final_value,
        "holding_period_ended": holding_period_ended,
        "inside_90_percent_range": inside_range,
        "disclaimer": empty_review["disclaimer"],
    }
