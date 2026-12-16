import { failed, type Read } from "../axya/artifacts/Json";
import { formulaTex, parseFormula, type Formula } from "@razzui/ui/lib/logic/Propositional";
import { checkStep, ruleTex, type StepCheck, type StepPart } from "./Rules";

/* A Fitch-style proof written as numbered lines: `3 | | p    assumption`, the bars giving the depth of the subproof, the formula, then (after two spaces or a tab) the justification, a rule and the lines it cites (`→E 1, 3`, `→I 3-5`). Each subproof must open with an assumption; a cited line must still be in reach (not inside a subproof that has closed), and a cited range must be a whole closed subproof; each step whose rule is propositional is checked to be an instance of it. No React. */

export type FitchLine = {
  number: number;
  depth: number;
  text: string;
  formula?: Formula;
  tex?: string;
  justification: string;
  kind: "premise" | "assumption" | "step";
  rule?: string;
  ruleTex?: string;
  citations: (number | [number, number])[];
  check: StepCheck | null;
  problem?: string;
};

export type FitchProof = { lines: FitchLine[]; premises: number; checked: number; flagged: number; unchecked: number; conclusion?: string };

export const fitchLimits = { lines: 60 };

const premiseWords = /^(premise|pr|given|prem|hypothesis of the argument)$/i;
const assumptionWords = /^(assumption|assume|ass|as|hyp|hypothesis|a)$/i;

