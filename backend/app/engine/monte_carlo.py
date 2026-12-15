import numpy as np
import pandas as pd
from numpy.typing import ArrayLike, NDArray


def _validate_simulation_dimensions(horizon_days: int, n_paths: int) -> None:
    """Validate path counts and horizons against supported simulation limits."""
    if isinstance(horizon_days, bool) or not isinstance(
        horizon_days, (int, np.integer)
    ):
        raise TypeError("horizon_days must be an integer.")
    if not 1 <= horizon_days <= 252:
        raise ValueError("horizon_days must be between 1 and 252.")
    if isinstance(n_paths, bool) or not isinstance(n_paths, (int, np.integer)):
        raise TypeError("n_paths must be an integer.")
    if not 1_000 <= n_paths <= 20_000:
        raise ValueError("n_paths must be between 1,000 and 20,000.")


def _validate_log_returns(log_returns: ArrayLike) -> NDArray[np.float64]:
    """Convert historical returns to a finite, non-empty one-dimensional array."""
    values = np.asarray(log_returns, dtype=np.float64)
    if values.ndim != 1 or values.size == 0:
        raise ValueError("log_returns must be a non-empty one-dimensional sequence.")
    if not np.isfinite(values).all():
        raise ValueError("log_returns must contain only finite values.")
    return values


def _multipliers_from_log_returns(
    simulated_returns: NDArray[np.float64],
) -> NDArray[np.float64]:
    """Convert daily log returns into paths starting at a multiplier of one."""
    cumulative_returns = np.cumsum(simulated_returns, axis=1)
    cumulative_multipliers = np.exp(cumulative_returns)
    initial_values = np.ones(
        (simulated_returns.shape[0], 1, *simulated_returns.shape[2:]),
        dtype=np.float64,
    )
    return np.concatenate((initial_values, cumulative_multipliers), axis=1)


def simulate_gbm(
    log_returns: ArrayLike,
    horizon_days: int,
    n_paths: int,
    seed: int | None = None,
) -> NDArray[np.float64]:
    """Simulate geometric-Brownian multipliers from historical log returns.

    The historical mean and standard deviation define each simulated daily log
    return as mean plus standard deviation times a standard normal shock. The
    exponential cumulative sum converts those returns to multipliers beginning
    at 1.0. Assumes finite one-dimensional observations and uses population
    standard deviation.
    """
    _validate_simulation_dimensions(horizon_days, n_paths)
    observations = _validate_log_returns(log_returns)
    mean = float(np.mean(observations))
    standard_deviation = (
        0.0 if np.all(observations == observations[0]) else float(np.std(observations))
    )

    rng = np.random.default_rng(seed)
    shocks = rng.standard_normal((n_paths, horizon_days))
    simulated_returns = mean + standard_deviation * shocks
    return _multipliers_from_log_returns(simulated_returns)


def simulate_bootstrap(
    log_returns: ArrayLike,
    horizon_days: int,
    n_paths: int,
    seed: int | None = None,
) -> NDArray[np.float64]:
    """Simulate multipliers by resampling historical daily log returns.

    Each simulated day independently draws one observed historical return with
    replacement. Cumulative sums are exponentiated to produce multiplier paths
    starting at 1.0. Assumes a finite, non-empty one-dimensional return series.
    """
    _validate_simulation_dimensions(horizon_days, n_paths)
    observations = _validate_log_returns(log_returns)

    rng = np.random.default_rng(seed)
    sampled_indices = rng.integers(
        0,
        observations.size,
        size=(n_paths, horizon_days),
    )
    simulated_returns = observations[sampled_indices]
    return _multipliers_from_log_returns(simulated_returns)


def _nearest_positive_definite(
    matrix: NDArray[np.float64],
) -> NDArray[np.float64]:
    """Project a symmetric matrix onto positive eigenvalues."""
    symmetric = (matrix + matrix.T) / 2
    eigenvalues, eigenvectors = np.linalg.eigh(symmetric)
    eigenvalue_floor = np.finfo(np.float64).eps * max(
        1.0, float(np.max(np.abs(eigenvalues)))
    )
    positive_eigenvalues = np.maximum(eigenvalues, eigenvalue_floor)
    fixed = (eigenvectors * positive_eigenvalues) @ eigenvectors.T
    return (fixed + fixed.T) / 2


def simulate_correlated(
    returns_df: pd.DataFrame,
    weights: ArrayLike,
    horizon_days: int,
    n_paths: int,
    seed: int | None = None,
) -> NDArray[np.float64]:
    """Simulate correlated per-asset multiplier paths from historical returns.

    The column means and covariance describe each asset's daily log returns.
    Independent standard-normal shocks are multiplied by the covariance
    Cholesky factor, which gives them the observed cross-asset correlation.
    If the covariance is not positive definite, its eigenvalues are floored
    before factorization. Returns have shape (paths, days + 1, assets) and start
    at 1.0. Weights are validated in column order for portfolio use by callers,
    but are not applied to per-asset multiplier paths. Assumes finite numeric
    observations with at least two rows and one unique asset column.
    """
    _validate_simulation_dimensions(horizon_days, n_paths)
    if not isinstance(returns_df, pd.DataFrame):
        raise TypeError("returns_df must be a pandas DataFrame.")
    if returns_df.shape[0] < 2 or returns_df.shape[1] == 0:
        raise ValueError("returns_df must contain at least two rows and one asset.")
    if not returns_df.columns.is_unique:
        raise ValueError("returns_df must have unique asset columns.")

    observations = returns_df.to_numpy(dtype=np.float64)
    if not np.isfinite(observations).all():
        raise ValueError("returns_df must contain only finite values.")

    asset_weights = np.asarray(weights, dtype=np.float64)
    if asset_weights.ndim != 1 or asset_weights.size != observations.shape[1]:
        raise ValueError("weights must contain one value per asset column.")
    if not np.isfinite(asset_weights).all():
        raise ValueError("weights must contain only finite values.")

    means = observations.mean(axis=0)
    centered_returns = observations - means
    covariance = centered_returns.T @ centered_returns / (observations.shape[0] - 1)

    try:
        cholesky = np.linalg.cholesky(covariance)
    except np.linalg.LinAlgError:
        cholesky = np.linalg.cholesky(_nearest_positive_definite(covariance))

    rng = np.random.default_rng(seed)
    independent_shocks = rng.standard_normal(
        (n_paths, horizon_days, observations.shape[1])
    )
    correlated_shocks = independent_shocks @ cholesky.T
    simulated_returns = means + correlated_shocks
    return _multipliers_from_log_returns(simulated_returns)
