import { formulaTex, type Formula } from "@razzui/ui/lib/logic/Propositional";

/* The inference rules of propositional natural deduction, shared by the proof tree and the Fitch proof: a rule's name read the many ways it is written (→I, ->I, \to I, impI, MP, ∧E1, EFQ, RAA), and a check that one step is an instance of its rule. A step's parts are the lines it cites and, for rules that discharge, the subproofs it closes, each with the assumptions it discharges. Rules outside this set are reported as not checked rather than wrong. No React. */

export type NdRule = "→I" | "→E" | "∧I" | "∧E" | "∨I" | "∨E" | "¬I" | "¬E" | "⊥E" | "RAA" | "¬¬E" | "↔I" | "↔E" | "R" | "LEM";

/* A cited line (no `assumes`) or a closed subproof: its last formula and the assumptions it discharges (empty when the discharge is vacuous). */
export type StepPart = { formula: Formula; assumes?: Formula[] };

export type StepCheck = { status: "ok" } | { status: "bad"; message: string } | { status: "unchecked"; message: string };

const same = (a: Formula, b: Formula) => formulaTex(a) === formulaTex(b);
const isBottom = (f: Formula) => f.kind === "const" && !f.value;

/* The connective words and symbols a rule name may use, each to its symbol. */
export const connectives: [RegExp, string][] = [
  [/\\leftrightarrow|\\iff|<=>|<->|↔|≡|iff|bicond(?:itional)?|equiv/gi, "↔"],
  [/\\rightarrow|\\to|\\supset|->|=>|→|⊃|impl?(?:ication|ies)?|cond(?:itional)?/gi, "→"],
  [/\\land|\\wedge|&&|&|∧|\^|and|conj(?:unction)?/gi, "∧"],
  [/\\lor|\\vee|\|\||\||∨|or|disj(?:unction)?/gi, "∨"],
  [/\\bot|⊥|bot(?:tom)?|false|falsum|contradiction/gi, "⊥"],
  [/\\lnot|\\neg|¬|~|!|not|neg(?:ation)?/gi, "¬"],
];

/* A rule's name as written to its canonical form, or null when it is not one of the propositional rules here. */
export function canonicalRule(written: string): NdRule | null {
  let name = written
    .replace(/\\mathrm\{([^}]*)\}|\\text\{([^}]*)\}|\\textsc\{([^}]*)\}/g, (_, a, b, c) => a ?? b ?? c ?? "")
    .replace(/\^\{?[^}\s]*\}?$/, "")
    .replace(/[{}\s]/g, "");
  const lower = name.toLowerCase().replace(/[_\-.()]/g, "");
  if (["mp", "modusponens", "mponens"].includes(lower)) return "→E";
  if (["efq", "exfalso", "explosion"].includes(lower)) return "⊥E";
  if (["raa", "ip", "pbc", "reductio", "indirectproof", "¬¬i"].includes(lower)) return "RAA";
  if (["dne", "doublenegation", "dn"].includes(lower)) return "¬¬E";
  if (["r", "reit", "reiteration", "rep", "repeat"].includes(lower)) return "R";
  if (["lem", "tnd", "em", "excludedmiddle"].includes(lower)) return "LEM";
  for (const [pattern, symbol] of connectives) name = name.replace(pattern, symbol);
  name = name.replace(/[_\-.()]/g, "").replace(/intro(?:duction)?$/i, "I").replace(/elim(?:ination)?$/i, "E").replace(/^(I|E)([→∧∨¬⊥↔]+)$/, "$2$1");
  const match = /^(¬¬|[→∧∨¬⊥↔])([IE])(?:[12LRlr])?$/.exec(name);
  if (!match) return null;
  const rule = `${match[1]}${match[2]}`;
  if (rule === "¬¬I") return "RAA";
  if (rule === "⊥I") return "¬E";
  return (["→I", "→E", "∧I", "∧E", "∨I", "∨E", "¬I", "¬E", "⊥E", "¬¬E", "↔I", "↔E"] as const).find((entry) => entry === rule) ?? null;
}

/* The rule as TeX for the line beside an inference: {\to}\mathrm{I}. */
export function ruleTex(written: string): string {
  const rule = canonicalRule(written);
  if (!rule) return `\\mathrm{${written.replace(/[\\{}$]/g, "").replace(/\s+/g, "\\ ")}}`;
  const symbol: Record<string, string> = { "→": "{\\to}", "∧": "{\\land}", "∨": "{\\lor}", "¬": "{\\lnot}", "⊥": "{\\bot}", "↔": "{\\leftrightarrow}" };
  if (rule === "RAA" || rule === "R" || rule === "LEM") return `\\mathrm{${rule}}`;
  if (rule === "¬¬E") return "{\\lnot\\lnot}\\mathrm{E}";
  return `${symbol[rule[0]]}\\mathrm{${rule.slice(1)}}`;
}

const bad = (message: string): StepCheck => ({ status: "bad", message });
const ok: StepCheck = { status: "ok" };

