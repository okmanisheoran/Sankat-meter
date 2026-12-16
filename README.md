# Sankat Meter

Sankat Meter is an educational paper-trading simulator that puts uncertainty in
view before a virtual trade is confirmed. It generates possible outcomes from
historical market data, summarizes downside risk, and lets users compare a
forecast with later results. It does not provide buy or sell recommendations.

> **Educational simulation only. Virtual money. Not financial advice.**

## Screenshots

- Landing page: screenshot placeholder — add `docs/screenshots/landing.png`.
- Trade and Sankat Meter: screenshot placeholder — add
  `docs/screenshots/trade.png`.
- Portfolio and calibration: screenshot placeholder — add
  `docs/screenshots/portfolio-calibration.png`.

## Features

- Paper accounts, virtual cash, long-only trades, holdings, and trade review.
- Daily adjusted-close history from Yahoo Finance, cached in memory.
- GBM and historical bootstrap simulations, with correlated portfolio paths.
- Risk scores, confidence badges, loss probabilities, VaR, expected shortfall,
  drawdown, fan charts, and outcome histograms.
- Historical and custom portfolio stress tests; historical estimates disclose
  when a holding uses a market-index beta fallback.
- Walk-forward VaR calibration with breach counts and a Kupiec test.
- Responsive black-and-white interface with clear educational disclaimers.

## Use case and intended audience

Sankat Meter lets a learner construct a virtual trade, inspect a range of
simulated outcomes, and understand downside measures before confirming it. It
is intended for students, first-time market learners, educators, and interview
or product-demo audiences who want to explore risk concepts without placing a
real order. It is not designed to tell anyone what to buy or sell.

## Technology stack

- **Backend:** Python 3.12, FastAPI, Pydantic v2, NumPy, Pandas, SciPy,
  yfinance, SQLAlchemy, SQLite, cachetools, pytest, and Ruff.
- **Frontend:** Next.js App Router, React, strict TypeScript, Tailwind CSS,
  GSAP with ScrollTrigger, Lenis, Recharts, and Vitest.
- **Automation:** GitHub Actions for backend tests and coverage, Ruff, frontend
  lint, type checking, and unit tests.

## Architecture

```text
Browser
  │
  ├── Next.js App Router (frontend)
  │     ├── Trade, Portfolio, Calibration, Review
  │     └── Typed API client ─────────────────────────┐
  │                                                   │ HTTP / JSON
  └───────────────────────────────────────────────────▼
                                               FastAPI (backend)
                                                  │       │
                               services: market, trading, portfolio, calibration
                                      │                   │
                                yfinance data        SQLAlchemy / SQLite
                                      │
                               pure risk engine
                        NumPy / Pandas / SciPy functions
```

Simulation and risk-metric functions are deterministic for a supplied seed and
do not make network or database calls. Market data access and persistence live
in separate service and API layers.

## Risk maths in plain English

### Geometric Brownian motion (GBM)

The simulator estimates the average daily log return `m` and its population
standard deviation `s` from historical returns. For each simulated day it
draws a standard-normal value `Z`, then uses `m + s × Z` as the day's log
return. It exponentiates cumulative returns to produce price multipliers that
start at 1.0. This assumes independent, normally distributed daily log returns;
real markets can have heavier tails, jumps, and changing volatility.

### Historical bootstrap

For each simulated day, the bootstrap model draws one observed daily log return
at random, with replacement. It compounds the sampled returns into a path. This
preserves observed return values but assumes historical returns are a useful
stand-in for future days and does not model changing regimes.

### VaR and expected shortfall

At 95% confidence, value at risk (VaR) is the empirical 5th-percentile loss:
the positive loss threshold that the simulated outcomes exceed about 5% of the
time. Expected shortfall (also called CVaR) is the average loss among outcomes
at or below that lower-tail percentile. The implementation floors expected
shortfall at VaR, so it is never smaller.

### Risk score

Each component is normalized by its cap and clipped to the range 0–1:

```text
Score = round(100 × (
    0.40 × min(CVaR / 0.30, 1)
  + 0.25 × min(annualized volatility / 0.80, 1)
  + 0.20 × P(loss greater than 10%)
  + 0.15 × min(95th-percentile drawdown / 0.50, 1)
))
```

The result is clipped through the component caps and labeled Low (0–25),
Moderate (26–50), High (51–75), or Extreme (76–100). The score is a compact
summary of model outputs, not a forecast or recommendation.

## Model limitations

- Historical data may be incomplete, revised, delayed, or unavailable.
- GBM assumes independent normal returns with fixed mean and volatility.
- Bootstrap assumes the observed return sample represents future outcomes.
- The simulations do not include transaction fees, taxes, liquidity, market
  impact, or stop-loss gaps and slippage.
