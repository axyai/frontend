"use client";

import { useEffect, useSyncExternalStore } from "react";

/* The models a chat can run on. Labelled samples for the UI: names and families are real products, the context figures are the published ones at the time of writing, and speed and strengths are editorial. Prices are labelled samples too, in US dollars per million tokens, copied from the product's lib/ai-models-config.ts for the models whose names match it; the others have none and say "Price not listed". Nothing here is called. Axya's own two sit first; the rest are grouped by provider, with a mark from public/brands where one exists. */

export type ModelProvider =
  "axya" | "anthropic" | "openai" | "google" | "deepseek" | "meta" | "mistral";
export type ModelStrength =
  | "Reasoning"
  | "Proofs"
  | "Code"
  | "Vision"
  | "Long context"
  | "Fast"
  | "Open weights";
export type ModelEntry = {
  id: string;
  name: string;
  provider: ModelProvider;
  /* One line, what it is for. */
  description: string;
  /* Context window in thousands of tokens. */
  context: number;
  speed: "Fast" | "Balanced" | "Thorough";
  strengths: ModelStrength[];
  /* Whether the model reasons before answering (shows "Thought for…"). */
  reasoning?: boolean;
  /* Plan gate; Included models run on every plan. */
  tier: "Included" | "Pro";
  /* Shown in the dropdown; the rest are reached through the full panel. */
  featured?: boolean;
  preview?: boolean;
  /* Sample prices in US dollars per million tokens, where the product lists them. */
  pricing?: { input: number; output: number };
};
export const modelProviders: Record<
  ModelProvider,
  { name: string; brand?: string }
> = {
  axya: { name: "Axya" },
  anthropic: { name: "Anthropic", brand: "anthropic" },
  openai: { name: "OpenAI", brand: "openai" },
  google: { name: "Google", brand: "googlegemini" },
  deepseek: { name: "DeepSeek", brand: "deepseek" },
  meta: { name: "Meta", brand: "meta" },
  mistral: { name: "Mistral", brand: "mistralai" },
};

export const modelCatalog: ModelEntry[] = [
  {
    id: "axya-r1",
    name: "Axya R1",
    provider: "axya",
    description: "Reasoning model for proofs and papers",
    context: 200,
    speed: "Thorough",
    strengths: ["Reasoning", "Proofs", "Long context"],
    reasoning: true,
    tier: "Included",
    featured: true,
  },
  {
    id: "axya-fast",
    name: "Axya Fast",
    provider: "axya",
    description: "Quick answers and edits",
    context: 128,
    speed: "Fast",
    strengths: ["Fast", "Code"],
    tier: "Included",
    featured: true,
  },
  {
    id: "claude-opus-4-1",
    name: "Claude Opus 4.1",
    provider: "anthropic",
    description: "Deepest reasoning; long derivations and careful review",
    context: 200,
    speed: "Thorough",
    strengths: ["Reasoning", "Proofs", "Code"],
    reasoning: true,
    tier: "Pro",
    featured: true,
  },
  {
    id: "claude-sonnet-4-5",
    name: "Claude Sonnet 4.5",
    provider: "anthropic",
    description: "Strong everyday model for writing and code",
    context: 200,
    speed: "Balanced",
    strengths: ["Code", "Reasoning", "Vision"],
    reasoning: true,
    tier: "Included",
    featured: true,
    pricing: { input: 3, output: 15 },
  },
  {
    id: "claude-haiku-4-5",
    name: "Claude Haiku 4.5",
    provider: "anthropic",
    description: "Fast drafts and summaries",
    context: 200,
    speed: "Fast",
    strengths: ["Fast", "Vision"],
    tier: "Included",
    pricing: { input: 1, output: 5 },
  },
  {
    id: "gpt-5",
    name: "GPT-5",
    provider: "openai",
    description: "General model with adjustable reasoning effort",
    context: 400,
    speed: "Balanced",
    strengths: ["Reasoning", "Code", "Vision", "Long context"],
    reasoning: true,
    tier: "Pro",
    featured: true,
    pricing: { input: 1.25, output: 10 },
  },
  {
    id: "gpt-5-mini",
    name: "GPT-5 mini",
    provider: "openai",
    description: "Cheaper and quicker for routine questions",
    context: 400,
    speed: "Fast",
    strengths: ["Fast", "Long context"],
    tier: "Included",
  },
  {
    id: "o3",
    name: "o3",
    provider: "openai",
    description: "Reasoning model for hard maths and analysis",
    context: 200,
    speed: "Thorough",
    strengths: ["Reasoning", "Proofs"],
    reasoning: true,
    tier: "Pro",
    pricing: { input: 2, output: 8 },
  },
  {
    id: "gemini-2-5-pro",
    name: "Gemini 2.5 Pro",
    provider: "google",
    description: "Very long context; whole theses and data sets at once",
    context: 1000,
    speed: "Balanced",
    strengths: ["Long context", "Vision", "Reasoning"],
    reasoning: true,
    tier: "Pro",
    featured: true,
    pricing: { input: 1.25, output: 10 },
  },
  {
    id: "gemini-2-5-flash",
    name: "Gemini 2.5 Flash",
    provider: "google",
    description: "Fast with the same long context",
    context: 1000,
    speed: "Fast",
    strengths: ["Fast", "Long context", "Vision"],
    tier: "Included",
    pricing: { input: 0.3, output: 2.5 },
  },
  {
    id: "deepseek-r1",
    name: "DeepSeek R1",
    provider: "deepseek",
    description: "Open reasoning model; shows its full chain of thought",
    context: 128,
    speed: "Thorough",
    strengths: ["Reasoning", "Proofs", "Open weights"],
    reasoning: true,
    tier: "Included",
    pricing: { input: 0.7, output: 2.5 },
  },
  {
    id: "deepseek-v3",
    name: "DeepSeek V3",
    provider: "deepseek",
    description: "Open general model, strong at code",
    context: 128,
    speed: "Balanced",
    strengths: ["Code", "Open weights"],
    tier: "Included",
  },
  {
    id: "llama-4-maverick",
    name: "Llama 4 Maverick",
    provider: "meta",
    description: "Open multimodal model with a large context",
    context: 1000,
    speed: "Balanced",
    strengths: ["Open weights", "Vision", "Long context"],
    tier: "Included",
    pricing: { input: 0.15, output: 0.6 },
  },
  {
    id: "mistral-large",
    name: "Mistral Large",
    provider: "mistral",
    description: "European general model, good at multilingual work",
    context: 128,
    speed: "Balanced",
    strengths: ["Code", "Open weights"],
    tier: "Included",
  },
];

