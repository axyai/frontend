import { failed, isRecord, readJsonObject, text, type Read } from "./Json";

/* The verification artifact: a Hoare triple or an annotated loop (precondition, invariants, variant, postcondition) with its proof obligations, each with its statement and whether the answer discharged it. Axya displays the argument and does not run a verifier; what it does do is test each obligation written in integer arithmetic (Dafny's operators, or ∧ ∨ ¬ ⇒ ≤ ≥ ≠) on every small value of its variables, and report a counterexample when one exists, so an obligation the answer calls discharged but that fails on small numbers is flagged. No React. */

export type ObligationStatus = "discharged" | "open" | "failed";
export type SpotCheck = { kind: "holds"; ranges: string[]; cases: number } | { kind: "counterexample"; values: Record<string, number> } | { kind: "unchecked"; reason: string };
export type Obligation = { name: string; statement: string; status: ObligationStatus; by?: string; spot: SpotCheck };
export type Verification = { title?: string; language?: string; program?: string; pre?: string; invariants: string[]; variant?: string; post?: string; obligations: Obligation[]; types: Record<string, "nat" | "int" | "bool"> };

export const verificationLimits = { obligations: 12, cases: 20000 };

/* ---------- A small integer logic ---------- */

type Expr =
  | { t: "num"; v: number }
  | { t: "bool"; v: boolean }
  | { t: "var"; name: string }
  | { t: "not"; a: Expr }
  | { t: "neg"; a: Expr }
  | { t: "bin"; op: string; a: Expr; b: Expr }
  | { t: "chain"; ops: string[]; args: Expr[] };

const operators: [string, string][] = [
  ["<==>", "<==>"],
  ["⟺", "<==>"],
  ["⇔", "<==>"],
  ["↔", "<==>"],
  ["==>", "==>"],
  ["⟹", "==>"],
  ["⇒", "==>"],
  ["→", "==>"],
  ["&&", "&&"],
  ["∧", "&&"],
  ["||", "||"],
  ["∨", "||"],
  ["==", "=="],
  ["!=", "!="],
  ["≠", "!="],
  ["<=", "<="],
  ["≤", "<="],
  [">=", ">="],
  ["≥", ">="],
  ["<", "<"],
  [">", ">"],
  ["=", "=="],
  ["!", "!"],
  ["¬", "!"],
  ["+", "+"],
  ["-", "-"],
  ["−", "-"],
  ["*", "*"],
  ["·", "*"],
  ["/", "/"],
  ["%", "%"],
  ["(", "("],
  [")", ")"],
];

