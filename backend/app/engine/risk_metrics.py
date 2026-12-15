import numpy as np
from numpy.typing import ArrayLike, NDArray

CVAR_WEIGHT = 0.40
VOLATILITY_WEIGHT = 0.25
LOSS_PROBABILITY_WEIGHT = 0.20
DRAWDOWN_WEIGHT = 0.15

CVAR_CAP = 0.30
ANNUALIZED_VOLATILITY_CAP = 0.80
DRAWDOWN_CAP = 0.50


def _validate_paths(paths: ArrayLike) -> NDArray[np.float64]:
    """Return finite positive two-dimensional price multiplier paths."""
    values = np.asarray(paths, dtype=np.float64)
    if values.ndim != 2 or values.shape[0] == 0 or values.shape[1] < 2:
        raise ValueError("paths must have shape (n_paths, at least 2 time points).")
    if not np.isfinite(values).all() or np.any(values <= 0):
        raise ValueError("paths must contain only finite positive values.")
    return values


def _validate_pnl(pnl: ArrayLike) -> NDArray[np.float64]:
    """Return a finite, non-empty one-dimensional P&L array."""
    values = np.asarray(pnl, dtype=np.float64)
    if values.ndim != 1 or values.size == 0:
        raise ValueError("pnl must be a non-empty one-dimensional sequence.")
    if not np.isfinite(values).all():
        raise ValueError("pnl must contain only finite values.")
    return values


def final_pnl_pct(
    paths: ArrayLike,
    stop_loss_pct: float | None = None,
) -> NDArray[np.float64]:
    """Return each path's final fractional P&L from its starting value.

    P&L is final value divided by initial value minus one, so 0.10 means a 10%
    gain. If a stop is provided, the path exits at its stop level on its first
    close strictly below that level. Assumes paths contain positive values and
    have shape (n_paths, time_points).
    """
    values = _validate_paths(paths)
    if stop_loss_pct is not None and (
        not np.isfinite(stop_loss_pct) or not 0 < stop_loss_pct < 1
    ):
        raise ValueError("stop_loss_pct must be greater than 0 and less than 1.")

    initial_values = values[:, 0]
    final_values = values[:, -1]
    if stop_loss_pct is not None:
        stop_levels = initial_values * (1 - stop_loss_pct)
        crossed_stop = values[:, 1:] < stop_levels[:, np.newaxis]
        exited = crossed_stop.any(axis=1)
        final_values = np.where(exited, stop_levels, final_values)
    return final_values / initial_values - 1


def value_at_risk(pnl: ArrayLike, confidence: float = 0.95) -> float:
    """Return the positive loss at the selected lower-tail confidence level.

    P&L values are fractional returns, and the empirical lower quantile is
    negated so losses are positive. Assumes confidence is strictly between zero
    and one; returns zero when the quantile is a gain.
    """
    values = _validate_pnl(pnl)
    if not np.isfinite(confidence) or not 0 < confidence < 1:
        raise ValueError("confidence must be greater than 0 and less than 1.")
    return float(max(0.0, -np.quantile(values, 1 - confidence)))


def expected_shortfall(pnl: ArrayLike, confidence: float = 0.95) -> float:
    """Return the average positive loss in the lower P&L tail.

    This is the mean loss among outcomes at or below the empirical
    (1 - confidence) quantile, floored at VaR to preserve expected
    shortfall >= VaR. Assumes fractional P&L and confidence strictly between
    zero and one.
    """
    values = _validate_pnl(pnl)
    var = value_at_risk(values, confidence)
    lower_quantile = np.quantile(values, 1 - confidence)
    tail = values[values <= lower_quantile]
    tail_loss = max(0.0, float(-tail.mean()))
    return max(var, tail_loss)


def loss_probabilities(
    pnl: ArrayLike,
    thresholds: tuple[float, ...] = (0.05, 0.10, 0.25),
) -> dict[float, float]:
    """Return the empirical chance P&L loses more than each fractional threshold."""
    values = _validate_pnl(pnl)
    if not thresholds or any(
        not np.isfinite(threshold) or not 0 <= threshold <= 1
        for threshold in thresholds
    ):
        raise ValueError("thresholds must be non-empty fractions between 0 and 1.")
    return {
        float(threshold): float(np.mean(values < -threshold))
        for threshold in thresholds
    }


def max_drawdown_stats(paths: ArrayLike) -> tuple[float, float]:
    """Return the mean and 95th percentile of per-path maximum drawdown.

    Drawdown is the fractional decline from the running peak at each time
    point. Assumes finite positive paths shaped (n_paths, time_points).
    """
    values = _validate_paths(paths)
    running_peaks = np.maximum.accumulate(values, axis=1)
    drawdowns = (running_peaks - values) / running_peaks
    maximum_drawdowns = drawdowns.max(axis=1)
    return (
        float(maximum_drawdowns.mean()),
        float(np.percentile(maximum_drawdowns, 95)),
    )


