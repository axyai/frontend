"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Download, FileUp, SearchX, Tag, Timer } from "@razzui/ui/icons";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { BusyButton, type BusyState } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Countdown } from "@razzui/ui/data-display/Countdown";
import { BusyOverlay } from "@razzui/ui/feedback/BusyOverlay";
import { EmptyState, Skeleton } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { toast } from "@razzui/ui/feedback/Toast";
import { FilterBar, type FilterBarProps, type FilterField } from "@/components/navigation/FilterBar";
import { LibraryAddToChat, LibraryView, RemoveDialog, useLibraryPage, useLibraryPane, type LibraryPage, type PapersMode } from "@/components/products/axya/LibraryView";
import { PaperAddToChat } from "@/components/products/axya/PaperAddToChat";
import { PaperResult, PaperResultsSkeleton, PaperSourceDot } from "@/components/products/axya/PaperResult";
import { ListPageHeader, listPageFrame } from "@/components/products/axya/ListPage";
import { LibraryRowsSkeleton } from "@/components/products/axya/LibraryRow";
import { AxyaShell } from "@/components/products/axya/Shell";
import { ApiError, errorMessage } from "@/lib/api/http";
import {
  PAPER_SOURCE_NAMES,
  PAPER_SOURCES,
  lookupPaper,
  looksLikePaperId,
  paperQueryFrom,
  paperQueryString,
  searchPapers,
  type PaperQuery,
  type PaperRow,
  type PaperSort,
  type PaperSourceId,
  type PaperSourceReport,
} from "@/lib/api/papers";
import type { LibraryItem } from "@/lib/api/library";
import { useSavedCheck } from "@/lib/axya/LibrarySaved";
import { entryHref } from "@/lib/navigation";
import { cn } from "@razzui/ui/lib/utils";

/* Papers: the person's library and one search across the open scholarly indexes, on one page in one column (LibraryView.tsx). The toolbar's first control says which is searched: Your library (search, Show, Reading state, Tags, Sort, Select) or Find new papers (the field and Search, then Years, Access, Indexes, and Sort, then the results). Each scope's filters are its own, so nothing overlaps. Find new papers merges the indexes' results (backend/src/modules/papers); the address holds the words and the filters, so a search can be reloaded or sent to someone. A DOI, an arXiv id, a PubMed id, or one of their addresses goes straight to that paper instead. Every state is drawn: searching (skeleton rows), refreshing after a filter (the results held and dimmed), nothing found, some indexes silent (one quiet line naming them), none answering, and too many searches in a minute (the wait). Import, Tags, and Export are in the shell's top bar. */

const SORTS: { value: PaperSort; label: string }[] = [
  { value: "relevance", label: "Relevance" },
  { value: "recent", label: "Newest first" },
  { value: "cited", label: "Most cited" },
];

const thisYear = new Date().getFullYear();
/* The year filter's presets, as from and to; a range from an address that is not a preset gets its own choice. */
const YEAR_PRESETS: { value: string; label: string; from: number | null; to: number | null }[] = [
  { value: "any", label: "Any year", from: null, to: null },
  { value: `since-${thisYear - 1}`, label: `Since ${thisYear - 1}`, from: thisYear - 1, to: null },
  { value: "since-2020", label: "Since 2020", from: 2020, to: null },
  { value: "since-2010", label: "Since 2010", from: 2010, to: null },
  { value: "since-2000", label: "Since 2000", from: 2000, to: null },
  { value: "before-2000", label: "Before 2000", from: null, to: 1999 },
];

/* How long to wait after a refusal for too many searches when the server does not say (its limit is 20 searches a minute). */
const RATE_WINDOW_MS = 60_000;
/* The wait the server asked for, from its Retry-After, else the whole window. */
const waitUntil = (reason: unknown) => Date.now() + (reason instanceof ApiError && reason.retryAfter !== null ? Math.max(1, reason.retryAfter) * 1000 : RATE_WINDOW_MS);

type Run = {
  key: string;
  q: string;
  /* Only settled runs are kept; a search on its way is a key that differs from the shown run's. */
  status: "ready" | "error";
  mode: "search" | "lookup";
  page: number;
  results: PaperRow[];
  sources: PaperSourceReport[];
  hasMore: boolean;
  identifier?: string;
  error?: { status: number; message: string; until: number };
};

