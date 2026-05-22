"use client";

import { createContext, useContext } from "react";
import { parseClaims, type DraftLabel, type FusionRecord } from "@/lib/axya/fusion/FusionFormat";
import { BrandMark } from "@/components/products/Shared";
import { ProductMark } from "@thry/ui/brand/ProductLogo";
import { modelProviders, providerBrands, type ModelProvider } from "@/lib/axya/Models";

export { shortNames } from "@/lib/axya/fusion/FusionFormat";
import type { FusionRun } from "@/lib/axya/fusion/FusionRuns";
import { cn } from "@thry/ui/lib/utils";

/* The small shared pieces of Fusion on the page: each model's mark (its provider's own logo, as the model picker draws it), a lane's mark, a row of them, and the context a fused reply's marks and disagreement blocks read their models from. A model is told by its logo and its name, never by a colour of its own. */

/* A provider's mark: Axya's own for Axya's models, the provider's logo in its brand colours for the others (lib/axya/Models.ts), and a plain ring for a provider with no logo. Decorative: the model's name is always written beside it or in its label. */
export function ModelMark({ provider, className }: { provider?: string; className?: string }) {
  if (provider === "axya")
    return (
      <span aria-hidden="true" className="contents">
        <ProductMark product="axya" className={cn("size-4 bg-current", className)} />
      </span>
    );
  const brand = provider ? (providerBrands[provider] ?? modelProviders[provider as ModelProvider]?.brand) : undefined;
  if (brand) return <BrandMark brand={brand} paint className={cn("size-4", className)} />;
  return <span aria-hidden="true" className={cn("inline-block size-4 shrink-0 rounded-full border border-line", className)} />;
}

/* One lane's mark, by its letter: the model's logo, dimmed when the model is not in it (`hollow`). The provider is read from the fused reply's own drafts unless the host passes it. */
export function LaneDot({ label, provider, hollow = false, className }: { label: DraftLabel; provider?: string; hollow?: boolean; className?: string }) {
  const view = useFusionView();
  const id = provider ?? draftsOf(view).find((draft) => draft.label === label)?.providerId;
  return <ModelMark provider={id} className={cn(hollow && "opacity-35 grayscale", className)} />;
}

/* The lanes' marks in a row: who took part, at a glance. */
export function LaneStack({ labels, providers, className }: { labels: readonly DraftLabel[]; providers?: readonly string[]; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5", className)} aria-hidden="true">
      {labels.map((label, index) => (
        <LaneDot key={label} label={label} provider={providers?.[index]} />
      ))}
    </span>
  );
}

/* What a fused reply's marks and blocks read: its stored record once it is saved, the run while it is written. */
export type FusionView = { record: FusionRecord | null; run: FusionRun | null };
export const FusionContext = createContext<FusionView | null>(null);
export const useFusionView = () => useContext(FusionContext);

/* The models of a fused reply by letter, from the record or the run: name, provider, and each one's claims in order. */
export function draftsOf(view: FusionView | null): { label: DraftLabel; name: string; provider: string; providerId: string; claims: string[]; took: boolean }[] {
  if (view?.record)
    return view.record.drafts.map((draft) => ({ label: draft.label, name: draft.name, provider: draft.provider_name, providerId: draft.provider, claims: draft.claims, took: draft.status === "complete" }));
  if (view?.run) return view.run.lanes.map((lane) => ({ label: lane.label, name: lane.name, provider: lane.providerName, providerId: lane.provider, claims: parseClaims(lane.text), took: lane.status === "complete" }));
  return [];
}
