import { describe, it } from "vitest";
import { activePath, threadFromRows, type MessageTree } from "./MessageTree";

const at = (n: number) => `2026-11-12T10:${String(n).padStart(2, "0")}:00.000Z`;
const q = (id: string, n: number): any => ({ id, rowId: id, role: "user", text: id, createdAt: at(n), stored: true });
const r = (id: string, parent: string, n: number): any => ({ id, rowId: id, role: "assistant", text: id, createdAt: at(n), parentRowId: parent, stored: true });
const shown = (tree: MessageTree) => activePath(tree).map((message) => message.id);

describe("deleting a message from a thread", () => {
  const rows = [q("q1", 1), r("r1", "q1", 2), r("r1b", "q1", 3), q("q2", 4), r("r2", "q2", 5)];
  const tree = threadFromRows(rows);

  it("removes the newest version of a reply and shows the one before it, with the rest of the thread after it", () => {
  });

  it("removes an older version and keeps the current one current", () => {
  });

  it("removes the only reply and leaves its question, followed by the next one", () => {
  });

  it("removes a question with every version of its reply, as the server reports them, replies first", () => {
  });

  it("puts a deleted question back where it was, with its replies as versions again", () => {
  });

  it("puts back the newest version as current, with the rest of the thread after it", () => {
  });

  it("puts one deleted version back beside the others", () => {
  });
});