const runKey = (query: PaperQuery, attempt: number) => `${paperQueryString(query)}#${attempt}`;
const plural = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;
const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

/* "DOI 10.4171/JEMS/1141", in the publisher's own spelling when the paper is at hand. */
function identifierLabel(identifier: string, paper?: PaperRow) {
  const [kind, ...rest] = identifier.split(":");
  const value = rest.join(":");
  return kind === "doi" ? `DOI ${paper?.doi ?? value}` : kind === "arxiv" ? `arXiv ${value}` : kind === "pmid" ? `PubMed ${value}` : identifier;
}

/* Each scope's last address, so switching back to it returns to the same search or the same filters (the search and the library each own the address while shown: both read `sort`). */
let lastLibrary = "";
let lastSearch = "";

/* While the page arrives: the page itself, unfilled, everything where it will be (the header, the scope switch, the toolbar, the count line, the rows), so nothing moves when it fills in. */
export function AxyaPapersLoading() {
  return (
    <AxyaShell active="papers">
      <div className={cn(listPageFrame, "flex flex-col pb-16")} role="status" aria-label="Loading your papers" aria-busy="true">
        <ListPageHeader title="Papers" description="Your library, and every paper the open indexes know" />
        <Skeleton className="mt-6 h-(--control-height) w-64" />
        <span className="mt-3 flex items-center gap-2">
          <Skeleton className="h-(--control-height) w-56" />
          <Skeleton className="h-(--control-height) w-28" />
          <Skeleton className="h-(--control-height) w-32" />
          <Skeleton className="h-(--control-height) w-20" />
        </span>
        <span className="muted mt-3 min-h-[1lh] type-tiny" />
        <div className="mt-3">
          <LibraryRowsSkeleton />
        </div>
      </div>
    </AxyaShell>
  );
}

/* Papers: one column (LibraryView), its toolbar's first control choosing Your library or Find new papers. Find new papers is shown while the address holds words for the indexes (q) or asks for it (view=find). */
export function AxyaPapersPage() {
  const params = useSearchParams();
  const router = useRouter();
  const mode: PapersMode = params.get("q")?.trim() || params.get("view") === "find" ? "find" : "library";
  const page = useLibraryPage(true);
  const [adding, setAdding] = useState<LibraryItem | null>(null);
  const [removing, setRemoving] = useState<LibraryItem[] | null>(null);
  const pane = useLibraryPane(page, setAdding, (item) => setRemoving([item]));
  const address = params.toString();
  useEffect(() => {
    if (mode === "library") lastLibrary = address;
    else lastSearch = address;
  }, [mode, address]);
  const switchTo = (next: PapersMode) => {
    if (next === mode) return;
    const rest = next === "find" ? lastSearch || "view=find" : lastLibrary || "view=library";
    router.push(`${entryHref("axya-papers")}?${rest}`, { scroll: false });
  };
  return (
    <AxyaShell active="papers" right={pane} defaultRightWidth={420} actions={<LibraryActions page={page} />}>
      <LibraryView page={page} onAddToChat={setAdding} onRemove={setRemoving} mode={mode} onMode={switchTo} findNew={() => <PaperSearch />} />
      <LibraryAddToChat item={adding} library={page.library} onClose={() => setAdding(null)} />
      <RemoveDialog
        items={removing}
        onClose={() => setRemoving(null)}
        onConfirm={(items) => {
          setRemoving(null);
          if (page.item && items.some((item) => item.id === page.item)) page.setItem(null);
          void page.library.removeItems(items.map((item) => item.id));
        }}
      />
    </AxyaShell>
  );
}


/* The library's file actions in the shell's top bar: Import (for those who may add to the library) and Export, of the open folder or of the whole library. */
function LibraryActions({ page }: { page: LibraryPage }) {
  const overview = page.library.overview.data;
  const { folder } = page.query;
  return (
    <>
      {overview?.library.can_edit && (
        <Tooltip content="Import a .bib, .ris, or CSL JSON file">
          <Button variant="quiet" aria-label="Import" onClick={() => page.openImport()}>
            <FileUp />
            <span className="hidden @min-[900px]/content:inline">Import</span>
          </Button>
        </Tooltip>
      )}
      <Tooltip content="Make, rename, color, merge, and delete tags">
        <Button variant="quiet" aria-label="Tags" disabled={!overview} onClick={page.openTags}>
          <Tag />
          <span className="hidden @min-[900px]/content:inline">Tags</span>
        </Button>
      </Tooltip>
      <Tooltip content="Export as BibTeX, RIS, or CSL JSON">
        <Button variant="quiet" aria-label="Export" disabled={!overview || overview.counts.all === 0} onClick={() => page.openExport(folder && folder !== "none" ? { kind: "folder", id: folder } : { kind: "library" })}>
          <Download />
          <span className="hidden @min-[900px]/content:inline">Export</span>
        </Button>
      </Tooltip>
    </>
  );
}

