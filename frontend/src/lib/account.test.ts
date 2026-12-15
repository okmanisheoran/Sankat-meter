import { beforeEach, describe, expect, it } from "vitest";

import {
  clearStoredAccountId,
  getStoredAccountId,
  setStoredAccountId,
} from "./account";

const CURRENT_ACCOUNT_KEY = "sankat-meter-account-id";
const LEGACY_ACCOUNT_KEY = "risk-meter-account-id";
const storedValues = new Map<string, string>();
const localStorageMock: Storage = {
  get length() {
    return storedValues.size;
  },
  clear: () => storedValues.clear(),
  getItem: (key) => storedValues.get(key) ?? null,
  key: (index) => Array.from(storedValues.keys())[index] ?? null,
  removeItem: (key) => storedValues.delete(key),
  setItem: (key, value) => storedValues.set(key, String(value)),
};

Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: localStorageMock,
});

describe("saved account storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("reads account ids saved before the project rename", () => {
    window.localStorage.setItem(LEGACY_ACCOUNT_KEY, "42");

    expect(getStoredAccountId()).toBe("42");
  });

  it("prefers the current account key when both keys exist", () => {
    window.localStorage.setItem(LEGACY_ACCOUNT_KEY, "41");
    window.localStorage.setItem(CURRENT_ACCOUNT_KEY, "42");

    expect(getStoredAccountId()).toBe("42");
  });

  it("stores an account under the new key and removes the legacy key", () => {
    window.localStorage.setItem(LEGACY_ACCOUNT_KEY, "41");

    setStoredAccountId("42");

    expect(window.localStorage.getItem(CURRENT_ACCOUNT_KEY)).toBe("42");
    expect(window.localStorage.getItem(LEGACY_ACCOUNT_KEY)).toBeNull();
  });

  it("clears current and legacy account ids", () => {
    window.localStorage.setItem(CURRENT_ACCOUNT_KEY, "42");
    window.localStorage.setItem(LEGACY_ACCOUNT_KEY, "41");

    clearStoredAccountId();

    expect(getStoredAccountId()).toBeNull();
  });
});
