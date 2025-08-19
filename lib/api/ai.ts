import { apiFetch } from "@/lib/api/http";

/* The assistant's settings: /ai/*. A person's own keys per provider (never read back: only the provider, the last four characters, and dates), the models a provider offers them, their defaults, and their usage. */

export type AiProvider = { id: string; name: string; key_url: string | null; key_prefix: string | null; needs_base_url: boolean };
export type AiKey = { provider: string; name: string; last4: string; base_url: string | null; created_at: string; last_used_at: string | null };
export type AiModel = { id: string; name: string; context_tokens: number | null; max_output_tokens: number | null; tools: boolean | null; suggested: string | null };
export type AiPreferences = { provider: string | null; model: string | null; temperature: number | null; max_output_tokens: number | null; system_note: string | null };
export type KeySource = "own" | "platform" | "local";
export type AiStatus = {
  available: boolean;
  provider: string | null;
  source: KeySource | null;
  reason: "no_key" | null;
  upgrade: boolean;
  actions: ("add_key" | "upgrade" | "use_local")[];
  can_store_keys: boolean;
  keys_message: string | null;
  platform: { enabled: boolean; configured: boolean; included: boolean; available: boolean; model: string | null };
  keys: AiKey[];
  preferences: AiPreferences;
  local_model: boolean;
};
export type UsageRow = { provider: string; model: string; key_source: KeySource | null; calls: number; requests: number; input_tokens: number; output_tokens: number; last_used_at: string | null };
export type UsageSummary = { from: string; to: string; totals: { calls: number; input_tokens: number; output_tokens: number }; by_model: UsageRow[] };

export const readAiStatus = () => apiFetch<AiStatus>("/ai/status");
export const listProviders = () => apiFetch<AiProvider[]>("/ai/providers");
export const listKeys = () => apiFetch<{ keys: AiKey[] }>("/ai/keys");
/* Checks the key with one real call to the provider before storing it. */
export const saveKey = (provider: string, key: string, baseUrl?: string) =>
  apiFetch<AiKey & { models: number }>(`/ai/keys/${encodeURIComponent(provider)}`, { method: "PUT", body: baseUrl ? { key, base_url: baseUrl } : { key } });
export const removeKey = (provider: string) => apiFetch<void>(`/ai/keys/${encodeURIComponent(provider)}`, { method: "DELETE" });
export const listModels = (provider: string, refresh = false) => apiFetch<{ provider: string; models: AiModel[] }>("/ai/models", { query: { provider, refresh: refresh ? 1 : undefined } });
export const readPreferences = () => apiFetch<AiPreferences>("/ai/preferences");
export const savePreferences = (patch: Partial<AiPreferences>) => apiFetch<AiPreferences>("/ai/preferences", { method: "PATCH", body: patch });
export const readUsage = (from?: string, to?: string) => apiFetch<UsageSummary>("/ai/usage", { query: { from, to } });
