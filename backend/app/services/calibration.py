from typing import TypedDict

from app.engine.calibration import kupiec_pof_test, walk_forward_var_forecasts
from app.services.market_data import get_price_history


class CalibrationData(TypedDict):
    """Dated forecast breaches and aggregate Kupiec POF test results."""

    symbol: str
    horizon: int
    forecast_count: int
    breach_count: int
    expected_breach_rate: float
    actual_breach_rate: float
    kupiec_statistic: float
    kupiec_p_value: float
    verdict: str
    forecasts: list[dict[str, str | float | bool]]


class InsufficientCalibrationHistoryError(Exception):
    """Raised when a symbol has too little history for walk-forward forecasts."""


def calibrate_symbol(symbol: str, horizon: int) -> CalibrationData:
    """Backtest empirical VaR using only prices known at each forecast date.

    The historical training sample expands through each forecast date and
    advances in five-trading-day steps. Assumes price history contains enough
    observations for at least one forecast and its realized horizon.
    """
    prices = get_price_history(symbol, period="max")
    try:
        forecasts = walk_forward_var_forecasts(prices, horizon=horizon, step=5)
    except ValueError as error:
        raise InsufficientCalibrationHistoryError(str(error)) from error
    dated_forecasts = [
        {
            **forecast,
            "breach": forecast["actual_return"] < -forecast["value_at_risk"],
        }
        for forecast in forecasts
    ]
    breach_count = sum(forecast["breach"] for forecast in dated_forecasts)
    forecast_count = len(forecasts)
    statistic, p_value, verdict = kupiec_pof_test(
        breach_count,
        forecast_count,
    )
    return {
        "symbol": symbol,
        "horizon": horizon,
        "forecast_count": forecast_count,
        "breach_count": breach_count,
        "expected_breach_rate": 0.05,
        "actual_breach_rate": float(breach_count / forecast_count),
        "kupiec_statistic": statistic,
        "kupiec_p_value": p_value,
        "verdict": verdict,
        "forecasts": dated_forecasts,
    }
