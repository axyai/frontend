/* What a fused reply carries, read on the page: the stored `fusion` block (one line of JSON in a fence after the answer, written by the server's backend/src/ai/fusion/fusion-format.ts), the answer's support marks ("[Support: A2, B1]"), and its disagreement blocks. Pure functions, tested against the server's own module so the two never read the format differently. */

import { blockJson, blockWithBreaks, withoutBlock } from "@/lib/axya/StoredBlock";

export type DraftLabel = "A" | "B" | "C" | "D";
export const DRAFT_LABELS: readonly DraftLabel[] = ["A", "B", "C", "D"];

export type DraftStatus = "complete" | "failed" | "timeout" | "empty" | "stopped" | "left_out";

export type StoredDraft = {
  label: DraftLabel;
  provider: string;
  provider_name: string;
  model: string;
  name: string;
  status: DraftStatus;
  note: string | null;
  text: string;
  cut: boolean;
  claims: string[];
  offered: number;
  input_tokens: number;
  output_tokens: number;
  start_ms: number;
  end_ms: number;
};

export type FusionMode = "fused" | "single" | "none";

export type FusionRecord = {
  v: 1;
  source: string;
  mode: FusionMode;
  note: string | null;
  writer: { provider: string; provider_name: string; model: string; name: string };
  drafts: StoredDraft[];
  support: { checked: number; dropped: number; unverifiable: number; own: number; marks: number };
  calls: number;
  input_tokens: number;
  output_tokens: number;
  final_start_ms: number | null;
  final_end_ms: number | null;
};

/* Each lane's hue, by its letter: one stable hue per model, never the success, warning, or failure colours. */
export const LANE_HUES: Record<DraftLabel, string> = { A: "blue", B: "amber", C: "teal", D: "pink" };

const FUSION_FENCE = "fusion";

/* The record stored in a reply, or null for a reply that is not a fusion (or whose block cannot be read). Read in linear time (lib/axya/StoredBlock.ts): a reply is whatever a model wrote. */
export function readFusion(text: string): FusionRecord | null {
  const json = blockJson(text, FUSION_FENCE);
  if (json === null) return null;
  try {
    const record = JSON.parse(json) as FusionRecord;
    return record && record.v === 1 && Array.isArray(record.drafts) ? record : null;
  } catch {
    return null;
  }
}

/* The reply as it is drawn: the answer, without the stored block. */
export function withoutFusionBlock(text: string): string {
  return text.includes("```fusion\n") ? withoutBlock(text, FUSION_FENCE).trimEnd() : text;
}

/* The stored block of a reply with what goes before it, to add after text that arrived without it ("" when there is none). */
export function fusionTail(text: string): string {
  const at = blockWithBreaks(text, FUSION_FENCE);
  return at ? `\n\n${text.slice(at.start, at.end).trim()}` : "";
}

/* The reply as it is copied or kept as a note: the answer in plain words, without the block or the marks, each disagreement as a paragraph. */
export function plainAnswer(text: string): string {
  if (!text.includes("```fusion") && !text.includes("[Support:")) return text;
  return withoutFusionBlock(text)
    .replace(/ ?\[Support:[^\][\n]*\]/g, "")
    /* A body stops at the next fence, so a run of unclosed openers is read once, not once each. */
    .replace(/```disagreement\n((?:[^`]|`(?!``))*?)\n```/g, (_whole, body: string) => {
      const read = readDisagreement(body);
      const sides = read.sides.map((side) => `${side.refs.join(", ") || "?"}: ${side.text}`).join(" ");
      return `The models disagreed${read.on ? ` on ${read.on}` : ""}. ${sides}${read.why ? ` ${read.why}` : ""}`.trim();
    })
    .trim();
}

