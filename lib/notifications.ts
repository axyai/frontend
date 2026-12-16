"use client";

import { createElement, useSyncExternalStore, type ReactNode } from "react";
import type { NotificationItem } from "@/components/feedback/Notifications";
import { AtSign, Bell, BookOpenCheck, ChartColumn, FileText, Library, ShieldCheck, Sparkles, Trash2, UserPlus } from "@razzui/ui/icons";
import { Flashcards, MessageSquareText } from "@/components/AxyaIcons";
import { errorMessage } from "@/lib/api/http";
import {
  dismissNotification,
  listNotifications,
  markNotification,
  openNotificationStream,
  readAllNotifications,
  type NotificationCategory,
  type NotificationRow,
  type StreamEvent,
} from "@/lib/api/notifications";

/* The signed-in person's notifications from the backend (backend/src/notifications), shared by every page of the app. A feed reads its rows a page at a time (unread first, then newest), and every read, read all, and dismiss is sent at once and shown at once, put back with the server's sentence when it is refused. One live stream per tab (GET /notifications/stream) brings new rows and changes made in other tabs and on other devices to every feed, so the bell and the notifications page stay the same. Nothing is read until a bell shows (NotificationBell's onShown), so a signed-out page asks for nothing. */

export const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  sharing: "Sharing",
  mentions: "Mentions",
  messages: "Messages",
  comments: "Comments",
  papers: "Papers",
  library: "Library",
  runs: "Long answers",
  review: "Card review",
  plan: "Plan",
  trash: "Trash",
  security: "Security",
};

const ICONS: Record<NotificationCategory, typeof Bell> = {
  sharing: UserPlus,
  mentions: AtSign,
  messages: MessageSquareText,
  comments: FileText,
  papers: BookOpenCheck,
  library: Library,
  runs: Sparkles,
  review: Flashcards,
  plan: ChartColumn,
  trash: Trash2,
  security: ShieldCheck,
};

export const iconOf = (category: NotificationCategory): ReactNode => createElement(ICONS[category] ?? Bell);

/* A row as the kit's list draws it: the actor's face and name lead a row someone sent; a row nobody sent leads with its category's glyph and is a sentence of its own. Rows open through `onOpen` (a client navigation), so they carry no href. */
export function itemOf(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    kind: row.category,
    actor: row.actor ? { name: row.actor.name, src: row.actor.avatar_url ?? undefined } : undefined,
    icon: row.actor ? undefined : iconOf(row.category),
    title: row.title,
    excerpt: row.excerpt ?? undefined,
    at: row.occurred_at,
    read: row.read,
  };
}

/* ---------- The live stream, one per tab ---------- */

type Listener = (event: StreamEvent) => void;
const listeners = new Set<Listener>();
let stopStream: (() => void) | null = null;

function ensureStream() {
  if (stopStream || typeof window === "undefined") return;
  stopStream = openNotificationStream({ event: (event) => listeners.forEach((listener) => listener(event)) });
}

/* Follows the stream's events from anywhere in the app (a project's linked sources), opening it when it is not open yet; returns a function that stops following. */
export function onStreamEvent(listener: Listener): () => void {
  listeners.add(listener);
  ensureStream();
  return () => {
    listeners.delete(listener);
  };
}

/* Ends the stream (signing out). */
export function stopNotificationStream() {
  stopStream?.();
  stopStream = null;
}

/* ---------- A feed ---------- */

export type FeedStatus = "idle" | "loading" | "ready" | "error";

export type FeedState = {
  status: FeedStatus;
  error: string | null;
  rows: NotificationRow[];
  unread: number;
  nextOffset: number | null;
  loadingMore: boolean;
  category: NotificationCategory | null;
};

const PAGE = 30;

/* The server's order: unread first by rank (a mention above a message), then newest. */
const ordered = (rows: NotificationRow[]) =>
  [...rows].sort((a, b) => (b.read ? 0 : b.rank) - (a.read ? 0 : a.rank) || Date.parse(b.occurred_at) - Date.parse(a.occurred_at));

export type Feed = ReturnType<typeof createFeed>;

