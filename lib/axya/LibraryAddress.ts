import type { ItemSort, LibraryQuery, ReadStatus } from "@/lib/api/library";

/* The library view's address: what the list shows (which library, place, tags, reading state, search, and sort) and which paper is open, in the query string of /papers, so a view can be reloaded or sent. Pure, so it is tested without a browser. */

export const emptyLibraryQuery: LibraryQuery = { project: null, folder: null, tags: [], status: null, starred: false, pdf: false, find: "", sort: "added" };

const STATUSES: readonly string[] = ["unread", "reading", "read"];
const SORTS: readonly string[] = ["added", "year", "title", "author"];
const ID = /^[0-9a-f-]{36}$/i;

/* The library view an address describes: ?view=library&lib=<project>&folder=<id|none>&tags=a,b&status=reading&starred=1&pdf=1&find=words&sort=year&item=<id>. Anything unreadable is left at its default. */
export function libraryQueryFrom(params: URLSearchParams): LibraryQuery {
  const folder = params.get("folder");
  const status = params.get("status");
  const sort = params.get("sort");
  const project = params.get("lib");
  return {
    project: project && ID.test(project) ? project : null,
    folder: folder === "none" || (folder && ID.test(folder)) ? folder : null,
    tags: [...new Set((params.get("tags") ?? "").split(",").filter((tag) => ID.test(tag)))],
    status: status && STATUSES.includes(status) ? (status as ReadStatus) : null,
    starred: params.get("starred") === "1",
    pdf: params.get("pdf") === "1",
    find: (params.get("find") ?? "").trim().slice(0, 300),
    sort: sort && SORTS.includes(sort) ? (sort as ItemSort) : "added",
  };
}

/* The library part of an address, without the defaults. */
export function libraryQueryParams(query: LibraryQuery, item: string | null): URLSearchParams {
  const params = new URLSearchParams();
  params.set("view", "library");
  if (query.project) params.set("lib", query.project);
  if (query.folder) params.set("folder", query.folder);
  if (query.tags.length) params.set("tags", query.tags.join(","));
  if (query.status) params.set("status", query.status);
  if (query.starred) params.set("starred", "1");
  if (query.pdf) params.set("pdf", "1");
  if (query.find) params.set("find", query.find);
  if (query.sort !== "added") params.set("sort", query.sort);
  if (item) params.set("item", item);
  return params;
}

/* Whether the list is narrowed by anything beyond the place chosen in the sidebar. */
export const libraryFiltered = (query: LibraryQuery) => Boolean(query.find || query.tags.length || query.status || query.starred || query.pdf);
