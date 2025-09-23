import { apiFetch } from "@/lib/api/http";

/* GET /ai/fusion (backend/src/ai/fusion/fusion.controller.ts): whether the signed-in person can use Fusion, why not, the models they can fuse, the lineup it starts with, and how many model calls one question makes. Asking with Fusion is the streamed chat route with a `fusion` field (lib/api/stream.ts). */

export type FusionCandidate = { provider: string; provider_name: string; model: string; name: string; context_tokens: number | null; maker: string; suggested: "flagship" | "fast" | null; writes_only?: boolean };
export type FusionRef = { provider: string; model: string };
export type FusionLineup = { drafters: FusionRef[]; writer: FusionRef };

export type FusionOptions = {
  /* The plan includes Fusion (the server's one check, from its plan table). */
  entitled: boolean;
  available: boolean;
  reason: "plan" | "keys" | "none" | null;
  message: string | null;
  /* The plans that include it, in words ("Ultra"). */
  plans: string;
  source: "own" | "platform" | "local" | null;
  candidates: FusionCandidate[];
  lineup: FusionLineup | null;
  calls: number;
  min_drafts: number;
  max_drafts: number;
};

export const readFusionOptions = (signal?: AbortSignal) => apiFetch<FusionOptions>("/ai/fusion", { signal });
