import { failed, isRecord, readJsonObject, type Read } from "../axya/artifacts/Json";
import { formulaTex, parseFormula, type Formula } from "@razzui/ui/lib/logic/Propositional";
import { checkStep, connectives, discharging, ruleTex, type StepCheck, type StepPart } from "./Rules";

/* Proof trees from a nested JSON object: natural deduction in Gentzen's layout (each node a formula, the rule on its line, assumptions in brackets with the label of the rule that discharges them) and the sequent calculus (each node a sequent Γ ⊢ Δ). The shape is checked (every labelled assumption discharged below it, every inner step naming a rule, every leaf of a sequent proof an axiom), and each step whose rule is propositional is checked to be an instance of it; a step that is not is flagged with a sentence, and a rule outside the checked set is marked as not checked. No React. */

export type SequentItem = { key: string; tex: string; formula?: Formula };
export type Sequent = { left: SequentItem[]; right: SequentItem[] };

export type TreeNode = {
  text: string;
  /* The node's statement as TeX, or null when it could not be read. */
  tex: string | null;
  formula?: Formula;
  sequent?: Sequent;
  rule?: string;
  ruleTex?: string;
  discharge: string[];
  assume?: string;
  premises: TreeNode[];
  check: StepCheck | null;
  problem?: string;
};

export type ProofTree = { style: "nd" | "sequent"; root: TreeNode; steps: number; checked: number; flagged: number; unchecked: number; depth: number };

export const treeLimits = { nodes: 80, depth: 16 };

const labels = (value: unknown): string[] => (value === undefined || value === null ? [] : (Array.isArray(value) ? value : [value]).map((entry) => String(entry).trim()).filter(Boolean));

/* ---------- Sequents ---------- */

const greek: Record<string, string> = { Γ: "\\Gamma", Δ: "\\Delta", Σ: "\\Sigma", Π: "\\Pi", Θ: "\\Theta", Λ: "\\Lambda", Φ: "\\Phi", Ψ: "\\Psi" };

function sequentItem(source: string): SequentItem | string {
  const text = source.trim();
  const context = /^(?:([ΓΔΣΠΘΛΦΨ])|\\(Gamma|Delta|Sigma|Pi|Theta|Lambda|Phi|Psi))((?:'|_\{?\d+\}?|\d)*)$/.exec(text);
  if (context) {
    const letter = context[1] ? greek[context[1]] : `\\${context[2]}`;
    const suffix = context[3].replace(/^(\d+)$/, "_{$1}");
    return { key: `context:${letter}${suffix}`, tex: `${letter}${suffix}` };
  }
  const parsed = parseFormula(text);
  if (!parsed.ok) return `"${text}" could not be read: ${parsed.message}`;
  return { key: formulaTex(parsed.formula), tex: formulaTex(parsed.formula), formula: parsed.formula };
}

export function parseSequent(source: string): Sequent | string {
  const sides = source.split(/⊢|\|-|\\vdash/);
  if (sides.length !== 2) return `"${source}" needs exactly one turnstile, ⊢ or |-.`;
  const side = (text: string) => {
    const items: SequentItem[] = [];
    for (const part of text.split(",").map((entry) => entry.trim()).filter(Boolean)) {
      const item = sequentItem(part);
      if (typeof item === "string") return item;
      items.push(item);
    }
    return items;
  };
  const left = side(sides[0]);
  if (typeof left === "string") return left;
  const right = side(sides[1]);
  if (typeof right === "string") return right;
  return { left, right };
}

export const sequentTex = (sequent: Sequent) => `${sequent.left.map((item) => item.tex).join(", ")} \\vdash ${sequent.right.map((item) => item.tex).join(", ")}`.trim();

type SequentRule = "Ax" | "Cut" | "WL" | "WR" | "CL" | "CR" | "XL" | "XR" | "∧L" | "∧R" | "∨L" | "∨R" | "→L" | "→R" | "¬L" | "¬R" | "⊥L" | "⊤R";

export function canonicalSequentRule(written: string): SequentRule | null {
  let name = written.replace(/\\mathrm\{([^}]*)\}|\\text\{([^}]*)\}/g, (_, a, b) => a ?? b ?? "").replace(/[{}\s]/g, "");
  const lower = name.toLowerCase().replace(/[_\-.()]/g, "");
  if (["ax", "id", "axiom", "init", "identity", "ax0", "refl"].includes(lower)) return "Ax";
  if (lower === "cut") return "Cut";
  const structural = /^(?:(w|weak|weakening|c|contr|contraction|x|ex|exchange|perm)(l|r|left|right)|(l|r)(w|c|x))$/.exec(lower);
  if (structural) {
    const kind = (structural[1] ?? structural[4])[0];
    const side = (structural[2] ?? structural[3])[0];
    const letter = kind === "w" ? "W" : kind === "c" ? "C" : "X";
    return `${letter}${side === "l" ? "L" : "R"}` as SequentRule;
  }
  name = name.replace(/\\top|⊤|top|truth/gi, "⊤");
  for (const [pattern, symbol] of connectives) name = name.replace(pattern, symbol);
  name = name.replace(/[_\-.()]/g, "");
  const logical = /^(?:([→∧∨¬⊥⊤])(l|r|left|right)|(l|r|left|right)([→∧∨¬⊥⊤]))\d?$/i.exec(name);
  if (!logical) return null;
  const symbol = logical[1] ?? logical[4];
  const side = (logical[2] ?? logical[3])[0].toLowerCase() === "l" ? "L" : "R";
  const rule = `${symbol}${side}`;
  return (["∧L", "∧R", "∨L", "∨R", "→L", "→R", "¬L", "¬R", "⊥L", "⊤R"] as const).find((entry) => entry === rule) ?? null;
}

