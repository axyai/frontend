/* LOCAL FIXTURE. Eigennote evaluates calculations with mathjs (lib/science/evaluate.ts); this preview ships a small unit-aware evaluator of its own so the Calculate dialog can show the real shape of a result and of a dimensional error without adding a dependency. It handles numbers with SI-style units, the four example expressions, plain arithmetic, and the long constant names from Constants.ts. It is not a general computer algebra system. */

import { scientificConstants } from "@/lib/eigennote/Constants";

export type CalcSuccess = {
  ok: true;
  /* Result with its unit, six significant digits, trailing zeros trimmed: "29.43 N". */
  formatted: string;
  /* The same result as LaTeX for typesetting through Math. */
  latex: string;
  /* Unit alone, empty for a dimensionless result. */
  unit: string;
  value: number;
};

export type CalcFailure = {
  ok: false;
  error: string;
  /* True when the expression mixes incompatible units; the dialog names that as a different kind of mistake from a typo. */
  dimensional: boolean;
};

export type CalcResult = CalcSuccess | CalcFailure;

export const calcExamples = [
  "9.81 m/s^2 * 3 kg",
  "100 km/h to m/s",
  "electron_mass * speed_of_light^2 to MeV",
  "(2.5 mol) * gas_constant * 300 K",
];

/* Exponents of the seven base dimensions, in this order. */
const baseSymbols = ["kg", "m", "s", "A", "K", "mol", "cd"] as const;
type Dims = number[];
const none: Dims = [0, 0, 0, 0, 0, 0, 0];
const dims = (
  kg = 0,
  m = 0,
  s = 0,
  A = 0,
  K = 0,
  mol = 0,
  cd = 0,
): Dims => [kg, m, s, A, K, mol, cd];

type Quantity = { value: number; dims: Dims };

const derivedUnits: { symbol: string; dims: Dims }[] = [
  { symbol: "N", dims: dims(1, 1, -2) },
  { symbol: "J", dims: dims(1, 2, -2) },
  { symbol: "W", dims: dims(1, 2, -3) },
  { symbol: "Pa", dims: dims(1, -1, -2) },
  { symbol: "Hz", dims: dims(0, 0, -1) },
  { symbol: "C", dims: dims(0, 0, 1, 1) },
  { symbol: "V", dims: dims(1, 2, -3, -1) },
  { symbol: "F", dims: dims(-1, -2, 4, 2) },
  { symbol: "H", dims: dims(1, 2, -2, -2) },
];

