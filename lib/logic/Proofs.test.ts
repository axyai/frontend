import { describe, expect, it } from "vitest";
import { parseFitch } from "./Fitch";
import { parseProofTree, checkSequentStep, parseSequent, canonicalSequentRule } from "./ProofTree";
import { parseFormula } from "@razzui/ui/lib/logic/Propositional";
import { canonicalRule, checkStep } from "./Rules";

const f = (source: string) => {
  const parsed = parseFormula(source);
  if (!parsed.ok) throw new Error(parsed.message);
  return parsed.formula;
};

describe("Propositional", () => {
  it("reads TeX connectives", () => {
    expect(parseFormula(String.raw`p \to (q \land \lnot r)`).ok).toBe(true);
    expect(parseFormula(String.raw`\top \lor \bot`).ok).toBe(true);
    expect(parseFormula("p ⊃ q ≡ ¬q ⊃ ¬p").ok).toBe(true);
  });
});

describe("Rules", () => {
  it("reads rule names the ways they are written", () => {
    expect(canonicalRule("->I")).toBe("→I");
    expect(canonicalRule(String.raw`{\to}\mathrm{I}`)).toBe("→I");
    expect(canonicalRule(String.raw`\to E`)).toBe("→E");
    expect(canonicalRule("impI")).toBe("→I");
    expect(canonicalRule("MP")).toBe("→E");
    expect(canonicalRule("∧E1")).toBe("∧E");
    expect(canonicalRule("and-intro")).toBe("∧I");
    expect(canonicalRule("¬I")).toBe("¬I");
    expect(canonicalRule("~E")).toBe("¬E");
    expect(canonicalRule("EFQ")).toBe("⊥E");
    expect(canonicalRule("RAA")).toBe("RAA");
    expect(canonicalRule("∨E")).toBe("∨E");
    expect(canonicalRule("→I^1")).toBe("→I");
    expect(canonicalRule("induction")).toBeNull();
  });

  it("accepts instances and flags steps that are not", () => {
    expect(checkStep("→E", [{ formula: f("p") }, { formula: f("p -> q") }], f("q")).status).toBe("ok");
    expect(checkStep("→E", [{ formula: f("q") }, { formula: f("p -> q") }], f("p")).status).toBe("bad");
    expect(checkStep("∧I", [{ formula: f("p") }, { formula: f("q") }], f("q & p")).status).toBe("ok");
    expect(checkStep("∧E", [{ formula: f("p & q") }], f("r")).status).toBe("bad");
    expect(checkStep("→I", [{ formula: f("q"), assumes: [f("p")] }], f("p -> q")).status).toBe("ok");
    expect(checkStep("→I", [{ formula: f("q"), assumes: [f("r")] }], f("p -> q")).status).toBe("bad");
    expect(checkStep("¬I", [{ formula: f("⊥"), assumes: [f("p")] }], f("~p")).status).toBe("ok");
    expect(checkStep("RAA", [{ formula: f("⊥"), assumes: [f("~p")] }], f("p")).status).toBe("ok");
    expect(checkStep("∨E", [{ formula: f("p | q") }, { formula: f("r"), assumes: [f("p")] }, { formula: f("r"), assumes: [f("q")] }], f("r")).status).toBe("ok");
    expect(checkStep("LEM", [], f("p | ~p")).status).toBe("ok");
    expect(checkStep("induction", [], f("p")).status).toBe("unchecked");
  });
});

const syllogism = JSON.stringify({
  formula: "p -> r",
  rule: "->I",
  discharge: "1",
  from: [{ formula: "r", rule: "->E", from: [{ formula: "q", rule: "->E", from: [{ formula: "p", assume: "1" }, { formula: "p -> q" }] }, { formula: "q -> r" }] }],
});

describe("Natural deduction trees", () => {
  it("checks a correct proof of the hypothetical syllogism", () => {
    const tree = parseProofTree(syllogism, "nd");
    if (!tree.ok) throw new Error(tree.message);
    expect(tree.value).toMatchObject({ steps: 3, checked: 3, flagged: 0, unchecked: 0 });
  });

  it("flags a step that is not an instance and an assumption never discharged", () => {
    const broken = JSON.stringify({ formula: "q -> p", rule: "->I", discharge: "1", from: [{ formula: "q", rule: "->E", from: [{ formula: "p", assume: "1" }, { formula: "p -> q" }] }] });
    const tree = parseProofTree(broken, "nd");
    if (!tree.ok) throw new Error(tree.message);
    expect(tree.value.flagged).toBe(1);
    expect(tree.value.root.check).toMatchObject({ status: "bad" });
    const open = parseProofTree(JSON.stringify({ formula: "q", rule: "->E", from: [{ formula: "p", assume: "1" }, { formula: "p -> q" }] }), "nd");
    if (!open.ok) throw new Error(open.message);
    expect(open.value.root.premises[0].problem).toMatch(/never discharged/);
  });

  it("says what is wrong with a malformed tree", () => {
    expect(parseProofTree("{ formula: p }", "nd")).toMatchObject({ ok: false });
    expect(parseProofTree('{"rule": "->I"}', "nd")).toMatchObject({ ok: false, message: expect.stringContaining("formula") });
    expect(parseProofTree('{"formula": "p", "from": {"formula": "q"}}', "nd")).toMatchObject({ ok: false });
  });
});

