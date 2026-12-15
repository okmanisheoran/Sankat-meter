"use client";

import { memo } from "react";
import { formatNumber } from "@/lib/format";

interface CorrelationHeatmapProps {
  symbols: string[];
  matrix: number[][];
}

/** Render the portfolio correlation matrix with stronger correlations darker. */
export const CorrelationHeatmap = memo(function CorrelationHeatmap({
  symbols,
  matrix,
}: CorrelationHeatmapProps) {
  if (symbols.length === 0 || matrix.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted">
        Correlation data is not available.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1 text-center text-xs">
        <caption className="sr-only">
          Correlation between portfolio holdings; darker cells indicate higher
          correlation.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="p-2 text-left font-normal text-muted">
              Asset
            </th>
            {symbols.map((symbol) => (
              <th
                key={symbol}
                scope="col"
                className="numeric-display min-w-14 p-2 font-normal text-muted"
              >
                {symbol}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {symbols.map((rowSymbol, rowIndex) => (
            <tr key={rowSymbol}>
              <th
                scope="row"
                className="numeric-display whitespace-nowrap p-2 text-left font-normal text-muted"
              >
                {rowSymbol}
              </th>
              {symbols.map((columnSymbol, columnIndex) => {
                const correlation = matrix[rowIndex]?.[columnIndex] ?? 0;
                const gray = Math.round(((1 - correlation) / 2) * 255);
                const foreground = gray > 145 ? "#000000" : "#FFFFFF";
                return (
                  <td
                    key={columnSymbol}
                    className="numeric-display rounded-sm p-2"
                    style={{
                      backgroundColor: `rgb(${gray}, ${gray}, ${gray})`,
                      color: foreground,
                    }}
                    aria-label={`${rowSymbol} and ${columnSymbol}: ${formatNumber(correlation, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  >
                    {formatNumber(correlation, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
