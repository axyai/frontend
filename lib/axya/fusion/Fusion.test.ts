import { describe, expect, it } from "vitest";
import { fusionBlock, parseClaims, plainAnswer, readDisagreement, readFusion, readSupport, shortNames, withoutFusionBlock, fusionTail, type FusionRecord } from "./FusionFormat";
import { reduceRun, recordOf, type FusionRun } from "./FusionRuns";
import { lineupIn } from "./FusionLineup";
import type { FusionOptions } from "@/lib/api/fusion";
/* The server's own module, read from the backend beside this repository, so the page and the server never read the stored form differently. */
import * as server from "../../../../backend/src/ai/fusion/fusion-format";

const record: FusionRecord = {
  v: 1,
  source: "local",
  mode: "fused",
  note: null,
  writer: { provider: "local", provider_name: "Local", model: "local-test-model", name: "Local test model" },
  drafts: [
    { label: "A", provider: "local", provider_name: "Local", model: "a", name: "Careful", status: "complete", note: null, text: "1. It converges.\n2. Its sum is $\\ln 2$.\n\n```python\nprint(1)\n```", cut: false, claims: ["It converges.", "Its sum is $\\ln 2$."], offered: 2, input_tokens: 0, output_tokens: 0, start_ms: 0, end_ms: 900 },
    { label: "B", provider: "local", provider_name: "Local", model: "b", name: "Brief", status: "timeout", note: "Brief took longer than 6 seconds, so it was left out.", text: "1. Conv", cut: false, claims: [], offered: 0, input_tokens: 0, output_tokens: 0, start_ms: 0, end_ms: 6000 },
  ],
  support: { checked: 3, dropped: 1, unverifiable: 0, own: 1, marks: 3 },
  calls: 3,
  input_tokens: 0,
  output_tokens: 0,
  final_start_ms: 6000,
  final_end_ms: 7000,
};

const ANSWER = ["It converges. [Support: A1, B1]", "The sum is $\\ln 2$. [Support: A2, Z9]", "Mine. [Support: none]", "", "```disagreement", "On: the value", "A2: It is $\\ln 2$.", "B2, B9: It is $\\ln 3$.", "Sided with: A2", "Why: Abel's theorem.", "```"].join("\n");

