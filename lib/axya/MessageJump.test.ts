import { describe, expect, it } from "vitest";
import { activePath, threadFromRows } from "./MessageTree";
import { SEEK_PAGES, pagesBackTo, reveal } from "./MessageJump";

type Row = { id: string; role: "user" | "assistant"; createdAt: string; rowId: string; parentRowId?: string };
const at = (n: number) => `2026-11-12T10:${String(n).padStart(2, "0")}:00.000Z`;
const q = (id: string, n: number): Row => ({ id, rowId: id, role: "user", createdAt: at(n) });
const r = (id: string, parent: string, n: number): Row => ({ id, rowId: id, role: "assistant", createdAt: at(n), parentRowId: parent });

describe("showing the message a link names", () => {
  const tree = threadFromRows([q("q1", 1), r("r1", "q1", 2), r("r1b", "q1", 3), q("q2", 4), r("r2", "q2", 5)]);

  it("leaves the thread alone when the message is already on it", () => {
    expect(activePath(tree).map((m) => m.id)).toEqual(["q1", "r1b", "q2", "r2"]);
    expect(reveal(tree, "q2")).toBe(tree);
    expect(reveal(tree, "missing")).toBe(tree);
  });

  it("chooses the version that holds it when it is an earlier version of a reply", () => {
    const shown = reveal(tree, "r1");
    expect(activePath(shown).map((m) => m.id)).toEqual(["q1", "r1"]);
    expect(reveal(shown, "r2")).not.toBe(shown);
    expect(activePath(reveal(shown, "r2")).map((m) => m.id)).toEqual(["q1", "r1b", "q2", "r2"]);
  });

  it("clears a restored end that would cut the thread before it", () => {
    expect(activePath(reveal({ ...tree, end: "q1" }, "r2")).map((m) => m.id)).toEqual(["q1", "r1b", "q2", "r2"]);
  });
});

describe("reading back to a message older than what is loaded", () => {
  const rows = Array.from({ length: 95 }, (_, index) => ({ id: `m${index}` }));
  const list = (size: number) => {
    const calls: (string | undefined)[] = [];
    return {
      calls,
      read: async (before: string | undefined) => {
        calls.push(before);
        const end = before ? rows.findIndex((row) => row.id === before) : rows.length;
        const start = Math.max(0, end - size);
        return { messages: rows.slice(start, end), hasEarlier: start > 0 };
      },
    };
  };

  it("reads page after page until the one that holds it, oldest first, and says more is earlier", async () => {
    const pages = list(20);
    const result = await pagesBackTo(pages.read, "m80", "m35");
    expect(pages.calls).toEqual(["m80", "m60", "m40"]);
    expect(result.found).toBe(true);
    expect(result.hasEarlier).toBe(true);
    expect(result.messages[0].id).toBe("m20");
    expect(result.messages.at(-1)!.id).toBe("m79");
  });

  it("stops at the beginning when the message is not there (it was deleted)", async () => {
    const pages = list(50);
    const result = await pagesBackTo(pages.read, "m80", "gone");
    expect(result).toMatchObject({ found: false, hasEarlier: false });
    expect(result.messages).toHaveLength(80);
  });

  it("never asks more than its limit of pages", async () => {
    let asked = 0;
    const endless = async () => {
      asked += 1;
      return { messages: [{ id: `x${asked}` }], hasEarlier: true };
    };
    const result = await pagesBackTo(endless, undefined, "never");
    expect(asked).toBe(SEEK_PAGES);
    expect(result.found).toBe(false);
  });
});
