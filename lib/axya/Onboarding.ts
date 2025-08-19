"use client";

import { useSyncExternalStore } from "react";

/* Port of Axya's hooks/useOnboarding.ts: whether an account has finished or skipped the welcome flow, kept in localStorage under the product's key, `axya_onboarding_completed` (the signed-in app passes no account, so the flag keeps its old meaning: once per browser, and the pre-rename `axeom_onboarding_completed` still counts), or with an account appended so two sample people on one browser are remembered apart. Storage can be missing or refuse access (a private window, blocked site data), so every access is guarded and a module-memory copy answers instead. Read through useSyncExternalStore with a server snapshot of true, so the flow never opens before the browser has read storage. The host still decides when the flow opens. */

const BASE_KEY = "axya_onboarding_completed";
const keyFor = (account: string | null) => (account ? `${BASE_KEY}:${account}` : BASE_KEY);

/* What this tab has written or read, for when storage is unavailable. */
const memory = new Map<string, boolean>();
const listeners = new Set<() => void>();

/* The key the flag had before the rename to Axya, read so people who finished onboarding then do not see it again. */
const LEGACY_KEY = "axeom_onboarding_completed";

function readStored(key: string): boolean {
  try {
    const value = window.localStorage.getItem(key) ?? (key === BASE_KEY ? window.localStorage.getItem(LEGACY_KEY) : null);
    if (value !== null) return value === "true";
  } catch {
    /* Storage is unavailable; memory answers. */
  }
  return memory.get(key) ?? false;
}

function writeStored(key: string, done: boolean) {
  memory.set(key, done);
  try {
    if (done) window.localStorage.setItem(key, "true");
    else window.localStorage.removeItem(key);
  } catch {
    /* Kept in memory only. */
  }
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key === null || event.key.startsWith(BASE_KEY)) listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/* True once the account has finished or skipped onboarding; true on the server and before hydration. */
export function useAxyaOnboardingDone(account: string | null): boolean {
  const key = keyFor(account);
  return useSyncExternalStore(subscribe, () => readStored(key), () => true);
}

/* Records that the account finished, skipped, or closed onboarding. */
export function finishAxyaOnboarding(account: string | null) {
  writeStored(keyFor(account), true);
}
