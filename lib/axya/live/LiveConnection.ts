"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import Cookies from "js-cookie";
import { refreshAccessToken, signInAddress } from "@/lib/api-client";
import { clearAccessCookie } from "@/lib/session-cookies";
import { API_URL } from "@/lib/site-urls";
import { backoff, expiryOf, type LiveEvent, type LivePerson, type LiveSnapshot } from "@/lib/axya/live/LiveProtocol";

export { backoff, expiryOf, sharesNotes, type LiveEvent, type LivePerson, type LiveSnapshot, type LiveState } from "@/lib/axya/live/LiveProtocol";

/* The live connection to one open chat (the backend's yjs/yjs.gateway.ts): one WebSocket at /live?chat=<id> that carries who is here, who is typing, messages and replies as they arrive, edits, renames, panels and papers, and the binary frames of notes edited together (LiveNote.ts). The access token goes in Sec-WebSocket-Protocol, never the address. It reconnects by itself with a growing, jittered pause and catches up on what it missed (`hello` names the newest message the page has); a token about to expire is renewed in place; the server's close codes decide the rest: 4401 refresh the token and connect again, 4402 the session was ended (sign in again), 4403 access was removed, 4404 the chat is gone. One connection per chat, shared by everything on the page through `acquireLive`. */



export const LIVE_PROTOCOL = "axya.live.v1";
const TYPING_EVERY_MS = 1_500;
const TYPING_TTL_MS = 5_000;
/* The server sends `tick` every 25 seconds; nothing for this long means the line is dead. */
const SILENCE_MS = 60_000;
const RENEW_BEFORE_MS = 60_000;

const CLOSE = { token: 4401, session: 4402, access: 4403, missing: 4404, rate: 4429, crowded: 4409 } as const;

export function liveAddress(chatId: string) {
  const base = API_URL.replace(/^http/, "ws");
  return `${base}/live?chat=${encodeURIComponent(chatId)}`;
}



type Binary = (kind: number, body: Uint8Array) => void;

export class LiveConnection {
  private ws: WebSocket | null = null;
  private attempt = 0;
  private retry: number | null = null;
  private watchdog: number | null = null;
  private renewal: number | null = null;
  private stopped = true;
  private lastTyping = 0;
  private sentExpiry: number | null = null;
  private typingTimers = new Map<string, number>();
  private typingNames = new Map<string, string>();
  private readonly listeners = new Set<(event: LiveEvent) => void>();
  private readonly watchers = new Set<() => void>();
  private readonly welcomes = new Set<() => void>();
  private readonly binary = new Set<Binary>();
  private snapshot: LiveSnapshot = { state: "connecting", people: [], me: null, connectionId: null, canWrite: false, liveNotes: false, typing: [] };
  /* What the page has, for the catch-up after a reconnect: its newest stored message, or when it read the thread. */
  private position: () => { after: string | null; since: string | null } = () => ({ after: null, since: null });

  setPosition(position: () => { after: string | null; since: string | null }) {
    this.position = position;
  }

  constructor(readonly chatId: string) {}

  get current(): LiveSnapshot {
    return this.snapshot;
  }

  private set(change: Partial<LiveSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.watchers.forEach((watch) => watch());
  }

  watch(watcher: () => void) {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  }