export function parseFitch(content: string): Read<FitchProof> {
  const raw = content.split("\n").map((line) => line.trimEnd()).filter((line) => line.trim());
  const rows: { number: number; bars: number; rest: string; source: number }[] = [];
  let auto = 0;
  for (const [index, line] of raw.entries()) {
    const match = /^\s*(?:(\d+)[.:)]?\s*)?((?:[|│]\s*)*)(.*)$/.exec(line)!;
    const rest = match[3].trim();
    /* The rule under a subproof's assumption, drawn as a line of dashes or underscores, carries nothing. */
    if (/^[-_—–=]{2,}$/.test(rest) || !rest) continue;
    auto = match[1] ? Number(match[1]) : auto + 1;
    rows.push({ number: auto, bars: (match[2].match(/[|│]/g) ?? []).length, rest, source: index + 1 });
  }
  if (rows.length === 0) return failed("The proof is empty.");
  if (rows.length > fitchLimits.lines) return failed(`The proof has more than ${fitchLimits.lines} lines, more than is drawn here.`);
  const base = Math.min(...rows.map((row) => row.bars));
  const lines: FitchLine[] = [];
  for (const row of rows) {
    const split = /^(.*?)(?:\t+|\s{2,})(\S.*)$/.exec(row.rest);
    if (!split) return failed(`Line ${row.number} needs its justification after two spaces, such as "q  →E 1, 2".`);
    const [, text, justification] = split;
    const cited = /(?:^|[\s,])((?:\d+\s*[-–]\s*\d+|\d+)(?:\s*,\s*(?:\d+\s*[-–]\s*\d+|\d+))*)$/.exec(justification);
    const rule = (cited ? justification.slice(0, cited.index) : justification).replace(/[,\s]+$/, "").trim();
    const citations = cited
      ? cited[1].split(",").map((part) => {
          const range = /^(\d+)\s*[-–]\s*(\d+)$/.exec(part.trim());
          return range ? ([Number(range[1]), Number(range[2])] as [number, number]) : Number(part.trim());
        })
      : [];
    const kind = premiseWords.test(rule) ? "premise" : assumptionWords.test(rule) ? "assumption" : "step";
    const line: FitchLine = { number: row.number, depth: row.bars - base, text: text.trim(), justification: justification.trim(), kind, citations, check: null };
    if (kind === "step") {
      line.rule = rule;
      line.ruleTex = ruleTex(rule);
    }
    const formula = parseFormula(line.text);
    if (formula.ok) {
      line.formula = formula.formula;
      line.tex = formulaTex(formula.formula);
    } else line.problem = `This formula could not be read: ${formula.message}`;
    lines.push(line);
  }
  if (new Set(lines.map((line) => line.number)).size !== lines.length) return failed("Two lines share a number.");
  /* Subproofs: each opens where the depth rises, or where an assumption follows a step at its own depth, and closes before the depth falls below it. */
  type Block = { id: number; start: number; end: number; depth: number; chain: number[] };
  const blocks: Block[] = [];
  const chains: number[][] = [];
  const stack: Block[] = [];
  lines.forEach((line, at) => {
    const previous = lines[at - 1];
    while (stack.length && stack[stack.length - 1].depth > line.depth) stack.pop();
    const sibling = line.kind === "assumption" && previous && previous.depth === line.depth && previous.kind !== "assumption" && line.depth > 0;
    if (sibling) stack.pop();
    if ((previous && line.depth > previous.depth) || sibling || (!previous && line.depth > 0)) {
      if (line.kind !== "assumption") line.problem = line.problem ?? "A subproof must open with an assumption.";
      if (previous && line.depth > previous.depth + 1) line.problem = line.problem ?? "This line opens two subproofs at once.";
      const block: Block = { id: blocks.length, start: at, end: at, depth: line.depth, chain: [] };
      block.chain = [...stack.map((entry) => entry.id), block.id];
      blocks.push(block);
      stack.push(block);
    } else if (line.kind === "assumption" && line.depth > 0) line.problem = line.problem ?? "An assumption here should open a new subproof, one bar deeper.";
    for (const block of stack) block.end = at;
    chains.push(stack.map((entry) => entry.id));
    if (line.kind === "premise" && line.depth > 0) line.problem = line.problem ?? "Premises belong at the outer level, before any subproof.";
  });
  const indexOf = new Map(lines.map((line, at) => [line.number, at]));
  const prefix = (outer: number[], inner: number[]) => outer.length <= inner.length && outer.every((id, at) => inner[at] === id);
  const tally = { checked: 0, flagged: 0, unchecked: 0 };
  lines.forEach((line, at) => {
    if (line.kind !== "step") return;
    const parts: StepPart[] = [];
    let problem: string | null = null;
    for (const citation of line.citations) {
      if (typeof citation === "number") {
        const target = indexOf.get(citation);
        if (target === undefined || target >= at) problem = `Line ${citation} is not an earlier line.`;
        else if (!prefix(chains[target], chains[at])) problem = `Line ${citation} is inside a subproof that has closed.`;
        else if (!lines[target].formula) problem = `Line ${citation} could not be read.`;
        else parts.push({ formula: lines[target].formula! });
      } else {
        const [from, to] = citation;
        const start = indexOf.get(from);
        const end = indexOf.get(to);
        const block = blocks.find((entry) => entry.start === start && entry.end === end);
        if (start === undefined || end === undefined || end >= at) problem = `Lines ${from} to ${to} are not an earlier subproof.`;
        else if (!block) problem = `Lines ${from} to ${to} are not one whole subproof.`;
        else if (!prefix(block.chain.slice(0, -1), chains[at]) || chains[at].includes(block.id)) problem = `The subproof ${from} to ${to} is out of reach here.`;
        else if (!lines[start].formula || !lines[end].formula) problem = `The subproof ${from} to ${to} has a line that could not be read.`;
        else parts.push({ formula: lines[end].formula!, assumes: [lines[start].formula!] });
      }
      if (problem) break;
    }
    if (problem) line.check = { status: "bad", message: problem };
    else if (!line.formula) line.check = { status: "unchecked", message: "This formula could not be read, so the step is not checked." };
    else line.check = checkStep(line.rule ?? "", parts, line.formula);
    if (line.check.status === "ok") tally.checked += 1;
    else if (line.check.status === "bad") tally.flagged += 1;
    else tally.unchecked += 1;
  });
  const last = lines[lines.length - 1];
  return { ok: true, value: { lines, premises: lines.filter((line) => line.kind === "premise").length, ...tally, conclusion: last.depth === 0 ? last.tex : undefined } };
}
