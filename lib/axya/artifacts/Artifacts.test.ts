import { describe, expect, it } from "vitest";
import { parseDiagram } from "./Diagram";
import { integerDeterminant, matrixFacts, parseMatrices, parseTable } from "./DataTable";
import { readJsonObject } from "./Json";
import { parseLean } from "./Lean";
import { drawMolecule, formulaOf, parseSmiles } from "./Molecule";
import { parseTikz } from "./Tikz";
import { parseVerification, spotCheck } from "./Verification";

describe("Json", () => {
  it("forgives a trailing comma and a line comment, and names the line of a real error", () => {
    expect(readJsonObject('{"a": [1, 2,], // two\n}')).toEqual({ ok: true, value: { a: [1, 2] } });
    const broken = readJsonObject('{\n"a": 1\n"b": 2\n}');
    expect(broken.ok).toBe(false);
    expect(readJsonObject("[1]")).toMatchObject({ ok: false, message: expect.stringContaining("JSON object") });
  });
});

describe("Lean", () => {
  const source = ["theorem sum_odd (n : ℕ) :", "    ∑ i ∈ Finset.range n, (2 * i + 1) = n ^ 2 := by", "  induction n with", "  | zero => simp", "  | succ n ih =>", "    rw [Finset.sum_range_succ, ih]", "    ring", "/- goal 7", "case succ", "n : ℕ", "ih : ∑ i ∈ Finset.range n, (2 * i + 1) = n ^ 2", "⊢ n ^ 2 + (2 * n + 1) = (n + 1) ^ 2", "-/"].join("\n");

  it("takes the goal out of the code and reads it", () => {
    const read = parseLean(source);
    if (!read.ok) throw new Error(read.message);
    expect(read.value.code.split("\n")).toHaveLength(7);
    expect(read.value.code).not.toContain("goal");
    expect(read.value.states).toEqual([{ line: 7, goals: [{ name: "succ", hypotheses: [{ names: "n", type: "ℕ" }, { names: "ih", type: "∑ i ∈ Finset.range n, (2 * i + 1) = n ^ 2" }], target: "n ^ 2 + (2 * n + 1) = (n + 1) ^ 2" }] }]);
  });

  it("puts a goal without a number on the line above it, and reads no goals", () => {
    const read = parseLean("example : 1 + 1 = 2 := by\n  norm_num\n/- goal\nno goals\n-/");
    if (!read.ok) throw new Error(read.message);
    expect(read.value.states).toEqual([{ line: 2, goals: [] }]);
  });

  it("says what is wrong", () => {
    expect(parseLean("theorem t : True := by\n  trivial\n/- goal 9\n⊢ True\n-/")).toMatchObject({ ok: false, message: expect.stringContaining("line 9") });
    expect(parseLean("example : True := by\n  trivial\n/- goal 2\nh : p\n-/")).toMatchObject({ ok: false, message: expect.stringContaining("⊢") });
    expect(parseLean("example : True := trivial\n/- goal 1\n⊢ True")).toMatchObject({ ok: false, message: expect.stringContaining("never closed") });
  });
});

describe("Verification", () => {
  it("finds no counterexample for the obligations of a correct loop invariant", () => {
    expect(spotCheck("0 <= 0 <= n && 2 * 0 == 0 * (0 - 1)", { n: "nat" })).toMatchObject({ kind: "holds" });
    expect(spotCheck("2 * s == i * (i - 1) && i < n ==> 2 * (s + i) == (i + 1) * i")).toMatchObject({ kind: "holds" });
    expect(spotCheck("2 * s == i * (i - 1) && 0 <= i <= n && !(i < n) ==> 2 * s == n * (n - 1)")).toMatchObject({ kind: "holds" });
  });

  it("finds a counterexample for a wrong obligation", () => {
    const check = spotCheck("2 * s == i * (i - 1) && i < n ==> 2 * (s + i) == i * i");
    expect(check.kind).toBe("counterexample");
  });

  it("reads Dafny's operators and mathematical ones alike", () => {
    expect(spotCheck("x ≥ 0 ∧ y ≥ 0 ⇒ x + y ≥ 0")).toMatchObject({ kind: "holds" });
    expect(spotCheck("a % 3 >= 0")).toMatchObject({ kind: "holds" });
    expect(spotCheck("sorted(a)")).toMatchObject({ kind: "unchecked" });
  });

  it("reads the block and refuses an unknown status", () => {
    const read = parseVerification(JSON.stringify({ pre: "n >= 0", invariants: ["0 <= i <= n"], post: "2 * s == n * (n - 1)", obligations: [{ name: "Holds on entry", statement: "0 <= 0 <= n", status: "discharged" }] }));
    expect(read.ok).toBe(true);
    expect(parseVerification(JSON.stringify({ obligations: [{ statement: "true", status: "maybe" }] }))).toMatchObject({ ok: false, message: expect.stringContaining("maybe") });
  });
});

