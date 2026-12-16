"use client";

import { useEffect, useSyncExternalStore } from "react";
import { finishConnection, readConnections, startConnection, type ConnectionsOverview, type Finished, type LinkedSource, type ProviderId } from "@/lib/api/connections";
import { failureSentence } from "@razzui/ui/lib/failure";

/* A person's connected accounts (GET /connections), read once a session and shared by Settings, the composer's Add from control, and the project's Sources pane, and the round trip that connects one. Connecting opens the provider in a small window: the provider sends that window back to the site's own page (/connect/<provider>), which finishes with the server and tells this page over a BroadcastChannel, then closes. When the browser will not open a window, this tab goes instead and comes back to where it was. */

export type ConnectionsState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; overview: ConnectionsOverview; refreshing: boolean };

let state: ConnectionsState = { status: "loading" };
let started = false;
const loading: ConnectionsState = { status: "loading" };
const listeners = new Set<() => void>();
const set = (next: ConnectionsState) => {
  state = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/* Reads the accounts again; what was shown stays while it does. */
export function refreshConnections() {
  started = true;
  if (state.status === "ready") set({ ...state, refreshing: true });
  else set({ status: "loading" });
  return readConnections().then(
    (overview) => set({ status: "ready", overview, refreshing: false }),
    (reason: unknown) => {
      if (state.status === "ready") set({ ...state, refreshing: false });
      else set({ status: "error", message: failureSentence(reason) });
    },
  );
}

export function useConnections(enabled = true): ConnectionsState {
  useEffect(() => {
    if (enabled && !started) void refreshConnections();
  }, [enabled]);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => loading,
  );
}

/* What the page that finishes a round trip tells the page that started it. */
export type ConnectMessage = { provider: ProviderId; ok: true; finished: Finished } | { provider: ProviderId; ok: false; cancelled: boolean; message: string };
export const CONNECT_CHANNEL = "axya-connections";

export type ConnectResult = { status: "connected"; account: string; source: LinkedSource | null } | { status: "cancelled" } | { status: "left" };

/* Connects a provider. `pick` is where files chosen in the provider's own window (Google Drive) are added. Resolves when the round trip ends: connected (with the link made from picked files, when there is one), cancelled (the window was closed, or the person said no), or left (this tab went to the provider, since no window could be opened). Rejects with the server's sentence when the round trip could not start or finish. Call it from a click, so the window is allowed. */
export async function connectProvider(provider: ProviderId, pick?: { chatId?: string; projectId?: string }): Promise<ConnectResult> {
  const popup = window.open("", "axya-connect", "popup,width=560,height=720");
  let url: string;
  try {
    const started = await startConnection(provider, { return_to: `${window.location.pathname}${window.location.search}`, ...(pick?.chatId ? { chat_id: pick.chatId } : pick?.projectId ? { project_id: pick.projectId } : {}) });
    url = started.authorize_url;
  } catch (reason) {
    popup?.close();
    throw reason;
  }
  if (!popup) {
    window.location.assign(url);
    return { status: "left" };
  }
  popup.location.href = url;
  return new Promise<ConnectResult>((resolve, reject) => {
    const channel = new BroadcastChannel(CONNECT_CHANNEL);
    let closedAt = 0;
    const done = (finish: () => void) => {
      window.clearInterval(watch);
      channel.close();
      finish();
    };
    /* A window closed by hand ends the wait; a moment is left for the finishing page's word to arrive first. */
    const watch = window.setInterval(() => {
      if (!popup.closed) return;
      if (!closedAt) closedAt = Date.now();
      else if (Date.now() - closedAt > 600) done(() => resolve({ status: "cancelled" }));
    }, 300);
    channel.onmessage = (event: MessageEvent<ConnectMessage>) => {
      const message = event.data;
      if (!message || message.provider !== provider) return;
      void refreshConnections();
      if (message.ok) done(() => resolve({ status: "connected", account: message.finished.account, source: message.finished.source }));
      else if (message.cancelled) done(() => resolve({ status: "cancelled" }));
      else done(() => reject(new Error(message.message)));
    };
  });
}

/* The finishing page's part: trades what the provider sent back for the connection, and tells the page that started it. */
export async function finishRoundTrip(provider: ProviderId, params: URLSearchParams): Promise<ConnectMessage> {
  const say = (message: ConnectMessage) => {
    const channel = new BroadcastChannel(CONNECT_CHANNEL);
    channel.postMessage(message);
    channel.close();
    return message;
  };
  /* Zotero's OAuth 1.0a comes back with a verifier and the request token in place of a code and a state. */
  const code = params.get("code") ?? params.get("oauth_verifier");
  const stateValue = params.get("state") ?? params.get("oauth_token");
  if (params.get("error") || !code || !stateValue) return say({ provider, ok: false, cancelled: true, message: "Nothing was connected." });
  const picked = (params.get("picked_file_ids") ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  try {
    const finished = await finishConnection(provider, { code, state: stateValue, ...(picked.length ? { picked_file_ids: picked.slice(0, 100) } : {}) });
    return say({ provider, ok: true, finished });
  } catch (reason) {
    return say({ provider, ok: false, cancelled: false, message: failureSentence(reason) });
  }
}
