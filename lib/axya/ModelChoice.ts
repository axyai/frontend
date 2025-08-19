import type { AiStatus } from "@/lib/api/ai";

/* Which model the composer names before the person picks one. Pure, so it is tested; lib/axya/ChatModels.ts holds the store around it. */

export type ModelOption = { provider: string; providerName: string; id: string; name: string; contextTokens: number | null };
export type ModelChoice = { provider: string; model: string };

/* The model the composer shows before the person picks one: their saved default when it is still offered, else the first model of the provider the server says it would answer with (GET /ai/status), else none. When the server says nothing can answer, nothing is chosen, even if the local test model is offered: it answers only once chosen. */
export function initialChoice(ai: Pick<AiStatus, "available" | "provider" | "source" | "preferences">, offered: readonly ModelOption[]): ModelChoice | null {
  const saved = ai.preferences.provider && ai.preferences.model ? offered.find((option) => option.provider === ai.preferences.provider && option.id === ai.preferences.model) : undefined;
  const answering = ai.source === "platform" ? "platform" : ai.source === "local" ? "local" : ai.provider;
  const pick = saved ?? (ai.available ? offered.find((option) => option.provider === answering) : undefined);
  return pick ? { provider: pick.provider, model: pick.id } : null;
}
