import { describe, expect, it } from "vitest";

import {
  formatCurrency,
  formatNumber,
  formatPercent,
  formatThousands,
} from "./format";

describe("number formatting", () => {
  it("uses locale grouping and the requested decimal precision", () => {
    expect(formatNumber(1234567.891, { maximumFractionDigits: 2 })).toBe(
      new Intl.NumberFormat(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(1234567.891),
    );
    expect(formatThousands(1234567.89)).toBe(
      new Intl.NumberFormat(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(1234567.89),
    );
  });

  it("formats currency and decimal fractions as percentages", () => {
    expect(formatCurrency(1234.5, "USD")).toBe(
      new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(1234.5),
    );
    expect(formatPercent(0.125)).toBe(
      new Intl.NumberFormat(undefined, {
        style: "percent",
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(0.125),
    );
  });

  it("renders a dash for non-finite values", () => {
    expect(formatNumber(Number.NaN)).toBe("—");
    expect(formatCurrency(Number.POSITIVE_INFINITY, "USD")).toBe("—");
    expect(formatPercent(Number.NEGATIVE_INFINITY)).toBe("—");
  });
});
