/* A small expression engine for the graph artifact and the Graph panel: the subset of Desmos-style LaTeX that draws curves y = f(x). Numbers, x, pi, e, + - * / ^, implicit multiplication (2x, x(x+1)), parentheses and \left \right, | | for absolute value, \frac, \sqrt, \cdot, and the functions sin cos tan asin acos atan sinh cosh tanh ln log exp abs floor ceil round sign (with or without a backslash). A one-letter function definition in its own variable (f(x) = ..., p(s) = ...) draws as a curve in that variable, as Desmos draws it, and a constant defined on its own line (a = 1, which Desmos turns into a slider) is read into the other lines through `graphScope`; the definition itself is not drawn. Anything else (implicit curves, inequalities, polar, lists) is reported as not plotted, with a short `why`, rather than guessed at. */

type Node =
  | { t: "num"; v: number }
  | { t: "x" }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  | { t: "fn"; name: string; a: Node }
  | { t: "root"; n: Node; a: Node };

type Token = { k: "num" | "id" | "cmd" | "op" | "open" | "close" | "lbrace" | "rbrace" | "bar" | "comma"; v: string };

const functions: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  abs: Math.abs,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  sqrt: Math.sqrt,
};

function tokenize(source: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) i += 1;
    else if (/[0-9.]/.test(c)) {
      const m = source.slice(i).match(/^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\./i);
      if (!m) return null;
      tokens.push({ k: "num", v: m[0] });
      i += m[0].length;
    } else if (c === "\\") {
      const m = source.slice(i + 1).match(/^[a-zA-Z]+/);
      if (m) {
        tokens.push({ k: "cmd", v: m[0] });
        i += 1 + m[0].length;
      } else {
        i += 2;
      }
    } else if (/[a-zA-Z]/.test(c)) {
      const m = source.slice(i).match(/^[a-zA-Z]+/)![0];
      const known = [...Object.keys(functions), "pi", "tau"].sort((p, q) => q.length - p.length).find((name) => m.startsWith(name));
      if (known) {
        tokens.push({ k: "id", v: known });
        i += known.length;
      } else {
        tokens.push({ k: "id", v: c });
        i += 1;
      }
    } else if ("+-*/^".includes(c)) {
      tokens.push({ k: "op", v: c });
      i += 1;
    } else if (c === "(") {
      tokens.push({ k: "open", v: c });
      i += 1;
    } else if (c === ")") {
      tokens.push({ k: "close", v: c });
      i += 1;
    } else if (c === "{") {
      tokens.push({ k: "lbrace", v: c });
      i += 1;
    } else if (c === "}") {
      tokens.push({ k: "rbrace", v: c });
      i += 1;
    } else if (c === "|") {
      tokens.push({ k: "bar", v: c });
      i += 1;
    } else if (c === ",") {
      tokens.push({ k: "comma", v: c });
      i += 1;
    } else return null;
  }
  return tokens;
}

