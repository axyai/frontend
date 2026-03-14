import { apiFetch as request } from "@/lib/api/http";
import type { LearningPath } from "@/lib/api/projects";

/* Learning mode's questions and problems (the backend's ai/learn/learn.controller.ts): where each stands, and answering one. */

/* A question or a problem as its card shows it: the question without its key until it is answered, what the learner gave and the grade after, and the key or the solution once the server reveals it. */
export type QuestionState = {
  call_id: string;
  name: "ask" | "problem";
  message_id: string | null;
  question: Record<string, unknown>;
  answered: boolean;
  grade: "correct" | "incorrect" | "unsure" | "ungraded" | null;
  answer: Record<string, unknown> | null;
  reveal: Record<string, unknown> | null;
};

/* What the learner gives: the chosen option ids, or the written answer (an expression's LaTeX, a number as typed), or that they do not know; with their confidence (0 to 100) and their thinking. */
export type LearnerAnswer = { choice?: string[]; response?: string; unsure?: boolean; confidence?: number; thinking?: string };

/* Plans a learning path to the goal on the person's model; the answer is the new project and its path. Planning takes a model call, so up to a minute. */
export const planPath = (goal: string, model?: { provider?: string; model?: string }) =>
  request<{ project_id: string; path: LearningPath }>("/learn/paths", { method: "POST", body: { goal, ...(model ?? {}) } });

export const listQuestions = (chatId: string, signal?: AbortSignal) => request<QuestionState[]>(`/chats/${encodeURIComponent(chatId)}/learn/questions`, { signal });

/* Opens the problem's next committed hint; the state then shows every hint opened so far. */
export const openHint = (chatId: string, callId: string) => request<QuestionState>(`/chats/${encodeURIComponent(chatId)}/learn/questions/${encodeURIComponent(callId)}/hint`, { method: "POST" });

/* `message` is the learner's next message once every question of the reply is answered, to be sent with learning mode on; null while some still wait. */
export const answerQuestion = (chatId: string, callId: string, answer: LearnerAnswer) =>
  request<{ state: QuestionState; message: string | null }>(`/chats/${encodeURIComponent(chatId)}/learn/questions/${encodeURIComponent(callId)}/answer`, { method: "POST", body: answer });

/* The signed-in person's knowledge graph from learning mode: each proposition with its state from the evidence, and the steps between them (the backend's learner-model.ts). */
export type Knowledge = {
  propositions: { id: string; text: string; state: "held" | "shaky" | "missing" | "unknown"; evidence: number; updated_at: string }[];
  chains: { premises: string[]; conclusion: string }[];
};
export const getKnowledge = (signal?: AbortSignal) => request<Knowledge>("/learn/knowledge", { signal });
