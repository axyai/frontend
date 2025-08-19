/* Axya's quick preset tasks for a fresh chat, shown under Home's composer as a stack of four pills, one per line (no more, so the page stays calm): each names the task, says in a few words what it does, and starts a chat with its prompt. `icon` names a glyph from the icon set (ChatRoute maps it). */
export type Starter = { label: string; detail: string; icon: "paper" | "proof" | "search" | "check" | "learn" | "cards" | "lean" | "write"; prompt: string };

export const axyaStarters: Starter[] = [
  {
    label: "Summarize a paper",
    detail: "The main result and the proof strategy",
    icon: "paper",
    prompt: "/arxiv 2402.01173 Summarize the main result and the proof strategy.",
  },
  {
    label: "Explain a proof",
    detail: "Step by step, and where it breaks",
    icon: "proof",
    prompt: "Explain the proof of the spectral theorem for symmetric matrices step by step, and say where it fails for non-normal ones.",
  },
  {
    label: "Learn a subject",
    detail: "Taught step by step, with questions",
    icon: "learn",
    prompt: "Teach me Galois theory from the start, step by step, and check my understanding with a question after each idea.",
  },
  {
    label: "Formalize in Lean",
    detail: "A Lean 4 statement and proof",
    icon: "lean",
    prompt: "Formalize in Lean 4 with Mathlib: the sum of the first n odd numbers is n squared. Give the statement and then a proof.",
  },
];