  /* Every JSON event from the server. */
  on(listener: (event: LiveEvent) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /* Runs on every welcome, the first and each after a reconnect, so a note can join again. */
  onWelcome(listener: () => void) {
    this.welcomes.add(listener);
    return () => {
      this.welcomes.delete(listener);
    };
  }

  onBinary(listener: Binary) {
    this.binary.add(listener);
    return () => {
      this.binary.delete(listener);
    };
  }

  get open() {
    return this.ws?.readyState === WebSocket.OPEN && this.snapshot.state === "live";
  }

  start() {
    if (!this.stopped) return;
    this.stopped = false;
    window.addEventListener("online", this.wake);
    document.addEventListener("visibilitychange", this.wake);
    this.connect();
  }

  stop() {
    this.stopped = true;
    window.removeEventListener("online", this.wake);
    document.removeEventListener("visibilitychange", this.wake);
    this.clearTimers();
    const ws = this.ws;
    this.ws = null;
    ws?.close(1000, "leaving");
  }

  private clearTimers() {
    if (this.retry !== null) window.clearTimeout(this.retry);
    if (this.watchdog !== null) window.clearTimeout(this.watchdog);
    if (this.renewal !== null) window.clearTimeout(this.renewal);
    this.retry = this.watchdog = this.renewal = null;
    this.typingTimers.forEach((timer) => window.clearTimeout(timer));
    this.typingTimers.clear();
    this.typingNames.clear();
  }

  /* Back online, or the tab shown again: a connection waiting to retry tries now. */
  private wake = () => {
    if (this.stopped || document.visibilityState === "hidden") return;
    if (this.retry !== null && (this.snapshot.state === "reconnecting" || this.snapshot.state === "connecting")) {
      window.clearTimeout(this.retry);
      this.retry = null;
      this.connect();
    }
  };

  private connect() {
    if (this.stopped) return;
    const token = Cookies.get("accessToken");
    if (!token) {
      this.signOut();
      return;
    }
    let ws: WebSocket;
    try {
      ws = new WebSocket(liveAddress(this.chatId), [LIVE_PROTOCOL, `bearer.${token}`]);
    } catch {
      this.schedule();
      return;
    }
    ws.binaryType = "arraybuffer";
    this.ws = ws;
    this.sentExpiry = expiryOf(token);
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.listen();
      ws.send(JSON.stringify({ type: "hello", ...this.position() }));
    };
    ws.onmessage = (message) => {
      if (this.ws !== ws) return;
      this.listen();
      if (typeof message.data === "string") this.receive(JSON.parse(message.data) as LiveEvent);
      else {
        const bytes = new Uint8Array(message.data as ArrayBuffer);
        this.binary.forEach((listener) => listener(-1, bytes));
      }
    };
    ws.onclose = (event) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.closed(event.code);
    };
  }

  /* The line is alive; it is dropped and tried again if the server goes quiet for a minute. */
  private listen() {
    if (this.watchdog !== null) window.clearTimeout(this.watchdog);
    this.watchdog = window.setTimeout(() => this.ws?.close(4000, "silent"), SILENCE_MS);
  }

  private async closed(code: number) {
    if (this.watchdog !== null) window.clearTimeout(this.watchdog);
    this.watchdog = null;
    this.typingTimers.forEach((timer) => window.clearTimeout(timer));
    this.typingTimers.clear();
    this.typingNames.clear();
    this.set({ typing: [] });
    if (this.stopped) return;
    if (code === CLOSE.missing) return this.set({ state: "gone", people: [] });
    if (code === CLOSE.access) return this.set({ state: "denied", people: [] });
    if (code === CLOSE.session) return this.signOut();
    if (code === CLOSE.token) {
      try {
        await refreshAccessToken();
      } catch {
        return this.signOut();
      }
      if (this.attempt > 2) return this.signOut();
    }
    this.schedule(code === CLOSE.rate ? 5_000 : code === CLOSE.crowded ? 30_000 : undefined);
  }

  private schedule(least = 0) {
    if (this.stopped) return;
    this.set({ state: "reconnecting" });
    const wait = Math.max(least, backoff(this.attempt));
    this.attempt += 1;
    this.retry = window.setTimeout(() => {
      this.retry = null;
      this.connect();
    }, wait);
  }

  private signOut() {
    this.stop();
    this.set({ state: "signed-out", people: [] });
    clearAccessCookie();
    window.location.href = signInAddress();
  }

  /* A fresh token is sent before the one the connection opened with expires, so the server keeps it open. */
  private planRenewal() {
    if (this.renewal !== null) window.clearTimeout(this.renewal);
    const expires = this.sentExpiry;
    if (!expires) return;
    this.renewal = window.setTimeout(() => void this.renew(), Math.max(5_000, expires - Date.now() - RENEW_BEFORE_MS));
  }

  private async renew() {
    this.renewal = null;
    let token = Cookies.get("accessToken");
    const cookieExpiry = expiryOf(token);
    if (!cookieExpiry || !this.sentExpiry || cookieExpiry - Date.now() < RENEW_BEFORE_MS * 2) {
      try {
        token = await refreshAccessToken();
      } catch {
        return;
      }
    }
    if (!token || !this.open) return;
    this.ws?.send(JSON.stringify({ type: "auth", token }));
    this.sentExpiry = expiryOf(token);
    this.planRenewal();
  }

  private receive(event: LiveEvent) {
    switch (event.type) {
      case "welcome":
        this.attempt = 0;
        this.set({
          state: "live",
          me: String(event.user_id),
          connectionId: String(event.connection_id),
          canWrite: event.can_write === true,
          liveNotes: event.live_notes === true,
          people: (event.people as LivePerson[]) ?? [],
        });
        this.planRenewal();
        this.welcomes.forEach((listener) => listener());
        break;
      case "presence":
        this.set({ people: (event.people as LivePerson[]) ?? [] });
        break;
      case "access":
        this.set({ canWrite: event.can_write === true });
        break;
      case "live_notes":
        this.set({ liveNotes: event.allowed === true });
        break;
      case "typing":
        this.typingFrom(String(event.user_id), String(event.name ?? ""));
        break;
      case "typing.stop":
        this.typingGone(String(event.user_id));
        break;
      case "message.created":
      case "reply.started": {
        const author = (event.message as { user_id?: string } | undefined)?.user_id ?? (event.asked_by as { user_id?: string } | undefined)?.user_id;
        if (author) this.typingGone(author);
        break;
      }
    }
    this.listeners.forEach((listener) => listener(event));
  }

  private typingFrom(userId: string, name: string) {
    if (userId === this.snapshot.me) return;
    const existing = this.typingTimers.get(userId);
    if (existing) window.clearTimeout(existing);
    this.typingTimers.set(userId, window.setTimeout(() => this.typingGone(userId), TYPING_TTL_MS));
    if (!this.typingNames.has(userId)) {
      this.typingNames.set(userId, name);
      this.set({ typing: [...this.typingNames.values()] });
    }
  }

  private typingGone(userId: string) {
    const timer = this.typingTimers.get(userId);
    if (timer) window.clearTimeout(timer);
    this.typingTimers.delete(userId);
    if (this.typingNames.delete(userId)) this.set({ typing: [...this.typingNames.values()] });
  }

  send(event: LiveEvent) {
    if (this.open) this.ws!.send(JSON.stringify(event));
  }

  sendBinary(frame: Uint8Array) {
    if (this.open) this.ws!.send(frame as Uint8Array<ArrayBuffer>);
  }

  /* The person is typing: told to the others at most every 1.5 seconds, never with what is typed. */
  typing() {
    const now = Date.now();
    if (now - this.lastTyping < TYPING_EVERY_MS || !this.snapshot.canWrite) return;
    this.lastTyping = now;
    this.send({ type: "typing" });
  }

  stopTyping() {
    if (!this.lastTyping) return;
    this.lastTyping = 0;
    this.send({ type: "typing.stop" });
  }
}