function tokens(source: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  scan: while (i < source.length) {
    if (/\s/.test(source[i])) {
      i += 1;
      continue;
    }
    const word = /^[A-Za-z_][A-Za-z0-9_']*|^\d+/.exec(source.slice(i));
    if (word) {
      out.push(word[0]);
      i += word[0].length;
      continue;
    }
    for (const [text, op] of operators)
      if (source.startsWith(text, i)) {
        out.push(op);
        i += text.length;
        continue scan;
      }
    return null;
  }
  return out;
}

const relations = ["==", "!=", "<", "<=", ">", ">="];

function parseExpr(source: string): Expr | null {
  const list = tokens(source);
  if (!list || list.length === 0) return null;
  let at = 0;
  const peek = () => list[at];
  const take = () => list[at++];
  const binaryLevel = (next: () => Expr, ops: string[]) => (): Expr => {
    let left = next();
    while (ops.includes(peek())) left = { t: "bin", op: take(), a: left, b: next() };
    return left;
  };
  const iff = (): Expr => binaryLevel(implies, ["<==>"])();
  const implies = (): Expr => {
    const left = or();
    if (peek() !== "==>") return left;
    take();
    return { t: "bin", op: "==>", a: left, b: implies() };
  };
  const or = (): Expr => binaryLevel(and, ["||"])();
  const and = (): Expr => binaryLevel(relation, ["&&"])();
  const relation = (): Expr => {
    const first = sum();
    if (!relations.includes(peek())) return first;
    const ops: string[] = [];
    const args = [first];
    while (relations.includes(peek())) {
      ops.push(take());
      args.push(sum());
    }
    return { t: "chain", ops, args };
  };
  const sum = (): Expr => binaryLevel(product, ["+", "-"])();
  const product = (): Expr => binaryLevel(unary, ["*", "/", "%"])();
  const unary = (): Expr => {
    if (peek() === "!") {
      take();
      return { t: "not", a: unary() };
    }
    if (peek() === "-") {
      take();
      return { t: "neg", a: unary() };
    }
    return atom();
  };
  const atom = (): Expr => {
    const token = take();
    if (token === undefined) throw new Error("end");
    if (token === "(") {
      const inner = iff();
      if (take() !== ")") throw new Error("bracket");
      return inner;
    }
    if (/^\d+$/.test(token)) return { t: "num", v: Number(token) };
    if (token === "true" || token === "false") return { t: "bool", v: token === "true" };
    if (/^[A-Za-z_]/.test(token)) {
      if (peek() === "(") throw new Error("call");
      return { t: "var", name: token };
    }
    throw new Error("token");
  };
  try {
    const tree = iff();
    return at === list.length ? tree : null;
  } catch {
    return null;
  }
}

function variables(expr: Expr, into = new Set<string>()): Set<string> {
  if (expr.t === "var") into.add(expr.name);
  else if (expr.t === "not" || expr.t === "neg") variables(expr.a, into);
  else if (expr.t === "bin") {
    variables(expr.a, into);
    variables(expr.b, into);
  } else if (expr.t === "chain") expr.args.forEach((arg) => variables(arg, into));
  return into;
}

/* Dafny's division and modulus on integers: Euclidean, so the remainder is never negative. */
const euclid = (a: number, b: number) => {
  const r = ((a % b) + Math.abs(b)) % Math.abs(b);
  return { q: (a - r) / b, r };
};

function evaluate(expr: Expr, scope: Record<string, number>): number | boolean {
  switch (expr.t) {
    case "num":
      return expr.v;
    case "bool":
      return expr.v;
    case "var":
      return scope[expr.name];
    case "not":
      return !evaluate(expr.a, scope);
    case "neg":
      return -(evaluate(expr.a, scope) as number);
    case "chain": {
      const values = expr.args.map((arg) => evaluate(arg, scope));
      return expr.ops.every((op, at) => {
        const a = values[at];
        const b = values[at + 1];
        if (op === "==") return a === b;
        if (op === "!=") return a !== b;
        if (op === "<") return a < b;
        if (op === "<=") return a <= b;
        if (op === ">") return a > b;
        return a >= b;
      });
    }
    case "bin": {
      if (expr.op === "&&") return Boolean(evaluate(expr.a, scope)) && Boolean(evaluate(expr.b, scope));
      if (expr.op === "||") return Boolean(evaluate(expr.a, scope)) || Boolean(evaluate(expr.b, scope));
      if (expr.op === "==>") return !evaluate(expr.a, scope) || Boolean(evaluate(expr.b, scope));
      if (expr.op === "<==>") return Boolean(evaluate(expr.a, scope)) === Boolean(evaluate(expr.b, scope));
      const a = evaluate(expr.a, scope) as number;
      const b = evaluate(expr.b, scope) as number;
      if (expr.op === "+") return a + b;
      if (expr.op === "-") return a - b;
      if (expr.op === "*") return a * b;
      if (b === 0) throw new Error("division");
      return expr.op === "/" ? euclid(a, b).q : euclid(a, b).r;
    }
  }
}

/* Tries the statement on every combination of small values: naturals from 0, integers from -3, up to 6, fewer per variable when there are many. A division by zero in a case skips that case. */
export function spotCheck(statement: string, types: Record<string, "nat" | "int" | "bool"> = {}): SpotCheck {
  const expr = parseExpr(statement);
  if (!expr) return { kind: "unchecked", reason: "Not written in integer arithmetic this checker reads." };
  const names = [...variables(expr)].sort();
  const per = Math.max(3, Math.min(10, Math.floor(verificationLimits.cases ** (1 / Math.max(1, names.length)))));
  const domains = names.map((name) => {
    const type = types[name] ?? "int";
    if (type === "bool") return [0, 1];
    const low = type === "nat" ? 0 : -3;
    return Array.from({ length: per }, (_, n) => low + n);
  });
  let cases = 0;
  const scope: Record<string, number> = {};
  const search = (depth: number): Record<string, number> | null => {
    if (depth === names.length) {
      cases += 1;
      try {
        const value = evaluate(expr, scope);
        if (typeof value !== "boolean") throw new Error("type");
        return value ? null : { ...scope };
      } catch (problem) {
        if ((problem as Error).message === "division") return null;
        throw problem;
      }
    }
    for (const value of domains[depth]) {
      scope[names[depth]] = value;
      const found = search(depth + 1);
      if (found) return found;
    }
    return null;
  };
  try {
    const found = search(0);
    if (found) return { kind: "counterexample", values: found };
  } catch {
    return { kind: "unchecked", reason: "The statement mixes truth values and numbers." };
  }
  const kinds = new Set(names.map((name) => types[name] ?? "int"));
  const ranges = [kinds.has("int") ? `integers from −3 to ${per - 4}` : null, kinds.has("nat") ? `naturals from 0 to ${per - 1}` : null, kinds.has("bool") ? "both truth values" : null].filter((entry): entry is string => entry !== null);
  return { kind: "holds", ranges, cases };
}

/* ---------- The block ---------- */

const strings = (value: unknown): string[] => (typeof value === "string" ? [value] : Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []);

export function parseVerification(content: string): Read<Verification> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const spec = body.value;
  const types: Verification["types"] = {};
  if (isRecord(spec.types ?? spec.vars))
    for (const [name, type] of Object.entries((spec.types ?? spec.vars) as Record<string, unknown>)) {
      const lower = String(type).toLowerCase();
      types[name] = lower === "nat" || lower === "natural" ? "nat" : lower === "bool" || lower === "boolean" ? "bool" : "int";
    }
  const list = spec.obligations === undefined ? [] : spec.obligations;
  if (!Array.isArray(list)) return failed('"obligations" is a list of {"name", "statement", "status"}.');
  if (list.length > verificationLimits.obligations) return failed(`Up to ${verificationLimits.obligations} obligations are shown.`);
  const obligations: Obligation[] = [];
  for (const [index, entry] of list.entries()) {
    if (!isRecord(entry) || typeof entry.statement !== "string") return failed(`Obligation ${index + 1} needs "statement".`);
    const status = entry.status === undefined || entry.status === "discharged" || entry.status === "proved" ? "discharged" : entry.status === "open" ? "open" : entry.status === "failed" || entry.status === "fails" ? "failed" : null;
    if (!status) return failed(`Obligation ${index + 1} has the status "${String(entry.status)}"; use "discharged", "open", or "failed".`);
    obligations.push({ name: text(entry.name) ?? `Obligation ${index + 1}`, statement: entry.statement.trim(), status, by: text(entry.by), spot: spotCheck(entry.statement, types) });
  }
  const invariants = strings(spec.invariants ?? spec.invariant);
  const program = Array.isArray(spec.program) ? strings(spec.program).join("\n") : text(spec.program);
  if (!text(spec.pre) && !text(spec.post) && invariants.length === 0 && obligations.length === 0) return failed('Give at least "pre", "post", "invariants", or "obligations".');
  return { ok: true, value: { title: text(spec.title), language: text(spec.language), program, pre: text(spec.pre), invariants, variant: text(spec.variant), post: text(spec.post), obligations, types } };
}