/* Find new papers: the search over the scholarly indexes. One toolbar (FilterBar inside the search form): the field with Search beside it, then Years, Access, Indexes, and Sort side by side, there before and after a search runs; the results under it. */
function PaperSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const [query, setQuery] = useState<PaperQuery>(() => paperQueryFrom(params));
  const [draft, setDraft] = useState(query.q);
  /* What this page last wrote to the address, so its own writes are not read back as a navigation. */
  const written = useRef(paperQueryString(query));
  const [attempt, setAttempt] = useState(0);
  const [run, setRun] = useState<Run | null>(null);
  const [adding, setAdding] = useState<PaperRow | null>(null);
  const [more, setMore] = useState<BusyState>("idle");
  const [announcement, setAnnouncement] = useState("");
  const focusAfter = useRef<string | null>(null);
  const list = useRef<HTMLDivElement>(null);

  /* Back and Forward (or a link to this page) change the address under the page: the search follows it. Only the search's own part of the address counts (its words, years, open access, indexes, and sort), since the library shares the page and writes its own (a place, an open paper); a change there is not the search's to answer, and answering it would write the search's address over the library's. */
  const own = paperQueryString(paperQueryFrom(params));
  useEffect(() => {
    if (own === written.current) return;
    written.current = own;
    const next = paperQueryFrom(new URLSearchParams(own));
    setQuery(next);
    setDraft(next.q);
  }, [own]);

  /* The page's search goes to the address: new words as a new history step, a filter in place. */
  useEffect(() => {
    const next = paperQueryString(query);
    if (next === written.current) return;
    const before = paperQueryFrom(new URLSearchParams(written.current));
    written.current = next;
    const href = `${entryHref("axya-papers")}${next ? `?${next}` : ""}`;
    if (before.q !== query.q) router.push(href, { scroll: false });
    else router.replace(href, { scroll: false });
  }, [query, router]);

  const key = runKey(query, attempt);
  useEffect(() => {
    // Without words the page shows its start, whatever an earlier search left in `run`.
    if (!query.q) return;
    const controller = new AbortController();
    const fail = (reason: unknown) => {
      if (controller.signal.aborted) return;
      const status = reason instanceof ApiError ? reason.status : -1;
      setRun({ key, q: query.q, status: "error", mode: "search", page: 0, results: [], sources: [], hasMore: false, error: { status, message: errorMessage(reason, "The search did not finish. Try again."), until: waitUntil(reason) } });
    };
    void (async () => {
      try {
        if (looksLikePaperId(query.q)) {
          try {
            const found = await lookupPaper(query.q, controller.signal);
            setRun({ key, q: query.q, status: "ready", mode: "lookup", page: 1, results: [found.paper], sources: found.sources, hasMore: false, identifier: found.identifier });
            setAnnouncement(`Found the paper for ${identifierLabel(found.identifier)}.`);
            return;
          } catch (reason) {
            // The server's reading of identifiers wins: what it does not take for one is searched as words.
            if (!(reason instanceof ApiError && reason.status === 400)) throw reason;
          }
        }
        const page = await searchPapers(query, 1, controller.signal);
        setRun({ key, q: query.q, status: "ready", mode: "search", page: 1, results: page.results, sources: page.sources, hasMore: page.has_more });
        setAnnouncement(page.results.length ? `${plural(page.results.length, "paper", "papers")} found.` : "No papers found.");
      } catch (reason) {
        fail(reason);
      }
    })();
    return () => controller.abort();
    // The key holds the query and the attempt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  /* After Load more, focus moves to the first paper that arrived. */
  useEffect(() => {
    const id = focusAfter.current;
    if (!id) return;
    const target = list.current?.querySelector<HTMLElement>(`[data-paper-id="${CSS.escape(id)}"] [data-paper-title]`);
    if (!target) return;
    focusAfter.current = null;
    target.focus();
  });
  useEffect(() => {
    if (more !== "error") return;
    const timer = window.setTimeout(() => setMore("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [more]);

  const submit = (text: string) => {
    const q = text.replace(/\s+/g, " ").trim();
    if (!q) return;
    setDraft(q);
    if (q === query.q) setAttempt((count) => count + 1);
    else setQuery((current) => ({ ...current, q }));
  };
  const update = (patch: Partial<PaperQuery>) => setQuery((current) => ({ ...current, ...patch }));
  const retry = () => setAttempt((count) => count + 1);

  const loadMore = () => {
    if (!run || run.status !== "ready" || run.mode !== "search" || run.key !== key) return;
    const current = run;
    setMore("busy");
    searchPapers(query, current.page + 1).then(
      (page) => {
        setMore("idle");
        const known = new Set(current.results.map((paper) => paper.id));
        const arrived = page.results.filter((paper) => !known.has(paper.id));
        setRun((previous) =>
          previous && previous.key === current.key
            ? { ...previous, page: page.page, results: [...previous.results, ...arrived], hasMore: page.has_more && page.page < 40 }
            : previous,
        );
        focusAfter.current = arrived[0]?.id ?? null;
        setAnnouncement(arrived.length ? `${plural(arrived.length, "more paper", "more papers")} loaded.` : "No new papers on the next page.");
      },
      (reason: unknown) => {
        setMore("error");
        toast({ title: "Could not load more papers", description: errorMessage(reason), tone: "failure" });
      },
    );
  };

  const hero = !query.q;
  const pending = !hero && run?.key !== key;
  /* A filter or sort changed under results for the same words: they stay, dimmed, until the new ones arrive. */
  const shown = run && run.status === "ready" && (!pending || run.q === query.q) ? run : pending ? null : run;
  /* The indexes these papers came from, not every one that answered. */
  const sourceNames = shown && shown.status === "ready" ? shown.sources.filter((source) => source.status === "ok" && source.returned > 0).map((source) => source.name) : [];
  /* Which indexes answered is said where there is room for it; a narrow page keeps the number alone. */
  const count =
    !hero && shown && shown.status === "ready" && shown.mode === "search" && shown.results.length > 0 ? (
      <>
        {plural(shown.results.length, "paper", "papers")}
        {sourceNames.length > 0 && <span className="hidden @min-[720px]/content:inline"> from {listFormat.format(sourceNames)}</span>}
      </>
    ) : undefined;
  const lookup = shown?.mode === "lookup" || (pending && looksLikePaperId(query.q));
  const searchForm = (
    <form
      role="search"
      className="mt-3"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        submit(draft);
      }}
      onPaste={(event) => {
        /* A pasted identifier goes straight to its paper. */
        const text = event.clipboardData.getData("text").trim();
        if (text && !draft.trim() && looksLikePaperId(text)) {
          event.preventDefault();
          submit(text);
        }
      }}
    >
      <Filters
        query={query}
        update={update}
        results={hero ? undefined : shown?.results.length}
        hidden={lookup}
        search={{ value: draft, onChange: setDraft, label: "Search the indexes", placeholder: "Topic, title, author, or DOI" }}
        afterSearch={
          <Button type="submit" variant="primary" className="shrink-0">
            Search
          </Button>
        }
      />
    </form>
  );

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {searchForm}
      {hero && (
        <EmptyState
          size="page"
          className="mt-6"
          title="Search the open indexes"
          description={`${listFormat.format(PAPER_SOURCES.map((source) => PAPER_SOURCE_NAMES[source]))}, in one search. A DOI, an arXiv id, or a PubMed id goes straight to its paper.`}
        />
      )}
      {!hero && (
        <>
          <div className="mt-8 flex items-baseline gap-3">
            <h2 className="type-body font-medium">{shown?.mode === "lookup" ? "The paper" : "From the indexes"}</h2>
            {count && <span className="muted type-tiny tabular-nums">{count}</span>}
          </div>
          <Body
            run={shown}
            pending={pending}
            query={query}
            list={list}
            more={more}
            onMore={loadMore}
            onAdd={setAdding}
            onRetry={retry}
            onClearFilters={() => update({ yearFrom: null, yearTo: null, openAccess: false, sources: [] })}
          />
        </>
      )}
      <PaperAddToChat paper={adding} onClose={() => setAdding(null)} />
    </>
  );
}

function Filters({ query, update, results, hidden, search, afterSearch }: { query: PaperQuery; update: (patch: Partial<PaperQuery>) => void; results?: number; hidden?: boolean; search: FilterBarProps["search"]; afterSearch: ReactNode }) {
  const preset = YEAR_PRESETS.find((option) => option.from === query.yearFrom && option.to === query.yearTo);
  const custom = preset
    ? null
    : {
        value: "custom",
        label: query.yearFrom && query.yearTo ? `${query.yearFrom} to ${query.yearTo}` : query.yearFrom ? `Since ${query.yearFrom}` : `Until ${query.yearTo}`,
        from: query.yearFrom,
        to: query.yearTo,
      };
  const years = custom ? [...YEAR_PRESETS, custom] : YEAR_PRESETS;
  const toggleSource = (value: string) => {
    const source = value as PaperSourceId;
    update({ sources: query.sources.includes(source) ? query.sources.filter((entry) => entry !== source) : PAPER_SOURCES.filter((entry) => entry === source || query.sources.includes(entry)) });
  };
  const filters: FilterField[] = [
    {
      id: "years",
      label: "Years",
      any: "any",
      value: preset?.value ?? "custom",
      options: years.map(({ value, label }) => ({ value, label })),
      onChange: (value) => {
        const chosen = years.find((option) => option.value === value);
        if (chosen) update({ yearFrom: chosen.from, yearTo: chosen.to });
      },
    },
    {
      id: "access",
      label: "Access",
      any: "any",
      value: query.openAccess ? "open" : "any",
      options: [
        { value: "any", label: "Any access" },
        { value: "open", label: "Open access only" },
      ],
      onChange: (value) => update({ openAccess: value === "open" }),
    },
    {
      id: "sources",
      label: "Indexes",
      multiple: true,
      values: query.sources,
      options: PAPER_SOURCES.map((source) => ({ value: source, label: PAPER_SOURCE_NAMES[source] })),
      onToggle: toggleSource,
      /* Each index wears its mark here too, as on the results. */
      menu: [
        {
          id: "sources",
          items: PAPER_SOURCES.map((source) => ({
            id: source,
            label: PAPER_SOURCE_NAMES[source],
            icon: <PaperSourceDot source={source} />,
            checked: query.sources.includes(source),
            keepOpen: true,
            onSelect: () => toggleSource(source),
          })),
        },
      ],
    },
  ];
  return (
    <FilterBar
      label="Search and filter the indexes"
      search={search}
      afterSearch={afterSearch}
      filters={hidden ? [] : filters}
      sort={hidden ? undefined : { label: "Sort", value: query.sort, options: SORTS, onChange: (value) => update({ sort: value as PaperSort }) }}
      results={results}
      onClear={() => update({ yearFrom: null, yearTo: null, openAccess: false, sources: [] })}
    />
  );
}

/* The indexes that did not answer, grouped by what went wrong: "Crossref took too long to answer. Semantic Scholar and PubMed could not be reached." */
function silentSentence(silent: PaperSourceReport[]) {
  const groups: [PaperSourceReport["status"], (many: boolean) => string][] = [
    ["rate_limited", (many) => (many ? "are limiting requests right now" : "is limiting requests right now")],
    ["timeout", () => "took too long to answer"],
    ["failed", () => "could not be reached"],
  ];
  return groups
    .map(([status, verb]) => {
      const names = silent.filter((source) => source.status === status).map((source) => source.name);
      return names.length ? `${listFormat.format(names)} ${verb(names.length > 1)}.` : "";
    })
    .filter(Boolean)
    .join(" ");
}

/* The indexes that did not answer, in one quiet line: what happened to them, then what that means for the list. */
function SilentSources({ sources }: { sources: PaperSourceReport[] }) {
  const silent = sources.filter((source) => source.status !== "ok");
  if (silent.length === 0) return null;
  return (
    <p className="mt-4 flex items-start gap-2 type-small text-muted-foreground">
      <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
      <span>
        {silentSentence(silent)} {silent.length === 1 ? "Its" : "Their"} results are not included.
      </span>
    </p>
  );
}

function Body({
  run,
  pending,
  query,
  list,
  more,
  onMore,
  onAdd,
  onRetry,
  onClearFilters,
}: {
  run: Run | null;
  pending: boolean;
  query: PaperQuery;
  list: RefObject<HTMLDivElement | null>;
  more: BusyState;
  onMore: () => void;
  onAdd: (paper: PaperRow) => void;
  onRetry: () => void;
  onClearFilters: () => void;
}) {
  const filtered = query.yearFrom !== null || query.yearTo !== null || query.openAccess || query.sources.length > 0;
  /* Which results are saved, asked once for the page of results. */
  useSavedCheck(run && run.status === "ready" ? run.results.map((paper) => paper.id) : []);

  if (!run || (pending && run.results.length === 0)) {
    return (
      <div className="mt-6">
        <PaperResultsSkeleton rows={4} label={looksLikePaperId(query.q) ? "Looking up the paper" : "Searching the indexes"} />
      </div>
    );
  }

  if (run.status === "error" && run.error) {
    const { status, message, until } = run.error;
    if (status === 429) return <RateLimited until={until} onRetry={onRetry} />;
    if (status === 404 && looksLikePaperId(query.q)) {
      return <EmptyState size="page" className="mt-6" icon={<SearchX />} title="No paper has that identifier" description={message} />;
    }
    return <LoadFailure className="mt-6" title="Could not search for papers" reason={message} onRetry={onRetry} />;
  }

  const answered = run.sources.filter((source) => source.status === "ok");
  if (run.status === "ready" && run.sources.length > 0 && answered.length === 0) {
    const limited = run.sources.every((source) => source.status === "rate_limited");
    return (
      <LoadFailure
        className="mt-6"
        title={limited ? "The paper indexes are limiting requests" : "None of the paper indexes answered"}
        reason={`${silentSentence(run.sources)} Try again in a minute.`}
        onRetry={onRetry}
      />
    );
  }

  if (run.results.length === 0 && run.status === "ready") {
    return (
      <>
        <SilentSources sources={run.sources} />
        <EmptyState size="page"
          className="mt-6"
          icon={<SearchX />}
          title={`No papers matched “${run.q}”`}
          description={filtered ? "Try fewer or broader words, or remove a filter." : "Try fewer or broader words, another spelling, or an author’s family name."}
          action={filtered ? <Button onClick={onClearFilters}>Clear filters</Button> : undefined}
        />
      </>
    );
  }

  const refreshing = pending;
  return (
    <>
      <SilentSources sources={run.sources} />
      <BusyOverlay busy={refreshing} label="Updating results" placement="top" className="mt-4">
        <div ref={list} className="flex flex-col gap-1" aria-label="Papers">
          {run.results.map((paper) => (
            <PaperResult key={paper.id} paper={paper} onAdd={onAdd} lead={run.mode === "lookup" && run.identifier ? `The paper for ${identifierLabel(run.identifier, paper)}` : undefined} />
          ))}
        </div>
      </BusyOverlay>
      {run.mode === "search" && run.hasMore && !refreshing && (
        <div className="mt-6 flex justify-center">
          <BusyButton state={more} busyLabel="Loading" errorLabel="Not loaded" onClick={onMore}>
            Load more
          </BusyButton>
        </div>
      )}
    </>
  );
}

/* Twenty searches a minute from one address: what happened, how long to wait, and Try again once the wait is over. */
function RateLimited({ until, onRetry }: { until: number; onRetry: () => void }) {
  const [ready, setReady] = useState(() => Date.now() >= until);
  return (
    <EmptyState size="page"
      className="mt-6"
      icon={<Timer />}
      title="Too many searches in the last minute"
      description="Each search asks five outside indexes, so Axya allows twenty searches a minute."
      action={
        <>
          {!ready && (
            <span className="inline-flex items-center gap-2 type-small text-muted-foreground">
              You can search again in
              <Countdown target={until} units={["seconds"]} variant="compact" label="Time until you can search again" onComplete={() => setReady(true)} />
            </span>
          )}
          <Button onClick={onRetry} disabled={!ready}>
            Try again
          </Button>
        </>
      }
    />
  );
}
