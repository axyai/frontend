import { failed, finite, isRecord, readJsonObject, text, type Read } from "./Json";

/* The learning artifacts, from Thry Tutor's harness (harness/ beside this checkout): a proof walked through step by step, a derivation as a chain of lines with their reasons, a quiz the reader answers before seeing the answers, and flashcards the reader can keep and review (backend/src/cards). Each is one JSON object; every string is Markdown with $math$, except a derivation's lines, which are display TeX. Each reader keeps what reads and says in one sentence what does not, the same way the other artifact readers do. No React. */

export const learningLimits = { steps: 40, lines: 40, questions: 12, choices: 8, takeaways: 5, cards: 30, side: 4000 };

export const stepKinds = ["setup", "assume", "deduce", "case", "contradiction", "conclude"] as const;
export type StepKind = (typeof stepKinds)[number];

export type WalkStep = { claim: string; why?: string; uses: number[]; kind?: StepKind; detail?: string };
export type Walkthrough = { title?: string; statement?: string; idea?: string; steps: WalkStep[]; takeaways: string[] };

export type DerivationLine = { tex: string; reason?: string };
export type DerivationChain = { title?: string; start: string; steps: DerivationLine[]; result?: string };

/* A question is multiple choice when it has choices (its answer is a choice's index from 0), and open otherwise (its answer is the model answer the reader compares theirs with). */
export type QuizQuestion = { prompt: string; choices?: string[]; answer: number | string; explanation?: string };
export type Quiz = { title?: string; questions: QuizQuestion[] };

const strings = (value: unknown, limit: number) => (Array.isArray(value) ? value.map(text).filter((entry): entry is string => Boolean(entry)).slice(0, limit) : []);

export function parseWalkthrough(content: string): Read<Walkthrough> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const spec = body.value;
  if (!Array.isArray(spec.steps) || spec.steps.length === 0) return failed('"steps" lists the proof\'s steps, each {"claim", "why"}.');
  if (spec.steps.length > learningLimits.steps) return failed(`A walkthrough shows up to ${learningLimits.steps} steps.`);
  const steps: WalkStep[] = [];
  for (const [index, raw] of spec.steps.entries()) {
    if (!isRecord(raw)) return failed(`Step ${index + 1} is not an object.`);
    const claim = text(raw.claim);
    if (!claim) return failed(`Step ${index + 1} has no "claim".`);
    const uses = Array.isArray(raw.uses) ? raw.uses.map(finite).filter((n): n is number => n !== undefined && Number.isInteger(n)) : [];
    const later = uses.find((n) => n < 1 || n > index);
    if (later !== undefined) return failed(`Step ${index + 1} uses step ${later}, which is not an earlier step.`);
    const kind = stepKinds.find((entry) => entry === raw.kind);
    steps.push({ claim, why: text(raw.why), uses, kind, detail: text(raw.detail) });
  }
  return { ok: true, value: { title: text(spec.title), statement: text(spec.statement), idea: text(spec.idea), steps, takeaways: strings(spec.takeaways, learningLimits.takeaways) } };
}

export function parseDerivation(content: string): Read<DerivationChain> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const spec = body.value;
  const start = text(spec.start);
  if (!start) return failed('"start" is the first line, as TeX.');
  if (!Array.isArray(spec.steps) || spec.steps.length === 0) return failed('"steps" lists the next lines, each {"tex", "reason"}.');
  if (spec.steps.length > learningLimits.lines) return failed(`A derivation shows up to ${learningLimits.lines} lines.`);
  const steps: DerivationLine[] = [];
  for (const [index, raw] of spec.steps.entries()) {
    if (!isRecord(raw)) return failed(`Line ${index + 2} is not an object.`);
    const tex = text(raw.tex);
    if (!tex) return failed(`Line ${index + 2} has no "tex".`);
    steps.push({ tex, reason: text(raw.reason) });
  }
  return { ok: true, value: { title: text(spec.title), start, steps, result: text(spec.result) } };
}

