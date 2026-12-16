"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { errorMessage } from "@/lib/api/http";
import { readNotificationSettings, setMute } from "@/lib/api/notifications";
import { createFeed } from "@/lib/notifications";

/* The signed-in person's notifications in Axya (lib/notifications.ts): the bell's feed (every category) and the notifications page's (filtered by category), both kept current by the one live stream of the tab. A refused write is put back and says the server's sentence in a toast. */

const onFailure = (title: string, description: string) => toast({ title, description, tone: "failure" });

export const bellFeed = createFeed({ onFailure });
export const pageFeed = createFeed({ onFailure });

/* ---------- Muted chats and projects ---------- */

type MuteState = { loaded: boolean; keys: Set<string> };
let mutes: MuteState = { loaded: false, keys: new Set() };
const muteSubscribers = new Set<() => void>();
let mutesRequested = false;
const setMutes = (next: MuteState) => {
  mutes = next;
  muteSubscribers.forEach((subscriber) => subscriber());
};
const muteKey = (type: "chat" | "project", id: string) => `${type}:${id}`;

/* Which chats and projects the person muted, read once per tab the first time a menu that offers muting shows. */
export function useMutes(enabled = true) {
  const state = useSyncExternalStore(
    (subscriber) => {
      muteSubscribers.add(subscriber);
      return () => {
        muteSubscribers.delete(subscriber);
      };
    },
    () => mutes,
    () => mutes,
  );
  useEffect(() => {
    if (!enabled || mutesRequested) return;
    mutesRequested = true;
    readNotificationSettings().then(
      (settings) => setMutes({ loaded: true, keys: new Set(settings.mutes.map((mute) => muteKey(mute.type, mute.id))) }),
      () => {
        mutesRequested = false;
      },
    );
  }, [enabled]);
  return {
    loaded: state.loaded,
    isMuted: (type: "chat" | "project", id: string) => state.keys.has(muteKey(type, id)),
  };
}

/* Mutes or unmutes at once, puts it back with the server's sentence when refused. */
export function toggleMute(type: "chat" | "project", id: string, muted: boolean, title?: string) {
  const key = muteKey(type, id);
  const before = mutes;
  const keys = new Set(mutes.keys);
  if (muted) keys.add(key);
  else keys.delete(key);
  setMutes({ ...mutes, keys });
  setMute(type, id, muted).then(
    () => toast({ title: muted ? `${title ? `“${title}”` : type === "chat" ? "This chat" : "This project"} is muted` : "Notifications are back on", description: muted ? "Nothing about it reaches you until you unmute it. Security notices still do." : undefined, tone: "success" }),
    (reason) => {
      setMutes(before);
      onFailure(muted ? "Could not mute it" : "Could not unmute it", errorMessage(reason));
    },
  );
}

/* The Mute or Unmute row of a chat's or a project's own menu, worded as the sidebar's menus word it; the host adds an icon where its menu has them. Disabled until the mutes have been read. */
export function muteRow(muting: ReturnType<typeof useMutes>, type: "chat" | "project", id: string, title: string) {
  const muted = muting.isMuted(type, id);
  return { id: "mute", label: muted ? "Unmute notifications" : "Mute notifications", muted, disabled: !muting.loaded, onSelect: () => toggleMute(type, id, !muted, title) };
}

/* For the settings page, which reads the list itself: keeps the menus in step with it. */
export function syncMutes(list: { type: "chat" | "project"; id: string }[]) {
  setMutes({ loaded: true, keys: new Set(list.map((mute) => muteKey(mute.type, mute.id))) });
}