def percentile_bands(
    paths: ArrayLike,
    percentiles: tuple[float, ...] = (5, 25, 50, 75, 95),
) -> dict[float, NDArray[np.float64]]:
    """Return a per-time-point path percentile for each requested percentile.

    Percentiles are computed across paths independently at each time point.
    Assumes finite positive paths and percentile values in the inclusive
    0-to-100 range.
    """
    values = _validate_paths(paths)
    if not percentiles or any(
        not np.isfinite(percentile) or not 0 <= percentile <= 100
        for percentile in percentiles
    ):
        raise ValueError("percentiles must be non-empty values between 0 and 100.")
    band_values = np.percentile(values, percentiles, axis=0)
    return {
        float(percentile): band_values[index]
        for index, percentile in enumerate(percentiles)
    }


def histogram(
    pnl: ArrayLike,
    bins: int = 40,
) -> tuple[NDArray[np.int64], NDArray[np.float64]]:
    """Return histogram counts and bin edges for fractional P&L observations."""
    values = _validate_pnl(pnl)
    if isinstance(bins, bool) or not isinstance(bins, (int, np.integer)):
        raise TypeError("bins must be an integer.")
    if bins < 1:
        raise ValueError("bins must be at least 1.")
    counts, edges = np.histogram(values, bins=bins)
    return counts, edges


def risk_score(
    cvar: float,
    annualized_volatility: float,
    loss_probability_10pct: float,
    drawdown: float,
) -> tuple[int, str]:
    """Return a 0-to-100 weighted risk score and its severity label.

    CVaR, volatility, probability, and drawdown are fractional values. Each
    component is divided by its named cap and clipped to zero through one.
    Assumes CVaR, volatility, and drawdown are non-negative and the probability
    is between zero and one.
    """
    components = (
        cvar,
        annualized_volatility,
        loss_probability_10pct,
        drawdown,
    )
    if not np.isfinite(components).all():
        raise ValueError("Risk score inputs must be finite.")
    if cvar < 0 or annualized_volatility < 0 or drawdown < 0:
        raise ValueError("CVaR, volatility, and drawdown must be non-negative.")
    if not 0 <= loss_probability_10pct <= 1:
        raise ValueError("loss_probability_10pct must be between 0 and 1.")

    normalized_score = 100 * (
        CVAR_WEIGHT * np.clip(cvar / CVAR_CAP, 0, 1)
        + VOLATILITY_WEIGHT
        * np.clip(annualized_volatility / ANNUALIZED_VOLATILITY_CAP, 0, 1)
        + LOSS_PROBABILITY_WEIGHT * np.clip(loss_probability_10pct, 0, 1)
        + DRAWDOWN_WEIGHT * np.clip(drawdown / DRAWDOWN_CAP, 0, 1)
    )
    score = int(np.floor(normalized_score + 0.5))
    if score <= 25:
        label = "Low"
    elif score <= 50:
        label = "Moderate"
    elif score <= 75:
        label = "High"
    else:
        label = "Extreme"
    return score, label


def confidence_badge(
    history_length: int,
    recent_vol: float,
    yearly_vol: float,
    gbm_cvar: float | None = None,
    bootstrap_cvar: float | None = None,
) -> tuple[str, list[str]]:
    """Return a confidence badge and plain-English reasons for downgrades.

    Start at High and downgrade one level for each warning, to a minimum of
    Low. Volatilities use the same annualized units, and CVaR disagreement is
    measured relative to the larger absolute estimate. Assumes finite,
    non-negative volatility and CVaR inputs when supplied. Omit both CVaR
    estimates when only history length and volatility stability are available.
    """
    if (gbm_cvar is None) != (bootstrap_cvar is None):
        raise ValueError("Provide both CVaR estimates or omit both.")
    values = (recent_vol, yearly_vol) + (
        (gbm_cvar, bootstrap_cvar)
        if gbm_cvar is not None and bootstrap_cvar is not None
        else ()
    )
    if isinstance(history_length, bool) or not isinstance(
        history_length, (int, np.integer)
    ):
        raise TypeError("history_length must be an integer.")
    if history_length < 0:
        raise ValueError("history_length must be a non-negative integer.")
    if not np.isfinite(values).all() or any(value < 0 for value in values):
        raise ValueError("Volatility and CVaR inputs must be finite and non-negative.")

    reasons: list[str] = []
    if history_length < 250:
        reasons.append("Fewer than 250 trading days of history are available.")
    if recent_vol > 1.5 * yearly_vol:
        reasons.append(
            "Recent 20-day volatility exceeds 1.5 times the 1-year volatility."
        )
    if gbm_cvar is not None and bootstrap_cvar is not None:
        cvar_scale = max(gbm_cvar, bootstrap_cvar)
        if cvar_scale > 0 and abs(gbm_cvar - bootstrap_cvar) / cvar_scale > 0.30:
            reasons.append("GBM and bootstrap CVaR estimates differ by more than 30%.")

    badge = ("High", "Medium", "Low")[min(len(reasons), 2)]
    return badge, reasons
