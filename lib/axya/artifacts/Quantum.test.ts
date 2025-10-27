import { describe, expect, it } from "vitest";
import { amplitudes, complexTex, exactTex, layoutQuantum, parseQuantum, simulate } from "./Quantum";

const run = (source: string) => {
  const circuit = parseQuantum(source);
  if (!circuit.ok) throw new Error(circuit.message);
  const result = simulate(circuit.value);
  if (!result.ok) throw new Error(result.message);
  return { circuit: circuit.value, ...result };
};

const r = Math.SQRT1_2;

describe("Quantum", () => {
  it("prepares a Bell state from OpenQASM 2", () => {
    const { state, probabilities } = run('OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[2];\ncreg c[2];\nh q[0];\ncx q[0],q[1];\nmeasure q -> c;');
    expect([...state.re].map((v) => Number(v.toFixed(12)))).toEqual([Number(r.toFixed(12)), 0, 0, Number(r.toFixed(12))]);
    expect([...state.im].every((v) => Math.abs(v) < 1e-12)).toBe(true);
    expect(probabilities.map((entry) => [entry.outcome, Number(entry.p.toFixed(12))])).toEqual([
      ["00", 0.5],
      ["01", 0],
      ["10", 0],
      ["11", 0.5],
    ]);
  });

  it("prepares the three-qubit GHZ state from OpenQASM 3", () => {
    const { probabilities, state } = run("OPENQASM 3.0;\nqubit[3] q;\nbit[3] c;\nh q[0];\ncx q[0], q[1];\ncx q[1], q[2];\nc = measure q;");
    expect(probabilities.filter((entry) => entry.p > 1e-12).map((entry) => entry.outcome)).toEqual(["000", "111"]);
    expect(probabilities[0].p).toBeCloseTo(0.5, 12);
    expect(amplitudes(state).map((entry) => entry.ket)).toEqual(["000", "111"]);
  });

  it("returns to its start after two Hadamards", () => {
    const { state } = run("h q0\nh q0");
    expect(state.re[0]).toBeCloseTo(1, 12);
    expect(Math.abs(state.re[1])).toBeLessThan(1e-12);
  });

  it("rotates about x and y as the matrices say", () => {
    const x = run("rx(pi/2) q0");
    expect(x.state.re[0]).toBeCloseTo(r, 12);
    expect(x.state.im[1]).toBeCloseTo(-r, 12);
    const y = run("ry(pi/3) q0\nmeasure q0");
    expect(y.probabilities[0].p).toBeCloseTo(0.75, 12);
    expect(y.probabilities[1].p).toBeCloseTo(0.25, 12);
    const z = run("h q0\nrz(pi/2) q0");
    expect(z.state.re[0]).toBeCloseTo(0.5, 12);
    expect(z.state.im[0]).toBeCloseTo(-0.5, 12);
    expect(z.state.im[1]).toBeCloseTo(0.5, 12);
  });

  it("applies Toffoli, SWAP, CZ, S, and T correctly", () => {
    expect(run("x q0\nx q1\nccx q0 q1 q2").state.re[0b111]).toBeCloseTo(1, 12);
    expect(run("x q0\nswap q0 q1").state.re[0b01]).toBeCloseTo(1, 12);
    expect(run("x q0\nx q1\ncz q0 q1").state.re[0b11]).toBeCloseTo(-1, 12);
    const phase = run("x q0\nt q0\nt q0").state;
    expect(phase.im[1]).toBeCloseTo(1, 12);
    expect(run("x q0\ns q0\nsdg q0").state.re[1]).toBeCloseTo(1, 12);
  });

  it("uses qubit 0 as the leftmost bit", () => {
    const { probabilities } = run("qubits 2\nx q0\nmeasure q0, q1");
    expect(probabilities.find((entry) => entry.p > 0.5)?.outcome).toBe("10");
  });

  it("refuses what it cannot simulate, politely", () => {
    const big = parseQuantum("qreg q[11];\nh q;");
    expect(big.ok).toBe(true);
    if (big.ok) expect(simulate(big.value)).toMatchObject({ ok: false, message: expect.stringContaining("up to 10") });
    const late = parseQuantum("qreg q[1];\nmeasure q[0];\nh q[0];");
    if (late.ok) expect(simulate(late.value)).toMatchObject({ ok: false });
    expect(parseQuantum("qreg q[2];\nfoo q[0];")).toMatchObject({ ok: false, message: expect.stringContaining("not a gate") });
    expect(parseQuantum("qreg q[2];\ncx q[0];")).toMatchObject({ ok: false });
    expect(parseQuantum("qreg q[2];\nh q[5];")).toMatchObject({ ok: false, message: expect.stringContaining("past the end") });
  });

  it("writes amplitudes in closed form", () => {
    expect(exactTex(r)).toBe("\\tfrac{1}{\\sqrt{2}}");
    expect(exactTex(0.5)).toBe("\\tfrac{1}{2}");
    expect(exactTex(Math.sqrt(3) / 2)).toBe("\\tfrac{\\sqrt{3}}{2}");
    expect(exactTex(1 / (2 * Math.SQRT2))).toBe("\\tfrac{1}{2\\sqrt{2}}");
    expect(exactTex(-1)).toBe("-1");
    expect(exactTex(Math.cos(Math.PI / 8))).toBe("0.9239");
    expect(complexTex(0, -r)).toBe("-\\tfrac{1}{\\sqrt{2}}\\,i");
    expect(complexTex(0.5, 0.5)).toBe("\\tfrac{1}{2} + \\tfrac{1}{2}\\,i");
  });

  it("lays gates in columns without overlapping a controlled gate's line", () => {
    const circuit = parseQuantum("qreg q[3];\nh q[0];\nh q[2];\ncx q[0], q[2];\nx q[1];\nmeasure q;");
    if (!circuit.ok) throw new Error(circuit.message);
    const { placed, columns } = layoutQuantum(circuit.value);
    const column = (gate: string, target: number) => placed.find((entry) => entry.gate === gate && entry.targets[0] === target)!.column;
    expect(column("h", 0)).toBe(0);
    expect(column("h", 2)).toBe(0);
    expect(column("x", 2)).toBe(1);
    expect(column("x", 1)).toBe(2);
    const measures = placed.filter((entry) => entry.gate === "measure").map((entry) => entry.column);
    expect(new Set(measures).size).toBe(1);
    expect(columns).toBe(4);
  });
});

describe("Quantum state as TeX", () => {
  it("writes Bell and phase states as a text would", async () => {
    const { stateTex } = await import("./Quantum");
    const bell = run("h q0\ncx q0 q1");
    expect(stateTex(amplitudes(bell.state))).toBe("\\tfrac{1}{\\sqrt{2}}\\lvert 00\\rangle + \\tfrac{1}{\\sqrt{2}}\\lvert 11\\rangle");
    const minus = run("x q0\nh q0");
    expect(stateTex(amplitudes(minus.state))).toBe("\\tfrac{1}{\\sqrt{2}}\\lvert 0\\rangle - \\tfrac{1}{\\sqrt{2}}\\lvert 1\\rangle");
    expect(stateTex(amplitudes(run("x q0").state))).toBe("\\lvert 1\\rangle");
  });
});
