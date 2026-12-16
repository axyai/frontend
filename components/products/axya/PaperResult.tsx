"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FileText, MessageSquarePlus } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { MathText } from "@razzui/ui/content/Math";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Skeleton } from "@/components/feedback/EmptyState";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { projectRow } from "@/components/lists/ResourceList";
import { PaperCite } from "@/components/products/axya/PaperCite";
import { PaperSave } from "@/components/products/axya/PaperSave";
import { PAPER_SOURCE_NAMES, type PaperRow, type PaperSourceId } from "@/lib/api/papers";
import { cn } from "@razzui/ui/lib/utils";

/* One paper found by search or lookup, drawn as a list row like every other list's: its title (a link to where it is published, in a new tab), its people, year, and venue on the muted line under it, the abstract held to two lines with Show more, and a last line with the indexes that found it (each a chip with its hue inside), the arXiv category, whether it is free to read, how often it is cited, and its actions (PDF, Save, Cite, Add to chat). */

/* Each index keeps one hue wherever it is marked, so the legend under the search and the marks on a result read alike. */
const sourceHue: Record<PaperSourceId, string> = {
  openalex: "bg-hue-blue",
  crossref: "bg-hue-amber",
  arxiv: "bg-hue-red",
  preprints: "bg-hue-green",
  semantic_scholar: "bg-hue-teal",
  pubmed: "bg-hue-purple",
};

export function PaperSourceDot({ source }: { source: PaperSourceId }) {
  return <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", sourceHue[source])} />;
}

/* An index as a small chip with its hue's dot inside, so a result says where it was found without a legend. */
export function PaperSourceMark({ source, className }: { source: PaperSourceId; className?: string }) {
  return (
    <Badge className={cn("gap-1.5 font-medium", className)}>
      <PaperSourceDot source={source} />
      {PAPER_SOURCE_NAMES[source]}
    </Badge>
  );
}

const counts = new Intl.NumberFormat("en-US");
const citations = (count: number) => `${counts.format(count)} ${count === 1 ? "citation" : "citations"}`;

/* A link drawn as the kit's quiet button: it opens an address, so it stays a link (middle-click, copy address) rather than a button that navigates. */
const linkButton =
  "button inline-flex h-(--control-height) min-h-(--control-height) shrink-0 items-center justify-center gap-2 whitespace-nowrap px-3 no-underline [&>svg]:size-4 [&>svg]:shrink-0";

/* The first few names, then "and n more" as a button that shows the rest. */
function Authors({ names }: { names: string[] }) {
  const [all, setAll] = useState(false);
  const shown = 3;
  if (names.length === 0) return <span>Authors not listed</span>;
  if (names.length <= shown + 1 || all) {
    return (
      <span>
        {new Intl.ListFormat("en", { type: "conjunction" }).format(names)}
        {all && (
          <>
            {" "}
            <button type="button" className="rounded-(--radius-inset) text-muted-foreground underline-offset-3 hover:text-foreground hover:underline" onClick={() => setAll(false)}>
              Show fewer
            </button>
          </>
        )}
      </span>
    );
  }
  const rest = names.length - shown;
  return (
    <span>
      {names.slice(0, shown).join(", ")}, and{" "}
      <button
        type="button"
        className="rounded-(--radius-inset) text-foreground underline decoration-[color-mix(in_oklch,var(--foreground)_35%,transparent)] underline-offset-3 hover:decoration-foreground"
        aria-label={`Show all ${names.length} authors`}
        onClick={() => setAll(true)}
      >
        {rest} more
      </button>
    </span>
  );
}

