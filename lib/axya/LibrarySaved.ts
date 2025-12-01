"use client";

import { useEffect, useSyncExternalStore } from "react";
import { savedIds, type LibraryItem } from "@/lib/api/library";

/* Which papers from search are in the person's own library, shared by every Save button on the page and kept in step by the library view: search id to library item id. A page of results is checked in one request (GET /library/saved); saving or removing a paper anywhere on the page updates the map at once. A search id is matched by itself, by its DOI, and by its arXiv id, as the server matches it. */

const saved = new Map<string, string | null>();
const listeners = new Set<() => void>();
let version = 0;
const publish = () => {
  version += 1;
  for (const listener of listeners) listener();
};

/* The ways a paper can be named by search: its id, doi:<lowercased DOI>, arxiv:<id>. */
function namesOf(paper: { key?: string; id?: string; doi: string | null; arxiv_id: string | null }): string[] {
  return [paper.key ?? paper.id ?? null, paper.doi ? `doi:${paper.doi.toLowerCase()}` : null, paper.arxiv_id ? `arxiv:${paper.arxiv_id}` : null].filter((name): name is string => Boolean(name));
}

const normal = (id: string) => (id.startsWith("doi:") ? id.toLowerCase() : id.replace(/^(arxiv:.+?)v\d+$/i, "$1"));

export function rememberSaved(item: LibraryItem) {
  for (const name of namesOf(item.paper)) saved.set(normal(name), item.id);
  publish();
}

export function forgetSaved(item: LibraryItem) {
  for (const name of namesOf(item.paper)) saved.set(normal(name), null);
  publish();
}

/* Marks a search result saved as the given item, before or without the item's full row. */
export function markSaved(id: string, itemId: string | null) {
  saved.set(normal(id), itemId);
  publish();
}

/* The library item a search result is saved as; null when it is not saved; undefined while not yet known. */
export function savedItemOf(paper: { id: string; doi: string | null; arxiv_id: string | null }): string | null | undefined {
  for (const name of namesOf(paper)) {
    const entry = saved.get(normal(name));
    if (entry) return entry;
  }
  /* The server's answer for the result's own id covers its DOI and arXiv id too. */
  return saved.get(normal(paper.id)) === null ? null : undefined;
}

/* Re-renders on any change to the map. */
export function useSavedVersion() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => version,
    () => 0,
  );
}

/* Checks a page of results once; what was asked and not found is recorded as not saved. A failed check leaves them unknown, and the Save buttons still work. */
export function useSavedCheck(ids: string[]) {
  const key = ids.join(",");
  useEffect(() => {
    const wanted = key ? key.split(",").filter((id) => !saved.has(normal(id))) : [];
    if (!wanted.length) return;
    const controller = new AbortController();
    const chunks: string[][] = [];
    for (let index = 0; index < wanted.length; index += 100) chunks.push(wanted.slice(index, index + 100));
    void Promise.all(
      chunks.map((chunk) =>
        savedIds(chunk, null, controller.signal).then(({ saved: found }) => {
          for (const id of chunk) if (!saved.get(normal(id))) saved.set(normal(id), found[id] ?? null);
        }),
      ),
    ).then(publish, () => undefined);
    return () => controller.abort();
  }, [key]);
}
