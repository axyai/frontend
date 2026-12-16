"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { listModels, readAiStatus, savePreferences, type AiStatus } from "@/lib/api/ai";
import { modelName } from "@/lib/ai/model-name";
import { failureSentence } from "@razzui/ui/lib/failure";
import { initialChoice, type ModelChoice, type ModelOption } from "@/lib/axya/ModelChoice";

export type { ModelChoice, ModelOption };

/* The models the signed-in person can chat with, from the backend: GET /ai/status says which providers they hold keys for, whether the platform's own model is included in their plan, and whether the local test model is offered (outside production); GET /ai/models lists each provider's models. The choice is the person's saved preference (PATCH /ai/preferences) when it is still offered, else the first model of the provider the backend would use, else nothing: the composer never names a model the server would not answer with by itself, so it and Settings always say the same thing. It goes with every message as `provider` and `model`. Read once a session; Retry reads again. */

export type ModelGroup = { provider: string; name: string; models: ModelOption[]; error: string | null };
type State = { status: "loading" | "ready" | "error"; error: string | null; groups: ModelGroup[]; choice: ModelChoice | null; ai: AiStatus | null };

const initial: State = { status: "loading", error: null, groups: [], choice: null, ai: null };
let state = initial;
let started = false;
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

const PLATFORM = "platform";
const LOCAL = "local";

async function read() {
  started = true;
  if (state.status === "error") set({ status: "loading", error: null });
  try {
    const ai = await readAiStatus();
    const providers: { id: string; name: string }[] = [
      ...(ai.platform.available ? [{ id: PLATFORM, name: "Axya" }] : []),
      ...ai.keys.map((key) => ({ id: key.provider, name: key.name })),
      ...(ai.local_model ? [{ id: LOCAL, name: "Development" }] : []),
    ];
    const answers = await Promise.allSettled(providers.map((provider) => listModels(provider.id)));
    const groups: ModelGroup[] = providers.map((provider, index) => {
      const answer = answers[index];
      const models =
        answer.status === "fulfilled"
          ? answer.value.models.map((model) => ({ provider: provider.id, providerName: provider.name, id: model.id, name: model.name && model.name !== model.id ? model.name : modelName(model.id), contextTokens: model.context_tokens }))
          : [];
      return { provider: provider.id, name: provider.name, models, error: answer.status === "rejected" ? failureSentence(answer.reason) : null };
    });
    set({ status: "ready", error: null, ai, groups, choice: initialChoice(ai, groups.flatMap((group) => group.models)) });
  } catch (error) {
    set({ status: "error", error: failureSentence(error, "Could not read your models.") });
  }
}

export function retryChatModels() {
  void read();
}

/* Chooses a model for the next messages and saves it as the person's default; a refused save puts the old choice back. */
export function chooseChatModel(choice: ModelChoice) {
  const previous = state.choice;
  set({ choice });
  savePreferences({ provider: choice.provider, model: choice.model }).catch((error: unknown) => {
    set({ choice: previous });
    toast({ title: "Could not save the model", description: failureSentence(error), tone: "failure" });
  });
}

/* The local test model, for the chat's "Use the local test model" when nothing else can answer: chosen and saved like any other, so Settings shows it as the default from then on. */
export function chooseLocalTestModel() {
  const local = state.groups.find((group) => group.provider === LOCAL)?.models[0];
  chooseChatModel({ provider: LOCAL, model: local?.id ?? "local-test-model" });
}

export function useChatModels() {
  useEffect(() => {
    if (!started) void read();
  }, []);
  const snapshot = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => state,
    () => initial,
  );
  const options = snapshot.groups.flatMap((group) => group.models);
  const current = snapshot.choice ? (options.find((option) => option.provider === snapshot.choice?.provider && option.id === snapshot.choice?.model) ?? null) : null;
  return { ...snapshot, options, current };
}

/* The choice as it is now, for the message being sent. */
export const currentChatModel = () => state.choice;
