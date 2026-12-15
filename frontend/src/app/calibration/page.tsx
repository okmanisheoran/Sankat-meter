"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclaimer } from "@/components/ui/disclaimer";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { TechnicalTerm } from "@/components/ui/technical-term";
import {
  ApiError,
  getCalibration,
  searchMarketSymbols,
  type CalibrationResponse,
  type MarketSymbol,
} from "@/lib/api";
import { formatNumber, formatPercent, formatThousands } from "@/lib/format";

const CalibrationTimeline = dynamic(
  () =>
    import("@/components/calibration/calibration-timeline").then(
      (module) => module.CalibrationTimeline,
    ),
  {
    ssr: false,
    loading: () => <Skeleton label="Loading forecast timeline" className="h-72" />,
  },
);

function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

/** Present walk-forward VaR performance and the dated forecast outcomes. */
export default function CalibrationPage() {
  const [symbolInput, setSymbolInput] = useState("AAPL");
  const [symbol, setSymbol] = useState("");
  const [horizon, setHorizon] = useState(21);
  const [suggestions, setSuggestions] = useState<MarketSymbol[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [result, setResult] = useState<CalibrationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestController = useRef<AbortController | null>(null);

  useEffect(() => {
    const query = symbolInput.trim().toUpperCase();
    if (query.length < 1 || query === symbol) return;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      setSearchLoading(true);
      setSearchError(null);
      void searchMarketSymbols(query, controller.signal)
        .then((matches) => {
          setSuggestions(matches);
          setShowSuggestions(true);
        })
        .catch((searchFailure: unknown) => {
          if (!(searchFailure instanceof Error && searchFailure.name === "AbortError")) {
            setSearchError(errorMessage(searchFailure));
            setSuggestions([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearchLoading(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [symbolInput, symbol]);

  useEffect(
    () => () => requestController.current?.abort(),
    [],
  );

  const runCalibration = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const normalized = symbolInput.trim().toUpperCase();
    if (!normalized) {
      setError("Enter a market symbol.");
      return;
    }

    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    setSymbol(normalized);
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      setResult(await getCalibration(normalized, horizon, controller.signal));
    } catch (requestError: unknown) {
      if (!(requestError instanceof Error && requestError.name === "AbortError")) {
        setError(errorMessage(requestError));
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const benchmarkWidth = result
    ? Math.max(2, Math.min(100, (result.expected_breach_rate / 0.1) * 100))
    : 50;
  const actualWidth = result
    ? Math.max(2, Math.min(100, (result.actual_breach_rate / 0.1) * 100))
    : 50;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 px-5 py-10 sm:px-8 lg:py-14">
      <header className="max-w-3xl">
        <p className="text-xs uppercase tracking-[0.14em] text-muted">
          Model validation · educational simulation
        </p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">
          <TechnicalTerm term="calibration">Calibration</TechnicalTerm>
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Test whether historical{" "}
          <TechnicalTerm term="var">Value at Risk</TechnicalTerm> forecasts were breached as often
          as their stated tail probability.
        </p>
      </header>

      <Card className="space-y-5">
        <form
          onSubmit={(event) => void runCalibration(event)}
          className="grid gap-4 sm:grid-cols-[minmax(12rem,1fr)_12rem_auto] sm:items-end"
        >
          <div className="relative">
            <Input
              id="calibration-symbol"
              label="Symbol"
              value={symbolInput}
              autoComplete="off"
              aria-expanded={showSuggestions && suggestions.length > 0}
              aria-controls="calibration-symbol-suggestions"
              hint="Indian NSE tickers use the .NS suffix, for example RELIANCE.NS."
              onChange={(event) => {
                setSymbolInput(event.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => window.setTimeout(() => setShowSuggestions(false), 120)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setShowSuggestions(false);
                if (event.key === "Enter" && suggestions.length > 0) {
                  event.preventDefault();
                  setSymbolInput(suggestions[0].symbol);
                  setShowSuggestions(false);
                }
              }}
            />
            {showSuggestions && symbolInput.trim() ? (
              <div
                id="calibration-symbol-suggestions"
                role="listbox"
                aria-label="Market symbol suggestions"
                className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto border border-border bg-surface-raised"
              >
                {searchLoading ? (
                  <p className="px-3 py-2 text-xs text-muted">Searching symbols…</p>
                ) : searchError ? (
                  <p role="alert" className="px-3 py-2 text-xs text-danger">
                    {searchError}
                  </p>
                ) : suggestions.length ? (
                  suggestions.map((match) => (
                    <button
                      key={match.symbol}
                      type="button"
                      role="option"
                      aria-selected={symbolInput === match.symbol}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setSymbolInput(match.symbol);
                        setShowSuggestions(false);
                      }}
                      className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm hover:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                    >
                      <span className="numeric-display">{match.symbol}</span>
                      <span className="truncate text-xs text-muted">{match.name}</span>
                    </button>
                  ))
                ) : null}
              </div>
            ) : null}
          </div>

          <label htmlFor="calibration-horizon" className="space-y-2">
            <span className="block text-sm font-medium">Horizon</span>
            <select
              id="calibration-horizon"
              value={horizon}
              onChange={(event) => setHorizon(Number(event.target.value))}
              className="min-h-11 w-full rounded-sm border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <option value={5}>1 week · 5 days</option>
              <option value={21}>1 month · 21 days</option>
              <option value={63}>3 months · 63 days</option>
              <option value={252}>1 year · 252 days</option>
            </select>
          </label>

          <Button type="submit" disabled={loading}>
            {loading ? "Calibrating…" : "Run calibration"}
          </Button>
        </form>

        <p className="border-t border-border pt-4 text-sm leading-6 text-muted">
          If the model says there is a 5% chance, it should be right about 5% of
          the time.
        </p>
      </Card>

      {loading ? (
        <div className="space-y-5" aria-live="polite">
          <div className="grid gap-4 md:grid-cols-3">
            <Skeleton label="Loading forecast count" className="h-28" />
            <Skeleton label="Loading breach rate" className="h-28" />
            <Skeleton label="Loading model verdict" className="h-28" />
          </div>
          <Skeleton label="Loading forecast timeline" className="h-96" />
        </div>
      ) : error ? (
        <Card role="alert" className="space-y-3">
          <h2 className="text-lg font-medium">Calibration unavailable</h2>
          <p className="text-sm text-danger">{error}</p>
          <Button variant="secondary" onClick={() => void runCalibration()}>
            Retry calibration
          </Button>
        </Card>
      ) : result ? (
        <div className="space-y-5">
          <Card className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.12em] text-muted">
                  {result.symbol} · {result.horizon} trading-day horizon
                </p>
                <h2 className="mt-1 text-xl font-semibold">Forecast performance</h2>
              </div>
              <Badge>{formatThousands(result.forecast_count)} walk-forward forecasts</Badge>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-sm">Expected breach rate</p>
                    <p className="numeric-display mt-1 text-2xl">
                      {formatPercent(result.expected_breach_rate)}
                    </p>
                  </div>
                  <p className="numeric-display text-xs text-muted">
                    {formatThousands(result.breach_count)} observed breaches
                  </p>
                </div>
                <div className="h-2 bg-surface-raised" aria-hidden="true">
                  <div
                    className="h-full bg-foreground"
                    style={{ width: `${benchmarkWidth}%` }}
                  />
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-sm">Actual breach rate</p>
                    <p
                      className={`numeric-display mt-1 text-2xl ${
                        result.actual_breach_rate > result.expected_breach_rate
                          ? "text-danger"
                          : ""
                      }`}
                    >
                      {formatPercent(result.actual_breach_rate)}
                    </p>
                  </div>
                  <p className="text-xs text-muted">Expected 5.0%</p>
                </div>
                <div className="h-2 bg-surface-raised" aria-hidden="true">
                  <div
                    className={`h-full ${
                      result.actual_breach_rate > result.expected_breach_rate
                        ? "bg-danger"
                        : "bg-foreground"
                    }`}
                    style={{ width: `${actualWidth}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-border pt-5">
              <h3 className="text-sm font-medium">Walk-forward verdict</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{result.verdict}</p>
              <p className="numeric-display mt-2 text-xs text-muted">
                Kupiec POF p-value:{" "}
                {formatNumber(result.kupiec_p_value, {
                  minimumFractionDigits: 4,
                  maximumFractionDigits: 4,
                })}
              </p>
            </div>
            <Disclaimer>
              Educational simulation only using virtual money; calibration is
              historical and does not guarantee future outcomes.
            </Disclaimer>
          </Card>

          <Card className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold">Forecast timeline</h2>
              <p className="mt-1 text-xs leading-5 text-muted">
                Each point is a realized horizon return; red marks a result
                below that date&apos;s forecast 95%{" "}
                <TechnicalTerm term="var">VaR</TechnicalTerm> threshold.
              </p>
            </div>
            <CalibrationTimeline forecasts={result.forecasts} />
            <div className="flex flex-wrap gap-5 text-xs text-muted">
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-foreground" />
                Non-breach
              </span>
              <span className="inline-flex items-center gap-2 text-danger">
                <span className="h-2 w-2 rounded-full bg-danger" />
                VaR breach
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-5 border-t border-dashed border-muted" />
                Date-specific VaR threshold
              </span>
            </div>
            <Disclaimer>
              Educational simulation only using virtual money; not investment
              advice or a buy/sell recommendation.
            </Disclaimer>
          </Card>
        </div>
      ) : (
        <Card className="space-y-2">
          <h2 className="text-lg font-medium">Check a model&apos;s track record.</h2>
          <p className="text-sm leading-6 text-muted">
            Select a symbol and horizon to compare dated 95% VaR forecasts with
            outcomes that followed them.
          </p>
        </Card>
      )}
    </div>
  );
}
