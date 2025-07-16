"use client";

import Cookies from "js-cookie";
import { useEffect, useSyncExternalStore } from "react";
import { readMe, type AccountUser } from "@/lib/api/account";
import { logout } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/http";

/* The signed-in person, read once from GET /users/me and shared by everything that shows them (the profile menu, the app's shell, Settings), so a saved name or avatar shows everywhere at once. With no `accessToken` cookie nobody is signed in and nothing is read. */

type State = { user: AccountUser | null; loading: boolean; error: ApiError | null };

let state: State = { user: null, loading: false, error: null };
let loaded = false;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const SERVER: State = { user: null, loading: true, error: null };

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

function load(): Promise<void> {
  if (inflight) return inflight;
  if (!Cookies.get("accessToken")) {
    loaded = true;
    set({ user: null, loading: false, error: null });
    return Promise.resolve();
  }
  set({ loading: true, error: null });
  inflight = readMe().then(
    (user) => {
      loaded = true;
      inflight = null;
      set({ user, loading: false, error: null });
    },
    (reason: unknown) => {
      loaded = true;
      inflight = null;
      set({ loading: false, error: reason instanceof ApiError ? reason : new ApiError(0, reason instanceof Error ? reason.message : "Could not load your account.") });
    },
  );
  return inflight;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/* Replaces the shown account at once, after a save the server answered, or optimistically before it does. */
export function setAccountUser(user: AccountUser | null) {
  set({ user });
}

export function refreshAccount() {
  return load();
}

/* Ends the session on the server, forgets the tokens, and goes to the sign-in page with a fresh page, so nothing of the account stays in memory. */
export async function signOut() {
  await logout();
  set({ user: null, error: null, loading: false });
  window.location.assign("/login");
}

export type UseAccount = {
  user: AccountUser | null;
  loading: boolean;
  error: ApiError | null;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

export function useAccount(): UseAccount {
  const current = useSyncExternalStore(subscribe, () => state, () => SERVER);
  useEffect(() => {
    if (!loaded) void load();
  }, []);
  return { ...current, loading: current.loading || !loaded, signOut, refresh: refreshAccount };
}
