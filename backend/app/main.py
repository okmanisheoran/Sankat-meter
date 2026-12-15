import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.calibration import router as calibration_router
from app.api.market import router as market_router
from app.api.portfolio import router as portfolio_router
from app.api.risk import router as risk_router
from app.api.trading import router as trading_router
from app.db import init_db


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Initialize SQLite tables before serving requests."""
    init_db()
    yield


app = FastAPI(lifespan=lifespan)

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(market_router)
app.include_router(risk_router)
app.include_router(trading_router)
app.include_router(portfolio_router)
app.include_router(calibration_router)


@app.get("/api/health")
def health() -> dict[str, str]:
    """Return an ok JSON status without input; assumes the FastAPI app is running."""
    return {"status": "ok"}
