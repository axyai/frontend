"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { failureSentence } from "@razzui/ui/lib/failure";
import { deleteTrashRows, emptyTrashRows, listTrashRows, restoreTrashRow, restoreTrashRows, type ItemRef, type RestoreRow, type TrashKind, type TrashRow } from "@/lib/api/trash";

/* The trash as Axya's pages see it (backend/src/trash): the page's list with every write optimistic and put back with the server's own sentence when refused, and the toast every "Move to trash" in the app raises, whose Undo restores the thing at once. What a restore changes elsewhere (the sidebar's lists, a chat's panels and papers) is told to whoever asked through `onRestored`, and to the rest of the app through the live events the server sends. */

export const TRASH_NOUN: Record<TrashKind, { one: string; other: string }> = {
  chat: { one: "chat", other: "chats" },
  project: { one: "project", other: "projects" },
  panel: { one: "panel", other: "panels" },
  paper: { one: "paper", other: "papers" },
  recording: { one: "recording", other: "recordings" },
};

/* A restore that could not put the thing back where it was says so, in the server's sentence. */
export function restoredNotice(result: RestoreRow) {
  if (result.moved && result.message) toast({ title: "Restored somewhere else", description: result.message, tone: "warning", duration: 8000 });
}

const restoreListeners = new Set<(result: RestoreRow) => void>();
/* Anything that shows a restorable thing (the sidebar store, a chat's panels) hears every restore made on this page. */
export function onAxyaRestored(listener: (result: RestoreRow) => void) {
  restoreListeners.add(listener);
  return () => {
    restoreListeners.delete(listener);
  };
}
const announce = (result: RestoreRow) => restoreListeners.forEach((listener) => listener(result));
/* The sidebar's count follows a move to the trash and its toast's Undo: the list is read again, quietly, once it has been read at all. The page's own restores and deletes change the list themselves. */
const recount = () => {
  if (trashState().status === "ready") void readTrash(true);
};

/* The toast after a move to the trash: its Undo restores the thing at once; a refused undo says why. */
export function movedToTrashToast(input: { kind: TrashKind; id: string; title: string; onRestored?: (result: RestoreRow) => void }) {
  recount();
  toast({
    title: `Moved ${input.title ? `“${input.title}”` : `the ${TRASH_NOUN[input.kind].one}`} to the trash`,
    description: "It stays there for 30 days.",
    action: {
      label: "Undo",
      onClick: () => {
        restoreTrashRow(input.kind, input.id).then(
          (result) => {
            input.onRestored?.(result);
            announce(result);
            recount();
            restoredNotice(result);
          },
          (error: unknown) => toast({ title: "Could not undo", description: failureSentence(error), tone: "failure" }),
        );
      },
    },
  });
}

/* The same for several things moved at once: one toast, and one Undo for all of them. */
export function movedManyToTrashToast(refs: ItemRef[]) {
  if (refs.length === 0) return;
  const kinds = new Set(refs.map((ref) => ref.kind));
  const noun = kinds.size === 1 ? TRASH_NOUN[refs[0].kind] : { one: "item", other: "items" };
  recount();
  toast({
    title: `Moved ${refs.length} ${refs.length === 1 ? noun.one : noun.other} to the trash`,
    description: "They stay there for 30 days.",
    action: {
      label: "Undo",
      onClick: () => {
        restoreTrashRows(refs).then(
          ({ results }) => {
            for (const result of results) if (result.ok) announce(result as unknown as RestoreRow);
            recount();
            const refused = results.filter((result) => !result.ok);
            if (refused.length) toast({ title: `Could not restore ${refused.length} of them`, description: (refused[0] as { message: string }).message, tone: "failure" });
          },
          (error: unknown) => toast({ title: "Could not undo", description: failureSentence(error), tone: "failure" }),
        );
      },
    },
  });
}

/* ---------- The trash page's list ---------- */

export type TrashState = { status: "loading" | "ready" | "error"; items: TrashRow[]; error: string | null; refreshing: boolean; retention: number };

let state: TrashState = { status: "loading", items: [], error: null, refreshing: false, retention: 30 };
const listeners = new Set<() => void>();
const set = (patch: Partial<TrashState>) => {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
};
let reading: Promise<void> | null = null;

/* The list as it stands, for code outside React (and tests). */
export const trashState = (): TrashState => state;

