"use client";

import { useSyncExternalStore } from "react";
import type { SearchMode } from "@/lib/axya/research/StoredBlocks";

/* What the composer's Search control is set to, remembered per chat in this browser: Off, Papers, Web, Papers and web (the server searches before answering), or Deep research (the next question becomes a research plan). Home keeps its own choice, which a chat started from Home takes as its first. */

/* `auto`, the default: the server decides per question whether to search papers, the web, both, or nothing (backend src/ai/web/search-decision.ts). The others narrow it by hand or turn it off. */
export type SearchChoice = "auto" | "off" | SearchMode | "research";
export const SEARCH_CHOICES: readonly SearchChoice[] = ["auto", "off", "papers", "web", "both", "research"];

const KEY = "axya-search";
const HOME = "home";
const listeners = new Set<() => void>();
let cache: Record<string, SearchChoice> | null = null;

function read(): Record<string, SearchChoice> {
  if (cache) return cache;
  cache = {};
  try {
    if (typeof window === "undefined") return cache;
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    if (raw && typeof raw === "object") for (const [chat, choice] of Object.entries(raw)) if ((SEARCH_CHOICES as readonly unknown[]).includes(choice)) cache[chat] = choice as SearchChoice;
  } catch {
    // Storage blocked or unreadable: every chat starts on Auto.
  }
  return cache;
}

function write(next: Record<string, SearchChoice>) {
  cache = next;
  try {
    if (typeof window === "undefined") throw new Error("No storage here.");
    // Only the last hundred chats are remembered.
    const kept = Object.fromEntries(Object.entries(next).slice(-100));
    window.localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // The choice still holds for this page.
  }
  for (const listener of listeners) listener();
}

export function searchChoiceOf(chatId: string | null): SearchChoice {
  return read()[chatId ?? HOME] ?? "auto";
}

export function chooseSearch(chatId: string | null, choice: SearchChoice) {
  const all = { ...read() };
  delete all[chatId ?? HOME];
  if (choice !== "auto") all[chatId ?? HOME] = choice;
  write(all);
}

/* A chat started from Home takes Home's choice as its own. */
export function carryHomeSearch(chatId: string) {
  const home = searchChoiceOf(null);
  if (home !== "auto" && searchChoiceOf(chatId) === "auto") chooseSearch(chatId, home);
}

export function useSearchChoice(chatId: string | null): SearchChoice {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => searchChoiceOf(chatId),
    () => "auto",
  );
}

/* What a message's request carries for the choice: `search` for Auto, Papers, Web, or both; nothing when Off or Deep research (which asks through its own route). */
export function searchBody(chatId: string): { search: SearchMode | "auto" } | Record<string, never> {
  const choice = searchChoiceOf(chatId);
  return choice === "auto" || choice === "papers" || choice === "web" || choice === "both" ? { search: choice } : {};
}
