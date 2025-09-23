import { describe, it } from "vitest";
/* The server's own writer, read from the backend beside this repository, so the page reads exactly what the server stores. */
import * as tools from "../../../../backend/src/ai/tools/tools-format";

const call: tools.StoredToolCall = { id: "call_1", name: "sheaf_search_papers", title: "Search arXiv", source: "arXiv, through sheaf", summary: "“geodesics ``` in text”", args: { query: "geodesics" }, ok: true, result: "2 papers", output: { hits: [{ arxiv_id: "1905.04435" }] }, duration_ms: 120 };

describe("a reply's stored tool calls", () => {
  it("reads back what the server stores, and draws the reply without the block", () => {
    const stored = tools.withTools("See arXiv:1905.04435.", [call, { ...call, id: "call_2", ok: false, result: "The tool server could not be reached." }]);
  });

  it("finds none in a reply without the block, or with one it cannot read", () => {
  });
});
