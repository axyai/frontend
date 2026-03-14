"use client";

import { useEffect, useSyncExternalStore } from "react";
import { readCardsDue } from "@/lib/api/cards";

/* How many of the person's flashcards are due now (GET /cards/due), for the count beside Cards in the sidebar. Read once a session, again when the window comes back into focus and every five minutes (cards fall due as time passes, with no event to say so), and at once after a card is saved, rated, or deleted (refreshCardsDue). A failed read keeps what was shown, or shows nothing. */

let due: number | null = null;
let started = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function refreshCardsDue() {
  started = true;
  return readCardsDue().then(
    (read) => {
      due = read.due;
      listeners.forEach((listener) => listener());
    },
    () => undefined,
  );
}

/* The count, or null before it is known; `enabled` is whether the page is signed in, so a signed-out page never asks. */
export function useCardsDue(enabled = true): number | null {
  useEffect(() => {
    if (!enabled) return;
    if (!started) void refreshCardsDue();
    const onFocus = () => void refreshCardsDue();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => void refreshCardsDue(), 5 * 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [enabled]);
  return useSyncExternalStore(subscribe, () => due, () => null);
}
