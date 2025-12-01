import { describe, expect, it } from "vitest";
import type { LibraryFolder, LibraryPaper } from "@/lib/api/library";
import { emptyLibraryQuery, libraryFiltered, libraryQueryFrom, libraryQueryParams } from "./LibraryAddress";
import { authorsShort, folderAndBelow, folderPath, folderTree, initialsName, nameParts, placeLine, plainReference } from "./Library";

const paper = (overrides: Partial<LibraryPaper> = {}): LibraryPaper => ({
  key: "doi:10.1007/bf01464225",
  title: "Idealtheorie in Ringbereichen",
  authors: ["Emmy Noether"],
  year: 1921,
  venue: "Mathematische Annalen",
  abstract: null,
  doi: "10.1007/BF01464225",
  arxiv_id: null,
  arxiv_category: null,
  pmid: null,
  url: "https://doi.org/10.1007/BF01464225",
  pdf_url: null,
  is_open: false,
  details: { volume: "83", issue: "1-2", pages: "24-66" },
  origin: "index",
  matching: false,
  match_error: null,
  ...overrides,
});

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const folder = (n: number, name: string, parent: number | null, position = 0): LibraryFolder => ({ id: ID(n), parent_id: parent ? ID(parent) : null, name, position, count: 0, created_at: `2026-11-0${n}T00:00:00Z` });

describe("people", () => {
  it("splits names with particles and suffixes, and writes initials as journals do", () => {
    expect(nameParts("Bartel Leendert van der Waerden")).toEqual({ given: "Bartel Leendert", family: "van der Waerden", suffix: "" });
    expect(initialsName("Bartel Leendert van der Waerden")).toBe("B. L. van der Waerden");
    expect(initialsName("Jean-Pierre Serre")).toBe("J.-P. Serre");
    expect(initialsName("C. N. Yang")).toBe("C. N. Yang");
    expect(initialsName("Euclid")).toBe("Euclid");
  });

  it("shortens long author lists for a row", () => {
    expect(authorsShort(["Michael F. Atiyah", "Raoul Bott"])).toBe("Michael F. Atiyah and Raoul Bott");
    expect(authorsShort(["A", "B", "C", "D", "E", "F"])).toBe("A, B, C, and 3 others");
    expect(authorsShort([])).toBe("Authors not listed");
  });
});

describe("where a paper appeared", () => {
  it("reads as mathematics journals cite it", () => {
    expect(placeLine(paper())).toBe("Mathematische Annalen 83 (1921), no. 1-2, 24–66");
    expect(placeLine(paper({ details: { publisher: "Springer" }, venue: null, year: 1930 }))).toBe("Springer, 1930");
    expect(placeLine(paper({ venue: "arXiv: Algebraic Geometry", details: {}, arxiv_id: "alg-geom/9411018", year: 1994 }))).toBe("arXiv:alg-geom/9411018 (1994)");
  });

  it("writes a plain reference in the AMS style, keeping the TeX", () => {
    expect(plainReference(paper())).toBe("E. Noether, Idealtheorie in Ringbereichen, Mathematische Annalen 83 (1921), no. 1-2, 24–66. doi:10.1007/BF01464225.");
    expect(plainReference(paper({ title: "The large $N$ limit", authors: ["Juan Maldacena"], venue: null, details: {}, doi: null, arxiv_id: "hep-th/9711200", arxiv_category: "hep-th", year: 1997 }))).toBe("J. Maldacena, The large $N$ limit. arXiv:hep-th/9711200 [hep-th].");
  });
});

describe("folders", () => {
  const folders = [folder(2, "Finite generation", 1), folder(1, "Invariant theory", null, 0), folder(3, "Ideal theory", null, 1), folder(4, "Nagata", 2)];

  it("nests them in their saved order", () => {
    const tree = folderTree(folders);
    expect(tree.map((node) => node.name)).toEqual(["Invariant theory", "Ideal theory"]);
    expect(tree[0].children.map((node) => node.name)).toEqual(["Finite generation"]);
    expect(tree[0].children[0].children[0]).toMatchObject({ name: "Nagata", depth: 2 });
  });

  it("names a folder by its path and finds what is inside it", () => {
    expect(folderPath(folders, ID(4))).toBe("Invariant theory / Finite generation / Nagata");
    expect([...folderAndBelow(folders, ID(1))].sort()).toEqual([ID(1), ID(2), ID(4)]);
  });
});

describe("the library's address", () => {
  it("reads every part and ignores what it cannot read", () => {
    const query = libraryQueryFrom(new URLSearchParams(`view=library&folder=${ID(1)}&tags=${ID(2)},nonsense,${ID(2)}&status=reading&starred=1&pdf=1&find=chain&sort=year&lib=bad`));
    expect(query).toEqual({ project: null, folder: ID(1), tags: [ID(2)], status: "reading", starred: true, pdf: true, find: "chain", sort: "year" });
    expect(libraryQueryFrom(new URLSearchParams("folder=none&status=skimmed&sort=cited"))).toMatchObject({ folder: "none", status: null, sort: "added" });
  });

  it("writes only what differs from the defaults, and round-trips", () => {
    expect(libraryQueryParams(emptyLibraryQuery, null).toString()).toBe("view=library");
    const query = { ...emptyLibraryQuery, folder: "none", find: "Noether", sort: "author" as const };
    const params = libraryQueryParams(query, ID(9));
    expect(params.get("item")).toBe(ID(9));
    expect(libraryQueryFrom(params)).toEqual(query);
    expect(libraryFiltered(query)).toBe(true);
    expect(libraryFiltered(emptyLibraryQuery)).toBe(false);
  });
});
