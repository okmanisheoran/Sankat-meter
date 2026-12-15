from typing import Literal

from pydantic import BaseModel, Field, field_validator

RiskMethod = Literal["gbm", "bootstrap", "both"]
RiskLabel = Literal["Low", "Moderate", "High", "Extreme"]
ConfidenceLabel = Literal["High", "Medium", "Low"]


class RiskSimulationRequest(BaseModel):
    """Validated inputs for a single-symbol virtual risk simulation."""

    symbol: str = Field(min_length=1, max_length=32)
    quantity: float = Field(gt=0, allow_inf_nan=False)
    horizon_days: int = Field(default=21, ge=1, le=252)
    n_paths: int = Field(default=10_000, ge=1_000, le=20_000)
    method: RiskMethod = "gbm"
    stop_loss_pct: float | None = Field(
        default=None,
        gt=0,
        lt=1,
        allow_inf_nan=False,
        description="Stop distance as a decimal fraction; 0.10 means 10%.",
    )
    seed: int | None = Field(default=None, ge=0)

    @field_validator("symbol")
    @classmethod
    def strip_symbol(cls, value: str) -> str:
        """Reject blank symbols and remove surrounding whitespace."""
        symbol = value.strip()
        if not symbol:
            raise ValueError("symbol must not be blank.")
        return symbol


class PositionSizeRequest(BaseModel):
    """Validated account and stop inputs for maximum position sizing."""

    account_value: float = Field(gt=0, allow_inf_nan=False)
    max_loss_pct: float = Field(
        ge=0,
        le=1,
        allow_inf_nan=False,
        description="Maximum account loss as a decimal fraction; 0.02 means 2%.",
    )
    stop_loss_pct: float = Field(
        gt=0,
        lt=1,
        allow_inf_nan=False,
        description="Stop distance as a decimal fraction; 0.10 means 10%.",
    )
    current_price: float = Field(gt=0, allow_inf_nan=False)


class ConfidenceResult(BaseModel):
    """Confidence badge and reasons for any downgrade."""

    badge: ConfidenceLabel
    reasons: list[str]


class DrawdownStats(BaseModel):
    """Aggregate statistics for per-path maximum drawdown."""

    mean_max_drawdown: float
    percentile_95_max_drawdown: float


class FanChartBand(BaseModel):
    """A percentile band of position values across the simulated horizon."""

    percentile: float
    position_values: list[float]


class HistogramData(BaseModel):
    """Histogram counts and edges for simulated fractional P&L."""

    counts: list[int]
    bin_edges: list[float]


class RiskSimulationResponse(BaseModel):
    """Risk summary, uncertainty bands, and educational disclaimer."""

    snapshot_id: int
    score: int = Field(ge=0, le=100)
    label: RiskLabel
    confidence: ConfidenceResult
    value_at_risk: float = Field(
        description="Positive fractional loss; 0.10 means 10%."
    )
    expected_shortfall: float = Field(
        description="Positive fractional tail loss; 0.10 means 10%."
    )
    loss_probabilities: dict[str, float]
    drawdown_stats: DrawdownStats
    fan_chart_bands: list[FanChartBand]
    histogram: HistogramData
    method: RiskMethod
    model_assumptions: list[str]
    disclaimer: str


class PositionSizeResponse(BaseModel):
    """Maximum whole-unit quantity and educational disclaimer."""

    maximum_quantity: int
    disclaimer: str
