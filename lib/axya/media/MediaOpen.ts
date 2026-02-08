"use client";

import { useSyncExternalStore } from "react";

/* Which recording a chat's desk shows, and the moment a citation or a quote asked it to play from: kept per chat for the session, outside any component, so the player, the chat's sources, and the recorder's bar all reach it without passing it through the desk. A chat page that is on screen registers how to bring its recordings forward (`registerMediaPage`), so a press elsewhere on the page (a citation chip, the recorder's bar) opens the pane on them. */

export type MediaGoTo = { id: number; recordingId: string; startMs: number; endMs: number | null };
type MediaView = { open: string | null; goTo: MediaGoTo | null };

const none: MediaView = { open: null, goTo: null };
const views = new Map<string, MediaView>();
const listeners = new Set<() => void>();
let requests = 0;

function set(chatId: string, next: MediaView) {
  views.set(chatId, next);
  listeners.forEach((listener) => listener());
}

export function useMediaView(chatId: string): MediaView {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => views.get(chatId) ?? none,
    () => none,
  );
}

function writeAddress(recordingId: string | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (recordingId) url.searchParams.set("rec", recordingId);
  else url.searchParams.delete("rec");
  url.searchParams.delete("t");
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
}

/* Opens a recording in the chat's player; with `at`, it plays from that moment and the stretch up to `endMs` stays marked. The address carries which recording is open, so a reload returns to it. */
export function openRecording(chatId: string, recordingId: string, at?: { startMs: number; endMs: number | null }) {
  set(chatId, { open: recordingId, goTo: at ? { id: (requests += 1), recordingId, startMs: at.startMs, endMs: at.endMs } : (views.get(chatId)?.goTo ?? null) });
  writeAddress(recordingId);
}

/* Back to the list of the chat's recordings. */
export function closeRecording(chatId: string) {
  set(chatId, { open: null, goTo: null });
  writeAddress(null);
}

/* The id an upload has in the list changes once the server has made its recording; the open one follows it. */
export function followRecording(chatId: string, from: string, to: string) {
  const view = views.get(chatId);
  if (view?.open === from) set(chatId, { ...view, open: to });
  if (view?.open === from) writeAddress(to);
}

const pages = new Map<string, () => void>();

/* A chat page on screen says how to bring its recordings forward; returns the way to take that back. */
export function registerMediaPage(chatId: string, show: () => void) {
  pages.set(chatId, show);
  return () => {
    if (pages.get(chatId) === show) pages.delete(chatId);
  };
}

/* Brings the chat's recordings forward when its page is on screen; false when it is not, for the caller to go there. */
export function showRecordings(chatId: string): boolean {
  const show = pages.get(chatId);
  show?.();
  return Boolean(show);
}