- Stop-loss P&L assumes a fill at the requested level; displayed drawdown and
  fan-chart paths use the unadjusted simulated paths.
- Portfolio correlation and stress estimates depend on overlapping history.
  Historical stress may use a disclosed beta estimate when direct data is
  missing.
- Calibration results depend on the available history, horizon, and rolling
  forecast schedule. A Kupiec result is a simple proportion-of-failures check,
  not proof that a model is reliable.

All outputs are educational simulations using virtual money. They are not
financial advice and do not recommend buying or selling any security.

## How calibration works

For each historical forecast date, the calibration service uses only the price
history available before that date to estimate the empirical 95% VaR. Forecast
dates advance every five trading days. It then measures the actual return over
the requested horizon and marks a breach when that return is worse than the
forecast threshold. The response compares the actual breach rate with the
expected 5% and includes a Kupiec proportion-of-failures test and a plain
English verdict. Prices after a forecast date are only used to measure that
forecast's subsequent realized outcome, not to construct its VaR.

## Local setup

Requirements: Python 3.12, Node.js, and npm.

### Backend

From the repository root in PowerShell:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

The API starts at `http://localhost:8000`; health check:
`http://localhost:8000/api/health`.

Run tests and measure engine coverage:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest --cov=app.engine --cov-report=term-missing --cov-fail-under=90
ruff check app tests
```

SQLite is created at `backend/risk_meter.db` automatically.

### Frontend

In another terminal, from the repository root:

```powershell
cd frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```

The frontend starts at `http://localhost:3000`. To run its release checks:

```powershell
npm run lint
npm run typecheck
npm test
```

The frontend reads the backend base URL from `NEXT_PUBLIC_API_URL`. Indian
National Stock Exchange tickers use Yahoo Finance's `.NS` suffix, for example
`RELIANCE.NS`.

## API overview

Interactive OpenAPI documentation is available at `/docs` when the backend is
running.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/market/search?q=...` | Search for symbols |
| `GET` | `/api/market/{symbol}/history?period=3y` | Daily adjusted closes |
| `POST` | `/api/risk/simulate` | Simulate single-symbol risk |
| `POST` | `/api/risk/position-size` | Calculate a maximum virtual quantity |
| `POST` | `/api/accounts` | Create a paper account |
| `GET` | `/api/accounts/{id}` | Read cash, positions, and account value |
| `POST` | `/api/trades` | Execute a virtual buy or sell |
| `GET` | `/api/trades?account_id={id}` | Read trade history and stored scores |
| `GET` | `/api/trades/{trade_id}/review?account_id={id}` | Compare saved forecast with later outcomes |
| `POST` | `/api/portfolio/{account_id}/risk` | Correlated portfolio risk and concentration |
| `POST` | `/api/portfolio/{account_id}/stress` | Historical or custom portfolio stress |
| `GET` | `/api/calibration/{symbol}?horizon=21` | Walk-forward VaR calibration |

The market endpoints document the `.NS` suffix for Indian NSE listings.

## Deployment

### Vercel multi-service project

Import the repository into Vercel as one project and keep the repository root
as the project root so Vercel can read the root `vercel.json`. The configuration
defines two independently built services:

- `backend`: FastAPI rooted at `backend`, publicly routed only through `/api/*`.
- `frontend`: Next.js rooted at `frontend`, serving all remaining paths.

The rewrite order is intentional: API requests reach FastAPI first; the
catch-all then sends page requests to Next.js. The browser uses same-origin
`/api/...` requests in production, so do not set `NEXT_PUBLIC_API_URL` for this
deployment. During local development, the API client defaults to
`http://localhost:8000`; you can override it with that variable if needed.
Vercel service bindings are not needed: the frontend calls the public same-origin
API route from the browser, and the backend has no internal service call.

On Vercel the backend writes SQLite to `/tmp/sankat_meter.db` (or to an
explicit `DATABASE_PATH`). This lets the function initialize its database, but
Vercel temporary storage is ephemeral and isolated by function instance.
SQLite-backed accounts and trades are therefore not durable or shared between
instances. Treat this deployment as a demo only; use a managed database before
relying on persistent accounts. The backend also needs outbound access to Yahoo
Finance for market data.

## What I would improve next

- Move paper-account storage to a durable managed database with migrations and
  authenticated account access.
- Add provider health monitoring, rate limits, and market-data freshness
  indicators.
- Expand calibration reporting to multiple horizons and conditional regimes.
- Add repeatable benchmark measurements for portfolio simulations and API
  latency.
- Capture and publish real screenshots after validating the interface at
  supported viewport sizes.
