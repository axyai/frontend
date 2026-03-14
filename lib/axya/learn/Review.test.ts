import { describe, expect, it } from "vitest";
import { reviewClaims, reviewMessage } from "./Review";

const at = (day: number) => `2026-11-${String(day).padStart(2, "0")}T00:00:00.000Z`;
const knowledge = {
  propositions: [
    { id: "a", text: "A symmetric matrix has real eigenvalues.", state: "held" as const, evidence: 2, updated_at: at(1) },
    { id: "b", text: "The determinant is the product of the eigenvalues.", state: "missing" as const, evidence: 1, updated_at: at(9) },
    { id: "c", text: "Eigenvectors of distinct eigenvalues are orthogonal for a symmetric matrix.", state: "shaky" as const, evidence: 3, updated_at: at(2) },
    { id: "d", text: "Trace is the sum of the eigenvalues.", state: "unknown" as const, evidence: 0, updated_at: at(10) },
  ],
  chains: [],
};

describe("reviewing what is shaky", () => {
  it("takes shaky claims before missing ones, newest first, and leaves out what is held or unmeasured", () => {
    expect(reviewClaims(knowledge)).toEqual([knowledge.propositions[2].text, knowledge.propositions[1].text]);
  });

  it("narrows to claims that mention every word typed", () => {
    expect(reviewClaims(knowledge, "determinant")).toEqual([knowledge.propositions[1].text]);
    expect(reviewClaims(knowledge, "determinant symmetric")).toEqual([]);
  });

  it("writes them as the learner's message, one per line", () => {
    expect(reviewMessage(["x", "y"])).toBe("I'd like to practice what I'm shaky on or missing:\n\n- x\n- y");
  });
});
