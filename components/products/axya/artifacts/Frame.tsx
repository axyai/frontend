"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Info, Maximize2 } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { normalizeLanguage, tokenize } from "@razzui/ui/content/CodeTokenizer";
import { TextShimmer } from "@razzui/ui/motion/TextShimmer";
import { Modal } from "@razzui/ui/overlays/Modal";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { cn } from "@razzui/ui/lib/utils";

/* The parts every artifact is built from: its frame (a card whose 40px bar holds the title, a detail, the artifact's own tools, Open larger for figures, and Copy, built like CodeSnippet and JsonViewer), the failure (the shared Alert in the failure tone with one sentence, over the source as it came), highlighted source, the line that says what Axya computed and what it shows as given, and the quiet block a fence shows while the reply is still writing it. */

export const artifactTool = "size-7 min-h-7 [&>svg]:size-3.5";

export function ArtifactFrame({
  title,
  detail,
  source,
  copyLabel = "Copy source",
  tools,
  expandable = false,
  children,
}: {
  title: string;
  detail?: ReactNode;
  source?: string;
  copyLabel?: string;
  tools?: ReactNode;
  /* Adds Open larger, which shows the same body in a large dialog. */
  expandable?: boolean;
  children: ReactNode;
}) {
  const [large, setLarge] = useState(false);
  return (
    <figure className="@container/artifact w-full min-w-0 overflow-hidden m-0 border border-line rounded-(--radius-card) bg-card" aria-label={title}>
      <figcaption className="flex min-h-10 items-center gap-1 py-1 ps-3 pe-1.5 border-b border-b-line bg-surface">
        <Clamp className="me-1 min-w-0 flex-1 type-small font-medium" title={typeof detail === "string" ? `${title}, ${detail}` : title}>
          {title}
          {detail && <span className="muted ms-2 type-tiny font-normal">{detail}</span>}
        </Clamp>
        {tools}
        {expandable && (
          <Tooltip content="Open larger" labels>
            <Button icon variant="quiet" className={artifactTool} onClick={() => setLarge(true)}>
              <Maximize2 />
            </Button>
          </Tooltip>
        )}
        {source !== undefined && <CopyButton text={source} label={copyLabel} />}
      </figcaption>
      {children}
      {expandable && (
        <Modal open={large} onClose={() => setLarge(false)} title={title} size="lg">
          {large && <div className="@container/artifact min-h-0 overflow-auto bg-card">{children}</div>}
        </Modal>
      )}
    </figure>
  );
}

/* What could not be drawn: one sentence in the failure tone, not announced (it arrives with the reply rather than as news), then the source as it came. */
export function ArtifactError({ title, children, source }: { title: string; children?: ReactNode; source?: string }) {
  return (
    <div className="flex flex-col gap-3 p-3">
      <Alert tone="failure" title={title} live="off">
        {children}
      </Alert>
      {source && (
        <pre className="m-0 max-h-80 overflow-auto rounded-(--radius-inset) px-3 py-2 bg-panel text-foreground [font-family:ui-monospace,monospace] text-[12.5px] leading-[1.65] outline-none" tabIndex={0} aria-label="Source">
          {source}
        </pre>
      )}
    </div>
  );
}

/* The frame for a block that could not be read: its kind as the title, the reader's sentence, and the source. */
export function ArtifactFailure({ title, message, source, hint }: { title: string; message: string; source: string; hint?: string }) {
  return (
    <ArtifactFrame title={title} source={source}>
      <ArtifactError title={message} source={source}>
        {hint}
      </ArtifactError>
    </ArtifactFrame>
  );
}

/* Source highlighted by the kit's CodeTokenizer, with line numbers when asked, and lines marked by number. */
export function ArtifactCode({ code, language, numbers = false, marked, onLine, className }: { code: string; language: string; numbers?: boolean; marked?: ReadonlySet<number>; onLine?: (line: number) => void; className?: string }) {
  const lines = useMemo(() => {
    const out: { kind: string; text: string }[][] = [[]];
    for (const token of tokenize(code, normalizeLanguage(language)))
      token.text.split("\n").forEach((part, at) => {
        if (at > 0) out.push([]);
        if (part) out[out.length - 1].push({ kind: token.kind, text: part });
      });
    return out;
  }, [code, language]);
  return (
    <pre className={cn("m-0 overflow-x-auto py-3 bg-panel text-foreground [font-family:ui-monospace,monospace] text-[12.5px] leading-[1.65] outline-none", className)} tabIndex={0} dir="ltr" data-language={language} aria-label={`${language} source`}>
      <code className="grid w-max min-w-full">
        {lines.map((tokens, index) => {
          const number = index + 1;
          const lit = marked?.has(number);
          return (
            <span key={index} className={cn("flex pe-4", !numbers && "ps-4", lit && "bg-[color-mix(in_oklch,var(--hue-blue)_12%,transparent)] shadow-[inset_2px_0_0_var(--hue-blue)]")} data-line={number}>
              {numbers &&
                (onLine && lit ? (
                  <button type="button" className="sticky start-0 w-10 shrink-0 cursor-pointer border-0 bg-transparent pe-3 text-end tabular-nums text-hue-blue [font:inherit]" onClick={() => onLine(number)} aria-label={`Show the goals after line ${number}`}>
                    {number}
                  </button>
                ) : (
                  <span className="sticky start-0 w-10 shrink-0 select-none pe-3 text-end tabular-nums text-[color-mix(in_oklch,var(--muted-foreground)_65%,transparent)]" aria-hidden="true">
                    {number}
                  </span>
                ))}
              <span className="whitespace-pre">
                {tokens.length === 0 ? " " : tokens.map((token, at) => (token.kind === "plain" ? token.text : <span key={at} className={`code-tok-${token.kind}`}>{token.text}</span>))}
              </span>
            </span>
          );
        })}
      </code>
    </pre>
  );
}

/* One line under an artifact saying where its content came from: computed here from the block, or shown as the answer gives it. */
export function Provenance({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("m-0 flex items-start gap-1.5 border-t border-t-line bg-surface px-3 py-2 type-tiny text-muted-foreground", className)}>
      <Info className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/* A fence the reply is still writing: its kind, a shimmer while it grows, and how far it has come, never a half-parsed figure. */
export function PendingArtifact({ label, glyph, lines }: { label: string; glyph: ReactNode; lines: number }) {
  return (
    <div className="my-3 flex min-h-10 min-w-0 items-center gap-2.5 rounded-(--radius-tray) border border-dashed border-line bg-surface px-3 py-2 type-small" role="status" aria-busy="true" aria-label={`Writing a ${label.toLowerCase()}`}>
      <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--foreground)_7%,transparent)] text-muted-foreground [&>svg]:size-3.5" aria-hidden="true">
        {glyph}
      </span>
      <TextShimmer text={`Writing a ${label.toLowerCase()}`} className="min-w-0 flex-1 font-medium" />
      <span className="muted shrink-0 type-tiny tabular-nums">
        {lines} {lines === 1 ? "line" : "lines"}
      </span>
    </div>
  );
}
