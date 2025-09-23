import type { FusionCandidate, FusionLineup, FusionOptions, FusionRef } from "@/lib/api/fusion";

/* Which models a Fusion question asks with, as pure functions the store (FusionChoice.ts) and its tests share. */

const same = (a: FusionRef, b: FusionRef) => a.provider === b.provider && a.model === b.model;

/* The lineup in use: the person's own while every model in it is still offered, else the server's default. */
export function lineupIn(options: FusionOptions | null, lineup: FusionLineup | null): FusionLineup | null {
  if (!options?.lineup) return null;
  if (!lineup) return options.lineup;
  const offered = (ref: FusionRef) => options.candidates.some((candidate) => same(candidate, ref));
  const fits = lineup.drafters.length >= options.min_drafts && lineup.drafters.length <= options.max_drafts && lineup.drafters.every(offered) && offered(lineup.writer);
  return fits ? lineup : options.lineup;
}

export const candidateOf = (options: FusionOptions | null, ref: FusionRef): FusionCandidate | null => options?.candidates.find((candidate) => same(candidate, ref)) ?? null;
