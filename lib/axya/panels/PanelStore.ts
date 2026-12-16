"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { ApiError } from "@/lib/api/http";
import { trashPanelRow } from "@/lib/api/trash";
import { movedToTrashToast } from "@/lib/axya/Trash";
import {
  createPanelRow,
  getPanelRow,
  listPanelRows,
  panelAccessOf,
  renamePanelRow,
  restorePanelVersion,
  savePanelContent,
  type PanelKind,
  type PanelSummaryRow,
} from "@/lib/api/panels";
import { emptyContent, kindOfType, panelKindNames, readContent, type AnyPanelContent } from "@/lib/axya/panels/PanelContent";
import { failureSentence } from "@razzui/ui/lib/failure";
import { acquireLive, releaseLive } from "@/lib/axya/live/LiveConnection";

/* The panels beside each chat, kept in module memory so the pane, its rail, the phone's sheet, and the composer read one copy, and a panel's unsaved edits survive switching panels, closing the pane, or the sheet moving the editor.

The list per chat: read from the server when first asked for, and again the moment the chat's live connection (lib/axya/live/LiveConnection.ts) says a panel was made, renamed, saved, restored, or deleted by anyone, and after every reconnect; only while that connection is down is it read every 30 seconds instead. Creating, renaming, and deleting for good are done here, optimistically, put back with a toast carrying the server's sentence when refused.

A panel's document: its content and the revision it was read at. An edit marks it unsaved, keeps a copy in this browser (localStorage, so a reload or a crash loses nothing), and saves 1.2 seconds after the last change (at the latest 8 seconds after the first unsaved one). A failed save keeps the edit, says what failed, and tries again (by itself every 10 seconds while it cannot reach the server, or on Retry). A save over someone else's newer save is refused by the server and becomes a conflict the panel asks about: keep mine (saved as a new version, theirs stays in History) or take theirs. When the panel is opened again after a reload, a copy left in this browser is brought back and saved. A change made elsewhere (someone else's save, a restore) is taken in only while nothing here is unsaved; `generation` counts those replacements, so an editor that holds its own document can start again from the new one. */

export type PanelSummary = PanelSummaryRow & { kind: PanelKind };

type ListState = { status: "loading" | "ready" | "error"; panels: PanelSummary[]; error: string | null; loadedAt: number; canEdit: boolean };

export type PanelSaveState = "idle" | "unsaved" | "saving" | "saved" | "error";

export type PanelDocument = {
  status: "loading" | "ready" | "error";
  error: string | null;
  kind: PanelKind;
  content: AnyPanelContent | null;
  /* The revision the content was last read or saved at, sent with each save. */
  revision: string | null;
  versionNumber: number;
  versionOpen: boolean;
  savedAt: string | null;
  save: PanelSaveState;
  saveError: string | null;
  /* Someone else saved since this was read: the server's revision, and what they are called. */
  conflict: { revision: string; message: string } | null;
  /* Bumps whenever the content is replaced from outside (a restore, someone else's change, taking theirs), so an editor can begin again from it. */
  generation: number;
  /* A copy of unsaved edits was brought back from this browser. */
  recovered: boolean;
};

const DEBOUNCE_MS = 1200;
const MAX_WAIT_MS = 8000;
const RETRY_MS = 10_000;
const POLL_MS = 30_000;

const lists = new Map<string, ListState>();
const docs = new Map<string, PanelDocument>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const summary = (row: PanelSummaryRow): PanelSummary => ({ ...row, kind: kindOfType(row.type) });

/* ---------- The chat's list ---------- */

const loading: ListState = { status: "loading", panels: [], error: null, loadedAt: 0, canEdit: false };
const inflight = new Map<string, Promise<void>>();

function setList(chatId: string, next: ListState) {
  lists.set(chatId, next);
  notify();
}

export function readChatPanels(chatId: string): Promise<void> {
  const running = inflight.get(chatId);
  if (running) return running;
  const request = Promise.all([listPanelRows(chatId), panelAccessOf(chatId)])
    .then(
      ([rows, access]) => {
        const panels = rows.map(summary);
        setList(chatId, { status: "ready", panels, error: null, loadedAt: Date.now(), canEdit: access.can_edit });
        /* Someone else's newer save of an open panel is taken in while nothing here is unsaved. */
        for (const panel of panels) {
          const doc = docs.get(panel.id);
          if (doc && doc.status === "ready" && panel.revision && doc.revision && panel.revision !== doc.revision && (doc.save === "idle" || doc.save === "saved") && !doc.conflict && !timers.has(panel.id)) void openPanelDocument(panel.id, true);
        }
      },
      (error: unknown) => {
        const current = lists.get(chatId);
        /* A list already shown stays; only a first read shows its failure. */
        if (current?.status === "ready") return;
        setList(chatId, { status: "error", panels: [], error: failureSentence(error, "The panels of this chat could not be read."), loadedAt: Date.now(), canEdit: false });
      },
    )
    .finally(() => inflight.delete(chatId));
  inflight.set(chatId, request);
  return request;
}