class Parser {
  private at = 0;
  constructor(
    private tokens: Token[],
    /* Constants the other lines define (a = 1). */
    private scope: GraphScope = {},
    /* The letter that stands for the plotted variable; empty for a constant, which may not use one. */
    private variable = "x",
  ) {}
  private peek() {
    return this.tokens[this.at];
  }
  private take() {
    return this.tokens[this.at++];
  }
  done() {
    return this.at >= this.tokens.length;
  }
  private fail(): never {
    throw new Error("unsupported");
  }
  expression(): Node {
    let left = this.term();
    for (let t = this.peek(); t && t.k === "op" && (t.v === "+" || t.v === "-"); t = this.peek()) {
      this.take();
      left = { t: "bin", op: t.v as "+" | "-", a: left, b: this.term() };
    }
    return left;
  }
  private startsFactor(t: Token | undefined) {
    if (!t) return false;
    if (t.k === "num" || t.k === "id" || t.k === "open" || t.k === "lbrace") return true;
    if (t.k === "cmd") return !["cdot", "times", "div", "right", "le", "ge", "leq", "geq", "left"].includes(t.v) || t.v === "left";
    return false;
  }
  private term(): Node {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (t && t.k === "op" && (t.v === "*" || t.v === "/")) {
        this.take();
        left = { t: "bin", op: t.v as "*" | "/", a: left, b: this.unary() };
      } else if (t && t.k === "cmd" && (t.v === "cdot" || t.v === "times")) {
        this.take();
        left = { t: "bin", op: "*", a: left, b: this.unary() };
      } else if (t && t.k === "cmd" && t.v === "div") {
        this.take();
        left = { t: "bin", op: "/", a: left, b: this.unary() };
      } else if (this.startsFactor(t)) {
        left = { t: "bin", op: "*", a: left, b: this.power() };
      } else return left;
    }
  }
  private unary(): Node {
    const t = this.peek();
    if (t && t.k === "op" && (t.v === "-" || t.v === "+")) {
      this.take();
      const inner = this.unary();
      return t.v === "-" ? { t: "neg", a: inner } : inner;
    }
    return this.power();
  }
  private power(): Node {
    const base = this.atom();
    const t = this.peek();
    if (t && t.k === "op" && t.v === "^") {
      this.take();
      const next = this.peek();
      if (next && next.k === "op" && next.v === "-") {
        this.take();
        return { t: "bin", op: "^", a: base, b: { t: "neg", a: this.atom() } };
      }
      return { t: "bin", op: "^", a: base, b: this.atom() };
    }
    return base;
  }
  private group(): Node {
    const open = this.take();
    if (!open) this.fail();
    const inner = this.expression();
    const close = this.take();
    if (!close) this.fail();
    return inner;
  }
  private atom(): Node {
    const t = this.take();
    if (!t) this.fail();
    if (t.k === "num") return { t: "num", v: Number(t.v) };
    if (t.k === "open") {
      this.at -= 1;
      return this.group();
    }
    if (t.k === "lbrace") {
      this.at -= 1;
      return this.group();
    }
    if (t.k === "bar") {
      const inner = this.expression();
      const close = this.take();
      if (!close || close.k !== "bar") this.fail();
      return { t: "fn", name: "abs", a: inner };
    }
    if (t.k === "id") {
      if (t.v === this.variable) return { t: "x" };
      if (t.v === "pi") return { t: "num", v: Math.PI };
      if (t.v === "tau") return { t: "num", v: Math.PI * 2 };
      if (t.v === "e") return { t: "num", v: Math.E };
      if (functions[t.v]) return { t: "fn", name: t.v, a: this.argument() };
      const constant = Object.hasOwn(this.scope, t.v) ? this.scope[t.v] : undefined;
      if (constant !== undefined) return { t: "num", v: constant };
      this.fail();
    }
    if (t.k === "cmd") {
      if (t.v === "left") {
        const open = this.take();
        if (open?.k === "bar") {
          const inner = this.expression();
          this.take();
          this.take();
          return { t: "fn", name: "abs", a: inner };
        }
        const inner = this.expression();
        this.take();
        this.take();
        return inner;
      }
      if (t.v === "pi") return { t: "num", v: Math.PI };
      if (t.v === "tau") return { t: "num", v: Math.PI * 2 };
      if (t.v === "frac") {
        const a = this.group();
        const b = this.group();
        return { t: "bin", op: "/", a, b };
      }
      if (t.v === "sqrt") {
        const next = this.peek();
        if (next && next.k === "bar") this.fail();
        if (next && next.k === "id" && next.v === "[") this.fail();
        return { t: "fn", name: "sqrt", a: this.atom() };
      }
      if (functions[t.v]) return { t: "fn", name: t.v, a: this.argument() };
    }
    return this.fail();
  }
  /* A function's argument: a parenthesized expression, or the next factor (sin x, sin 2x reads as sin(2x)). */
  private argument(): Node {
    const t = this.peek();
    if (t && (t.k === "open" || (t.k === "cmd" && t.v === "left"))) return this.atom();
    let left = this.power();
    while (this.peek() && (this.peek()!.k === "num" || (this.peek()!.k === "id" && this.peek()!.v === this.variable))) left = { t: "bin", op: "*", a: left, b: this.power() };
    return left;
  }
}

