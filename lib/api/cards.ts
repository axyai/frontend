import { apiFetch as request } from "@/lib/api/http";

/* The backend's flashcards (backend/src/cards): a person's own cards, saved from a chat's `cards` artifact or written by hand, and reviewed one at a time under FSRS-6, which brings each back when it is about to be forgotten. Someone else's card answers 404, as a missing one does. */

export type CardPhase = "new" | "learning" | "review" | "relearning";
export type CardRating = 1 | 2 | 3 | 4;

export type CardRow = { id: string; front: string; back: string; chat_id: string | null; created_at: string; due: string; phase: CardPhase; reps: number; lapses: number };

/* A due card in a review round, with when each rating would bring it back ("10 min", "3 d"). */
export type ReviewCardRow = CardRow & { next: Record<CardRating, string> };

export const listCardRows = (signal?: AbortSignal) => request<{ cards: CardRow[]; due: number }>("/cards", { signal });
export const readCardsDue = (signal?: AbortSignal) => request<{ due: number; next_due: string | null }>("/cards/due", { signal });
export const reviewRound = (signal?: AbortSignal) => request<{ cards: ReviewCardRow[]; due: number; total: number }>("/cards/review", { signal });
export const saveCardRows = (cards: { front: string; back: string }[], chatId?: string | null) => request<{ cards: CardRow[] }>("/cards", { method: "POST", body: { cards, ...(chatId ? { chat_id: chatId } : {}) } });
export const editCardRow = (id: string, patch: { front?: string; back?: string }) => request<CardRow>(`/cards/${encodeURIComponent(id)}`, { method: "PATCH", body: patch });
export const deleteCardRow = (id: string) => request<{ deleted: true }>(`/cards/${encodeURIComponent(id)}`, { method: "DELETE" });
export const rateCardRow = (id: string, rating: CardRating) => request<CardRow>(`/cards/${encodeURIComponent(id)}/review`, { method: "POST", body: { rating } });
