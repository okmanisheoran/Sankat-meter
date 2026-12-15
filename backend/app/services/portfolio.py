from dataclasses import dataclass
from datetime import date
from typing import TypedDict

import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.engine.monte_carlo import simulate_correlated
from app.engine.risk_metrics import (
    confidence_badge,
    expected_shortfall,
    final_pnl_pct,
    loss_probabilities,
    max_drawdown_stats,
    percentile_bands,
    risk_score,
    value_at_risk,
)
from app.models.account import Account
from app.models.trade import Position
from app.services.market_data import get_price_history
from app.services.trading import AccountNotFoundError

_MIN_CORRELATION_DAYS = 60
_MIN_BETA_OBSERVATIONS = 30
_RISK_DISCLAIMER = (
    "Educational simulation only using virtual money; not investment advice "
    "or a buy/sell recommendation."
)
_SCENARIO_WINDOWS: dict[str, tuple[date, date]] = {
    "covid_2020": (date(2020, 2, 19), date(2020, 3, 23)),
    "gfc_2008": (date(2008, 9, 1), date(2009, 3, 31)),
}


@dataclass(frozen=True)
class _Holding:
    symbol: str
    quantity: float
    latest_price: float
    market_value: float
    prices: pd.Series


class PortfolioRiskData(TypedDict):
    """Currency-scaled risk output for a current portfolio."""

    portfolio_value: float
    score: int
    label: str
    confidence: dict[str, object]
    value_at_risk_pct: float
    value_at_risk_currency: float
    expected_shortfall_pct: float
    expected_shortfall_currency: float
    loss_probabilities: dict[str, float]
    fan_chart_bands: list[dict[str, object]]
    correlation_symbols: list[str]
    correlation_matrix: list[list[float]]
    concentration_warning: str | None
    disclaimer: str


class StressHoldingData(TypedDict):
    """Stress return, market value, and estimation source for one holding."""

    symbol: str
    market_value: float
    estimated_return_pct: float
    estimated_beta: float | None
    data_source: str


class StressTestData(TypedDict):
    """Portfolio loss and per-position methods for a stress scenario."""

    scenario: str
    portfolio_value: float
    portfolio_loss_currency: float
    portfolio_loss_pct: float
    holdings: list[StressHoldingData]
    assumptions: list[str]
    disclaimer: str


class NoPositionsError(Exception):
    """Raised when an account has no positions to analyze."""


class InsufficientPortfolioHistoryError(Exception):
    """Raised when portfolio holdings lack enough common history."""


class HistoricalScenarioDataError(Exception):
    """Raised when a historical benchmark scenario cannot be evaluated."""


def _normalized_prices(prices: pd.Series, symbol: str) -> pd.Series:
    """Return price data indexed by normalized, timezone-naive calendar dates."""
    index = pd.DatetimeIndex(prices.index)
    if index.tz is not None:
        index = index.tz_localize(None)
    index = index.normalize()
    return (
        pd.Series(
            prices.to_numpy(dtype=np.float64),
            index=index,
            name=symbol,
        )
        .dropna()
        .sort_index()
    )


def _current_holdings(
    session: Session,
    account_id: int,
    period: str,
) -> list[_Holding]:
    """Load an account's open positions and their latest adjusted-close values."""
    if session.get(Account, account_id) is None:
        raise AccountNotFoundError(f"Account {account_id} was not found.")
    positions = session.scalars(
        select(Position)
        .where(Position.account_id == account_id)
        .order_by(Position.symbol)
    ).all()
    if not positions:
        raise NoPositionsError(f"Account {account_id} has no open positions.")

    holdings: list[_Holding] = []
    for position in positions:
        raw_prices = get_price_history(position.symbol, period=period)
        prices = _normalized_prices(raw_prices, position.symbol)
        latest_price = float(prices.iloc[-1])
        quantity = float(position.quantity)
        holdings.append(
            _Holding(
                symbol=position.symbol,
                quantity=quantity,
                latest_price=latest_price,
                market_value=quantity * latest_price,
                prices=prices,
            )
        )
    return holdings


