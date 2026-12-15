"use client";

import { memo, useId, useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { FanChartBand } from "@/lib/api";
import { formatCurrency } from "@/lib/format";

interface FanChartProps {
  bands: FanChartBand[];
  breakEvenValue: number;
  currency: string;
  actualValues?: number[];
  actualColor?: "#FFFFFF" | "#FF4D4D";
}

interface FanChartPoint {
  day: number;
  outerBase: number;
  outerRange: number;
  innerBase: number;
  innerRange: number;
  median: number;
  actual: number | null;
}

/** Render percentile bands, a median path, and the position break-even line. */
export const RiskFanChart = memo(function RiskFanChart({
  bands,
  breakEvenValue,
  currency,
  actualValues,
  actualColor = "#FFFFFF",
}: FanChartProps) {
  const summaryId = useId();
  const dayCount = bands.find((band) => band.percentile === 50)
    ?.position_values.length;
  const chartData = useMemo((): FanChartPoint[] => {
    const valueAt = (percentile: number, day: number): number =>
      bands.find((band) => band.percentile === percentile)?.position_values[day] ??
      0;
    return Array.from({ length: dayCount ?? 0 }, (_, day) => {
      const p5 = valueAt(5, day);
      const p25 = valueAt(25, day);
      const p50 = valueAt(50, day);
      const p75 = valueAt(75, day);
      const p95 = valueAt(95, day);
      return {
        day,
        outerBase: p5,
        outerRange: Math.max(0, p95 - p5),
        innerBase: p25,
        innerRange: Math.max(0, p75 - p25),
        median: p50,
        actual: actualValues?.[day] ?? null,
      };
    });
  }, [actualValues, bands, dayCount]);

  if (chartData.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted">
        Fan chart data is not available.
      </p>
    );
  }

  const finalPoint = chartData[chartData.length - 1];
  const actualFinal = actualValues?.[chartData.length - 1];
  const chartSummary = [
    `Fan chart across ${chartData.length - 1} trading days.`,
    `Final 5th percentile ${formatCurrency(finalPoint.outerBase, currency)}.`,
    `Final median ${formatCurrency(finalPoint.median, currency)}.`,
    `Final 95th percentile ${formatCurrency(finalPoint.outerBase + finalPoint.outerRange, currency)}.`,
    `Break-even value ${formatCurrency(breakEvenValue, currency)}.`,
    actualFinal === undefined
      ? ""
      : `Latest actual value ${formatCurrency(actualFinal, currency)}.`,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className="h-64 w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
      role="img"
      aria-label="Simulated position value fan chart"
      aria-describedby={summaryId}
      tabIndex={0}
    >
      <p id={summaryId} className="sr-only">
        {chartSummary}
      </p>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={chartData}
          margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
        >
          <CartesianGrid stroke="#262626" vertical={false} />
          <XAxis
            dataKey="day"
            tick={{
              fill: "#A1A1A1",
              fontSize: 10,
              fontFamily: "var(--font-geist-mono)",
            }}
            tickLine={false}
            axisLine={{ stroke: "#262626" }}
            minTickGap={24}
          />
          <YAxis
            width={64}
            tickFormatter={(value: number) => formatCurrency(value, currency)}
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
            labelFormatter={(day) => `Day ${String(day)}`}
            formatter={(value) =>
              formatCurrency(Number(value ?? 0), currency)
            }
          />
          <ReferenceLine
            y={breakEvenValue}
            stroke="#A1A1A1"
            strokeDasharray="4 4"
            label={{
              value: "Break-even",
              fill: "#A1A1A1",
              fontSize: 10,
              position: "insideTopRight",
            }}
          />
          <Area
            type="monotone"
            dataKey="outerBase"
            stackId="outer"
            stroke="none"
            fill="#000000"
            fillOpacity={0}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="outerRange"
            stackId="outer"
            stroke="none"
            fill="#262626"
            fillOpacity={0.75}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="innerBase"
            stackId="inner"
            stroke="none"
            fill="#000000"
            fillOpacity={0}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="innerRange"
            stackId="inner"
            stroke="none"
            fill="#A1A1A1"
            fillOpacity={0.35}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="median"
            stroke="#FFFFFF"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 3, fill: "#FFFFFF" }}
            isAnimationActive={false}
          />
          {actualValues ? (
            <Line
              type="monotone"
              dataKey="actual"
              name="Actual value"
              stroke={actualColor}
              strokeWidth={2}
              strokeDasharray="5 3"
              dot={false}
              connectNulls
              isAnimationActive={false}
            />
          ) : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
});
