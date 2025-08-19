import { ApiError, apiFetch } from "@/lib/api/http";

/* What a person's plan allows and how much of this month they have used: GET /usage/me (signed in) and GET /billing/limits (public, every plan). The server keeps every limit; these only show them. A limit of null is unlimited by the plan. Months are calendar months in UTC. */

export type PlanId = "free" | "pro" | "max" | "ultra" | "enterprise";
export type MonthlyMeasure = "messages" | "messages_own_key" | "files_uploaded" | "audio_recordings" | "video_seconds";
export type Entitlement = "tools" | "texer" | "connections" | "team_members" | "collaboration" | "premium_models" | "fusion_models";
export type PlanLimits = { messages: number | null; files_per_upload: number | null; upload_bytes: number | null; upload_pages: number | null; audio_recordings: number | null; video_seconds: number | null };
export type HardLimits = { upload_bytes: number; upload_pages: number; files_per_upload: number };
export type MeasureUse = { used: number; limit: number | null; remaining: number | null };

export type UsageMe = {
  plan: PlanId;
  plan_name: string;
  tier: string;
  status: string;
  overridden: boolean;
  period: { start: string; resets_at: string };
  measures: Record<MonthlyMeasure, MeasureUse>;
  limits: PlanLimits;
  hard_limits: HardLimits;
  entitlements: Record<Entitlement, boolean>;
};

export type LimitsTable = { plans: { plan: PlanId; name: string; limits: PlanLimits; entitlements: Record<Entitlement, boolean> }[]; hard_limits: HardLimits; monthly_measures: MonthlyMeasure[]; resets: "monthly_utc" };

/* The body of every plan refusal (402 with code "plan_limit"): which limit or feature, the plan, the limit and what was used or asked for where they apply, when it resets for a monthly one, whether a higher plan helps, and the sentence to show. */
export type PlanLimitRefusal = {
  code: "plan_limit";
  measure: string;
  plan: PlanId;
  plan_name: string;
  limit: number | null;
  used: number | null;
  requested: number | null;
  resets_at: string | null;
  upgrade: boolean;
  retry_after: number | null;
  message: string;
};

export const readUsageMe = (signal?: AbortSignal) => apiFetch<UsageMe>("/usage/me", { signal });
export const readLimitsTable = () => apiFetch<LimitsTable>("/billing/limits", { auth: false });

/* The plan refusal a request was answered with, or null for any other failure. */
export function planLimitOf(reason: unknown): PlanLimitRefusal | null {
  if (!(reason instanceof ApiError) || reason.status !== 402 || reason.body?.code !== "plan_limit") return null;
  return reason.body as unknown as PlanLimitRefusal;
}
