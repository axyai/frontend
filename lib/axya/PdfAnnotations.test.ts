import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Deleting a mark against a stand-in for the highlight routes: it leaves at once, its delete waits out the toast's Undo, and Undo brings it back as it was without anything having been sent. */

const api = vi.hoisted(() => ({
  listHighlightRows: vi.fn(),
  createHighlightRow: vi.fn(),
  updateHighlightRow: vi.fn(),
  deleteHighlightRow: vi.fn(),
}));
const toasts = vi.hoisted(() => ({ toast: vi.fn() }));
vi.mock("@/lib/api/pdfs", () => api);
vi.mock("@razzui/ui/feedback/Toast", () => toasts);

import { HIGHLIGHT_UNDO_MS, pdfHighlightsNow, removePdfHighlight, retryPdfHighlights } from "./PdfAnnotations";

const PDF = "11111111-1111-4111-8111-111111111111";
const row = (id: string, note: string | null = null) => ({ id, pdf_id: PDF, page_number: 1, text_content: `Passage ${id}`, rects: [], bounding_box: null, color: "yellow", note, is_comment: note !== null, created_by: "u1", created_at: "2026-11-12T10:00:00.000Z", edited_at: null, author: { id: "u1", username: "noether", full_name: "Emmy Noether", avatar_url: null } });
const ids = () => pdfHighlightsNow(PDF).map((mark) => mark.id);
const lastToast = () => toasts.toast.mock.calls.at(-1)![0] as { title: string; tone?: string; duration?: number; action?: { label: string; onClick: () => void } };

beforeEach(async () => {
  vi.useFakeTimers();
  Object.values(api).forEach((mock) => mock.mockReset());
  toasts.toast.mockReset();
  api.listHighlightRows.mockResolvedValue([row("a"), row("b", "A comment"), row("c")]);
  api.deleteHighlightRow.mockResolvedValue(undefined);
  await retryPdfHighlights(PDF);
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe("deleting a highlight", () => {
  it("takes it away at once and sends nothing until the Undo has run out", async () => {
    removePdfHighlight(PDF, "b");
    expect(ids()).toEqual(["a", "c"]);
    expect(lastToast()).toMatchObject({ title: "Comment deleted", duration: HIGHLIGHT_UNDO_MS, action: { label: "Undo" } });
    await vi.advanceTimersByTimeAsync(HIGHLIGHT_UNDO_MS - 1);
    expect(api.deleteHighlightRow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(api.deleteHighlightRow).toHaveBeenCalledTimes(1);
    expect(api.deleteHighlightRow).toHaveBeenCalledWith("b");
    expect(ids()).toEqual(["a", "c"]);
  });

  it("Undo puts it back where it was, and the server never hears of the delete", async () => {
    removePdfHighlight(PDF, "a");
    expect(lastToast().title).toBe("Highlight deleted");
    lastToast().action!.onClick();
    expect(ids()).toEqual(["a", "b", "c"]);
    await vi.advanceTimersByTimeAsync(HIGHLIGHT_UNDO_MS * 2);
    expect(api.deleteHighlightRow).not.toHaveBeenCalled();
  });

  it("stays away through a read of the PDF made while the Undo is still offered", async () => {
    removePdfHighlight(PDF, "c");
    await retryPdfHighlights(PDF);
    expect(ids()).toEqual(["a", "b"]);
  });

  it("comes back with the server's sentence when the delete is refused", async () => {
    api.deleteHighlightRow.mockRejectedValue(new Error("You can only delete highlights you made."));
    removePdfHighlight(PDF, "b");
    await vi.advanceTimersByTimeAsync(HIGHLIGHT_UNDO_MS);
    expect(ids()).toEqual(["a", "b", "c"]);
    expect(lastToast()).toMatchObject({ title: "Could not delete the comment", description: "You can only delete highlights you made.", tone: "failure" });
  });
});
