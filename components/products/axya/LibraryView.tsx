"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@razzui/ui/lib/utils";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, CircleCheck, Download, FileText, FileUp, Library as LibraryGlyph, MessageSquarePlus, Search, SearchX, Star, Tag, Trash2, Users } from "@razzui/ui/icons";
import { plainMath } from "@razzui/ui/content/Math";
import { SelectButton } from "@razzui/ui/buttons/ActionButtons";
import { Button } from "@razzui/ui/buttons/Button";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { BusyOverlay } from "@razzui/ui/feedback/BusyOverlay";
import { EmptyState } from "@/components/feedback/EmptyState";
import { Loader } from "@razzui/ui/feedback/Loader";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { toast } from "@razzui/ui/feedback/Toast";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { DropOverlay } from "@razzui/ui/inputs/DropOverlay";
import { Select } from "@razzui/ui/pickers/Select";
import { type Label } from "@razzui/ui/lists/Labels";
import { ColorDot } from "@razzui/ui/pickers/ColorSelect";
import { SelectionBar, SelectionSwap, useSelection } from "@razzui/ui/lists/Selection";
import { FilterBar, type FilterField } from "@/components/navigation/FilterBar";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { PaperAddToChat } from "@/components/products/axya/PaperAddToChat";
import { LibraryDetail } from "@/components/products/axya/LibraryDetail";
import { readerHref } from "@/components/products/axya/PdfDocuments";
import { LibraryRow, LibraryRowsSkeleton } from "@/components/products/axya/LibraryRow";
import { LibrarySidebar, placeOf } from "@/components/products/axya/LibrarySidebar";
import { ListPageHeader, listPageFrame } from "@/components/products/axya/ListPage";
import { ExportDialog, ImportDialog, type ExportScope } from "@/components/products/axya/LibraryTransfer";
import { useShellControls, type ShellPane } from "@razzui/ui/workspace/Shell";
import { ApiError } from "@/lib/api/http";
import { listLibraries, saveItem, READ_STATUSES, type ItemSort, type LibraryChoice, type LibraryItem, type LibraryQuery, type ReadStatus } from "@/lib/api/library";
import { libraryFiltered, libraryQueryFrom, libraryQueryParams } from "@/lib/axya/LibraryAddress";
import type { PaperRow } from "@/lib/api/papers";
import { draggedIds, folderPath, READ_LABEL } from "@/lib/axya/Library";
import { useLibraryState, type LibraryState } from "@/lib/axya/LibraryState";
import { entryHref } from "@/lib/navigation";
import { failureSentence } from "@razzui/ui/lib/failure";
import { useDropTarget } from "@razzui/ui/lib/useDropTarget";

/* Papers, Your library: the person's saved papers (and each project library they are in) in the list page's one column, under the same header every list page has, with one toolbar (the scope control, then the library's search, Show, Reading state, Tags, Sort, and Select) over the list; a paper opens in the pane beside the list. Folders are not shown (tags cover them; the data stays). Import, Tags, and Export sit in the shell's top bar, so their dialogs' state lives in useLibraryPage. Everything chosen lives in the address, so a view can be reloaded or sent. Papers are chosen for bulk actions through the kit's selection mode, or starred, marked, and tagged from their menus. A .bib, .ris, or CSL JSON file dropped anywhere on the page opens the import with it. */

const SORTS: { value: string; label: string; sort: ItemSort }[] = [
  { value: "added", label: "Recently added", sort: "added" },
  { value: "year", label: "Year", sort: "year" },
  { value: "title", label: "Title", sort: "title" },
  { value: "author", label: "First author", sort: "author" },
];
const IMPORTABLE = /\.(bib|bibtex|ris|json|txt)$/i;
const count = new Intl.NumberFormat("en-US");
const plural = (n: number, one: string, other: string) => `${count.format(n)} ${n === 1 ? one : other}`;