export function chatPanelsOf(chatId: string): ListState {
  return lists.get(chatId) ?? loading;
}

/* The chat's panels, read once and then whenever the live connection says one changed (every 30 seconds while it is down). */
export function useChatPanels(chatId: string) {
  const state = useSyncExternalStore(subscribe, () => chatPanelsOf(chatId), () => loading);
  useEffect(() => {
    if (!chatId) return;
    if (!lists.has(chatId)) void readChatPanels(chatId);
    const live = acquireLive(chatId);
    const offEvent = live.on((event) => {
      if (event.type !== "panel.changed") return;
      if (event.change === "deleted") {
        const id = String(event.panel_id);
        if (chatPanelsOf(chatId).panels.some((panel) => panel.id === id)) patchList(chatId, (panels) => panels.filter((panel) => panel.id !== id));
      }
      void readChatPanels(chatId);
    });
    /* What changed while the line was down is read once it is back. */
    const offWelcome = live.onWelcome(() => void readChatPanels(chatId));
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !live.open) void readChatPanels(chatId);
    }, POLL_MS);
    return () => {
      offEvent();
      offWelcome();
      window.clearInterval(timer);
      releaseLive(chatId);
    };
  }, [chatId]);
  return { ...state, retry: () => readChatPanels(chatId) };
}

function patchList(chatId: string, change: (panels: PanelSummary[]) => PanelSummary[]) {
  const current = chatPanelsOf(chatId);
  setList(chatId, { ...current, status: current.status === "loading" ? "ready" : current.status, panels: change(current.panels) });
}

