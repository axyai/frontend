/* A safe evaluator for the plain formulas artifacts carry (plots, quantum angles, readouts), written the way code writes them: numbers with exponents (6.626e-34), names, + - * / % and ^ or ** for powers, unary minus, brackets, and calls. Nothing is ever passed to eval or Function: the text is parsed into a tree and compiled to closures over named slots. `-x^2` is -(x^2), powers group to the right, and a number written straight before a name or a bracket multiplies it (2pi, 3(x+1)). `log` is the natural logarithm, as in code; `log10` and `log2` are named. */

export type Scope = Readonly<Record<string, number>>;

type Node =
  | { t: "num"; v: number }
  | { t: "name"; name: string }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "%" | "^"; a: Node; b: Node }
  | { t: "call"; name: string; args: Node[] };

type Token = { k: "num" | "name" | "op" | "open" | "close" | "comma"; v: string; at: number };

const unary: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  asinh: Math.asinh,
  acosh: Math.acosh,
  atanh: Math.atanh,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
};

const binary: Record<string, (x: number, y: number) => number> = {
  atan2: Math.atan2,
  pow: Math.pow,
  hypot: Math.hypot,
  min: Math.min,
  max: Math.max,
};

const constants: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };

export class FormulaError extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(message);
    this.name = "FormulaError";
  }
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) {
      i += 1;
      continue;
    }
    const number = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(source.slice(i));
    if (number) {
      tokens.push({ k: "num", v: number[0], at: i });
      i += number[0].length;
      continue;
    }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i));
    if (name) {
      tokens.push({ k: "name", v: name[0], at: i });
      i += name[0].length;
      continue;
    }
    if (source.startsWith("**", i)) {
      tokens.push({ k: "op", v: "^", at: i });
      i += 2;
      continue;
    }
    if ("+-*/%^".includes(c)) tokens.push({ k: "op", v: c, at: i });
    else if (c === "(" || c === "[") tokens.push({ k: "open", v: c, at: i });
    else if (c === ")" || c === "]") tokens.push({ k: "close", v: c, at: i });
    else if (c === ",") tokens.push({ k: "comma", v: c, at: i });
    else if (c === "·" || c === "×") tokens.push({ k: "op", v: "*", at: i });
    else if (c === "−") tokens.push({ k: "op", v: "-", at: i });
    else if (c === "π") tokens.push({ k: "name", v: "pi", at: i });
    else throw new FormulaError(`"${c}" cannot be part of a formula.`, i);
    i += 1;
  }
  return tokens;
}

function parse(source: string): Node {
  const tokens = tokenize(source);
  let index = 0;
  const peek = () => tokens[index];
  const fail = (message: string, at = peek()?.at ?? source.length): never => {
    throw new FormulaError(message, at);
  };
  const expression = (): Node => {
    let left = term();
    for (let t = peek(); t && t.k === "op" && (t.v === "+" || t.v === "-"); t = peek()) {
      index += 1;
      left = { t: "bin", op: t.v as "+" | "-", a: left, b: term() };
    }
    return left;
  };
  const term = (): Node => {
    let left = signed();
    for (;;) {
      const t = peek();
      if (t && t.k === "op" && (t.v === "*" || t.v === "/" || t.v === "%")) {
        index += 1;
        left = { t: "bin", op: t.v as "*" | "/" | "%", a: left, b: signed() };
      } else return left;
    }
  };
  const signed = (): Node => {
    const t = peek();
    if (t && t.k === "op" && (t.v === "-" || t.v === "+")) {
      index += 1;
      const inner = signed();
      return t.v === "-" ? { t: "neg", a: inner } : inner;
    }
    return power();
  };
  const power = (): Node => {
    const base = juxtaposed();
    const t = peek();
    if (t && t.k === "op" && t.v === "^") {
      index += 1;
      return { t: "bin", op: "^", a: base, b: signed() };
    }
    return base;
  };
  /* A number written straight before a name or a bracket multiplies it: 2pi, 4(x - 1). */
  const juxtaposed = (): Node => {
    const first = primary();
    const next = peek();
    if (first.t === "num" && next && (next.k === "name" || next.k === "open") && tokens[index - 1].k === "num") return { t: "bin", op: "*", a: first, b: power() };
    return first;
  };
  const primary = (): Node => {
    const t = peek();
    if (!t) return fail("The formula ends where a value should be.");
    index += 1;
    if (t.k === "num") return { t: "num", v: Number(t.v) };
    if (t.k === "open") {
      const inner = expression();
      if (peek()?.k !== "close") return fail("A bracket is not closed.", t.at);
      index += 1;
      return inner;
    }
    if (t.k === "name") {
      if (peek()?.k === "open") {
        const name = t.v;
        if (!(name in unary) && !(name in binary)) return fail(`"${name}" is not a function this reader knows.`, t.at);
        index += 1;
        const args: Node[] = [];
        if (peek()?.k !== "close") {
          args.push(expression());
          while (peek()?.k === "comma") {
            index += 1;
            args.push(expression());
          }
        }
        if (peek()?.k !== "close") return fail(`The call to ${name} is not closed.`, t.at);
        index += 1;
        const wanted = name in unary ? 1 : name === "min" || name === "max" || name === "hypot" ? -1 : 2;
        if (wanted > 0 && args.length !== wanted) return fail(`${name} takes ${wanted === 1 ? "one value" : "two values"}.`, t.at);
        if (args.length === 0) return fail(`${name} needs a value.`, t.at);
        return { t: "call", name, args };
      }
      return { t: "name", name: t.v };
    }
    if (t.k === "close") return fail("A bracket closes that was never opened.", t.at);
    return fail(`"${t.v}" needs a value before it.`, t.at);
  };
  if (tokens.length === 0) throw new FormulaError("The formula is empty.", 0);
  const tree = expression();
  const rest = peek();
  if (rest) fail(rest.k === "close" ? "A bracket closes that was never opened." : `"${rest.v}" needs an operator before it.`, rest.at);
  return tree;
}

