"use client";

import type { KeyboardEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclaimer } from "@/components/ui/disclaimer";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import type {
  AccountSummaryResponse,
  MarketSymbol,
} from "@/lib/api";
import { formatCurrency } from "@/lib/format";

export interface PositionSizeSuggestion {
  maximumQuantity: number;
  executableQuantity: number;
}

interface TradeTicketProps {
  account: AccountSummaryResponse | null;
  accountCurrency: string;
  accountLoading: boolean;
  accountError: string | null;
  onRetryAccount: () => void;
  symbolInput: string;
  symbol: string;
  suggestions: MarketSymbol[];
  searchLoading: boolean;
  searchError: string | null;
  showSuggestions: boolean;
  currentPrice: number | null;
  quoteLoading: boolean;
  quoteError: string | null;
  onSymbolInputChange: (value: string) => void;
  onSymbolKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onSelectSymbol: (value: string) => void;
  onShowSuggestions: () => void;
  side: "buy" | "sell";
  onSideChange: (side: "buy" | "sell") => void;
  quantity: string;
  onQuantityChange: (value: string) => void;
  horizonDays: number;
  onHorizonChange: (days: number) => void;
  stopLossEnabled: boolean;
  onStopLossEnabledChange: (enabled: boolean) => void;
  stopLossPercent: number;
  onStopLossPercentChange: (percent: number) => void;
  maxLossAmount: string;
  onMaxLossAmountChange: (value: string) => void;
  sizeSuggestion: PositionSizeSuggestion | null;
  sizeLoading: boolean;
  sizeError: string | null;
  onCalculateSuggestedQuantity: () => void;
  onUseSuggestedQuantity: () => void;
  orderValue: number | null;
  validationMessage: string | null;
  validationIsError: boolean;
  tradeMessage: string | null;
  canConfirm: boolean;
  onConfirm: () => void;
}

const HOLDING_PERIODS = [
  { label: "1 week", days: 5 },
  { label: "1 month", days: 21 },
  { label: "3 months", days: 63 },
  { label: "1 year", days: 252 },
] as const;

