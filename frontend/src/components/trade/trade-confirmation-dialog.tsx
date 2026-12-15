"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Disclaimer } from "@/components/ui/disclaimer";
import { TechnicalTerm } from "@/components/ui/technical-term";
import type { RiskSimulationResponse } from "@/lib/api";
import { formatCurrency, formatPercent } from "@/lib/format";

interface TradeConfirmationDialogProps {
  open: boolean;
  side: "buy" | "sell";
  quantity: string;
  symbol: string;
  orderValue: number | null;
  currency: string;
  risk: RiskSimulationResponse | null;
  highRiskAcknowledged: boolean;
  onHighRiskAcknowledgedChange: (acknowledged: boolean) => void;
  tradeSubmitting: boolean;
  tradeError: string | null;
  onClose: () => void;
  onSubmit: () => void;
}

/** Render a native modal review and enforce acknowledgement for scores above 75. */
export function TradeConfirmationDialog({
  open,
  side,
  quantity,
  symbol,
  orderValue,
  currency,
  risk,
  highRiskAcknowledged,
  onHighRiskAcknowledgedChange,
  tradeSubmitting,
  tradeError,
  onClose,
  onSubmit,
}: TradeConfirmationDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const highRisk = (risk?.score ?? 0) > 75;
  const positionValue = orderValue ?? 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="trade-confirmation-title"
      onClose={onClose}
      className="m-auto max-h-[90vh] w-[min(100%-2rem,34rem)] overflow-y-auto rounded-sm border border-border bg-background p-0 text-foreground backdrop:bg-black/80"
    >
      <div className="space-y-5 p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-muted">
              Paper order review
            </p>
            <h2
              id="trade-confirmation-title"
              className="mt-1 text-xl font-semibold"
            >
              Confirm this simulation trade
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close trade review"
            onClick={onClose}
            className="min-h-9 min-w-9 border border-border text-sm text-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            ×
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 border-y border-border py-4 text-sm">
          <div>
            <p className="text-xs text-muted">Order</p>
            <p className="numeric-display mt-1 capitalize">
              {side} {quantity} {symbol}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Order value</p>
            <p className="numeric-display mt-1">
              {formatCurrency(positionValue, currency)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Risk score</p>
            <p
              className={`numeric-display mt-1 ${
                highRisk ? "text-danger" : ""
              }`}
            >
              {risk?.score ?? "—"} / 100 · {risk?.label ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Confidence</p>
            <p className="mt-1">{risk?.confidence.badge ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted">
              <TechnicalTerm term="var">Value at Risk (95%)</TechnicalTerm>
            </p>
            <p className="numeric-display mt-1 text-danger">
              {risk
                ? `${formatCurrency(risk.value_at_risk * positionValue, currency)} (${formatPercent(risk.value_at_risk)})`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">
              <TechnicalTerm term="expectedShortfall">
                Expected shortfall
              </TechnicalTerm>
            </p>
            <p className="numeric-display mt-1 text-danger">
              {risk
                ? `${formatCurrency(risk.expected_shortfall * positionValue, currency)} (${formatPercent(risk.expected_shortfall)})`
                : "—"}
            </p>
          </div>
        </div>

        {highRisk ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-sm border border-danger/50 p-3 text-sm leading-5">
            <input
              type="checkbox"
              checked={highRiskAcknowledged}
              onChange={(event) =>
                onHighRiskAcknowledgedChange(event.currentTarget.checked)
              }
              className="mt-1 size-4 accent-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
            />
            <span>I understand this is a high-risk position.</span>
          </label>
        ) : null}

        {tradeError ? (
          <p role="alert" className="text-sm text-danger">
            {tradeError}
          </p>
        ) : null}
        <Disclaimer>{risk?.disclaimer}</Disclaimer>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={tradeSubmitting}
          >
            Go back
          </Button>
          <Button
            onClick={onSubmit}
            disabled={tradeSubmitting || (highRisk && !highRiskAcknowledged)}
          >
            {tradeSubmitting ? "Submitting…" : "Place paper trade"}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
