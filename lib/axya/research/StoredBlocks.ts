/* What a grounded answer and a deep research run carry, read on the page: the `grounding` block (the web pages and index papers an answer cited) and the `research` block (a run's plan, steps, sources, skipped list, notes, and how it ended), each one line of JSON in a fence after the text, written and checked by the server's backend/src/ai/web/grounding-format.ts and backend/src/ai/research/research-format.ts. Pure functions, tested against the server's own modules so the two never read the stored form differently. */

import { clock } from "@/lib/axya/media/Transcript";

import { blockJson, withoutBlock } from "@/lib/axya/StoredBlock";

export type SearchMode = "papers" | "web" | "both";

export type FoundPaper = { id: string; doi: string | null; arxiv_id: string | null; authors: string[]; year: number | null; venue: string | null; pdf_url: string | null; is_open: boolean };

export type StoredFound = {
  label: string;
  kind: "web" | "paper";
  title: string;
  url: string;
  site: string;
  date: string | null;
  snippet: string;
  flagged: string | null;
  read: "page" | "pdf" | "abstract" | "snippet";
  paper: FoundPaper | null;
};

export type GroundingRecord = {
  v: 1;
  mode: SearchMode;
  queries: { papers: string | null; web: string | null };
  provider: string | null;
  development: boolean;
  sources: StoredFound[];
  offered: number;
  notices: string[];
};

export type Where = "papers" | "web" | "chat" | "library";
export const WHERE: readonly Where[] = ["papers", "web", "chat", "library"];
export type ResearchPhase = "proposed" | "running" | "writing" | "complete" | "stopped" | "failed" | "cancelled" | "interrupted";
export type StepState = "pending" | "searching" | "reading" | "noting" | "done" | "failed" | "skipped";

export type ResearchStep = { id: string; question: string; where: Where[]; state: StepState; round: number; parent: string | null; note: string | null; read: number };
export type ResearchSource = {
  label: string;
  kind: "web" | "paper" | "pdf" | "recording" | "library";
  title: string;
  url: string | null;
  site: string;
  date: string | null;
  snippet: string;
  flagged: string | null;
  read: "page" | "pdf" | "abstract" | "snippet" | "passage";
  step: string;
  paper: FoundPaper | null;
  pdf_id: string | null;
  page: number | null;
  start: number | null;
  end: number | null;
  /* A stretch of a recording's transcript in the chat: the recording and when it starts and ends, in milliseconds. */
  recording_id?: string | null;
  start_ms?: number | null;
  end_ms?: number | null;
};
export type SkippedSource = { title: string; url: string | null; kind: ResearchSource["kind"] | "search"; reason: string; message: string; step: string };
export type StepNote = { step: string; findings: { text: string; labels: string[] }[]; gaps: string[] };
export type ResearchCeilings = { sub_questions: number; follow_ups: number; rounds: number; sources: number; model_calls: number; minutes: number };

export type ResearchRecord = {
  v: 1;
  phase: ResearchPhase;
  question: string;
  title: string;
  asked_by: { id: string; name: string };
  model: { provider: string; provider_name: string; model: string; name: string; source: string; requested_provider: string | null; requested_model: string | null };
  plan: { id: string; name: string };
  ceilings: ResearchCeilings;
  available: Where[];
  steps: ResearchStep[];
  sources: ResearchSource[];
  skipped: SkippedSource[];
  notes: StepNote[];
  uncertain: string[];
  used: { model_calls: number; sources: number; follow_ups: number; rounds: number; input_tokens: number; output_tokens: number };
  counted: { measure: string; period: string; amount: number; returned: number } | null;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  beat_at: string;
  note: string | null;
  development: boolean;
};

const GROUNDING = "grounding";
const RESEARCH = "research";
const TOOLS = "tools";

