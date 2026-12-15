export interface NumberFormatOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

/** Format a finite number with locale grouping and optional decimal precision. */
export function formatNumber(
  value: number,
  options: NumberFormatOptions = {},
): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: options.minimumFractionDigits ?? 0,
    maximumFractionDigits: options.maximumFractionDigits ?? 2,
  }).format(value);
}

/** Format a finite amount using an ISO currency code and locale separators. */
export function formatCurrency(
  value: number,
  currency: string,
  maximumFractionDigits = 2,
): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: Math.min(2, maximumFractionDigits),
    maximumFractionDigits,
  }).format(value);
}

/** Format a decimal fraction as a percentage using locale separators. */
export function formatPercent(
  value: number,
  maximumFractionDigits = 1,
): string {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "percent",
    minimumFractionDigits: maximumFractionDigits,
    maximumFractionDigits,
  }).format(value);
}

/** Format a count with thousands separators and no decimal places. */
export function formatThousands(value: number): string {
  return formatNumber(value, { maximumFractionDigits: 0 });
}
