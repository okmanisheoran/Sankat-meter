"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { RiskMeterPanel } from "@/components/risk-meter/risk-meter-panel";
import { TradeConfirmationDialog } from "@/components/trade/trade-confirmation-dialog";
import {
  TradeTicket,
  type PositionSizeSuggestion,
} from "@/components/trade/trade-ticket";
import {
  ApiError,
  calculatePositionSize,
  createAccount,
  createTrade,
  getAccount,
  getPriceHistory,
  searchMarketSymbols,
  simulateRisk,
  type AccountSummaryResponse,
  type MarketSymbol,
  type RiskMethod,
  type RiskSimulationResponse,
} from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { getTradeValidationMessage } from "@/lib/trade-validation";
import {
  clearStoredAccountId,
  getStoredAccountId,
  setStoredAccountId,
} from "@/lib/account";

interface AccountLoadState {
  key: number;
  account: AccountSummaryResponse | null;
  error: string | null;
}

interface QuoteState {
  symbol: string;
  price: number | null;
  error: string | null;
}

interface RiskSimulationState {
  key: string;
  loading: boolean;
  result: RiskSimulationResponse | null;
  error: string | null;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

async function loadOrCreateAccount(): Promise<AccountSummaryResponse> {
  const storedId = getStoredAccountId();
  const parsedId = storedId ? Number(storedId) : Number.NaN;
  if (Number.isSafeInteger(parsedId) && parsedId > 0) {
    try {
      const account = await getAccount(parsedId);
      setStoredAccountId(String(parsedId));
      return account;
    } catch (error: unknown) {
      if (!(error instanceof ApiError) || error.status !== 404) {
        throw error;
      }
      clearStoredAccountId();
    }
  }

  const created = await createAccount({
    base_currency: "USD",
    starting_cash: 100_000,
  });
  setStoredAccountId(String(created.account_id));
  return getAccount(created.account_id);
}

/** Render the paper-trade ticket and its live, educational risk preview. */
export default function TradePage() {
  const [accountState, setAccountState] = useState<AccountLoadState | null>(null);
  const [accountReload, setAccountReload] = useState(0);
  const accountPromise = useRef<Promise<AccountSummaryResponse> | null>(null);

  const [symbolInput, setSymbolInput] = useState("");
  const [symbol, setSymbol] = useState("");
  const [suggestions, setSuggestions] = useState<MarketSymbol[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [quoteState, setQuoteState] = useState<QuoteState | null>(null);

  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [quantity, setQuantity] = useState("1");
  const [horizonDays, setHorizonDays] = useState(21);
  const [stopLossEnabled, setStopLossEnabled] = useState(false);
  const [stopLossPercent, setStopLossPercent] = useState(10);
  const [maxLossAmount, setMaxLossAmount] = useState("2000");
  const [sizeSuggestion, setSizeSuggestion] =
    useState<PositionSizeSuggestion | null>(null);
  const [sizeLoading, setSizeLoading] = useState(false);
  const [sizeError, setSizeError] = useState<string | null>(null);
  const [riskMethod, setRiskMethod] = useState<RiskMethod>("gbm");
  const [riskState, setRiskState] = useState<RiskSimulationState | null>(null);
  const [riskRetry, setRiskRetry] = useState(0);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [highRiskAcknowledged, setHighRiskAcknowledged] = useState(false);
  const [tradeSubmitting, setTradeSubmitting] = useState(false);
  const [tradeError, setTradeError] = useState<string | null>(null);
  const [tradeMessage, setTradeMessage] = useState<string | null>(null);

  const accountLoading = accountState?.key !== accountReload;
  const account = accountLoading ? null : (accountState?.account ?? null);
  const accountError = accountLoading ? null : (accountState?.error ?? null);
  const accountCurrency = account?.base_currency ?? "USD";
  const retryRisk = useCallback(
    () => setRiskRetry((value) => value + 1),
    [],
  );
  const currentQuote = quoteState?.symbol === symbol ? quoteState : null;
  const currentPrice = currentQuote?.price ?? null;
  const quoteError = currentQuote?.error ?? null;
  const quoteLoading = Boolean(symbol) && currentQuote === null;
  const parsedQuantity = Number(quantity);
  const validQuantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0;
  const quotedSymbol =
    currentQuote?.price !== null && currentQuote?.price !== undefined
      ? symbol
      : null;
  const orderValue =
    currentPrice !== null && validQuantity
      ? currentPrice * parsedQuantity
      : null;
  const positionValue = orderValue ?? 0;
  const simulationKey = JSON.stringify({
    symbol,
    quantity: parsedQuantity,
    horizonDays,
    stopLossEnabled,
    stopLossPercent,
    riskMethod,
    riskRetry,
    currentPrice,
  });
  const riskInputsReady =
    Boolean(symbol) &&
    quotedSymbol === symbol &&
    currentPrice !== null &&
    validQuantity;
  const currentRiskState =
    riskState?.key === simulationKey ? riskState : null;
  const risk = currentRiskState?.result ?? null;
  const riskLoading =
    riskInputsReady &&
    (currentRiskState === null || currentRiskState.loading);
  const riskError = currentRiskState?.error ?? null;
  const selectedPosition = account?.positions.find(
    (position) => position.symbol === symbol,
  );

  useEffect(() => {
    let active = true;
    if (!accountPromise.current) {
      accountPromise.current = loadOrCreateAccount();
    }
    void accountPromise.current
      .then((loadedAccount) => {
        if (active) {
          setAccountState({
            key: accountReload,
            account: loadedAccount,
            error: null,
          });
        }
      })
      .catch((error: unknown) => {
        accountPromise.current = null;
        if (active) {
          setAccountState({
            key: accountReload,
            account: null,
            error: errorMessage(error),
          });
        }
      });

    return () => {
      active = false;
    };
  }, [accountReload]);

  useEffect(() => {
    const query = symbolInput.trim().toUpperCase();
    if (!query || query === symbol) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      setSearchLoading(true);
      setSearchError(null);
      void searchMarketSymbols(query, controller.signal)
        .then((matches) => {
          setSuggestions(matches);
          setShowSuggestions(true);
        })
        .catch((error: unknown) => {
          if (!isAbortError(error)) {
            setSearchError(errorMessage(error));
            setSuggestions([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearchLoading(false);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [symbolInput, symbol]);

  useEffect(() => {
    if (!symbol) {
      return;
    }

    const controller = new AbortController();
    void getPriceHistory(symbol, "3y", controller.signal)
      .then((history) => {
        const latestPrice = history.closes[history.closes.length - 1];
        if (latestPrice === undefined || !Number.isFinite(latestPrice)) {
          throw new Error(`No latest closing price is available for ${symbol}.`);
        }
        setQuoteState({ symbol, price: latestPrice, error: null });
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) {
          setQuoteState({ symbol, price: null, error: errorMessage(error) });
        }
      });

    return () => controller.abort();
  }, [symbol]);

  useEffect(() => {
    if (!riskInputsReady) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      setRiskState({
        key: simulationKey,
        loading: true,
        result: null,
        error: null,
      });
      void simulateRisk(
        {
          symbol,
          quantity: parsedQuantity,
          horizon_days: horizonDays,
          n_paths: 10_000,
          method: riskMethod,
          stop_loss_pct: stopLossEnabled ? stopLossPercent / 100 : null,
        },
        controller.signal,
      )
        .then((result) =>
          setRiskState({
            key: simulationKey,
            loading: false,
            result,
            error: null,
          }),
        )
        .catch((error: unknown) => {
          if (!isAbortError(error)) {
            setRiskState({
              key: simulationKey,
              loading: false,
              result: null,
              error: errorMessage(error),
            });
          }
        });
    }, 400);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [
    riskInputsReady,
    simulationKey,
    symbol,
    parsedQuantity,
    horizonDays,
    stopLossEnabled,
    stopLossPercent,
    riskMethod,
  ]);

  const selectSymbol = useCallback((value: string) => {
    const normalized = value.trim().toUpperCase();
    setSymbolInput(normalized);
    setSymbol(normalized);
    setSuggestions([]);
    setShowSuggestions(false);
    setSearchError(null);
    setSearchLoading(false);
    setSizeSuggestion(null);
    setTradeMessage(null);
  }, []);

  const handleSymbolInputChange = (value: string) => {
    setSymbolInput(value);
    setShowSuggestions(true);
    setSuggestions([]);
    setSearchError(null);
    setSearchLoading(Boolean(value.trim()));
    setSizeSuggestion(null);
  };

  const handleSymbolKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      selectSymbol(suggestions[0]?.symbol ?? symbolInput);
    } else if (event.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  const calculateSuggestedQuantity = async () => {
    if (!account || currentPrice === null) {
      setSizeError("Choose a symbol and wait for its latest price first.");
      return;
    }
    const lossBudget = Number(maxLossAmount);
    if (
      !Number.isFinite(lossBudget) ||
      lossBudget <= 0 ||
      lossBudget > account.total_value
    ) {
      setSizeError(
        "Enter a loss limit greater than zero and no more than account value.",
      );
      return;
    }

    setSizeLoading(true);
    setSizeError(null);
    setSizeSuggestion(null);
    try {
      const result = await calculatePositionSize({
        account_value: account.total_value,
        max_loss_pct: lossBudget / account.total_value,
        stop_loss_pct: stopLossPercent / 100,
        current_price: currentPrice,
      });
      const cashLimit =
        side === "buy"
          ? Math.floor(account.cash / currentPrice)
          : Math.floor(selectedPosition?.quantity ?? 0);
      setSizeSuggestion({
        maximumQuantity: result.maximum_quantity,
        executableQuantity: Math.min(result.maximum_quantity, cashLimit),
      });
    } catch (error: unknown) {
      setSizeError(errorMessage(error));
    } finally {
      setSizeLoading(false);
    }
  };

  const submitTrade = async () => {
    if (!account || !validQuantity || !risk) {
      setTradeError("Wait for a complete risk simulation before confirming.");
      return;
    }
    setTradeSubmitting(true);
    setTradeError(null);
    try {
      const result = await createTrade({
        account_id: account.account_id,
        symbol,
        side,
        quantity: parsedQuantity,
        snapshot_id: risk.snapshot_id,
      });
      setTradeMessage(
        `${result.side === "buy" ? "Bought" : "Sold"} ${result.quantity} ${result.symbol} at ${formatCurrency(result.price, accountCurrency)}.`,
      );
      setDialogOpen(false);
      setSizeSuggestion(null);
      try {
        const updatedAccount = await getAccount(account.account_id);
        setAccountState({
          key: accountReload,
          account: updatedAccount,
          error: null,
        });
      } catch (error: unknown) {
        setAccountState({
          key: accountReload,
          account,
          error: `Paper trade completed, but the account summary could not refresh: ${errorMessage(error)}`,
        });
      }
    } catch (error: unknown) {
      setTradeError(errorMessage(error));
    } finally {
      setTradeSubmitting(false);
    }
  };

  const validationMessage = useMemo(
    () =>
      getTradeValidationMessage({
        accountLoading,
        accountError,
        symbol,
        quoteLoading,
        quoteError,
        quantityIsValid: validQuantity,
        side,
        quantity: parsedQuantity,
        accountCash: account?.cash ?? null,
        orderValue,
        availableShares: selectedPosition?.quantity ?? 0,
        riskLoading,
        riskError,
        hasRisk: Boolean(risk),
      }),
    [
      accountLoading,
      accountError,
      symbol,
      quoteLoading,
      quoteError,
      validQuantity,
      side,
      parsedQuantity,
      account?.cash,
      orderValue,
      selectedPosition?.quantity,
      riskLoading,
      riskError,
      risk,
    ],
  );

  const validationIsError = Boolean(
    accountError ||
      quoteError ||
      riskError ||
      validationMessage?.includes("greater than") ||
      validationMessage?.includes("sell up to"),
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
      <header className="mb-8 max-w-3xl">
        <p className="text-xs uppercase tracking-[0.14em] text-muted">
          Virtual money · educational simulation
        </p>
        <h1 className="mt-3 text-3xl font-semibold sm:text-4xl">
          Trade with the risk in view.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
          Build a paper order, explore a range of simulated outcomes, and
          review uncertainty before you confirm.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(18rem,0.82fr)_minmax(0,1.35fr)] lg:gap-8">
        <TradeTicket
          account={account}
          accountCurrency={accountCurrency}
          accountLoading={accountLoading}
          accountError={accountError}
          onRetryAccount={() => {
            accountPromise.current = null;
            setAccountReload((value) => value + 1);
          }}
          symbolInput={symbolInput}
          symbol={symbol}
          suggestions={suggestions}
          searchLoading={searchLoading}
          searchError={searchError}
          showSuggestions={showSuggestions}
          currentPrice={currentPrice}
          quoteLoading={quoteLoading}
          quoteError={quoteError}
          onSymbolInputChange={handleSymbolInputChange}
          onSymbolKeyDown={handleSymbolKeyDown}
          onSelectSymbol={selectSymbol}
          onShowSuggestions={() => setShowSuggestions(true)}
          side={side}
          onSideChange={(value) => {
            setSide(value);
            setSizeSuggestion(null);
          }}
          quantity={quantity}
          onQuantityChange={(value) => {
            setQuantity(value);
            setSizeSuggestion(null);
          }}
          horizonDays={horizonDays}
          onHorizonChange={setHorizonDays}
          stopLossEnabled={stopLossEnabled}
          onStopLossEnabledChange={setStopLossEnabled}
          stopLossPercent={stopLossPercent}
          onStopLossPercentChange={(value) => {
            setStopLossPercent(value);
            setSizeSuggestion(null);
          }}
          maxLossAmount={maxLossAmount}
          onMaxLossAmountChange={(value) => {
            setMaxLossAmount(value);
            setSizeSuggestion(null);
          }}
          sizeSuggestion={sizeSuggestion}
          sizeLoading={sizeLoading}
          sizeError={sizeError}
          onCalculateSuggestedQuantity={() =>
            void calculateSuggestedQuantity()
          }
          onUseSuggestedQuantity={() => {
            setQuantity(String(sizeSuggestion?.executableQuantity ?? 0));
            setSizeSuggestion(null);
          }}
          orderValue={orderValue}
          validationMessage={validationMessage}
          validationIsError={validationIsError}
          tradeMessage={tradeMessage}
          canConfirm={validationMessage === null}
          onConfirm={() => {
            setHighRiskAcknowledged(false);
            setTradeError(null);
            setDialogOpen(true);
          }}
        />

        <section aria-label="Trade risk results" className="min-w-0">
          <RiskMeterPanel
            risk={risk}
            isLoading={riskLoading}
            error={riskError}
            positionValue={positionValue}
            currency={accountCurrency}
            method={riskMethod}
            onMethodChange={setRiskMethod}
            onRetry={retryRisk}
          />
        </section>
      </div>

      <TradeConfirmationDialog
        open={dialogOpen}
        side={side}
        quantity={quantity}
        symbol={symbol}
        orderValue={orderValue}
        currency={accountCurrency}
        risk={risk}
        highRiskAcknowledged={highRiskAcknowledged}
        onHighRiskAcknowledgedChange={setHighRiskAcknowledged}
        tradeSubmitting={tradeSubmitting}
        tradeError={tradeError}
        onClose={() => setDialogOpen(false)}
        onSubmit={() => void submitTrade()}
      />
    </div>
  );
}