def get_portfolio_risk(
    session: Session,
    account_id: int,
    horizon_days: int,
    n_paths: int,
    seed: int | None,
) -> PortfolioRiskData:
    """Simulate correlated holdings and return weighted portfolio risk metrics.

    Asset multipliers are combined using each holding's current market-value
    weight. Assumes at least 60 common daily observations and treats cash as
    risk-free and outside invested portfolio value.
    """
    holdings = _current_holdings(session, account_id, period="3y")
    symbols = [holding.symbol for holding in holdings]
    prices = pd.concat(
        [holding.prices.rename(holding.symbol) for holding in holdings],
        axis=1,
        join="inner",
    ).dropna()
    returns = np.log(prices / prices.shift(1)).dropna()
    if len(returns) < _MIN_CORRELATION_DAYS:
        raise InsufficientPortfolioHistoryError(
            "Positions need at least 60 common trading days for correlated risk."
        )

    portfolio_value = sum(holding.market_value for holding in holdings)
    weights = np.array(
        [holding.market_value / portfolio_value for holding in holdings],
        dtype=np.float64,
    )
    asset_paths = simulate_correlated(
        returns,
        weights,
        horizon_days=horizon_days,
        n_paths=n_paths,
        seed=seed,
    )
    portfolio_paths = np.sum(
        asset_paths * weights[np.newaxis, np.newaxis, :],
        axis=2,
    )
    pnl = final_pnl_pct(portfolio_paths)
    var = value_at_risk(pnl)
    cvar = expected_shortfall(pnl)
    probabilities = loss_probabilities(pnl)
    _, percentile_95_drawdown = max_drawdown_stats(portfolio_paths)
    portfolio_returns = returns.to_numpy(dtype=np.float64) @ weights
    annualized_volatility = float(np.std(portfolio_returns, ddof=1) * np.sqrt(252))
    recent_volatility = float(np.std(portfolio_returns[-20:], ddof=1) * np.sqrt(252))
    yearly_volatility = float(np.std(portfolio_returns[-252:], ddof=1) * np.sqrt(252))
    confidence, confidence_reasons = confidence_badge(
        history_length=len(returns),
        recent_vol=recent_volatility,
        yearly_vol=yearly_volatility,
    )
    score, label = risk_score(
        cvar=cvar,
        annualized_volatility=annualized_volatility,
        loss_probability_10pct=probabilities[0.10],
        drawdown=percentile_95_drawdown,
    )
    bands = percentile_bands(portfolio_paths)
    concentration = np.flatnonzero(weights > 0.40)
    warning = None
    if concentration.size:
        positions = ", ".join(
            f"{symbols[index]} ({weights[index]:.1%})" for index in concentration
        )
        warning = f"Concentrated exposure above 40% of invested value: {positions}."

    return {
        "portfolio_value": portfolio_value,
        "score": score,
        "label": label,
        "confidence": {
            "badge": confidence,
            "reasons": confidence_reasons,
        },
        "value_at_risk_pct": var,
        "value_at_risk_currency": var * portfolio_value,
        "expected_shortfall_pct": cvar,
        "expected_shortfall_currency": cvar * portfolio_value,
        "loss_probabilities": {
            f"{threshold:.0%}": probability
            for threshold, probability in probabilities.items()
        },
        "fan_chart_bands": [
            {
                "percentile": percentile,
                "portfolio_values": (values * portfolio_value).tolist(),
            }
            for percentile, values in bands.items()
        ],
        "correlation_symbols": symbols,
        "correlation_matrix": returns.corr().to_numpy(dtype=np.float64).tolist(),
        "concentration_warning": warning,
        "disclaimer": _RISK_DISCLAIMER,
    }


def _scenario_return(
    prices: pd.Series,
    start_date: date,
    end_date: date,
) -> float | None:
    """Return actual simple return for a fully covered historical window."""
    normalized = _normalized_prices(prices, str(prices.name or "price"))
    start = pd.Timestamp(start_date)
    end = pd.Timestamp(end_date)
    if normalized.empty or normalized.index[0] > start or normalized.index[-1] < end:
        return None
    window = normalized.loc[(normalized.index >= start) & (normalized.index <= end)]
    if len(window) < 2:
        return None
    return float(window.iloc[-1] / window.iloc[0] - 1)


def _market_index_for(symbol: str) -> str:
    """Choose the benchmark index for an NSE or other exchange ticker."""
    return "^NSEI" if symbol.upper().endswith(".NS") else "^GSPC"


