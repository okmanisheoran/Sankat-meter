from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.portfolio import (
    PortfolioRiskRequest,
    PortfolioRiskResponse,
    StressTestRequest,
    StressTestResponse,
)
from app.services.market_data import (
    InsufficientHistoryError,
    MarketDataFetchError,
    UnknownSymbolError,
)
from app.services.portfolio import (
    HistoricalScenarioDataError,
    InsufficientPortfolioHistoryError,
    NoPositionsError,
    get_portfolio_risk,
    run_portfolio_stress,
)
from app.services.trading import AccountNotFoundError

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


@router.post("/{account_id}/risk", response_model=PortfolioRiskResponse)
def post_portfolio_risk(
    account_id: Annotated[int, Path(ge=1)],
    session: Annotated[Session, Depends(get_db)],
    request: PortfolioRiskRequest | None = None,
) -> PortfolioRiskResponse:
    """Accept an account and simulation controls; return correlated portfolio risk.

    Assumes positions have at least 60 common daily observations and treats
    account cash as risk-free.
    """
    risk_request = request if request is not None else PortfolioRiskRequest()
    try:
        return PortfolioRiskResponse(
            **get_portfolio_risk(
                session,
                account_id=account_id,
                horizon_days=risk_request.horizon_days,
                n_paths=risk_request.n_paths,
                seed=risk_request.seed,
            )
        )
    except AccountNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except NoPositionsError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except InsufficientPortfolioHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error


@router.post("/{account_id}/stress", response_model=StressTestResponse)
def post_portfolio_stress(
    account_id: Annotated[int, Path(ge=1)],
    request: StressTestRequest,
    session: Annotated[Session, Depends(get_db)],
) -> StressTestResponse:
    """Accept a portfolio and scenario; return estimated currency and percent loss.

    Historical estimates use observed holding returns when available, otherwise
    they use beta to the configured market index or a disclosed beta-one proxy.
    """
    try:
        return StressTestResponse(
            **run_portfolio_stress(
                session,
                account_id=account_id,
                scenario=request.scenario,
                market_shock_pct=request.market_shock_pct,
            )
        )
    except AccountNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except NoPositionsError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except HistoricalScenarioDataError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