describe("Tables and matrices", () => {
  it("aligns numeric columns on the point", () => {
    const read = parseTable(JSON.stringify({ columns: ["Star", { label: "Temperature", unit: "K" }, { label: "Luminosity", unit: "L☉" }], rows: [["Sun", 5772, 1], ["Proxima Centauri", 3042, 0.00155]] }));
    if (!read.ok) throw new Error(read.message);
    expect(read.value.columns.map((column) => [column.numeric, column.fractionDigits])).toEqual([
      [false, 0],
      [true, 0],
      [true, 5],
    ]);
  });

  it("refuses a ragged table", () => {
    expect(parseTable(JSON.stringify({ columns: ["a", "b"], rows: [[1]] }))).toMatchObject({ ok: false, message: expect.stringContaining("Row 1") });
  });

  it("computes a determinant exactly, and the trace, rank, and eigenvalues", () => {
    expect(integerDeterminant([[2, 0, 1], [1, 3, 2], [1, 1, 2]]).toString()).toBe("6");
    expect(integerDeterminant([[2, 0, 1], [1, 3, 2], [1, 1, 1]]).toString()).toBe("0");
    expect(integerDeterminant([[0, 1], [1, 0]]).toString()).toBe("-1");
    expect(matrixFacts([[2, 1], [1, 2]])).toMatchObject({ determinant: "3", trace: "4", rank: 2, eigenvalues: ["3", "1"] });
    expect(matrixFacts([[0, -1], [1, 0]]).eigenvalues).toEqual(["0 + 1\\,i", "0 - 1\\,i"]);
    expect(matrixFacts([[1, 2], [2, 4]])).toMatchObject({ determinant: "0", rank: 1 });
    const read = parseMatrices(JSON.stringify({ name: "R", rows: [["\\cos\\theta", "-\\sin\\theta"], ["\\sin\\theta", "\\cos\\theta"]] }));
    if (!read.ok) throw new Error(read.message);
    expect(read.value[0].facts).toBeNull();
  });
});

describe("TikZ", () => {
  it("reads \\filldraw, which the pattern used to skip", () => {
    const picture = parseTikz("\\begin{tikzpicture}\n\\filldraw[blue] (0,0) circle (0.1);\n\\fill[red] (1,0) circle (0.1);\n\\draw (0,0) -- (1,1);\n\\end{tikzpicture}");
    expect(picture.skipped).toBe(0);
    expect(picture.shapes).toHaveLength(3);
    expect(picture.shapes[0]).toMatchObject({ type: "circle", style: { fill: "blue", color: "blue", stroke: true } });
    expect(picture.shapes[1]).toMatchObject({ style: { fill: "red", stroke: false } });
  });

  it("reads node text with braces inside it", () => {
    const picture = parseTikz("\\draw[->] (-0.3,0) -- (8.4,0) node[right] {$\\mathbb{R}$};");
    expect(picture.skipped).toBe(0);
    expect(picture.shapes.find((shape) => shape.type === "node")).toMatchObject({ text: "$\\mathbb{R}$" });
  });
});

