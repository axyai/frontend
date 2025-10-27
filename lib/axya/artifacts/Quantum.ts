import { evaluateFormula } from "./Formula";
import { failed, type Read } from "./Json";

/* The quantum circuit artifact: a circuit read from OpenQASM 2 or 3 (the subset circuits are written in: registers, the standard gates, and measurement) or from the same statements one per line without semicolons and with qubits written q0, q1; laid out in columns; and simulated exactly here as a state vector of complex amplitudes. Qubit 0 is the leftmost bit of a ket, |q0 q1 ... q(n-1)>. Measurement is read at the end of the circuit only: a gate on a qubit after it is measured is refused for simulation with a sentence, though the circuit is still drawn. No React. */

export const quantumLimits = { qubits: 10, operations: 300 };

export type QuantumGate = "id" | "h" | "x" | "y" | "z" | "s" | "sdg" | "t" | "tdg" | "sx" | "rx" | "ry" | "rz" | "p" | "swap" | "measure";

export type QuantumOperation = {
  gate: QuantumGate;
  /* Qubits the gate acts on (one, or two for swap). */
  targets: number[];
  controls: number[];
  /* Angles in radians, and as written, for the box's label. */
  params: number[];
  paramText: string[];
  /* The statement's line, for an error sentence. */
  line: number;
};

export type QuantumCircuit = { qubits: number; labels: string[]; operations: QuantumOperation[]; measured: number[] };

type GateInfo = { gate: QuantumGate; controls: number; targets: number; params: number };

const gateTable: Record<string, GateInfo> = {
  id: { gate: "id", controls: 0, targets: 1, params: 0 },
  i: { gate: "id", controls: 0, targets: 1, params: 0 },
  h: { gate: "h", controls: 0, targets: 1, params: 0 },
  x: { gate: "x", controls: 0, targets: 1, params: 0 },
  not: { gate: "x", controls: 0, targets: 1, params: 0 },
  y: { gate: "y", controls: 0, targets: 1, params: 0 },
  z: { gate: "z", controls: 0, targets: 1, params: 0 },
  s: { gate: "s", controls: 0, targets: 1, params: 0 },
  sdg: { gate: "sdg", controls: 0, targets: 1, params: 0 },
  t: { gate: "t", controls: 0, targets: 1, params: 0 },
  tdg: { gate: "tdg", controls: 0, targets: 1, params: 0 },
  sx: { gate: "sx", controls: 0, targets: 1, params: 0 },
  rx: { gate: "rx", controls: 0, targets: 1, params: 1 },
  ry: { gate: "ry", controls: 0, targets: 1, params: 1 },
  rz: { gate: "rz", controls: 0, targets: 1, params: 1 },
  p: { gate: "p", controls: 0, targets: 1, params: 1 },
  phase: { gate: "p", controls: 0, targets: 1, params: 1 },
  u1: { gate: "p", controls: 0, targets: 1, params: 1 },
  cx: { gate: "x", controls: 1, targets: 1, params: 0 },
  cnot: { gate: "x", controls: 1, targets: 1, params: 0 },
  cy: { gate: "y", controls: 1, targets: 1, params: 0 },
  cz: { gate: "z", controls: 1, targets: 1, params: 0 },
  ch: { gate: "h", controls: 1, targets: 1, params: 0 },
  cp: { gate: "p", controls: 1, targets: 1, params: 1 },
  cphase: { gate: "p", controls: 1, targets: 1, params: 1 },
  crx: { gate: "rx", controls: 1, targets: 1, params: 1 },
  cry: { gate: "ry", controls: 1, targets: 1, params: 1 },
  crz: { gate: "rz", controls: 1, targets: 1, params: 1 },
  swap: { gate: "swap", controls: 0, targets: 2, params: 0 },
  ccx: { gate: "x", controls: 2, targets: 1, params: 0 },
  toffoli: { gate: "x", controls: 2, targets: 1, params: 0 },
  cswap: { gate: "swap", controls: 1, targets: 2, params: 0 },
  fredkin: { gate: "swap", controls: 1, targets: 2, params: 0 },
};