/* The stored block for a record, its backticks escaped as the server writes them, so a draft's own code fence cannot end it. */
export function fusionBlock(record: FusionRecord): string {
  return "```fusion\n" + JSON.stringify(record).replace(/`/g, "\\u0060") + "\n```";
}

/* The inline mark pattern MessageMarkdown splits a reply's text runs by (one capture group). */
/* A mark holds no `[`, as on the server (backend/src/ai/fusion/fusion-format.ts): with one allowed, every unclosed "[Support:" re-read the rest of its line, so a line of them held the page for seconds. */
export const SUPPORT_PATTERN = /(\[Support:\s*[^\][\n]*\])/;
const REF = /^([A-D])(\d{1,3})$/;

export type SupportRef = { label: DraftLabel; n: number };
export type Support = { kind: "refs"; refs: SupportRef[] } | { kind: "own" } | { kind: "unverified" };

/* "[Support: A2, B1]" as the claims it names; "[Support: none]" is the final model's own; anything with no claim left ("[Support: ?]") is unverified. */
export function readSupport(mark: string): Support {
  const list = mark.replace(/^\[Support:\s*/, "").replace(/\]$/, "").trim();
  if (/^none$/i.test(list)) return { kind: "own" };
  const refs = refList(list);
  return refs.length ? { kind: "refs", refs } : { kind: "unverified" };
}

function refList(list: string): SupportRef[] {
  const out: SupportRef[] = [];
  for (const part of list.replace(/\band\b/gi, ",").split(/[,;\s]+/)) {
    const match = REF.exec(part.trim().toUpperCase());
    if (match && !out.some((ref) => ref.label === match[1] && ref.n === Number(match[2]))) out.push({ label: match[1] as DraftLabel, n: Number(match[2]) });
  }
  return out;
}

export type Disagreement = {
  on: string;
  sides: { refs: string[]; labels: DraftLabel[]; text: string; chosen: boolean }[];
  /* The claims the answer sided with, or "neither", or null when it did not say. */
  sided: string[] | "neither" | null;
  why: string;
};

/* A disagreement block's lines: what it is about, each side with the claims that make it, which side the answer took, and why. Lines it does not know are kept with the reason. */
export function readDisagreement(code: string): Disagreement {
  const result: Disagreement = { on: "", sides: [], sided: null, why: "" };
  let last: "why" | "side" | null = null;
  for (const raw of code.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const on = /^On:\s*(.*)$/i.exec(line);
    const sided = /^Sided with:\s*(.*)$/i.exec(line);
    const why = /^Why:\s*(.*)$/i.exec(line);
    const side = /^((?:[A-Da-d]\d{1,3}|\?)(?:\s*(?:,|and)\s*[A-Da-d]\d{1,3})*)\s*:\s*(.*)$/.exec(line);
    if (on) result.on = on[1];
    else if (sided) result.sided = /^neither$/i.test(sided[1].trim()) ? "neither" : refList(sided[1]).map((ref) => `${ref.label}${ref.n}`);
    else if (why) {
      result.why = why[1];
      last = "why";
      continue;
    } else if (side) {
      const refs = side[1] === "?" ? [] : refList(side[1]);
      result.sides.push({ refs: refs.map((ref) => `${ref.label}${ref.n}`), labels: [...new Set(refs.map((ref) => ref.label))], text: side[2], chosen: false });
      last = "side";
      continue;
    } else if (last === "why") result.why = `${result.why} ${line}`;
    else if (last === "side" && result.sides.length) result.sides[result.sides.length - 1].text += ` ${line}`;
    last = null;
  }
  const chosen = Array.isArray(result.sided) ? new Set(result.sided) : null;
  if (chosen) for (const side of result.sides) side.chosen = side.refs.length > 0 && side.refs.some((ref) => chosen.has(ref));
  return result;
}

const ITEM = /^ {0,3}(\d{1,3})[.)]\s+(.*)$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}#{1,6}\s/;
const MAX_CLAIMS = 40;

/* A draft's claims as the server numbers them (its top-level numbered items in order, or its paragraphs when it has no list), so a lane can show its claim numbers while it is still arriving. */
export function parseClaims(text: string): string[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const items: string[][] = [];
  let current: string[] | null = null;
  let fence: string | null = null;
  let blank = false;
  for (const line of lines) {
    const opens = FENCE.exec(line);
    if (fence) {
      current?.push(line);
      if (opens && opens[1][0] === fence[0] && opens[1].length >= fence.length) fence = null;
      continue;
    }
    if (opens) {
      fence = opens[1];
      if (current && (blank ? /^\s{2,}/.test(line) : true)) current.push(line);
      else current = null;
      blank = false;
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      current = [item[2]];
      items.push(current);
      blank = false;
      continue;
    }
    if (!line.trim()) {
      blank = true;
      continue;
    }
    if (current && !HEADING.test(line) && (!blank || /^\s{2,}/.test(line))) {
      if (blank) current.push("");
      current.push(line.trim());
      blank = false;
      continue;
    }
    current = null;
    blank = false;
  }
  let claims = items.map((item) => item.join("\n").trim()).filter(Boolean);
  if (!claims.length)
    claims = text
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.trim())
      .filter((paragraph) => paragraph && !HEADING.test(paragraph) && !FENCE.test(paragraph));
  return claims.slice(0, MAX_CLAIMS);
}

/* "A and B", "A, B, and C". */
export function listWords(words: readonly string[]): string {
  if (words.length <= 2) return words.join(" and ");
  return `${words.slice(0, -1).join(", ")}, and ${words[words.length - 1]}`;
}

/* How many disagreement blocks an answer holds. */
export const disagreementCount = (text: string) => (text.match(/```disagreement\n/g) ?? []).length;

/* The models' names for a narrow tab, without what they all share ("Local test: Careful" and "Local test: Brief" as "Careful" and "Brief"). */
export function shortNames(names: readonly string[]): string[] {
  if (names.length < 2) return [...names];
  let shared = names[0];
  for (const name of names.slice(1)) while (shared && !name.startsWith(shared)) shared = shared.slice(0, -1);
  const cut = Math.max(shared.lastIndexOf(" "), shared.lastIndexOf(":") + 1);
  const prefix = cut > 0 ? shared.slice(0, cut).trimEnd() : "";
  return names.map((name) => (prefix && name.length > prefix.length ? name.slice(prefix.length).replace(/^[\s:]+/, "") : name));
}
