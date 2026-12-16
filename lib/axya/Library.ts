import type { StatusState } from "@razzui/ui/inputs/StatusCycle";
import type { LibraryFolder, LibraryItem, LibraryPaper, ReadStatus } from "@/lib/api/library";

/* The library page's pure helpers: how a saved paper's place of publication, people, and reference read, and the folder tree from the flat list the server sends. */

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv)$/i;

/* A display name split into given names and family name; lowercase particles (van, der, de) stay with the family name, and a suffix stays apart. */
export function nameParts(display: string): { given: string; family: string; suffix: string } {
  const words = display.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0) return { given: "", family: "", suffix: "" };
  let suffix = "";
  if (words.length > 2 && SUFFIX.test(words[words.length - 1])) suffix = words.pop()!;
  if (words.length === 1) return { given: "", family: words[0], suffix };
  let start = words.length - 1;
  while (start > 1 && /^\p{Ll}/u.test(words[start - 1])) start -= 1;
  return { given: words.slice(0, start).join(" "), family: words.slice(start).join(" "), suffix };
}

/* "Bartel Leendert van der Waerden" as "B. L. van der Waerden", the way mathematics journals print people. Initials already written stay as they are. */
export function initialsName(display: string): string {
  const { given, family, suffix } = nameParts(display);
  if (!given) return [family, suffix].filter(Boolean).join(" ");
  const initials = given
    .split(" ")
    .map((part) =>
      part
        .split("-")
        .map((piece) => (/^\p{L}\.$/u.test(piece) ? piece : piece ? `${piece[0]}.` : ""))
        .join("-"),
    )
    .join(" ");
  return [initials, family, suffix].filter(Boolean).join(" ");
}

const list = new Intl.ListFormat("en", { type: "conjunction" });

/* The people of a paper for a row: up to three, then "and n others". */
export function authorsShort(authors: string[], max = 3): string {
  if (authors.length === 0) return "Authors not listed";
  if (authors.length <= max + 1) return list.format(authors);
  return `${authors.slice(0, max).join(", ")}, and ${authors.length - max} others`;
}

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" ? String(value) : null);

/* Where a paper appeared, as mathematics journals cite it: "Mathematische Annalen 83 (1921), no. 1-2, 24–66"; a book as its publisher and year; a preprint as its arXiv id. */
export function placeLine(paper: LibraryPaper): string {
  const volume = text(paper.details.volume);
  const issue = text(paper.details.issue);
  const pages = text(paper.details.pages)?.replace(/\s*-+\s*/, "–") ?? null;
  const publisher = text(paper.details.publisher);
  const venue = paper.venue && !/^arxiv\b/i.test(paper.venue) ? paper.venue : null;
  if (venue) {
    const head = volume ? `${venue} ${volume}` : venue;
    const year = paper.year ? (volume ? ` (${paper.year})` : `, ${paper.year}`) : "";
    return `${head}${year}${issue ? `, no. ${issue}` : ""}${pages ? `, ${pages}` : ""}`;
  }
  if (publisher) return [publisher, paper.year].filter(Boolean).join(", ");
  if (paper.arxiv_id) return `arXiv:${paper.arxiv_id}${paper.year ? ` (${paper.year})` : ""}`;
  return paper.year ? String(paper.year) : "";
}

/* A plain reference in the style of the AMS journals: "E. Noether, Idealtheorie in Ringbereichen, Math. Ann. 83 (1921), no. 1-2, 24–66. doi:10.1007/BF01464225". Mathematics in the title stays as TeX, for pasting into a document. */
export function plainReference(paper: LibraryPaper): string {
  const people = paper.authors.length ? list.format(paper.authors.map(initialsName)) : "Anonymous";
  const place = placeLine(paper);
  const ids = [paper.doi ? `doi:${paper.doi}` : null, paper.arxiv_id ? `arXiv:${paper.arxiv_id}${paper.arxiv_category ? ` [${paper.arxiv_category}]` : ""}` : null].filter(Boolean).join(", ");
  return `${people}, ${paper.title}${place && !place.startsWith("arXiv:") ? `, ${place}` : ""}.${ids ? ` ${ids}.` : ""}`;
}

export const READ_LABEL: Record<ReadStatus, string> = { unread: "Unread", reading: "Reading", read: "Read" };
export const NEXT_READ: Record<ReadStatus, ReadStatus> = { unread: "reading", reading: "read", read: "unread" };
/* The reading states as StatusCycle draws them: an empty ring, a half arc in amber, a full ring with a check in the success tone. */
export const READ_STATES: readonly StatusState<ReadStatus>[] = [
  { value: "unread", label: READ_LABEL.unread, progress: 0, tone: "muted" },
  { value: "reading", label: READ_LABEL.reading, progress: 0.5, tone: "amber" },
  { value: "read", label: READ_LABEL.read, progress: 1, tone: "success" },
];

export type FolderNode = LibraryFolder & { children: FolderNode[]; depth: number };

/* The folders as a tree, siblings in their saved order. A folder whose parent is missing (deleted meanwhile) sits at the top. */
export function folderTree(folders: LibraryFolder[]): FolderNode[] {
  const byParent = new Map<string | null, LibraryFolder[]>();
  const ids = new Set(folders.map((folder) => folder.id));
  for (const folder of folders) {
    const parent = folder.parent_id && ids.has(folder.parent_id) ? folder.parent_id : null;
    byParent.set(parent, [...(byParent.get(parent) ?? []), folder]);
  }
  const build = (parent: string | null, depth: number): FolderNode[] =>
    (byParent.get(parent) ?? [])
      .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
      .map((folder) => ({ ...folder, depth, children: build(folder.id, depth + 1) }));
  return build(null, 0);
}

/* "Invariant theory / Finite generation", for a folder's full name. */
export function folderPath(folders: LibraryFolder[], id: string): string {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const names: string[] = [];
  for (let current = byId.get(id), guard = 0; current && guard < 20; current = current.parent_id ? byId.get(current.parent_id) : undefined, guard += 1) names.unshift(current.name);
  return names.join(" / ");
}

/* The folder and every folder inside it. */
export function folderAndBelow(folders: LibraryFolder[], id: string): Set<string> {
  const found = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of folders)
      if (folder.parent_id && found.has(folder.parent_id) && !found.has(folder.id)) {
        found.add(folder.id);
        grew = true;
      }
  }
  return found;
}

/* A file name for an export of this scope: "invariant-theory.bib". */
export function slugName(name: string): string {
  return name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "library";
}

/* The ids a drag of a row carries: the whole selection when the row is in it, else the row alone. */
export function draggedIds(item: LibraryItem, selection: string[]): string[] {
  return selection.includes(item.id) ? selection : [item.id];
}

export const LIBRARY_DRAG_TYPE = "application/x-axya-library-items";
