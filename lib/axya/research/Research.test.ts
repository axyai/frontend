import { describe, expect, it } from "vitest";
import { plainStored, readGrounding, readResearch, reportSections, researchMarkdown, withoutStoredBlocks, type ResearchRecord } from "./StoredBlocks";
import { carryHomeSearch, chooseSearch, searchBody, searchChoiceOf } from "./SearchChoice";
import { applyResearchText, heldResearchText, seedResearchText } from "./ResearchText";
/* The server's own modules, read from the backend beside this repository, so the page and the server never read the stored forms differently. */
import * as grounding from "../../../../backend/src/ai/web/grounding-format";
import * as research from "../../../../backend/src/ai/research/research-format";

const found: grounding.StoredFound = { label: "Source 2", kind: "web", title: "Noether’s theorem ```", url: "https://encyclopedia.example.org/noethers-theorem", site: "Encyclopedia Example", date: "2025-06-02", snippet: "Every differentiable symmetry…", flagged: null, read: "page", paper: null };
const paper: grounding.StoredFound = { ...found, label: "Source 3", kind: "paper", title: "Ueber die Theorie der algebraischen Formen", url: "https://doi.org/10.1007/bf01208503", read: "abstract", paper: { id: "doi:10.1007/bf01208503", doi: "10.1007/bf01208503", arxiv_id: null, authors: ["David Hilbert"], year: 1890, venue: "Mathematische Annalen", pdf_url: null, is_open: false } };

const run: ResearchRecord = {
  v: 1,
  phase: "complete",
  question: "How were rings of invariants shown to be finitely generated?",
  title: "Finite generation of rings of invariants",
  asked_by: { id: "u1", name: "Emmy Noether" },
  model: { provider: "local", provider_name: "Local", model: "local-test-model", name: "Local test model", source: "local", requested_provider: "local", requested_model: null },
  plan: { id: "pro", name: "Pro" },
  ceilings: { sub_questions: 5, follow_ups: 3, rounds: 2, sources: 20, model_calls: 9, minutes: 10 },
  available: ["papers", "web", "chat", "library"],
  steps: [{ id: "q1", question: "What did Hilbert prove in 1890?", where: ["papers", "web"], state: "done", round: 0, parent: null, note: "2 sources read, 2 findings.", read: 2 }],
  sources: [
    { label: "Source 1", kind: "web", title: "Hilbert’s basis theorem", url: "https://notes.example.net/invariant-theory/hilbert-1890", site: "Invariant Theory Notes", date: "2024-02-19", snippet: "In 1890…", flagged: null, read: "page", step: "q1", paper: null, pdf_id: null, page: null, start: null, end: null },
    { label: "Source 2", kind: "pdf", title: "invariants.pdf", url: null, site: "invariants.pdf", date: null, snippet: "The ring…", flagged: null, read: "passage", step: "q1", paper: null, pdf_id: "f0f0f0f0-f0f0-40f0-80f0-f0f0f0f0f0f0", page: 4, start: 12, end: 90 },
  ],
  skipped: [{ title: "Letters of Emmy Noether", url: "https://archive.example.net/private/noether-letters", kind: "web", reason: "robots", message: "The site’s robots file asks automated readers not to read this page.", step: "q1" }],
  notes: [{ step: "q1", findings: [{ text: "Hilbert proved the basis theorem.", labels: ["Source 1"] }], gaps: [] }],
  uncertain: ["Whether constructive bounds exist."],
  used: { model_calls: 2, sources: 2, follow_ups: 0, rounds: 0, input_tokens: 0, output_tokens: 0 },
  counted: { measure: "messages", period: "2026-11-01T00:00:00.000Z", amount: 4, returned: 3 },
  created_at: "2026-11-12T08:00:00.000Z",
  started_at: "2026-11-12T08:00:05.000Z",
  ended_at: "2026-11-12T08:01:00.000Z",
  beat_at: "2026-11-12T08:01:00.000Z",
  note: null,
  development: true,
};

const REPORT = ["Hilbert proved it [Source 1].", "", "## The basis theorem", "", "Every ideal is finitely generated [Source 1].", "", "## What remains uncertain", "", "- Whether constructive bounds exist."].join("\n");