describe("Chemistry", () => {
  it("lays caffeine out the same way every time, from arithmetic alone", () => {
    const a = drawMolecule(parseSmiles("CN1C=NC2=C1C(=O)N(C(=O)N2C)C")!);
    const b = drawMolecule(parseSmiles("CN1C=NC2=C1C(=O)N(C(=O)N2C)C")!);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(formulaOf(parseSmiles("CN1C=NC2=C1C(=O)N(C(=O)N2C)C")!)).toBe("C8H10N4O2");
  });

  it("draws common molecules with no crossing bonds and even bond lengths", () => {
    const molecules = ["CN1C=NC2=C1C(=O)N(C(=O)N2C)C", "CC(=O)Oc1ccccc1C(=O)O", "CC(C)Cc1ccc(cc1)C(C)C(=O)O", "CC(=O)Nc1ccc(O)cc1", "c1ccc2ccccc2c1", "OCC1OC(O)C(O)C(O)C1O", "CN1CCCC1c1cccnc1", "NCCc1c[nH]c2ccc(O)cc12"];
    const side = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    for (const smiles of molecules) {
      const drawing = drawMolecule(parseSmiles(smiles)!);
      const segments = drawing.bonds.map((bond) => ({ ends: [bond.a, bond.b], p: [bond.x1, bond.y1], q: [bond.x2, bond.y2] }));
      let crossings = 0;
      for (let i = 0; i < segments.length; i += 1)
        for (let j = i + 1; j < segments.length; j += 1) {
          const [a, b] = [segments[i], segments[j]];
          if (a.ends.some((end) => b.ends.includes(end))) continue;
          if (side(a.p, a.q, b.p) * side(a.p, a.q, b.q) < 0 && side(b.p, b.q, a.p) * side(b.p, b.q, a.q) < 0) crossings += 1;
        }
      const lengths = segments.map((segment) => Math.hypot(segment.q[0] - segment.p[0], segment.q[1] - segment.p[1]));
      expect([smiles, crossings]).toEqual([smiles, 0]);
      expect(Math.max(...lengths) / Math.min(...lengths)).toBeLessThan(1.05);
    }
  });

  it("keeps bond lengths near one another after relaxation", () => {
    const drawing = drawMolecule(parseSmiles("c1ccccc1")!);
    const lengths = drawing.bonds.map((bond) => Math.sqrt((bond.x2 - bond.x1) ** 2 + (bond.y2 - bond.y1) ** 2));
    expect(Math.max(...lengths) / Math.min(...lengths)).toBeLessThan(1.1);
  });
});

describe("Diagram", () => {
  it("reads a proof plan with labels, chains, and shapes", () => {
    const diagram = parseDiagram("flowchart TD\n  A[Local law] --> B[Rigidity]\n  B --> C{Gaussian part?}\n  C -->|yes| D([Universal gaps])\n  C -- no --> E[Short-time DBM] --> D");
    expect(diagram.kind).toBe("flowchart");
    if (diagram.kind !== "flowchart") return;
    expect(diagram.nodes.map((node) => node.id).sort()).toEqual(["A", "B", "C", "D", "E"]);
    expect(diagram.edges).toHaveLength(5);
    expect(diagram.edges.find((edge) => edge.from === "C" && edge.to === "E")?.label).toBe("no");
    expect(diagram.skipped).toBe(0);
  });

  it("reads links written without spaces and nodes joined with &", () => {
    const diagram = parseDiagram("graph LR\nA-->B & C\nB-->D\nC-->D");
    if (diagram.kind !== "flowchart") throw new Error("not a flowchart");
    expect(diagram.edges).toHaveLength(4);
  });

  it("keeps nodes apart within a rank", () => {
    const diagram = parseDiagram("flowchart TD\n  A --> B\n  A --> C\n  A --> D");
    if (diagram.kind !== "flowchart") throw new Error("not a flowchart");
    const row = diagram.nodes.filter((node) => node.id !== "A").sort((a, b) => a.x - b.x);
    for (let at = 1; at < row.length; at += 1) expect(row[at].x).toBeGreaterThanOrEqual(row[at - 1].x + row[at - 1].width);
  });

  it("routes a link that skips a rank around the node between, not through it", () => {
    const diagram = parseDiagram("flowchart TD\n  A[Start] --> B[Middle step]\n  B --> C[End]\n  A -->|skip| C");
    if (diagram.kind !== "flowchart") throw new Error("not a flowchart");
    expect(diagram.nodes.map((node) => node.id).sort()).toEqual(["A", "B", "C"]);
    const middle = diagram.nodes.find((node) => node.id === "B")!;
    const skip = diagram.edges.find((edge) => edge.from === "A" && edge.to === "C")!;
    const inside = skip.labelAt.x >= middle.x && skip.labelAt.x <= middle.x + middle.width && skip.labelAt.y >= middle.y && skip.labelAt.y <= middle.y + middle.height;
    expect(inside).toBe(false);
    expect(skip.label).toBe("skip");
  });

  it("says what kind is not drawn", () => {
    expect(parseDiagram("pie\n  \"a\": 1")).toMatchObject({ kind: "unsupported" });
  });
});
