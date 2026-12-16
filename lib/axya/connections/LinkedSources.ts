"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { addSource, listSources, refreshSource, removeSource, type LinkedSource, type LinkTarget, type Owner, type ProviderId } from "@/lib/api/connections";
import { failureSentence } from "@razzui/ui/lib/failure";
import { acquireLive, releaseLive } from "@/lib/axya/live/LiveConnection";
import { onStreamEvent } from "@/lib/notifications";

/* A chat's live connection is for a chat the server knows (a draft chat has no id yet). */
const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/* What a chat or a project is linked to (GET /sources), kept per chat and per project so the composer's Add from control, the desk, and the project's pane share one list. A read's progress and its end arrive as they happen: a chat's on the chat's live connection, a project's on the person's notification stream (`source.changed`, `source.removed`); the list is read again only every thirty seconds while a link is being read, for a line that is down. Removing is shown at once and put back with the server's sentence when refused. */

export type SourcesState = { status: "loading" | "ready" | "error"; error: string | null; sources: LinkedSource[]; canEdit: boolean };

const keyOf = (owner: Owner) => ("chatId" in owner ? `chat:${owner.chatId}` : `project:${owner.projectId}`);
const lists = new Map<string, SourcesState>();
const timers = new Map<string, number>();
const reading = new Set<string>();
const listeners = new Set<() => void>();
const empty: SourcesState = { status: "loading", error: null, sources: [], canEdit: false };
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
/* Links whose refresh this page asked for: when one settles, a toast says what it found. */
const refreshing = new Set<string>();
const publish = (owner: Owner, next: SourcesState) => {
  lists.set(keyOf(owner), next);
  listeners.forEach((listener) => listener());
  for (const source of next.sources) {
    if (!refreshing.has(source.id) || source.status === "reading") continue;
    refreshing.delete(source.id);
    if (source.status === "ready") toast({ title: `${source.title} refreshed`, description: changesSummary(source.changes) ?? undefined, tone: "success" });
  }
  /* While any link is being read, look again now and then, in case its live events do not arrive. */
  const key = keyOf(owner);
  window.clearTimeout(timers.get(key));
  if (next.sources.some((source) => source.status === "reading")) timers.set(key, window.setTimeout(() => void readSources(owner), 30_000));
};

export function readSources(owner: Owner): Promise<void> {
  const key = keyOf(owner);
  if (reading.has(key)) return Promise.resolve();
  reading.add(key);
  return listSources(owner)
    .then(
      (answer) => publish(owner, { status: "ready", error: null, sources: answer.sources, canEdit: answer.can_edit }),
      (reason: unknown) => {
        const current = lists.get(key);
        /* A list already shown stays; only a first read shows its failure. */
        if (!current || current.status !== "ready") publish(owner, { status: "error", error: failureSentence(reason), sources: [], canEdit: false });
      },
    )
    .finally(() => reading.delete(key));
}

/* A link's event from the server: a changed link takes its place in the list it belongs to, and a removed one leaves it. Events for a list this page never read are ignored. */
function applyEvent(event: { type: string } & Record<string, unknown>) {
  const owner: Owner | null = typeof event.chat_id === "string" ? { chatId: event.chat_id } : typeof event.project_id === "string" ? { projectId: event.project_id } : null;
  if (!owner) return;
  const current = lists.get(keyOf(owner));
  if (!current || current.status !== "ready") return;
  if (event.type === "source.changed" && event.source && typeof event.source === "object") withSource(owner, event.source as LinkedSource);
  else if (event.type === "source.removed" && typeof event.source_id === "string") publish(owner, { ...current, sources: current.sources.filter((source) => source.id !== event.source_id) });
}

export function useLinkedSources(owner: Owner | null): SourcesState {
  const key = owner ? keyOf(owner) : null;
  useEffect(() => {
    if (owner && !lists.has(keyOf(owner))) void readSources(owner);
    // The owner is its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  /* Follow the list's live events: the chat's connection for a chat, the notification stream for a project. */
  useEffect(() => {
    if (!owner) return;
    if ("chatId" in owner) {
      if (!isId(owner.chatId)) return;
      const live = acquireLive(owner.chatId);
      const off = live.on((event) => {
        if (event.type === "source.changed" || event.type === "source.removed") applyEvent(event);
      });
      return () => {
        off();
        releaseLive(owner.chatId);
      };
    }
    return onStreamEvent((event) => {
      if (event.type === "source.changed" || event.type === "source.removed") applyEvent(event);
    });
    // The owner is its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useSyncExternalStore(
    subscribe,
    () => (key ? (lists.get(key) ?? empty) : empty),
    () => empty,
  );
}

const withSource = (owner: Owner, source: LinkedSource) => {
  const current = lists.get(keyOf(owner)) ?? { ...empty, status: "ready" as const, canEdit: true };
  publish(owner, { ...current, status: "ready", sources: [...current.sources.filter((entry) => entry.id !== source.id), source].sort((a, b) => a.created_at.localeCompare(b.created_at)) });
};

/* A link the server has just made (from a pick at the provider) joins the list. */
export const noteSource = withSource;

/* Links a place and starts reading it; rejects with the server's refusal for the caller to show beside its form. */
export async function linkSource(owner: Owner, provider: ProviderId, target: LinkTarget): Promise<LinkedSource> {
  const source = await addSource(owner, provider, target);
  withSource(owner, source);
  return source;
}

export function refreshLinkedSource(owner: Owner, source: LinkedSource) {
  withSource(owner, { ...source, status: "reading", error: null, files_done: 0 });
  refreshing.add(source.id);
  refreshSource(source.id).then(
    (next) => withSource(owner, next),
    (reason: unknown) => {
      refreshing.delete(source.id);
      withSource(owner, source);
      toast({ title: `${source.title} was not refreshed`, description: failureSentence(reason), tone: "failure" });
    },
  );
}

export function removeLinkedSource(owner: Owner, source: LinkedSource) {
  const key = keyOf(owner);
  const before = lists.get(key);
  if (before) publish(owner, { ...before, sources: before.sources.filter((entry) => entry.id !== source.id) });
  removeSource(source.id).then(
    () => toast({ title: `${source.title} removed`, tone: "success" }),
    (reason: unknown) => {
      if (before) publish(owner, before);
      toast({ title: `${source.title} was not removed`, description: failureSentence(reason), tone: "failure" });
    },
  );
}

/* What a link read, in a few words: its count of files, or how far the read has got, or that it failed. */
export function sourceSummary(source: LinkedSource): string {
  if (source.status === "reading") return source.files_total > 0 ? `Reading ${Math.min(source.files_done + 1, source.files_total)} of ${source.files_total}` : "Reading";
  if (source.status === "failed") return "Not read";
  const count = `${source.files} ${source.files === 1 ? "file" : "files"}`;
  return source.branch ? `${source.branch}, ${count}` : count;
}

/* What the last refresh found, in a few words; null when it found nothing or there was none. */
export function changesSummary(changes: LinkedSource["changes"]): string | null {
  if (!changes) return null;
  const parts = [changes.changed ? `${changes.changed} changed` : null, changes.added ? `${changes.added} added` : null, changes.removed ? `${changes.removed} removed` : null].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing changed";
}

/* A file's size in the unit that reads best: bytes under a kilobyte, then KB, then MB with one decimal. */
export function fileSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
