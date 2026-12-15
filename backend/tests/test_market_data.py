from collections.abc import Iterator
from math import log
from typing import ClassVar

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.api import market
from app.main import app
from app.services import market_data
from app.services.market_data import (
    InsufficientHistoryError,
    UnknownSymbolError,
    get_log_returns,
    get_price_history,
)

client = TestClient(app)


@pytest.fixture(autouse=True)
def clear_price_history_cache() -> Iterator[None]:
    """Keep cached market prices isolated between tests."""
    market_data._price_history_cache.clear()
    yield
    market_data._price_history_cache.clear()


def _price_frame(days: int) -> pd.DataFrame:
    """Create deterministic adjusted close data for provider monkeypatches."""
    dates = pd.date_range("2024-01-01", periods=days, freq="B")
    return pd.DataFrame({"Adj Close": range(100, 100 + days)}, index=dates)


def test_price_history_cleans_sorts_and_returns_log_returns(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check NaNs are dropped, dates sorted, and returns are daily log changes."""
    frame = _price_frame(65).drop(index=pd.Timestamp("2024-01-03"))
    frame.loc[pd.Timestamp("2024-01-08"), "Adj Close"] = float("nan")
    frame = frame.iloc[::-1]

    class FakeTicker:
        def history(self, **kwargs: object) -> pd.DataFrame:
            assert kwargs["interval"] == "1d"
            assert kwargs["auto_adjust"] is False
            return frame

    monkeypatch.setattr(market_data.yf, "Ticker", lambda _symbol: FakeTicker())

    prices = get_price_history("TEST")
    returns = get_log_returns(prices)

    assert prices.index.is_monotonic_increasing
    assert prices.notna().all()
    assert len(prices) == 63
    assert len(returns) == len(prices) - 1
    assert returns.iloc[0] == pytest.approx(log(101 / 100))


def test_price_history_rejects_fewer_than_60_trading_days(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check non-empty results below the 60-day minimum are rejected."""

    class FakeTicker:
        def history(self, **_kwargs: object) -> pd.DataFrame:
            return _price_frame(59)

    monkeypatch.setattr(market_data.yf, "Ticker", lambda _symbol: FakeTicker())

    with pytest.raises(InsufficientHistoryError):
        get_price_history("SHORT")


def test_price_history_rejects_unknown_symbols(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check an empty provider result is reported as an unknown symbol."""

    class FakeTicker:
        def history(self, **_kwargs: object) -> pd.DataFrame:
            return pd.DataFrame()

    monkeypatch.setattr(market_data.yf, "Ticker", lambda _symbol: FakeTicker())

    with pytest.raises(UnknownSymbolError):
        get_price_history("UNKNOWN")


def test_price_history_cache_avoids_repeated_provider_calls(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check cached results avoid a second yfinance request."""
    calls = 0

    class FakeTicker:
        def history(self, **kwargs: object) -> pd.DataFrame:
            nonlocal calls
            calls += 1
            return _price_frame(60)

    monkeypatch.setattr(market_data.yf, "Ticker", lambda _symbol: FakeTicker())

    first = get_price_history("CACHED", period="1y")
    second = get_price_history("CACHED", period="1y")

    assert calls == 1
    pd.testing.assert_series_equal(first, second)


def test_price_history_retries_network_failures_with_backoff(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check transient connection errors are retried with exponential delays."""
    calls = 0
    delays: list[float] = []

    class FakeTicker:
        def history(self, **_kwargs: object) -> pd.DataFrame:
            nonlocal calls
            calls += 1
            if calls < 3:
                raise ConnectionError("temporary network failure")
            return _price_frame(60)

    monkeypatch.setattr(market_data.yf, "Ticker", lambda _symbol: FakeTicker())
    monkeypatch.setattr(market_data.time, "sleep", delays.append)

    get_price_history("RETRY")

    assert calls == 3
    assert delays == [0.5, 1.0]


def test_symbol_search_caps_results_at_eight(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check symbol lookup requests and returns no more than eight matches."""

    class FakeSearch:
        quotes: ClassVar[list[dict[str, str]]] = [
            {"symbol": f"SYM{number}", "shortname": f"Company {number}"}
            for number in range(10)
        ]

    def fake_search(query: str, **kwargs: object) -> FakeSearch:
        assert query == "Company"
        assert kwargs["max_results"] == 8
        return FakeSearch()

    monkeypatch.setattr(market_data.yf, "Search", fake_search)

    matches = market_data.search_symbols("Company")

    assert len(matches) == 8
    assert matches[0] == {"symbol": "SYM0", "name": "Company 0"}


def test_market_history_endpoint_returns_date_and_close_arrays(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check the history route serializes ISO dates and adjusted closes."""
    monkeypatch.setattr(
        market,
        "get_price_history",
        lambda _symbol, _period: pd.Series(
            [101.5, 102.25],
            index=pd.to_datetime(["2024-01-02", "2024-01-03"]),
            name="Adj Close",
        ),
    )

    response = client.get("/api/market/RELIANCE.NS/history?period=1y")

    assert response.status_code == 200
    assert response.json() == {
        "symbol": "RELIANCE.NS",
        "period": "1y",
        "dates": ["2024-01-02", "2024-01-03"],
        "closes": [101.5, 102.25],
    }


def test_market_search_returns_symbol_and_name(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Check symbol search results are returned in the endpoint response."""
    monkeypatch.setattr(
        market,
        "search_symbols",
        lambda _query: [{"symbol": "RELIANCE.NS", "name": "Reliance Industries"}],
    )

    response = client.get("/api/market/search?q=Reliance")

    assert response.status_code == 200
    assert response.json() == [{"symbol": "RELIANCE.NS", "name": "Reliance Industries"}]
