"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { LiveConnection } from "@/lib/axya/live/LiveConnection";

/* A research run's report as it is written, from the chat's live connection (`research.text`, backend/src/ai/research/research.service.ts). No route imports here, so its test runs without the app. */

function store<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/* A run's report as it is written: `research.text` events with the offset each piece starts at. A piece that does not join what is held is dropped; the next stored copy of the run fills the gap. */
const texts = store<Record<string, string>>({});

export function applyResearchText(event: { type: string } & Record<string, unknown>) {
  if (event.type !== "research.text" || typeof event.message_id !== "string" || typeof event.delta !== "string") return;
  const offset = Number(event.offset);
  const held = texts.get()[event.message_id] ?? "";
  if (!Number.isFinite(offset) || offset > held.length) return;
  texts.set({ ...texts.get(), [event.message_id]: held.slice(0, offset) + event.delta });
}

/* The stored text is the base; a live piece that starts inside it extends it. */
export function seedResearchText(messageId: string, stored: string) {
  const held = texts.get()[messageId] ?? "";
  if (stored.length > held.length) texts.set({ ...texts.get(), [messageId]: stored });
}

/* What is held for a run, for tests and for a frame's first draw. */
export const heldResearchText = (messageId: string) => texts.get()[messageId] ?? null;

export function useResearchText(messageId: string | null): string | null {
  return useSyncExternalStore(texts.subscribe, () => (messageId ? (texts.get()[messageId] ?? null) : null), () => null);
}

/* Listens to the chat's live connection for report text. */
export function useResearchLive(connection: LiveConnection | null) {
  useEffect(() => {
    if (!connection) return;
    return connection.on((event) => applyResearchText(event));
  }, [connection]);
}