/* A list of the person's rows: every category, or one (`setCategory`). */
export function createFeed(options: { onFailure?: (title: string, message: string) => void } = {}) {
  let state: FeedState = { status: "idle", error: null, rows: [], unread: 0, nextOffset: null, loadingMore: false, category: null };
  const initial = state;
  const subscribers = new Set<() => void>();
  let generation = 0;
  const set = (patch: Partial<FeedState>) => {
    state = { ...state, ...patch };
    subscribers.forEach((subscriber) => subscriber());
  };
  const fits = (row: NotificationRow) => state.category === null || row.category === state.category;

  const load = async () => {
    const mine = ++generation;
    set({ status: state.rows.length ? state.status : "loading", error: null });
    try {
      const page = await listNotifications({ limit: Math.max(PAGE, Math.min(100, state.rows.length)), category: state.category });
      if (mine !== generation) return;
      set({ status: "ready", rows: page.items, unread: page.unread, nextOffset: page.next_offset });
    } catch (reason) {
      if (mine !== generation) return;
      set({ status: "error", error: errorMessage(reason, "Notifications could not be read.") });
    }
  };

  const onEvent: Listener = (event) => {
    if (event.type === "hello") {
      /* A stream (re)opened: anything may have happened meanwhile, so the first page is read again. */
      if (state.status === "ready") void load();
      else set({ unread: event.unread });
    } else if (event.type === "notification") {
      const row = event.notification;
      const rest = state.rows.filter((entry) => entry.id !== row.id);
      set({ unread: event.unread, rows: fits(row) ? ordered([row, ...rest]) : rest });
    } else if (event.type === "notification.read") {
      set({
        unread: event.unread,
        rows: state.rows.map((row) => (event.all ? (!event.category || row.category === event.category ? { ...row, read: true } : row) : event.ids?.includes(row.id) ? { ...row, read: event.read } : row)),
      });
    } else if (event.type === "notification.dismissed") {
      set({ unread: event.unread, rows: state.rows.filter((row) => row.id !== event.id) });
    }
  };

  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    listeners.add(onEvent);
    ensureStream();
    void load();
  };

  const refuse = (title: string, reason: unknown) => {
    options.onFailure?.(title, errorMessage(reason));
    void load();
  };

  const feed = {
    start,
    retry: () => void load(),
    setCategory: (category: NotificationCategory | null) => {
      if (category === state.category) return;
      set({ category, rows: [], nextOffset: null, status: "loading" });
      void load();
    },
    markRead: (id: string, read: boolean) => {
      const row = state.rows.find((entry) => entry.id === id);
      if (!row || row.read === read) return;
      set({ rows: state.rows.map((entry) => (entry.id === id ? { ...entry, read } : entry)), unread: Math.max(0, state.unread + (read ? -1 : 1)) });
      markNotification(id, read).then(
        (answer) => set({ unread: answer.unread }),
        (reason) => refuse(read ? "Could not mark it read" : "Could not mark it unread", reason),
      );
    },
    readAll: () => {
      const before = state;
      set({ rows: state.rows.map((row) => (state.category === null || row.category === state.category ? { ...row, read: true } : row)), unread: state.category === null ? 0 : state.unread });
      readAllNotifications(state.category ?? undefined).then(
        (answer) => set({ unread: answer.unread }),
        (reason) => {
          set({ rows: before.rows, unread: before.unread });
          refuse("Could not mark everything read", reason);
        },
      );
    },
    dismiss: (id: string) => {
      const row = state.rows.find((entry) => entry.id === id);
      if (!row) return;
      set({ rows: state.rows.filter((entry) => entry.id !== id), unread: Math.max(0, state.unread - (row.read ? 0 : 1)), nextOffset: state.nextOffset === null ? null : Math.max(0, state.nextOffset - 1) });
      dismissNotification(id).then(
        (answer) => set({ unread: answer.unread }),
        (reason) => refuse("Could not dismiss it", reason),
      );
    },
    loadMore: async () => {
      if (state.loadingMore || state.nextOffset === null) return;
      set({ loadingMore: true });
      try {
        const page = await listNotifications({ limit: PAGE, offset: state.nextOffset, category: state.category });
        const known = new Set(state.rows.map((row) => row.id));
        set({ rows: [...state.rows, ...page.items.filter((row) => !known.has(row.id))], unread: page.unread, nextOffset: page.next_offset, loadingMore: false });
      } catch (reason) {
        set({ loadingMore: false });
        options.onFailure?.("Could not read older notifications", errorMessage(reason));
      }
    },
  };

  const subscribe = (subscriber: () => void) => {
    subscribers.add(subscriber);
    return () => {
      subscribers.delete(subscriber);
    };
  };
  const useFeed = () => useSyncExternalStore(subscribe, () => state, () => initial);
  return { ...feed, useFeed, get state() {
    return state;
  } };
}
