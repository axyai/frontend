import { FlaskConical } from "@razzui/ui/icons";
import { BrandMark } from "@/components/products/Shared";
import type { ProviderId } from "@/lib/api/connections";
import { cn } from "@razzui/ui/lib/utils";

/* A provider's own mark in its own colors (app/globals.css's brand paints); the test source, which has no brand, is a flask. Decorative: the text beside it names the provider. */

const BRANDS: Record<ProviderId, string | null> = { github: "github", drive: "googledrive", dropbox: "dropbox", onedrive: "onedrive", zotero: "zotero", test: null };

export function ProviderMark({ provider, className }: { provider: ProviderId; className?: string }) {
  const brand = BRANDS[provider];
  if (brand) return <BrandMark brand={brand} paint className={cn("size-4", className)} />;
  return <FlaskConical className={cn("size-4 shrink-0 text-muted-foreground", className)} aria-hidden="true" />;
}

/* The mark on a small tile, so marks of different shapes sit on one grid in a list of providers. */
export function ProviderTile({ provider }: { provider: ProviderId }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-(--radius) border border-line bg-surface" aria-hidden="true">
      <ProviderMark provider={provider} />
    </span>
  );
}
