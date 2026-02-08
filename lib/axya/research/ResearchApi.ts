"use client";

import { useSyncExternalStore } from "react";
import { apiFetch } from "@/lib/api/http";
import type { MessageRow } from "@/lib/api/messages";
import type { ResearchCeilings, SearchMode, Where } from "@/lib/axya/research/StoredBlocks";

/* The deep research routes (backend/src/ai/research/research.controller.ts), and the grounded answer's search state from this page's own stream. */

export type ResearchOptions = {
  plan: string;
  plan_name: string;
  ceilings: ResearchCeilings;
  messages: number;
  web: { available: boolean; provider: string | null; name: string | null; development: boolean; message: string | null };
  running: { chat_id: string; message_id: string } | null;
};

export type ResearchRow = MessageRow;

export const researchOptions = (signal?: AbortSignal) => apiFetch<ResearchOptions>("/ai/research", { signal });

/* A question becomes a plan; `regenerate_of` instead plans the question of a run that has ended again, stored beside that run as another version (no second question). */
export const proposeResearch = (chatId: string, body: ({ content: string; client_message_id?: string } | { regenerate_of: string }) & { provider?: string; model?: string }, live?: string | null) =>
  apiFetch<{ user_message: ResearchRow; assistant_message: ResearchRow }>(`/chats/${encodeURIComponent(chatId)}/research`, { method: "POST", body, query: { live: live ?? undefined } });

export const approveResearch = (chatId: string, messageId: string, steps?: { question: string; where: Where[] }[]) =>
  apiFetch<ResearchRow>(`/chats/${encodeURIComponent(chatId)}/research/${encodeURIComponent(messageId)}/approve`, { method: "POST", body: steps ? { sub_questions: steps } : {} });

export const cancelResearch = (chatId: string, messageId: string) => apiFetch<ResearchRow>(`/chats/${encodeURIComponent(chatId)}/research/${encodeURIComponent(messageId)}/cancel`, { method: "POST", body: {} });

export const stopResearch = (chatId: string, messageId: string, write: boolean) =>
  apiFetch<ResearchRow>(`/chats/${encodeURIComponent(chatId)}/research/${encodeURIComponent(messageId)}/stop`, { method: "POST", body: { write } });

export const readResearchRun = (chatId: string, messageId: string, signal?: AbortSignal) => apiFetch<ResearchRow>(`/chats/${encodeURIComponent(chatId)}/research/${encodeURIComponent(messageId)}`, { signal });

/* ---------- Small stores ---------- */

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

/* A grounded answer's search, from this page's own stream: searching (with the searches made), then done with what went wrong. Keyed by chat. */
export type SearchState = { state: "searching"; mode: SearchMode; queries: { papers: string | null; web: string | null } } | { state: "done"; mode: SearchMode; found: number; notices: string[] };
const searches = store<Record<string, SearchState | undefined>>({});

export function applySearchEvent(chatId: string, event: { type: string } & Record<string, unknown>) {
  if (event.type !== "search") return;
  searches.set({ ...searches.get(), [chatId]: event as unknown as SearchState });
}

export function clearSearch(chatId: string) {
  if (!searches.get()[chatId]) return;
  searches.set({ ...searches.get(), [chatId]: undefined });
}

export function useSearchState(chatId: string | null): SearchState | null {
  return useSyncExternalStore(searches.subscribe, () => (chatId ? (searches.get()[chatId] ?? null) : null), () => null);
}