describe("the grounding block, as the server writes it", () => {
  it("reads the sources the server stored, and draws the answer without them", () => {
    const stored = grounding.withGrounding("Answer [Source 2] [Source 3].", { v: 1, mode: "both", queries: { papers: "q", web: "q" }, provider: "local", development: true, sources: [found, paper], offered: 4, notices: ["One page could not be read."] });
    expect(readGrounding(stored)).toEqual(grounding.readGrounding(stored));
    expect(readGrounding(stored)?.sources.map((s) => s.title)).toEqual(["Noether’s theorem ```", "Ueber die Theorie der algebraischen Formen"]);
    expect(withoutStoredBlocks(stored)).toBe("Answer [Source 2] [Source 3].");
    expect(plainStored(stored)).toBe("Answer [Source 2] [Source 3].");
    expect(readGrounding("no block")).toBeNull();
  });

  it("drops what the server would drop", () => {
    const tampered = "A\n\n```grounding\n" + JSON.stringify({ v: 1, mode: "web", queries: {}, sources: [found, { ...found, url: "javascript:alert(1)" }, { label: "nope" }], notices: [] }) + "\n```";
    expect(readGrounding(tampered)?.sources).toHaveLength(1);
    expect(grounding.readGrounding(tampered)?.sources).toHaveLength(1);
  });
});

describe("the research block, as the server writes it", () => {
  it("reads a stored run back whole, and its text without the block", () => {
    const stored = research.withResearch(REPORT, run as research.ResearchRecord);
    expect(readResearch(stored)).toEqual(research.readResearch(stored));
    expect(readResearch(stored)).toEqual(run);
    expect(withoutStoredBlocks(stored)).toBe(REPORT);
    expect(researchMarkdown(stored)).toBe(research.researchMarkdown(stored));
    expect(plainStored(stored)).toContain("## Skipped");
  });

  it("splits a report into its summary, sections, and what remains uncertain", () => {
    const parsed = reportSections(REPORT);
    expect(parsed.summary).toBe("Hilbert proved it [Source 1].");
    expect(parsed.sections).toEqual([{ id: "s1", heading: "The basis theorem", body: "Every ideal is finitely generated [Source 1]." }]);
    expect(parsed.uncertain).toBe("- Whether constructive bounds exist.");
    expect(research.uncertainOf(REPORT)).toEqual(["Whether constructive bounds exist."]);
  });

  it("a plan waiting for approval reads as the plan", () => {
    const proposed = { ...run, phase: "proposed" as const };
    const stored = research.withResearch(research.planMarkdown(proposed as research.ResearchRecord), proposed as research.ResearchRecord);
    expect(readResearch(stored)?.phase).toBe("proposed");
    expect(withoutStoredBlocks(stored)).toBe("**Research plan: Finite generation of rings of invariants**\n\n1. What did Hilbert prove in 1890? (scholarly indexes, the web)");
  });
});

describe("the Search choice", () => {
  it("is remembered per chat, and a chat started from Home takes Home’s", () => {
    expect(searchChoiceOf("chat-0")).toBe("auto");
    expect(searchBody("chat-0")).toEqual({ search: "auto" });
    chooseSearch("chat-1", "web");
    expect(searchChoiceOf("chat-1")).toBe("web");
    expect(searchBody("chat-1")).toEqual({ search: "web" });
    chooseSearch("chat-1", "research");
    expect(searchBody("chat-1")).toEqual({});
    chooseSearch(null, "both");
    carryHomeSearch("chat-2");
    expect(searchChoiceOf("chat-2")).toBe("both");
    chooseSearch("chat-2", "off");
    expect(searchChoiceOf("chat-2")).toBe("off");
  });
});

describe("a report written live", () => {
  it("joins pieces at their offsets and drops a piece past a gap", () => {
    seedResearchText("m1", "Hilbert ");
    applyResearchText({ type: "research.text", message_id: "m1", offset: 8, delta: "proved " });
    applyResearchText({ type: "research.text", message_id: "m1", offset: 40, delta: "lost" });
    applyResearchText({ type: "research.text", message_id: "m1", offset: 15, delta: "it." });
    expect(heldResearchText("m1")).toBe("Hilbert proved it.");
    seedResearchText("m1", "Hilbert");
    expect(heldResearchText("m1")).toBe("Hilbert proved it.");
    seedResearchText("m1", "Hilbert proved it. More stored.");
    expect(heldResearchText("m1")).toBe("Hilbert proved it. More stored.");
  });
});
