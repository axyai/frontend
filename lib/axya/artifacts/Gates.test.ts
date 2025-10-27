import { describe, expect, it } from "vitest";
import { evaluateNetlist, layoutNetlist, parseNetlist, truthTableOf } from "./Gates";

const fullAdder = "inputs: A B Cin\noutputs: S Cout\nX1 = XOR(A, B)\nS = XOR(X1, Cin)\nC1 = AND(A, B)\nC2 = AND(X1, Cin)\nCout = OR(C1, C2)";

const read = (source: string) => {
  const result = parseNetlist(source);
  if (!result.ok) throw new Error(result.message);
  return result.value;
};

describe("Gates", () => {
  it("computes a full adder's table from its netlist", () => {
    const netlist = read(fullAdder);
    const table = truthTableOf(netlist);
    expect(table).toHaveLength(8);
    for (const row of table) {
      const sum = row.inputs.filter(Boolean).length;
      expect(row.outputs).toEqual([sum % 2 === 1, sum >= 2]);
    }
  });

  it("evaluates every gate kind", () => {
    const netlist = read("inputs a b\na1 = AND(a, b)\no1 = OR(a, b)\nn1 = NAND(a, b)\nn2 = NOR(a, b)\nx1 = XOR(a, b)\nx2 = XNOR(a, b)\nt = NOT(a)\nu = BUF(b)");
    const values = evaluateNetlist(netlist, { a: true, b: false });
    expect(values).toMatchObject({ a1: false, o1: true, n1: true, n2: false, x1: true, x2: false, t: false, u: false });
  });

  it("infers inputs and outputs when they are not declared", () => {
    const netlist = read("S = XOR(A, B)\nC = AND(A, B)");
    expect(netlist.inputs).toEqual(["A", "B"]);
    expect(netlist.outputs).toEqual(["S", "C"]);
  });

  it("refuses loops, unknown gates, and undefined signals with one sentence", () => {
    expect(parseNetlist("inputs a\nq = NAND(a, r)\nr = NAND(a, q)")).toMatchObject({ ok: false, message: expect.stringContaining("feeds back") });
    expect(parseNetlist("inputs a b\nq = MUX(a, b)")).toMatchObject({ ok: false, message: expect.stringContaining("not a gate") });
    expect(parseNetlist("inputs a\nq = AND(a, z)")).toMatchObject({ ok: false, message: expect.stringContaining("z is read") });
    expect(parseNetlist("inputs a\nq = AND(a)")).toMatchObject({ ok: false });
    expect(parseNetlist("this is not a netlist")).toMatchObject({ ok: false });
  });

  it("lays gates out left to right with no overlaps", () => {
    const netlist = read(fullAdder);
    const layout = layoutNetlist(netlist);
    const byName = new Map(layout.gates.map((gate) => [gate.gate.name, gate]));
    for (const gate of layout.gates)
      for (const input of gate.gate.inputs) {
        const source = byName.get(input);
        if (source) expect(source.x + source.width).toBeLessThan(gate.x);
        else expect(layout.inputs.find((entry) => entry.name === input)!.x).toBeLessThan(gate.x);
      }
    const columns = new Map<number, { y: number; height: number }[]>();
    for (const gate of layout.gates) columns.set(gate.column, [...(columns.get(gate.column) ?? []), { y: gate.y, height: gate.height }]);
    for (const list of columns.values()) {
      const sorted = [...list].sort((a, b) => a.y - b.y);
      for (let at = 1; at < sorted.length; at += 1) expect(sorted[at].y).toBeGreaterThanOrEqual(sorted[at - 1].y + sorted[at - 1].height);
    }
    for (const wire of layout.wires)
      for (const [x, y] of wire.points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(layout.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(layout.height);
      }
    for (const wire of layout.wires) {
      const [[x1, y1], [x2, y2]] = wire.points;
      expect(x1 === x2 || y1 === y2).toBe(true);
    }
  });

  it("connects every gate pin and every output to a wire end", () => {
    const layout = layoutNetlist(read(fullAdder));
    const ends = new Set(layout.wires.flatMap((wire) => wire.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)));
    for (const gate of layout.gates) for (const pin of gate.pins) expect(ends.has(`${pin.x.toFixed(1)},${pin.y.toFixed(1)}`)).toBe(true);
    for (const output of layout.outputs) expect(ends.has(`${output.x.toFixed(1)},${output.y.toFixed(1)}`)).toBe(true);
  });
});