const units: Record<string, Quantity> = {
  m: { value: 1, dims: dims(0, 1) },
  km: { value: 1000, dims: dims(0, 1) },
  cm: { value: 0.01, dims: dims(0, 1) },
  mm: { value: 0.001, dims: dims(0, 1) },
  um: { value: 1e-6, dims: dims(0, 1) },
  nm: { value: 1e-9, dims: dims(0, 1) },
  in: { value: 0.0254, dims: dims(0, 1) },
  ft: { value: 0.3048, dims: dims(0, 1) },
  mi: { value: 1609.344, dims: dims(0, 1) },
  L: { value: 1e-3, dims: dims(0, 3) },
  s: { value: 1, dims: dims(0, 0, 1) },
  ms: { value: 1e-3, dims: dims(0, 0, 1) },
  min: { value: 60, dims: dims(0, 0, 1) },
  h: { value: 3600, dims: dims(0, 0, 1) },
  hr: { value: 3600, dims: dims(0, 0, 1) },
  day: { value: 86400, dims: dims(0, 0, 1) },
  kg: { value: 1, dims: dims(1) },
  g: { value: 1e-3, dims: dims(1) },
  mg: { value: 1e-6, dims: dims(1) },
  t: { value: 1000, dims: dims(1) },
  N: { value: 1, dims: dims(1, 1, -2) },
  kN: { value: 1000, dims: dims(1, 1, -2) },
  J: { value: 1, dims: dims(1, 2, -2) },
  kJ: { value: 1000, dims: dims(1, 2, -2) },
  eV: { value: 1.602e-19, dims: dims(1, 2, -2) },
  keV: { value: 1.602e-16, dims: dims(1, 2, -2) },
  MeV: { value: 1.602e-13, dims: dims(1, 2, -2) },
  GeV: { value: 1.602e-10, dims: dims(1, 2, -2) },
  cal: { value: 4.184, dims: dims(1, 2, -2) },
  kcal: { value: 4184, dims: dims(1, 2, -2) },
  kWh: { value: 3.6e6, dims: dims(1, 2, -2) },
  W: { value: 1, dims: dims(1, 2, -3) },
  kW: { value: 1000, dims: dims(1, 2, -3) },
  Pa: { value: 1, dims: dims(1, -1, -2) },
  kPa: { value: 1000, dims: dims(1, -1, -2) },
  atm: { value: 101325, dims: dims(1, -1, -2) },
  bar: { value: 1e5, dims: dims(1, -1, -2) },
  Hz: { value: 1, dims: dims(0, 0, -1) },
  A: { value: 1, dims: dims(0, 0, 0, 1) },
  C: { value: 1, dims: dims(0, 0, 1, 1) },
  V: { value: 1, dims: dims(1, 2, -3, -1) },
  F: { value: 1, dims: dims(-1, -2, 4, 2) },
  H: { value: 1, dims: dims(1, 2, -2, -2) },
  K: { value: 1, dims: dims(0, 0, 0, 0, 1) },
  mol: { value: 1, dims: dims(0, 0, 0, 0, 0, 1) },
  cd: { value: 1, dims: dims(0, 0, 0, 0, 0, 0, 1) },
  rad: { value: 1, dims: none },
  deg: { value: Math.PI / 180, dims: none },
};

/* The unit each constant carries, in the evaluator's own notation rather than the drawer's typographic one. */
const constantUnits: Record<string, string> = {
  speed_of_light: "m/s",
  gravitational_constant: "N*m^2/kg^2",
  planck_constant: "J*s",
  reduced_planck: "J*s",
  standard_gravity: "m/s^2",
  elementary_charge: "C",
  vacuum_permittivity: "F/m",
  vacuum_permeability: "H/m",
  coulomb_constant: "N*m^2/C^2",
  faraday_constant: "C/mol",
  electron_mass: "kg",
  proton_mass: "kg",
  neutron_mass: "kg",
  atomic_mass_unit: "kg",
  avogadro_number: "1/mol",
  rydberg_constant: "1/m",
  fine_structure: "",
  bohr_radius: "m",
  boltzmann_constant: "J/K",
  gas_constant: "J/(mol*K)",
  stefan_boltzmann: "W/(m^2*K^4)",
  pi: "",
  euler_s_number: "",
  golden_ratio: "",
};

class CalcError extends Error {
  dimensional: boolean;
  constructor(message: string, dimensional = false) {
    super(message);
    this.dimensional = dimensional;
  }
}

const sameDims = (a: Dims, b: Dims) => a.every((exp, index) => exp === b[index]);
const isDimensionless = (q: Quantity) => q.dims.every((exp) => exp === 0);

function multiply(a: Quantity, b: Quantity): Quantity {
  return { value: a.value * b.value, dims: a.dims.map((exp, index) => exp + b.dims[index]) };
}

function divide(a: Quantity, b: Quantity): Quantity {
  if (b.value === 0) throw new CalcError("Division by zero");
  return { value: a.value / b.value, dims: a.dims.map((exp, index) => exp - b.dims[index]) };
}

function power(base: Quantity, exponent: Quantity): Quantity {
  if (!isDimensionless(exponent)) throw new CalcError("Exponent must be dimensionless");
  if (!isDimensionless(base) && !Number.isInteger(exponent.value))
    throw new CalcError("A unit can only be raised to an integer power");
  return {
    value: base.value ** exponent.value,
    dims: base.dims.map((exp) => exp * exponent.value),
  };
}

