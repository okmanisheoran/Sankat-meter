from typing import Annotated

import pandas as pd
from fastapi import APIRouter, HTTPException, Path, Query

from app.schemas.market_data import MarketSymbol, PriceHistory
from app.services.market_data import (
    InsufficientHistoryError,
    MarketDataFetchError,
    UnknownSymbolError,
    get_price_history,
    search_symbols,
)

router = APIRouter(prefix="/api/market", tags=["market"])


@router.get(
    "/search",
    response_model=list[MarketSymbol],
    description=(
        "Search for symbols by name or ticker. Use the .NS suffix for Indian NSE listings, "
        "for example RELIANCE.NS."
    ),
)
def market_search(
    q: Annotated[str, Query(min_length=1, max_length=100)],
) -> list[MarketSymbol]:
    """Return up to eight matching market symbols; assumes a non-empty query."""
    try:
        return [MarketSymbol(**match) for match in search_symbols(q)]
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error


@router.get(
    "/{symbol}/history",
    response_model=PriceHistory,
    description=(
        "Return daily adjusted closes. Add .NS to Indian NSE symbols, "
        "for example RELIANCE.NS."
    ),
)
def market_history(
    symbol: Annotated[str, Path(min_length=1, max_length=32)],
    period: Annotated[
        str,
        Query(min_length=1, max_length=10, pattern=r"^(?:\d+(?:d|wk|mo|y)|ytd|max)$"),
    ] = "3y",
) -> PriceHistory:
    """Return dates and adjusted closes; assumes the symbol has at least 60 trading days."""
    try:
        prices = get_price_history(symbol, period)
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    dates = [pd.Timestamp(value).date().isoformat() for value in prices.index]
    return PriceHistory(
        symbol=symbol,
        period=period,
        dates=dates,
        closes=[float(price) for price in prices],
    )
