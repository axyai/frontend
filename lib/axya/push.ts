"use client";

import { removePushSubscription, savePushSubscription } from "@/lib/api/notifications";

/* Push messages on this device: the service worker (public/notify-sw.js) shows them and opens the place they are about. The browser's permission is asked only from `enablePush`, which only a person's press on the settings control calls, never on page load. */

const WORKER = "/notify-sw.js";

export type PushState = "unsupported" | "denied" | "off" | "on";

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function registration() {
  return (await navigator.serviceWorker.getRegistration(WORKER)) ?? null;
}

/* Whether this device receives push, without asking anything. */
export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  const found = await registration();
  const subscription = await found?.pushManager.getSubscription();
  return subscription && Notification.permission === "granted" ? "on" : "off";
}

function keyBytes(base64url: string) {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/* Asks the browser (this is the only place that does), registers the worker, subscribes with the server's key, and stores the subscription on the server. Resolves to the new state, or throws a sentence. */
export async function enablePush(publicKey: string): Promise<PushState> {
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "off";
  const worker = (await registration()) ?? (await navigator.serviceWorker.register(WORKER, { scope: "/" }));
  await navigator.serviceWorker.ready;
  const existing = await worker.pushManager.getSubscription();
  const subscription = existing ?? (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
  try {
    await savePushSubscription(subscription.toJSON());
  } catch (reason) {
    if (!existing) await subscription.unsubscribe().catch(() => undefined);
    throw reason;
  }
  return "on";
}

/* Stops push on this device: the server forgets the subscription and the browser drops it. */
export async function disablePush(): Promise<PushState> {
  const found = await registration();
  const subscription = await found?.pushManager.getSubscription();
  if (subscription) {
    await removePushSubscription(subscription.endpoint);
    await subscription.unsubscribe().catch(() => undefined);
  }
  return pushSupported() && Notification.permission === "denied" ? "denied" : "off";
}
