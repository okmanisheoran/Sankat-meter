export interface TradeValidationInput {
  accountLoading: boolean;
  accountError: string | null;
  symbol: string;
  quoteLoading: boolean;
  quoteError: string | null;
  quantityIsValid: boolean;
  side: "buy" | "sell";
  quantity: number;
  accountCash: number | null;
  orderValue: number | null;
  availableShares: number;
  riskLoading: boolean;
  riskError: string | null;
  hasRisk: boolean;
}

/** Return the first plain-language reason a paper trade cannot be confirmed. */
export function getTradeValidationMessage({
  accountLoading,
  accountError,
  symbol,
  quoteLoading,
  quoteError,
  quantityIsValid,
  side,
  quantity,
  accountCash,
  orderValue,
  availableShares,
  riskLoading,
  riskError,
  hasRisk,
}: TradeValidationInput): string | null {
  if (accountLoading) {
    return "Loading your paper account.";
  }
  if (accountError) {
    return "The paper account is unavailable.";
  }
  if (!symbol) {
    return "Search for a symbol to begin.";
  }
  if (quoteLoading) {
    return "Loading the latest adjusted close.";
  }
  if (quoteError) {
    return quoteError;
  }
  if (!quantityIsValid) {
    return "Enter a quantity greater than zero.";
  }
  if (
    side === "buy" &&
    accountCash !== null &&
    orderValue !== null &&
    orderValue > accountCash
  ) {
    return "The order value is greater than available cash.";
  }
  if (side === "sell" && quantity > availableShares) {
    return `You can sell up to ${availableShares} shares of this symbol.`;
  }
  if (riskLoading) {
    return "Wait for the risk simulation to finish.";
  }
  if (riskError) {
    return riskError;
  }
  if (!hasRisk) {
    return "A risk simulation is required before confirming.";
  }
  return null;
}
