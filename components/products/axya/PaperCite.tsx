"use client";

import { Quote } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { CodeSnippet } from "@razzui/ui/content/CodeSnippet";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { plainMath } from "@razzui/ui/content/Math";
import { formatCitation, type ReferenceWork } from "@razzui/ui/content/References";
import { Popover } from "@razzui/ui/overlays/Popover";
import type { PaperRow } from "@/lib/api/papers";

/* Cite: the paper's BibTeX entry and a plain reference, both written from the fields the indexes returned (through the kit's one citation formatter), each with the copy button that says Copied only once the clipboard has the text. */

const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

/* surname + year + first word of the title that is not a little word, as most bibliographies key a work: bourgade2021extreme. */
function citeKey(paper: PaperRow) {
  const ascii = (text: string) => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const first = paper.authors[0]?.trim().split(/\s+/).pop() ?? "anonymous";
  const word = plainMath(paper.title)
    .split(/\s+/)
    .map(ascii)
    .find((part) => part.length > 3 && !["with", "from", "that", "this", "their", "into", "over", "under", "between"].includes(part));
  return `${ascii(first) || "anonymous"}${paper.year ?? ""}${word ?? ""}`;
}

function work(paper: PaperRow, authors: string): ReferenceWork {
  return {
    id: paper.id,
    key: citeKey(paper),
    authors,
    year: paper.year ?? undefined,
    title: paper.title,
    venue: paper.venue && paper.venue !== "arXiv" ? paper.venue : undefined,
    doi: paper.doi ?? undefined,
    /* A paper published in a journal is cited as the article; only a preprint is cited by its arXiv id. */
    arxiv: paper.arxiv_id && !(paper.venue && paper.venue !== "arXiv" && paper.doi) ? paper.arxiv_id : undefined,
    url: paper.url ?? undefined,
  };
}

export function paperBibtex(paper: PaperRow) {
  return formatCitation(work(paper, paper.authors.join(" and ") || "Anonymous"), "bibtex");
}

export function paperReference(paper: PaperRow) {
  const entry = work(paper, listFormat.format(paper.authors.length ? paper.authors : ["Anonymous"]));
  return formatCitation({ ...entry, title: plainMath(entry.title) }, "apa");
}

export function PaperCite({ paper }: { paper: PaperRow }) {
  return (
    <Popover
      title="Cite"
      size="auto"
      align="end"
      sheet="narrow"
      trigger={
        <Button variant="quiet" aria-label={`Cite “${plainMath(paper.title)}”`}>
          <Quote />
          Cite
        </Button>
      }
    >
      {() => {
        const reference = paperReference(paper);
        return (
          /* Wide enough that a BibTeX field rarely wraps, never wider than the page. */
          <div className="flex w-[460px] max-w-full flex-col gap-3">
            <CodeSnippet code={paperBibtex(paper)} title="BibTeX" lineNumbers={false} wrap label="BibTeX entry" />
            <div className="rounded-(--radius-card) border border-line bg-card px-3 pt-1.5 pb-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="type-tiny font-medium text-muted-foreground">Reference</h4>
                <CopyButton text={reference} label="Copy reference" />
              </div>
              <p className="mt-1 type-small leading-relaxed wrap-anywhere">{reference}</p>
            </div>
          </div>
        );
      }}
    </Popover>
  );
}
