from collections.abc import Iterator
from decimal import Decimal

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.engine.calibration import walk_forward_var_forecasts
from app.main import app
from app.models.account import Account
from app.models.sim_snapshot import SimSnapshot
from app.models.trade import Position
from app.services import calibration as calibration_service
from app.services import portfolio as portfolio_service

_ = SimSnapshot


@pytest.fixture
def advanced_client() -> Iterator[tuple[TestClient, sessionmaker[Session]]]:
    """Provide an isolated SQLite database and client for portfolio endpoints."""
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
        with TestClient(app) as client:
            yield client, test_session_factory
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(bind=test_engine)
        test_engine.dispose()


def _create_account(
    session_factory: sessionmaker[Session],
    holdings: list[tuple[str, float, float]],
) -> int:
    """Create an account and seed symbol, quantity, and cost-basis positions."""
    with session_factory() as session:
        account = Account(
            device_token="test-token",
            base_currency="USD",
            starting_cash=Decimal(100000),
            cash=Decimal(100000),
        )
        session.add(account)
        session.flush()
        for symbol, quantity, average_price in holdings:
            session.add(
                Position(
                    account_id=account.id,
                    symbol=symbol,
                    quantity=Decimal(str(quantity)),
                    avg_price=Decimal(str(average_price)),
                )
            )
        session.commit()
        return account.id


def _correlated_price_histories() -> dict[str, pd.Series]:
    """Build deterministic adjusted-close histories for two correlated assets."""
    rng = np.random.default_rng(413)
    dates = pd.bdate_range(end="2025-01-03", periods=121)
    first_returns = rng.normal(0.0002, 0.01, size=len(dates) - 1)
    second_returns = 0.75 * first_returns + rng.normal(
        0.0001, 0.006, size=len(dates) - 1
    )
    first = np.concatenate(([1.0], np.exp(np.cumsum(first_returns))))
    second = np.concatenate(([1.0], np.exp(np.cumsum(second_returns))))
    first = first / first[-1] * 100
    second = second / second[-1] * 80
    return {
        "AAA": pd.Series(first, index=dates, name="Adj Close"),
        "BBB": pd.Series(second, index=dates, name="Adj Close"),
    }


