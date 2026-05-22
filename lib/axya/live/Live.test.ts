import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@/components/products/axya/ChatPanel";
import { activePath, append, emptyTree, removeNode, type MessageTree } from "../MessageTree";
import { applyThreadChange, remoteReplyId, type ThreadChange } from "./ThreadFeed";
import { backoff, decodeFrame, encodeFrame, expiryOf, FRAME_AWARENESS, sharesNotes, type LiveSnapshot } from "./LiveProtocol";

const question = (id: string, text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, rowId: id, stored: true, role: "user", text, ...extra });
const reply = (id: string, parent: string, text: string): ChatMessage => ({ id, rowId: id, stored: true, role: "assistant", text, parentRowId: parent });
const texts = (tree: MessageTree) => activePath(tree).map((message) => `${message.role}:${message.text}${message.answering ? ` (answering ${message.answering})` : ""}`);
const run = (tree: MessageTree, ...changes: ThreadChange[]) => changes.reduce((next, change) => applyThreadChange(next, change), tree);

describe("the thread's changes from elsewhere", () => {
  it("adds someone else's question and streams the reply they asked for, then settles it as the stored one", () => {
    let tree = append(emptyTree(), question("q1", "What is a Noetherian ring?"));
    tree = append(tree, reply("r1", "q1", "One whose ideals are finitely generated."));
    tree = run(
      tree,
      { kind: "message", message: question("q2", "And Hilbert's basis theorem?", { author: { name: "Carl Friedrich Gauss", handle: "gauss", initials: "CG", stats: { contributions: 0, solved: 0, followers: 0 } } }) },
      { kind: "reply-start", question: "q2", askedBy: "Carl Friedrich Gauss" },
      { kind: "reply-text", question: "q2", offset: 0, delta: "If R is Noetherian, " },
      { kind: "reply-text", question: "q2", offset: 0, delta: "If R is" },
      { kind: "reply-text", question: "q2", offset: 20, delta: "so is R[x]." },
    );
    expect(texts(tree)).toEqual(["user:What is a Noetherian ring?", "assistant:One whose ideals are finitely generated.", "user:And Hilbert's basis theorem?", "assistant:If R is Noetherian, so is R[x]. (answering Carl Friedrich Gauss)"]);
    tree = applyThreadChange(tree, { kind: "reply-end", question: "q2", outcome: "complete", message: reply("r2", "q2", "If R is Noetherian, so is R[x].") });
    const last = activePath(tree).at(-1)!;
    expect(last).toMatchObject({ id: remoteReplyId("q2"), rowId: "r2", stored: true, answering: undefined });
  });

  it("never shows a message twice: a catch-up of rows the thread has updates them in place", () => {
    let tree = append(emptyTree(), { id: "u1", clientId: "c-1", role: "user", text: "Mine" });
    tree = run(tree, { kind: "message", message: question("row-1", "Mine"), clientId: "c-1" }, { kind: "message", message: question("row-1", "Mine") });
    expect(activePath(tree)).toHaveLength(1);
    expect(activePath(tree)[0]).toMatchObject({ id: "u1", rowId: "row-1", stored: true });
  });

  it("leaves alone the reply this page is writing itself", () => {
    let tree = append(emptyTree(), question("q1", "Mine"));
    tree = append(tree, { id: "a1", role: "assistant", text: "Half", rowId: "r1" });
    tree = applyThreadChange(tree, { kind: "message", message: reply("r1", "q1", "Whole") }, "a1");
    expect(activePath(tree).at(-1)!.text).toBe("Half");
  });

  it("a late joiner is given a reply where it stands, and the page writing that reply is not given a second one", () => {
    /* What the server replays to a page that connects part way through: the start, then the text so far from offset 0. */
    const replay: ThreadChange[] = [
      { kind: "reply-start", question: "q1", askedBy: "Emmy Noether" },
      { kind: "reply-text", question: "q1", offset: 0, delta: "So far" },
    ];
    const joined = run(append(emptyTree(), question("q1", "Why?")), ...replay);
    expect(texts(joined)).toEqual(["user:Why?", "assistant:So far (answering Emmy Noether)"]);
    let own = append(emptyTree(), question("q1", "Why?"));
    own = append(own, { id: "a1", role: "assistant", text: "So" });
    own = replay.reduce((next, change) => applyThreadChange(next, change, "a1"), own);
    expect(texts(own)).toEqual(["user:Why?", "assistant:So"]);
    expect(Object.keys(own.nodes)).not.toContain(remoteReplyId("q1"));
  });

  it("text that arrives after a gap waits for the finished reply", () => {
    let tree = append(emptyTree(), question("q1", "Why?"));
    tree = run(tree, { kind: "reply-start", question: "q1", askedBy: "Emmy Noether" }, { kind: "reply-text", question: "q1", offset: 10, delta: "late" });
    expect(activePath(tree).at(-1)!.text).toBe("");
    tree = applyThreadChange(tree, { kind: "reply-end", question: "q1", outcome: "failed", message: null, error: "The model stopped." });
    expect(activePath(tree).at(-1)).toMatchObject({ outcome: "failed", failure: "The model stopped.", answering: undefined });
  });

  it("puts a regenerated reply beside the old one as the current version, and takes a deleted message out with nothing after it lost", () => {
    let tree = append(emptyTree(), question("q1", "First"));
    tree = append(tree, reply("r1", "q1", "Old"));
    tree = append(tree, question("q2", "Second"));
    tree = applyThreadChange(tree, { kind: "message", message: reply("r2", "q1", "New") });
    expect(texts(tree)).toEqual(["user:First", "assistant:New"]);
    tree = applyThreadChange(tree, { kind: "deleted", rowId: "q1" });
    expect(texts(tree)[0]).toBe("assistant:New");
    expect(Object.keys(removeNode(tree, "missing").nodes)).toEqual(Object.keys(tree.nodes));
  });

  it("edits a message someone changed", () => {
    const tree = applyThreadChange(append(emptyTree(), question("q1", "Typo")), { kind: "edited", rowId: "q1", text: "Fixed" });
    expect(activePath(tree)[0].text).toBe("Fixed");
  });
});