/* `quiet` is a read nobody asked for (the sidebar's count after something was moved to the trash): a failure leaves what is shown and says nothing. */
export function readTrash(quiet = false): Promise<void> {
  if (reading) return reading;
  if (state.status === "ready") set({ refreshing: true });
  reading = listTrashRows()
    .then(
      (page) => set({ status: "ready", items: page.items, retention: page.retention_days, error: null, refreshing: false }),
      (error: unknown) => {
        if (state.status === "ready") {
          set({ refreshing: false });
          if (!quiet) toast({ title: "Could not refresh the trash", description: failureSentence(error), tone: "failure" });
        } else if (!quiet) set({ status: "error", error: failureSentence(error, "The trash could not be read."), refreshing: false });
      },
    )
    .finally(() => {
      reading = null;
    });
  return reading;
}

export function retryTrash() {
  set({ status: state.status === "ready" ? "ready" : "loading", error: null });
  return readTrash();
}

export function useTrash(): TrashState {
  useEffect(() => {
    void readTrash();
  }, []);
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => state,
  );
}

/* How many things are in the trash, for the sidebar's Trash entry: the trash page's own list, read when the rail first shows (`enabled`: a signed-in person), read again quietly after anything is moved to the trash or brought back by a toast's Undo, and changed at once by the page's own restores and deletes. Nothing until the first read answers. */
export function useTrashCount(enabled: boolean): number {
  useEffect(() => {
    if (enabled && state.status !== "ready") void readTrash(true);
  }, [enabled]);
  const count = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => (state.status === "ready" ? state.items.length : 0),
    () => 0,
  );
  return enabled ? count : 0;
}

const keyOf = (ref: ItemRef) => `${ref.kind}:${ref.id}`;
const take = (refs: ItemRef[]) => {
  const keys = new Set(refs.map(keyOf));
  const before = state.items;
  set({ items: before.filter((item) => !keys.has(keyOf(item))) });
  return before;
};
/* Puts back the rows the server refused, where they were. */
const putBack = (before: TrashRow[], refused: ItemRef[]) => {
  const keys = new Set(refused.map(keyOf));
  const present = new Set(state.items.map(keyOf));
  set({ items: before.filter((item) => present.has(keyOf(item)) || keys.has(keyOf(item))) });
};

/* Restores, shows the result, and resolves with what came back where it was not. A refused item returns to the list with the server's sentence. */
export async function restoreTrashItems(refs: ItemRef[]): Promise<RestoreRow[]> {
  if (refs.length === 0) return [];
  const before = take(refs);
  try {
    const { results } = await restoreTrashRows(refs);
    const refused = results.filter((result) => !result.ok);
    const done = results.filter((result) => result.ok) as Extract<(typeof results)[number], { ok: true }>[];
    if (refused.length) {
      putBack(before, refused);
      toast({ title: refused.length === 1 ? "Could not restore one item" : `Could not restore ${refused.length} items`, description: (refused[0] as { message: string }).message, tone: "failure" });
    }
    const rows = done.map((result) => result as unknown as RestoreRow);
    rows.forEach(announce);
    return rows;
  } catch (error) {
    putBack(before, refs);
    toast({ title: "Could not restore", description: failureSentence(error), tone: "failure" });
    return [];
  }
}

export async function deleteTrashItems(refs: ItemRef[]): Promise<number> {
  if (refs.length === 0) return 0;
  const before = take(refs);
  try {
    const { results } = await deleteTrashRows(refs);
    const refused = results.filter((result) => !result.ok);
    if (refused.length) {
      putBack(before, refused);
      toast({ title: refused.length === 1 ? "One item was not deleted" : `${refused.length} items were not deleted`, description: (refused[0] as { message: string }).message, tone: "failure" });
    }
    return results.length - refused.length;
  } catch (error) {
    putBack(before, refs);
    toast({ title: "Could not delete forever", description: failureSentence(error), tone: "failure" });
    return 0;
  }
}

/* Deletes for good everything the person may; what they may only restore stays, and the list is read again to show it. */
export async function emptyTrash(): Promise<{ deleted: number; kept: number } | null> {
  const before = take(state.items.filter((item) => item.can_delete_forever));
  try {
    const result = await emptyTrashRows();
    void readTrash();
    return result;
  } catch (error) {
    set({ items: before });
    toast({ title: "Could not empty the trash", description: failureSentence(error), tone: "failure" });
    return null;
  }
}
