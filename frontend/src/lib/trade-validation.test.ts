import { describe, expect, it } from "vitest";

import {
  getTradeValidationMessage,
  type TradeValidationInput,
} from "./trade-validation";

const validTrade: TradeValidationInput = {
  accountLoading: false,
  accountError: null,
  symbol: "AAPL",
  quoteLoading: false,
  quoteError: null,
  quantityIsValid: true,
  side: "buy",
  quantity: 2,
  accountCash: 1_000,
  orderValue: 200,
  availableShares: 0,
  riskLoading: false,
  riskError: null,
  hasRisk: true,
};

describe("trade confirmation validation", () => {
  it("returns no message for a valid trade", () => {
    expect(getTradeValidationMessage(validTrade)).toBeNull();
  });

  it.each([
    [{ accountLoading: true }, "Loading your paper account."],
    [{ symbol: "" }, "Search for a symbol to begin."],
    [{ quantityIsValid: false }, "Enter a quantity greater than zero."],
    [
      { orderValue: 1_001 },
      "The order value is greater than available cash.",
    ],
    [
      { side: "sell", quantity: 3, availableShares: 2 },
      "You can sell up to 2 shares of this symbol.",
    ],
    [{ riskLoading: true }, "Wait for the risk simulation to finish."],
    [
      { riskError: "Risk service unavailable." },
      "Risk service unavailable.",
    ],
    [
      { hasRisk: false },
      "A risk simulation is required before confirming.",
    ],
  ] satisfies Array<[Partial<TradeValidationInput>, string]>)(
    "blocks invalid input with a clear message",
    (overrides, expected) => {
      expect(
        getTradeValidationMessage({ ...validTrade, ...overrides }),
      ).toBe(expected);
    },
  );
});