describe("reading the thread again after a reconnect", () => {
  const at = (minute: number) => `2026-11-12T10:${String(minute).padStart(2, "0")}:00.000Z`;
  const thread = () => {
    let tree = append(emptyTree(), question("q1", "What is a Noetherian ring?", { createdAt: at(1) }));
    tree = append(tree, reply("r1", "q1", "One whose ideals are finitely generated."));
    tree = updateCreated(tree, "r1", at(2));
    tree = append(tree, question("q2", "Is a quotient of one Noetherian?", { createdAt: at(3) }));
    tree = append(tree, reply("r2", "q2", "Yes."));
    return updateCreated(tree, "r2", at(4));
  };
  const updateCreated = (tree: MessageTree, id: string, createdAt: string) => ({ ...tree, nodes: { ...tree.nodes, [id]: { ...tree.nodes[id], message: { ...tree.nodes[id].message!, createdAt } } } });

  it("takes in edits and new messages made while the page was away, and drops the ones deleted then", () => {
    const tree = applyThreadChange(thread(), {
      kind: "window",
      whole: true,
      messages: [
        question("q1", "What is a Noetherian ring, exactly?", { createdAt: at(1) }),
        { ...reply("r1", "q1", "One whose ideals are finitely generated."), createdAt: at(2) },
        question("q3", "And Artinian rings?", { createdAt: at(5) }),
      ],
    });
    expect(texts(tree)).toEqual(["user:What is a Noetherian ring, exactly?", "assistant:One whose ideals are finitely generated.", "user:And Artinian rings?"]);
  });

  it("removes only what the window covers when older messages were not read again", () => {
    const tree = applyThreadChange(thread(), { kind: "window", whole: false, messages: [{ ...reply("r2", "q2", "Yes, by the correspondence of ideals."), createdAt: at(4) }] });
    expect(texts(tree)).toEqual(["user:What is a Noetherian ring?", "assistant:One whose ideals are finitely generated.", "user:Is a quotient of one Noetherian?", "assistant:Yes, by the correspondence of ideals."]);
  });
});

describe("the live connection's pieces", () => {
  it("backs off from half a second to thirty, jittered", () => {
    expect(backoff(0, () => 0.5)).toBe(500);
    expect(backoff(3, () => 0.5)).toBe(4000);
    expect(backoff(20, () => 0.5)).toBe(30_000);
    expect(backoff(0, () => 0)).toBe(350);
    expect(backoff(0, () => 1)).toBe(650);
  });

  it("reads a token's expiry without trusting it", () => {
    const body = btoa(JSON.stringify({ exp: 1_800_000_000 })).replace(/=+$/, "");
    expect(expiryOf(`x.${body}.y`)).toBe(1_800_000_000_000);
    expect(expiryOf("nonsense")).toBeNull();
    expect(expiryOf(undefined)).toBeNull();
  });

  it("tags a note's frames with its panel, both ways", () => {
    const frame = encodeFrame(FRAME_AWARENESS, "9a9a9a9a-9a9a-49a9-89a9-9a9a9a9a9a9a", new Uint8Array([1, 2, 3]));
    expect(decodeFrame(frame)).toEqual({ kind: FRAME_AWARENESS, panelId: "9a9a9a9a-9a9a-49a9-89a9-9a9a9a9a9a9a", body: new Uint8Array([1, 2, 3]) });
    expect(decodeFrame(new Uint8Array([200]))).toBeNull();
  });

  it("shares notes only on the server's word, and keeps them shared while the line is down", () => {
    const base: LiveSnapshot = { state: "live", people: [], me: null, connectionId: null, canWrite: true, liveNotes: true, typing: [] };
    expect(sharesNotes(base)).toBe(true);
    expect(sharesNotes({ ...base, state: "reconnecting" })).toBe(true);
    expect(sharesNotes({ ...base, liveNotes: false })).toBe(false);
    expect(sharesNotes({ ...base, state: "denied" })).toBe(false);
  });
});