export const modelById = (id: string) =>
  modelCatalog.find((entry) => entry.id === id) ?? modelCatalog[0];

/* The plain option list for settings selects that only need a name. */
export const modelOptions = modelCatalog.map((entry) => ({
  value: entry.id,
  label: entry.name,
  description: entry.description,
}));

export const formatContext = (thousands: number) =>
  thousands >= 1000 ? `${thousands / 1000}M` : `${thousands}K`;

const enabledList: ModelEntry[] = modelCatalog;
const inUse = new Map<string, number>();
let lockVersion = 0;
const modelListeners = new Set<() => void>();
const subscribeModels = (listener: () => void) => {
  modelListeners.add(listener);
  return () => {
    modelListeners.delete(listener);
  };
};
const notifyModels = () => modelListeners.forEach((listener) => listener());

export function useEnabledModels(): ModelEntry[] {
  return useSyncExternalStore(subscribeModels, () => enabledList, () => modelCatalog);
}

/* Marks a model as in use for as long as the calling component is mounted (a ModelPicker's or ChatSettings' current model). */
export function useModelInUse(id: string | null | undefined) {
  useEffect(() => {
    if (!id) return;
    inUse.set(id, (inUse.get(id) ?? 0) + 1);
    lockVersion += 1;
    notifyModels();
    return () => {
      const count = (inUse.get(id) ?? 1) - 1;
      if (count > 0) inUse.set(id, count);
      else inUse.delete(id);
      lockVersion += 1;
      notifyModels();
    };
  }, [id]);
}

/* The mark in public/brands for each provider the backend takes keys for (GET /ai/providers ids); a provider without one draws no mark. */
export const providerBrands: Record<string, string | undefined> = {
  anthropic: "anthropic",
  openai: "openai",
  gemini: "googlegemini",
  mistral: "mistralai",
  deepseek: "deepseek",
};

/* A context size in tokens as the settings rows write it: 200K, 1M. */
export function formatTokens(tokens: number) {
  if (tokens >= 1_000_000) return `${Number((tokens / 1_000_000).toFixed(1))}M`;
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}K`;
  return tokens.toLocaleString("en-US");
}
