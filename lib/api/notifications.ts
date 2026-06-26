import type { LinkedSource } from "@/lib/api/connections";
import Cookies from "js-cookie";
import { refreshAccessToken } from "@/lib/api-client";
import { apiFetch } from "@/lib/api/http";
import { API_URL } from "@/lib/site-urls";

/* The signed-in person's notifications (backend/src/notifications): the list a page at a time, read and dismissed state, settings, mutes, this browser's push subscription, the live stream, and the public unsubscribe pair a mail's link opens. Every route answers only the caller's own rows. */

export type NotificationCategory = "sharing" | "mentions" | "messages" | "comments" | "papers" | "library" | "runs" | "review" | "plan" | "trash" | "security";
export type Channel = "in_app" | "email" | "push";
export type Digest = "now" | "hourly" | "daily";

export type NotificationRow = {
  id: string;
  kind: string;
  category: NotificationCategory;
  /* Words after the actor's name ("wrote 3 messages in “Title”"), or a whole sentence when there is no actor. */
  title: string;
  excerpt: string | null;
  /* A path in the app. */
  link: string | null;
  count: number;
  /* The order among unread rows, higher first (a mention above a message); 0 once read. */
  rank: number;
  actor: { id: string; name: string; username: string; avatar_url: string | null } | null;
  others: number;
  read: boolean;
  chat_id: string | null;
  project_id: string | null;
  panel_id: string | null;
  pdf_id: string | null;
  created_at: string;
  occurred_at: string;
};

export type NotificationPage = { items: NotificationRow[]; unread: number; offset: number; next_offset: number | null };

export type NotificationSettings = {
  categories: { id: NotificationCategory; label: string; description: string; locked: boolean; channels: Record<Channel, boolean> }[];
  email_allowed: boolean;
  digest: Digest;
  quiet: { start: number; end: number } | null;
  time_zone: string;
  mutes: { type: "chat" | "project"; id: string; title: string; in_trash: boolean; muted_at: string }[];
  push: { available: boolean; public_key: string | null; devices: number };
};

export type SettingsChange = {
  channels?: Partial<Record<NotificationCategory, Partial<Record<Channel, boolean>>>>;
  digest?: Digest;
  quiet_start?: number | null;
  quiet_end?: number | null;
  time_zone?: string;
};

export const listNotifications = (options: { limit?: number; offset?: number; category?: NotificationCategory | null; unread?: boolean } = {}, signal?: AbortSignal) =>
  apiFetch<NotificationPage>("/notifications", { query: { limit: options.limit, offset: options.offset, category: options.category ?? undefined, unread: options.unread ? 1 : undefined }, signal });
export const markNotification = (id: string, read: boolean) => apiFetch<{ id: string; read: boolean; unread: number }>(`/notifications/${id}`, { method: "PATCH", body: { read } });
export const readAllNotifications = (category?: NotificationCategory) => apiFetch<{ changed: number; unread: number }>("/notifications/read-all", { method: "POST", body: category ? { category } : {} });
export const dismissNotification = (id: string) => apiFetch<{ id: string; unread: number }>(`/notifications/${id}`, { method: "DELETE" });
export const readNotificationSettings = () => apiFetch<NotificationSettings>("/notifications/settings");
export const changeNotificationSettings = (change: SettingsChange) => apiFetch<NotificationSettings>("/notifications/settings", { method: "PATCH", body: change });
export const readMute = (type: "chat" | "project", id: string) => apiFetch<{ muted: boolean }>(`/notifications/mutes/${type}/${id}`);
export const setMute = (type: "chat" | "project", id: string, muted: boolean) => apiFetch<{ muted: boolean }>(`/notifications/mutes/${type}/${id}`, { method: muted ? "PUT" : "DELETE" });
export const savePushSubscription = (subscription: PushSubscriptionJSON) =>
  apiFetch<{ subscribed: boolean; devices: number }>("/notifications/push/subscriptions", { method: "POST", body: { endpoint: subscription.endpoint, keys: subscription.keys, expirationTime: subscription.expirationTime ?? null } });
export const removePushSubscription = (endpoint: string) => apiFetch<{ removed: number }>("/notifications/push/subscriptions", { method: "DELETE", body: { endpoint } });
export const describeUnsubscribe = (token: string) => apiFetch<{ category: NotificationCategory; label: string }>("/notifications/unsubscribe", { query: { token }, auth: false });
export const unsubscribe = (token: string) => apiFetch<{ category: NotificationCategory; label: string; unsubscribed: true; already: boolean }>("/notifications/unsubscribe", { method: "POST", body: { token }, auth: false });

/* What the live stream sends. */
export type StreamEvent =
  | { type: "hello"; unread: number }
  | { type: "notification"; notification: NotificationRow; unread: number }
  | { type: "notification.read"; ids?: string[]; all?: boolean; category?: NotificationCategory | null; read: boolean; unread: number }
  | { type: "notification.dismissed"; id: string; unread: number }
  | { type: "closed"; reason: string }
  /* A linked source of a project the person is a member of moved (a chat's links come on the chat's live connection instead). */
  | { type: "source.changed"; source: LinkedSource; chat_id: string | null; project_id: string | null }
  | { type: "source.removed"; source_id: string; chat_id: string | null; project_id: string | null };

/* Holds GET /notifications/stream open with the bearer token (EventSource cannot send one), hands each event on, and reconnects after a pause that grows while the server is away; a refused token is refreshed once first. Returns a function that stops it. */
export function openNotificationStream(handlers: { event: (event: StreamEvent) => void; state?: (state: "open" | "retrying") => void }): () => void {
  let stopped = false;
  let controller: AbortController | null = null;
  let wait = 2_000;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const again = () => {
    if (stopped) return;
    handlers.state?.("retrying");
    timer = setTimeout(run, wait);
    wait = Math.min(wait * 2, 60_000);
  };
  const run = async () => {
    if (stopped) return;
    controller = new AbortController();
    let token = Cookies.get("accessToken");
    try {
      let response = await fetch(`${API_URL}/notifications/stream`, { headers: { Accept: "text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, signal: controller.signal, cache: "no-store" });
      if (response.status === 401 && Cookies.get("refreshToken")) {
        token = await refreshAccessToken().catch(() => undefined);
        if (token) response = await fetch(`${API_URL}/notifications/stream`, { headers: { Accept: "text/event-stream", Authorization: `Bearer ${token}` }, signal: controller.signal, cache: "no-store" });
      }
      if (!response.ok || !response.body) return again();
      wait = 2_000;
      handlers.state?.("open");
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let cut = buffer.indexOf("\n\n");
        while (cut >= 0) {
          const frame = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const data = frame
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trimStart())
            .join("\n");
          if (data) {
            try {
              handlers.event(JSON.parse(data) as StreamEvent);
            } catch {
              /* A frame that is not JSON is skipped. */
            }
          }
          cut = buffer.indexOf("\n\n");
        }
      }
      again();
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      again();
    }
  };
  void run();
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    controller?.abort();
  };
}
