import { describe, expect, it } from "vitest";
import { compileFormula, evaluateFormula, FormulaError, readConstants } from "./Formula";

describe("Formula", () => {
  it("follows the usual precedence", () => {
    expect(evaluateFormula("1 + 2 * 3")).toBe(7);
    expect(evaluateFormula("-2^2")).toBe(-4);
    expect(evaluateFormula("2^3^2")).toBe(512);
    expect(evaluateFormula("2**10")).toBe(1024);
    expect(evaluateFormula("(1 + 2) * 3")).toBe(9);
    expect(evaluateFormula("7 % 4")).toBe(3);
    expect(evaluateFormula("2^-1")).toBe(0.5);
  });

  it("reads exponents, constants, and juxtaposed numbers", () => {
    expect(evaluateFormula("6.62607015e-34")).toBe(6.62607015e-34);
    expect(evaluateFormula("2pi")).toBeCloseTo(2 * Math.PI, 15);
    expect(evaluateFormula("3(1 + 1)")).toBe(6);
    expect(evaluateFormula("π/2")).toBeCloseTo(Math.PI / 2, 15);
    expect(evaluateFormula("e")).toBe(Math.E);
  });

  it("calls functions with the right number of values", () => {
    expect(evaluateFormula("sqrt(16)")).toBe(4);
    expect(evaluateFormula("log(e)")).toBe(1);
    expect(evaluateFormula("log10(1000)")).toBeCloseTo(3, 12);
    expect(evaluateFormula("atan2(1, 1)")).toBeCloseTo(Math.PI / 4, 15);
    expect(evaluateFormula("max(1, 5, 3)")).toBe(5);
    expect(() => evaluateFormula("sin(1, 2)")).toThrow(FormulaError);
    expect(() => evaluateFormula("frobnicate(1)")).toThrow(/not a function/);
  });

  it("compiles over variables and refuses unknown names", () => {
    const f = compileFormula("a * x^2 + t", ["x", "t"], { a: 2 });
    expect(f(3, 1)).toBe(19);
    expect(() => compileFormula("y + 1", ["x"])).toThrow(/"y" is not defined/);
  });

  it("never evaluates code", () => {
    expect(() => evaluateFormula("alert(1)")).toThrow(FormulaError);
    expect(() => evaluateFormula("constructor")).toThrow(/not defined/);
    expect(() => evaluateFormula("1; 2")).toThrow(FormulaError);
    expect(() => evaluateFormula("x => x")).toThrow(FormulaError);
  });

  it("says where a formula stops", () => {
    expect(() => evaluateFormula("(1 + 2")).toThrow(/not closed/);
    expect(() => evaluateFormula("1 +")).toThrow(/ends where a value should be/);
    expect(() => evaluateFormula("1 2")).toThrow(/needs an operator/);
  });

  it("reads constants in order, each from the ones before it", () => {
    const { scope, error } = readConstants({ h: 6.62607015e-34, c: 299792458, hc: "h*c" });
    expect(error).toBeUndefined();
    expect(scope.hc).toBe(6.62607015e-34 * 299792458);
    expect(readConstants({ a: "b + 1" }).error).toMatch(/constant a/);
  });
});
