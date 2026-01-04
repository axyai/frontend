import { describe, expect, it } from "vitest";
import { findExtrema, findIntersections, findRoots, fitGraphView, formatNumber, readGraph, splitPair, zoomView } from "./Graph";
import { graphFromPlot, noteFromMarkdown, readContent, titleFrom } from "./PanelContent";

const item = (text: string, extra: Record<string, number> = {}) => ({ id: text, text, ...extra });
const xs = (points: { x: number }[]) => points.map((point) => Number(point.x.toFixed(9)));

describe("reading a graph's lines", () => {
  it("reads constants in any order, curves, sideways curves, parametric curves, points, and values", () => {
    const { lines, scope } = readGraph([item("y = k sin(x)"), item("k = 2a"), item("a = 1.5"), item("x = y^2"), item("x = 3"), item("(cos(t), sin(t))"), item("(1, a)"), item("2^10")]);
    expect(scope).toEqual({ k: 3, a: 1.5 });
    const [curve, k, , sideways, vertical, circle, point, value] = lines;
    expect(curve.kind === "function" && curve.f(Math.PI / 2)).toBeCloseTo(3);
    expect(k).toEqual({ kind: "constant", name: "k", value: 3 });
    expect(sideways.kind === "sideways" && sideways.g(2)).toBe(4);
    expect(vertical).toEqual({ kind: "vertical", x: 3 });
    expect(circle.kind === "parametric" && [circle.from, circle.to]).toEqual([0, 2 * Math.PI]);
    expect(point).toEqual({ kind: "point", x: 1, y: 1.5 });
    expect(value).toEqual({ kind: "value", value: 1024 });
  });

  it("says plainly what it cannot read", () => {
    const { lines } = readGraph([item("y = b x"), item("y < x"), item("y = sin(")]);
    expect(lines[0]).toMatchObject({ kind: "error" });
    expect(lines[0].kind === "error" && lines[0].message).toContain('such as "a = 1"');
    expect(lines[1]).toMatchObject({ kind: "error", message: expect.stringContaining("Inequalities") });
    expect(lines[2]).toMatchObject({ kind: "error" });
  });

  it("splits a pair only at its one top-level comma", () => {
    expect(splitPair("(max(1, 2), 3)")).toEqual(["max(1, 2)", " 3"]);
    expect(splitPair("(1, 2, 3)")).toBeNull();
    expect(splitPair("sin(x)")).toBeNull();
  });
});

describe("graph numerics", () => {
  it("finds the roots of sin and of x^2 - 2", () => {
    expect(xs(findRoots(Math.sin, -4, 4))).toEqual([-Math.PI, 0, Math.PI].map((x) => Number(x.toFixed(9))));
    expect(xs(findRoots((x) => x * x - 2, -3, 3))).toEqual([-Math.SQRT2, Math.SQRT2].map((x) => Number(x.toFixed(9))));
  });

  it("does not take a pole for a root", () => {
    expect(findRoots((x) => 1 / x, -1, 1.3)).toEqual([]);
    expect(xs(findRoots(Math.tan, -2, 4))).toEqual([0, Number(Math.PI.toFixed(9))]);
  });

  it("finds where two curves meet", () => {
    const meets = findIntersections((x) => x, (x) => x * x, -2, 3);
    expect(xs(meets)).toEqual([0, 1]);
    expect(meets[1].y).toBeCloseTo(1, 9);
  });

  it("finds the maximum and minimum of x^3 - 3x", () => {
    const turns = findExtrema((x) => x ** 3 - 3 * x, -3, 3);
    expect(turns.map((turn) => [turn.kind, Number(turn.x.toFixed(6)), Number(turn.y.toFixed(6))])).toEqual([
      ["max", -1, 2],
      ["min", 1, -2],
    ]);
  });

  it("zooms about a point and refuses a view too small to mean anything", () => {
    expect(zoomView({ xmin: -10, xmax: 10, ymin: -5, ymax: 5 }, 0.5, { x: 2, y: 0 })).toEqual({ xmin: -4, xmax: 6, ymin: -2.5, ymax: 2.5 });
    const tiny = { xmin: 0, xmax: 1e-9, ymin: 0, ymax: 1e-9 };
    expect(zoomView(tiny, 0.5)).toBe(tiny);
  });

  it("fits the view to what a graph draws, on one scale", () => {
    const view = fitGraphView([item("(cos(t), sin(t))"), item("(3, 0)")], { xmin: -10, xmax: 10, ymin: -7, ymax: 7 });
    expect(view.xmin).toBeLessThan(-1);
    expect(view.xmax).toBeGreaterThan(3);
    expect(view.xmax - view.xmin).toBeCloseTo(view.ymax - view.ymin, 9);
    expect(view.xmax - view.xmin).toBeLessThan(6);
  });

  it("formats numbers with a real minus sign and no noise", () => {
    expect(formatNumber(-1.4142135623)).toBe("−1.41421");
    expect(formatNumber(1e-12)).toBe("0");
    expect(formatNumber(12345678)).toBe("1.2346e+7");
  });
});

describe("panel content", () => {
  it("turns a plot artifact into a graph: constants as sliders, curves, parametric curves, and the axes as the view", () => {
    const graph = graphFromPlot(JSON.stringify({ constants: { omega: 2 }, curves: [{ y: "sin(omega*x)", hue: "teal" }], parametric: [{ x: "cos(t)", y: "sin(t)", t: [0, 3] }], x: { min: -1, max: 4 }, y: { min: -2, max: 2 } }));
    expect(graph.items.map((entry) => entry.text)).toEqual(["omega = 2", "y = sin(omega*x)", "(cos(t), sin(t))"]);
    expect(graph.items[0]).toMatchObject({ min: 0, max: 5 });
    expect(graph.items[1].hue).toBe("teal");
    expect(graph.items[2]).toMatchObject({ from: 0, to: 3 });
    expect(graph.view).toEqual({ xmin: -1, xmax: 4, ymin: -2, ymax: 2 });
    const { lines } = readGraph(graph.items);
    expect(lines.every((line) => line.kind !== "error")).toBe(true);
  });

  it("turns a reply's Markdown into a note with its formulas as formula nodes", () => {
    const note = noteFromMarkdown("## Gauss\n\nThe sum is $\\frac{n(n+1)}{2}$.\n\n$$\\sum_{k=1}^n k$$\n\n- one\n- two");
    expect(note.doc.content?.map((node) => node.type)).toEqual(["heading", "paragraph", "blockMath", "bulletList"]);
    expect(note.doc.content?.[1].content?.[1]).toEqual({ type: "inlineMath", attrs: { latex: "\\frac{n(n+1)}{2}" } });
  });

  it("reads older content in the current format", () => {
    expect(readContent("code", { code: "x = 1", lang: "python" })).toEqual({ format: "axya.code", version: 1, language: "python", source: "x = 1" });
    expect(readContent("whiteboard", null).pages).toHaveLength(1);
    expect(readContent("graph", { view: { xmin: 1, xmax: 0, ymin: 0, ymax: 1 }, items: [] }).view.xmin).toBe(-10);
  });

  it("titles a panel from the first words of its text", () => {
    expect(titleFrom("## The spectral theorem\n\nEvery normal operator...", "Note")).toBe("The spectral theorem");
    expect(titleFrom("   ", "Note")).toBe("Note");
  });
});
