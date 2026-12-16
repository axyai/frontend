"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { FilePlus } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import type { ReferenceSource } from "@razzui/ui/content/References";
import { fetchChatPaper } from "@/components/products/axya/PdfDocuments";
import type { PaperAddress } from "@/components/products/axya/PdfAddress";
import { readGrounding, readResearch, type FoundPaper, type ResearchSource, type StoredFound } from "@/lib/axya/research/StoredBlocks";
import { recordingPlace } from "@/lib/axya/media/Transcript";

/* Sources found on the web and in the scholarly indexes, as a reply's chips, its "Used n sources" row, and its References dialog read them: a kind tag in its own hue (Web in teal, Paper in indigo, Library in amber; a PDF passage keeps the page it opens), the site or venue and the date in place of a page, Open in a new tab for an address, and Add to chat for a paper with a free PDF, which brings it into the reader as a readable, citable paper. */

/* What a chip's source carries beyond the reference: its address, and a paper's identifiers for Add to chat. */
export type FoundReference = ReferenceSource & { pdfId?: string | null; start?: number | null; end?: number | null; paper?: FoundPaper | null };

/* The chat a found paper is added to, and how the reader is opened on it; given by the chat page. */
const ReaderContext = createContext<{ chatId: string; openReader: () => void; canAdd: boolean } | null>(null);

export function FoundSourcesProvider({ chatId, openReader, canAdd, children }: { chatId: string; openReader: () => void; canAdd: boolean; children: ReactNode }) {
  return <ReaderContext.Provider value={{ chatId, openReader, canAdd }}>{children}</ReaderContext.Provider>;
}

/* A paper's arXiv id, or its DOI when an index knows a free copy: what the arXiv and DOI routes can bring into a chat. */
export function addressOfPaper(paper: FoundPaper | null | undefined): PaperAddress | null {
  if (!paper) return null;
  if (paper.arxiv_id) return { kind: "arxiv", id: paper.arxiv_id.replace(/v\d+$/, "") };
  if (paper.doi && paper.is_open) return { kind: "doi", doi: paper.doi };
  return null;
}

/* Add to chat, drawn as its neighbours are: a quiet button in a citation's card, a small text action in the References list. */
function AddFoundPaper({ paper, place }: { paper: FoundPaper; place: "card" | "list" }) {
  const reader = useContext(ReaderContext);
  const [added, setAdded] = useState(false);
  const address = addressOfPaper(paper);
  if (!reader || !address || !reader.canAdd) return null;
  const add = () => {
    fetchChatPaper(reader.chatId, address);
    setAdded(true);
    reader.openReader();
  };
  if (place === "list")
    return (
      <button type="button" disabled={added} className="inline-flex items-center gap-1 type-tiny [&>svg]:size-3.5 border-0 p-0 text-muted-foreground no-underline cursor-pointer transition-[color] duration-(--motion-control-duration) ease-[ease] hover:text-foreground focus-visible:text-foreground disabled:cursor-default disabled:opacity-60" onClick={add}>
        <FilePlus />
        {added ? "Adding to chat" : "Add to chat"}
      </button>
    );
  return (
    <Button variant="quiet" disabled={added} onClick={add}>
      <FilePlus />
      {added ? "Adding to chat" : "Add to chat"}
    </Button>
  );
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* "2 June 2025" from 2025-06-02; a bare year stays a year. */
export function dayWords(date: string | null): string | null {
  if (!date) return null;
  const match = /^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(date);
  if (!match) return null;
  if (!match[2]) return match[1];
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return match[1];
  return `${day} ${MONTHS[month - 1]} ${match[1]}`;
}

const TAGS = { web: { tag: "Web", tone: "teal" }, paper: { tag: "Paper", tone: "indigo" }, library: { tag: "Library", tone: "amber" } } as const;

/* A web page or an index paper a grounded answer cited, or one a research run read. */
export function foundReference(source: (StoredFound | ResearchSource) & { pdf_id?: string | null }, owner: string): FoundReference {
  const kind = source.kind;
  if (kind === "pdf") {
    const pdf = source as ResearchSource;
    return { kind: "source", id: `${owner}:${source.label}`, label: source.label, fileName: source.title, page: pdf.page ?? undefined, snippet: source.snippet, pdfId: pdf.pdf_id, start: pdf.start, end: pdf.end };
  }
  /* A stretch of a recording in the chat plays from its time. */
  if (kind === "recording") {
    const spoken = source as ResearchSource;
    return { kind: "source", id: `${owner}:${source.label}`, label: source.label, fileName: source.title, snippet: source.snippet, pdfId: null, ...recordingPlace({ recordingId: spoken.recording_id ?? null, startMs: spoken.start_ms ?? null, endMs: spoken.end_ms ?? null }) };
  }
  const tag = TAGS[kind];
  const paper = source.paper ?? null;
  const detail = [kind === "web" ? source.site : (paper?.venue ?? source.site), dayWords(source.date)].filter(Boolean).join(", ");
  return {
    kind: "source",
    id: `${owner}:${source.label}`,
    label: source.label,
    fileName: source.title,
    snippet: source.snippet || (source.read === "snippet" ? "" : "No passage was kept."),
    detail: detail || undefined,
    tag: tag.tag,
    tagTone: tag.tone,
    url: source.url ?? undefined,
    openLabel: source.url ? "Open" : undefined,
    note: source.flagged ?? undefined,
    actions: paper && addressOfPaper(paper) ? (place) => <AddFoundPaper paper={paper} place={place} /> : undefined,
    pdfId: null,
    paper,
  };
}

/* The sources a stored reply carries in its blocks, after the PDF passages it carries in rows: a grounded answer's web pages and papers, or every source a research run read that is not already among the rows. */
export function withStoredSources(rows: ReferenceSource[] | undefined, text: string, owner: string): ReferenceSource[] | undefined {
  const research = text.includes("```research\n") ? readResearch(text) : null;
  if (research) {
    const listed = new Set((rows ?? []).map((row) => row.label));
    const extra = research.sources.filter((source) => !listed.has(source.label)).map((source) => foundReference(source, owner));
    const all = [...(rows ?? []), ...extra].sort((a, b) => Number(a.label.replace(/\D/g, "")) - Number(b.label.replace(/\D/g, "")));
    return all.length ? all : undefined;
  }
  const grounding = text.includes("```grounding\n") ? readGrounding(text) : null;
  if (!grounding?.sources.length) return rows;
  return [...(rows ?? []), ...grounding.sources.map((source) => foundReference(source, owner))];
}

/* A source from the stream's `sources` event: a found one when it says so, otherwise null for the host's own mapping. */
export function liveFoundReference(source: { kind: string; label: string } & Record<string, unknown>): FoundReference | null {
  if (source.kind !== "web" && source.kind !== "paper") return null;
  return foundReference(source as unknown as StoredFound, "offered");
}
