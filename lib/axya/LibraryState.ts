"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { failureSentence } from "@razzui/ui/lib/failure";
import {
  bulkItems,
  createFolder,
  createTag,
  deleteFolder,
  deleteTag,
  getItem,
  getLibrary,
  listItems,
  mergeTag,
  removeItem,
  updateFolder,
  updateItem,
  updateItemPaper,
  updateTag,
  type BulkAction,
  type LibraryFolder,
  type LibraryItem,
  type LibraryOverview,
  type LibraryQuery,
  type LibraryTag,
  type ReadStatus,
  type TagColor,
} from "@/lib/api/library";
import { forgetSaved, rememberSaved } from "@/lib/axya/LibrarySaved";

/* The library page's data: the overview (folders, tags, counts), the list for the query in the address (fifty a page, Load more for the rest), and every write. Writes are optimistic: the list and the open paper change at once, the server is asked, and a refusal puts them back with the server's own sentence in a toast. A paper whose star or reading state changes stays in a list it no longer matches until the next read, so nothing jumps from under the pointer. While imported papers are being matched with the indexes, the overview and the list are read again every few seconds. */

const PER_PAGE = 50;
const MATCH_POLL_MS = 4000;

export type ListState = {
  key: string;
  status: "loading" | "ready" | "error";
  items: LibraryItem[];
  total: number;
  page: number;
  hasMore: boolean;
  error: string | null;
};

/* `project` is the library the state was read for; a state for another library reads as loading. */
type OverviewState = { project: string | null; status: "loading" | "ready" | "error"; data: LibraryOverview | null; error: string | null };

const keyOf = (query: LibraryQuery) => JSON.stringify(query);

