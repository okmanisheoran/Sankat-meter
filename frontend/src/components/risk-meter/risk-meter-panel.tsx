"use client";

import dynamic from "next/dynamic";
import { memo } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclaimer } from "@/components/ui/disclaimer";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { TechnicalTerm } from "@/components/ui/technical-term";
import type { RiskMethod, RiskSimulationResponse } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/format";
import { RiskGauge } from "./risk-gauge";

const RiskFanChart = dynamic(
  () => import("./risk-fan-chart").then((module) => module.RiskFanChart),
  { ssr: false, loading: () => <Skeleton label="Loading fan chart" className="h-64" /> },
);
const RiskHistogram = dynamic(
  () => import("./risk-histogram").then((module) => module.RiskHistogram),
  {
    ssr: false,
    loading: () => <Skeleton label="Loading outcome histogram" className="h-52" />,
  },
);

interface RiskMeterPanelProps {
  risk: RiskSimulationResponse | null;
  isLoading: boolean;
  error: string | null;
  positionValue: number;
  currency: string;
  method: RiskMethod;
  onMethodChange: (method: RiskMethod) => void;
  onRetry: () => void;
}

const METHODS: { value: RiskMethod; label: string }[] = [
  { value: "gbm", label: "GBM" },
  { value: "bootstrap", label: "Bootstrap" },
  { value: "both", label: "Both (comparison)" },
];

function riskVariant(score: number): "default" | "danger" {
  return score > 75 ? "danger" : "default";
}

interface LossMetricProps {
  label: string;
  probability: number;
}

function LossMetric({ label, probability }: LossMetricProps) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted">
        Loss &gt; <span className="numeric-display">{label}</span>
      </p>
      <p className="numeric-display text-lg text-danger">
        {formatPercent(probability)}
      </p>
    </div>
  );
}