function build(node: Node): (x: number) => number {
  switch (node.t) {
    case "num": {
      const v = node.v;
      return () => v;
    }
    case "x":
      return (x) => x;
    case "neg": {
      const a = build(node.a);
      return (x) => -a(x);
    }
    case "fn": {
      const f = functions[node.name];
      const a = build(node.a);
      return (x) => f(a(x));
    }
    case "root": {
      const a = build(node.a);
      const n = build(node.n);
      return (x) => Math.pow(a(x), 1 / n(x));
    }
    case "bin": {
      const a = build(node.a);
      const b = build(node.b);
      switch (node.op) {
        case "+":
          return (x) => a(x) + b(x);
        case "-":
          return (x) => a(x) - b(x);
        case "*":
          return (x) => a(x) * b(x);
        case "/":
          return (x) => a(x) / b(x);
        default:
          return (x) => {
            const base = a(x);
            const power = b(x);
            /* Odd roots of negatives, as Desmos draws x^(1/3). */
            if (base < 0 && Number.isFinite(power) && Math.abs(power) < 1 && power !== 0) {
              const inverse = 1 / power;
              if (Math.abs(inverse - Math.round(inverse)) < 1e-9 && Math.round(inverse) % 2 !== 0) return -Math.pow(-base, power);
            }
            return Math.pow(base, power);
          };
      }
    }
  }
}

/* Why a line is not drawn, in a word, for the Graph panel's "Not plotted: slider" line. */
export type GraphNotPlotted = "inequality" | "implicit" | "polar" | "slider" | "list" | "empty" | "unrecognized";

export type GraphCurve =
  | { kind: "curve"; evaluate: (x: number) => number }
  | { kind: "vertical"; x: number }
  | { kind: "point"; x: number; y: number }
  | { kind: "unsupported"; reason: string; why: GraphNotPlotted };

/* Constants by letter, as `graphScope` reads them from the lines that define them. */
export type GraphScope = Readonly<Record<string, number>>;

const notPlotted = (why: GraphNotPlotted, reason: string): GraphCurve => ({ kind: "unsupported", reason, why });

/* A letter a line may define as a constant: anything but x and y, r (polar), and e. */
const isParameter = (name: string) => /^[a-zA-Z]$/.test(name) && !"xyre".includes(name);

function compile(source: string, scope: GraphScope = {}, variable = "x"): ((x: number) => number) | null {
  const tokens = tokenize(source);
  if (!tokens || tokens.length === 0) return null;
  try {
    const parser = new Parser(tokens, scope, variable);
    const tree = parser.expression();
    if (!parser.done()) return null;
    return build(tree);
  } catch {
    return null;
  }
}

/* The constants a set of lines defines (a = 1, b = \frac{a}{2}), in any order, as Desmos reads its sliders and constants; a definition that cannot be worked out is left out. */
export function graphScope(lines: readonly string[]): GraphScope {
  const definitions = lines.flatMap((line) => {
    const match = line.trim().match(/^([a-zA-Z])\s*=\s*([^=]+)$/);
    return match && isParameter(match[1]) ? [{ name: match[1], source: match[2] }] : [];
  });
  const scope: Record<string, number> = {};
  /* Two passes, so a constant may use one defined below it. */
  for (let pass = 0; pass < 2; pass += 1)
    for (const { name, source } of definitions) {
      const value = compile(source, scope, "")?.(0);
      if (value !== undefined && Number.isFinite(value)) scope[name] = value;
    }
  return scope;
}