/* The library's address and data for the Papers page: the query and the open paper read from the address, and the library's state. The library sidebar shows beside Find papers too, so the page keeps it enabled. */
/* Whether a folder shows its subfolders' papers too: the person's choice, remembered in this browser (not the address, so a link opens on what its reader prefers). */
const SUBFOLDERS_KEY = "axya-library-subfolders";
const subfolderListeners = new Set<() => void>();
function readSubfolders() {
  try {
    return window.localStorage.getItem(SUBFOLDERS_KEY) === "1";
  } catch {
    return false;
  }
}
export function setSubfolders(next: boolean) {
  try {
    window.localStorage.setItem(SUBFOLDERS_KEY, next ? "1" : "0");
  } catch {
    /* Storage refused (a private window): the choice holds for this page only. */
  }
  subfoldersNow = next;
  subfolderListeners.forEach((listener) => listener());
}
let subfoldersNow: boolean | null = null;
function useSubfolders() {
  return useSyncExternalStore(
    (listener) => {
      subfolderListeners.add(listener);
      return () => {
        subfolderListeners.delete(listener);
      };
    },
    () => (subfoldersNow ??= readSubfolders()),
    () => false,
  );
}

export function useLibraryPage(enabled: boolean) {
  const router = useRouter();
  const params = useSearchParams();
  const address = params.toString();
  const subfolders = useSubfolders();
  const query = useMemo(() => ({ ...libraryQueryFrom(new URLSearchParams(address)), subfolders }), [address, subfolders]);
  const item = enabled ? new URLSearchParams(address).get("item") : null;
  const library = useLibraryState(query, enabled);
  const go = useCallback(
    (next: LibraryQuery, nextItem: string | null, push = false) => {
      const href = `${entryHref("axya-papers")}?${libraryQueryParams(next, nextItem).toString()}`;
      if (push) router.push(href, { scroll: false });
      else router.replace(href, { scroll: false });
    },
    [router],
  );
  const setQuery = useCallback((patch: Partial<LibraryQuery>) => go({ ...query, ...patch }, item, Boolean(patch.folder !== undefined || patch.project !== undefined || patch.starred !== undefined || patch.pdf !== undefined)), [go, query, item]);
  const setItem = useCallback((id: string | null) => go(query, id, id !== null && item === null), [go, query, item]);
  /* Import and Export open from the shell's top bar as well as from the page, so their dialogs' state lives here. Each opening is a new dialog (`key`), so it starts from nothing, or from the scope it was opened with. */
  const [importing, setImporting] = useState<{ open: boolean; file: File | null; key: number }>({ open: false, file: null, key: 0 });
  const [exporting, setExporting] = useState<{ scope: ExportScope | null; key: number }>({ scope: null, key: 0 });
  const openImport = useCallback((file: File | null = null) => setImporting((current) => ({ open: true, file, key: current.key + 1 })), []);
  const closeImport = useCallback(() => setImporting((current) => ({ ...current, open: false })), []);
  const openExport = useCallback((scope: ExportScope) => setExporting((current) => ({ scope, key: current.key + 1 })), []);
  const closeExport = useCallback(() => setExporting((current) => ({ ...current, scope: null })), []);
  /* The Tags dialog (making, renaming, coloring, merging, and deleting tags) opens from the top bar. */
  const [managingTags, setManagingTags] = useState(false);
  const openTags = useCallback(() => setManagingTags(true), []);
  const closeTags = useCallback(() => setManagingTags(false), []);
  return { query, setQuery, item, setItem, library, importing, openImport, closeImport, exporting, openExport, closeExport, managingTags, openTags, closeTags };
}

export type LibraryPage = ReturnType<typeof useLibraryPage>;

