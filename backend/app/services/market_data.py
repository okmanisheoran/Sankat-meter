import time
from collections.abc import Callable
from threading import RLock
from typing import TypeVar

import numpy as np
import pandas as pd
import yfinance as yf
from cachetools import TTLCache
from curl_cffi.requests.exceptions import RequestException as CurlRequestException
from requests.exceptions import RequestException as RequestsRequestException
from yfinance.exceptions import YFException, YFTickerMissingError

_T = TypeVar("_T")
_CACHE_TTL_SECONDS = 60 * 60
_MAX_ATTEMPTS = 3
_RETRYABLE_ERRORS = (
    CurlRequestException,
    RequestsRequestException,
    TimeoutError,
    ConnectionError,
    OSError,
)

_price_history_cache: TTLCache[tuple[str, str], pd.Series] = TTLCache(
    maxsize=256,
    ttl=_CACHE_TTL_SECONDS,
)
_cache_lock = RLock()


class UnknownSymbolError(Exception):
    """Raised when the provider has no price history for a symbol."""


class InsufficientHistoryError(Exception):
    """Raised when a symbol has fewer than 60 daily observations."""


class MarketDataFetchError(Exception):
    """Raised when the market data provider cannot complete a request."""


def _with_network_retries(operation: Callable[[], _T]) -> _T:
    """Run a provider call with three attempts and exponential backoff."""
    for attempt in range(_MAX_ATTEMPTS):
        try:
            return operation()
        except _RETRYABLE_ERRORS as error:
            if attempt == _MAX_ATTEMPTS - 1:
                raise MarketDataFetchError(
                    "Market data provider request failed after 3 attempts."
                ) from error
            time.sleep(0.5 * (2**attempt))
        except YFTickerMissingError:
            raise
        except YFException as error:
            raise MarketDataFetchError(
                "Market data provider request failed."
            ) from error
    raise RuntimeError("Market data retry loop exited unexpectedly.")


def _fetch_history(symbol: str, period: str) -> pd.Series:
    """Fetch and validate adjusted daily closes; assumes yfinance is available."""
    try:
        history = _with_network_retries(
            lambda: yf.Ticker(symbol).history(
                period=period,
                interval="1d",
                auto_adjust=False,
                actions=False,
            )
        )
    except YFTickerMissingError as error:
        raise UnknownSymbolError(
            f"No market data found for symbol '{symbol}'."
        ) from error

    if history.empty:
        raise UnknownSymbolError(f"No market data found for symbol '{symbol}'.")
    if "Adj Close" not in history.columns:
        raise MarketDataFetchError(
            "Market data provider did not return adjusted close prices."
        )

    prices = history["Adj Close"].dropna().sort_index()
    if prices.empty:
        raise UnknownSymbolError(f"No market data found for symbol '{symbol}'.")
    if len(prices) < 60:
        raise InsufficientHistoryError(
            f"Only {len(prices)} trading days found for symbol '{symbol}'; at least 60 are required."
        )

    prices.name = "Adj Close"
    return prices


def get_price_history(symbol: str, period: str = "3y") -> pd.Series:
    """Return cleaned daily adjusted closes, assuming at least 60 trading days exist."""
    key = (symbol, period)
    with _cache_lock:
        cached_prices = _price_history_cache.get(key)
        if cached_prices is not None:
            return cached_prices.copy()

    prices = _fetch_history(symbol, period)
    with _cache_lock:
        _price_history_cache[key] = prices.copy()
    return prices.copy()


def get_log_returns(prices: pd.Series) -> pd.Series:
    """Return daily log returns from positive prices; assumes a sorted price series."""
    if (prices <= 0).any():
        raise ValueError("Prices must be positive to calculate log returns.")
    return np.log(prices / prices.shift(1)).dropna()


def search_symbols(query: str) -> list[dict[str, str]]:
    """Return up to eight symbol/name matches; assumes a non-empty search query."""
    search = _with_network_retries(
        lambda: yf.Search(query, max_results=8, news_count=0)
    )
    matches: list[dict[str, str]] = []
    for quote in search.quotes:
        symbol = quote.get("symbol")
        name = quote.get("longname") or quote.get("shortname") or quote.get("name")
        if symbol and name:
            matches.append({"symbol": str(symbol), "name": str(name)})
        if len(matches) == 8:
            break
    return matches