/* Read in linear time (lib/axya/StoredBlock.ts): a reply is whatever a model wrote. */
function parse(fence: string, text: string): Record<string, unknown> | null {
  const json = blockJson(text, fence);
  if (json === null) return null;
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const isFound = (value: unknown): value is StoredFound => {
  const s = value as Record<string, unknown> | null;
  return !!s && typeof s.label === "string" && /^Source \d{1,3}$/.test(s.label) && (s.kind === "web" || s.kind === "paper") && typeof s.title === "string" && typeof s.url === "string" && /^https:\/\//i.test(s.url);
};

/* The grounding record stored in a reply, or null for a reply that did not search (or whose block cannot be read). Entries that are not sources, or whose address is not https, are left out. */
export function readGrounding(text: string): GroundingRecord | null {
  const raw = parse(GROUNDING, text);
  if (!raw || raw.v !== 1 || !Array.isArray(raw.sources)) return null;
  return { ...(raw as unknown as GroundingRecord), sources: raw.sources.filter(isFound), notices: Array.isArray(raw.notices) ? raw.notices.filter((n): n is string => typeof n === "string") : [] };
}

/* The research record stored in a run, or null for a reply that is not one. */
export function readResearch(text: string): ResearchRecord | null {
  const raw = parse(RESEARCH, text);
  if (!raw || raw.v !== 1 || !Array.isArray(raw.steps) || typeof raw.question !== "string") return null;
  const record = raw as unknown as ResearchRecord;
  return {
    ...record,
    /* A source is kept with its address only when that address is https, as the server reads it back. */
    sources: Array.isArray(record.sources) ? record.sources.filter((s) => s && typeof s.label === "string" && typeof s.title === "string").map((s) => (s.url && !/^https:\/\//i.test(s.url) ? { ...s, url: null } : s)) : [],
    skipped: Array.isArray(record.skipped) ? record.skipped : [],
    notes: Array.isArray(record.notes) ? record.notes : [],
    uncertain: Array.isArray(record.uncertain) ? record.uncertain : [],
  };
}

/* The reply as it is drawn: its text without its stored blocks (the search, a research run, the tool calls). */
export function withoutStoredBlocks(text: string): string {
  if (!text.includes("```grounding\n") && !text.includes("```research\n") && !text.includes("```tools\n")) return text;
  return withoutBlock(withoutBlock(withoutBlock(text, GROUNDING), RESEARCH), TOOLS).trimEnd();
}

/* A tool call a reply made, as the backend stores it (backend/src/ai/tools/tools-format.ts). */
export type StoredToolCall = { id: string; name: string; title: string; source: string; summary: string; args: Record<string, unknown>; ok: boolean; result: string; output: unknown; output_cut?: boolean; duration_ms: number };

/* The tool calls stored with a reply, or none; an entry that is not a call is left out. */
export function readToolCalls(text: string): StoredToolCall[] {
  if (!text.includes("```tools\n")) return [];
  const raw = parse(TOOLS, text);
  if (!raw || raw.v !== 1 || !Array.isArray(raw.calls)) return [];
  return raw.calls.filter((call): call is StoredToolCall => {
    const c = call as Record<string, unknown> | null;
    return !!c && typeof c.id === "string" && typeof c.name === "string" && typeof c.title === "string" && typeof c.ok === "boolean";
  });
}

/* A run's report split at its "## " headings, for the report view: the summary before the first heading, then each section. A "## What remains uncertain" section is kept apart. */
export function reportSections(text: string): { summary: string; sections: { id: string; heading: string; body: string }[]; uncertain: string | null } {
  const parts = text.split(/^##\s+(.+)$/m);
  const summary = (parts[0] ?? "").trim();
  const sections: { id: string; heading: string; body: string }[] = [];
  let uncertain: string | null = null;
  for (let i = 1; i < parts.length; i += 2) {
    const heading = parts[i].trim();
    const body = (parts[i + 1] ?? "").trim();
    if (/^what remains uncertain/i.test(heading)) uncertain = body;
    else sections.push({ id: `s${sections.length + 1}`, heading, body });
  }
  return { summary, sections, uncertain };
}

/* A run as Markdown for a note or a copy: its text, then what was read and what was skipped. Matches the server's researchMarkdown. */
export function researchMarkdown(text: string): string {
  const record = readResearch(text);
  const body = withoutStoredBlocks(text).trim();
  if (!record) return body;
  const parts = [record.note ? `_${record.note}_\n\n${body}` : body];
  if (record.sources.length) parts.push("", "## Sources read", "", ...record.sources.map(sourceLine));
  if (record.skipped.length) parts.push("", "## Skipped", "", ...record.skipped.map((s) => `- ${s.title}${s.url ? ` ${s.url}` : ""}: ${s.message}`));
  return parts.join("\n").trim();
}

function sourceLine(source: ResearchSource): string {
  const where = source.kind === "pdf" ? `${source.site}${source.page ? `, page ${source.page}` : ""}` : source.kind === "recording" ? `${source.site}, ${clock(source.start_ms ?? 0)}` : [source.site, source.date].filter(Boolean).join(", ");
  return `- [${source.label}] ${source.title}${where ? ` (${where})` : ""}${source.url ? ` ${source.url}` : ""}`;
}

/* A reply as it is copied or kept as a note: research runs with their source lists, grounded answers without their block. */
export function plainStored(text: string): string {
  return text.includes("```research\n") ? researchMarkdown(text) : withoutStoredBlocks(text);
}

export const ENDED: ReadonlySet<ResearchPhase> = new Set(["complete", "stopped", "failed", "cancelled", "interrupted"]);
