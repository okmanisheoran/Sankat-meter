import numpy as np
import pandas as pd
import pytest

from app.engine.calibration import kupiec_pof_test, walk_forward_var_forecasts
from app.engine.monte_carlo import (
    simulate_correlated,
    simulate_gbm,
)
from app.engine.risk_metrics import (
    confidence_badge,
    expected_shortfall,
    final_pnl_pct,
    histogram,
    loss_probabilities,
    percentile_bands,
    risk_score,
    value_at_risk,
)


@pytest.mark.parametrize(
    ("horizon", "step", "prices", "message"),
    [
        (0, 1, pd.Series([100.0]), "horizon"),
        (True, 1, pd.Series([100.0]), "horizon"),
        (1, 0, pd.Series([100.0]), "step"),
        (1, True, pd.Series([100.0]), "step"),
        (1, 1, pd.Series(dtype=float), "non-empty"),
        (1, 1, pd.Series([100.0, np.inf]), "finite positive"),
        (1, 1, pd.Series([100.0, 0.0]), "finite positive"),
        (
            1,
            1,
            pd.Series([100.0, 101.0], index=[pd.Timestamp("2024-01-01")] * 2),
            "unique dates",
        ),
    ],
)
def test_walk_forward_calibration_rejects_invalid_inputs(
    horizon: int,
    step: int,
    prices: pd.Series,
    message: str,
) -> None:
    """Reject unsupported horizons, steps, and malformed price histories."""
    with pytest.raises(ValueError, match=message):
        walk_forward_var_forecasts(prices, horizon=horizon, step=step)


def test_walk_forward_calibration_rejects_insufficient_history() -> None:
    """Require enough past and future observations to form forecasts."""
    with pytest.raises(ValueError, match="Not enough price history"):
        walk_forward_var_forecasts(
            pd.Series(
                np.linspace(100.0, 110.0, 60),
                index=pd.bdate_range("2024-01-01", periods=60),
            ),
            horizon=5,
        )


@pytest.mark.parametrize(
    ("breaches", "forecast_count", "rate", "message"),
    [
        (0, 0, 0.05, "forecast_count"),
        (True, 10, 0.05, "breaches"),
        (11, 10, 0.05, "breaches"),
        (0, 10, 0.0, "expected_breach_rate"),
        (0, 10, float("nan"), "expected_breach_rate"),
    ],
)
def test_kupiec_test_rejects_invalid_inputs(
    breaches: int,
    forecast_count: int,
    rate: float,
    message: str,
) -> None:
    """Reject invalid forecast counts, breaches, and expected rates."""
    with pytest.raises(ValueError, match=message):
        kupiec_pof_test(breaches, forecast_count, rate)


@pytest.mark.parametrize(
    ("breaches", "expected_phrase"),
    [(0, "significantly below"), (20, "significantly above")],
)
def test_kupiec_test_reports_direction_of_significant_miscalibration(
    breaches: int,
    expected_phrase: str,
) -> None:
    """Explain whether a significant breach rate is high or low."""
    _, p_value, verdict = kupiec_pof_test(breaches, 100)

    assert p_value < 0.05
    assert expected_phrase in verdict


@pytest.mark.parametrize(
    ("horizon", "n_paths", "exception"),
    [
        (True, 1_000, TypeError),
        (1.5, 1_000, TypeError),
        (1, True, TypeError),
        (1, 999, ValueError),
    ],
)
def test_monte_carlo_rejects_invalid_dimensions(
    horizon: int,
    n_paths: int,
    exception: type[Exception],
) -> None:
    """Require integer simulation dimensions within supported ranges."""
    with pytest.raises(exception):
        simulate_gbm([0.01, -0.01], horizon, n_paths)


@pytest.mark.parametrize(
    "returns",
    [[], [[0.01, -0.01]], [0.01, np.nan]],
)
def test_gbm_rejects_empty_multidimensional_or_nonfinite_returns(
    returns: list[float] | list[list[float]],
) -> None:
    """Require a finite, non-empty one-dimensional return series."""
    with pytest.raises(ValueError):
        simulate_gbm(returns, horizon_days=1, n_paths=1_000)


