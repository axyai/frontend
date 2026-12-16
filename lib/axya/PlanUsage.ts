"use client";

import { useEffect, useSyncExternalStore } from "react";
import { readUsageMe, type UsageMe } from "@/lib/api/usage";
import { failureSentence } from "@razzui/ui/lib/failure";
import { openEntry } from "@/lib/navigation";

/* The signed-in person's plan and this month's use of it (GET /usage/me), read once a session and shared by the rail's plan card, the composer's near-limit line, and the Usage settings. A sent message, a refusal, or an upload reads it again, so every place shows the server's count. */

export type PlanUsageState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; usage: UsageMe; refreshing: boolean };

let state: PlanUsageState = { status: "loading" };
let started = false;
const listeners = new Set<() => void>();
const loading: PlanUsageState = { status: "loading" };
const set = (next: PlanUsageState) => {
  state = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/* Reads the month again; while it does, what was shown stays. */
export function refreshPlanUsage() {
  started = true;
  if (state.status === "ready") set({ ...state, refreshing: true });
  else set({ status: "loading" });
  return readUsageMe().then(
    (usage) => set({ status: "ready", usage, refreshing: false }),
    (reason: unknown) => {
      if (state.status === "ready") set({ ...state, refreshing: false });
      else set({ status: "error", message: failureSentence(reason) });
    },
  );
}

/* The month as it is now, for work outside React (an upload's checks). */
export const planUsageNow = () => state;

/* Opens the plans: the billing settings, where every plan sits side by side. */
export const openPlans = () => openEntry("axya-settings", "billing");

/* A size in words: "10 MB", "1.5 GB". */
export function sizeLabel(bytes: number) {
  const mb = bytes / 1_048_576;
  return mb >= 1024 ? `${Number((mb / 1024).toFixed(1))} GB` : `${Number(mb.toFixed(1))} MB`;
}

/* The largest file and the most files in one upload for this person: the plan's, under the server's ceiling. */
export function uploadAllowance(usage: UsageMe) {
  const bytes = Math.min(usage.limits.upload_bytes ?? usage.hard_limits.upload_bytes, usage.hard_limits.upload_bytes);
  const files = Math.min(usage.limits.files_per_upload ?? usage.hard_limits.files_per_upload, usage.hard_limits.files_per_upload);
  const pages = Math.min(usage.limits.upload_pages ?? usage.hard_limits.upload_pages, usage.hard_limits.upload_pages);
  return { bytes, files, pages, plan: usage.plan_name, unlimited: usage.limits.upload_bytes === null };
}

/* The month; `enabled` is whether the page is signed in, so a signed-out page never asks. */
export function usePlanUsage(enabled = true): PlanUsageState {
  useEffect(() => {
    if (enabled && !started) void refreshPlanUsage();
  }, [enabled]);
  return useSyncExternalStore(subscribe, () => state, () => loading);
}

const monthDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
/* "1 December", for a reset date (the first of a month, in UTC). */
export const resetDay = (iso: string) => monthDay.format(new Date(iso));

/* Messages counted against the month are those answered on Axya's keys or the local test model; a person's own key is not counted. */
export const countedProvider = (provider: string | null | undefined) => !provider || provider === "platform" || provider === "local";

/* How many messages are left when the plan limits them and few remain (3 or fewer), else null. */
export function messagesLeftIfFew(usage: UsageMe, few = 3): number | null {
  const messages = usage.measures.messages;
  if (messages.limit === null || messages.remaining === null) return null;
  return messages.remaining <= few ? messages.remaining : null;
}