export function parseQuiz(content: string): Read<Quiz> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const spec = body.value;
  if (!Array.isArray(spec.questions) || spec.questions.length === 0) return failed('"questions" lists the questions, each {"prompt", "answer"}.');
  if (spec.questions.length > learningLimits.questions) return failed(`A quiz holds up to ${learningLimits.questions} questions.`);
  const questions: QuizQuestion[] = [];
  for (const [index, raw] of spec.questions.entries()) {
    const number = index + 1;
    if (!isRecord(raw)) return failed(`Question ${number} is not an object.`);
    const prompt = text(raw.prompt);
    if (!prompt) return failed(`Question ${number} has no "prompt".`);
    const explanation = text(raw.explanation);
    if (raw.choices !== undefined) {
      const choices = strings(raw.choices, learningLimits.choices + 1);
      if (choices.length < 2) return failed(`Question ${number} needs at least two choices.`);
      if (choices.length > learningLimits.choices) return failed(`Question ${number} has more than ${learningLimits.choices} choices.`);
      const answer = finite(raw.answer);
      if (answer === undefined || !Number.isInteger(answer) || answer < 0 || answer >= choices.length) return failed(`Question ${number}'s "answer" is the index of the right choice, from 0 to ${choices.length - 1}.`);
      questions.push({ prompt, choices, answer, explanation });
    } else {
      const answer = text(raw.answer);
      if (!answer) return failed(`Question ${number} has no "answer".`);
      questions.push({ prompt, answer, explanation });
    }
  }
  return { ok: true, value: { title: text(spec.title), questions } };
}

/* What the reader did with one question: whether it went right, the choice they pressed, or what they wrote. */
export type QuizOutcome = { right: boolean; picked?: number; attempt?: string };

/* What the reader did in a finished quiz, as the message that tells the tutor: each question, what they chose or wrote, and how it went, so the next reply can respond to it. */
export function quizReport(quiz: Quiz, outcomes: Record<number, QuizOutcome>): string {
  const clip = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);
  const lines = quiz.questions.map((question, index) => {
    const outcome = outcomes[index];
    const prompt = clip(question.prompt.replace(/\s+/g, " ").trim(), 160);
    if (!outcome) return `${index + 1}. ${prompt}: not answered.`;
    if (question.choices && outcome.picked !== undefined) return `${index + 1}. ${prompt} I chose ${String.fromCharCode(65 + outcome.picked)} (${clip(question.choices[outcome.picked], 120)}), which was ${outcome.right ? "right" : "wrong"}.`;
    const attempt = outcome.attempt?.trim();
    return `${index + 1}. ${prompt} ${attempt ? `I wrote: "${clip(attempt.replace(/\s+/g, " "), 400)}".` : "I did not write an answer."} Compared with the answer, ${outcome.right ? "I had it" : "I did not have it yet"}.`;
  });
  const right = Object.values(outcomes).filter((outcome) => outcome.right).length;
  return [`My answers to the quiz${quiz.title ? ` "${quiz.title}"` : ""}, ${right} of ${quiz.questions.length} right:`, ...lines].join("\n");
}

/* Flashcards: a front to recall from and a back to check against, each Markdown with $math$. */
export type FlashcardSides = { front: string; back: string };
export type Flashcards = { title?: string; cards: FlashcardSides[] };

export function parseFlashcards(content: string): Read<Flashcards> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const spec = body.value;
  if (!Array.isArray(spec.cards) || spec.cards.length === 0) return failed('"cards" lists the cards, each {"front", "back"}.');
  if (spec.cards.length > learningLimits.cards) return failed(`A block holds up to ${learningLimits.cards} cards.`);
  const cards: FlashcardSides[] = [];
  for (const [index, raw] of spec.cards.entries()) {
    if (!isRecord(raw)) return failed(`Card ${index + 1} is not an object.`);
    const front = text(raw.front);
    const back = text(raw.back);
    if (!front || !back) return failed(`Card ${index + 1} needs a "front" and a "back".`);
    if (front.length > learningLimits.side || back.length > learningLimits.side) return failed(`Card ${index + 1} is longer than ${learningLimits.side.toLocaleString("en-US")} characters on a side.`);
    cards.push({ front, back });
  }
  return { ok: true, value: { title: text(spec.title), cards } };
}