/* A readable unit for a set of dimensions: a derived symbol when one matches, otherwise the base symbols with their exponents, positives before a slash and negatives after it. */
function describe(q: Dims): string {
  if (q.every((exp) => exp === 0)) return "";
  const derived = derivedUnits.find((unit) => sameDims(unit.dims, q));
  if (derived) return derived.symbol;
  const part = (symbol: string, exp: number) =>
    exp === 1 ? symbol : `${symbol}^${exp}`;
  const positives = baseSymbols
    .map((symbol, index) => [symbol, q[index]] as const)
    .filter(([, exp]) => exp > 0)
    .map(([symbol, exp]) => part(symbol, exp));
  const negatives = baseSymbols
    .map((symbol, index) => [symbol, q[index]] as const)
    .filter(([, exp]) => exp < 0);
  if (positives.length === 0)
    return negatives.map(([symbol, exp]) => `${symbol}^${exp}`).join(" ");
  const denominator = negatives.map(([symbol, exp]) => part(symbol, -exp));
  if (denominator.length === 0) return positives.join(" ");
  return `${positives.join(" ")}/${denominator.length > 1 ? `(${denominator.join(" ")})` : denominator[0]}`;
}

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; name: string }
  | { type: "op"; value: string }
  | { type: "to" }
  | { type: "end" };

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    const number = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(source.slice(index));
    if (number) {
      tokens.push({ type: "number", value: Number(number[0]) });
      index += number[0].length;
      continue;
    }
    const ident = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(index));
    if (ident) {
      if (ident[0] === "to") tokens.push({ type: "to" });
      else tokens.push({ type: "ident", name: ident[0] });
      index += ident[0].length;
      continue;
    }
    if ("+-*/^()".includes(char)) {
      tokens.push({ type: "op", value: char });
      index += 1;
      continue;
    }
    if (char === "·" || char === "×") {
      tokens.push({ type: "op", value: "*" });
      index += 1;
      continue;
    }
    throw new CalcError(`Unexpected character "${char}"`);
  }
  tokens.push({ type: "end" });
  return tokens;
}

class Parser {
  private position = 0;
  constructor(
    private tokens: Token[],
    private unitsOnly = false,
  ) {}

  peek(): Token {
    return this.tokens[this.position];
  }

  next(): Token {
    const token = this.tokens[this.position];
    this.position += 1;
    return token;
  }

  atEnd() {
    return this.peek().type === "end";
  }

  expression(): Quantity {
    let left = this.term();
    for (;;) {
      const token = this.peek();
      if (token.type !== "op" || (token.value !== "+" && token.value !== "-")) return left;
      this.next();
      const right = this.term();
      if (!sameDims(left.dims, right.dims))
        throw new CalcError(
          `Cannot ${token.value === "+" ? "add" : "subtract"} ${describe(left.dims) || "a plain number"} and ${describe(right.dims) || "a plain number"}`,
          true,
        );
      left = {
        value: token.value === "+" ? left.value + right.value : left.value - right.value,
        dims: left.dims,
      };
    }
  }

  term(): Quantity {
    let left = this.factor();
    for (;;) {
      const token = this.peek();
      if (token.type === "op" && (token.value === "*" || token.value === "/")) {
        this.next();
        const right = this.factor();
        left = token.value === "*" ? multiply(left, right) : divide(left, right);
        continue;
      }
      /* Juxtaposition multiplies: "9.81 m", "3 kg", "2 (x)". */
      if (
        token.type === "number" ||
        token.type === "ident" ||
        (token.type === "op" && token.value === "(")
      ) {
        left = multiply(left, this.factor());
        continue;
      }
      return left;
    }
  }

  factor(): Quantity {
    const base = this.unary();
    const token = this.peek();
    if (token.type === "op" && token.value === "^") {
      this.next();
      return power(base, this.unary());
    }
    return base;
  }

