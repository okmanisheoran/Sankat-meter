from collections.abc import Callable
from time import perf_counter

import numpy as np
import pandas as pd
import pytest
from numpy.typing import ArrayLike, NDArray

from app.engine.monte_carlo import (
    simulate_bootstrap,
    simulate_correlated,
    simulate_gbm,
)


@pytest.mark.parametrize(
    "simulate",
    [simulate_gbm, simulate_bootstrap],
)
def test_univariate_simulations_are_seeded_and_have_expected_shape(
    simulate: Callable[..., NDArray[np.float64]],
) -> None:
    """Check a fixed seed repeats identical paths with the required dimensions."""
    historical_returns = np.array([-0.02, 0.005, 0.01, -0.003, 0.015])

    first = simulate(historical_returns, horizon_days=12, n_paths=1_000, seed=7)
    second = simulate(historical_returns, horizon_days=12, n_paths=1_000, seed=7)

    assert first.shape == (1_000, 13)
    np.testing.assert_array_equal(first, second)


def test_correlated_simulation_is_seeded_and_has_per_asset_shape() -> None:
    """Check correlated paths repeat for a seed and retain an asset axis."""
    historical_returns = pd.DataFrame(
        {
            "asset_a": [-0.02, 0.01, 0.015, -0.005, 0.02],
            "asset_b": [0.01, -0.015, 0.005, 0.02, -0.01],
        }
    )
    weights = [0.6, 0.4]

    first = simulate_correlated(
        historical_returns, weights, horizon_days=8, n_paths=1_000, seed=17
    )
    second = simulate_correlated(
        historical_returns, weights, horizon_days=8, n_paths=1_000, seed=17
    )

    assert first.shape == (1_000, 9, 2)
    np.testing.assert_array_equal(first, second)
    np.testing.assert_array_equal(first[:, 0, :], np.ones((1_000, 2)))


@pytest.mark.parametrize(
    "simulate, returns",
    [
        (simulate_gbm, np.full(20, 0.002)),
        (simulate_bootstrap, np.full(20, 0.002)),
    ],
)
def test_zero_volatility_produces_identical_paths(
    simulate: Callable[..., NDArray[np.float64]],
    returns: ArrayLike,
) -> None:
    """Check constant historical returns produce identical paths."""
    paths = simulate(returns, horizon_days=15, n_paths=1_000, seed=3)

    np.testing.assert_array_equal(paths, np.broadcast_to(paths[0], paths.shape))


def test_gbm_mean_final_multiplier_matches_theoretical_expectation() -> None:
    """Check many GBM paths approach exp(days * (mean + variance / 2))."""
    historical_returns = np.array([-0.01, -0.004, 0.001, 0.005, 0.012, 0.003])
    horizon_days = 30
    mean = historical_returns.mean()
    variance = historical_returns.var()
    expected_mean = np.exp(horizon_days * (mean + variance / 2))

    paths = simulate_gbm(
        historical_returns,
        horizon_days=horizon_days,
        n_paths=20_000,
        seed=23,
    )

    assert paths[:, -1].mean() == pytest.approx(expected_mean, rel=0.005)


def test_correlated_simulation_reproduces_historical_correlation() -> None:
    """Check simulated daily log-return correlations match historical covariance."""
    rng = np.random.default_rng(31)
    target_correlation = np.array(
        [
            [1.0, 0.55, -0.15],
            [0.55, 1.0, 0.25],
            [-0.15, 0.25, 1.0],
        ]
    )
    scales = np.array([0.01, 0.02, 0.015])
    historical_returns = pd.DataFrame(
        rng.multivariate_normal(
            mean=[0.0005, 0.0002, -0.0001],
            cov=target_correlation * np.outer(scales, scales),
            size=5_000,
        ),
        columns=["asset_a", "asset_b", "asset_c"],
    )

    paths = simulate_correlated(
        historical_returns,
        weights=[0.5, 0.3, 0.2],
        horizon_days=1,
        n_paths=15_000,
        seed=37,
    )
    simulated_returns = np.log(paths[:, 1, :])

    np.testing.assert_allclose(
        np.corrcoef(simulated_returns, rowvar=False),
        historical_returns.corr().to_numpy(),
        atol=0.03,
    )


def test_correlated_simulation_repairs_singular_covariance() -> None:
    """Check singular input covariance is repaired to generate finite paths."""
    base = np.linspace(-0.02, 0.02, 100)
    historical_returns = pd.DataFrame(
        {"asset_a": base, "asset_b": base, "asset_c": -base}
    )

    paths = simulate_correlated(
        historical_returns,
        weights=[0.4, 0.4, 0.2],
        horizon_days=5,
        n_paths=1_000,
        seed=41,
    )

    assert paths.shape == (1_000, 6, 3)
    assert np.isfinite(paths).all()


@pytest.mark.parametrize(
    "horizon_days, n_paths",
    [(0, 1_000), (253, 1_000), (1, 999), (1, 20_001)],
)
def test_simulation_dimensions_are_validated(horizon_days: int, n_paths: int) -> None:
    """Check horizons and path counts outside their supported ranges are rejected."""
    with pytest.raises(ValueError):
        simulate_gbm([0.01, -0.01], horizon_days, n_paths, seed=1)


def test_correlated_simulation_validates_weights() -> None:
    """Check weights must have one finite value for each asset."""
    historical_returns = pd.DataFrame(
        {"asset_a": [0.01, -0.01], "asset_b": [0.02, 0.0]}
    )

    with pytest.raises(ValueError, match="one value per asset"):
        simulate_correlated(
            historical_returns,
            weights=[1.0],
            horizon_days=2,
            n_paths=1_000,
            seed=1,
        )


def test_gbm_10_000_paths_over_252_days_completes_under_two_seconds() -> None:
    """Benchmark a full-size GBM simulation against the two-second target."""
    historical_returns = np.linspace(-0.02, 0.02, 250)

    started_at = perf_counter()
    paths = simulate_gbm(
        historical_returns,
        horizon_days=252,
        n_paths=10_000,
        seed=43,
    )
    elapsed_seconds = perf_counter() - started_at

    assert paths.shape == (10_000, 253)
    assert elapsed_seconds < 2.0
