"use client";

import { useState } from "react";
import { Bookmark, ExternalLink, FileText, LockOpen, MessageSquarePlus, Search } from "@razzui/ui/icons";
import { BookmarkCheck } from "@/components/AxyaIcons";
import { Button } from "@razzui/ui/buttons/Button";
import { MathText } from "@razzui/ui/content/Math";
import { PaperCite } from "@/components/products/axya/PaperCite";
import { PaperSourceDot, PaperSourceMark } from "@/components/products/axya/PaperResult";
import { homeStage } from "@/components/products/axya/site/HomeParts";
import { Input } from "@razzui/ui/inputs/Input";
import { PAPER_SOURCE_NAMES, type PaperRow, type PaperSourceId } from "@/lib/api/papers";
import { cn } from "@razzui/ui/lib/utils";
import { demoFoundPapers, demoPaperQuery } from "@/data/axya-demo";

/* Papers, as a visitor can try it without an account: the search the app's own page suggests, the five indexes it asks named with the marks each result wears, and what the merged list returns for it (real papers, data/axya-demo.ts), each with its people, year, and venue, its abstract with the mathematics typeset, which indexes found it, that it is free to read, and its actions: the PDF and the publisher's page (both real links, in a new tab), Save (which here only marks the result Saved, as the app's button turns when the paper is in the library), Cite (the app's own popover: BibTeX and a plain reference, written from the paper's fields), and Add to chat, which here puts the paper on the next message as the app's chip, and takes it off again. Nothing is searched or sent. */

const sources: PaperSourceId[] = ["openalex", "crossref", "arxiv", "semantic_scholar", "pubmed"];
const papers = demoFoundPapers as unknown as readonly PaperRow[];
const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

const linkButton = "button inline-flex h-(--control-height) min-h-(--control-height) shrink-0 items-center justify-center gap-2 whitespace-nowrap px-3 no-underline [&>svg]:size-4 [&>svg]:shrink-0";

function Result({ paper, added, onAdd }: { paper: PaperRow; added: boolean; onAdd: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <article aria-labelledby={`site-paper-${paper.id}`} className="@container/result px-4 py-5 @min-[640px]/content:px-5">
      <h3 id={`site-paper-${paper.id}`} className="m-0 type-large font-semibold leading-snug">
        <a href={paper.url ?? undefined} target="_blank" rel="noopener noreferrer" className="group/title rounded-(--radius-inset) text-foreground no-underline underline-offset-4 hover:underline focus-visible:underline">
          <MathText text={paper.title} />
          <ExternalLink aria-hidden="true" className="ms-1.5 inline size-3.5 -translate-y-px align-baseline text-muted-foreground opacity-0 transition-[opacity] duration-(--motion-control-duration) group-hover/title:opacity-100 group-focus-visible/title:opacity-100" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </h3>
      <p className="m-0 mt-1.5 type-small text-muted-foreground">
        {listFormat.format(paper.authors)}, {paper.year}, {paper.venue}
      </p>
      {paper.abstract && (
        <p className="m-0 mt-3 line-clamp-2 type-small leading-relaxed text-[color-mix(in_oklch,var(--foreground)_82%,var(--muted-foreground))]">
          <MathText text={paper.abstract} />
        </p>
      )}
      <div className="mt-4 flex flex-col gap-3 @min-[600px]/result:flex-row @min-[600px]/result:items-center @min-[600px]/result:gap-4">
        <ul className="m-0 flex min-w-0 flex-1 list-none flex-wrap items-center gap-x-3 gap-y-1.5 p-0 type-tiny whitespace-nowrap text-muted-foreground" aria-label="About this paper">
          {paper.open_access.is_open && (
            <li className="inline-flex items-center gap-1 font-medium text-hue-green light:text-[color-mix(in_oklch,var(--hue-green)_70%,var(--foreground))]">
              <LockOpen aria-hidden="true" className="size-3.5" />
              Open access
            </li>
          )}
          <li className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="sr-only">Found in </span>
            {paper.sources.map((source) => (
              <PaperSourceMark key={source} source={source} />
            ))}
          </li>
        </ul>
        <div className="-ms-3 flex min-w-0 flex-wrap items-center gap-1 @min-[600px]/result:ms-0 @min-[600px]/result:-me-1.5 @min-[600px]/result:shrink-0 @min-[600px]/result:flex-nowrap">
          {paper.open_access.pdf_url && (
            <a href={paper.open_access.pdf_url} target="_blank" rel="noopener noreferrer" className={linkButton} data-control="button" data-variant="quiet">
              <FileText aria-hidden="true" />
              PDF
            </a>
          )}
          <Button variant="quiet" aria-pressed={saved} onClick={() => setSaved((value) => !value)} aria-label={saved ? `Saved: take “${paper.title}” out of the library` : `Save “${paper.title}” to your library`}>
            {saved ? <BookmarkCheck /> : <Bookmark />}
            {saved ? "Saved" : "Save"}
          </Button>
          <PaperCite paper={paper} />
          <Button variant={added ? "raised" : "framed"} aria-pressed={added} onClick={onAdd} aria-label={added ? `Take “${paper.title}” off the message` : `Add “${paper.title}” to the chat`}>
            <MessageSquarePlus />
            {added ? "Added" : "Add to chat"}
          </Button>
        </div>
      </div>
    </article>
  );
}

export function PapersStage({ className }: { className?: string }) {
  const [added, setAdded] = useState<string[]>([]);
  const toggle = (id: string) => setAdded((current) => (current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id]));
  return (
    <div className={cn(homeStage, "@container/content mx-auto flex w-full min-w-0 flex-col", className)}>
      <div className="flex flex-col gap-3 border-b border-line p-4 @min-[640px]/content:p-5">
        <div className="flex w-full min-w-0 items-center gap-2" inert>
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 z-1 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input readOnly tabIndex={-1} aria-label="Search papers" value={demoPaperQuery} className="h-11 w-full ps-10" />
          </div>
          <Button variant="primary" className="h-11">
            Search
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 type-tiny text-muted-foreground">
          <span>{papers.length} of 25 papers</span>
          <ul className="m-0 flex list-none flex-wrap items-center gap-x-3.5 gap-y-1 p-0" aria-label="Indexes searched">
            {sources.map((source) => (
              <li key={source} className="inline-flex items-center gap-1.5">
                <PaperSourceDot source={source} />
                {PAPER_SOURCE_NAMES[source]}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex flex-col divide-y divide-line" aria-label={`Results for ${demoPaperQuery}`} role="region">
        {papers.map((paper) => (
          <Result key={paper.id} paper={paper} added={added.includes(paper.id)} onAdd={() => toggle(paper.id)} />
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {added.length === 0 ? "No paper is on the next message." : `${added.length} ${added.length === 1 ? "paper is" : "papers are"} on the next message.`}
      </p>
    </div>
  );
}