def test_portfolio_risk_endpoint_returns_correlated_risk_and_concentration(
    advanced_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check risk output includes correlation, bands, and over-40% warning."""
    client, session_factory = advanced_client
    histories = _correlated_price_histories()
    account_id = _create_account(
        session_factory,
        [("AAA", 2, 90), ("BBB", 1, 75)],
    )
    monkeypatch.setattr(
        portfolio_service,
        "get_price_history",
        lambda symbol, period="3y": histories[symbol],
    )

    response = client.post(f"/api/portfolio/{account_id}/risk")

    assert response.status_code == 200
    result = response.json()
    assert result["portfolio_value"] == pytest.approx(280)
    assert 0 <= result["score"] <= 100
    assert result["label"] in {"Low", "Moderate", "High", "Extreme"}
    assert result["confidence"]["badge"] in {"High", "Medium", "Low"}
    assert result["confidence"]["reasons"]
    assert result["correlation_symbols"] == ["AAA", "BBB"]
    assert len(result["correlation_matrix"]) == 2
    assert len(result["fan_chart_bands"]) == 5
    assert "AAA" in result["concentration_warning"]
    assert "Educational simulation only" in result["disclaimer"]


def _historical_market_and_recent_asset() -> tuple[pd.Series, pd.Series]:
    """Build GFC market history and a correlated asset series beginning later."""
    rng = np.random.default_rng(114)
    dates = pd.bdate_range("2007-01-01", "2025-01-03")
    market_returns = rng.normal(0.0002, 0.008, size=len(dates) - 1)
    start = int(dates.get_indexer([pd.Timestamp("2008-09-01")])[0])
    end = int(dates.get_indexer([pd.Timestamp("2009-03-31")])[0])
    market_returns[start:end] = 0.7 ** (1 / (end - start)) - 1
    market_values = np.concatenate(([100.0], 100 * np.cumprod(1 + market_returns)))
    market = pd.Series(market_values, index=dates, name="Adj Close")

    asset_start = int(dates.get_indexer([pd.Timestamp("2015-01-01")])[0])
    asset_dates = dates[asset_start:]
    asset_market_returns = market_returns[asset_start:]
    asset_returns = 1.3 * asset_market_returns + rng.normal(
        0, 0.001, size=len(asset_market_returns)
    )
    asset_values = np.concatenate(([100.0], 100 * np.cumprod(1 + asset_returns)))
    asset = pd.Series(asset_values, index=asset_dates, name="Adj Close")
    return market, asset


def test_stress_endpoint_uses_actual_returns_and_discloses_beta_fallback(
    advanced_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check historical stress uses observed data or a disclosed beta estimate."""
    client, session_factory = advanced_client
    market, recent_asset = _historical_market_and_recent_asset()
    actual_asset = market.copy()
    actual_asset.name = "Adj Close"
    account_id = _create_account(
        session_factory,
        [("ACTUAL", 1, 100), ("RECENT", 1, 100)],
    )

    def mocked_history(symbol: str, period: str = "max") -> pd.Series:
        histories = {
            "ACTUAL": actual_asset,
            "RECENT": recent_asset,
            "^GSPC": market,
        }
        return histories[symbol]

    monkeypatch.setattr(portfolio_service, "get_price_history", mocked_history)

    response = client.post(
        f"/api/portfolio/{account_id}/stress",
        json={"scenario": "gfc_2008"},
    )

    assert response.status_code == 200
    results = {holding["symbol"]: holding for holding in response.json()["holdings"]}
    assert results["ACTUAL"]["data_source"].startswith("Actual adjusted-close")
    assert results["ACTUAL"]["estimated_beta"] is None
    assert results["RECENT"]["estimated_beta"] is not None
    assert "excluding the scenario window" in results["RECENT"]["data_source"]
    assert response.json()["portfolio_loss_currency"] > 0


def test_custom_stress_applies_shock_to_each_holding(
    advanced_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check a custom shock is applied uniformly to current position values."""
    client, session_factory = advanced_client
    histories = _correlated_price_histories()
    account_id = _create_account(session_factory, [("AAA", 2, 90)])
    monkeypatch.setattr(
        portfolio_service,
        "get_price_history",
        lambda symbol, period="max": histories[symbol],
    )

    response = client.post(
        f"/api/portfolio/{account_id}/stress",
        json={"scenario": "custom", "market_shock_pct": -0.2},
    )

    assert response.status_code == 200
    result = response.json()
    assert result["portfolio_loss_currency"] == pytest.approx(40)
    assert result["portfolio_loss_pct"] == pytest.approx(0.2)
    assert result["holdings"][0]["estimated_return_pct"] == pytest.approx(-0.2)


def test_calibration_forecast_is_unchanged_by_prices_after_forecast_date() -> None:
    """Prove post-date prices cannot alter that date's VaR forecast."""
    rng = np.random.default_rng(88)
    returns = rng.normal(0.0001, 0.01, size=500)
    prices = pd.Series(
        np.concatenate(([100.0], 100 * np.exp(np.cumsum(returns)))),
        index=pd.bdate_range("2020-01-01", periods=501),
    )
    forecasts = walk_forward_var_forecasts(prices, horizon=5, step=5)
    target = forecasts[20]
    target_date = pd.Timestamp(target["forecast_date"])
    target_index = prices.index.get_loc(target_date)
    altered = prices.copy()
    altered.iloc[target_index:] *= 5

    altered_forecast = next(
        forecast
        for forecast in walk_forward_var_forecasts(altered, horizon=5, step=5)
        if forecast["forecast_date"] == target["forecast_date"]
    )

    assert pd.Timestamp(target["training_cutoff_date"]) < target_date
    assert altered_forecast["value_at_risk"] == pytest.approx(target["value_at_risk"])


def test_calibration_endpoint_reports_synthetic_normal_breach_rate(
    advanced_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check walk-forward calibration on normal returns stays near five percent."""
    client, _ = advanced_client
    rng = np.random.default_rng(2025)
    log_returns = rng.normal(0, 0.01, size=6000)
    prices = pd.Series(
        np.concatenate(([100.0], 100 * np.exp(np.cumsum(log_returns)))),
        index=pd.bdate_range("2000-01-03", periods=6001),
        name="Adj Close",
    )
    monkeypatch.setattr(
        calibration_service,
        "get_price_history",
        lambda symbol, period="max": prices,
    )

    response = client.get("/api/calibration/TEST?horizon=5")

    assert response.status_code == 200
    result = response.json()
    assert result["forecast_count"] > 500
    assert result["actual_breach_rate"] == pytest.approx(0.05, abs=0.02)
    assert result["expected_breach_rate"] == 0.05
    assert "not significantly different" in result["verdict"]
    assert result["forecasts"]
    assert {
        "forecast_date",
        "training_cutoff_date",
        "value_at_risk",
        "actual_return",
        "breach",
    }.issubset(result["forecasts"][0])
