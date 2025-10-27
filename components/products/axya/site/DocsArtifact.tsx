"use client";
import { useMemo } from "react";
import { artifactOfFence } from "@/lib/axya/artifacts/Fence";

export function DocsArtifact({ language, code }: { language: string; code: string }) {
  const artifact = useMemo(() => artifactOfFence(language, code), [language, code]);
  if (!artifact) return null;
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="type-tiny font-medium text-muted-foreground">As Axya draws it</figcaption>
    </figure>
  );
}
