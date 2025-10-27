import { failed, type Read } from "./Json";

/* The Lean artifact: Lean 4 source, with the goal states the answer gives written in the source itself as block comments, so the block stays valid Lean and Copy copies it whole. A comment `/- goal 9` ... `-/` holds the goals Lean shows after the tactic on line 9 of the code (lines counted without the comments); without a number it belongs to the line just above it. Inside, each goal is an optional `case name` line, its hypotheses (`n : ℕ`, `ih : ...`), and the `⊢` line, goals separated by a blank line; `no goals` says the proof is finished there. Axya displays these; it does not run Lean. No React. */

export type LeanGoal = { name?: string; hypotheses: { names: string; type: string }[]; target: string };
export type LeanState = { line: number; goals: LeanGoal[] };
export type LeanArtifact = { code: string; states: LeanState[] };

/* Matched from its `/-`; the spaces and tabs before it on its line are taken off by hand (parseLean), since a pattern starting with `[ \t]*` re-read a long run of spaces from each of its characters. */
const goalComment = /\/-\s*goals?\b[ \t]*(?:(?:at\s+)?line\s*)?(\d+)?[ \t]*\n?([\s\S]*?)-\/[ \t]*\n?/g;

function readGoals(body: string, line: number): LeanGoal[] | string {
  const text = body.trimEnd();
  if (/^\s*no goals\s*$/i.test(text)) return [];
  const blocks = text.split(/\n\s*\n|\n(?=\s*case\s)/).map((block) => block.split("\n").filter((entry) => entry.trim()));
  const goals: LeanGoal[] = [];
  for (const block of blocks) {
    if (block.length === 0) continue;
    const goal: LeanGoal = { hypotheses: [], target: "" };
    let inTarget = false;
    for (const raw of block) {
      const entry = raw.trim();
      const kase = /^case\s+(.+)$/.exec(entry);
      if (kase && !inTarget && goal.hypotheses.length === 0) {
        goal.name = kase[1];
        continue;
      }
      if (entry.startsWith("⊢") || entry.startsWith("|-")) {
        inTarget = true;
        goal.target = entry.replace(/^(⊢|\|-)\s*/, "");
        continue;
      }
      if (inTarget) {
        goal.target += ` ${entry}`;
        continue;
      }
      const hypothesis = /^([^:]+?)\s+:\s+([\s\S]+)$/.exec(entry);
      if (hypothesis) goal.hypotheses.push({ names: hypothesis[1].trim(), type: hypothesis[2].trim() });
      else if (goal.hypotheses.length && /^\s/.test(raw)) goal.hypotheses[goal.hypotheses.length - 1].type += ` ${entry}`;
      else return `The goal at line ${line} has a line that is neither a hypothesis (name : type) nor the ⊢ line: ${entry}`;
    }
    if (!inTarget) return `The goal at line ${line} has no ⊢ line; write "no goals" when the proof is done.`;
    goals.push(goal);
  }
  return goals;
}

/* The text without its leading line breaks and trailing space, as `/^\n+|\s+$/g` reads it, in linear time. */
function withoutEdges(text: string) {
  let start = 0;
  while (text[start] === "\n") start += 1;
  return text.slice(start).trimEnd();
}

export function parseLean(content: string): Read<LeanArtifact> {
  /* Leading line breaks and trailing space off by hand: `\s+$` re-reads a run of spaces from each of its characters, so a long run held the page for seconds. */
  const source = withoutEdges(content.replace(/\r/g, ""));
  if (!source.trim()) return failed("The block is empty.");
  if (/\/-\s*goals?\b/.test(source) && (source.match(/\/-/g)?.length ?? 0) !== (source.match(/-\//g)?.length ?? 0)) return failed("A goal comment is opened with /- and never closed with -/.");
  const pending: { line: number | null; after: number; body: string }[] = [];
  let code = "";
  let last = 0;
  for (const match of source.matchAll(goalComment)) {
    let start = match.index!;
    while (start > last && (source[start - 1] === " " || source[start - 1] === "\t")) start -= 1;
    code += source.slice(last, start);
    last = match.index! + match[0].length;
    const after = code.trimEnd().split("\n").length;
    pending.push({ line: match[1] ? Number(match[1]) : null, after, body: match[2] });
  }
  code += source.slice(last);
  code = code.trimEnd();
  const count = code.split("\n").length;
  const states: LeanState[] = [];
  for (const entry of pending) {
    const line = entry.line ?? entry.after;
    if (line < 1 || line > count) return failed(`A goal is given for line ${line}, but the code has ${count} lines.`);
    const goals = readGoals(entry.body, line);
    if (typeof goals === "string") return failed(goals);
    states.push({ line, goals });
  }
  return { ok: true, value: { code, states: states.sort((a, b) => a.line - b.line) } };
}