describe("the stored form, as the server writes it", () => {
  it("reads the record the server stored, and draws the answer without it", () => {
    const stored = server.withFusion("The answer. [Support: A1]", record as server.FusionRecord);
    expect(readFusion(stored)).toEqual(record);
    expect(withoutFusionBlock(stored)).toBe("The answer. [Support: A1]");
    expect(plainAnswer(stored)).toBe("The answer.");
    expect(fusionTail(stored).startsWith("\n\n```fusion\n")).toBe(true);
    expect(readFusion(`no block here`)).toBeNull();
  });

  it("writes a block the server reads back, a draft's own fences escaped", () => {
    const block = fusionBlock(record);
    expect(block.match(/```/g)).toHaveLength(2);
    expect(server.readFusion(`Answer.\n\n${block}`)).toEqual(record);
  });

  it("numbers a draft's claims exactly as the server does", () => {
    const drafts = ["Intro.\n\n1. First\n   carried on.\n2) Second.\n\n   ```\n   code\n   ```\n\nAfter.\n\n7. Third.", "Just a paragraph.\n\nAnd another.", "## Heading\n\n1. One\n2. Two\n- a bullet\n3. Three"];
    for (const draft of drafts) expect(parseClaims(draft)).toEqual(server.parseClaims(draft).map((claim) => claim.text));
  });

  it("reads the marks and disagreement sides the server checked", () => {
    const checked = server.checkSupport(ANSWER, { A: 2, B: 1 }).text;
    const marks = [...checked.matchAll(/\[Support:[^\]]*\]/g)].map((match) => readSupport(match[0]));
    expect(marks).toEqual([{ kind: "refs", refs: [{ label: "A", n: 1 }, { label: "B", n: 1 }] }, { kind: "refs", refs: [{ label: "A", n: 2 }] }, { kind: "own" }]);
    const body = /```disagreement\n([\s\S]*?)\n```/.exec(checked)![1];
    const read = readDisagreement(body);
    expect(read.on).toBe("the value");
    expect(read.sides).toEqual([
      { refs: ["A2"], labels: ["A"], text: "It is $\\ln 2$.", chosen: true },
      { refs: [], labels: [], text: "It is $\\ln 3$.", chosen: false },
    ]);
    expect(read.why).toBe("Abel's theorem.");
    expect(readSupport("[Support: ?]")).toEqual({ kind: "unverified" });
  });
});

const model = (name: string) => ({ provider: "local", provider_name: "Local", model: name.toLowerCase(), model_name: name });

describe("a run as it streams", () => {
  it("builds the lanes from the stream's events and the live connection's, never adding a piece twice", () => {
    let run: FusionRun | null = null;
    run = reduceRun(run, { type: "fusion", source: "local", calls: 3, writer: model("Writer"), drafts: [{ ...model("Careful"), label: "A", status: "running", note: null }, { ...model("Brief"), label: "B", status: "running", note: null }] }, 0);
    run = reduceRun(run, { type: "draft", label: "A", delta: "1. One" }, 10);
    run = reduceRun(run, { type: "reply.draft", label: "B", delta: "1. Tw", offset: 0 }, 20);
    run = reduceRun(run, { type: "reply.draft", label: "B", delta: "Two", offset: 3 }, 30);
    run = reduceRun(run, { type: "draft_end", label: "B", status: "failed", message: "Brief failed.", claims: 0 }, 40);
    expect(run?.lanes.map((lane) => [lane.label, lane.text, lane.status])).toEqual([["A", "1. One", "running"], ["B", "1. Two", "failed"]]);
    expect(run?.phase).toBe("drafting");
    const stopped = recordOf(run!, true);
    expect(stopped).toMatchObject({ mode: "none", note: "Stopped while the models were drafting.", calls: 2 });
    expect(stopped.drafts.map((draft) => [draft.status, draft.claims])).toEqual([["stopped", ["One"]], ["failed", ["Two"]]]);
    run = reduceRun(run, { type: "fusing", mode: "single", drafts: ["A"], message: "Only Careful finished.", trimmed: false, writer: model("Careful") }, 50);
    expect(run).toMatchObject({ phase: "writing", mode: "single", message: "Only Careful finished.", writer: { name: "Careful" } });
  });
});

describe("the lineup in use", () => {
  const options = { entitled: true, available: true, reason: null, message: null, plans: "Ultra", source: "own", min_drafts: 2, max_drafts: 4, calls: 3, candidates: ["a", "b", "c"].map((m) => ({ provider: "openai", provider_name: "OpenAI", model: m, name: m, context_tokens: null, maker: "openai", suggested: null })), lineup: { drafters: [{ provider: "openai", model: "a" }, { provider: "openai", model: "b" }], writer: { provider: "openai", model: "a" } } } satisfies FusionOptions;
  it("keeps the person's own lineup while every model in it is offered, and goes back to the default when one is not", () => {
    const own = { drafters: [{ provider: "openai", model: "b" }, { provider: "openai", model: "c" }], writer: { provider: "openai", model: "c" } };
    expect(lineupIn(options, own)).toBe(own);
    expect(lineupIn(options, { ...own, writer: { provider: "openai", model: "gone" } })).toBe(options.lineup);
    expect(lineupIn(options, { drafters: [own.drafters[0]], writer: own.writer })).toBe(options.lineup);
  });
});

describe("names on a narrow tab", () => {
  it("drops what every name shares, and keeps names that share nothing", () => {
    expect(shortNames(["Local test: Careful", "Local test: Brief", "Local test: Skeptic"])).toEqual(["Careful", "Brief", "Skeptic"]);
    expect(shortNames(["Claude Opus 5.5", "Claude Haiku 5.5"])).toEqual(["Opus 5.5", "Haiku 5.5"]);
    expect(shortNames(["Claude Opus 5.5", "GPT-6 Astra", "Gemini 3 Pro"])).toEqual(["Claude Opus 5.5", "GPT-6 Astra", "Gemini 3 Pro"]);
  });
});
