import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrashRow } from "@/lib/api/trash";

/* The trash page's store against a stand-in for the trash routes: every write leaves the list at once and comes back where it was when the server refuses it. */

const api = vi.hoisted(() => ({
  listTrashRows: vi.fn(),
  restoreTrashRows: vi.fn(),
  deleteTrashRows: vi.fn(),
  emptyTrashRows: vi.fn(),
  restoreTrashRow: vi.fn(),
}));
vi.mock("@/lib/api/trash", () => api);
vi.mock("@razzui/ui/feedback/Toast", () => ({ toast: vi.fn() }));
vi.mock("@razzui/ui/lib/failure", () => ({ failureSentence: (reason: unknown, fallback = "The server could not be reached.") => (reason instanceof Error && reason.message) || fallback }));

const row = (kind: TrashRow["kind"], id: string, overrides: Partial<TrashRow> = {}): TrashRow => ({
  kind,
  id,
  title: id,
  deleted_at: "2026-11-10T00:00:00Z",
  purge_at: "2026-12-10T00:00:00Z",
  days_left: 28,
  deleted_by: null,
  owner: null,
  place: { kind: "personal", id: null, title: null, available: true },
  can_restore: true,
  can_delete_forever: true,
  delete_refusal: null,
  detail: {},
  ...overrides,
});

async function freshStore(items: TrashRow[]) {
  vi.resetModules();
  api.listTrashRows.mockResolvedValue({ items, retention_days: 30 });
  const store = await import("./Trash");
  await store.readTrash();
  return store;
}

describe("the trash store", () => {
  beforeEach(() => vi.clearAllMocks());

  it("restores what the server accepts and puts back, in place, what it refuses", async () => {
    const store = await freshStore([row("chat", "a"), row("panel", "b"), row("paper", "c")]);
    api.restoreTrashRows.mockResolvedValue({
      results: [
        { ok: true, kind: "chat", id: "a", title: "a", moved: false, message: null, restored_to: { kind: "personal" } },
        { ok: false, kind: "panel", id: "b", status: 409, message: "Restore the chat first." },
      ],
    });
    const heard: string[] = [];
    store.onAxyaRestored((result) => heard.push(result.id));
    const restored = await store.restoreTrashItems([
      { kind: "chat", id: "a" },
      { kind: "panel", id: "b" },
    ]);
    expect(restored.map((result) => result.id)).toEqual(["a"]);
    expect(heard).toEqual(["a"]);
    expect(store.trashState().items.map((item) => item.id)).toEqual(["b", "c"]);
  });

  it("deletes for good and keeps a refused item on the list", async () => {
    const store = await freshStore([row("chat", "a"), row("project", "p")]);
    api.deleteTrashRows.mockResolvedValue({ results: [{ ok: true, kind: "chat", id: "a" }, { ok: false, kind: "project", id: "p", status: 403, message: "Only the project's owner can delete it for good. You can restore it." }] });
    expect(await store.deleteTrashItems([{ kind: "chat", id: "a" }, { kind: "project", id: "p" }])).toBe(1);
    expect(store.trashState().items.map((item) => item.id)).toEqual(["p"]);
  });

  it("puts every row back when the server cannot be reached", async () => {
    const store = await freshStore([row("chat", "a")]);
    api.restoreTrashRows.mockRejectedValue(new Error("The server could not be reached. Check the connection and retry."));
    expect(await store.restoreTrashItems([{ kind: "chat", id: "a" }])).toEqual([]);
    expect(store.trashState().items.map((item) => item.id)).toEqual(["a"]);
  });

  it("counts again, quietly, after something is moved to the trash, and keeps the old count without a word when that read fails", async () => {
    const store = await freshStore([row("chat", "a")]);
    const { toast } = await import("@razzui/ui/feedback/Toast");
    expect(store.trashState().items).toHaveLength(1);
    api.listTrashRows.mockResolvedValue({ items: [row("chat", "a"), row("paper", "p")], retention_days: 30 });
    store.movedToTrashToast({ kind: "paper", id: "p", title: "Paper" });
    await vi.waitFor(() => expect(store.trashState().items).toHaveLength(2));
    api.listTrashRows.mockRejectedValue(new Error("The server could not be reached."));
    vi.mocked(toast).mockClear();
    store.movedToTrashToast({ kind: "chat", id: "c", title: "Chat" });
    await vi.waitFor(() => expect(store.trashState().refreshing).toBe(false));
    expect(store.trashState()).toMatchObject({ status: "ready", error: null });
    expect(store.trashState().items).toHaveLength(2);
    /* The one toast is the move's own; the failed count raised none. */
    expect(vi.mocked(toast).mock.calls.map((call) => call[0].title)).toEqual(["Moved “Chat” to the trash"]);
  });

  it("names kinds the way the page says them", async () => {
    const store = await freshStore([]);
    expect(store.TRASH_NOUN.paper).toEqual({ one: "paper", other: "papers" });
  });
});