/* ---------- One connection per chat, shared ---------- */

const registry = new Map<string, { connection: LiveConnection; holders: number; closing: number | null }>();

/* The chat's connection, started on first use; `releaseLive` stops it a moment after the last holder lets go (so a re-render or a dev double mount does not reconnect). */
export function acquireLive(chatId: string): LiveConnection {
  let entry = registry.get(chatId);
  if (!entry) {
    entry = { connection: new LiveConnection(chatId), holders: 0, closing: null };
    registry.set(chatId, entry);
  }
  if (entry.closing !== null) window.clearTimeout(entry.closing);
  entry.closing = null;
  entry.holders += 1;
  entry.connection.start();
  return entry.connection;
}

export function releaseLive(chatId: string) {
  const entry = registry.get(chatId);
  if (!entry) return;
  entry.holders = Math.max(0, entry.holders - 1);
  if (entry.holders > 0 || entry.closing !== null) return;
  entry.closing = window.setTimeout(() => {
    if (entry.holders > 0) return;
    entry.connection.stop();
    registry.delete(chatId);
  }, 1_000);
}

/* The chat's connection if the page holds one. */
export function liveOf(chatId: string): LiveConnection | null {
  return registry.get(chatId)?.connection ?? null;
}

const idle: LiveSnapshot = { state: "connecting", people: [], me: null, connectionId: null, canWrite: false, liveNotes: false, typing: [] };

/* Holds the chat's connection while the component is mounted and reads its state. */
export function useLive(chatId: string | null): { connection: LiveConnection | null; snapshot: LiveSnapshot } {
  useEffect(() => {
    if (!chatId) return;
    acquireLive(chatId);
    return () => releaseLive(chatId);
  }, [chatId]);
  /* The same object from the first render on, so listeners registered in effects are in place before the socket can deliver anything. */
  const connection = chatId ? (registry.get(chatId)?.connection ?? acquireForWatch(chatId)) : null;
  const subscribe = useCallback(
    (watch: () => void) => {
      if (!chatId) return () => undefined;
      const live = registry.get(chatId)?.connection ?? acquireForWatch(chatId);
      return live.watch(watch);
    },
    [chatId],
  );
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (chatId ? (registry.get(chatId)?.connection.current ?? idle) : idle),
    () => idle,
  );
  return { connection, snapshot };
}

/* A watcher subscribing before the effect has acquired the connection creates the entry without holding it; the effect then holds it. */
function acquireForWatch(chatId: string) {
  const entry = { connection: new LiveConnection(chatId), holders: 0, closing: null };
  registry.set(chatId, entry);
  return entry.connection;
}
