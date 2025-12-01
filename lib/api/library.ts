import { apiFetch as request } from "@/lib/api/http";

/* Saved papers (backend/src/modules/library): a person's own library, and each project's they are in. Every route is signed in; `project` names a project's library, and without it a route works on the person's own. Saving from search sends only the id search gave the paper: the server writes the paper's details from what it fetched itself. */

export const TAG_COLORS = ["gray", "red", "orange", "amber", "green", "teal", "blue", "indigo", "purple", "pink"] as const;
export type TagColor = (typeof TAG_COLORS)[number];
/* The backend names the neutral tag color "grey" (backend/src/modules/library/library.types.ts), where the interface, with the kit's hues, says "gray": a color is translated here on its way in and out, so nothing past this file sees the backend's spelling. */
type StoredTagColor = Exclude<TagColor, "gray"> | "grey";
type StoredTag = Omit<LibraryTag, "color"> & { color: StoredTagColor };
const storedColor = (color: TagColor): StoredTagColor => (color === "gray" ? "grey" : color);
const readTag = (tag: StoredTag): LibraryTag => ({ ...tag, color: tag.color === "grey" ? "gray" : tag.color });
export const READ_STATUSES = ["unread", "reading", "read"] as const;
export type ReadStatus = (typeof READ_STATUSES)[number];
export type ItemSort = "added" | "year" | "title" | "author";
export type ExportFormat = "bibtex" | "ris" | "csl";

export type LibraryPaper = {
  key: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string | null;
  abstract: string | null;
  doi: string | null;
  arxiv_id: string | null;
  arxiv_category: string | null;
  pmid: string | null;
  url: string | null;
  pdf_url: string | null;
  is_open: boolean;
  details: Record<string, string | number | null>;
  /* index: details from the scholarly indexes; person: described by someone in this library, so its details can be edited. */
  origin: "index" | "person";
  matching: boolean;
  match_error: string | null;
};

export type LibraryItem = {
  id: string;
  library_id: string;
  cite_key: string;
  paper: LibraryPaper;
  added_at: string;
  updated_at: string;
  added_by: { id: string; username: string; full_name: string } | null;
  note: string | null;
  read_status: ReadStatus;
  starred: boolean;
  pdf: { id: string; chat_id: string; chat_title: string; file_name: string } | null;
  folder_ids: string[];
  tag_ids: string[];
  /* Set for a paper a Zotero sync brought in: the name of the PDF attached to it there, which Add to chat fetches, or null. */
  zotero: { pdf: string | null } | null;
};

export type LibraryFolder = { id: string; parent_id: string | null; name: string; position: number; count: number; created_at: string };
export type LibraryTag = { id: string; name: string; color: TagColor; count: number; created_at: string };

export type LibraryLimits = {
  items: number;
  folders: number;
  tags: number;
  folder_depth: number;
  note_chars: number;
  import_chars: number;
  import_entries: number;
  bulk: number;
  saved_check: number;
  per_page: number;
};

export type LibraryOverview = {
  library: { id: string; kind: "personal" | "project"; project: { id: string; title: string } | null; role: string; can_edit: boolean; limits: LibraryLimits };
  counts: { all: number; unread: number; reading: number; read: number; starred: number; with_pdf: number; unfiled: number; matching: number };
  folders: LibraryFolder[];
  tags: LibraryTag[];
};

export type LibraryChoice = { id: string | null; kind: "personal" | "project"; project: { id: string; title: string } | null; role: string; can_edit: boolean; count: number };

export type ItemPage = { items: LibraryItem[]; page: number; per_page: number; total: number; has_more: boolean };

export type ImportEntry = {
  index: number;
  line: number;
  key: string | null;
  title: string | null;
  status: "saved" | "duplicate" | "unreadable" | "skipped";
  item_id: string | null;
  message: string | null;
  matching: boolean;
};
export type ImportReport = { format: ExportFormat; saved: number; duplicates: number; unreadable: number; skipped: number; matching: number; entries: ImportEntry[] };
export type ExportResult = { format: ExportFormat; file_name: string; content_type: string; count: number; content: string };

/* What the list asks for; the page keeps it in the address. */
export type LibraryQuery = {
  /* A project's library, or null for the person's own. */
  project: string | null;
  /* A folder id, "none" for papers in no folder, or null for every paper. */
  folder: string | null;
  tags: string[];
  status: ReadStatus | null;
  starred: boolean;
  pdf: boolean;
  find: string;
  sort: ItemSort;
  /* With a folder, its subfolders' papers too. */
  subfolders?: boolean;
};

const scope = (project: string | null) => (project ? { project } : {});

export const listLibraries = () => request<{ libraries: LibraryChoice[] }>("/library/libraries");
export const getLibrary = (project: string | null, signal?: AbortSignal) =>
  request<Omit<LibraryOverview, "tags"> & { tags: StoredTag[] }>("/library", { signal, query: scope(project) }).then((overview): LibraryOverview => ({ ...overview, tags: overview.tags.map(readTag) }));