def _estimate_beta(
    asset_prices: pd.Series | None,
    market_prices: pd.Series,
    start_date: date,
    end_date: date,
) -> tuple[float, str]:
    """Estimate beta outside the stress window or use a disclosed neutral proxy."""
    market_index = str(market_prices.name or "market index")
    normalized_market = _normalized_prices(market_prices, market_index)
    if asset_prices is None:
        return (
            1.0,
            "Estimated with the market return using assumed beta 1.0; no holding history was available.",
        )

    normalized_asset = _normalized_prices(
        asset_prices,
        str(asset_prices.name or "asset"),
    )
    daily_returns = pd.concat(
        [
            normalized_asset.pct_change().rename("asset"),
            normalized_market.pct_change().rename("market"),
        ],
        axis=1,
        join="inner",
    ).dropna()
    outside_window = daily_returns.loc[
        (daily_returns.index < pd.Timestamp(start_date))
        | (daily_returns.index > pd.Timestamp(end_date))
    ]
    market_variance = float(outside_window["market"].var(ddof=1))
    if (
        len(outside_window) >= _MIN_BETA_OBSERVATIONS
        and np.isfinite(market_variance)
        and market_variance > 0
    ):
        beta = float(
            outside_window["asset"].cov(outside_window["market"]) / market_variance
        )
        if np.isfinite(beta):
            return (
                beta,
                f"Estimated from {len(outside_window)} matched daily returns against {market_index}, excluding the scenario window.",
            )
    return (
        1.0,
        f"Estimated using {market_index} with assumed beta 1.0 because fewer than 30 reliable matched returns were available.",
    )


def run_portfolio_stress(
    session: Session,
    account_id: int,
    scenario: str,
    market_shock_pct: float | None,
) -> StressTestData:
    """Return currency and percentage loss for a portfolio stress scenario.

    Historical scenarios use actual holding returns when the full window is
    covered; otherwise beta to an exchange-appropriate market index estimates
    the holding return. Assumes market values use the latest adjusted closes.
    """
    holdings = _current_holdings(session, account_id, period="max")
    portfolio_value = sum(holding.market_value for holding in holdings)
    results: list[StressHoldingData] = []
    assumptions = [
        "Portfolio value includes invested positions and excludes account cash.",
        "Position market values are denominated in the account's base currency; no FX conversion is applied.",
        "The market proxy is ^NSEI for .NS symbols and ^GSPC for other symbols.",
        "Beta estimates exclude returns inside the stress window.",
    ]

    if scenario == "custom":
        if market_shock_pct is None:
            raise ValueError("market_shock_pct is required for a custom scenario.")
        for holding in holdings:
            results.append(
                {
                    "symbol": holding.symbol,
                    "market_value": holding.market_value,
                    "estimated_return_pct": market_shock_pct,
                    "estimated_beta": None,
                    "data_source": "Custom market shock applied uniformly to the holding.",
                }
            )
    else:
        if scenario not in _SCENARIO_WINDOWS:
            raise ValueError("scenario must be covid_2020, gfc_2008, or custom.")
        start_date, end_date = _SCENARIO_WINDOWS[scenario]
        market_series_by_symbol: dict[str, pd.Series] = {}
        for holding in holdings:
            actual_return = _scenario_return(
                holding.prices,
                start_date,
                end_date,
            )
            if actual_return is not None:
                results.append(
                    {
                        "symbol": holding.symbol,
                        "market_value": holding.market_value,
                        "estimated_return_pct": actual_return,
                        "estimated_beta": None,
                        "data_source": (
                            f"Actual adjusted-close return from {start_date} "
                            f"to {end_date}."
                        ),
                    }
                )
                continue

            index_symbol = _market_index_for(holding.symbol)
            if index_symbol not in market_series_by_symbol:
                market_series_by_symbol[index_symbol] = get_price_history(
                    index_symbol,
                    period="max",
                )
            market_prices = market_series_by_symbol[index_symbol]
            market_return = _scenario_return(market_prices, start_date, end_date)
            if market_return is None:
                raise HistoricalScenarioDataError(
                    f"Market index {index_symbol} has no complete {scenario} data."
                )
            beta, source = _estimate_beta(
                holding.prices,
                market_prices,
                start_date,
                end_date,
            )
            estimated_return = max(-1.0, beta * market_return)
            results.append(
                {
                    "symbol": holding.symbol,
                    "market_value": holding.market_value,
                    "estimated_return_pct": estimated_return,
                    "estimated_beta": beta,
                    "data_source": source,
                }
            )
        assumptions.append(
            f"Historical window: {start_date.isoformat()} through {end_date.isoformat()}."
        )

    portfolio_change = sum(
        result["market_value"] * result["estimated_return_pct"] for result in results
    )
    portfolio_loss = max(0.0, -portfolio_change)
    return {
        "scenario": scenario,
        "portfolio_value": portfolio_value,
        "portfolio_loss_currency": portfolio_loss,
        "portfolio_loss_pct": portfolio_loss / portfolio_value,
        "holdings": results,
        "assumptions": assumptions,
        "disclaimer": _RISK_DISCLAIMER,
    }