function sequentRuleTex(written: string): string {
  const rule = canonicalSequentRule(written);
  if (!rule) return `\\mathrm{${written.replace(/[\\{}$]/g, "").replace(/\s+/g, "\\ ")}}`;
  const symbol: Record<string, string> = { "→": "{\\to}", "∧": "{\\land}", "∨": "{\\lor}", "¬": "{\\lnot}", "⊥": "{\\bot}", "⊤": "{\\top}" };
  if (rule === "Ax" || rule === "Cut") return `\\mathrm{${rule}}`;
  if (symbol[rule[0]]) return `${symbol[rule[0]]}\\mathrm{${rule[1]}}`;
  return `\\mathrm{${rule}}`;
}

type Side = Set<string>;
const keys = (items: SequentItem[]): Side => new Set(items.map((item) => item.key));
const subset = (a: Side, b: Side) => [...a].every((key) => b.has(key));
const equal = (a: Side, b: Side) => subset(a, b) && subset(b, a);
const minus = (a: Side, ...remove: (string | undefined)[]) => new Set([...a].filter((key) => !remove.includes(key)));
const union = (...sets: Side[]) => new Set(sets.flatMap((set) => [...set]));

/* One logical rule's shape: the principal formula's side and connective, and for each premise the formulas it adds on each side, as alternatives (∧L may keep both conjuncts or one). */
type Shape = { side: "left" | "right"; kind: Formula["kind"]; premises: (formula: Formula) => { left: Formula[]; right: Formula[] }[][] };

const shapes: Partial<Record<SequentRule, Shape>> = {
  "∧L": { side: "left", kind: "and", premises: (f) => (f.kind === "and" ? [[{ left: [f.left, f.right], right: [] }], [{ left: [f.left], right: [] }], [{ left: [f.right], right: [] }]] : []) },
  "∧R": { side: "right", kind: "and", premises: (f) => (f.kind === "and" ? [[{ left: [], right: [f.left] }, { left: [], right: [f.right] }]] : []) },
  "∨L": { side: "left", kind: "or", premises: (f) => (f.kind === "or" ? [[{ left: [f.left], right: [] }, { left: [f.right], right: [] }]] : []) },
  "∨R": { side: "right", kind: "or", premises: (f) => (f.kind === "or" ? [[{ left: [], right: [f.left, f.right] }], [{ left: [], right: [f.left] }], [{ left: [], right: [f.right] }]] : []) },
  "→L": { side: "left", kind: "implies", premises: (f) => (f.kind === "implies" ? [[{ left: [], right: [f.left] }, { left: [f.right], right: [] }]] : []) },
  "→R": { side: "right", kind: "implies", premises: (f) => (f.kind === "implies" ? [[{ left: [f.left], right: [f.right] }]] : []) },
  "¬L": { side: "left", kind: "not", premises: (f) => (f.kind === "not" ? [[{ left: [], right: [f.of] }]] : []) },
  "¬R": { side: "right", kind: "not", premises: (f) => (f.kind === "not" ? [[{ left: [f.of], right: [] }]] : []) },
};