/* The right pane: the open paper, or with none open an empty state that says how to fill it. The pane is always there in the library, so closing it never takes its toggle away; closing only hides it, and reopening shows the paper that was open. */
export function useLibraryPane(page: LibraryPage, onAddToChat: (item: LibraryItem) => void, onRemove: (item: LibraryItem) => void): ShellPane | undefined {
  const { item: itemId, library } = page;
  const found = itemId ? library.findItem(itemId) : null;
  const [loaded, setLoaded] = useState<{ id: string; attempt: number; state: "ready" | "missing" | "error" } | null>(null);
  const [retry, setRetry] = useState(0);
  const { fetchItem } = library;
  const known = Boolean(found);
  useEffect(() => {
    if (!itemId || known) return;
    const controller = new AbortController();
    fetchItem(itemId, controller.signal).then(
      () => setLoaded({ id: itemId, attempt: retry, state: "ready" }),
      (reason: unknown) => !controller.signal.aborted && setLoaded({ id: itemId, attempt: retry, state: reason instanceof ApiError && reason.status === 404 ? "missing" : "error" }),
    );
    return () => controller.abort();
  }, [itemId, known, fetchItem, retry]);
  if (!itemId)
    return {
      title: "Paper",
      sheet: "modal",
      body: (
        <div className="flex h-full items-center justify-center p-(--pad-surface)">
          <EmptyState icon={<FileText />} title="No paper open" description="Choose a paper in the list to see its details, its citation, and where it is in your library." />
        </div>
      ),
    };
  const state = found ? "ready" : loaded?.id === itemId && loaded.attempt === retry ? loaded.state : "loading";
  return {
    title: "Paper",
    sheet: "modal",
    body: <LibraryDetail item={found} state={state} overview={library.overview.data} library={library} onAddToChat={onAddToChat} onRemove={onRemove} onRetry={() => setRetry((value) => value + 1)} />,
  };
}

