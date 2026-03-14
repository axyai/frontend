"use client";

import dynamic from "next/dynamic";
import { useMemo } from "react";
import { artifactOfFence } from "@/lib/axya/artifacts/Fence";

/* Under an answer block in a docs page, the block as Axya draws it in a reply: the chat's own renderer (ArtifactView), computed in the reader's browser, so every example in the docs is shown working and a format that stopped parsing shows its error in place. The renderers are loaded only on a page that has such a block, and the box holds a little room while they arrive. */
const ArtifactView = dynamic(() => import("@/components/products/axya/Artifacts").then((module) => module.ArtifactView), { ssr: false, loading: () => <div aria-hidden="true" className="h-40 rounded-(--radius-surface) bg-surface" /> });

export function DocsArtifact({ language, code }: { language: string; code: string }) {
  const artifact = useMemo(() => artifactOfFence(language, code), [language, code]);
  if (!artifact) return null;
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="type-tiny font-medium text-muted-foreground">As Axya draws it</figcaption>
      <ArtifactView artifact={artifact} />
    </figure>
  );
}