/* One Desmos expression line to something drawable, reading the constants in `scope`. */
export function parseGraphLine(latex: string, scope: GraphScope = {}): GraphCurve {
  const source = latex.trim();
  if (!source) return notPlotted("empty", "Nothing to plot");
  if (/[<>]|\\le|\\ge|\\ne|\\lt|\\gt/.test(source)) return notPlotted("inequality", "Inequalities are not plotted");
  if (/(?:^|=)\s*(?:\\left)?\[/.test(source)) return notPlotted("list", "Lists are not plotted");
  if (/\\theta/.test(source) || /^r\s*=/.test(source)) return notPlotted("polar", "Polar curves are not plotted");
  const point = source.match(/^\(\s*([^,()]+)\s*,\s*([^,()]+)\s*\)$/);
  if (point) {
    const px = compile(point[1], scope, "");
    const py = compile(point[2], scope, "");
    if (px && py) return { kind: "point", x: px(0), y: py(0) };
  }
  const sides = source.split("=");
  if (sides.length > 2) return notPlotted("unrecognized", "Only one equals sign is read");
  if (sides.length === 2) {
    const left = sides[0].trim();
    const right = sides[1].trim();
    /* y = f(x), or a function defined in its own letter (f(x), p(s)), drawn against that letter. */
    const defined = left.match(/^([a-zA-Z])\(([a-zA-Z])\)$/);
    const variable = left === "y" ? "x" : defined && defined[2] !== "y" && defined[2] !== "e" ? defined[2] : null;
    if (variable) {
      if (/y/.test(right)) return notPlotted("implicit", "Implicit curves are not plotted");
      const evaluate = compile(right, scope, variable);
      return evaluate ? { kind: "curve", evaluate } : notPlotted("unrecognized", "Expression not recognized");
    }
    if (left === "x") {
      if (/y/.test(right)) return notPlotted("implicit", "Implicit curves are not plotted");
      const value = compile(right, scope, "");
      if (value) return { kind: "vertical", x: value(0) };
    }
    if (isParameter(left)) return notPlotted("slider", "Sliders are not plotted");
    if (/y/.test(source)) return notPlotted("implicit", "Implicit curves are not plotted");
    return notPlotted("unrecognized", "Only y = f(x) and x = c are plotted");
  }
  if (/y/.test(source)) return notPlotted("implicit", "Implicit curves are not plotted");
  const evaluate = compile(source, scope);
  return evaluate ? { kind: "curve", evaluate } : notPlotted("unrecognized", "Expression not recognized");
}

/* Every line of a graph, each reading the constants the others define. */
export function parseGraphLines(lines: readonly string[]): GraphCurve[] {
  const scope = graphScope(lines);
  return lines.map((line) => parseGraphLine(line, scope));
}

export type Viewport = { xmin: number; xmax: number; ymin: number; ymax: number };

/* A "nice" tick step for a span: 1, 2, or 5 times a power of ten giving about `count` ticks. */
export function tickStep(span: number, count = 8) {
  const raw = span / count;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const unit = raw / power;
  return (unit < 1.5 ? 1 : unit < 3.5 ? 2 : unit < 7.5 ? 5 : 10) * power;
}

/* The SVG path data for a curve over a viewport in a width by height box, broken where the function is undefined or jumps across the view. */
export function curvePath(evaluate: (x: number) => number, view: Viewport, width: number, height: number) {
  const samples = Math.min(1200, Math.max(120, Math.round(width * 1.5)));
  const spanY = view.ymax - view.ymin;
  const toX = (x: number) => ((x - view.xmin) / (view.xmax - view.xmin)) * width;
  const toY = (y: number) => height - ((y - view.ymin) / spanY) * height;
  let path = "";
  let last: number | null = null;
  for (let n = 0; n <= samples; n += 1) {
    const x = view.xmin + ((view.xmax - view.xmin) * n) / samples;
    const y = evaluate(x);
    if (!Number.isFinite(y) || Math.abs(y) > 1e6) {
      last = null;
      continue;
    }
    if (last !== null && Math.abs(y - last) > spanY * 1.5) {
      path += `M${toX(x).toFixed(1)} ${toY(y).toFixed(1)}`;
    } else {
      path += `${last === null ? "M" : "L"}${toX(x).toFixed(1)} ${toY(y).toFixed(1)}`;
    }
    last = y;
  }
  return path;
}
