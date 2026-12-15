"use client";

import { memo, useId, useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HistogramData } from "@/lib/api";
import { formatCurrency, formatThousands } from "@/lib/format";

interface RiskHistogramProps {
  histogram: HistogramData;
  positionValue: number;
  currency: string;
}

interface HistogramBin {
  range: string;
  midpoint: number;
  lower: number;
  upper: number;
  count: number;
}

/** Render simulated final P&L bins, highlighting losses in the danger accent. */
export const RiskHistogram = memo(function RiskHistogram({
  histogram,
  positionValue,
  currency,
}: RiskHistogramProps) {
  const summaryId = useId();
  const bins = useMemo(
    (): HistogramBin[] =>
      histogram.counts.map((count, index) => {
        const lower = (histogram.bin_edges[index] ?? 0) * positionValue;
        const upper = (histogram.bin_edges[index + 1] ?? 0) * positionValue;
        return {
          range: `${formatCurrency(lower, currency, 0)} to ${formatCurrency(upper, currency, 0)}`,
          midpoint: (lower + upper) / 2,
          lower,
          upper,
          count,
        };
      }),
    [currency, histogram, positionValue],
  );

  if (bins.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted">
        Outcome distribution is not available.
      </p>
    );
  }

  const pathCount = bins.reduce((total, bin) => total + bin.count, 0);

  return (
    <div className="space-y-3">
      <div
        className="h-52 w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
        role="img"
        aria-label="Histogram of simulated final outcomes"
        aria-describedby={summaryId}
        tabIndex={0}
      >
        <p id={summaryId} className="sr-only">
          Distribution of {formatThousands(pathCount)} simulated outcomes.
          Red bars represent loss ranges; gray bars represent break-even or gain ranges.
        </p>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bins} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid stroke="#262626" vertical={false} />
            <XAxis
              dataKey="range"
              interval={Math.max(0, Math.floor(bins.length / 7))}
              tick={{
                fill: "#A1A1A1",
                fontSize: 9,
                fontFamily: "var(--font-geist-mono)",
              }}
              tickLine={false}
              axisLine={{ stroke: "#262626" }}
              tickFormatter={(_, index: number) =>
                formatCurrency(bins[index]?.midpoint ?? 0, currency, 0)
              }
            />
            <YAxis
              allowDecimals={false}
              tick={{
                fill: "#A1A1A1",
                fontSize: 10,
                fontFamily: "var(--font-geist-mono)",
              }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#111111",
                border: "1px solid #262626",
                borderRadius: 2,
                color: "#FFFFFF",
                fontSize: 12,
                fontFamily: "var(--font-geist-mono)",
                fontVariantNumeric: "tabular-nums",
              }}
              labelFormatter={(_, payload) =>
                payload[0]?.payload?.range ?? "Final P&L"
              }
              formatter={(value) => [Number(value ?? 0), "Paths"]}
            />
            <Bar dataKey="count" isAnimationActive={false}>
              {bins.map((bin) => (
                <Cell
                  key={`${bin.lower}-${bin.upper}`}
                  fill={bin.midpoint < 0 ? "#FF4D4D" : "#A1A1A1"}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap gap-4 text-xs text-muted" aria-label="Histogram legend">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 bg-danger" />
          Loss ranges
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 bg-[#A1A1A1]" />
          Break-even or gain ranges
        </span>
      </div>
    </div>
  );
});