const permutations = <T,>(list: T[]): T[][] => (list.length <= 1 ? [list] : list.length === 2 ? [list, [list[1], list[0]]] : [list]);

/* Whether a sequent step is an instance of its rule, reading each side as a set, so contraction and exchange are implicit and a two-premise rule may share or split its context. */
export function checkSequentStep(written: string, premises: Sequent[], conclusion: Sequent): StepCheck {
  const rule = canonicalSequentRule(written);
  if (!rule) return { status: "unchecked", message: `${written} is not one of the sequent rules Axya checks.` };
  const L = keys(conclusion.left);
  const R = keys(conclusion.right);
  const P = premises.map((premise) => ({ left: keys(premise.left), right: keys(premise.right) }));
  const ok: StepCheck = { status: "ok" };
  const bad = (message: string): StepCheck => ({ status: "bad", message });
  switch (rule) {
    case "Ax": {
      if (P.length) return bad("An axiom has no premises.");
      if ([...L].some((key) => R.has(key))) return ok;
      return bad("An axiom needs the same formula on both sides of the turnstile.");
    }
    case "⊥L":
      return P.length === 0 && L.has(formulaTex({ kind: "const", value: false })) ? ok : bad("⊥L closes a sequent with ⊥ on the left.");
    case "⊤R":
      return P.length === 0 && R.has(formulaTex({ kind: "const", value: true })) ? ok : bad("⊤R closes a sequent with ⊤ on the right.");
    case "WL":
    case "WR": {
      if (P.length !== 1) return bad("Weakening has one premise.");
      const [same, grown, kept, shrunk] = rule === "WL" ? [R, L, P[0].right, P[0].left] : [L, R, P[0].left, P[0].right];
      return equal(same, kept) && subset(shrunk, grown) && grown.size - shrunk.size === 1 ? ok : bad("Weakening adds one formula to one side and changes nothing else.");
    }
    case "CL":
    case "CR":
    case "XL":
    case "XR":
      return P.length === 1 && equal(P[0].left, L) && equal(P[0].right, R) ? ok : bad("Contraction and exchange keep the same formulas on each side.");
    case "Cut": {
      if (P.length !== 2) return bad("Cut has two premises.");
      for (const [a, b] of permutations(P))
        for (const key of a.right)
          if (b.left.has(key) && equal(union(a.left, minus(b.left, key)), L) && equal(union(minus(a.right, key), b.right), R)) return ok;
      return bad("Cut needs Γ ⊢ A, Δ and Γ, A ⊢ Δ for one formula A, and concludes Γ ⊢ Δ.");
    }
  }
  const shape = shapes[rule]!;
  const side = shape.side === "left" ? conclusion.left : conclusion.right;
  for (const principal of side) {
    if (!principal.formula || principal.formula.kind !== shape.kind) continue;
    const contextL = shape.side === "left" ? minus(L, principal.key) : L;
    const contextR = shape.side === "right" ? minus(R, principal.key) : R;
    for (const alternative of shape.premises(principal.formula)) {
      if (alternative.length !== P.length) continue;
      for (const order of permutations(P)) {
        const fits = order.every((premise, at) => {
          const addL = alternative[at].left.map(formulaTex);
          const addR = alternative[at].right.map(formulaTex);
          if (!addL.every((key) => premise.left.has(key)) || !addR.every((key) => premise.right.has(key))) return false;
          return subset(minus(premise.left, ...addL, principal.key), contextL) && subset(minus(premise.right, ...addR, principal.key), contextR);
        });
        const covered = subset(contextL, union(...order.map((premise) => premise.left))) && subset(contextR, union(...order.map((premise) => premise.right)));
        if (fits && covered) return ok;
      }
    }
  }
  return bad(`This step is not an instance of ${rule}: check the principal formula and what each premise adds.`);
}

/* ---------- Trees ---------- */

