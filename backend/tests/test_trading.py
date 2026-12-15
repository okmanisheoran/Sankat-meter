from collections.abc import Iterator
from datetime import datetime
from typing import TypedDict

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base, get_db
from app.main import app
from app.models.sim_snapshot import SimSnapshot
from app.models.trade import Trade
from app.services import trading as trading_service


class PriceState(TypedDict):
    """Mutable latest close used by mocked market data in trading tests."""

    value: float


@pytest.fixture
def trading_client() -> Iterator[tuple[TestClient, sessionmaker[Session]]]:
    """Provide an isolated SQLite database and test client per trading test."""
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


def _mock_latest_price(
    monkeypatch: pytest.MonkeyPatch,
    initial_price: float = 100.0,
) -> PriceState:
    """Replace network price history with a controllable latest close."""
    price_state: PriceState = {"value": initial_price}

    def mocked_history(symbol: str) -> pd.Series:
        return pd.Series([price_state["value"]], name="Adj Close")

    monkeypatch.setattr(trading_service, "get_price_history", mocked_history)
    return price_state


def _create_account(client: TestClient, starting_cash: float = 1_000.0) -> int:
    """Create a USD test account and return its database identifier."""
    response = client.post(
        "/api/accounts",
        json={"base_currency": "usd", "starting_cash": starting_cash},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["device_token"]
    return body["account_id"]


def test_buy_trade_updates_cash_and_account_valuation(
    trading_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check a buy executes at the latest close and updates account value."""
    client, _ = trading_client
    price = _mock_latest_price(monkeypatch)
    account_id = _create_account(client)

    trade_response = client.post(
        "/api/trades",
        json={"account_id": account_id, "symbol": "test", "side": "buy", "quantity": 2},
    )

    assert trade_response.status_code == 201
    assert trade_response.json()["price"] == 100
    price["value"] = 110
    account_response = client.get(f"/api/accounts/{account_id}")

    assert account_response.status_code == 200
    account = account_response.json()
    assert account["cash"] == 800
    assert account["positions"] == [
        {
            "symbol": "TEST",
            "quantity": 2,
            "avg_price": 100,
            "latest_price": 110,
            "market_value": 220,
            "unrealized_pnl": 20,
        }
    ]
    assert account["total_value"] == 1_020


def test_sell_trade_updates_cash_and_reduces_position(
    trading_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check a sell credits cash and preserves the remaining average cost."""
    client, _ = trading_client
    price = _mock_latest_price(monkeypatch)
    account_id = _create_account(client)
    client.post(
        "/api/trades",
        json={"account_id": account_id, "symbol": "TEST", "side": "buy", "quantity": 2},
    )
    price["value"] = 120

    response = client.post(
        "/api/trades",
        json={
            "account_id": account_id,
            "symbol": "TEST",
            "side": "sell",
            "quantity": 1,
        },
    )
    account = client.get(f"/api/accounts/{account_id}").json()

    assert response.status_code == 201
    assert account["cash"] == 920
    assert account["positions"][0]["quantity"] == 1
    assert account["positions"][0]["avg_price"] == 100


def test_insufficient_cash_rolls_back_trade_and_position(
    trading_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check a rejected buy leaves cash, positions, and trade history unchanged."""
    client, _ = trading_client
    _mock_latest_price(monkeypatch)
    account_id = _create_account(client, starting_cash=100)

    response = client.post(
        "/api/trades",
        json={"account_id": account_id, "symbol": "TEST", "side": "buy", "quantity": 2},
    )

    assert response.status_code == 409
    assert client.get(f"/api/accounts/{account_id}").json()["cash"] == 100
    assert client.get(f"/api/accounts/{account_id}").json()["positions"] == []
    assert client.get(f"/api/trades?account_id={account_id}").json() == []


def test_insufficient_shares_rolls_back_sell(
    trading_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check an account cannot sell shares it does not hold."""
    client, _ = trading_client
    _mock_latest_price(monkeypatch)
    account_id = _create_account(client)

    response = client.post(
        "/api/trades",
        json={
            "account_id": account_id,
            "symbol": "TEST",
            "side": "sell",
            "quantity": 1,
        },
    )

    assert response.status_code == 409
    assert client.get(f"/api/accounts/{account_id}").json()["cash"] == 1_000
    assert client.get(f"/api/trades?account_id={account_id}").json() == []


def test_buy_average_price_is_quantity_weighted(
    trading_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check multiple buys calculate the weighted average entry price."""
    client, _ = trading_client
    price = _mock_latest_price(monkeypatch)
    account_id = _create_account(client, starting_cash=2_000)
    client.post(
        "/api/trades",
        json={"account_id": account_id, "symbol": "TEST", "side": "buy", "quantity": 2},
    )
    price["value"] = 130

    response = client.post(
        "/api/trades",
        json={"account_id": account_id, "symbol": "TEST", "side": "buy", "quantity": 3},
    )
    account = client.get(f"/api/accounts/{account_id}").json()

    assert response.status_code == 201
    assert account["positions"][0]["quantity"] == 5
    assert account["positions"][0]["avg_price"] == 118


def test_account_starting_cash_defaults_to_100000(
    trading_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Check account creation applies the requested default starting balance."""
    client, _ = trading_client

    response = client.post("/api/accounts", json={"base_currency": "USD"})

    assert response.status_code == 201
    account = client.get(f"/api/accounts/{response.json()['account_id']}").json()
    assert account["cash"] == 100_000
    assert account["total_value"] == 100_000


def test_invalid_trade_side_is_rejected(
    trading_client: tuple[TestClient, sessionmaker[Session]],
) -> None:
    """Check request validation rejects sides other than buy and sell."""
    client, _ = trading_client
    response = client.post(
        "/api/trades",
        json={"account_id": 1, "symbol": "TEST", "side": "short", "quantity": 1},
    )

    assert response.status_code == 422


def test_trade_history_includes_snapshot_risk_score(
    trading_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check trade history exposes the risk score of its linked snapshot."""
    client, session_factory = trading_client
    _mock_latest_price(monkeypatch)
    account_id = _create_account(client)

    with session_factory() as session, session.begin():
        snapshot = SimSnapshot(
            symbol="TEST",
            horizon_days=21,
            method="gbm",
            n_paths=1_000,
            seed=1,
            params_json={"quantity": 1},
            metrics_json={"var": 0.1},
            risk_score=67,
            confidence="Medium",
        )
        session.add(snapshot)
        session.flush()
        snapshot_id = snapshot.id

    trade_response = client.post(
        "/api/trades",
        json={
            "account_id": account_id,
            "symbol": "TEST",
            "side": "buy",
            "quantity": 1,
            "snapshot_id": snapshot_id,
        },
    )
    history = client.get(f"/api/trades?account_id={account_id}")

    assert trade_response.status_code == 201
    assert trade_response.json()["risk_score"] == 67
    assert trade_response.json()["disclaimer"].startswith("Educational simulation only")
    assert history.status_code == 200
    assert history.json()[0]["risk_score"] == 67
    assert history.json()[0]["disclaimer"].startswith("Educational simulation only")


def test_trade_review_uses_saved_forecast_and_observed_prices(
    trading_client: tuple[TestClient, sessionmaker[Session]],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check a linked trade review compares actual closes to its stored fan."""
    client, session_factory = trading_client
    dates = pd.bdate_range("2020-01-01", periods=100)
    closes = pd.Series(199.0, index=dates, name="Adj Close")
    latest = float(closes.iloc[-1])

    def mocked_history(symbol: str, period: str = "3y") -> pd.Series:
        return closes.iloc[-1:] if period == "3y" else closes

    monkeypatch.setattr(trading_service, "get_price_history", mocked_history)
    account_id = _create_account(client)

    with session_factory() as session, session.begin():
        snapshot = SimSnapshot(
            symbol="TEST",
            horizon_days=2,
            method="gbm",
            n_paths=1_000,
            seed=1,
            params_json={"position_value": latest, "quantity": 1},
            metrics_json={
                "fan_chart_bands": [
                    {"percentile": 5, "position_values": [latest, latest, latest]},
                    {
                        "percentile": 50,
                        "position_values": [latest, latest + 1, latest + 2],
                    },
                    {
                        "percentile": 95,
                        "position_values": [latest, latest + 3, latest + 4],
                    },
                ]
            },
            risk_score=40,
            confidence="High",
        )
        session.add(snapshot)
        session.flush()
        snapshot_id = snapshot.id

    trade_response = client.post(
        "/api/trades",
        json={
            "account_id": account_id,
            "symbol": "TEST",
            "side": "buy",
            "quantity": 1,
            "snapshot_id": snapshot_id,
        },
    )
    assert trade_response.status_code == 201
    executed_on = dates[20]
    with session_factory() as session, session.begin():
        trade = session.get(Trade, trade_response.json()["id"])
        assert trade is not None
        trade.executed_at = datetime.combine(executed_on.date(), datetime.min.time())

    response = client.get(
        f"/api/trades/{trade_response.json()['id']}/review",
        params={"account_id": account_id},
    )

    assert response.status_code == 200
    review = response.json()
    assert review["snapshot_available"] is True
    assert review["holding_period_ended"] is True
    assert review["actual_path"] == [199, 199, 199]
    assert review["inside_90_percent_range"] is True
