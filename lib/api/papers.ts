import { apiFetch as request } from "@/lib/api/http";

/* Paper search across the open scholarly indexes (backend/src/modules/papers): GET /papers/search merges what OpenAlex, Crossref, arXiv, the other preprint servers (Preprints, through Sheaf, where the backend has it), Semantic Scholar, and PubMed return for one query, and says which of them answered; GET /papers/lookup resolves one DOI, arXiv id, or PubMed id. Both are signed in and held to 20 requests a minute per address. */

export const PAPER_SOURCES = ["openalex", "crossref", "arxiv", "preprints", "semantic_scholar", "pubmed"] as const;
export type PaperSourceId = (typeof PAPER_SOURCES)[number];
export type PaperSort = "relevance" | "recent" | "cited";

export const PAPER_SOURCE_NAMES: Record<PaperSourceId, string> = {
  openalex: "OpenAlex",
  crossref: "Crossref",
  arxiv: "arXiv",
  preprints: "Preprints",
  semantic_scholar: "Semantic Scholar",
  pubmed: "PubMed",
};

export type PaperRow = {
  /* Stable across searches: doi:…, arxiv:…, pmid:…, or the index's own id. */
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  abstract: string | null;
  doi: string | null;
  arxiv_id: string | null;
  /* arXiv's primary category (math.AG, hep-th) when arXiv returned the paper. */
  arxiv_category?: string | null;
  /* Volume, issue, and pages when Crossref or OpenAlex gave them. */
  biblio?: { volume: string | null; issue: string | null; pages: string | null } | null;
  pmid: string | null;
  sources: PaperSourceId[];
  citation_count: number | null;
  open_access: { is_open: boolean; pdf_url: string | null };
  url: string | null;
};

export type PaperSourceReport = {
  id: PaperSourceId;
  name: string;
  status: "ok" | "failed" | "timeout" | "rate_limited";
  /* The server's sentence when the index did not answer. */
  message: string | null;
  returned: number;
  total: number | null;
};

export type PaperSearchRow = {
  query: string;
  page: number;
  per_page: number;
  sort: PaperSort;
  results: PaperRow[];
  sources: PaperSourceReport[];
  has_more: boolean;
  cached: boolean;
};

export type PaperLookupRow = { identifier: string; paper: PaperRow; sources: PaperSourceReport[] };

/* What a search asks for; every field but the words has a default and is left out of the address when it has it. */
export type PaperQuery = {
  q: string;
  yearFrom: number | null;
  yearTo: number | null;
  openAccess: boolean;
  sources: PaperSourceId[];
  sort: PaperSort;
};

export const emptyPaperQuery: PaperQuery = { q: "", yearFrom: null, yearTo: null, openAccess: false, sources: [], sort: "relevance" };

export const searchPapers = (query: PaperQuery, page: number, signal?: AbortSignal) =>
  request<PaperSearchRow>("/papers/search", {
    signal,
    query: {
      q: query.q,
      page,
      year_from: query.yearFrom,
      year_to: query.yearTo,
      open_access: query.openAccess ? "true" : undefined,
      source: query.sources.length ? query.sources.join(",") : undefined,
      sort: query.sort === "relevance" ? undefined : query.sort,
    },
  });

export const lookupPaper = (id: string, signal?: AbortSignal) => request<PaperLookupRow>("/papers/lookup", { signal, query: { id } });

const year = (value: string | null) => {
  const parsed = value ? Number.parseInt(value, 10) : NaN;
  return Number.isInteger(parsed) && parsed >= 1600 && parsed <= 3000 ? parsed : null;
};

/* The search a page address describes: ?q=&from=&to=&oa=1&source=arxiv,pubmed&sort=recent. Anything unreadable is left at its default. */
export function paperQueryFrom(params: URLSearchParams): PaperQuery {
  const sources = (params.get("source") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is PaperSourceId => (PAPER_SOURCES as readonly string[]).includes(value));
  const sort = params.get("sort");
  return {
    q: (params.get("q") ?? "").trim(),
    yearFrom: year(params.get("from")),
    yearTo: year(params.get("to")),
    openAccess: params.get("oa") === "1",
    sources: [...new Set(sources)],
    sort: sort === "recent" || sort === "cited" ? sort : "relevance",
  };
}

/* The address's query string for a search, without the defaults. */
export function paperQueryString(query: PaperQuery): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.yearFrom) params.set("from", String(query.yearFrom));
  if (query.yearTo) params.set("to", String(query.yearTo));
  if (query.openAccess) params.set("oa", "1");
  if (query.sources.length) params.set("source", query.sources.join(","));
  if (query.sort !== "relevance") params.set("sort", query.sort);
  return params.toString();
}

/* Whether pasted text is a paper's identifier rather than words to search for: a DOI, an arXiv id (new or old style, with or without a version or "arXiv:"), a PubMed id ("PMID 123" or five or more digits), or an address on doi.org, arxiv.org, or PubMed. The backend reads it again and has the last word. */
export function looksLikePaperId(text: string): boolean {
  const value = text.trim();
  if (!value || /\s/.test(value.replace(/^(pmid|doi|arxiv)\s*:?\s*/i, ""))) return false;
  return (
    /^(https?:\/\/)?(dx\.)?doi\.org\/10\.\d{4,9}\//i.test(value) ||
    /^(doi:\s*)?10\.\d{4,9}\/\S+$/i.test(value) ||
    /^(https?:\/\/)?(www\.|export\.)?arxiv\.org\/(abs|pdf|html)\//i.test(value) ||
    /^(arxiv:\s*)?(\d{4}\.\d{4,5}|[a-z-]+(\.[a-z]{2})?\/\d{7})(v\d+)?$/i.test(value) ||
    /^(https?:\/\/)?(pubmed\.ncbi\.nlm\.nih\.gov\/|(www\.)?ncbi\.nlm\.nih\.gov\/pubmed\/)\d+\/?$/i.test(value) ||
    /^pmid\s*:?\s*\d{1,9}$/i.test(value) ||
    /^\d{5,9}$/.test(value)
  );
}

/* How Axya can bring a paper into a chat: from arXiv by its id, by its DOI when an index knows a free copy (the server then finds the PDF), or not yet. */
export type PaperImport = { kind: "arxiv"; id: string } | { kind: "doi"; doi: string } | { kind: "none" };

export function paperImportOf(paper: Pick<PaperRow, "arxiv_id" | "doi" | "open_access">): PaperImport {
  if (paper.arxiv_id) return { kind: "arxiv", id: paper.arxiv_id };
  if (paper.doi && paper.open_access.is_open) return { kind: "doi", doi: paper.doi };
  return { kind: "none" };
}
