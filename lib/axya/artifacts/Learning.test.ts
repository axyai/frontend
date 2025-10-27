import { describe, expect, it } from "vitest";
import { artifactOfFence, checkArtifact, fenceLabel } from "./Fence";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseDerivation, parseFlashcards, parseQuiz, parseWalkthrough, quizReport } from "./Learning";

const walk = {
  title: "Why $\\sqrt 2$ is irrational",
  statement: "$\\sqrt 2 \\notin \\mathbb Q$.",
  idea: "A fraction in lowest terms cannot have both parts even.",
  steps: [
    { claim: "Suppose $\\sqrt 2 = p/q$ in lowest terms.", why: "For a contradiction.", kind: "assume" },
    { claim: "Then $p^2 = 2q^2$, so $p$ is even.", why: "An odd number squared is odd.", uses: [1] },
    { claim: "So $q$ is even too, a contradiction.", why: "Write $p = 2k$: then $q^2 = 2k^2$.", uses: [1, 2], kind: "contradiction", detail: "Both even contradicts lowest terms." },
  ],
  takeaways: ["Parity arguments end many irrationality proofs."],
};

describe("walkthrough", () => {
  it("reads a proof's steps, kinds, and uses", () => {
    const read = parseWalkthrough(JSON.stringify(walk));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.value.steps).toHaveLength(3);
    expect(read.value.steps[0].kind).toBe("assume");
    expect(read.value.steps[2].uses).toEqual([1, 2]);
    expect(read.value.takeaways).toHaveLength(1);
  });

  it("refuses a step that uses a later one, and a step without a claim", () => {
    const later = { steps: [{ claim: "a", uses: [2] }, { claim: "b" }] };
    expect(parseWalkthrough(JSON.stringify(later))).toEqual({ ok: false, message: "Step 1 uses step 2, which is not an earlier step." });
    expect(parseWalkthrough(JSON.stringify({ steps: [{ why: "x" }] }))).toEqual({ ok: false, message: 'Step 1 has no "claim".' });
    expect(parseWalkthrough("{}").ok).toBe(false);
  });

  it("drops a kind it does not know", () => {
    const read = parseWalkthrough(JSON.stringify({ steps: [{ claim: "a", kind: "lemma" }] }));
    expect(read.ok && read.value.steps[0].kind).toBeUndefined();
  });
});

describe("derivation", () => {
  it("reads the start and the lines with their reasons", () => {
    const read = parseDerivation(JSON.stringify({ start: "x^2 - 5x + 6 = 0", steps: [{ tex: "(x - 2)(x - 3) = 0", reason: "factor" }, { tex: "x = 2 \\text{ or } x = 3" }] }));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.value.steps[1].reason).toBeUndefined();
  });

  it("says which line is missing its TeX", () => {
    expect(parseDerivation(JSON.stringify({ start: "a", steps: [{ reason: "b" }] }))).toEqual({ ok: false, message: 'Line 2 has no "tex".' });
    expect(parseDerivation(JSON.stringify({ steps: [{ tex: "a" }] })).ok).toBe(false);
  });
});

describe("quiz", () => {
  it("reads multiple choice and open questions", () => {
    const read = parseQuiz(JSON.stringify({ questions: [{ prompt: "$\\frac{d}{dx} x^3$?", choices: ["$x^2$", "$3x^2$"], answer: 1, explanation: "The power rule." }, { prompt: "State the mean value theorem.", answer: "There is a $c$ with $f'(c) = \\frac{f(b) - f(a)}{b - a}$." }] }));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.value.questions[0].answer).toBe(1);
    expect(read.value.questions[1].choices).toBeUndefined();
  });

  it("refuses an answer that is not one of the choices", () => {
    expect(parseQuiz(JSON.stringify({ questions: [{ prompt: "p", choices: ["a", "b"], answer: 2 }] }))).toEqual({ ok: false, message: `Question 1's "answer" is the index of the right choice, from 0 to 1.` });
    expect(parseQuiz(JSON.stringify({ questions: [{ prompt: "p", choices: ["a"], answer: 0 }] })).ok).toBe(false);
    expect(parseQuiz(JSON.stringify({ questions: [{ prompt: "p" }] })).ok).toBe(false);
  });
});

describe("fences", () => {
  it("maps each fence to its kind, and checks it with its reader", () => {
    expect(artifactOfFence("walkthrough", JSON.stringify(walk))).toEqual({ type: "walkthrough", content: JSON.stringify(walk) });
    expect(artifactOfFence("proof-walkthrough", "{}")?.type).toBe("walkthrough");
    expect(artifactOfFence("derivation", "{}")?.type).toBe("derivation");
    expect(artifactOfFence("quiz", "{}")?.type).toBe("quiz");
    expect(checkArtifact({ type: "walkthrough", content: JSON.stringify(walk) }, true)).toBeNull();
    expect(checkArtifact({ type: "quiz", content: "{}" })).not.toBeNull();
    expect(fenceLabel("walkthrough")).toBe("Proof walkthrough");
  });
});

describe("quiz report", () => {
  it("tells the tutor what was chosen, written, and how it went", () => {
    const read = parseQuiz(JSON.stringify({ title: "Primes", questions: [{ prompt: "Which is prime?", choices: ["$9$", "$13$"], answer: 1 }, { prompt: "Define infinite.", answer: "No finite size." }, { prompt: "Skipped?", answer: "x" }] }));
    if (!read.ok) throw new Error(read.message);
    const report = quizReport(read.value, { 0: { right: false, picked: 0 }, 1: { right: true, attempt: "  has no\nfinite size " } });
    expect(report.split("\n")).toEqual([
      'My answers to the quiz "Primes", 1 of 3 right:',
      "1. Which is prime? I chose A ($9$), which was wrong.",
      '2. Define infinite. I wrote: "has no finite size". Compared with the answer, I had it.',
      "3. Skipped?: not answered.",
    ]);
  });
});

/* The local test model's first reply in learning mode (backend/src/ai/local-model-artifacts.ts) must read here, like its other scripted answers. */
const backendArtifacts = resolve(__dirname, "../../../../backend/src/ai/local-model-artifacts.ts");
describe.skipIf(!existsSync(backendArtifacts))("learning mode's local answer", () => {
  it("reads its quiz", async () => {
    const { LOCAL_LEARNING_START } = (await import(backendArtifacts)) as { LOCAL_LEARNING_START: string };
    const body = /```quiz\n([\s\S]*?)\n```/.exec(LOCAL_LEARNING_START)?.[1] ?? "";
    expect(parseQuiz(body).ok).toBe(true);
  });
});

describe("flashcards", () => {
  it("reads cards, and says which one lacks a side", () => {
    const read = parseFlashcards(JSON.stringify({ title: "Calculus", cards: [{ front: "$\\frac{d}{dx} \\sin x$", back: "$\\cos x$" }] }));
    expect(read.ok && read.value.cards).toEqual([{ front: "$\\frac{d}{dx} \\sin x$", back: "$\\cos x$" }]);
    expect(parseFlashcards(JSON.stringify({ cards: [{ front: "a", back: "b" }, { front: "c" }] }))).toEqual({ ok: false, message: 'Card 2 needs a "front" and a "back".' });
    expect(parseFlashcards(JSON.stringify({ cards: [] })).ok).toBe(false);
    expect(artifactOfFence("flashcards", "{}")?.type).toBe("cards");
  });
});
