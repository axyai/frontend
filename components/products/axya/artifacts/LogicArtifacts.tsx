"use client";

import { useMemo, type ReactNode } from "react";
import { CheckCircle2, CircleDashed, XCircle } from "@razzui/ui/icons";
import { Math as Tex } from "@razzui/ui/content/Math";
import { TruthTable } from "@razzui/ui/data-display/TruthTable";
import { ArtifactFailure, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { parseFitch, type FitchLine } from "@/lib/logic/Fitch";
import { parseProofTree, type ProofTree, type TreeNode } from "@/lib/logic/ProofTree";
import { assignments, evaluate, formulaTex, parseFormula, variablesOf, type Formula } from "@razzui/ui/lib/logic/Propositional";
import type { StepCheck } from "@/lib/logic/Rules";
import { cn } from "@razzui/ui/lib/utils";

/* The logic artifacts: a truth table computed from a formula (and, for two formulas, whether they are equivalent), a proof tree in natural deduction or the sequent calculus, and a Fitch-style proof. The trees and the Fitch proof carry Axya's own check of each step: a step that is an instance of its rule reads as usual, one that is not is drawn in the failure hue with the reason under the proof, and one whose rule is outside the propositional rules is marked as not checked. */

const MAX_VARIABLES = 6;

/* ---------- Truth tables ---------- */

export function TruthTableArtifact({ content }: { content: string }) {
  const lines = useMemo(() => content.split("\n").map((line) => line.trim()).filter(Boolean), [content]);
  const parsed = useMemo(() => lines.map((line) => parseFormula(line)), [lines]);
  const problem = parsed.findIndex((entry) => !entry.ok);
  if (lines.length === 0) return <ArtifactFailure title="Truth table" message="The block is empty; write one formula per line." source={content} />;
  if (lines.length > 4) return <ArtifactFailure title="Truth table" message="Up to four formulas are tabulated in one block." source={content} />;
  if (problem >= 0) {
    const entry = parsed[problem] as { ok: false; message: string; at: number };
    return <ArtifactFailure title="Truth table" message={`Formula ${problem + 1} could not be read: ${entry.message}`} source={content} hint="Write connectives as ¬ ∧ ∨ → ↔ (or ~ & | -> <->, or \\lnot \\land \\lor \\to \\iff)." />;
  }
  const formulas = parsed.map((entry) => (entry as { ok: true; formula: Formula }).formula);
  const names = [...new Set(formulas.flatMap(variablesOf))].sort((a, b) => a.localeCompare(b));
  if (names.length > MAX_VARIABLES) return <ArtifactFailure title="Truth table" message={`The formulas use ${names.length} variables; a table is drawn for up to ${MAX_VARIABLES} (64 rows).`} source={content} />;
  let comparison: ReactNode = null;
  if (formulas.length === 2) {
    const differing = assignments(names, true).find((row) => evaluate(formulas[0], row) !== evaluate(formulas[1], row));
    comparison = differing ? (
      <>
        The two formulas are not equivalent: they differ when {names.map((name) => `${name} is ${differing[name] ? "true" : "false"}`).join(", ")}.
      </>
    ) : (
      <>The two formulas are equivalent: they agree in every row.</>
    );
  }
  return (
    <ArtifactFrame title="Truth table" detail={`${names.length} ${names.length === 1 ? "variable" : "variables"}, ${2 ** names.length} rows`} source={content} copyLabel="Copy formulas">
      <div className="grid grid-cols-1 items-start gap-5 bg-background px-3 py-4 @min-[600px]/artifact:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]">
        {formulas.map((formula, index) => (
          <TruthTable key={index} formula={lines[index]} columns={names.length <= 3 ? "all" : "result"} values="letters" label={`Truth table of ${formulaTex(formula)}`} />
        ))}
        {comparison && <p className="col-span-full m-0 text-center type-small">{comparison}</p>}
      </div>
      <Provenance>Computed in your browser from the formula{formulas.length > 1 ? "s" : ""}, row by row.</Provenance>
    </ArtifactFrame>
  );
}

/* ---------- Checks ---------- */

function CheckMark({ check, className }: { check: StepCheck | null; className?: string }) {
  if (!check) return null;
  if (check.status === "ok") return <CheckCircle2 className={cn("size-3.5 shrink-0 text-hue-green", className)} aria-label="Instance of its rule" />;
  if (check.status === "bad") return <XCircle className={cn("size-3.5 shrink-0 text-hue-red", className)} aria-label="Not an instance of its rule" />;
  return <CircleDashed className={cn("size-3.5 shrink-0 text-muted-foreground", className)} aria-label="Not checked" />;
}

function summaryText(checked: number, flagged: number, unchecked: number, total: number, shape: boolean) {
  const steps = (n: number) => `${n} ${n === 1 ? "step" : "steps"}`;
  if (flagged === 0 && unchecked === 0) return shape ? `Every step (${total}) is an instance of its rule, but the proof's shape has a problem.` : `Every step (${total}) is an instance of its rule.`;
  const parts = [flagged ? `${steps(flagged)} of ${total} ${flagged === 1 ? "is" : "are"} not an instance of ${flagged === 1 ? "its rule" : "their rules"}` : null, unchecked ? `${steps(unchecked)} ${unchecked === 1 ? "uses a rule" : "use rules"} Axya does not check` : null, checked ? `${checked === 1 ? "the other step is an instance of its rule" : `the other ${checked} are instances of their rules`}` : null].filter(Boolean);
  const sentence = parts.join("; ");
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`;
}

function CheckSummary({ checked, flagged, unchecked, problems }: { checked: number; flagged: number; unchecked: number; problems: { where: ReactNode; message: string; status: "bad" | "unchecked" | "shape" }[] }) {
  const total = checked + flagged + unchecked;
  return (
    <div className="flex flex-col gap-2 border-t border-t-line px-3 py-2.5 type-small">
      <p className="m-0 flex items-center gap-2">
        <CheckMark check={flagged ? { status: "bad", message: "" } : unchecked ? { status: "unchecked", message: "" } : { status: "ok" }} />
        <span>{summaryText(checked, flagged, unchecked, total, problems.some((problem) => problem.status === "shape"))}</span>
      </p>
      {problems.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {problems.map((problem, index) => (
            <li key={index} className="flex min-w-0 items-baseline gap-2">
              <span className={cn("shrink-0 type-tiny font-medium", problem.status === "unchecked" ? "text-muted-foreground" : "text-hue-red")}>{problem.where}</span>
              <span className="min-w-0 text-muted-foreground">{problem.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Trees ---------- */

function treeProblems(root: TreeNode) {
  const out: { where: ReactNode; message: string; status: "bad" | "unchecked" | "shape" }[] = [];
  const walk = (node: TreeNode) => {
    node.premises.forEach(walk);
    const where = node.tex ? <Tex tex={node.tex} /> : node.text;
    if (node.problem) out.push({ where, message: node.problem, status: "shape" });
    if (node.check && node.check.status !== "ok") out.push({ where, message: node.check.message, status: node.check.status });
  };
  walk(root);
  return out;
}

/* A step in Gentzen's layout: the premises side by side, the line under them as wide as they are, the conclusion centred under the line, and the rule in a column of its own to the right of the line, so it takes room in the layout and never runs into the next premise. */
function TreeStep({ node }: { node: TreeNode }) {
  const statement = node.tex ? <Tex tex={node.assume && node.premises.length === 0 && !node.rule ? `[${node.tex}]^{${node.assume}}` : node.tex} /> : <span className="text-hue-red [font-family:ui-monospace,monospace] text-[12px]">{node.text}</span>;
  const flagged = node.check?.status === "bad" || !!node.problem;
  if (node.premises.length === 0 && !node.rule)
    return (
      <span className={cn("inline-flex items-end whitespace-nowrap px-1.5", flagged && "text-hue-red")} data-flagged={flagged || undefined}>
        {statement}
      </span>
    );
  const label = node.ruleTex ? `${node.ruleTex}${node.discharge.length ? `^{${node.discharge.join(",")}}` : ""}` : null;
  return (
    <div className="inline-grid grid-cols-[auto_auto] items-center" data-flagged={flagged || undefined}>
      {node.premises.length > 0 ? (
        <div className="col-start-1 flex items-end justify-center gap-6">
          {node.premises.map((premise, index) => (
            <TreeStep key={index} node={premise} />
          ))}
        </div>
      ) : (
        <span className="col-start-1 h-1" aria-hidden="true" />
      )}
      <span className="col-start-2" aria-hidden="true" />
      <div className={cn("col-start-1 mt-1 h-px w-full min-w-10 bg-foreground", flagged && "bg-hue-red")} />
      <span className={cn("col-start-2 ms-1.5 flex items-center gap-1 whitespace-nowrap text-[0.8em] leading-none", flagged && "text-hue-red")}>
        {label ? <Tex tex={label} /> : <span className="type-tiny text-muted-foreground">no rule</span>}
        {node.check && node.check.status !== "ok" && <CheckMark check={node.check} className="size-3" />}
      </span>
      <div className={cn("col-start-1 mt-1 justify-self-center whitespace-nowrap px-1.5", flagged && "text-hue-red")}>{statement}</div>
    </div>
  );
}

export function ProofTreeArtifact({ content, style }: { content: string; style: "nd" | "sequent" }) {
  const parsed = useMemo(() => parseProofTree(content, style), [content, style]);
  const title = style === "nd" ? "Natural deduction" : "Sequent calculus";
  if (!parsed.ok) return <ArtifactFailure title={title} message={parsed.message} source={content} />;
  const tree: ProofTree = parsed.value;
  const conclusion = tree.root.tex;
  return (
    <ArtifactFrame title={title} detail={conclusion ? undefined : `${tree.steps} steps`} source={content} copyLabel="Copy proof" expandable>
      <div className="overflow-x-auto bg-background px-4 pb-5 pt-6 [scrollbar-width:thin]" tabIndex={0} role="group" aria-label={`${title} proof${conclusion ? ` of ${tree.root.text}` : ""}`}>
        <div className="mx-auto flex w-max justify-center text-[15px]">
          <TreeStep node={tree.root} />
        </div>
      </div>
      <CheckSummary checked={tree.checked} flagged={tree.flagged} unchecked={tree.unchecked} problems={treeProblems(tree.root)} />
      <Provenance>Each step was checked in your browser against the propositional rules of {style === "nd" ? "natural deduction" : "the sequent calculus, reading each side as a set"}. The proof itself is the answer&apos;s.</Provenance>
    </ArtifactFrame>
  );
}

/* ---------- Fitch ---------- */

function citationText(line: FitchLine) {
  return line.citations.map((entry) => (typeof entry === "number" ? String(entry) : `${entry[0]}–${entry[1]}`)).join(", ");
}

export function FitchArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseFitch(content), [content]);
  if (!parsed.ok) return <ArtifactFailure title="Fitch proof" message={parsed.message} source={content} hint='Write one line each: number, a bar | for each subproof level, the formula, two spaces, then the rule and the lines it cites, such as "4 | | q   →E 1, 3".' />;
  const proof = parsed.value;
  const opensAt = new Set(proof.lines.filter((line, at) => line.kind === "assumption" || (line.kind === "premise" && proof.lines[at + 1]?.kind !== "premise")).map((line) => line.number));
  const problems = proof.lines.flatMap((line) => {
    const out: { where: ReactNode; message: string; status: "bad" | "unchecked" | "shape" }[] = [];
    if (line.problem) out.push({ where: `Line ${line.number}`, message: line.problem, status: "shape" });
    if (line.check && line.check.status !== "ok") out.push({ where: `Line ${line.number}`, message: line.check.message, status: line.check.status });
    return out;
  });
  return (
    <ArtifactFrame title="Fitch proof" detail={`${proof.lines.length} lines`} source={content} copyLabel="Copy proof">
      <div className="overflow-x-auto bg-background py-2 [scrollbar-width:thin]">
        <ol className="m-0 grid w-max min-w-full list-none grid-cols-[auto_minmax(0,1fr)_auto_auto] p-0 text-[14px]" aria-label="Proof lines">
          {proof.lines.map((line) => {
            const flagged = line.check?.status === "bad" || !!line.problem;
            return (
              <li key={line.number} className="col-span-4 grid min-h-8 grid-cols-subgrid items-stretch" data-flagged={flagged || undefined}>
                <span className="flex items-center justify-end ps-3 pe-2 tabular-nums type-tiny text-muted-foreground">{line.number}</span>
                <span className="flex min-w-0 items-stretch">
                  {Array.from({ length: line.depth + 1 }, (_, level) => (
                    <span key={level} className={cn("w-4 shrink-0 border-s border-s-foreground", level === line.depth && line.kind === "assumption" && line.depth > 0 && "mt-1.5")} aria-hidden="true" />
                  ))}
                  <span className={cn("flex items-center whitespace-nowrap pe-6", opensAt.has(line.number) && "border-b border-b-foreground", flagged && "text-hue-red")}>{line.tex ? <Tex tex={line.tex} /> : <span className="[font-family:ui-monospace,monospace] text-[12px]">{line.text}</span>}</span>
                </span>
                <span className={cn("flex items-center gap-1.5 whitespace-nowrap pe-3 text-[13px]", flagged ? "text-hue-red" : "text-muted-foreground")}>
                  {line.kind === "step" ? <Tex tex={line.ruleTex ?? ""} /> : <span className="type-tiny">{line.kind === "premise" ? "Premise" : "Assumption"}</span>}
                  {line.citations.length > 0 && <span className="tabular-nums type-tiny">{citationText(line)}</span>}
                </span>
                <span className="flex w-7 items-center pe-3">{line.check && line.check.status !== "ok" && <CheckMark check={line.check} />}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <CheckSummary checked={proof.checked} flagged={proof.flagged} unchecked={proof.unchecked} problems={problems} />
      <Provenance>Each step, and which lines it may cite, was checked in your browser against the propositional rules of natural deduction. The proof itself is the answer&apos;s.</Provenance>
    </ArtifactFrame>
  );
}
