from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query

from app.schemas.portfolio import CalibrationResponse
from app.services.calibration import (
    InsufficientCalibrationHistoryError,
    calibrate_symbol,
)
from app.services.market_data import (
    InsufficientHistoryError,
    MarketDataFetchError,
    UnknownSymbolError,
)

router = APIRouter(prefix="/api/calibration", tags=["calibration"])


@router.get("/{symbol}", response_model=CalibrationResponse)
def get_calibration(
    symbol: Annotated[str, Path(min_length=1, max_length=32)],
    horizon: Annotated[int, Query(ge=1, le=252)] = 21,
) -> CalibrationResponse:
    """Accept a symbol and horizon; return walk-forward VaR breach calibration.

    Each VaR forecast uses only prices through its forecast date; subsequent
    prices are used solely to measure the realized horizon return.
    """
    try:
        return CalibrationResponse(**calibrate_symbol(symbol.upper(), horizon))
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except InsufficientCalibrationHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