/* The names a formula reads, so a host can say which one is missing. */
function namesOf(node: Node, into = new Set<string>()): Set<string> {
  if (node.t === "name") into.add(node.name);
  else if (node.t === "neg") namesOf(node.a, into);
  else if (node.t === "bin") {
    namesOf(node.a, into);
    namesOf(node.b, into);
  } else if (node.t === "call") node.args.forEach((arg) => namesOf(arg, into));
  return into;
}

type Compiled = (slots: Float64Array) => number;

function build(node: Node, slot: (name: string) => number | { value: number }): Compiled {
  switch (node.t) {
    case "num": {
      const v = node.v;
      return () => v;
    }
    case "name": {
      const found = slot(node.name);
      if (typeof found === "number") return (slots) => slots[found];
      const v = found.value;
      return () => v;
    }
    case "neg": {
      const a = build(node.a, slot);
      return (s) => -a(s);
    }
    case "call": {
      const args = node.args.map((arg) => build(arg, slot));
      if (node.name in unary) {
        const f = unary[node.name];
        const a = args[0];
        return (s) => f(a(s));
      }
      const f = binary[node.name];
      if (args.length === 2) {
        const [a, b] = args;
        return (s) => f(a(s), b(s));
      }
      const many = f as (...values: number[]) => number;
      return (s) => many(...args.map((arg) => arg(s)));
    }
    case "bin": {
      const a = build(node.a, slot);
      const b = build(node.b, slot);
      switch (node.op) {
        case "+":
          return (s) => a(s) + b(s);
        case "-":
          return (s) => a(s) - b(s);
        case "*":
          return (s) => a(s) * b(s);
        case "/":
          return (s) => a(s) / b(s);
        case "%":
          return (s) => a(s) % b(s);
        default:
          return (s) => Math.pow(a(s), b(s));
      }
    }
  }
}

export type CompiledFormula = {
  /* Evaluates with the variables in the order they were declared. */
  (...values: number[]): number;
  names: readonly string[];
};

/* Compiles a formula over `variables` (read per call, in order) and `scope` (fixed constants). Throws a FormulaError with one sentence for anything it cannot read, including a name that is neither a variable, a constant of the scope, nor pi, e, or tau. */
export function compileFormula(source: string, variables: readonly string[] = [], scope: Scope = {}): CompiledFormula {
  const tree = parse(source);
  for (const name of namesOf(tree)) {
    if (!variables.includes(name) && !Object.hasOwn(scope, name) && !Object.hasOwn(constants, name)) {
      const hint = variables.length ? ` Use ${variables.join(" or ")}, or define it under constants.` : " Define it under constants.";
      throw new FormulaError(`"${name}" is not defined.${hint}`, 0);
    }
  }
  const run = build(tree, (name) => {
    const at = variables.indexOf(name);
    if (at >= 0) return at;
    return { value: Object.hasOwn(scope, name) ? scope[name] : constants[name] };
  });
  const slots = new Float64Array(Math.max(1, variables.length));
  const compiled = ((...values: number[]) => {
    for (let n = 0; n < variables.length; n += 1) slots[n] = values[n];
    return run(slots);
  }) as CompiledFormula;
  compiled.names = variables;
  return compiled;
}

/* A constant formula's value, or a FormulaError. */
export function evaluateFormula(source: string, scope: Scope = {}): number {
  return compileFormula(source, [], scope)();
}

/* Constants given as numbers or as formulas over the ones before them, in order, as a JSON object lists them. */
export function readConstants(entries: Record<string, unknown>): { scope: Record<string, number>; error?: string } {
  const scope: Record<string, number> = {};
  for (const [name, raw] of Object.entries(entries)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return { scope, error: `The constant name "${name}" is not a plain name.` };
    if (typeof raw === "number") scope[name] = raw;
    else if (typeof raw === "string") {
      try {
        scope[name] = evaluateFormula(raw, scope);
      } catch (problem) {
        return { scope, error: `The constant ${name} could not be read: ${(problem as Error).message}` };
      }
    } else return { scope, error: `The constant ${name} is neither a number nor a formula.` };
    if (!Number.isFinite(scope[name])) return { scope, error: `The constant ${name} is not a finite number.` };
  }
  return { scope };
}

