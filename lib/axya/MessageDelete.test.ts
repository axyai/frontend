import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import { applyThreadChange } from "./live/ThreadFeed";
import { activePath, siblingsOf, threadFromRows, type MessageTree } from "./MessageTree";

const at = (n: number) => `2026-11-12T10:${String(n).padStart(2, "0")}:00.000Z`;
const q = (id: string, n: number): ChatMessage => ({ id, rowId: id, role: "user", text: id, createdAt: at(n), stored: true });
const r = (id: string, parent: string, n: number): ChatMessage => ({ id, rowId: id, role: "assistant", text: id, createdAt: at(n), parentRowId: parent, stored: true });
const shown = (tree: MessageTree) => activePath(tree).map((message) => message.id);
const gone = (tree: MessageTree, ...ids: string[]) => ids.reduce((next, rowId) => applyThreadChange(next, { kind: "deleted", rowId }), tree);

describe("deleting a message from a thread", () => {
  const rows = [q("q1", 1), r("r1", "q1", 2), r("r1b", "q1", 3), q("q2", 4), r("r2", "q2", 5)];
  const tree = threadFromRows(rows);

  it("removes the newest version of a reply and shows the one before it, with the rest of the thread after it", () => {
    const next = gone(tree, "r1b");
    expect(shown(next)).toEqual(["q1", "r1", "q2", "r2"]);
    expect(siblingsOf(next, "r1").map((message) => message.id)).toEqual(["r1"]);
    /* The next question is not offered as a version of the reply. */
    expect(siblingsOf(next, "q2").map((message) => message.id)).toEqual(["q2"]);
  });

  it("removes an older version and keeps the current one current", () => {
    const next = gone(tree, "r1");
    expect(shown(next)).toEqual(["q1", "r1b", "q2", "r2"]);
    expect(siblingsOf(next, "r1b").map((message) => message.id)).toEqual(["r1b"]);
  });

  it("removes the only reply and leaves its question, followed by the next one", () => {
    expect(shown(gone(tree, "r2"))).toEqual(["q1", "r1b", "q2"]);
    expect(shown(gone(gone(tree, "r1"), "r1b"))).toEqual(["q1", "q2", "r2"]);
  });

  it("removes a question with every version of its reply, as the server reports them, replies first", () => {
    expect(shown(gone(tree, "r1", "r1b", "q1"))).toEqual(["q2", "r2"]);
    expect(shown(gone(tree, "r2", "q2"))).toEqual(["q1", "r1b"]);
  });

  it("puts a deleted question back where it was, with its replies as versions again", () => {
    const without = gone(tree, "r1", "r1b", "q1");
    const back = applyThreadChange(without, { kind: "restored", messages: [rows[0], rows[1], rows[2]] });
    expect(shown(back)).toEqual(["q1", "r1b", "q2", "r2"]);
    expect(siblingsOf(back, "r1b").map((message) => message.id)).toEqual(["r1", "r1b"]);
    /* Hearing it twice (the page's own Undo, then the live event) changes nothing. */
    expect(applyThreadChange(back, { kind: "restored", messages: [rows[0], rows[1], rows[2]] })).toBe(back);
  });

  it("puts back the newest version as current, with the rest of the thread after it", () => {
    const back = applyThreadChange(gone(tree, "r1b"), { kind: "restored", messages: [rows[2]] });
    expect(shown(back)).toEqual(["q1", "r1b", "q2", "r2"]);
    expect(siblingsOf(back, "r1b").map((message) => message.id)).toEqual(["r1", "r1b"]);
  });

  it("puts one deleted version back beside the others", () => {
    const back = applyThreadChange(gone(tree, "r1"), { kind: "restored", messages: [rows[1]] });
    expect(siblingsOf(back, "r1b").map((message) => message.id)).toEqual(["r1", "r1b"]);
    expect(shown(back)).toEqual(["q1", "r1b", "q2", "r2"]);
  });
});