/* The abstract at three lines; Show more appears only when the text is longer than that. */
function Abstract({ text }: { text: string }) {
  const body = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const element = body.current;
    if (!element || open) return;
    const measure = () => setLong(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [open, text]);
  return (
    <div className="mt-2">
      <p ref={body} className={cn("type-small leading-relaxed text-muted-foreground", !open && "line-clamp-2")}>
        <MathText text={text} />
      </p>
      {(long || open) && (
        <button type="button" className="mt-0.5 rounded-(--radius-inset) type-tiny text-muted-foreground underline-offset-3 hover:text-foreground hover:underline" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}

export function PaperResult({
  paper,
  onAdd,
  lead,
}: {
  paper: PaperRow;
  onAdd: (paper: PaperRow) => void;
  /* A line above the title, for the paper a pasted identifier named. */
  lead?: ReactNode;
}) {
  const meta = [paper.year ? String(paper.year) : null, paper.venue].filter(Boolean).join(", ");
  const title = <MathText text={paper.title} />;
  return (
    <article className={cn("paper-result group/paper ps-4 pe-2 py-3", projectRow)} data-paper-id={paper.id} aria-labelledby={`paper-${paper.id}`}>
      {lead && <p className="mb-1.5 type-tiny text-muted-foreground">{lead}</p>}
      <h3 id={`paper-${paper.id}`} className="pe-2 type-base font-medium leading-snug">
        {paper.url ? (
          <a href={paper.url} target="_blank" rel="noopener noreferrer" data-paper-title="" className="rounded-(--radius-inset) text-foreground no-underline underline-offset-3 hover:underline focus-visible:underline">
            {title}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <span tabIndex={-1} data-paper-title="">
            {title}
          </span>
        )}
      </h3>
      <p className="mt-0.5 pe-2 type-tiny text-muted-foreground">
        <Authors names={paper.authors} />
        {meta && <>, {meta}</>}
      </p>
      {paper.abstract && (
        <div className="pe-2">
          <Abstract text={paper.abstract} />
        </div>
      )}
      {/* The facts and the actions share the last line where the row is wide; on a narrow one the actions take their own line, Add to chat first in reach. */}
      <div className="mt-2.5 flex flex-col gap-2 @min-[600px]/content:flex-row @min-[600px]/content:items-center @min-[600px]/content:gap-4">
        <ul className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 type-tiny whitespace-nowrap text-muted-foreground" aria-label="About this paper">
          <li className="contents">
            <span className="sr-only">Found in </span>
            {paper.sources.map((source) => (
              <PaperSourceMark key={source} source={source} />
            ))}
          </li>
          {paper.arxiv_category && (
            <li>
              <span className="sr-only">arXiv category </span>
              <Badge mono>{paper.arxiv_category}</Badge>
            </li>
          )}
          {paper.open_access.is_open && (
            <li>
              <Badge tone="success">Open access</Badge>
            </li>
          )}
          {paper.citation_count !== null && paper.citation_count > 0 && <li className="ms-1 tabular-nums">{citations(paper.citation_count)}</li>}
        </ul>
        <div className="-ms-3 flex shrink-0 flex-wrap items-center gap-0.5 @min-[600px]/content:ms-0 @min-[600px]/content:flex-nowrap">
          {paper.open_access.pdf_url && (
            <Tooltip content="Open the PDF in a new tab">
              <a href={paper.open_access.pdf_url} target="_blank" rel="noopener noreferrer" className={linkButton} data-control="button" data-variant="quiet">
                <FileText aria-hidden="true" />
                PDF
              </a>
            </Tooltip>
          )}
          <PaperSave paper={paper} />
          <PaperCite paper={paper} />
          <Button variant="quiet" onClick={() => onAdd(paper)} aria-label={`Add “${paper.title}” to a chat`} data-paper-add="">
            <MessageSquarePlus />
            Add to chat
          </Button>
        </div>
      </div>
    </article>
  );
}

/* Placeholders shaped like results while a search runs: a title, a line of people, two lines of abstract, and the foot. */
export function PaperResultsSkeleton({ rows = 4, label = "Searching" }: { rows?: number; label?: string }) {
  return (
    <div className="flex flex-col gap-1" role="status" aria-label={label} aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={cn("ps-4 pe-3 py-3", projectRow)}>
          <Skeleton className={cn("h-4", index % 2 ? "w-3/5" : "w-4/5")} />
          <Skeleton className="mt-2 h-3 w-2/5" />
          <Skeleton className="mt-3 h-3 w-full" />
          <Skeleton className={cn("mt-2 h-3", index % 2 ? "w-1/2" : "w-2/3")} />
          <div className="mt-3.5 flex items-center justify-between gap-4">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-7 w-64" />
          </div>
        </div>
      ))}
    </div>
  );
}