export const listItems = (query: LibraryQuery, page: number, perPage = 50, signal?: AbortSignal) =>
  request<ItemPage>("/library/items", {
    signal,
    query: {
      ...scope(query.project),
      page,
      per_page: perPage,
      sort: query.sort === "added" ? undefined : query.sort,
      folder: query.folder ?? undefined,
      subfolders: query.subfolders && query.folder && query.folder !== "none" ? "true" : undefined,
      tags: query.tags.length ? query.tags.join(",") : undefined,
      status: query.status ?? undefined,
      starred: query.starred ? "true" : undefined,
      has_pdf: query.pdf ? "true" : undefined,
      q: query.find || undefined,
    },
  });

export const getItem = (id: string, signal?: AbortSignal) => request<LibraryItem>(`/library/items/${encodeURIComponent(id)}`, { signal });
export const saveItem = (paperId: string, project: string | null = null) => request<{ item: LibraryItem; created: boolean }>("/library/items", { method: "POST", body: { paper_id: paperId, ...scope(project) } });
export const saveOwnItem = (body: { title: string; authors?: string[]; year?: number; venue?: string; abstract?: string; doi?: string; arxiv_id?: string; pdf_id?: string; project?: string }) =>
  request<{ item: LibraryItem; created: boolean }>("/library/items/own", { method: "POST", body });
export const updateItem = (id: string, body: { note?: string | null; read_status?: ReadStatus; starred?: boolean; cite_key?: string; folder_ids?: string[]; tag_ids?: string[] }) =>
  request<LibraryItem>(`/library/items/${encodeURIComponent(id)}`, { method: "PATCH", body });
export const updateItemPaper = (id: string, body: { title?: string; authors?: string[]; year?: number | null; venue?: string | null; abstract?: string | null }) =>
  request<LibraryItem>(`/library/items/${encodeURIComponent(id)}/paper`, { method: "PATCH", body });
export const removeItem = (id: string) => request<void>(`/library/items/${encodeURIComponent(id)}`, { method: "DELETE" });

export type BulkAction = "add_to_folder" | "remove_from_folder" | "tag" | "untag" | "set_status" | "star" | "unstar" | "remove";
export const bulkItems = (project: string | null, body: { action: BulkAction; item_ids: string[]; folder_id?: string; tag_id?: string; read_status?: ReadStatus }) =>
  request<{ changed: number }>("/library/items/bulk", { method: "POST", body: { ...body, ...scope(project) } });

/* Which of a page of search results are saved: search id to library item id. The ids go in the body, since a DOI may hold a comma. */
export const savedIds = (ids: string[], project: string | null = null, signal?: AbortSignal) =>
  request<{ saved: Record<string, string> }>("/library/saved", { method: "POST", signal, body: { ids, ...scope(project) } });

export const libraryForPdf = (pdfId: string, signal?: AbortSignal) =>
  request<{ item: LibraryItem | null; paper_id: string | null; suggestion: { title: string; authors?: string[]; from?: "file" | "name" } }>(`/library/pdf/${encodeURIComponent(pdfId)}`, { signal });

export const createFolder = (project: string | null, name: string, parentId: string | null = null) =>
  request<LibraryFolder>("/library/folders", { method: "POST", body: { name, ...(parentId ? { parent_id: parentId } : {}), ...scope(project) } });
export const updateFolder = (id: string, body: { name?: string; parent_id?: string | null; position?: number }) => request<LibraryFolder>(`/library/folders/${encodeURIComponent(id)}`, { method: "PATCH", body });
export const deleteFolder = (id: string) => request<{ deleted_folders: number }>(`/library/folders/${encodeURIComponent(id)}`, { method: "DELETE" });

export const createTag = (project: string | null, name: string, color: TagColor) => request<StoredTag>("/library/tags", { method: "POST", body: { name, color: storedColor(color), ...scope(project) } }).then(readTag);
export const updateTag = (id: string, body: { name?: string; color?: TagColor }) =>
  request<StoredTag>(`/library/tags/${encodeURIComponent(id)}`, { method: "PATCH", body: { ...body, ...(body.color ? { color: storedColor(body.color) } : {}) } }).then(readTag);
export const deleteTag = (id: string) => request<void>(`/library/tags/${encodeURIComponent(id)}`, { method: "DELETE" });
export const mergeTag = (id: string, into: string) => request<StoredTag>(`/library/tags/${encodeURIComponent(id)}/merge`, { method: "POST", body: { into } }).then(readTag);

export const importLibrary = (project: string | null, body: { text: string; format?: ExportFormat | "auto"; folder_id?: string; tag_id?: string }) =>
  request<ImportReport>("/library/import", { method: "POST", body: { ...body, ...scope(project) } });
export const exportLibrary = (project: string | null, body: { format: ExportFormat; item_ids?: string[]; folder_id?: string; subfolders?: boolean; abstracts?: boolean; notes?: boolean }) =>
  request<ExportResult>("/library/export", { method: "POST", body: { ...body, ...scope(project) } });