export function parseQuantum(content: string): Read<QuantumCircuit> {
  const registers: { name: string; size: number; offset: number }[] = [];
  let declared = 0;
  let bare = -1;
  const operations: QuantumOperation[] = [];
  const statements: { text: string; line: number }[] = [];
  content
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .forEach((raw, index) => {
      const line = raw.replace(/\/\/.*$|#.*$/, "");
      for (const part of line.split(";")) if (part.trim()) statements.push({ text: part.trim(), line: index + 1 });
    });
  if (statements.length === 0) return failed("The circuit is empty.");
  const qubitOf = (ref: string, line: number): number[] | string => {
    const indexed = /^([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]$/.exec(ref);
    if (indexed) {
      const register = registers.find((entry) => entry.name === indexed[1]);
      if (!register) return `Line ${line} uses the register ${indexed[1]}, which is not declared.`;
      const at = Number(indexed[2]);
      if (at >= register.size) return `Line ${line} uses ${ref}, past the end of ${register.name}, which has ${register.size}.`;
      return [register.offset + at];
    }
    const whole = registers.find((entry) => entry.name === ref);
    if (whole) return Array.from({ length: whole.size }, (_, n) => whole.offset + n);
    const short = /^q?(\d+)$/.exec(ref);
    if (short && registers.length === 0) {
      const at = Number(short[1]);
      bare = Math.max(bare, at);
      return [at];
    }
    return `Line ${line} names "${ref}", which is not a qubit.`;
  };
  for (const { text, line } of statements) {
    if (/^OPENQASM\b/i.test(text) || /^include\b/.test(text) || /^barrier\b/.test(text) || /^(creg|bit)\b/.test(text) || /^bit\s*\[/.test(text)) continue;
    const qreg = /^qreg\s+([A-Za-z_]\w*)\s*\[\s*(\d+)\s*\]$/.exec(text) ?? /^qubit\s*\[\s*(\d+)\s*\]\s*([A-Za-z_]\w*)$/.exec(text);
    if (qreg) {
      const [name, size] = text.startsWith("qreg") ? [qreg[1], Number(qreg[2])] : [qreg[2], Number(qreg[1])];
      registers.push({ name, size, offset: declared });
      declared += size;
      continue;
    }
    const single = /^qubit\s+([A-Za-z_]\w*)$/.exec(text);
    if (single) {
      registers.push({ name: single[1], size: 1, offset: declared });
      declared += 1;
      continue;
    }
    const count = /^qubits\s+(\d+)$/.exec(text);
    if (count) {
      declared = Math.max(declared, Number(count[1]));
      continue;
    }
    if (/^(gate|def|if|for|while|reset|opaque)\b/.test(text)) return failed(`Line ${line}: "${text.split(/\s/)[0]}" is not read here; write the circuit with the standard gates.`);
    const measure = /^measure\s*(.*?)(?:\s*->\s*.*)?$/.exec(text) ?? /^[A-Za-z_]\w*(?:\s*\[\s*\d+\s*\])?\s*=\s*measure\s+(.*)$/.exec(text);
    if (measure) {
      const refs = measure[1].trim();
      const resolved = refs === "" ? [] : refs.split(/\s*,\s*|\s+/).filter(Boolean).map((ref) => qubitOf(ref, line));
      const problem = resolved.find((entry) => typeof entry === "string");
      if (typeof problem === "string") return failed(problem);
      operations.push({ gate: "measure", targets: refs === "" ? [-1] : (resolved as number[][]).flat(), controls: [], params: [], paramText: [], line });
      continue;
    }
    const gate = /^([A-Za-z_]\w*)\s*(?:\(([^)]*)\))?\s*(.*)$/.exec(text);
    if (!gate) return failed(`Line ${line} could not be read.`);
    const info = gateTable[gate[1].toLowerCase()];
    if (!info) return failed(`Line ${line}: "${gate[1]}" is not a gate this reader knows.`);
    const paramText = gate[2] === undefined ? [] : gate[2].split(",").map((entry) => entry.trim()).filter(Boolean);
    if (paramText.length !== info.params) return failed(`Line ${line}: ${gate[1]} takes ${info.params === 0 ? "no angle" : "one angle, such as rx(pi/2)"}.`);
    let params: number[];
    try {
      params = paramText.map((entry) => evaluateFormula(entry));
    } catch (problem) {
      return failed(`Line ${line}: the angle could not be read (${(problem as Error).message})`);
    }
    if (!params.every(Number.isFinite)) return failed(`Line ${line}: the angle is not a finite number.`);
    const refs = gate[3].split(/\s*,\s*|\s+/).filter(Boolean);
    const resolved = refs.map((ref) => qubitOf(ref, line));
    const problem = resolved.find((entry) => typeof entry === "string");
    if (problem) return failed(problem as string);
    const lists = resolved as number[][];
    const width = info.controls + info.targets;
    if (lists.length !== width) return failed(`Line ${line}: ${gate[1]} acts on ${width === 1 ? "one qubit" : `${width} qubits`}, and ${lists.length} ${lists.length === 1 ? "is" : "are"} given.`);
    /* A single-qubit gate on a whole register is applied to each of its qubits, as OpenQASM broadcasts it. */
    if (width === 1) {
      for (const qubit of lists[0]) operations.push({ gate: info.gate, targets: [qubit], controls: [], params, paramText, line });
      continue;
    }
    if (lists.some((list) => list.length !== 1)) return failed(`Line ${line}: name single qubits for ${gate[1]}, such as q[0], q[1].`);
    const flat = lists.map((list) => list[0]);
    if (new Set(flat).size !== flat.length) return failed(`Line ${line}: ${gate[1]} uses the same qubit twice.`);
    operations.push({ gate: info.gate, controls: flat.slice(0, info.controls), targets: flat.slice(info.controls), params, paramText, line });
    if (operations.length > quantumLimits.operations) return failed(`The circuit has more than ${quantumLimits.operations} operations, more than is drawn here.`);
  }
  const qubits = Math.max(declared, bare + 1);
  if (qubits === 0) return failed("The circuit declares no qubits.");
  if (operations.length === 0) return failed("The circuit has no gates.");
  const named = registers.length > 0;
  const labels = Array.from({ length: qubits }, (_, n) => {
    const register = registers.find((entry) => n >= entry.offset && n < entry.offset + entry.size);
    return named && register ? (register.size === 1 ? register.name : `${register.name}[${n - register.offset}]`) : `q${n}`;
  });
  const measured: number[] = [];
  for (const operation of operations) {
    if (operation.gate !== "measure") continue;
    if (operation.targets[0] === -1) operation.targets = Array.from({ length: qubits }, (_, n) => n);
    for (const qubit of operation.targets) if (!measured.includes(qubit)) measured.push(qubit);
  }
  return { ok: true, value: { qubits, labels, operations, measured: measured.sort((a, b) => a - b) } };
}

/* ---------- Simulation ---------- */

export type StateVector = { re: Float64Array; im: Float64Array; qubits: number };
export type Simulation = { ok: true; state: StateVector; probabilities: { outcome: string; p: number }[]; measuredQubits: number[]; allMeasured: boolean } | { ok: false; message: string };

type Matrix = [number, number, number, number, number, number, number, number];

/* A 2x2 matrix as re, im of (a, b; c, d). */
function matrixOf(gate: QuantumGate, params: number[]): Matrix {
  const r = Math.SQRT1_2;
  const half = (params[0] ?? 0) / 2;
  const cos = Math.cos(half);
  const sin = Math.sin(half);
  switch (gate) {
    case "h":
      return [r, 0, r, 0, r, 0, -r, 0];
    case "x":
      return [0, 0, 1, 0, 1, 0, 0, 0];
    case "y":
      return [0, 0, 0, -1, 0, 1, 0, 0];
    case "z":
      return [1, 0, 0, 0, 0, 0, -1, 0];
    case "s":
      return [1, 0, 0, 0, 0, 0, 0, 1];
    case "sdg":
      return [1, 0, 0, 0, 0, 0, 0, -1];
    case "t":
      return [1, 0, 0, 0, 0, 0, r, r];
    case "tdg":
      return [1, 0, 0, 0, 0, 0, r, -r];
    case "sx":
      return [0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5];
    case "rx":
      return [cos, 0, 0, -sin, 0, -sin, cos, 0];
    case "ry":
      return [cos, 0, -sin, 0, sin, 0, cos, 0];
    case "rz":
      return [cos, -sin, 0, 0, 0, 0, cos, sin];
    case "p":
      return [1, 0, 0, 0, 0, 0, Math.cos(params[0] ?? 0), Math.sin(params[0] ?? 0)];
    default:
      return [1, 0, 0, 0, 0, 0, 1, 0];
  }
}

const bitOf = (index: number, qubit: number, qubits: number) => (index >> (qubits - 1 - qubit)) & 1;

function apply(state: StateVector, operation: QuantumOperation) {
  const { re, im, qubits } = state;
  const size = re.length;
  const controlled = (index: number) => operation.controls.every((control) => bitOf(index, control, qubits) === 1);
  if (operation.gate === "swap") {
    const [a, b] = operation.targets;
    for (let i = 0; i < size; i += 1) {
      if (bitOf(i, a, qubits) !== 1 || bitOf(i, b, qubits) !== 0 || !controlled(i)) continue;
      const j = i ^ (1 << (qubits - 1 - a)) ^ (1 << (qubits - 1 - b));
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
    return;
  }
  const [ar, ai, br, bi, cr, ci, dr, di] = matrixOf(operation.gate, operation.params);
  const stride = 1 << (qubits - 1 - operation.targets[0]);
  for (let i = 0; i < size; i += 1) {
    if (i & stride || !controlled(i)) continue;
    const j = i | stride;
    const xr = re[i];
    const xi = im[i];
    const yr = re[j];
    const yi = im[j];
    re[i] = ar * xr - ai * xi + br * yr - bi * yi;
    im[i] = ar * xi + ai * xr + br * yi + bi * yr;
    re[j] = cr * xr - ci * xi + dr * yr - di * yi;
    im[j] = cr * xi + ci * xr + dr * yi + di * yr;
  }
}

/* Runs the circuit from |0...0>: the final state, and the probability of each outcome of the measured qubits (every qubit when none is measured). */
export function simulate(circuit: QuantumCircuit): Simulation {
  if (circuit.qubits > quantumLimits.qubits) return { ok: false, message: `This circuit has ${circuit.qubits} qubits; Axya simulates up to ${quantumLimits.qubits} in the browser, so it is drawn without its state.` };
  const size = 2 ** circuit.qubits;
  const state: StateVector = { re: new Float64Array(size), im: new Float64Array(size), qubits: circuit.qubits };
  state.re[0] = 1;
  const measured = new Set<number>();
  for (const operation of circuit.operations) {
    if (operation.gate === "measure") {
      operation.targets.forEach((qubit) => measured.add(qubit));
      continue;
    }
    const touched = [...operation.targets, ...operation.controls].find((qubit) => measured.has(qubit));
    if (touched !== undefined) return { ok: false, message: `Line ${operation.line} acts on ${circuit.labels[touched]} after it is measured; Axya computes measurements at the end of a circuit only.` };
    if (operation.gate !== "id") apply(state, operation);
  }
  const measuredQubits = circuit.measured.length ? circuit.measured : Array.from({ length: circuit.qubits }, (_, n) => n);
  const totals = new Map<string, number>();
  for (let i = 0; i < size; i += 1) {
    const p = state.re[i] ** 2 + state.im[i] ** 2;
    const outcome = measuredQubits.map((qubit) => bitOf(i, qubit, circuit.qubits)).join("");
    totals.set(outcome, (totals.get(outcome) ?? 0) + p);
  }
  const outcomes = Array.from({ length: 2 ** measuredQubits.length }, (_, n) => n.toString(2).padStart(measuredQubits.length, "0"));
  return { ok: true, state, probabilities: outcomes.map((outcome) => ({ outcome, p: totals.get(outcome) ?? 0 })), measuredQubits, allMeasured: circuit.measured.length > 0 };
}

/* The basis states with an amplitude larger than rounding, as |q0 q1 ...>. */
export function amplitudes(state: StateVector, limit = 32): { ket: string; re: number; im: number; p: number }[] {
  const out: { ket: string; re: number; im: number; p: number }[] = [];
  for (let i = 0; i < state.re.length && out.length < limit; i += 1) {
    const p = state.re[i] ** 2 + state.im[i] ** 2;
    if (p > 1e-12) out.push({ ket: i.toString(2).padStart(state.qubits, "0"), re: clean(state.re[i]), im: clean(state.im[i]), p });
  }
  return out;
}

const clean = (value: number) => (Math.abs(value) < 1e-12 ? 0 : value);

/* ---------- Exact forms ---------- */

function squareFree(n: number): [number, number] {
  let outside = 1;
  let inside = n;
  for (let f = 2; f * f <= inside; f += 1)
    while (inside % (f * f) === 0) {
      inside /= f * f;
      outside *= f;
    }
  return [outside, inside];
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/* A real amplitude as TeX in closed form when it is the square root of a small fraction (1/√2, √3/2, 1/(2√2)), otherwise four decimals. */
export function exactTex(value: number): string {
  if (Math.abs(value) < 1e-12) return "0";
  const sign = value < 0 ? "-" : "";
  const square = value * value;
  for (const q of [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 128, 256, 512, 1024]) {
    const p = Math.round(square * q);
    if (p === 0 || Math.abs(p / q - square) > 1e-9) continue;
    const g = gcd(p, q);
    const [na, nb] = squareFree(p / g);
    const [da, db] = squareFree(q / g);
    /* Rationalised as written in texts: 1/√2 stays 1/√2, √3/2 stays √3/2. */
    const top = nb === 1 ? `${na}` : na === 1 ? `\\sqrt{${nb}}` : `${na}\\sqrt{${nb}}`;
    const bottom = db === 1 ? `${da}` : da === 1 ? `\\sqrt{${db}}` : `${da}\\sqrt{${db}}`;
    if (bottom === "1") return `${sign}${top}`;
    return `${sign}\\tfrac{${top}}{${bottom}}`;
  }
  return `${sign}${Math.abs(value).toFixed(4)}`;
}

/* A complex amplitude as TeX: a, bi, or a + bi with each part in closed form where it has one. */
export function complexTex(re: number, im: number): string {
  const real = Math.abs(re) > 1e-12;
  const imaginary = Math.abs(im) > 1e-12;
  const imagPart = (value: number) => {
    const tex = exactTex(Math.abs(value));
    return tex === "1" ? "i" : `${tex}\\,i`;
  };
  if (!real && !imaginary) return "0";
  if (!imaginary) return exactTex(re);
  if (!real) return `${im < 0 ? "-" : ""}${imagPart(im)}`;
  return `${exactTex(re)} ${im < 0 ? "-" : "+"} ${imagPart(im)}`;
}

/* A state as TeX, |ψ> written as a sum of kets: a coefficient of 1 is left out, a negative one is subtracted, and one with both a real and an imaginary part is bracketed. */
export function stateTex(terms: { ket: string; re: number; im: number }[]): string {
  if (terms.length === 0) return "0";
  return terms
    .map((entry, at) => {
      const both = Math.abs(entry.re) > 1e-12 && Math.abs(entry.im) > 1e-12;
      let coefficient = complexTex(entry.re, entry.im);
      let negative = false;
      if (!both && coefficient.startsWith("-")) {
        negative = true;
        coefficient = coefficient.slice(1);
      }
      if (both) coefficient = `\\left(${coefficient}\\right)`;
      if (coefficient === "1") coefficient = "";
      const term = `${coefficient}\\lvert ${entry.ket}\\rangle`;
      return at === 0 ? `${negative ? "-" : ""}${term}` : ` ${negative ? "-" : "+"} ${term}`;
    })
    .join("");
}

/* ---------- Layout ---------- */

export type PlacedOperation = QuantumOperation & { column: number };

/* Each operation in the first column after everything already on the wires it spans, so gates on separate qubits share a column and a controlled gate never has another gate inside its vertical line. Measurements of every qubit at once line up in one final column. */
export function layoutQuantum(circuit: QuantumCircuit): { placed: PlacedOperation[]; columns: number } {
  const next = new Array<number>(circuit.qubits).fill(0);
  const placed: PlacedOperation[] = [];
  for (const operation of circuit.operations) {
    const wires = [...operation.targets, ...operation.controls];
    if (operation.gate === "measure" && wires.length > 1) {
      const column = Math.max(...wires.map((wire) => next[wire]));
      for (const wire of wires) {
        placed.push({ ...operation, targets: [wire], column });
        next[wire] = column + 1;
      }
      continue;
    }
    const low = Math.min(...wires);
    const high = Math.max(...wires);
    const span = wires.length > 1 ? Array.from({ length: high - low + 1 }, (_, n) => low + n) : wires;
    const column = Math.max(...span.map((wire) => next[wire]));
    placed.push({ ...operation, column });
    for (const wire of span) next[wire] = column + 1;
  }
  return { placed, columns: Math.max(1, ...next) };
}
