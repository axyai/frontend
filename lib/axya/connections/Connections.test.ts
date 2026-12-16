import { describe, expect, it, vi } from "vitest";
import type { LinkedSource } from "../../api/connections";
import { fileItem, fileQuoteBody, fileQuoteOf, linkedPlace, linkedSnippet, placeOfItem } from "./ChatSources";
import { changesSummary, fileSize, sourceSummary } from "./LinkedSources";

/* The words and addresses of linked sources: pure functions, so the modules they sit beside (the toast, the client) are stood in for. */
vi.mock("@razzui/ui/feedback/Toast", () => ({ toast: vi.fn() }));
vi.mock("@/lib/api/connections", () => ({}));
vi.mock("@razzui/ui/lib/failure", () => ({ failureSentence: () => "" }));
vi.mock("@/lib/axya/live/LiveConnection", () => ({ acquireLive: vi.fn(), releaseLive: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ onStreamEvent: vi.fn() }));

const FILE = "f07913a3-8699-46e5-a228-05a111b45dac";
const source = (patch: Partial<LinkedSource>): LinkedSource => ({ id: "s", chat_id: "c", project_id: null, provider: "github", provider_name: "GitHub", kind: "repository", title: "euler/basel-problem", branch: "main", paths: null, status: "ready", error: null, files: 7, files_total: 7, files_done: 7, skipped: 1, changes: null, connected: true, added_by: { id: "u", name: "Leonhard Euler" }, read_at: null, created_at: "2026-11-12T10:00:00Z", ...patch });

describe("a linked file on a source", () => {
  it("words its lines in place of a page", () => {
    expect(linkedPlace({ fileId: FILE, lineStart: 9, lineEnd: 20 })).toMatchObject({ fileId: FILE, detail: "Lines 9 to 20", openLabel: "Open lines" });
    expect(linkedPlace({ fileId: FILE, lineStart: 4, lineEnd: 4 }).detail).toBe("Line 4");
    expect(linkedPlace({ fileId: FILE, page: 2 }).detail).toBeUndefined();
    expect(linkedPlace({ fileId: null, lineStart: 1, lineEnd: 2 })).toEqual({});
  });

  it("is the desk's item and comes back from the address", () => {
    expect(fileItem({ fileId: FILE, lineStart: 9, lineEnd: 20 })).toBe(`file:${FILE}:9-20`);
    expect(fileItem({ fileId: FILE, page: 3 })).toBe(`file:${FILE}:p3`);
    expect(placeOfItem(`file:${FILE}:9-20`)).toEqual({ fileId: FILE, lineStart: 9, lineEnd: 20, page: null });
    expect(placeOfItem(`file:${FILE}:p3`)).toEqual({ fileId: FILE, lineStart: null, lineEnd: null, page: 3 });
    expect(placeOfItem(`file:${FILE}`)).toEqual({ fileId: FILE, lineStart: null, lineEnd: null, page: null });
    for (const other of ["pdf", "sources", "file:not-an-id", `file:${FILE}:x`, null]) expect(placeOfItem(other)).toBeNull();
  });

  it("typesets LaTeX's own delimiters in its card, and leaves any other source alone", () => {
    expect(linkedSnippet({ fileId: FILE }, String.raw`The series \[ \frac{\sin x}{x} = 1 \] vanishes at \(x = \pi\).`)).toBe(String.raw`The series $\frac{\sin x}{x} = 1$ vanishes at $x = \pi$.`);
    expect(linkedSnippet({ fileId: null }, String.raw`\[ a \]`)).toBe(String.raw`\[ a \]`);
  });
});

describe("a linked source in a few words", () => {
  it("says what it holds, how far its read has got, or that it failed", () => {
    expect(sourceSummary(source({}))).toBe("main, 7 files");
    expect(sourceSummary(source({ branch: null, files: 1 }))).toBe("1 file");
    expect(sourceSummary(source({ status: "reading", files_total: 7, files_done: 2 }))).toBe("Reading 3 of 7");
    expect(sourceSummary(source({ status: "reading", files_total: 0, files_done: 0 }))).toBe("Reading");
    expect(sourceSummary(source({ status: "failed" }))).toBe("Not read");
  });

  it("says what a refresh found", () => {
    expect(changesSummary(null)).toBeNull();
    expect(changesSummary({ added: 0, changed: 0, removed: 0 })).toBe("Nothing changed");
    expect(changesSummary({ added: 1, changed: 2, removed: 0 })).toBe("2 changed, 1 added");
  });

  it("gives a size in the unit that reads best", () => {
    expect(fileSize(863)).toBe("863 B");
    expect(fileSize(2048)).toBe("2 KB");
    expect(fileSize(3 * 1024 * 1024)).toBe("3.0 MB");
  });
});

describe("quoting lines of a linked file", () => {
  const file = { id: FILE, path: "notes/basel.tex" };
  it("keeps the lines in order, whichever way the selection ran, and the words chosen", () => {
    expect(fileQuoteOf(file, 14, 12, "\\sum_{n\\ge 1} n^{-2} = \\pi^2/6\n")).toEqual({ fileId: FILE, path: "notes/basel.tex", lineStart: 12, lineEnd: 14, text: "\\sum_{n\\ge 1} n^{-2} = \\pi^2/6" });
    expect(fileQuoteOf(file, 3, 3, "   \n ")).toBeNull();
    expect(fileQuoteOf(file, 0, 2, "x")).toBeNull();
    expect(fileQuoteOf(file, 1, 1, "y".repeat(5000))?.text).toHaveLength(4000);
  });
  it("sends a chip as the stream's quote: lines, or a page for a PDF kept with a project", () => {
    expect(fileQuoteBody({ kind: "file", fileId: FILE, lineStart: 12, lineEnd: 14, text: "a" })).toEqual({ source_file_id: FILE, line_start: 12, line_end: 14, text: "a" });
    expect(fileQuoteBody({ kind: "file", fileId: FILE, page: 3, text: "b" })).toEqual({ source_file_id: FILE, page: 3, text: "b" });
    expect(fileQuoteBody({ kind: "highlight", fileId: FILE, text: "c" })).toBeNull();
  });
});