const GREEK = new Set(["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda", "mu", "nu", "xi", "pi", "rho", "sigma", "tau", "upsilon", "phi", "chi", "psi", "omega", "Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Phi", "Psi", "Omega"]);
const TEX_CALLS: Record<string, string> = { sin: "\\sin", cos: "\\cos", tan: "\\tan", asin: "\\arcsin", acos: "\\arccos", atan: "\\arctan", sinh: "\\sinh", cosh: "\\cosh", tanh: "\\tanh", asinh: "\\operatorname{arsinh}", acosh: "\\operatorname{arcosh}", atanh: "\\operatorname{artanh}", ln: "\\ln", log: "\\ln", log10: "\\log_{10}", log2: "\\log_{2}", sign: "\\operatorname{sgn}", round: "\\operatorname{round}", min: "\\min", max: "\\max", atan2: "\\operatorname{atan2}", hypot: "\\operatorname{hypot}" };

/* A name as mathematics writes it: Greek letters by name, a trailing index as a subscript (a_1, x2), and longer names upright. */
export function nameTex(name: string): string {
  const indexed = /^([A-Za-z]+)_?(\d+)$/.exec(name) ?? /^([A-Za-z]+)_([A-Za-z0-9]+)$/.exec(name);
  if (indexed) return `${nameTex(indexed[1])}_{${indexed[2]}}`;
  if (GREEK.has(name)) return `\\${name}`;
  return name.length === 1 ? name : `\\mathrm{${name}}`;
}

function numberTex(value: number): string {
  const text = String(value);
  const exponent = /^(-?[\d.]+)e([+-]?\d+)$/.exec(text);
  return exponent ? `${exponent[1]} \\times 10^{${Number(exponent[2])}}` : text;
}

const sum = (node: Node) => node.t === "bin" && (node.op === "+" || node.op === "-");
const wrap = (tex: string) => `\\left(${tex}\\right)`;

function texOf(node: Node): string {
  switch (node.t) {
    case "num":
      return numberTex(node.v);
    case "name":
      return nameTex(node.name);
    case "neg":
      return `-${sum(node.a) ? wrap(texOf(node.a)) : texOf(node.a)}`;
    case "call": {
      const args = node.args.map(texOf);
      if (node.name === "sqrt") return `\\sqrt{${args[0]}}`;
      if (node.name === "cbrt") return `\\sqrt[3]{${args[0]}}`;
      if (node.name === "abs") return `\\left|${args[0]}\\right|`;
      if (node.name === "floor") return `\\left\\lfloor ${args[0]}\\right\\rfloor`;
      if (node.name === "ceil") return `\\left\\lceil ${args[0]}\\right\\rceil`;
      if (node.name === "exp") return `e^{${args[0]}}`;
      if (node.name === "pow") return `${texOf({ t: "bin", op: "^", a: node.args[0], b: node.args[1] })}`;
      return `${TEX_CALLS[node.name] ?? `\\operatorname{${node.name}}`}${wrap(args.join(", "))}`;
    }
    case "bin": {
      const { op, a, b } = node;
      if (op === "/") return `\\frac{${texOf(a)}}{${texOf(b)}}`;
      if (op === "^") {
        const base = a.t === "bin" || a.t === "neg" || (a.t === "num" && a.v < 0) ? wrap(texOf(a)) : texOf(a);
        return `{${base}}^{${texOf(b)}}`;
      }
      if (op === "+" || op === "-") {
        const right = (op === "-" && sum(b)) || b.t === "neg" ? wrap(texOf(b)) : texOf(b);
        return `${texOf(a)} ${op} ${right}`;
      }
      if (op === "%") return `${sum(a) ? wrap(texOf(a)) : texOf(a)} \\bmod ${sum(b) ? wrap(texOf(b)) : texOf(b)}`;
      const left = sum(a) ? wrap(texOf(a)) : texOf(a);
      const right = sum(b) || b.t === "neg" ? wrap(texOf(b)) : texOf(b);
      /* A product is written side by side (2x, a sin(x)) unless two numbers would run together. */
      const touching = b.t === "num" || (b.t === "bin" && b.op === "^" && b.a.t === "num") || (b.t === "bin" && (b.op === "*" || b.op === "/") && b.a.t === "num");
      return touching ? `${left} \\cdot ${right}` : `${left} ${right}`;
    }
  }
}

/* A formula typeset as LaTeX, for showing it while it is not being edited. Throws a FormulaError when the text cannot be read. */
export function formulaTex(source: string): string {
  return texOf(parse(source));
}