/* Whether the parts and the conclusion are an instance of the rule. */
export function checkStep(written: string, parts: StepPart[], conclusion: Formula): StepCheck {
  const rule = canonicalRule(written);
  if (!rule) return { status: "unchecked", message: `${written} is not one of the propositional rules Axya checks.` };
  const lines = parts.filter((part) => !part.assumes || part.assumes.length === 0);
  const discharges = (part: StepPart, formula: Formula) => (part.assumes ?? []).every((assumed) => same(assumed, formula));
  const count = (n: number) => parts.length === n;
  switch (rule) {
    case "→I": {
      if (!count(1)) return bad("→I closes one subproof.");
      if (conclusion.kind !== "implies") return bad("→I concludes an implication.");
      if (!same(parts[0].formula, conclusion.right)) return bad("The subproof must end in the implication's consequent.");
      if (!discharges(parts[0], conclusion.left)) return bad("The assumption discharged must be the implication's antecedent.");
      return ok;
    }
    case "→E": {
      if (!count(2) || lines.length !== 2) return bad("→E uses two lines, A and A → B.");
      const [a, b] = parts.map((part) => part.formula);
      const fits = (minor: Formula, major: Formula) => major.kind === "implies" && same(major.left, minor) && same(major.right, conclusion);
      return fits(a, b) || fits(b, a) ? ok : bad("→E needs A and A → B, and concludes B.");
    }
    case "∧I": {
      if (!count(2)) return bad("∧I uses two lines.");
      if (conclusion.kind !== "and") return bad("∧I concludes a conjunction.");
      const [a, b] = parts.map((part) => part.formula);
      return (same(a, conclusion.left) && same(b, conclusion.right)) || (same(b, conclusion.left) && same(a, conclusion.right)) ? ok : bad("∧I joins the two lines it cites.");
    }
    case "∧E": {
      if (!count(1)) return bad("∧E uses one line.");
      const a = parts[0].formula;
      return a.kind === "and" && (same(a.left, conclusion) || same(a.right, conclusion)) ? ok : bad("∧E takes one side of a conjunction.");
    }
    case "∨I": {
      if (!count(1)) return bad("∨I uses one line.");
      return conclusion.kind === "or" && (same(conclusion.left, parts[0].formula) || same(conclusion.right, parts[0].formula)) ? ok : bad("∨I concludes a disjunction with the cited line on one side.");
    }
    case "∨E": {
      if (!count(3)) return bad("∨E uses a disjunction and two subproofs.");
      for (let at = 0; at < 3; at += 1) {
        const major = parts[at].formula;
        if (major.kind !== "or") continue;
        const [x, y] = parts.filter((_, other) => other !== at);
        if (!same(x.formula, conclusion) || !same(y.formula, conclusion)) continue;
        if ((discharges(x, major.left) && discharges(y, major.right)) || (discharges(x, major.right) && discharges(y, major.left))) return ok;
      }
      return bad("∨E needs A ∨ B, a subproof from A to C, and one from B to C, and concludes C.");
    }
    case "¬I": {
      if (!count(1)) return bad("¬I closes one subproof.");
      if (conclusion.kind !== "not") return bad("¬I concludes a negation.");
      if (!isBottom(parts[0].formula)) return bad("The subproof for ¬I must end in ⊥.");
      return discharges(parts[0], conclusion.of) ? ok : bad("¬I discharges the formula it negates.");
    }
    case "¬E": {
      if (!count(2)) return bad("¬E uses two lines, A and ¬A.");
      if (!isBottom(conclusion)) return bad("¬E concludes ⊥.");
      const [a, b] = parts.map((part) => part.formula);
      return (b.kind === "not" && same(b.of, a)) || (a.kind === "not" && same(a.of, b)) ? ok : bad("¬E needs a formula and its negation.");
    }
    case "⊥E":
      return count(1) && isBottom(parts[0].formula) ? ok : bad("⊥E uses one line, ⊥.");
    case "RAA": {
      if (!count(1)) return bad("RAA closes one subproof.");
      if (!isBottom(parts[0].formula)) return bad("The subproof for RAA must end in ⊥.");
      return discharges(parts[0], { kind: "not", of: conclusion }) ? ok : bad("RAA discharges the negation of what it concludes.");
    }
    case "¬¬E": {
      const a = parts[0]?.formula;
      return count(1) && a.kind === "not" && a.of.kind === "not" && same(a.of.of, conclusion) ? ok : bad("¬¬E takes ¬¬A to A.");
    }
    case "↔I": {
      if (!count(2) || conclusion.kind !== "iff") return bad("↔I uses two parts and concludes a biconditional.");
      const { left, right } = conclusion;
      const [a, b] = parts;
      const asLines = (x: StepPart, y: StepPart) => x.formula.kind === "implies" && same(x.formula.left, left) && same(x.formula.right, right) && y.formula.kind === "implies" && same(y.formula.left, right) && same(y.formula.right, left);
      const asSubproofs = (x: StepPart, y: StepPart) => same(x.formula, right) && discharges(x, left) && same(y.formula, left) && discharges(y, right);
      return asLines(a, b) || asLines(b, a) || asSubproofs(a, b) || asSubproofs(b, a) ? ok : bad("↔I needs A → B and B → A, or a subproof each way.");
    }
    case "↔E": {
      if (!count(2)) return bad("↔E uses a biconditional and one side of it.");
      const fits = (major: Formula, minor: Formula) => major.kind === "iff" && ((same(major.left, minor) && same(major.right, conclusion)) || (same(major.right, minor) && same(major.left, conclusion)));
      return fits(parts[0].formula, parts[1].formula) || fits(parts[1].formula, parts[0].formula) ? ok : bad("↔E needs A ↔ B and A, and concludes B.");
    }
    case "R":
      return count(1) && same(parts[0].formula, conclusion) ? ok : bad("Reiteration repeats the cited line.");
    case "LEM":
      return parts.length === 0 && conclusion.kind === "or" && conclusion.right.kind === "not" && same(conclusion.left, conclusion.right.of) ? ok : bad("The excluded middle gives A ∨ ¬A and cites nothing.");
  }
}

/* Rules that discharge assumptions, so their premises are subproofs. */
export const discharging = (written: string) => ["→I", "∨E", "¬I", "RAA", "↔I"].includes(canonicalRule(written) ?? "");
