from math import isfinite
from typing import TypedDict

import numpy as np
import pandas as pd
from scipy.stats import chi2

_MIN_TRAINING_DAYS = 60
_MIN_HORIZON_OBSERVATIONS = 20
_EXPECTED_BREACH_RATE = 0.05


class WalkForwardForecast(TypedDict):
    """A forecast with its as-of date, VaR, and subsequent realized return."""

    forecast_date: str
    training_cutoff_date: str
    value_at_risk: float
    actual_return: float


def walk_forward_var_forecasts(
    prices: pd.Series,
    horizon: int = 21,
    step: int = 5,
) -> list[WalkForwardForecast]:
    """Forecast empirical 95% VaR and realized returns without using future data.

    At each forecast date, the historical distribution ends at the prior
    close; the realized return spans that close through the next ``horizon``
    closes. Forecast dates advance by ``step``. Assumes positive, finite,
    date-indexed prices and enough history for at least 60 training days and
    20 historical horizon observations.
    """
    if isinstance(horizon, bool) or not isinstance(horizon, int) or horizon < 1:
        raise ValueError("horizon must be a positive integer.")
    if isinstance(step, bool) or not isinstance(step, int) or step < 1:
        raise ValueError("step must be a positive integer.")

    clean_prices = prices.dropna().sort_index()
    values = clean_prices.to_numpy(dtype=np.float64)
    if values.ndim != 1 or values.size == 0:
        raise ValueError("prices must be a non-empty one-dimensional series.")
    if not np.isfinite(values).all() or np.any(values <= 0):
        raise ValueError("prices must contain only finite positive values.")
    if not clean_prices.index.is_unique:
        raise ValueError("prices must have unique dates.")

    first_forecast_index = max(
        _MIN_TRAINING_DAYS,
        horizon + _MIN_HORIZON_OBSERVATIONS,
    )
    forecasts: list[WalkForwardForecast] = []
    for forecast_index in range(
        first_forecast_index,
        values.size - horizon + 1,
        step,
    ):
        training_prices = values[:forecast_index]
        historical_horizon_returns = (
            training_prices[horizon:] / training_prices[:-horizon] - 1
        )
        if historical_horizon_returns.size < _MIN_HORIZON_OBSERVATIONS:
            continue

        forecast_var = max(
            0.0,
            -float(np.quantile(historical_horizon_returns, _EXPECTED_BREACH_RATE)),
        )
        actual_return = float(
            values[forecast_index + horizon - 1] / values[forecast_index - 1] - 1
        )
        forecast_date = (
            pd.Timestamp(clean_prices.index[forecast_index]).date().isoformat()
        )
        training_cutoff_date = (
            pd.Timestamp(clean_prices.index[forecast_index - 1]).date().isoformat()
        )
        forecasts.append(
            {
                "forecast_date": forecast_date,
                "training_cutoff_date": training_cutoff_date,
                "value_at_risk": forecast_var,
                "actual_return": actual_return,
            }
        )

    if not forecasts:
        raise ValueError("Not enough price history to produce calibration forecasts.")
    return forecasts


def kupiec_pof_test(
    breaches: int,
    forecast_count: int,
    expected_breach_rate: float = _EXPECTED_BREACH_RATE,
) -> tuple[float, float, str]:
    """Return Kupiec POF statistic, p-value, and an explanatory verdict.

    The null model fixes the breach probability to the expected rate while the
    alternative uses the observed rate. Assumes a positive forecast count and
    a breach count between zero and that count.
    """
    if (
        isinstance(forecast_count, bool)
        or not isinstance(forecast_count, int)
        or forecast_count < 1
    ):
        raise ValueError("forecast_count must be a positive integer.")
    if (
        isinstance(breaches, bool)
        or not isinstance(breaches, int)
        or not 0 <= breaches <= forecast_count
    ):
        raise ValueError("breaches must be between zero and forecast_count.")
    if not isfinite(expected_breach_rate) or not 0 < expected_breach_rate < 1:
        raise ValueError("expected_breach_rate must be between zero and one.")

    observed_rate = breaches / forecast_count
    null_log_likelihood = breaches * np.log(expected_breach_rate) + (
        forecast_count - breaches
    ) * np.log1p(-expected_breach_rate)
    alternative_log_likelihood = 0.0
    if breaches:
        alternative_log_likelihood += breaches * np.log(observed_rate)
    if breaches < forecast_count:
        alternative_log_likelihood += (forecast_count - breaches) * np.log1p(
            -observed_rate
        )

    statistic = float(max(0.0, 2 * (alternative_log_likelihood - null_log_likelihood)))
    p_value = float(chi2.sf(statistic, df=1))
    if p_value < 0.05 and observed_rate > expected_breach_rate:
        verdict = (
            "The breach rate is significantly above 5%; the VaR forecast may "
            "understate losses."
        )
    elif p_value < 0.05:
        verdict = (
            "The breach rate is significantly below 5%; the VaR forecast may "
            "be conservative."
        )
    else:
        verdict = "The breach rate is not significantly different from 5%."
    return statistic, p_value, verdict
