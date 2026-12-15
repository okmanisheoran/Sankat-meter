"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclaimer } from "@/components/ui/disclaimer";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatNumber } from "@/lib/format";
import {
  ApiError,
  getTradeReview,
  getTrades,
  type TradeResponse,
  type TradeReviewResponse,
} from "@/lib/api";
import { useStoredAccountId } from "@/lib/account";

const RiskFanChart = dynamic(
  () =>
    import("@/components/risk-meter/risk-fan-chart").then(
      (module) => module.RiskFanChart,
    ),
  {
    ssr: false,
    loading: () => <Skeleton label="Loading original forecast chart" className="h-64" />,
  },
);

interface ReviewItem {
  trade: TradeResponse;
  review: TradeReviewResponse | null;
  error: string | null;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));
}

/** Present each saved trade forecast beside its observed outcome. */
export default function ReviewPage() {
  const accountId = useStoredAccountId();
  const [reload, setReload] = useState(0);
  const [reviewState, setReviewState] = useState<{
    key: number;
    items: ReviewItem[];
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (accountId === null || accountId === undefined) return;

    const controller = new AbortController();
    void getTrades(accountId, controller.signal)
      .then(async (trades) => {
        if (controller.signal.aborted) return;
        const results = await Promise.all(
          trades.map(async (trade): Promise<ReviewItem> => {
            if (trade.snapshot_id === null) {
              return {
                trade,
                review: null,
                error: null,
              };
            }
            try {
              const review = await getTradeReview(
                accountId,
                trade.id,
                controller.signal,
              );
              return { trade, review, error: null };
            } catch (reviewError: unknown) {
              if (controller.signal.aborted) {
                return { trade, review: null, error: null };
              }
              return { trade, review: null, error: errorMessage(reviewError) };
            }
          }),
        );
        if (!controller.signal.aborted) {
          setReviewState({ key: reload, items: results, error: null });
        }
      })
      .catch((historyError: unknown) => {
        if (!controller.signal.aborted) {
          setReviewState({
            key: reload,
            items: [],
            error: errorMessage(historyError),
          });
        }
      });

    return () => controller.abort();
  }, [accountId, reload]);

  const reviewStateIsCurrent = reviewState?.key === reload;
  const items = reviewStateIsCurrent ? reviewState.items : [];
  const error = reviewStateIsCurrent ? reviewState.error : null;
  const loading = accountId !== null && !reviewStateIsCurrent;

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl space-y-5 px-5 py-10 sm:px-8">
        <Skeleton label="Loading trade history" className="h-16 max-w-xl" />
        <Skeleton label="Loading original forecasts" className="h-72" />
        <Skeleton label="Loading original forecasts" className="h-72" />
      </div>
    );
  }

  if (accountId === null) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
        <Card className="max-w-2xl space-y-4">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">
            Trade review
          </p>
          <h1 className="text-3xl font-semibold">Review starts with a paper trade.</h1>
          <p className="text-sm leading-6 text-muted">
            Create a paper account and simulate a trade to save its original
            range forecast for later comparison.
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

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
        <Card className="max-w-2xl space-y-4" role="alert">
          <h1 className="text-2xl font-semibold">Trade history unavailable</h1>
          <p className="text-sm text-danger">{error}</p>
          <Button variant="secondary" onClick={() => setReload((value) => value + 1)}>
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto w-full max-w-7xl px-5 py-14 sm:px-8">
        <Card className="max-w-2xl space-y-4">
          <p className="text-xs uppercase tracking-[0.12em] text-muted">
            Trade review
          </p>
          <h1 className="text-3xl font-semibold">No trades to review.</h1>
          <p className="text-sm leading-6 text-muted">
            Simulate and confirm a virtual trade. Its forecast will be saved
            here so the eventual outcome can be compared with the original range.
          </p>
          <Link
            href="/trade"
            className="inline-flex min-h-11 items-center border border-foreground bg-foreground px-4 text-sm font-medium text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Build a paper trade
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-5 py-10 sm:px-8 lg:py-14">
      <header className="max-w-3xl">
        <p className="text-xs uppercase tracking-[0.14em] text-muted">
          Original forecast · actual outcome
        </p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">Trade review</h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Each chart uses the range stored when the trade was confirmed. The
          actual line is observed adjusted-close data, not a refreshed forecast.
        </p>
      </header>

      <div className="space-y-5">
        {items.map(({ trade, review, error: reviewError }) => {
          const startingValue = trade.price * trade.quantity;
          const finalValue = review?.actual_final_value;
          const currentObservedValue =
            review?.actual_path[review.actual_path.length - 1] ?? startingValue;
          const lossAtEnd =
            finalValue !== null && finalValue !== undefined
              ? finalValue < startingValue
              : currentObservedValue < startingValue;

          return (
            <Card key={trade.id} className="space-y-5 p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.12em] text-muted">
                    {trade.side} · {formatDate(trade.executed_at)}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">
                    {trade.symbol}{" "}
                    <span className="numeric-display text-base font-normal text-muted">
                      × {formatNumber(trade.quantity)}
                    </span>
                  </h2>
                  <p className="numeric-display mt-2 text-xs text-muted">
                    Execution {formatCurrency(startingValue, "USD")} at{" "}
                    {formatCurrency(trade.price, "USD")} per unit
                  </p>
                </div>
                {trade.risk_score !== null ? (
                  <div className="flex flex-wrap justify-end gap-2">
                    <Badge variant={trade.risk_score > 75 ? "danger" : "default"}>
                      Risk score {trade.risk_score}/100
                    </Badge>
                    {review?.confidence ? <Badge>{review.confidence} confidence</Badge> : null}
                  </div>
                ) : (
                  <Badge>Risk score unavailable</Badge>
                )}
              </div>

              {reviewError ? (
                <p role="alert" className="border border-danger/50 p-3 text-sm text-danger">
                  Could not load the saved forecast: {reviewError}
                </p>
              ) : !review?.snapshot_available ? (
                <div className="border-t border-border pt-4">
                  <p className="text-sm text-muted">
                    No original risk snapshot was linked to this trade, so an
                    accurate forecast comparison is unavailable.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border pt-4">
                    <div>
                      <p className="text-xs text-muted">Saved forecast</p>
                      <p className="mt-1 text-sm">
                        {review.horizon_days} trading-day horizon
                        {review.forecast_created_at
                          ? ` · created ${formatDate(review.forecast_created_at)}`
                          : ""}
                      </p>
                    </div>
                    {review.holding_period_ended ? (
                      <div className="text-right">
                        <p className="text-xs text-muted">Observed final value</p>
                        <p
                          className={`numeric-display mt-1 text-lg ${
                            lossAtEnd ? "text-danger" : ""
                          }`}
                        >
                          {formatCurrency(finalValue ?? 0, "USD")}
                        </p>
                      </div>
                    ) : (
                      <p className="text-sm text-muted">
                        Holding period is still in progress.
                      </p>
                    )}
                  </div>

                  {review.inside_90_percent_range !== null ? (
                    <p
                      className={`text-sm ${
                        review.inside_90_percent_range
                          ? "text-foreground"
                          : "text-danger"
                      }`}
                      role="status"
                    >
                      {review.inside_90_percent_range
                        ? "The final outcome landed inside the original 90% range."
                        : "The final outcome landed outside the original 90% range."}
                    </p>
                  ) : null}
                  {review.holding_period_ended ? (
                    <p className="text-sm text-muted" role="status">
                      {lossAtEnd
                        ? "The final value was below the paper trade's execution value."
                        : "The final value was at or above the paper trade's execution value."}
                    </p>
                  ) : null}

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <h3 className="text-sm font-medium">
                        Original forecast and observed path
                      </h3>
                      <p className="text-xs text-muted">
                        {review.actual_dates.length
                          ? `${review.actual_dates[0]} → ${review.actual_dates[review.actual_dates.length - 1]}`
                          : "Observed dates unavailable"}
                      </p>
                    </div>
                    <RiskFanChart
                      bands={review.forecast_fan_chart_bands}
                      breakEvenValue={startingValue}
                      currency="USD"
                      actualValues={
                        review.actual_path.length ? review.actual_path : undefined
                      }
                      actualColor={lossAtEnd ? "#FF4D4D" : "#FFFFFF"}
                    />
                    <div className="flex flex-wrap gap-5 text-xs text-muted">
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 bg-[#262626]" />
                        5–95% forecast range
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2 w-2 bg-[#A1A1A1]" />
                        25–75% forecast range
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span
                          className={`h-0.5 w-5 ${
                            lossAtEnd ? "bg-danger" : "bg-foreground"
                          }`}
                        />
                        Actual observed value
                      </span>
                    </div>
                  </div>
                </>
              )}
              <Disclaimer>
                {review?.disclaimer ??
                  "Educational simulation only using virtual money; not investment advice or a buy/sell recommendation."}
              </Disclaimer>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