/** Present a simulation's score, uncertainty range, loss metrics, and assumptions. */
export const RiskMeterPanel = memo(function RiskMeterPanel({
  risk,
  isLoading,
  error,
  positionValue,
  currency,
  method,
  onMethodChange,
  onRetry,
}: RiskMeterPanelProps) {
  const confidenceReasons =
    risk?.confidence.reasons.length
      ? risk.confidence.reasons.join(" ")
      : "No confidence downgrade conditions were detected. Model uncertainty remains.";

  return (
    <Card className="space-y-6 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.12em] text-muted">
            Risk preview
          </p>
          <h2 className="mt-1 text-xl font-semibold">Sankat Meter</h2>
        </div>
        <div
          role="group"
          aria-label="Simulation method"
          className="inline-flex rounded-sm border border-border p-1"
        >
          {METHODS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={method === option.value}
              onClick={() => onMethodChange(option.value)}
              className={`min-h-8 rounded-sm px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground ${
                method === option.value
                  ? "bg-foreground text-background"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-5" aria-live="polite">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_1.2fr]">
            <Skeleton label="Loading risk score" className="h-40" />
            <div className="space-y-3">
              <Skeleton label="Loading risk metrics" className="h-12" />
              <Skeleton label="Loading risk metrics" className="h-12" />
              <Skeleton label="Loading risk metrics" className="h-12" />
            </div>
          </div>
          <Skeleton label="Loading simulated outcome ranges" className="h-64" />
          <Skeleton label="Loading simulated outcome distribution" className="h-52" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="space-y-3 rounded-sm border border-danger/50 p-4 text-sm"
        >
          <p className="text-danger">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-9 border border-border px-3 text-xs text-foreground hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            Retry simulation
          </button>
        </div>
      ) : risk ? (
        <>
          <section
            aria-label="Risk score and confidence"
            className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_1.2fr] sm:items-center"
          >
            <div className="rounded-sm border border-border bg-background px-3 pb-2 pt-4">
              <RiskGauge score={risk.score} label={risk.label} />
              <div className="-mt-2 text-center">
                <p className="numeric-display text-4xl font-medium">
                  {risk.score}
                  <span className="ml-1 text-base text-muted">/ 100</span>
                </p>
                <Badge
                  variant={riskVariant(risk.score)}
                  className="mt-2"
                  aria-label={`Risk label: ${risk.label}`}
                >
                  {risk.label}
                </Badge>
              </div>
            </div>
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
                <div>
                  <p className="text-sm font-medium">Model confidence</p>
                  <p className="mt-1 text-xs text-muted">
                    Confidence describes input quality, not outcome certainty.
                    Recent <TechnicalTerm term="volatility">volatility</TechnicalTerm>{" "}
                    can lower it.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge>
                    {risk.confidence.badge}
                  </Badge>
                  <Tooltip
                    label="Confidence reasons"
                    content={confidenceReasons}
                  >
                    <span aria-hidden="true">i</span>
                  </Tooltip>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted">
                    <TechnicalTerm term="var">Value at Risk (95%)</TechnicalTerm>
                  </p>
                  <p className="numeric-display mt-1 text-base text-danger">
                    {formatCurrency(
                      risk.value_at_risk * positionValue,
                      currency,
                    )}
                  </p>
                  <p className="numeric-display mt-1 text-xs text-danger">
                    {formatPercent(risk.value_at_risk)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">
                    <TechnicalTerm term="expectedShortfall">
                      Expected shortfall
                    </TechnicalTerm>
                  </p>
                  <p className="numeric-display mt-1 text-base text-danger">
                    {formatCurrency(
                      risk.expected_shortfall * positionValue,
                      currency,
                    )}
                  </p>
                  <p className="numeric-display mt-1 text-xs text-danger">
                    {formatPercent(risk.expected_shortfall)}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 border-t border-border pt-4">
                {(["5%", "10%", "25%"] as const).map((threshold) => (
                  <LossMetric
                    key={threshold}
                    label={threshold}
                    probability={risk.loss_probabilities[threshold] ?? 0}
                  />
                ))}
              </div>
            </div>
          </section>

          <section className="space-y-2" aria-labelledby="fan-chart-heading">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="fan-chart-heading" className="text-sm font-medium">
                Simulated value range
              </h3>
              <p className="numeric-display text-xs text-muted">
                5–95% and 25–75% bands
              </p>
            </div>
            <RiskFanChart
              bands={risk.fan_chart_bands}
              breakEvenValue={positionValue}
              currency={currency}
            />
          </section>

          <section className="space-y-2" aria-labelledby="histogram-heading">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h3 id="histogram-heading" className="text-sm font-medium">
                Final outcome distribution
              </h3>
              <p className="numeric-display text-xs text-muted">
                Position value {formatCurrency(positionValue, currency)}
              </p>
            </div>
            <RiskHistogram
              histogram={risk.histogram}
              positionValue={positionValue}
              currency={currency}
            />
          </section>

          <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted">
                Mean max <TechnicalTerm term="drawdown">drawdown</TechnicalTerm>
              </p>
              <p className="numeric-display mt-1 text-sm">
                {formatPercent(risk.drawdown_stats.mean_max_drawdown)}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted">
                95th percentile max{" "}
                <TechnicalTerm term="drawdown">drawdown</TechnicalTerm>
              </p>
              <p className="numeric-display mt-1 text-sm">
                {formatPercent(risk.drawdown_stats.percentile_95_max_drawdown)}
              </p>
            </div>
          </div>

          {method === "both" ? (
            <p className="text-xs leading-5 text-muted">
              Both models were run. The displayed summary uses GBM paths; the
              confidence badge reflects agreement between GBM and bootstrap.
            </p>
          ) : null}

          <details className="group border-t border-border pt-4">
            <summary className="cursor-pointer text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground">
              Model assumptions
            </summary>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-5 text-muted">
              {risk.model_assumptions.map((assumption) => (
                <li key={assumption}>{assumption}</li>
              ))}
            </ul>
          </details>

          <Disclaimer>{risk.disclaimer}</Disclaimer>
        </>
      ) : (
        <div className="space-y-4 py-8 text-center">
          <p className="text-sm text-muted">
            Select a symbol and enter a quantity to simulate possible outcomes.
          </p>
          <Disclaimer />
        </div>
      )}
    </Card>
  );
});
