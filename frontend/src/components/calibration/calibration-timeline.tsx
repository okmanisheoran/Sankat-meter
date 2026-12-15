"use client";

import { memo, useId, useMemo } from "react";
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CalibrationForecast } from "@/lib/api";
import { formatPercent } from "@/lib/format";

interface CalibrationTimelineProps {
  forecasts: CalibrationForecast[];
}

interface TimelinePoint extends CalibrationForecast {
  dateIndex: number;
  varThreshold: number;
}

/** Plot realized returns against each date's walk-forward VaR threshold. */
export const CalibrationTimeline = memo(function CalibrationTimeline({
  forecasts,
}: CalibrationTimelineProps) {
  const summaryId = useId();
  const data = useMemo(
    (): TimelinePoint[] =>
      forecasts.map((forecast, dateIndex) => ({
        ...forecast,
        dateIndex,
        varThreshold: -forecast.value_at_risk,
      })),
    [forecasts],
  );
  const dateAt = (index: number): string =>
    forecasts[Math.round(index)]?.forecast_date ?? "";

  if (!data.length) {
    return (
      <p className="py-10 text-center text-sm text-muted">
        No dated forecasts are available for this range.
      </p>
    );
  }

  const breachCount = forecasts.filter((forecast) => forecast.breach).length;
  const summary = `${forecasts.length} forecasts, ${breachCount} breaches, observed breach rate ${formatPercent(breachCount / forecasts.length)}. Each forecast threshold was based on data available before its forecast date.`;

  return (
    <div
      className="h-72 w-full rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
      role="img"
      aria-label="Walk-forward forecast timeline"
      aria-describedby={summaryId}
      tabIndex={0}
    >
      <p id={summaryId} className="sr-only">
        {summary}
      </p>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 12, right: 12, bottom: 4, left: 0 }}
        >
          <CartesianGrid stroke="#262626" vertical={false} />
          <XAxis
            type="number"
            dataKey="dateIndex"
            domain={[0, Math.max(data.length - 1, 1)]}
            tickFormatter={dateAt}
            tick={{
              fill: "#A1A1A1",
              fontSize: 10,
              fontFamily: "var(--font-geist-mono)",
            }}
            tickLine={false}
            axisLine={{ stroke: "#262626" }}
            minTickGap={32}
          />
          <YAxis
            tickFormatter={formatPercent}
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
            }}
            labelFormatter={(value) => dateAt(Number(value))}
            formatter={(value, name) => [
              formatPercent(Number(value ?? 0)),
              name === "actual_return" ? "Realized return" : "95% VaR threshold",
            ]}
          />
          <ReferenceLine
            y={0}
            stroke="#262626"
            strokeDasharray="3 3"
          />
          <Line
            type="monotone"
            dataKey="varThreshold"
            name="95% VaR threshold"
            stroke="#A1A1A1"
            strokeDasharray="5 4"
            dot={false}
            isAnimationActive={false}
          />
          <Scatter
            data={data.filter((forecast) => !forecast.breach)}
            dataKey="actual_return"
            name="Realized return"
            fill="#FFFFFF"
            fillOpacity={0.75}
          />
          <Scatter
            data={data.filter((forecast) => forecast.breach)}
            dataKey="actual_return"
            name="VaR breach"
            fill="#FF4D4D"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
});