export function parseProofTree(content: string, style: "nd" | "sequent"): Read<ProofTree> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const parsed = body.value;
  let nodes = 0;
  let depth = 0;
  const build = (value: unknown, level: number): TreeNode | string => {
    nodes += 1;
    depth = Math.max(depth, level);
    if (nodes > treeLimits.nodes) return `The tree has more than ${treeLimits.nodes} nodes, more than is drawn here.`;
    if (level > treeLimits.depth) return `The tree is deeper than ${treeLimits.depth} steps.`;
    if (!isRecord(value)) return "Each node is an object such as {\"formula\": \"p\"}.";
    const raw = style === "nd" ? (value.formula ?? value.conclusion) : (value.sequent ?? value.formula);
    if (typeof raw !== "string" || !raw.trim()) return style === "nd" ? 'Each node needs "formula", such as "p -> q".' : 'Each node needs "sequent", such as "p, p -> q |- q".';
    const children = value.from ?? value.premises;
    if (children !== undefined && !Array.isArray(children)) return '"from" is a list of the nodes above the line.';
    const premises: TreeNode[] = [];
    for (const child of (children as unknown[] | undefined) ?? []) {
      const built = build(child, level + 1);
      if (typeof built === "string") return built;
      premises.push(built);
    }
    const node: TreeNode = { text: raw.trim(), tex: null, premises, discharge: labels(value.discharge ?? value.discharges), assume: labels(value.assume ?? value.label)[0], rule: typeof value.rule === "string" && value.rule.trim() ? value.rule.trim() : undefined, check: null };
    if (style === "nd") {
      const formula = parseFormula(node.text);
      if (formula.ok) {
        node.formula = formula.formula;
        node.tex = formulaTex(formula.formula);
      } else node.problem = `This formula could not be read: ${formula.message}`;
      if (node.rule) node.ruleTex = ruleTex(node.rule);
    } else {
      const sequent = parseSequent(node.text);
      if (typeof sequent === "string") node.problem = sequent;
      else {
        node.sequent = sequent;
        node.tex = sequentTex(sequent);
      }
      if (node.rule) node.ruleTex = sequentRuleTex(node.rule);
    }
    return node;
  };
  const root = build(parsed.proof ?? parsed.tree ?? parsed, 0);
  if (typeof root === "string") return failed(root);
  const tally = { steps: 0, checked: 0, flagged: 0, unchecked: 0 };
  /* The assumption leaves under a node carrying one of `wanted`'s labels. */
  const assumptionsUnder = (node: TreeNode, wanted: string[]): Formula[] => (node.premises.length === 0 ? (node.assume && wanted.includes(node.assume) && node.formula ? [node.formula] : []) : node.premises.flatMap((premise) => assumptionsUnder(premise, wanted)));
  const visit = (node: TreeNode, open: string[]) => {
    const inner = node.premises.length > 0 || !!node.rule;
    if (inner) {
      tally.steps += 1;
      if (!node.rule) node.check = { status: "unchecked", message: "This step names no rule." };
      else if (node.problem || node.premises.some((premise) => premise.problem && !premise.tex)) node.check = { status: "unchecked", message: "A formula in this step could not be read, so it is not checked." };
      else if (style === "nd") {
        const discharges = discharging(node.rule) || node.discharge.length > 0;
        const parts: StepPart[] = node.premises.map((premise) => ({ formula: premise.formula!, assumes: discharges ? assumptionsUnder(premise, node.discharge) : undefined }));
        node.check = checkStep(node.rule, parts, node.formula!);
      } else node.check = checkSequentStep(node.rule, node.premises.map((premise) => premise.sequent!), node.sequent!);
      if (node.check.status === "ok") tally.checked += 1;
      else if (node.check.status === "bad") tally.flagged += 1;
      else tally.unchecked += 1;
    } else if (style === "nd" && node.assume && !open.includes(node.assume)) node.problem = node.problem ?? `The assumption labelled ${node.assume} is never discharged by a rule below it.`;
    else if (style === "sequent") node.problem = node.problem ?? "This leaf is not closed by an axiom; give it a rule such as Ax.";
    for (const premise of node.premises) visit(premise, [...open, ...node.discharge]);
  };
  visit(root, []);
  return { ok: true, value: { style, root, depth, ...tally } };
}