/* `enabled` is false while the page shows Search: nothing is read until the library is shown. */
export function useLibraryState(query: LibraryQuery, enabled = true) {
  const key = keyOf(query);
  const [stored, setOverview] = useState<OverviewState>({ project: null, status: "loading", data: null, error: null });
  const [list, setList] = useState<ListState>({ key: "", status: "loading", items: [], total: 0, page: 0, hasMore: false, error: null });
  const [extra, setExtra] = useState<Record<string, LibraryItem>>({});
  const [attempt, setAttempt] = useState(0);
  const [moreBusy, setMoreBusy] = useState(false);
  const project = query.project;
  const overview: OverviewState = stored.project === project ? stored : { project, status: "loading", data: null, error: null };

  /* The overview, for this library. */
  const readOverview = useCallback(
    (signal?: AbortSignal) =>
      getLibrary(project, signal).then(
        (data) => setOverview({ project, status: "ready", data, error: null }),
        (reason: unknown) => {
          if (signal?.aborted) return;
          setOverview((current) => (current.data && current.project === project ? current : { project, status: "error", data: null, error: failureSentence(reason, "The library could not be read.") }));
        },
      ),
    [project],
  );
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void readOverview(controller.signal);
    return () => controller.abort();
  }, [readOverview, attempt, enabled]);

  /* The first page of the list for this query; the previous list stays (dimmed by the page) until it arrives. */
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    listItems(JSON.parse(key) as LibraryQuery, 1, PER_PAGE, controller.signal).then(
      (page) => {
        setList({ key, status: "ready", items: page.items, total: page.total, page: 1, hasMore: page.has_more, error: null });
        for (const item of page.items) rememberSaved(item);
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return;
        setList((current) => ({ ...current, key, status: "error", error: failureSentence(reason, "The papers could not be read.") }));
      },
    );
    return () => controller.abort();
  }, [key, attempt, enabled]);

  const loadMore = useCallback(() => {
    if (moreBusy || !list.hasMore || list.key !== key) return;
    setMoreBusy(true);
    listItems(JSON.parse(key) as LibraryQuery, list.page + 1, PER_PAGE).then(
      (page) => {
        setMoreBusy(false);
        setList((current) => {
          if (current.key !== key) return current;
          const known = new Set(current.items.map((item) => item.id));
          return { ...current, items: [...current.items, ...page.items.filter((item) => !known.has(item.id))], page: page.page, hasMore: page.has_more, total: page.total };
        });
      },
      (reason: unknown) => {
        setMoreBusy(false);
        toast({ title: "Could not load more papers", description: failureSentence(reason), tone: "failure" });
      },
    );
  }, [moreBusy, list, key]);

  /* After a write, the counts are read again, a moment later so several quick writes share one read. */
  const recount = useRef<number | null>(null);
  const refreshOverview = useCallback(() => {
    if (recount.current) window.clearTimeout(recount.current);
    recount.current = window.setTimeout(() => void readOverview(), 400);
  }, [readOverview]);
  useEffect(() => () => {
    if (recount.current) window.clearTimeout(recount.current);
  }, []);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);

  /* While imports are being matched, read again every few seconds until none are. */
  const matching = overview.data?.counts.matching ?? 0;
  useEffect(() => {
    if (!matching || !enabled) return;
    const timer = window.setTimeout(reload, MATCH_POLL_MS);
    return () => window.clearTimeout(timer);
  }, [matching, reload, overview.data, enabled]);

  // ----- Items -----

  const replaceItem = useCallback((next: LibraryItem) => {
    setList((current) => ({ ...current, items: current.items.map((item) => (item.id === next.id ? next : item)) }));
    setExtra((current) => (current[next.id] ? { ...current, [next.id]: next } : current));
  }, []);

  const findItem = useCallback((id: string) => list.items.find((item) => item.id === id) ?? extra[id] ?? null, [list.items, extra]);

  /* A paper the list does not hold (an address that names it), read on its own. */
  const fetchItem = useCallback((id: string, signal?: AbortSignal) =>
    getItem(id, signal).then((item) => {
      setExtra((current) => ({ ...current, [item.id]: item }));
      return item;
    }), []);

  /* Changes one paper at once and on the server; a refusal puts it back. */
  const patchItem = useCallback(
    async (id: string, patch: Partial<Pick<LibraryItem, "note" | "read_status" | "starred" | "cite_key" | "folder_ids" | "tag_ids">>, what = "The change was not saved") => {
      const before = findItem(id);
      if (!before) return false;
      replaceItem({ ...before, ...patch });
      try {
        const saved = await updateItem(id, patch);
        replaceItem(saved);
        if (patch.folder_ids || patch.tag_ids || patch.starred !== undefined || patch.read_status) refreshOverview();
        return true;
      } catch (reason) {
        replaceItem(before);
        toast({ title: what, description: failureSentence(reason), tone: "failure" });
        return false;
      }
    },
    [findItem, replaceItem, refreshOverview],
  );

  const editPaper = useCallback(
    async (id: string, body: Parameters<typeof updateItemPaper>[1]) => {
      try {
        replaceItem(await updateItemPaper(id, body));
        return true;
      } catch (reason) {
        toast({ title: "The details were not saved", description: failureSentence(reason), tone: "failure" });
        return false;
      }
    },
    [replaceItem],
  );

  /* Removes papers from the list at once; a refusal brings them back. */
  const removeItems = useCallback(
    async (ids: string[]) => {
      const removed = list.items.filter((item) => ids.includes(item.id));
      setList((current) => ({ ...current, items: current.items.filter((item) => !ids.includes(item.id)), total: Math.max(0, current.total - removed.length) }));
      try {
        if (ids.length === 1) await removeItem(ids[0]);
        else await bulkItems(project, { action: "remove", item_ids: ids });
        for (const item of removed) forgetSaved(item);
        refreshOverview();
        return true;
      } catch (reason) {
        setList((current) => ({ ...current, items: [...removed, ...current.items.filter((item) => !ids.includes(item.id))], total: current.total + removed.length }));
        toast({ title: ids.length === 1 ? "The paper was not removed" : "The papers were not removed", description: failureSentence(reason), tone: "failure" });
        return false;
      }
    },
    [list.items, project, refreshOverview],
  );

  /* One action on several papers: the list changes at once, then the server; a refusal reads the list again. */
  const bulk = useCallback(
    async (action: Exclude<BulkAction, "remove">, ids: string[], options: { folderId?: string; tagId?: string; status?: ReadStatus } = {}) => {
      const change = (item: LibraryItem): LibraryItem => {
        if (!ids.includes(item.id)) return item;
        switch (action) {
          case "add_to_folder":
            return item.folder_ids.includes(options.folderId!) ? item : { ...item, folder_ids: [...item.folder_ids, options.folderId!] };
          case "remove_from_folder":
            return { ...item, folder_ids: item.folder_ids.filter((id) => id !== options.folderId) };
          case "tag":
            return item.tag_ids.includes(options.tagId!) ? item : { ...item, tag_ids: [...item.tag_ids, options.tagId!] };
          case "untag":
            return { ...item, tag_ids: item.tag_ids.filter((id) => id !== options.tagId) };
          case "set_status":
            return { ...item, read_status: options.status! };
          case "star":
          case "unstar":
            return { ...item, starred: action === "star" };
        }
      };
      setList((current) => ({ ...current, items: current.items.map(change) }));
      setExtra((current) => Object.fromEntries(Object.entries(current).map(([id, item]) => [id, change(item)])));
      try {
        const result = await bulkItems(project, { action, item_ids: ids, folder_id: options.folderId, tag_id: options.tagId, read_status: options.status });
        refreshOverview();
        return result.changed;
      } catch (reason) {
        toast({ title: "The change was not made", description: failureSentence(reason), tone: "failure" });
        reload();
        return null;
      }
    },
    [project, refreshOverview, reload],
  );

  // ----- Folders and tags -----

  const setFolders = (change: (folders: LibraryFolder[]) => LibraryFolder[]) =>
    setOverview((current) => (current.data ? { ...current, data: { ...current.data, folders: change(current.data.folders) } } : current));
  const setTags = (change: (tags: LibraryTag[]) => LibraryTag[]) =>
    setOverview((current) => (current.data ? { ...current, data: { ...current.data, tags: change(current.data.tags) } } : current));

  const addFolder = useCallback(
    async (name: string, parentId: string | null) => {
      try {
        const folder = await createFolder(project, name, parentId);
        setFolders((folders) => [...folders, folder]);
        return folder;
      } catch (reason) {
        toast({ title: "The folder was not made", description: failureSentence(reason), tone: "failure" });
        return null;
      }
    },
    [project],
  );

  const changeFolder = useCallback(
    async (id: string, patch: { name?: string; parent_id?: string | null; position?: number }) => {
      const before = overview.data?.folders ?? [];
      const moving = patch.parent_id !== undefined || patch.position !== undefined;
      setFolders((folders) => folders.map((folder) => (folder.id === id ? { ...folder, ...(patch.name ? { name: patch.name } : {}), ...(patch.parent_id !== undefined ? { parent_id: patch.parent_id } : {}), ...(patch.position !== undefined ? { position: patch.position - 0.5 } : {}) } : folder)));
      try {
        await updateFolder(id, patch);
        if (moving) void readOverview();
        return true;
      } catch (reason) {
        setFolders(() => before);
        toast({ title: patch.name ? "The folder was not renamed" : "The folder was not moved", description: failureSentence(reason), tone: "failure" });
        return false;
      }
    },
    [overview.data, readOverview],
  );

  const removeFolder = useCallback(
    async (id: string) => {
      try {
        await deleteFolder(id);
        void readOverview();
        reload();
        return true;
      } catch (reason) {
        toast({ title: "The folder was not deleted", description: failureSentence(reason), tone: "failure" });
        return false;
      }
    },
    [readOverview, reload],
  );

  const addTag = useCallback(
    async (name: string, color: TagColor) => {
      try {
        const tag = await createTag(project, name, color);
        setTags((tags) => [...tags, tag].sort((a, b) => a.name.localeCompare(b.name)));
        return tag;
      } catch (reason) {
        toast({ title: "The tag was not made", description: failureSentence(reason), tone: "failure" });
        return null;
      }
    },
    [project],
  );

  const changeTag = useCallback(
    async (id: string, patch: { name?: string; color?: TagColor }) => {
      const before = overview.data?.tags ?? [];
      setTags((tags) => tags.map((tag) => (tag.id === id ? { ...tag, ...patch } : tag)));
      try {
        await updateTag(id, patch);
        return true;
      } catch (reason) {
        setTags(() => before);
        toast({ title: patch.name ? "The tag was not renamed" : "The tag's color was not changed", description: failureSentence(reason), tone: "failure" });
        return false;
      }
    },
    [overview.data],
  );

  /* A tag's hue alone, for the sidebar's color menu. */
  const recolorTag = useCallback((id: string, hue: TagColor) => changeTag(id, { color: hue }), [changeTag]);

  const removeTag = useCallback(
    async (id: string) => {
      const before = overview.data?.tags ?? [];
      setTags((tags) => tags.filter((tag) => tag.id !== id));
      setList((current) => ({ ...current, items: current.items.map((item) => ({ ...item, tag_ids: item.tag_ids.filter((tag) => tag !== id) })) }));
      try {
        await deleteTag(id);
        return true;
      } catch (reason) {
        setTags(() => before);
        toast({ title: "The tag was not deleted", description: failureSentence(reason), tone: "failure" });
        reload();
        return false;
      }
    },
    [overview.data, reload],
  );

  const combineTags = useCallback(
    async (id: string, into: string) => {
      try {
        await mergeTag(id, into);
        void readOverview();
        reload();
        return true;
      } catch (reason) {
        toast({ title: "The tags were not merged", description: failureSentence(reason), tone: "failure" });
        return false;
      }
    },
    [readOverview, reload],
  );

  const shownList = useMemo(() => list, [list]);
  return {
    overview,
    list: shownList,
    /* The list on screen belongs to an earlier query while the new one is read. */
    refreshing: list.key !== key && list.status !== "loading",
    moreBusy,
    loadMore,
    reload,
    refreshOverview,
    findItem,
    fetchItem,
    patchItem,
    editPaper,
    removeItems,
    bulk,
    addFolder,
    changeFolder,
    removeFolder,
    addTag,
    changeTag,
    recolorTag,
    removeTag,
    combineTags,
  };
}

export type LibraryState = ReturnType<typeof useLibraryState>;