const nextTitle = (chatId: string, kind: PanelKind) => {
  const taken = new Set(chatPanelsOf(chatId).panels.map((panel) => panel.title));
  const base = panelKindNames[kind];
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`;
};

/* Makes a panel on the server and puts it on the chat's list; rejects with the server's sentence. */
export async function createPanel(chatId: string, kind: PanelKind, options: { title?: string; content?: AnyPanelContent } = {}): Promise<PanelSummary> {
  /* An empty panel is sent without content, so the server keeps its first version open for the first edits; content from elsewhere (an answer's plot) is kept as a sealed first version. */
  const row = await createPanelRow({ chat_id: chatId, type: kind, title: options.title?.trim() || nextTitle(chatId, kind), ...(options.content ? { content: options.content as unknown as Record<string, unknown> } : {}) });
  const made = summary(row);
  patchList(chatId, (panels) => [...panels.filter((panel) => panel.id !== made.id), made]);
  docs.set(made.id, {
    status: "ready",
    error: null,
    kind: made.kind,
    content: readContent(made.kind, row.current_content),
    revision: row.revision,
    versionNumber: row.version_number,
    versionOpen: row.version_open,
    savedAt: row.saved_at,
    save: "idle",
    saveError: null,
    conflict: null,
    generation: 0,
    recovered: false,
  });
  notify();
  return made;
}

export function renamePanel(chatId: string, id: string, title: string) {
  const before = chatPanelsOf(chatId).panels.find((panel) => panel.id === id);
  const next = title.trim();
  if (!before || !next || next === before.title) return;
  patchList(chatId, (panels) => panels.map((panel) => (panel.id === id ? { ...panel, title: next } : panel)));
  renamePanelRow(id, next).catch((error: unknown) => {
    patchList(chatId, (panels) => panels.map((panel) => (panel.id === id ? { ...panel, title: before.title } : panel)));
    toast({ title: "Could not rename the panel", description: failureSentence(error), tone: "failure" });
  });
}

/* Moves a panel to the trash: gone from the list at once, back with a toast if the server refuses; the toast's Undo restores it (and everyone in the chat hears both through panel.changed). It is deleted for good only from the trash. */
export function deletePanel(chatId: string, id: string) {
  const list = chatPanelsOf(chatId).panels;
  const at = list.findIndex((panel) => panel.id === id);
  if (at < 0) return;
  const removed = list[at];
  patchList(chatId, (panels) => panels.filter((panel) => panel.id !== id));
  cancelSave(id);
  forgetDraft(id);
  trashPanelRow(id).then(
    () => {
      docs.delete(id);
      notify();
      movedToTrashToast({ kind: "panel", id, title: removed.title, onRestored: () => void readChatPanels(chatId) });
    },
    (error: unknown) => {
      patchList(chatId, (panels) => {
        const next = [...panels];
        next.splice(Math.min(at, next.length), 0, removed);
        return next;
      });
      toast({ title: `Could not move ${removed.title} to the trash`, description: failureSentence(error), tone: "failure" });
    },
  );
}

/* ---------- A panel's document ---------- */

const DRAFT_PREFIX = "axya-panel-draft:";
type Draft = { content: AnyPanelContent; base: string | null; at: number };

function keepDraft(id: string, draft: Draft) {
  try {
    localStorage.setItem(DRAFT_PREFIX + id, JSON.stringify(draft));
  } catch {
    /* A browser that keeps nothing still saves to the server. */
  }
}
function readDraft(id: string): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_PREFIX + id);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function forgetDraft(id: string) {
  try {
    localStorage.removeItem(DRAFT_PREFIX + id);
  } catch {
    /* Nothing kept, nothing to forget. */
  }
}

const blank = (kind: PanelKind): PanelDocument => ({ status: "loading", error: null, kind, content: null, revision: null, versionNumber: 0, versionOpen: false, savedAt: null, save: "idle", saveError: null, conflict: null, generation: 0, recovered: false });

function setDoc(id: string, change: (doc: PanelDocument) => PanelDocument) {
  const current = docs.get(id);
  if (!current) return;
  docs.set(id, change(current));
  notify();
}

const opening = new Map<string, Promise<void>>();

/* Reads a panel's content (again, with `refresh`), bringing back a copy of unsaved edits this browser kept. */
export function openPanelDocument(id: string, refresh = false): Promise<void> {
  const running = opening.get(id);
  if (running) return running;
  const existing = docs.get(id);
  if (existing && existing.status === "ready" && !refresh) return Promise.resolve();
  if (!existing) docs.set(id, blank("note"));
  else if (existing.status === "error") setDoc(id, (doc) => ({ ...doc, status: "loading", error: null }));
  const request = getPanelRow(id)
    .then(
      (row) => {
        const kind = kindOfType(row.type);
        const draft = readDraft(id);
        const current = docs.get(id);
        /* Edits made here while the read was on its way win over it. */
        if (current && current.status === "ready" && current.save !== "idle" && current.save !== "saved") return;
        const recovered = Boolean(draft && !refresh);
        docs.set(id, {
          status: "ready",
          error: null,
          kind,
          content: recovered && draft ? readContent(kind, draft.content) : readContent(kind, row.current_content),
          revision: recovered && draft ? (draft.base ?? row.revision) : row.revision,
          versionNumber: row.version_number,
          versionOpen: row.version_open,
          savedAt: row.saved_at,
          save: recovered ? "unsaved" : "idle",
          saveError: null,
          conflict: null,
          generation: (current?.generation ?? 0) + (current?.status === "ready" ? 1 : 0),
          recovered,
        });
        notify();
        if (recovered) scheduleSave(id, 0);
      },
      (error: unknown) => {
        const current = docs.get(id);
        if (current?.status === "ready") return;
        docs.set(id, { ...(current ?? blank("note")), status: "error", error: failureSentence(error, "This panel could not be read.") });
        notify();
      },
    )
    .finally(() => opening.delete(id));
  opening.set(id, request);
  return request;
}

const emptyDoc = blank("note");

export function panelDocumentOf(id: string): PanelDocument {
  return docs.get(id) ?? emptyDoc;
}

/* A panel's document, read when first asked for. */
export function usePanelDocument(id: string | null) {
  const doc = useSyncExternalStore(subscribe, () => (id ? panelDocumentOf(id) : emptyDoc), () => emptyDoc);
  useEffect(() => {
    if (id) void openPanelDocument(id);
  }, [id]);
  return doc;
}

const timers = new Map<string, { timer: number; first: number }>();
const saving = new Map<string, Promise<void>>();

function cancelSave(id: string) {
  const pending = timers.get(id);
  if (pending) window.clearTimeout(pending.timer);
  timers.delete(id);
}

function scheduleSave(id: string, delay = DEBOUNCE_MS) {
  const pending = timers.get(id);
  const first = pending?.first ?? Date.now();
  if (pending) window.clearTimeout(pending.timer);
  const wait = Math.max(0, Math.min(delay, MAX_WAIT_MS - (Date.now() - first)));
  timers.set(id, { first, timer: window.setTimeout(() => void flushPanel(id), wait) });
}

/* An edit: the panel's new content, kept here and in this browser, saved shortly. */
export function editPanel(id: string, content: AnyPanelContent) {
  const doc = docs.get(id);
  if (!doc || doc.status !== "ready") return;
  docs.set(id, { ...doc, content, save: doc.conflict ? doc.save : "unsaved", saveError: null });
  keepDraft(id, { content, base: doc.revision, at: Date.now() });
  notify();
  if (!doc.conflict) scheduleSave(id);
}

/* Saves now what is unsaved (also "Save a version", with `checkpoint`), waiting for a save already on its way. */
export async function flushPanel(id: string, options: { checkpoint?: boolean; force?: boolean } = {}): Promise<void> {
  cancelSave(id);
  const running = saving.get(id);
  if (running) await running;
  const doc = docs.get(id);
  if (!doc || doc.status !== "ready" || !doc.content) return;
  if (doc.conflict && !options.force) return;
  if (!options.checkpoint && doc.save !== "unsaved" && doc.save !== "error") return;
  const sent = doc.content;
  setDoc(id, (current) => ({ ...current, save: "saving", saveError: null }));
  const request = savePanelContent(id, { content: sent as unknown as Record<string, unknown>, base: options.force ? (doc.conflict?.revision ?? doc.revision) : doc.revision, checkpoint: options.checkpoint })
    .then(
      (saved) => {
        const current = docs.get(id);
        if (!current) return;
        const changedSince = current.content !== sent;
        docs.set(id, { ...current, revision: saved.revision, versionNumber: saved.version_number, versionOpen: saved.version_open, savedAt: saved.saved_at, save: changedSince ? "unsaved" : "saved", saveError: null, conflict: null, recovered: false });
        if (changedSince) {
          keepDraft(id, { content: current.content as AnyPanelContent, base: saved.revision, at: Date.now() });
          scheduleSave(id);
        } else forgetDraft(id);
        notify();
        touchList(id, saved.revision, saved.version_number, saved.version_open, saved.saved_at);
      },
      (error: unknown) => {
        /* The note became one edited together while this page saved it on its own: the shared document is its content now, so this copy steps aside and the note opens shared. */
        if (error instanceof ApiError && error.status === 409 && error.body?.code === "live") {
          cancelSave(id);
          forgetDraft(id);
          setDoc(id, (current) => ({ ...current, save: "idle", saveError: null }));
          void openPanelDocument(id, true);
          return;
        }
        if (error instanceof ApiError && error.status === 409 && error.body?.code === "conflict") {
          setDoc(id, (current) => ({ ...current, save: "unsaved", conflict: { revision: String(error.body?.revision ?? ""), message: error.message } }));
          return;
        }
        const message = failureSentence(error, "The panel could not be saved.");
        setDoc(id, (current) => ({ ...current, save: "error", saveError: message }));
        /* Only an unreachable server or a busy one is worth trying again by itself. */
        if (!(error instanceof ApiError) || error.unreachable || error.status === 429 || error.status >= 500) scheduleSave(id, RETRY_MS);
      },
    )
    .finally(() => saving.delete(id));
  saving.set(id, request);
  return request;
}

/* Saves every listed panel that has unsaved edits, so a question asks about what is on screen. */
export async function flushPanels(ids: readonly string[]) {
  await Promise.all(ids.map((id) => (docs.get(id)?.save === "unsaved" || docs.get(id)?.save === "error" || saving.has(id) ? flushPanel(id) : undefined)));
}

function touchList(id: string, revision: string, versionNumber: number, versionOpen: boolean, savedAt: string) {
  for (const [chatId, list] of lists) {
    if (!list.panels.some((panel) => panel.id === id)) continue;
    setList(chatId, { ...list, panels: list.panels.map((panel) => (panel.id === id ? { ...panel, revision, version_number: versionNumber, version_open: versionOpen, saved_at: savedAt, last_modified_at: savedAt } : panel)) });
  }
}

/* The conflict, settled: keep mine saves it as a new version over theirs (theirs stays in History); take theirs drops my edits and reads theirs. */
export function keepMine(id: string) {
  return flushPanel(id, { force: true });
}
export function takeTheirs(id: string) {
  cancelSave(id);
  forgetDraft(id);
  setDoc(id, (doc) => ({ ...doc, save: "idle", conflict: null }));
  return openPanelDocument(id, true);
}

/* Restores a version: a new version on the server, taken in here at once. */
export async function restorePanel(id: string, versionId: string) {
  await flushPanel(id);
  const restored = await restorePanelVersion(id, versionId);
  cancelSave(id);
  forgetDraft(id);
  setDoc(id, (doc) => ({ ...doc, content: readContent(doc.kind, restored.content), revision: restored.revision, versionNumber: restored.version_number, versionOpen: restored.version_open, savedAt: restored.saved_at, save: "saved", saveError: null, conflict: null, generation: doc.generation + 1 }));
  touchList(id, restored.revision, restored.version_number, restored.version_open, restored.saved_at);
  return restored;
}

/* Whatever is unsaved goes before the page does; the copy in this browser covers a save that does not arrive. */
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    for (const id of timers.keys()) void flushPanel(id);
  });
}
