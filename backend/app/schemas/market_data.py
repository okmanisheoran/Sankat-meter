from pydantic import BaseModel


class MarketSymbol(BaseModel):
    """A market symbol and its provider-supplied display name."""

    symbol: str
    name: str


class PriceHistory(BaseModel):
    """Daily adjusted closing prices returned for a requested symbol."""

    symbol: str
    period: str
    dates: list[str]
    closes: list[float]
