"use client";

import { Clamp } from "@razzui/ui/foundations/Clamp";
import { MathText } from "@razzui/ui/content/Math";
import { cn } from "@razzui/ui/lib/utils";

/* Ported from Axya's chat/PDFReferenceInline: a passage from a PDF quoted in a message, as a card that opens the PDF panel at its page. The product has the component but no page renders it yet; here a user message shows one for each passage the PDF panel's Add to chat put in the draft. */

export type PdfReference = { text: string; fileName: string; page: number };

export function PdfReferenceInline({ reference, onOpen, className }: { reference: PdfReference; onOpen?: () => void; className?: string }) {
  return (
    <button
      type="button"
      className={cn("group my-1 inline-flex max-w-full items-start gap-2 p-3 align-left group/pdf-reference border border-line rounded-(--radius-card) bg-card text-foreground cursor-pointer transition-[border-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:not-disabled:border-[color-mix(in_oklch,var(--accent)_45%,var(--line))] disabled:cursor-default", className)}
      onClick={onOpen}
      disabled={!onOpen}
      aria-label={`PDF reference, ${reference.fileName}, page ${reference.page}: ${reference.text}`}
    >
      {/* The file's name says it is a PDF and the card is the way into it, so it carries the place and the passage and nothing else. */}
      <span className="flex min-w-0 flex-1 flex-col gap-1 border-s-2 border-s-hue-red ps-3">
        <span className="flex min-w-0 items-center gap-2 type-tiny">
          <Clamp className="min-w-0 font-medium">{reference.fileName}</Clamp>
          <span className="muted shrink-0">Page {reference.page}</span>
        </span>
        <Clamp lines={3} className="type-small">
          <MathText text={reference.text} />
        </Clamp>
      </span>
    </button>
  );
}

/* The draft text Add to chat writes, `"passage" (file.pdf, p. 3)`, split back into references and the words around them. */
const referencePattern = /"([^"\n]+)" \(([^,()\n]+\.pdf), p\. (\d+)\)/g;

export function splitPdfReferences(text: string): (string | PdfReference)[] {
  const parts: (string | PdfReference)[] = [];
  let last = 0;
  for (const match of text.matchAll(referencePattern)) {
    const before = text.slice(last, match.index).trim();
    if (before) parts.push(before);
    parts.push({ text: match[1], fileName: match[2], page: Number(match[3]) });
    last = (match.index ?? 0) + match[0].length;
  }
  const rest = text.slice(last).trim();
  if (rest) parts.push(rest);
  return parts;
}