/** Render the search, sizing, and paper-order controls for one trade. */
export function TradeTicket({
  account,
  accountCurrency,
  accountLoading,
  accountError,
  onRetryAccount,
  symbolInput,
  symbol,
  suggestions,
  searchLoading,
  searchError,
  showSuggestions,
  currentPrice,
  quoteLoading,
  quoteError,
  onSymbolInputChange,
  onSymbolKeyDown,
  onSelectSymbol,
  onShowSuggestions,
  side,
  onSideChange,
  quantity,
  onQuantityChange,
  horizonDays,
  onHorizonChange,
  stopLossEnabled,
  onStopLossEnabledChange,
  stopLossPercent,
  onStopLossPercentChange,
  maxLossAmount,
  onMaxLossAmountChange,
  sizeSuggestion,
  sizeLoading,
  sizeError,
  onCalculateSuggestedQuantity,
  onUseSuggestedQuantity,
  orderValue,
  validationMessage,
  validationIsError,
  tradeMessage,
  canConfirm,
  onConfirm,
}: TradeTicketProps) {
  const suggestedQuantity = sizeSuggestion?.executableQuantity ?? 0;
  const selectedPosition = account?.positions.find(
    (position) => position.symbol === symbol,
  );

  return (
    <section aria-labelledby="trade-ticket-title" className="space-y-5">
      <Card className="space-y-6 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-muted">
              Order setup
            </p>
            <h2 id="trade-ticket-title" className="mt-1 text-xl font-semibold">
              Trade ticket
            </h2>
          </div>
          <Badge>Paper</Badge>
        </div>

        {accountLoading ? (
          <div className="space-y-2" aria-live="polite">
            <Skeleton label="Loading account cash" className="h-5 w-28" />
            <Skeleton label="Loading account cash" className="h-8 w-40" />
          </div>
        ) : accountError ? (
          <div role="alert" className="space-y-3">
            <p className="text-sm text-danger">{accountError}</p>
            <Button
              size="small"
              variant="secondary"
              onClick={onRetryAccount}
            >
              Retry account
            </Button>
          </div>
        ) : account ? (
          <div className="flex items-end justify-between gap-3 border-y border-border py-3">
            <div>
              <p className="text-xs text-muted">Available cash</p>
              <p className="numeric-display mt-1 text-lg">
                {formatCurrency(account.cash, accountCurrency)}
              </p>
            </div>
            <p className="numeric-display text-xs text-muted">
              Account {formatCurrency(account.total_value, accountCurrency)}
            </p>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="relative">
            <Input
              id="trade-symbol"
              label="Search symbol"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showSuggestions && suggestions.length > 0}
              aria-controls="symbol-suggestions"
              autoComplete="off"
              placeholder="Search a company or ticker"
              value={symbolInput}
              onChange={(event) =>
                onSymbolInputChange(event.currentTarget.value)
              }
              onFocus={onShowSuggestions}
              onKeyDown={onSymbolKeyDown}
              aria-describedby="symbol-hint"
            />
            {searchLoading ? (
              <span
                className="absolute right-3 top-10 text-xs text-muted"
                aria-live="polite"
              >
                Searching
              </span>
            ) : null}
            {showSuggestions && suggestions.length > 0 ? (
              <ul
                id="symbol-suggestions"
                role="listbox"
                className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-sm border border-border bg-surface-raised p-1"
              >
                {suggestions.map((match) => (
                  <li key={match.symbol}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={match.symbol === symbol}
                      onClick={() => onSelectSymbol(match.symbol)}
                      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-sm px-3 text-left hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground"
                    >
                      <span className="numeric-display text-sm">
                        {match.symbol}
                      </span>
                      <span className="truncate text-xs text-muted">
                        {match.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <p id="symbol-hint" className="text-xs text-muted">
            Indian NSE symbols use .NS, for example RELIANCE.NS.
          </p>
          {searchError ? (
            <p role="alert" className="text-xs text-danger">
              {searchError}
            </p>
          ) : null}
          {showSuggestions &&
          symbolInput.trim() &&
          !searchLoading &&
          !searchError &&
          suggestions.length === 0 &&
          symbolInput.trim().toUpperCase() !== symbol ? (
            <p role="status" className="text-xs text-muted">
              No matching symbols. Press Enter to try this ticker directly.
            </p>
          ) : null}
          {symbol ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="numeric-display font-medium">{symbol}</span>
              {quoteLoading ? (
                <span className="text-muted">Loading latest close…</span>
              ) : currentPrice !== null ? (
                <span className="numeric-display text-muted">
                  {formatCurrency(currentPrice, accountCurrency)} latest close
                </span>
              ) : null}
              {quoteError ? (
                <span role="alert" className="text-danger">
                  {quoteError}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Side</legend>
          <div className="grid grid-cols-2 rounded-sm border border-border p-1">
            {(["buy", "sell"] as const).map((tradeSide) => (
              <button
                key={tradeSide}
                type="button"
                aria-pressed={side === tradeSide}
                onClick={() => onSideChange(tradeSide)}
                className={`min-h-10 rounded-sm text-sm capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground ${
                  side === tradeSide
                    ? "bg-foreground text-background"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {tradeSide}
              </button>
            ))}
          </div>
        </fieldset>

        <Input
          id="trade-quantity"
          label="Quantity"
          type="number"
          min="0.0001"
          step="any"
          inputMode="decimal"
          value={quantity}
          onChange={(event) => onQuantityChange(event.currentTarget.value)}
        />

        <div className="space-y-2">
          <label
            htmlFor="holding-period"
            className="block text-sm font-medium"
          >
            Holding period
          </label>
          <select
            id="holding-period"
            value={horizonDays}
            onChange={(event) => onHorizonChange(Number(event.currentTarget.value))}
            className="numeric-display min-h-11 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {HOLDING_PERIODS.map((period) => (
              <option key={period.days} value={period.days}>
                {period.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="stop-loss-toggle"
              className="text-sm font-medium"
            >
              Apply a stop loss
            </label>
            <input
              id="stop-loss-toggle"
              type="checkbox"
              checked={stopLossEnabled}
              onChange={(event) =>
                onStopLossEnabledChange(event.currentTarget.checked)
              }
              className="size-4 accent-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            />
          </div>
          <label
            htmlFor="stop-loss-slider"
            className="flex items-center justify-between text-xs text-muted"
          >
            <span>Stop distance</span>
            <span className="numeric-display">
              {stopLossPercent}% below entry
            </span>
          </label>
          <input
            id="stop-loss-slider"
            type="range"
            min="1"
            max="50"
            step="1"
            value={stopLossPercent}
            onChange={(event) =>
              onStopLossPercentChange(Number(event.currentTarget.value))
            }
            className="h-2 w-full cursor-pointer accent-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          />
          <p className="text-xs leading-5 text-muted">
            {stopLossEnabled
              ? "The simulation assumes an exit at this level without gaps, fees, or slippage."
              : "The stop is excluded from risk results. The selected distance is still used by the position-size calculator."}
          </p>
        </div>

        <div className="space-y-3 border-t border-border pt-5">
          <div>
            <h3 className="text-sm font-medium">Max I can afford to lose</h3>
            <p className="mt-1 text-xs leading-5 text-muted">
              Position size assumes the selected stop distance and is capped by
              available cash or shares.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <Input
                id="max-loss-amount"
                label="Loss limit"
                hint={`Amount in ${accountCurrency}`}
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={maxLossAmount}
                onChange={(event) =>
                  onMaxLossAmountChange(event.currentTarget.value)
                }
                className="numeric-display"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={onCalculateSuggestedQuantity}
              disabled={
                sizeLoading ||
                accountLoading ||
                !account ||
                currentPrice === null
              }
              className="w-full sm:w-auto"
            >
              {sizeLoading ? "Calculating…" : "Suggest size"}
            </Button>
          </div>
          {sizeError ? (
            <p role="alert" className="text-xs text-danger">
              {sizeError}
            </p>
          ) : null}
          {sizeSuggestion ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-border p-3">
              <div>
                <p className="numeric-display text-sm">
                  {sizeSuggestion.maximumQuantity} units
                </p>
                <p className="mt-1 text-xs text-muted">
                  Risk-based maximum; executable quantity{" "}
                  {sizeSuggestion.executableQuantity}.
                </p>
              </div>
              <Button
                size="small"
                variant="secondary"
                disabled={suggestedQuantity < 1}
                onClick={onUseSuggestedQuantity}
              >
                Use suggested quantity
              </Button>
            </div>
          ) : null}
        </div>

        <div className="space-y-3 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="text-muted">Order value</span>
            <span className="numeric-display">
              {orderValue === null
                ? "—"
                : formatCurrency(orderValue, accountCurrency)}
            </span>
          </div>
          {account && side === "sell" ? (
            <div className="flex items-center justify-between gap-4 text-xs text-muted">
              <span>Shares available</span>
              <span className="numeric-display">
                {selectedPosition?.quantity ?? 0}
              </span>
            </div>
          ) : null}
          {tradeMessage ? (
            <p role="status" className="text-sm text-foreground">
              {tradeMessage}
            </p>
          ) : null}
          {validationMessage ? (
            <p
              role={validationIsError ? "alert" : "status"}
              aria-live={validationIsError ? "assertive" : "polite"}
              className={`text-xs leading-5 ${
                validationIsError ? "text-danger" : "text-muted"
              }`}
            >
              {validationMessage}
            </p>
          ) : null}
          <Button
            type="button"
            className="w-full"
            disabled={!canConfirm}
            onClick={onConfirm}
          >
            Confirm trade
          </Button>
        </div>
      </Card>
      <Disclaimer />
    </section>
  );
}
