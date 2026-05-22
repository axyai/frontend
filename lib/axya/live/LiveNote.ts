"use client";

import { useCallback, useSyncExternalStore } from "react";
import * as Y from "yjs";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import * as syncProtocol from "y-protocols/sync";
import * as awarenessProtocol from "y-protocols/awareness";
import { acquireLive, releaseLive, type LiveConnection, type LiveEvent } from "@/lib/axya/live/LiveConnection";
import { decodeFrame, encodeFrame, FRAME_AWARENESS, FRAME_SYNC } from "@/lib/axya/live/LiveProtocol";

/* A note edited together: its Yjs document and cursors (awareness), synced with the server over the chat's live connection (LiveConnection.ts) with the standard Yjs sync and awareness protocols, each frame tagged with the panel's id (the backend's yjs/live-docs.service.ts). On every (re)connect it joins again and runs the sync both ways, so edits made offline merge when the line comes back. The server can refuse: `too_large` (the change was not kept: the note starts again from the server's copy), `read_only` (a reader), `plan` (the chat owner's plan stopped including collaboration: the note goes back to saving on its own), `missing`. */


export type LiveNoteStatus = "joining" | "synced" | "offline" | "refused";
export type LiveNoteRefusal = { reason: string; message: string };

export class LiveNote {
  doc = new Y.Doc();
  awareness = new awarenessProtocol.Awareness(this.doc);
  status: LiveNoteStatus = "joining";
  canEdit = false;
  refusal: LiveNoteRefusal | null = null;
  /* Bumps when the document is replaced (a refused change), so an editor bound to the old one starts again. */
  generation = 0;
  private readonly watchers = new Set<() => void>();
  private readonly cleanups: (() => void)[] = [];
  private destroyed = false;

  constructor(
    readonly connection: LiveConnection,
    readonly panelId: string,
  ) {
    this.bind();
    this.cleanups.push(
      connection.onWelcome(() => this.join()),
      connection.on((event) => this.event(event)),
      connection.onBinary((_kind, bytes) => this.frame(bytes)),
      connection.watch(() => {
        if (!connection.open && this.status === "synced") this.setStatus("offline");
      }),
    );
    if (connection.open) this.join();
  }

