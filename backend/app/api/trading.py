from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.trading import (
    AccountCreateRequest,
    AccountCreateResponse,
    AccountSummaryResponse,
    TradeCreateRequest,
    TradeResponse,
    TradeReviewResponse,
)
from app.services.market_data import (
    InsufficientHistoryError,
    MarketDataFetchError,
    UnknownSymbolError,
)
from app.services.trading import (
    AccountNotFoundError,
    InsufficientCashError,
    InsufficientSharesError,
    SnapshotNotFoundError,
    TradeNotFoundError,
    TradingValidationError,
    create_account,
    execute_trade,
    get_account_summary,
    get_trade_history,
    get_trade_review,
)

router = APIRouter(prefix="/api", tags=["paper trading"])


@router.post(
    "/accounts",
    response_model=AccountCreateResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_account(
    request: AccountCreateRequest,
    session: Annotated[Session, Depends(get_db)],
) -> AccountCreateResponse:
    """Create an account from currency and starting cash; returns id and token."""
    try:
        account = create_account(
            session,
            base_currency=request.base_currency,
            starting_cash=request.starting_cash,
        )
    except TradingValidationError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    return AccountCreateResponse(
        account_id=account.id,
        device_token=account.device_token,
    )


@router.get(
    "/accounts/{account_id}",
    response_model=AccountSummaryResponse,
)
def get_account(
    account_id: Annotated[int, Path(ge=1)],
    session: Annotated[Session, Depends(get_db)],
) -> AccountSummaryResponse:
    """Accept an account id and return its cash, holdings, P&L, and total value.

    Assumes stored symbols have a latest market close available.
    """
    try:
        return AccountSummaryResponse(**get_account_summary(session, account_id))
    except AccountNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
    except TradingValidationError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post(
    "/trades",
    response_model=TradeResponse,
    status_code=status.HTTP_201_CREATED,
)
def post_trade(
    request: TradeCreateRequest,
    session: Annotated[Session, Depends(get_db)],
) -> TradeResponse:
    """Accept a trade request and return its execution and linked risk score.

    Assumes the market service can provide a latest close for the symbol.
    """
    try:
        trade, risk_score = execute_trade(
            session,
            account_id=request.account_id,
            symbol=request.symbol,
            side=request.side,
            quantity=request.quantity,
            snapshot_id=request.snapshot_id,
        )
    except (AccountNotFoundError, SnapshotNotFoundError) as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except (InsufficientCashError, InsufficientSharesError) as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    except TradingValidationError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error

    return TradeResponse(
        id=trade.id,
        account_id=trade.account_id,
        symbol=trade.symbol,
        side=trade.side,
        quantity=float(trade.quantity),
        price=float(trade.price),
        executed_at=trade.executed_at,
        snapshot_id=trade.snapshot_id,
        risk_score=risk_score,
    )


@router.get("/trades", response_model=list[TradeResponse])
def get_trades(
    account_id: Annotated[int, Query(ge=1)],
    session: Annotated[Session, Depends(get_db)],
) -> list[TradeResponse]:
    """Accept an account id and return its trades with linked risk scores.

    Assumes the requested account exists.
    """
    try:
        return [
            TradeResponse(**trade) for trade in get_trade_history(session, account_id)
        ]
    except AccountNotFoundError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error


@router.get(
    "/trades/{trade_id}/review",
    response_model=TradeReviewResponse,
)
def get_trade_review_endpoint(
    trade_id: Annotated[int, Path(ge=1)],
    account_id: Annotated[int, Query(ge=1)],
    session: Annotated[Session, Depends(get_db)],
) -> TradeReviewResponse:
    """Return a trade's saved forecast and observed path for its account."""
    try:
        return TradeReviewResponse(**get_trade_review(session, account_id, trade_id))
    except (AccountNotFoundError, TradeNotFoundError) as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except UnknownSymbolError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except InsufficientHistoryError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except MarketDataFetchError as error:
        raise HTTPException(status_code=502, detail=str(error)) from error
