"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as Y from "yjs";
import type { CodeRemote } from "@razzui/ui/content/CodeEditor";
import type { EditorSelection } from "@razzui/ui/content/CodeEditorCommands";
import type { LiveNote } from "@/lib/axya/live/LiveNote";
import { axyaMe } from "@/lib/axya/Me";

/* A code panel edited together: its source is the shared document's Y.Text `code` and its language the Y.Map `meta`'s `language` (the backend's yjs/shared-doc.ts), carried by the same live document as a note (LiveNote.ts). The editor's text is the shared text; an edit becomes the smallest change to it, so two people typing in different places never overwrite each other. Undo and redo are Yjs's own, over this person's changes only, so nobody undoes another's typing. Each person's selection goes out as the cursor the server passes on (two relative positions, the name from their account), and the others' come back as the editor's remote marks. */

const LOCAL = Symbol("this page");

export type SharedCode = {
  language: string;
  source: string;
  setSource: (source: string) => void;
  setLanguage: (language: string) => void;
  history: { undo: () => void; redo: () => void };
  remotes: CodeRemote[];
  onSelectionChange: (selection: EditorSelection) => void;
};

/* The smallest change that turns `before` into `after`, applied to the shared text. */
function applyDiff(text: Y.Text, before: string, after: string) {
  let start = 0;
  const shortest = Math.min(before.length, after.length);
  while (start < shortest && before.charCodeAt(start) === after.charCodeAt(start)) start += 1;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before.charCodeAt(endBefore - 1) === after.charCodeAt(endAfter - 1)) {
    endBefore -= 1;
    endAfter -= 1;
  }
  if (endBefore > start) text.delete(start, endBefore - start);
  if (endAfter > start) text.insert(start, after.slice(start, endAfter));
}

export function useSharedCode(note: LiveNote): SharedCode {
  const doc = note.doc;
  const text = useMemo(() => doc.getText("code"), [doc]);
  const meta = useMemo(() => doc.getMap("meta"), [doc]);
  /* The text and language as the document holds them, read again on every change to either. */
  const subscribe = useCallback(
    (notify: () => void) => {
      text.observe(notify);
      meta.observe(notify);
      return () => {
        text.unobserve(notify);
        meta.unobserve(notify);
      };
    },
    [text, meta],
  );
  const source = useSyncExternalStore(subscribe, () => text.toJSON(), () => "");
  const stored = useSyncExternalStore(subscribe, () => meta.get("language"), () => undefined);
  const language = typeof stored === "string" ? stored : "plaintext";

  /* Made and ended by the effect itself, so a development double mount never leaves a destroyed one in use. */
  const undo = useRef<Y.UndoManager | null>(null);
  useEffect(() => {
    const manager = new Y.UndoManager(text, { trackedOrigins: new Set([LOCAL]), captureTimeout: 500 });
    undo.current = manager;
    return () => {
      manager.destroy();
      if (undo.current === manager) undo.current = null;
    };
  }, [text]);

  /* The others' selections, read again whenever someone's cursor moves. */
  const awareness = note.awareness;
  const [remotes, setRemotes] = useState<CodeRemote[]>([]);
  useEffect(() => {
    const read = () => {
      const out: CodeRemote[] = [];
      awareness.getStates().forEach((state, client) => {
        if (client === doc.clientID) return;
        const cursor = (state as { cursor?: { anchor?: unknown; head?: unknown } | null; user?: { name?: string } }).cursor;
        const name = (state as { user?: { name?: string } }).user?.name ?? "Someone";
        if (!cursor?.anchor || !cursor.head) return;
        const anchor = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(cursor.anchor), doc);
        const head = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(cursor.head), doc);
        if (!anchor || !head) return;
        out.push({ name, from: Math.min(anchor.index, head.index), to: Math.max(anchor.index, head.index) });
      });
      setRemotes(out);
    };
    read();
    awareness.on("change", read);
    text.observe(read);
    return () => {
      awareness.off("change", read);
      text.unobserve(read);
    };
  }, [awareness, doc, text]);

  return {
    language,
    source,
    setSource: (next) => {
      const before = text.toJSON();
      if (next === before) return;
      doc.transact(() => applyDiff(text, before, next), LOCAL);
    },
    setLanguage: (next) => doc.transact(() => meta.set("language", next), LOCAL),
    history: { undo: () => void undo.current?.undo(), redo: () => void undo.current?.redo() },
    remotes,
    onSelectionChange: (selection) => {
      const at = (index: number) => Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(text, Math.min(index, text.length)));
      if (!awareness.getLocalState()?.user) awareness.setLocalStateField("user", { name: axyaMe()?.name ?? "" });
      awareness.setLocalStateField("cursor", { anchor: at(selection.backward ? selection.to : selection.from), head: at(selection.backward ? selection.from : selection.to) });
    },
  };
}
