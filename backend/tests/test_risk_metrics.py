from collections.abc import Iterator

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api import risk as risk_api
from app.db import Base, get_db
from app.engine.risk_metrics import (
    confidence_badge,
    expected_shortfall,
    final_pnl_pct,
    histogram,
    loss_probabilities,
    max_drawdown_stats,
    percentile_bands,
    risk_score,
    value_at_risk,
)
from app.main import app


@pytest.fixture
def client() -> Iterator[TestClient]:
    """Provide an isolated SQLite database for API risk tests."""
    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=test_engine)
    test_session_factory = sessionmaker(
        bind=test_engine,
        autoflush=False,
        expire_on_commit=False,
    )

    def override_get_db() -> Iterator[Session]:
        with test_session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=test_engine)
        test_engine.dispose()


def test_var_does_not_exceed_expected_shortfall() -> None:
    """Check empirical expected shortfall is at least the positive VaR."""
    pnl = np.array([-0.40, -0.25, -0.12, -0.08, -0.03, 0.01, 0.05])

    var = value_at_risk(pnl, confidence=0.8)
    shortfall = expected_shortfall(pnl, confidence=0.8)

    assert var > 0
    assert shortfall >= var


def test_loss_probabilities_are_bounded_and_use_strict_thresholds() -> None:
    """Check loss probabilities are fractions between zero and one."""
    probabilities = loss_probabilities(
        np.array([-0.25, -0.10, -0.05, 0.0, 0.1]),
        thresholds=(0.05, 0.10, 0.25),
    )

    assert probabilities == {0.05: 0.4, 0.1: 0.2, 0.25: 0.0}
    assert all(0 <= probability <= 1 for probability in probabilities.values())


def test_final_pnl_exits_at_first_stop_loss_crossing() -> None:
    """Check a stop crossing fixes P&L at the specified loss level."""
    paths = np.array([[1.0, 0.95, 0.80, 1.20], [1.0, 1.05, 1.10, 1.20]])

    pnl = final_pnl_pct(paths, stop_loss_pct=0.10)

    np.testing.assert_allclose(pnl, [-0.10, 0.20])


def test_drawdown_bands_and_histogram_shapes() -> None:
    """Check drawdown aggregates and chart/statistics helper output shapes."""
    paths = np.array([[1.0, 1.2, 0.9], [1.0, 1.1, 1.05]])
    pnl = np.array([-0.1, 0.05, 0.2])

    mean_drawdown, percentile_95 = max_drawdown_stats(paths)
    bands = percentile_bands(paths, percentiles=(5, 50, 95))
    counts, edges = histogram(pnl, bins=4)

    assert mean_drawdown == pytest.approx((0.25 + (1.1 - 1.05) / 1.1) / 2)
    assert percentile_95 >= mean_drawdown
    assert set(bands) == {5.0, 50.0, 95.0}
    assert all(band.shape == (3,) for band in bands.values())
    assert counts.shape == (4,)
    assert edges.shape == (5,)


def test_risk_score_increases_with_volatility() -> None:
    """Check increasing the volatility component increases the score."""
    low_score, _ = risk_score(0.05, 0.10, 0.10, 0.10)
    high_score, _ = risk_score(0.05, 0.60, 0.10, 0.10)

    assert high_score > low_score


@pytest.mark.parametrize(
    "component, expected_label",
    [
        (0.25, "Low"),
        (0.26, "Moderate"),
        (0.50, "Moderate"),
        (0.51, "High"),
        (0.75, "High"),
        (0.76, "Extreme"),
        (1.00, "Extreme"),
    ],
)
def test_risk_score_labels_follow_boundaries(
    component: float,
    expected_label: str,
) -> None:
    """Check label transitions at the documented integer score boundaries."""
    score, label = risk_score(
        cvar=0.30 * component,
        annualized_volatility=0.80 * component,
        loss_probability_10pct=component,
        drawdown=0.50 * component,
    )

    assert score == round(component * 100)
    assert label == expected_label


def test_confidence_badge_returns_plain_english_downgrade_reasons() -> None:
    """Check each specified uncertainty signal downgrades the confidence badge."""
    badge, reasons = confidence_badge(
        history_length=200,
        recent_vol=0.40,
        yearly_vol=0.20,
        gbm_cvar=0.10,
        bootstrap_cvar=0.20,
    )

    assert badge == "Low"
    assert len(reasons) == 3
    assert all(isinstance(reason, str) for reason in reasons)


def test_risk_simulation_endpoint_uses_mocked_market_history(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check the simulate endpoint builds a response without provider networking."""
    rng = np.random.default_rng(59)
    daily_returns = rng.normal(0.0003, 0.01, size=280)
    prices = pd.Series(
        100 * np.exp(np.r_[0.0, np.cumsum(daily_returns)]),
        index=pd.date_range("2024-01-01", periods=281, freq="B"),
        name="Adj Close",
    )
    monkeypatch.setattr(risk_api, "get_price_history", lambda _symbol: prices)

    response = client.post(
        "/api/risk/simulate",
        json={
            "symbol": "TEST",
            "quantity": 2,
            "horizon_days": 5,
            "n_paths": 1_000,
            "method": "both",
            "stop_loss_pct": 0.1,
            "seed": 71,
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert 0 <= body["score"] <= 100
    assert body["method"] == "both"
    assert body["confidence"]["badge"] in {"High", "Medium", "Low"}
    assert body["value_at_risk"] <= body["expected_shortfall"]
    assert set(body["loss_probabilities"]) == {"5%", "10%", "25%"}
    assert body["fan_chart_bands"][0]["position_values"]
    assert body["histogram"]["counts"]
    assert body["disclaimer"].startswith("Educational simulation only")
    assert body["snapshot_id"] > 0


def test_position_size_endpoint_returns_maximum_whole_quantity(
    client: TestClient,
) -> None:
    """Check position sizing floors account risk divided by per-unit stop loss."""
    response = client.post(
        "/api/risk/position-size",
        json={
            "account_value": 10_000,
            "max_loss_pct": 0.02,
            "stop_loss_pct": 0.1,
            "current_price": 50,
        },
    )

    assert response.status_code == 200
    assert response.json()["maximum_quantity"] == 40
