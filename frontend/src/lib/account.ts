"use client";

import { useSyncExternalStore } from "react";

const ACCOUNT_STORAGE_KEY = "sankat-meter-account-id";
const LEGACY_ACCOUNT_STORAGE_KEY = "risk-meter-account-id";
const SERVER_ACCOUNT_SENTINEL = "__account_id_not_hydrated__";

function subscribeToStorage(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

/** Read the new or legacy saved account id without changing storage during render. */
export function getStoredAccountId(): string | null {
  return (
    window.localStorage.getItem(ACCOUNT_STORAGE_KEY) ??
    window.localStorage.getItem(LEGACY_ACCOUNT_STORAGE_KEY)
  );
}

/** Save an account id using the current Sankat Meter storage key. */
export function setStoredAccountId(accountId: string): void {
  window.localStorage.setItem(ACCOUNT_STORAGE_KEY, accountId);
  window.localStorage.removeItem(LEGACY_ACCOUNT_STORAGE_KEY);
}

/** Remove saved account ids from both current and legacy storage keys. */
export function clearStoredAccountId(): void {
  window.localStorage.removeItem(ACCOUNT_STORAGE_KEY);
  window.localStorage.removeItem(LEGACY_ACCOUNT_STORAGE_KEY);
}

function getServerAccountId(): string {
  return SERVER_ACCOUNT_SENTINEL;
}

/** Read the saved account id without causing server/client hydration mismatch. */
export function useStoredAccountId(): number | null | undefined {
  const storedId = useSyncExternalStore(
    subscribeToStorage,
    getStoredAccountId,
    getServerAccountId,
  );
  if (storedId === SERVER_ACCOUNT_SENTINEL) return undefined;
  const parsedId = storedId ? Number(storedId) : Number.NaN;
  return Number.isSafeInteger(parsedId) && parsedId > 0 ? parsedId : null;
}
