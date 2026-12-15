from typing import Literal

from pydantic import BaseModel, Field, model_validator


class PortfolioRiskRequest(BaseModel):
    """Simulation controls for current portfolio risk."""

    horizon_days: int = Field(default=21, ge=1, le=252)
    n_paths: int = Field(default=10_000, ge=1_000, le=20_000)
    seed: int | None = Field(default=None, ge=0)


class PortfolioBand(BaseModel):
    """A percentile path of the portfolio's simulated currency value."""

    percentile: float
    portfolio_values: list[float]


class PortfolioConfidence(BaseModel):
    """Data-quality confidence badge and the reasons for any downgrade."""

    badge: Literal["High", "Medium", "Low"]
    reasons: list[str]


class PortfolioRiskResponse(BaseModel):
    """Correlated portfolio risk measures, fan bands, and correlation data."""

    portfolio_value: float
    score: int = Field(ge=0, le=100)
    label: Literal["Low", "Moderate", "High", "Extreme"]
    confidence: PortfolioConfidence
    value_at_risk_pct: float
    value_at_risk_currency: float
    expected_shortfall_pct: float
    expected_shortfall_currency: float
    loss_probabilities: dict[str, float]
    fan_chart_bands: list[PortfolioBand]
    correlation_symbols: list[str]
    correlation_matrix: list[list[float]]
    concentration_warning: str | None
    disclaimer: str


class StressTestRequest(BaseModel):
    """Historical or custom market stress scenario inputs."""

    scenario: Literal["covid_2020", "gfc_2008", "custom"]
    market_shock_pct: float | None = Field(
        default=None,
        gt=-1,
        allow_inf_nan=False,
        description="Custom market return as a fraction; -0.20 means a 20% shock down.",
    )

    @model_validator(mode="after")
    def validate_custom_shock(self) -> "StressTestRequest":
        """Require a market return only for custom stress scenarios."""
        if self.scenario == "custom" and self.market_shock_pct is None:
            raise ValueError("market_shock_pct is required for a custom scenario.")
        if self.scenario != "custom" and self.market_shock_pct is not None:
            raise ValueError("market_shock_pct is only valid for a custom scenario.")
        return self


class StressHoldingResult(BaseModel):
    """One position's stress return and method of estimation."""

    symbol: str
    market_value: float
    estimated_return_pct: float
    estimated_beta: float | None
    data_source: str


class StressTestResponse(BaseModel):
    """Portfolio loss estimate and the source of each holding's stress return."""

    scenario: Literal["covid_2020", "gfc_2008", "custom"]
    portfolio_value: float
    portfolio_loss_currency: float
    portfolio_loss_pct: float
    holdings: list[StressHoldingResult]
    assumptions: list[str]
    disclaimer: str


class CalibrationForecast(BaseModel):
    """One dated VaR threshold and its subsequent realized return."""

    forecast_date: str
    training_cutoff_date: str
    value_at_risk: float
    actual_return: float
    breach: bool


class CalibrationResponse(BaseModel):
    """Walk-forward VaR forecasts, breach counts, and Kupiec POF test."""

    symbol: str
    horizon: int
    forecast_count: int
    breach_count: int
    expected_breach_rate: float
    actual_breach_rate: float
    kupiec_statistic: float
    kupiec_p_value: float
    verdict: str
    forecasts: list[CalibrationForecast]