  unary(): Quantity {
    const token = this.peek();
    if (token.type === "op" && token.value === "-") {
      this.next();
      const operand = this.unary();
      return { value: -operand.value, dims: operand.dims };
    }
    if (token.type === "op" && token.value === "+") {
      this.next();
      return this.unary();
    }
    return this.primary();
  }

  primary(): Quantity {
    const token = this.next();
    if (token.type === "number") return { value: token.value, dims: none };
    if (token.type === "ident") return this.resolve(token.name);
    if (token.type === "op" && token.value === "(") {
      const inner = this.expression();
      const close = this.next();
      if (close.type !== "op" || close.value !== ")") throw new CalcError("Missing closing parenthesis");
      return inner;
    }
    if (token.type === "end") throw new CalcError("Unexpected end of expression");
    if (token.type === "to") throw new CalcError('"to" needs a unit after it');
    throw new CalcError(`Unexpected "${token.value}"`);
  }

  resolve(name: string): Quantity {
    if (!this.unitsOnly) {
      const constant = scientificConstants.find((entry) => entry.id === name);
      if (constant) {
        const unit = parseUnit(constantUnits[constant.id] ?? "");
        return { value: constant.value * unit.value, dims: unit.dims };
      }
    }
    const unit = units[name];
    if (unit) return unit;
    throw new CalcError(`Unknown symbol "${name}"`);
  }
}

function parseUnit(text: string): Quantity {
  if (!text.trim()) return { value: 1, dims: none };
  const parser = new Parser(tokenize(text), true);
  const unit = parser.term();
  if (!parser.atEnd()) throw new CalcError(`Cannot read unit "${text}"`);
  return unit;
}

/* Six significant digits, trailing zeros trimmed; large and small magnitudes fall back to exponent form. */
export function formatCalcNumber(value: number): string {
  if (value === 0) return "0";
  if (!Number.isFinite(value)) return String(value);
  return Number(value.toPrecision(6)).toString();
}

function numberToTex(text: string): string {
  const match = /^(-?[\d.]+)e([+-]?\d+)$/i.exec(text);
  if (!match) return text;
  return `${match[1]} \\times 10^{${Number(match[2])}}`;
}

function unitToTex(unit: string): string {
  return `\\mathrm{${unit.replace(/\*/g, "\\cdot ").replace(/\^(-?\d+)/g, "^{$1}")}}`;
}

export function evaluateCalc(expression: string): CalcResult {
  const source = expression.trim();
  if (!source) return { ok: false, error: "Nothing to evaluate", dimensional: false };
  try {
    const parser = new Parser(tokenize(source));
    let result = parser.expression();
    let unit = describe(result.dims);
    if (parser.peek().type === "to") {
      parser.next();
      const split = [...source.matchAll(/\bto\b/g)].at(-1)?.index ?? -2;
      const targetText = source.slice(split + 2).trim();
      const target = parser.term();
      if (!sameDims(target.dims, result.dims))
        throw new CalcError(`Cannot convert ${describe(result.dims) || "a plain number"} to ${targetText}`, true);
      result = { value: result.value / target.value, dims: result.dims };
      unit = targetText;
    }
    if (!parser.atEnd()) {
      const token = parser.peek();
      throw new CalcError(
        token.type === "op" ? `Unexpected "${token.value}"` : "Unexpected input after the expression",
      );
    }
    if (!Number.isFinite(result.value)) throw new CalcError("That expression does not produce a value");
    const number = formatCalcNumber(result.value);
    return {
      ok: true,
      formatted: unit ? `${number} ${unit}` : number,
      latex: unit ? `${numberToTex(number)}\\ ${unitToTex(unit)}` : numberToTex(number),
      unit,
      value: result.value,
    };
  } catch (error) {
    if (error instanceof CalcError)
      return { ok: false, error: error.message, dimensional: error.dimensional };
    return { ok: false, error: "That expression could not be read", dimensional: false };
  }
}