  private bind() {
    const doc = this.doc;
    const awareness = this.awareness;
    doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === this || this.doc !== doc || !this.canEdit) return;
      const encoder = encoding.createEncoder();
      syncProtocol.writeUpdate(encoder, update);
      this.connection.sendBinary(encodeFrame(FRAME_SYNC, this.panelId, encoding.toUint8Array(encoder)));
    });
    awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] }, origin: unknown) => {
      if (origin === this || this.awareness !== awareness) return;
      const changed = [...added, ...updated, ...removed].filter((client) => client === doc.clientID);
      if (!changed.length) return;
      this.connection.sendBinary(encodeFrame(FRAME_AWARENESS, this.panelId, awarenessProtocol.encodeAwarenessUpdate(awareness, changed)));
    });
  }

  watch(watcher: () => void) {
    this.watchers.add(watcher);
    return () => {
      this.watchers.delete(watcher);
    };
  }

  private setStatus(status: LiveNoteStatus) {
    this.status = status;
    /* Offline, the others' carets would stand still where they last were while they keep writing; they go until the line is back and each announces itself again. */
    if (status === "offline") {
      const others = [...this.awareness.getStates().keys()].filter((client) => client !== this.doc.clientID);
      if (others.length) awarenessProtocol.removeAwarenessStates(this.awareness, others, this);
    }
    this.watchers.forEach((watch) => watch());
  }

  private join() {
    if (this.destroyed || this.status === "refused") return;
    if (this.status === "synced") this.setStatus("offline");
    this.connection.send({ type: "doc.join", panel_id: this.panelId });
  }

  private event(event: LiveEvent) {
    if (event.panel_id !== this.panelId) return;
    if (event.type === "doc.joined") {
      this.canEdit = event.can_edit === true;
      const encoder = encoding.createEncoder();
      syncProtocol.writeSyncStep1(encoder, this.doc);
      this.connection.sendBinary(encodeFrame(FRAME_SYNC, this.panelId, encoding.toUint8Array(encoder)));
      /* The server sent its state vector with doc.joined; answering it (in `frame`) sends what this page wrote while it was away, so offline edits merge. */
      if (this.awareness.getLocalState()) this.connection.sendBinary(encodeFrame(FRAME_AWARENESS, this.panelId, awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])));
      this.watchers.forEach((watch) => watch());
    } else if (event.type === "doc.refused") {
      const refusal = { reason: String(event.reason), message: String(event.message ?? "") };
      if (refusal.reason === "too_large") {
        /* The change was not kept on the server: start again from its copy. */
        this.refusal = refusal;
        this.reset();
        this.connection.send({ type: "doc.leave", panel_id: this.panelId });
        this.status = "joining";
        this.join();
        return;
      }
      if (refusal.reason === "read_only") {
        this.canEdit = false;
        this.refusal = refusal;
        this.watchers.forEach((watch) => watch());
        return;
      }
      this.refusal = refusal;
      this.setStatus("refused");
    }
  }

  private frame(bytes: Uint8Array) {
    const frame = decodeFrame(bytes);
    if (!frame || frame.panelId !== this.panelId) return;
    if (frame.kind === FRAME_SYNC) {
      const decoder = decoding.createDecoder(frame.body);
      const encoder = encoding.createEncoder();
      const type = syncProtocol.readSyncMessage(decoder, encoder, this.doc, this);
      if (encoding.length(encoder) > 0) this.connection.sendBinary(encodeFrame(FRAME_SYNC, this.panelId, encoding.toUint8Array(encoder)));
      if (type === syncProtocol.messageYjsSyncStep2 && this.status !== "synced") this.setStatus("synced");
    } else if (frame.kind === FRAME_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(this.awareness, frame.body, this);
    }
  }

  /* A fresh, empty document in place of the current one. */
  private reset() {
    const local = this.awareness.getLocalState();
    this.awareness.destroy();
    this.doc.destroy();
    this.doc = new Y.Doc();
    this.awareness = new awarenessProtocol.Awareness(this.doc);
    if (local) this.awareness.setLocalState(local);
    this.bind();
    this.generation += 1;
  }

  destroy() {
    this.destroyed = true;
    this.cleanups.forEach((cleanup) => cleanup());
    this.connection.send({ type: "doc.leave", panel_id: this.panelId });
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], this);
    this.awareness.destroy();
    this.doc.destroy();
  }
}

/* ---------- One shared document per open note, held while a desk shows it ---------- */

type NoteEntry = { note: LiveNote; holders: number; snapshot: { note: LiveNote; version: number } };
const notes = new Map<string, NoteEntry>();

function holdNote(chatId: string, panelId: string): NoteEntry {
  const key = `${chatId}:${panelId}`;
  let entry = notes.get(key);
  if (!entry) {
    const note = new LiveNote(acquireLive(chatId), panelId);
    const created: NoteEntry = { note, holders: 0, snapshot: { note, version: 0 } };
    note.watch(() => {
      created.snapshot = { note, version: created.snapshot.version + 1 };
    });
    notes.set(key, created);
    entry = created;
  }
  entry.holders += 1;
  return entry;
}

function dropNote(chatId: string, panelId: string) {
  const key = `${chatId}:${panelId}`;
  const entry = notes.get(key);
  if (!entry) return;
  entry.holders -= 1;
  if (entry.holders > 0) return;
  notes.delete(key);
  entry.note.destroy();
  releaseLive(chatId);
}

/* The note's shared document while the component is mounted (null when `chatId` is null: the note is not shared); re-renders on every change of its state. */
export function useLiveNote(chatId: string | null, panelId: string): LiveNote | null {
  const key = chatId ? `${chatId}:${panelId}` : null;
  /* Stable per note, so a re-render never leaves and joins the note again. */
  const subscribe = useCallback(
    (notify: () => void) => {
      if (!chatId) return () => undefined;
      const entry = holdNote(chatId, panelId);
      const off = entry.note.watch(notify);
      notify();
      return () => {
        off();
        dropNote(chatId, panelId);
      };
    },
    [chatId, panelId],
  );
  const snapshot = useSyncExternalStore(subscribe, () => (key ? (notes.get(key)?.snapshot ?? null) : null), () => null);
  return snapshot?.note ?? null;
}
