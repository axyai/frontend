"use client";

import { useSyncExternalStore } from "react";

/* Whether the composer's Learn control is on, remembered per chat in this browser, as the Search control's choice is (lib/axya/research/SearchChoice.ts), and kept on the server for the chat: every message says whether it is on, and opening a chat takes the chat's own setting. On, every question in the chat goes with `learn: true`, and the model teaches as a tutor (backend/src/ai/learning-instructions.ts): it measures what the person holds with a quiz before explaining, teaches one step at a time, and checks each step. Home keeps its own choice, which a chat started from Home takes as its first. */

const KEY = "axya-learn";
const HOME = "home";
const listeners = new Set<() => void>();
let cache: Set<string> | null = null;

function read(): Set<string> {
  if (cache) return cache;
  cache = new Set();
  try {
    if (typeof window === "undefined") return cache;
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(raw)) for (const chat of raw) if (typeof chat === "string") cache.add(chat);
  } catch {
    // Storage blocked or unreadable: every chat starts with Learn off.
  }
  return cache;
}

function write(next: Set<string>) {
  cache = next;
  try {
    if (typeof window === "undefined") throw new Error("No storage here.");
    // Only the last hundred chats are remembered.
    window.localStorage.setItem(KEY, JSON.stringify([...next].slice(-100)));
  } catch {
    // The choice still holds for this page.
  }
  for (const listener of listeners) listener();
}

export function learnOn(chatId: string | null): boolean {
  return read().has(chatId ?? HOME);
}

export function chooseLearn(chatId: string | null, on: boolean) {
  const next = new Set(read());
  next.delete(chatId ?? HOME);
  if (on) next.add(chatId ?? HOME);
  write(next);
}

/* A chat started from Home takes Home's choice as its own. */
export function carryHomeLearn(chatId: string) {
  if (learnOn(null) && !learnOn(chatId)) chooseLearn(chatId, true);
}

export function useLearnOn(chatId: string | null): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => learnOn(chatId),
    () => false,
  );
}

/* A phase asked for once (the /learn and /practice commands): the next message of that chat carries it, and the server keeps the chat there. */
const phases = new Map<string, "probe" | "practice" | "teach">();
export function requestLearnPhase(chatId: string, phase: "probe" | "practice" | "teach") {
  phases.set(chatId, phase);
}

/* What a message's request carries for the choice: always said, on or off, so the server keeps it for the chat (and the chat's other devices and people follow it); and a phase asked for, once. */
export function learnBody(chatId: string): { learn: boolean; learn_phase?: "probe" | "practice" | "teach" } {
  const phase = phases.get(chatId);
  phases.delete(chatId);
  return phase ? { learn: true, learn_phase: phase } : { learn: learnOn(chatId) };
}