@pytest.mark.parametrize(
    ("returns", "weights", "exception", "message"),
    [
        ([[0.01]], [1.0], ValueError, "at least two rows"),
        ([[0.01, 0.02], [0.02, 0.03]], [1.0], ValueError, "one value per asset"),
        ([[0.01], [0.02]], [np.nan], ValueError, "finite values"),
        ([[0.01, np.inf], [0.02, 0.03]], [0.5, 0.5], ValueError, "finite values"),
    ],
)
def test_correlated_simulation_rejects_invalid_data_and_weights(
    returns: list[list[float]],
    weights: list[float],
    exception: type[Exception],
    message: str,
) -> None:
    """Reject insufficient or non-finite returns and invalid asset weights."""
    with pytest.raises(exception, match=message):
        simulate_correlated(
            pd.DataFrame(returns),
            weights,
            horizon_days=1,
            n_paths=1_000,
        )


def test_correlated_simulation_rejects_wrong_input_types_and_duplicate_columns() -> None:
    """Require a DataFrame with unique asset column names."""
    with pytest.raises(TypeError, match="DataFrame"):
        simulate_correlated(  # type: ignore[arg-type]
            [[0.01], [0.02]],
            [1.0],
            horizon_days=1,
            n_paths=1_000,
        )

    duplicate_columns = pd.DataFrame(
        [[0.01, 0.02], [0.02, 0.03]],
        columns=["asset", "asset"],
    )
    with pytest.raises(ValueError, match="unique asset columns"):
        simulate_correlated(
            duplicate_columns,
            [0.5, 0.5],
            horizon_days=1,
            n_paths=1_000,
        )


@pytest.mark.parametrize(
    ("function", "values"),
    [
        (final_pnl_pct, np.array([1.0, 1.1])),
        (value_at_risk, np.array([[0.1, -0.1]])),
        (expected_shortfall, np.array([0.1, np.inf])),
    ],
)
def test_risk_metrics_reject_invalid_path_or_pnl_shapes(
    function: object,
    values: np.ndarray,
) -> None:
    """Reject malformed simulated paths and P&L arrays."""
    with pytest.raises(ValueError):
        function(values)  # type: ignore[operator]


@pytest.mark.parametrize(
    ("operation", "message"),
    [
        (lambda: final_pnl_pct([[1.0, 1.1]], 1.0), "stop_loss_pct"),
        (lambda: value_at_risk([-0.1, 0.1], confidence=1.0), "confidence"),
        (lambda: loss_probabilities([-0.1, 0.1], thresholds=()), "thresholds"),
        (lambda: loss_probabilities([-0.1, 0.1], thresholds=(-0.1,)), "thresholds"),
        (lambda: percentile_bands([[1.0, 1.1]], percentiles=(101,)), "percentiles"),
        (lambda: histogram([-0.1, 0.1], bins=True), "bins must be an integer"),
        (lambda: histogram([-0.1, 0.1], bins=0), "bins must be at least 1"),
        (lambda: risk_score(float("nan"), 0.1, 0.1, 0.1), "finite"),
        (lambda: risk_score(-0.1, 0.1, 0.1, 0.1), "non-negative"),
        (lambda: risk_score(0.1, 0.1, 1.1, 0.1), "between 0 and 1"),
        (
            lambda: confidence_badge(250, 0.1, 0.1, gbm_cvar=0.1),
            "both CVaR",
        ),
        (lambda: confidence_badge(True, 0.1, 0.1), "history_length"),
        (lambda: confidence_badge(-1, 0.1, 0.1), "non-negative"),
        (lambda: confidence_badge(250, float("inf"), 0.1), "finite"),
    ],
)
def test_risk_metrics_reject_invalid_parameters(
    operation: object,
    message: str,
) -> None:
    """Reject out-of-range risk metrics arguments with clear errors."""
    with pytest.raises((TypeError, ValueError), match=message):
        operation()  # type: ignore[operator]


def test_confidence_badge_is_high_when_inputs_are_stable() -> None:
    """Keep confidence high when history and both volatility estimates agree."""
    badge, reasons = confidence_badge(300, 0.2, 0.2)

    assert badge == "High"
    assert reasons == []
