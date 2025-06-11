"use client";

export function DocsArtifact({ language, code }: { language: string; code: string }) {
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-2">
      <figcaption className="type-tiny font-medium text-muted-foreground">As Axya draws it</figcaption>
    </figure>
  );
}