/* Opens the pane when a paper is chosen. Closing the pane keeps the paper, so its toggle brings the same paper back. */
function PaneSync({ item }: { item: string | null }) {
  const { openRight, mobile } = useShellControls();
  useEffect(() => {
    if (item) openRight();
    // Each paper chosen opens the pane once; on a phone the shell knows it is one only after its first measure, so it is asked again then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item, mobile]);
  return null;
}

export type PapersMode = "library" | "find";

/* Papers, in one column: the header, then a switch saying what is searched (Your library, or Find new papers in the scholarly indexes), then that scope's own toolbar (its search, filters, and sort side by side) and its list. Your library filters by what it shows (all, starred, with a PDF in a chat), reading state, and tags, and sorts; Find new papers is `findNew`, which PapersPage draws under the same scope control. Folders are not shown: tags do their work, and a paper takes any number of them. Choosing papers (Select) swaps the toolbar for the selection card in one cell (SelectionSwap), so the list never moves. */
export function LibraryView({ page, onAddToChat, onRemove, mode, onMode, findNew }: { page: LibraryPage; onAddToChat: (item: LibraryItem) => void; onRemove: (items: LibraryItem[]) => void; mode: PapersMode; onMode: (mode: PapersMode) => void; findNew: () => ReactNode }) {
  const { query, setQuery, item: openId, setItem, library, importing, openImport, closeImport, exporting, openExport, closeExport, managingTags, closeTags } = page;
  const searching = mode === "find";
  const router = useRouter();
  const overview = library.overview.data;
  const canEdit = overview?.library.can_edit ?? false;
  const selection = useSelection();
  const [libraries, setLibraries] = useState<LibraryChoice[]>([]);
  const [find, setFind] = useState(query.find);
  const findTimer = useRef<number | null>(null);
  const list = library.list;

  useEffect(() => {
    listLibraries().then(
      (answer) => setLibraries(answer.libraries),
      () => setLibraries([]),
    );
  }, []);
  /* The address can change under the field (Back): the field follows. A selection does not survive a change of place. */
  const placeKey = `${query.project}|${query.folder}|${query.starred}|${query.pdf}`;
  const [seen, setSeen] = useState({ find: query.find, place: placeKey });
  if (seen.find !== query.find || seen.place !== placeKey) {
    setSeen({ find: query.find, place: placeKey });
    if (seen.find !== query.find) setFind(query.find);
    if (seen.place !== placeKey && selection.selecting) selection.done();
  }

  const drop = useDropTarget({
    multiple: false,
    maxFiles: 1,
    disabled: !canEdit,
    onDrop: (files) => {
      const file = files[0];
      if (!file) return;
      if (!IMPORTABLE.test(file.name)) {
        toast({ title: "That file cannot be imported", description: "Import a .bib, .ris, or CSL JSON file.", tone: "failure" });
        return;
      }
      openImport(file);
    },
  });

  const labels: Label[] = useMemo(() => (overview?.tags ?? []).map((tag) => ({ id: tag.id, name: tag.name, tone: tag.color })), [overview]);
  const folders = overview?.folders ?? [];
  const tags = overview?.tags ?? [];
  const place = placeOf(query);
  const heading = query.folder && query.folder !== "none" ? folderPath(folders, query.folder) || "Folder" : place === "starred" ? "Starred" : place === "pdf" ? "With a PDF in a chat" : place === "none" ? "Not in a folder" : overview?.library.project ? overview.library.project.title : "All papers";

  const toggleIn = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]);

  const sectionsFor = (item: LibraryItem): MenuSection[] => [
    {
      id: "open",
      items: [
        { id: "open", label: "Open", icon: <BookOpen />, onSelect: () => setItem(item.id) },
        item.pdf ? { id: "reader", label: "Open in the reader", icon: <BookOpen />, onSelect: () => router.push(readerHref(item.pdf!)) } : { id: "chat", label: "Add to chat", icon: <MessageSquarePlus />, onSelect: () => onAddToChat(item) },
      ],
    },
    ...(canEdit
      ? [
          {
            id: "keep",
            items: [
              { id: "star", label: item.starred ? "Unstar" : "Star", icon: <Star />, onSelect: () => void library.patchItem(item.id, { starred: !item.starred }) },
              {
                id: "state",
                label: "Reading state",
                submenu: { sections: [{ id: "states", items: READ_STATUSES.map((status) => ({ id: status, label: READ_LABEL[status], checked: item.read_status === status, onSelect: () => void library.patchItem(item.id, { read_status: status }) })) }] },
              },
              ...(tags.length
                ? [
                    {
                      id: "tags",
                      label: "Tags",
                      icon: <Tag />,
                      submenu: { search: "Find a tag", sections: [{ id: "tags", items: tags.map((tag) => ({ id: tag.id, label: tag.name, icon: <ColorDot color={tag.color} className="size-3" />, searchable: true, keepOpen: true, checked: item.tag_ids.includes(tag.id), onSelect: () => void library.patchItem(item.id, { tag_ids: toggleIn(item.tag_ids, tag.id) }) })) }] },
                    },
                  ]
                : []),
            ],
          },
        ]
      : []),
    ...(shareTo.length
      ? [
          {
            id: "share",
            items: [
              {
                id: "share",
                label: "Add to a project's library",
                icon: <Users />,
                disabled: item.paper.origin === "person",
                description: item.paper.origin === "person" ? "Only papers the indexes know can be added; import its entry there instead." : undefined,
                submenu: { sections: [{ id: "projects", items: shareTo.map((choice) => ({ id: choice.project!.id, label: choice.project!.title, onSelect: () => void addToProject(item, choice) })) }] },
              },
            ],
          },
        ]
      : []),
    {
      id: "cite",
      items: [
        { id: "key", label: "Copy citation key", onSelect: () => void navigator.clipboard?.writeText(item.cite_key).then(() => toast({ title: `Copied ${item.cite_key}`, tone: "success" }), () => undefined) },
        { id: "export", label: "Export this paper", icon: <Download />, onSelect: () => openExport({ kind: "selection", ids: [item.id] }) },
        { id: "select", label: "Select", onSelect: () => selection.start(item.id) },
      ],
    },
    ...(canEdit ? [{ id: "danger", items: [{ id: "remove", label: "Remove from library", icon: <Trash2 />, destructive: true, onSelect: () => onRemove([item]) }] }] : []),
  ];

  /* The project libraries this person may add to, other than the one shown. */
  const shareTo = libraries.filter((choice) => choice.kind === "project" && choice.can_edit && choice.project && choice.project.id !== query.project);
  const addToProject = async (item: LibraryItem, choice: LibraryChoice) => {
    try {
      const { created } = await saveItem(item.paper.key, choice.project!.id);
      toast({ title: created ? `Added to ${choice.project!.title}` : `Already in ${choice.project!.title}`, description: plainMath(item.paper.title), tone: "success" });
    } catch (reason) {
      toast({ title: "The paper was not added", description: failureSentence(reason), tone: "failure" });
    }
  };

  const chosen = list.items.filter((item) => selection.ids.includes(item.id));
  /* A paper opened from the address is brought into view in the list once it is there. */
  const shownOpen = useRef<string | null>(null);
  const openInList = Boolean(openId && list.items.some((item) => item.id === openId));
  useEffect(() => {
    if (!openId || !openInList || shownOpen.current === openId) return;
    shownOpen.current = openId;
    document.querySelector(`[data-item-id="${CSS.escape(openId)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [openId, openInList]);
  const bulkMenus = (
    <>
      <Tooltip content={chosen.every((item) => item.starred) ? "Unstar" : "Star"} labels>
        <Button variant="quiet" className="w-(--control-height) px-0" disabled={!chosen.length} aria-label={chosen.length && chosen.every((item) => item.starred) ? "Unstar the selected papers" : "Star the selected papers"} onClick={() => void library.bulk(chosen.every((item) => item.starred) ? "unstar" : "star", selection.ids)}>
          <Star />
        </Button>
      </Tooltip>
      <Menu
        label="Mark the selected papers"
        sections={[{ id: "states", items: READ_STATUSES.map((status) => ({ id: status, label: `Mark as ${READ_LABEL[status].toLowerCase()}`, onSelect: () => void library.bulk("set_status", selection.ids, { status }) })) }]}
        trigger={
          <Button variant="quiet" disabled={!chosen.length} aria-label="Mark the selected papers as">
            <CircleCheck />
            <span className="hidden @min-[640px]/library-list:inline">Mark as</span>
          </Button>
        }
      />
      {tags.length > 0 && (
        <Menu
          label="Tag the selected papers"
          sections={[{ id: "tags", items: tags.map((tag) => ({ id: tag.id, label: tag.name, icon: <ColorDot color={tag.color} className="size-3" />, onSelect: () => void library.bulk("tag", selection.ids, { tagId: tag.id }) })) }]}
          trigger={
            <Button variant="quiet" disabled={!chosen.length} aria-label="Tag the selected papers">
              <Tag />
              <span className="hidden @min-[640px]/library-list:inline">Tag</span>
            </Button>
          }
        />
      )}
      <Tooltip content="Export the selected papers" labels>
        <Button variant="quiet" className="w-(--control-height) px-0" disabled={!chosen.length} aria-label="Export the selected papers" onClick={() => openExport({ kind: "selection", ids: selection.ids })}>
          <Download />
        </Button>
      </Tooltip>
      <Tooltip content="Remove from library" labels>
        <Button variant="quiet" tone="failure" className="w-(--control-height) px-0" disabled={!chosen.length} aria-label="Remove the selected papers from the library" onClick={() => onRemove(chosen)}>
          <Trash2 />
        </Button>
      </Tooltip>
    </>
  );

  const onFind = (value: string) => {
    setFind(value);
    if (findTimer.current) window.clearTimeout(findTimer.current);
    findTimer.current = window.setTimeout(() => setQuery({ find: value.trim() }), 300);
  };
  useEffect(() => () => {
    if (findTimer.current) window.clearTimeout(findTimer.current);
  }, []);

  const shown = query.starred ? "starred" : query.pdf ? "pdf" : "all";
  const filters: FilterField[] = [
    {
      id: "show",
      label: "Show",
      any: "all",
      value: shown,
      options: [
        { value: "all", label: "All papers" },
        { value: "starred", label: "Starred" },
        { value: "pdf", label: "With a PDF in a chat" },
      ],
      onChange: (value) => setQuery({ starred: value === "starred", pdf: value === "pdf", folder: null }),
    },
    {
      id: "status",
      label: "Reading",
      any: "any",
      value: query.status ?? "any",
      options: [{ value: "any", label: "Reading state" }, ...READ_STATUSES.map((status) => ({ value: status, label: READ_LABEL[status] }))],
      onChange: (value) => setQuery({ status: value === "any" ? null : (value as ReadStatus) }),
    },
    ...(tags.length
      ? [
          {
            id: "tags",
            label: "Tags",
            multiple: true as const,
            values: query.tags,
            options: tags.map((tag) => ({ value: tag.id, label: tag.name })),
            onToggle: (value: string) => setQuery({ tags: toggleIn(query.tags, value) }),
            menu: [{ id: "tags", items: tags.map((tag) => ({ id: tag.id, label: tag.name, icon: <ColorDot color={tag.color} className="size-3" />, checked: query.tags.includes(tag.id), keepOpen: true, onSelect: () => setQuery({ tags: toggleIn(query.tags, tag.id) }) })) }],
          },
        ]
      : []),
  ];

  const empty = overview && overview.counts.all === 0;
  const filtered = libraryFiltered(query) || place !== "all";
  /* The page's two sections as tabs on a line: your library, or new papers from the indexes. */
  const scope = (
    <TabStrip<PapersMode>
      label="Papers"
      variant="line"
      className="min-w-0 flex-1"
      value={mode}
      onChange={onMode}
      items={tabItems([
        { value: "library", label: "Your library" },
        { value: "find", label: "Find new papers" },
      ])}
    />
  );

  /* The index search does not need the library, so it stays usable when the library cannot be read. */
  if (library.overview.status === "error" && !overview && !searching)
    return (
      <div className={listPageFrame}>
        <LoadFailure title="Could not open your library" reason={library.overview.error ?? undefined} onRetry={library.reload} />
      </div>
    );

  return (
    <div className="relative h-full w-full min-w-0" {...drop.dropProps}>
      <DropOverlay drag={drop.drag} label="Drop to import these papers" reason={drop.reason} />
      <PaneSync item={openId} />
      <ScrollFade className="h-full" surface="background">
        <div className={cn(listPageFrame, "@container/library-list flex flex-col pb-16")} aria-busy={(!searching && library.refreshing) || undefined}>
          {/* The line is there from the first frame, as on Chats and Projects; only a project's library, known once the library has been read, says which project. */}
          <ListPageHeader
            title="Papers"
            description={overview?.library.project ? `${overview.library.project.title}, the project's library${canEdit ? "" : ", read only"}` : "Your library, and every paper the open indexes know"}
          />
          {/* The tabs run the column's width on their hairline; Library sits at the row's end, above the line. Both views keep this row's height (the tabs are taller than the dropdown), so the toolbar under it starts at the same place in each. */}
          <div className="mt-6 flex items-end gap-3">
            {scope}
            {/* Which library (your own, or a project's you are in) changes everything under it, so it stands beside the scope rather than among the filters. */}
            {!searching && libraries.length > 1 && (
              <Select
                fit="value"
                prefix="Library"
                aria-label="Library"
                value={query.project ?? "own"}
                onValueChange={(value) => setQuery({ project: value === "own" ? null : value, folder: null, tags: [] })}
                options={libraries.map((choice) => ({ value: choice.project?.id ?? "own", label: choice.project ? choice.project.title : "My library" }))}
              />
            )}
          </div>
          {searching ? (
            findNew()
          ) : (
            <>
              <SelectionSwap
                className="mt-3"
                selecting={selection.selecting}
                bar={
                  <SelectionBar count={selection.ids.length} noun="papers" onDone={selection.done}>
                    {bulkMenus}
                  </SelectionBar>
                }
              >
                <div className="flex flex-wrap items-center gap-2">
                  {!empty && (
                    <FilterBar
                      className="min-w-0 flex-1"
                      label="Search and filter your library"
                      search={{ value: find, onChange: onFind, label: "Search your library", placeholder: "Search your library: title, author, or note" }}
                      filters={filters}
                      sort={{ label: "Sort", value: query.sort, options: SORTS.map(({ value, label }) => ({ value, label })), onChange: (value) => setQuery({ sort: SORTS.find((sort) => sort.value === value)?.sort ?? "added" }) }}
                      results={list.total}
                      onClear={() => {
                        setFind("");
                        setQuery({ find: "", status: null, tags: [], starred: false, pdf: false, folder: null });
                      }}
                      actions={
                        list.items.length > 0 && (
                          <SelectButton onClick={() => selection.start()} label="Select papers">
                            <span className="hidden @min-[520px]/library-list:inline">Select</span>
                          </SelectButton>
                        )
                      }
                    />
                  )}
                </div>
              </SelectionSwap>
              {/* How many papers the search and filters leave, under the toolbar as on Chats and Projects; the line holds its place while the library loads. */}
              <p className="muted mt-3 min-h-[1lh] type-tiny tabular-nums" aria-live="polite">
                {list.status === "ready" && list.key ? plural(list.total, "paper", "papers") : null}
              </p>
              {overview && overview.counts.matching > 0 && (
                <p className="mt-3 flex items-center gap-2 type-small text-muted-foreground" role="status">
                  <Loader size={14} tone="muted" label="Matching" />
                  Matching {plural(overview.counts.matching, "imported paper", "imported papers")} with the paper indexes. Each one fills in from the indexes as they answer.
                </p>
              )}

              <div className="mt-3">
                {list.status === "loading" || !overview ? (
                  <LibraryRowsSkeleton />
                ) : list.status === "error" && list.items.length === 0 ? (
                  <LoadFailure className="mt-4" title="Could not read the papers" reason={list.error ?? undefined} onRetry={library.reload} />
                ) : empty ? (
                  <EmptyState size="page"
                    className="mt-4"
                    icon={<LibraryGlyph />}
                    title={canEdit ? (overview.library.project ? "This project's library is empty" : "Your library is empty") : "This library is empty"}
                    description={
                      canEdit
                        ? overview.library.project
                          ? "Add papers from your own library, or import a .bib, .ris, or CSL JSON file."
                          : "Save papers from a search, or import a .bib, .ris, or CSL JSON file."
                        : "Its editors add papers from their own libraries or from a file."
                    }
                    action={
                      canEdit ? (
                        <>
                          <Button variant="primary" onClick={() => (overview.library.project ? setQuery({ project: null, folder: null, tags: [] }) : onMode("find"))}>
                            {overview.library.project ? <LibraryGlyph /> : <Search />}
                            {overview.library.project ? "Open my library" : "Find new papers"}
                          </Button>
                          <Button onClick={() => openImport()}>
                            <FileUp />
                            Import a file
                          </Button>
                        </>
                      ) : undefined
                    }
                  />
                ) : list.items.length === 0 && list.status === "ready" ? (
                  <EmptyState size="page"
                    className="mt-4"
                    icon={<SearchX />}
                    title={query.find ? `No papers match “${query.find}”` : "No papers here"}
                    description={filtered ? `${query.find ? "The search looks in titles, people, abstracts, venues, and your notes. " : ""}Try fewer words or another filter, or look in All papers.` : undefined}
                    action={
                      filtered ? (
                        <Button
                          onClick={() => {
                            setFind("");
                            setQuery({ find: "", status: null, tags: [], folder: null, starred: false, pdf: false });
                          }}
                        >
                          Show all papers
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <BusyOverlay busy={library.refreshing} label="Updating" placement="top">
                    <ul className="flex flex-col gap-1" data-library-list="" aria-label={`Papers in ${heading}`}>
                      {list.items.map((item) => (
                        <LibraryRow
                          key={item.id}
                          item={item}
                          labels={labels}
                          active={item.id === openId}
                          selecting={selection.selecting}
                          checked={selection.has(item.id)}
                          canEdit={canEdit}
                          draggedIds={() => draggedIds(item, selection.ids)}
                          sections={sectionsFor(item)}
                          onOpen={() => setItem(item.id)}
                          onToggleCheck={() => selection.toggle(item.id)}
                          onStar={(starred) => void library.patchItem(item.id, { starred })}
                          onReadStatus={(status) => void library.patchItem(item.id, { read_status: status })}
                        />
                      ))}
                    </ul>
                  </BusyOverlay>
                )}
              </div>
              {list.hasMore && list.items.length > 0 && !library.refreshing && (
                <div className="mt-6 flex justify-center">
                  <BusyButton state={library.moreBusy ? "busy" : "idle"} busyLabel="Loading" onClick={library.loadMore}>
                    Load more
                  </BusyButton>
                </div>
              )}
            </>
          )}
        </div>
      </ScrollFade>

      <Dialog open={managingTags} onClose={closeTags} title="Tags" description="A paper takes any number of tags; filter by them in the toolbar.">
        <LibrarySidebar only="tags" library={library} overview={overview} libraries={libraries} query={query} onQuery={setQuery} onDropItems={() => undefined} onExportFolder={() => undefined} />
      </Dialog>
      <ImportDialog
        key={`import-${importing.key}`}
        open={importing.open}
        project={query.project}
        overview={overview}
        initialFile={importing.file}
        onClose={closeImport}
        onImported={() => {
          library.reload();
          library.refreshOverview();
        }}
      />
      <ExportDialog key={`export-${exporting.key}`} open={exporting.scope !== null} project={query.project} overview={overview} scope={exporting.scope ?? { kind: "library" }} selection={selection.ids} folder={query.folder} onClose={closeExport} />
    </div>
  );
}

/* Removing papers asks first: the note, tags, and folders go with each one. */
export function RemoveDialog({ items, onClose, onConfirm }: { items: LibraryItem[] | null; onClose: () => void; onConfirm: (items: LibraryItem[]) => void }) {
  const one = items?.length === 1 ? items[0] : null;
  return (
    <ConfirmDialog
      open={items !== null}
      onClose={onClose}
      destructive
      title={one ? "Remove this paper from the library?" : `Remove ${plural(items?.length ?? 0, "paper", "papers")} from the library?`}
      description={one ? "Its note, tags, and folders go with it. The paper itself stays findable in search." : "Their notes, tags, and folders go with them. The papers stay findable in search."}
      confirmLabel={one ? "Remove paper" : "Remove papers"}
      onConfirm={() => items && onConfirm(items)}
    />
  );
}

/* A saved paper as search's Add to chat dialog reads it. */
export function paperRowOf(item: LibraryItem): PaperRow {
  const paper = item.paper;
  return {
    id: paper.key,
    title: paper.title,
    authors: paper.authors,
    year: paper.year,
    venue: paper.venue,
    abstract: paper.abstract,
    doi: paper.doi,
    arxiv_id: paper.arxiv_id,
    arxiv_category: paper.arxiv_category,
    pmid: paper.pmid,
    sources: [],
    citation_count: null,
    open_access: { is_open: paper.is_open, pdf_url: paper.pdf_url },
    url: paper.url,
  };
}

/* The add-to-chat dialog for a saved paper; when it closes the library is read again, so a PDF brought in shows as Open in the reader. */
export function LibraryAddToChat({ item, library, onClose }: { item: LibraryItem | null; library: LibraryState; onClose: () => void }) {
  const row = useMemo(() => (item ? paperRowOf(item) : null), [item]);
  return (
    <PaperAddToChat
      paper={row}
      zotero={item?.zotero?.pdf ? { itemId: item.id } : null}
      onClose={() => {
        onClose();
        library.refreshOverview();
        window.setTimeout(library.reload, 600);
      }}
    />
  );
}
