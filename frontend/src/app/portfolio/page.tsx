"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { RiskGauge } from "@/components/risk-meter/risk-gauge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclaimer } from "@/components/ui/disclaimer";
import { Skeleton } from "@/components/ui/skeleton";
import { TechnicalTerm } from "@/components/ui/technical-term";
import { Tooltip } from "@/components/ui/tooltip";
import {
  ApiError,
  getAccount,
  getPortfolioRisk,
  runPortfolioStress,
  type AccountSummaryResponse,
  type PortfolioRiskResponse,
  type StressScenario,
  type StressTestResponse,
} from "@/lib/api";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/format";
import { useStoredAccountId } from "@/lib/account";

const ALLOCATION_COLORS = ["#FFFFFF", "#A1A1A1", "#262626", "#111111"];
const RiskFanChart = dynamic(
  () => import("@/components/risk-meter/risk-fan-chart").then((module) => module.RiskFanChart),
  { ssr: false, loading: () => <Skeleton label="Loading portfolio fan chart" className="h-64" /> },
);
const CorrelationHeatmap = dynamic(
  () => import("@/components/portfolio/correlation-heatmap").then((module) => module.CorrelationHeatmap),
  { ssr: false, loading: () => <Skeleton label="Loading correlation matrix" className="h-40" /> },
);

function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

function stressLabel(scenario: StressScenario): string {
  if (scenario === "covid_2020") return "COVID 2020";
  if (scenario === "gfc_2008") return "2008 crisis";
  return "Custom shock";
}