describe("Sequent calculus", () => {
  it("reads sequents with contexts", () => {
    const sequent = parseSequent("Γ, p -> q |- q, Δ");
    expect(typeof sequent).not.toBe("string");
    expect(parseSequent("p q")).toMatch(/turnstile/);
  });

  it("reads rule names", () => {
    expect(canonicalSequentRule("→R")).toBe("→R");
    expect(canonicalSequentRule("R->")).toBe("→R");
    expect(canonicalSequentRule("andL")).toBe("∧L");
    expect(canonicalSequentRule("Ax")).toBe("Ax");
    expect(canonicalSequentRule("WL")).toBe("WL");
    expect(canonicalSequentRule("cut")).toBe("Cut");
  });

  it("checks each rule's instances", () => {
    const s = (text: string) => parseSequent(text) as Exclude<ReturnType<typeof parseSequent>, string>;
    expect(checkSequentStep("→R", [s("p |- q")], s("|- p -> q")).status).toBe("ok");
    expect(checkSequentStep("→L", [s("|- p"), s("q |- q")], s("p -> q |- q")).status).toBe("ok");
    expect(checkSequentStep("→L", [s("|- q"), s("q |- q")], s("p -> q |- q")).status).toBe("bad");
    expect(checkSequentStep("→L", [s("p |- p"), s("p, q |- q")], s("p, p -> q |- q")).status).toBe("ok");
    expect(checkSequentStep("∧L", [s("p, q |- p")], s("p & q |- p")).status).toBe("ok");
    expect(checkSequentStep("∧R", [s("Γ |- p"), s("Γ |- q")], s("Γ |- p & q")).status).toBe("ok");
    expect(checkSequentStep("∨R", [s("|- p, ~p")], s("|- p | ~p")).status).toBe("ok");
    expect(checkSequentStep("¬R", [s("p |- p")], s("|- p, ~p")).status).toBe("ok");
    expect(checkSequentStep("Ax", [], s("Γ, p |- p")).status).toBe("ok");
    expect(checkSequentStep("Ax", [], s("p |- q")).status).toBe("bad");
    expect(checkSequentStep("WL", [s("|- p")], s("q |- p")).status).toBe("ok");
    expect(checkSequentStep("Cut", [s("|- p"), s("p |- q")], s("|- q")).status).toBe("ok");
  });

  it("checks a whole proof of the excluded middle", () => {
    const proof = JSON.stringify({ sequent: "|- p | ~p", rule: "∨R", from: [{ sequent: "|- p, ~p", rule: "¬R", from: [{ sequent: "p |- p", rule: "Ax" }] }] });
    const tree = parseProofTree(proof, "sequent");
    if (!tree.ok) throw new Error(tree.message);
    expect(tree.value).toMatchObject({ steps: 3, checked: 3, flagged: 0 });
  });
});

describe("Fitch proofs", () => {
  const proof = ["1 | p -> q        premise", "2 | q -> r        premise", "3 | | p           assumption", "4 | | q           ->E 1, 3", "5 | | r           ->E 2, 4", "6 | p -> r        ->I 3-5"].join("\n");

  it("checks a correct proof", () => {
    const read = parseFitch(proof);
    if (!read.ok) throw new Error(read.message);
    expect(read.value).toMatchObject({ premises: 2, checked: 3, flagged: 0, unchecked: 0 });
    expect(read.value.lines.map((line) => line.depth)).toEqual([0, 0, 1, 1, 1, 0]);
  });

  it("flags a line cited from a closed subproof and a wrong range", () => {
    const bad = parseFitch([proof, "7 | r             R 5"].join("\n"));
    if (!bad.ok) throw new Error(bad.message);
    expect(bad.value.lines[6].check).toMatchObject({ status: "bad", message: expect.stringContaining("closed") });
    const range = parseFitch(proof.replace("->I 3-5", "->I 3-4"));
    if (!range.ok) throw new Error(range.message);
    expect(range.value.lines[5].check).toMatchObject({ status: "bad" });
  });

  it("checks a proof by contradiction with negation rules", () => {
    const read = parseFitch(["1 | p          premise", "2 | | ~p       assumption", "3 | | ⊥        ~E 1, 2", "4 | ~~p        ~I 2-3"].join("\n"));
    if (!read.ok) throw new Error(read.message);
    expect(read.value).toMatchObject({ checked: 2, flagged: 0 });
  });

  it("needs a justification on each line", () => {
    expect(parseFitch("1 | p")).toMatchObject({ ok: false, message: expect.stringContaining("justification") });
  });
});
