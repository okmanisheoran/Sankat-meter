# Sankat Meter — 3-minute demo

## Before the demo

- Start the backend and frontend using the local setup in the root README.
- Confirm `/api/health` returns `{"status":"ok"}`.
- Open the app at `http://localhost:3000` and ensure market-data access is
  available.
- Use a Yahoo Finance symbol that resolves in the market search. Indian NSE
  symbols require `.NS` (for example `RELIANCE.NS`).
- Treat all displayed data as a virtual educational simulation, not advice.

## Walkthrough

### 0:00–0:25 — The problem and promise

Open the landing page. Introduce Sankat Meter as a paper-trading simulator that
shows a range of possible outcomes and downside risk before a virtual order is
confirmed. Point out the educational disclaimer.

### 0:25–1:20 — Build a paper trade

Open **Trade**. Search for a liquid symbol supported by the data provider and
select it from autocomplete. Show the latest adjusted close, virtual account
cash, and order value. Set a small quantity and a one-month holding period.
Optionally enable a stop loss or request a quantity suggestion from a maximum
loss budget.

Explain that the simulator runs 10,000 paths and that the fan chart shows
percentile ranges rather than a single predicted price. Point to the confidence
badge and its reasons, the loss-probability table, VaR, expected shortfall, and
the plain-language model assumptions. Change between GBM and Bootstrap to show
that different assumptions can produce different outcomes. Do not frame either
model as a recommendation.

### 1:20–1:50 — Confirm a virtual order

Open the confirmation dialog. Review the displayed score, uncertainty, and
disclaimer. If the simulated score is above the high-risk threshold, show the
required acknowledgment. Confirm the paper order and note that only virtual
cash and positions change.

### 1:50–2:25 — Portfolio and stress

Open **Portfolio**. Show the holding, allocation, portfolio risk summary, and
concentration warning if one is present. Select a historical stress scenario
or a custom shock and explain that the result is an estimate; historical
scenarios may disclose when a beta fallback was used.

### 2:25–2:50 — Calibration

Open **Calibration** and show the expected 5% breach rate next to the observed
rate and the plain-English Kupiec verdict. Explain that forecasts are
walk-forward and only use data available before each forecast date.

### 2:50–3:00 — Review and close

Open **Review** to compare a saved forecast with later outcomes when a trade's
holding period has elapsed. Close by restating that Sankat Meter is an educational
simulation using virtual money, not financial advice or a buy/sell signal.