/** Present holdings, correlated portfolio risk, allocation, and stress tests. */
export default function PortfolioPage() {
  const accountId = useStoredAccountId();
  const [reload, setReload] = useState(0);
  const [accountState, setAccountState] = useState<{
    key: number;
    account: AccountSummaryResponse | null;
    error: string | null;
  } | null>(null);
  const [riskState, setRiskState] = useState<{
    key: number;
    result: PortfolioRiskResponse | null;
    loading: boolean;
    error: string | null;
  } | null>(null);
  const [stress, setStress] = useState<StressTestResponse | null>(null);
  const [stressLoading, setStressLoading] = useState(false);
  const [stressError, setStressError] = useState<string | null>(null);
  const [customShock, setCustomShock] = useState(-20);
  const stressController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (accountId === null || accountId === undefined) {
      return;
    }

    const controller = new AbortController();
    void getAccount(accountId, controller.signal)
      .then((loadedAccount) => {
        if (controller.signal.aborted) return;
        setAccountState({ key: reload, account: loadedAccount, error: null });
        if (loadedAccount.positions.length === 0) {
          setRiskState({
            key: reload,
            result: null,
            loading: false,
            error: null,
          });
          return;
        }

        setRiskState({ key: reload, result: null, loading: true, error: null });
        return getPortfolioRisk(
          accountId,
          { horizon_days: 21, n_paths: 10_000 },
          controller.signal,
        )
          .then((result) => {
            if (!controller.signal.aborted) {
              setRiskState({
                key: reload,
                result,
                loading: false,
                error: null,
              });
            }
          })
          .catch((error: unknown) => {
            if (!controller.signal.aborted) {
              setRiskState({
                key: reload,
                result: null,
                loading: false,
                error: errorMessage(error),
              });
            }
          })
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setAccountState({
            key: reload,
            account: null,
            error: errorMessage(error),
          });
        }
      });

    return () => controller.abort();
  }, [accountId, reload]);

  useEffect(
    () => () => {
      stressController.current?.abort();
    },
    [],
  );

  const runStress = async (scenario: StressScenario) => {
    if (accountId === null || accountId === undefined) return;
    stressController.current?.abort();
    const controller = new AbortController();
    stressController.current = controller;
    setStressLoading(true);
    setStressError(null);
    setStress(null);
    try {
      const input =
        scenario === "custom"
          ? { scenario, market_shock_pct: customShock / 100 }
          : { scenario };
      setStress(await runPortfolioStress(accountId, input, controller.signal));
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "AbortError") return;
      setStressError(errorMessage(error));
    } finally {
      if (!controller.signal.aborted) setStressLoading(false);
    }
  };

  const accountStateIsCurrent = accountState?.key === reload;
  const account = accountStateIsCurrent ? accountState.account : null;
  const accountError = accountStateIsCurrent ? accountState.error : null;
  const accountLoading = accountId !== null && !accountStateIsCurrent;
  const riskStateIsCurrent = riskState?.key === reload;
  const risk = riskStateIsCurrent ? riskState.result : null;
  const riskLoading =
    Boolean(account?.positions.length) &&
    (!riskStateIsCurrent || Boolean(riskState.loading));
  const riskError = riskStateIsCurrent ? riskState.error : null;
  const portfolioBands = useMemo(
    () =>
      risk?.fan_chart_bands.map((band) => ({
        percentile: band.percentile,
        position_values: band.portfolio_values,
      })) ?? [],
    [risk],
  );

  if (accountLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-6 px-5 py-10 sm:px-8">
        <Skeleton label="Loading account" className="h-16 max-w-lg" />
        <Skeleton label="Loading holdings" className="h-56" />
        <Skeleton label="Loading portfolio risk" className="h-96" />
      </div>
    );
  }

  if (accountId === null) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
        <Card className="max-w-2xl space-y-4">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">
            Portfolio
          </p>
          <h1 className="text-3xl font-semibold">Your paper account starts on Trade.</h1>
          <p className="text-sm leading-6 text-muted">
            Place a virtual trade to create an account and see holdings, risk
            ranges, and stress scenarios here.
          </p>
          <Link
            href="/trade"
            className="inline-flex min-h-11 items-center border border-foreground bg-foreground px-4 text-sm font-medium text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Go to Trade
          </Link>
        </Card>
      </div>
    );
  }

  if (accountError || !account) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
        <Card className="max-w-2xl space-y-4" role="alert">
          <h1 className="text-2xl font-semibold">Portfolio unavailable</h1>
          <p className="text-sm text-danger">
            {accountError ?? "The account could not be loaded."}
          </p>
          <Button variant="secondary" onClick={() => setReload((value) => value + 1)}>
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  if (account.positions.length === 0) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
        <Card className="max-w-2xl space-y-4">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">
            Portfolio
          </p>
          <h1 className="text-3xl font-semibold">No open holdings yet.</h1>
          <p className="text-sm leading-6 text-muted">
            Your account has {formatCurrency(account.cash, account.base_currency)}{" "}
            in virtual cash. Build a paper position to see its portfolio risk.
          </p>
          <Link
            href="/trade"
            className="inline-flex min-h-11 items-center border border-foreground bg-foreground px-4 text-sm font-medium text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Create a paper trade
          </Link>
        </Card>
      </div>
    );
  }

  const totalValue = account.total_value;
  const currency = account.base_currency;
  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-5 py-10 sm:px-8 lg:py-14">
      <header className="max-w-3xl">
        <p className="text-xs uppercase tracking-[0.14em] text-muted">
          Virtual account · educational simulation
        </p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Portfolio</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Review open positions, correlated ranges, and historical stress
          estimates. Risk simulations cover invested holdings and exclude cash.
        </p>
      </header>

      <section aria-labelledby="holdings-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="holdings-heading" className="text-xl font-semibold">
              Holdings
            </h2>
            <p className="mt-1 text-sm text-muted">
              Total account value{" "}
              <span className="numeric-display text-foreground">
                {formatCurrency(totalValue, currency)}
              </span>
            </p>
          </div>
          <Link
            href="/trade"
            className="text-sm text-muted underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            Add paper trade
          </Link>
        </div>
        <Card className="space-y-5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <thead className="border-b border-border text-xs text-muted">
                <tr>
                  <th scope="col" className="pb-3 font-normal">Symbol</th>
                  <th scope="col" className="pb-3 text-right font-normal">Quantity</th>
                  <th scope="col" className="pb-3 text-right font-normal">Average price</th>
                  <th scope="col" className="pb-3 text-right font-normal">Value</th>
                  <th scope="col" className="pb-3 text-right font-normal">P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {account.positions.map((position) => (
                  <tr key={position.symbol} className="border-b border-border last:border-0">
                    <th scope="row" className="py-4 font-medium">{position.symbol}</th>
                    <td className="numeric-display py-4 text-right">
                      {formatNumber(position.quantity)}
                    </td>
                    <td className="numeric-display py-4 text-right">
                      {formatCurrency(position.avg_price, currency)}
                    </td>
                    <td className="numeric-display py-4 text-right">
                      {formatCurrency(position.market_value, currency)}
                    </td>
                    <td
                      className={`numeric-display py-4 text-right ${
                        position.unrealized_pnl < 0 ? "text-danger" : ""
                      }`}
                    >
                      {formatCurrency(position.unrealized_pnl, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex justify-between gap-4 text-xs text-muted">
              <span>Allocation across account value</span>
              <span className="numeric-display">
                {formatCurrency(totalValue, currency)}
              </span>
            </div>
            <div
              className="flex h-2 overflow-hidden bg-surface-raised"
              role="img"
              aria-label="Portfolio allocation by holding and cash"
            >
              {account.positions.map((position, index) => (
                <span
                  key={position.symbol}
                  title={`${position.symbol}: ${formatPercent(position.market_value / totalValue)}`}
                  style={{
                    width: `${(position.market_value / totalValue) * 100}%`,
                    backgroundColor: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length],
                  }}
                />
              ))}
              {account.cash > 0 ? (
                <span
                  title={`Cash: ${formatPercent(account.cash / totalValue)}`}
                  style={{ width: `${(account.cash / totalValue) * 100}%` }}
                  className="bg-border"
                />
              ) : null}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
              {account.positions.map((position, index) => (
                <span key={position.symbol} className="inline-flex items-center gap-2">
                  <span
                    className="h-2 w-2"
                    style={{
                      backgroundColor: ALLOCATION_COLORS[index % ALLOCATION_COLORS.length],
                    }}
                  />
                  {position.symbol}{" "}
                  <span className="numeric-display">
                    {formatPercent(position.market_value / totalValue)}
                  </span>
                </span>
              ))}
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 bg-border" />
                Cash                 <span className="numeric-display">{formatPercent(account.cash / totalValue)}</span>
              </span>
            </div>
          </div>
        </Card>
      </section>

      <section aria-labelledby="portfolio-risk-heading" className="space-y-4">
        <div>
          <p className="text-xs uppercase tracking-[0.12em] text-muted">
            21 trading-day horizon
          </p>
          <h2 id="portfolio-risk-heading" className="mt-1 text-xl font-semibold">
            Portfolio risk
          </h2>
        </div>
        {riskLoading ? (
          <Skeleton label="Loading correlated portfolio risk" className="h-[34rem]" />
        ) : riskError ? (
          <Card className="space-y-3" role="alert">
            <p className="text-sm text-danger">{riskError}</p>
            <Button variant="secondary" onClick={() => setReload((value) => value + 1)}>
              Retry portfolio risk
            </Button>
          </Card>
        ) : risk ? (
          <>
            <Card className="grid gap-8 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.5fr)]">
              <div className="space-y-5">
                <div className="rounded-sm border border-border bg-background px-3 pb-3 pt-5">
                  <RiskGauge score={risk.score} label={risk.label} />
                  <div className="-mt-2 text-center">
                    <p className="numeric-display text-4xl font-medium">
                      {risk.score}<span className="ml-1 text-base text-muted">/ 100</span>
                    </p>
                    <Badge
                      variant={risk.score > 75 ? "danger" : "default"}
                      className="mt-2"
                    >
                      {risk.label}
                    </Badge>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                  <div>
                    <p className="text-sm font-medium">Model confidence</p>
                    <p className="mt-1 text-xs text-muted">
                      Confidence reflects the quality and stability of historical inputs.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge>{risk.confidence.badge}</Badge>
                    <Tooltip
                      label="Portfolio confidence reasons"
                      content={
                        risk.confidence.reasons.length
                          ? risk.confidence.reasons.join(" ")
                          : "No portfolio-specific downgrade conditions were detected. Model uncertainty remains."
                      }
                    >
                      i
                    </Tooltip>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted">
                      <TechnicalTerm term="var">Value at Risk (95%)</TechnicalTerm>
                    </p>
                    <p className="numeric-display mt-1 text-danger">
                      {formatCurrency(risk.value_at_risk_currency, currency)}
                    </p>
                    <p className="numeric-display mt-1 text-xs text-danger">
                      {formatPercent(risk.value_at_risk_pct)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted">
                      <TechnicalTerm term="expectedShortfall">
                        Expected shortfall
                      </TechnicalTerm>
                    </p>
                    <p className="numeric-display mt-1 text-danger">
                      {formatCurrency(risk.expected_shortfall_currency, currency)}
                    </p>
                    <p className="numeric-display mt-1 text-xs text-danger">
                      {formatPercent(risk.expected_shortfall_pct)}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3 border-t border-border pt-4">
                  {(["5%", "10%", "25%"] as const).map((threshold) => (
                    <div key={threshold}>
                      <p className="text-xs text-muted">Loss &gt; {threshold}</p>
                      <p className="numeric-display mt-1 text-danger">
                        {formatPercent(risk.loss_probabilities[threshold] ?? 0)}
                      </p>
                    </div>
                  ))}
                </div>
                {risk.concentration_warning ? (
                  <p role="alert" className="border border-danger/50 p-3 text-sm text-danger">
                    {risk.concentration_warning}
                  </p>
                ) : (
                  <p className="text-sm text-muted">
                    No single holding exceeds 40% of invested portfolio value.
                  </p>
                )}
              </div>

              <div className="min-w-0 space-y-7">
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <h3 className="text-sm font-medium">Simulated portfolio value</h3>
                    <p className="numeric-display text-xs text-muted">
                      Invested value {formatCurrency(risk.portfolio_value, currency)}
                    </p>
                  </div>
                  <RiskFanChart
                    bands={portfolioBands}
                    breakEvenValue={risk.portfolio_value}
                    currency={currency}
                  />
                </div>
                <div className="space-y-2 border-t border-border pt-5">
                  <h3 className="text-sm font-medium">
                    <TechnicalTerm term="correlation">
                      Correlation matrix
                    </TechnicalTerm>
                  </h3>
                  <p className="text-xs text-muted">
                    Darker cells indicate more positively correlated daily returns.
                  </p>
                  <CorrelationHeatmap
                    symbols={risk.correlation_symbols}
                    matrix={risk.correlation_matrix}
                  />
                </div>
              </div>
            </Card>
            <Disclaimer>{risk.disclaimer}</Disclaimer>
          </>
        ) : null}
      </section>

      <section aria-labelledby="stress-heading" className="space-y-4">
        <div>
          <p className="text-xs uppercase tracking-[0.12em] text-muted">
            Historical and hypothetical scenarios
          </p>
          <h2 id="stress-heading" className="mt-1 text-xl font-semibold">
            Stress test
          </h2>
        </div>
        <Card className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="small"
              disabled={stressLoading}
              onClick={() => void runStress("covid_2020")}
            >
              COVID 2020
            </Button>
            <Button
              variant="secondary"
              size="small"
              disabled={stressLoading}
              onClick={() => void runStress("gfc_2008")}
            >
              2008 crisis
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label htmlFor="custom-market-shock" className="space-y-2">
              <span className="flex justify-between gap-3 text-sm">
                <span>Custom market shock</span>
                <span className="numeric-display text-danger">{customShock}%</span>
              </span>
              <input
                id="custom-market-shock"
                type="range"
                min="-60"
                max="0"
                step="1"
                value={customShock}
                onChange={(event) => setCustomShock(Number(event.target.value))}
                className="min-h-8 w-full accent-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
              />
            </label>
            <Button
              variant="secondary"
              disabled={stressLoading}
              onClick={() => void runStress("custom")}
            >
              Run custom test
            </Button>
          </div>
          {stressLoading ? (
            <Skeleton label="Running portfolio stress test" className="h-24" />
          ) : stressError ? (
            <p role="alert" className="border border-danger/50 p-3 text-sm text-danger">
              {stressError}
            </p>
          ) : stress ? (
            <div className="space-y-4 border-t border-border pt-5" aria-live="polite">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs text-muted">{stressLabel(stress.scenario)} estimated loss</p>
                  <p className="numeric-display mt-1 text-2xl text-danger">
                    {formatCurrency(stress.portfolio_loss_currency, currency)}
                  </p>
                </div>
                <p className="numeric-display text-danger">
                  {formatPercent(stress.portfolio_loss_pct)} of invested value
                </p>
              </div>
              <ul className="divide-y divide-border border-y border-border text-sm">
                {stress.holdings.map((holding) => (
                  <li
                    key={holding.symbol}
                    className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:items-center"
                  >
                    <span className="font-medium">{holding.symbol}</span>
                    <span
                      className={`numeric-display ${
                        holding.estimated_return_pct < 0 ? "text-danger" : ""
                      }`}
                    >
                      {formatPercent(holding.estimated_return_pct)}
                    </span>
                    <span className="text-xs leading-5 text-muted sm:col-span-2">
                      {holding.data_source}
                    </span>
                  </li>
                ))}
              </ul>
              <details className="border-b border-border pb-4">
                <summary className="cursor-pointer text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground">
                  Scenario assumptions
                </summary>
                <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-5 text-muted">
                  {stress.assumptions.map((assumption) => (
                    <li key={assumption}>{assumption}</li>
                  ))}
                </ul>
              </details>
              <Disclaimer>{stress.disclaimer}</Disclaimer>
            </div>
          ) : (
            <p className="text-sm text-muted">
              Choose a scenario to estimate its effect on current positions.
            </p>
          )}
        </Card>
      </section>
    </div>
  );
}
