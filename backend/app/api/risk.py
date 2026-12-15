from math import floor, sqrt
from typing import Annotated

import numpy as np
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.engine.monte_carlo import simulate_bootstrap, simulate_gbm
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
from app.models.sim_snapshot import SimSnapshot
from app.schemas.risk import (
    ConfidenceResult,
    DrawdownStats,
    FanChartBand,
    HistogramData,
    PositionSizeRequest,
    PositionSizeResponse,
    RiskSimulationRequest,
    RiskSimulationResponse,
)
from app.services.market_data import (
    InsufficientHistoryError,
    MarketDataFetchError,
    UnknownSymbolError,
    get_log_returns,
    get_price_history,
)

router = APIRouter(prefix="/api/risk", tags=["risk"])
_RISK_DISCLAIMER = (
    "Educational simulation only using virtual money; not investment advice "
    "or a buy/sell recommendation."
)
_MODEL_ASSUMPTIONS = [
    "Historical adjusted-close returns are treated as representative of future returns.",
    "GBM assumes normally distributed, independent daily log returns.",
    "Bootstrap samples historical daily log returns with replacement.",
    "Percentages are decimal fractions; for example, 0.10 represents 10%.",
    "Stop-loss fills occur at the specified level without gaps, fees, or slippage.",
    "Stop loss adjusts final P&L; drawdown and fan-chart statistics use raw paths.",
]


@router.post("/simulate", response_model=RiskSimulationResponse)
def simulate_risk(
    request: RiskSimulationRequest,
    session: Annotated[Session, Depends(get_db)],
) -> RiskSimulationResponse:
    """Accept a symbol and virtual quantity, return risk summaries and ranges.

    Assumes historical adjusted-close returns represent future returns and uses
    the requested model for metrics (GBM when both models are requested).
    """
    try:
        prices = get_price_history(request.symbol)
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    historical_returns = get_log_returns(prices)
    gbm_paths = simulate_gbm(
        historical_returns,
        horizon_days=request.horizon_days,
        n_paths=request.n_paths,
        seed=request.seed,
    )
    bootstrap_paths = simulate_bootstrap(
        historical_returns,
        horizon_days=request.horizon_days,
        n_paths=request.n_paths,
        seed=request.seed,
    )
    gbm_pnl = final_pnl_pct(gbm_paths, request.stop_loss_pct)
    bootstrap_pnl = final_pnl_pct(bootstrap_paths, request.stop_loss_pct)

    if request.method == "bootstrap":
        selected_paths = bootstrap_paths
        selected_pnl = bootstrap_pnl
    else:
        selected_paths = gbm_paths
        selected_pnl = gbm_pnl

    var = value_at_risk(selected_pnl)
    cvar = expected_shortfall(selected_pnl)
    probabilities = loss_probabilities(selected_pnl)
    mean_drawdown, percentile_95_drawdown = max_drawdown_stats(selected_paths)

    return_volatility = historical_returns.to_numpy(dtype=np.float64)
    recent_volatility = float(np.std(return_volatility[-20:]) * sqrt(252))
    yearly_volatility = float(np.std(return_volatility[-252:]) * sqrt(252))
    confidence, reasons = confidence_badge(
        history_length=len(historical_returns),
        recent_vol=recent_volatility,
        yearly_vol=yearly_volatility,
        gbm_cvar=expected_shortfall(gbm_pnl),
        bootstrap_cvar=expected_shortfall(bootstrap_pnl),
    )
    score, label = risk_score(
        cvar=cvar,
        annualized_volatility=yearly_volatility,
        loss_probability_10pct=probabilities[0.10],
        drawdown=percentile_95_drawdown,
    )

    position_value = request.quantity * float(prices.iloc[-1])
    bands = percentile_bands(selected_paths)
    counts, bin_edges = histogram(selected_pnl)
    assumptions = list(_MODEL_ASSUMPTIONS)
    if request.method == "both":
        assumptions.append(
            "Both models were run; GBM paths provide the summary metrics while "
            "the CVaR comparison informs confidence."
        )

    response = RiskSimulationResponse(
        snapshot_id=0,
        score=score,
        label=label,
        confidence=ConfidenceResult(badge=confidence, reasons=reasons),
        value_at_risk=var,
        expected_shortfall=cvar,
        loss_probabilities={
            f"{threshold:.0%}": probability
            for threshold, probability in probabilities.items()
        },
        drawdown_stats=DrawdownStats(
            mean_max_drawdown=mean_drawdown,
            percentile_95_max_drawdown=percentile_95_drawdown,
        ),
        fan_chart_bands=[
            FanChartBand(
                percentile=percentile,
                position_values=(values * position_value).tolist(),
            )
            for percentile, values in bands.items()
        ],
        histogram=HistogramData(
            counts=counts.tolist(),
            bin_edges=bin_edges.tolist(),
        ),
        method=request.method,
        model_assumptions=assumptions,
        disclaimer=_RISK_DISCLAIMER,
    )
    snapshot = SimSnapshot(
        symbol=request.symbol.strip().upper(),
        horizon_days=request.horizon_days,
        method=request.method,
        n_paths=request.n_paths,
        seed=request.seed,
        params_json={
            "quantity": request.quantity,
            "start_price": float(prices.iloc[-1]),
            "start_date": prices.index[-1].strftime("%Y-%m-%d"),
            "position_value": position_value,
            "stop_loss_pct": request.stop_loss_pct,
        },
        metrics_json=response.model_dump(
            mode="json",
            exclude={"snapshot_id", "disclaimer"},
        ),
        risk_score=score,
        confidence=confidence,
    )
    with session.begin():
        session.add(snapshot)
        session.flush()
        response.snapshot_id = snapshot.id
    return response


@router.post("/position-size", response_model=PositionSizeResponse)
def position_size(
    request: PositionSizeRequest,
) -> PositionSizeResponse:
    """Accept account, risk, stop, and price values and return whole-unit size.

    Assumes percentage inputs are decimal fractions and stop risk is linear in
    price distance.
    """
    risk_budget = request.account_value * request.max_loss_pct
    loss_per_unit = request.current_price * request.stop_loss_pct
    maximum_quantity = floor(risk_budget / loss_per_unit)
    return PositionSizeResponse(
        maximum_quantity=maximum_quantity,
        disclaimer=_RISK_DISCLAIMER,
    )
