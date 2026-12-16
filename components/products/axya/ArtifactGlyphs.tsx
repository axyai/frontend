"use client";

import type { ReactNode } from "react";
import { ChartSpline, FileCode, FileText, Mic, NotebookPen, PenTool, ScrollText } from "@razzui/ui/icons";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import type { ChatArtifactKind, ChatArtifacts } from "@/lib/api/chats";

/* What a chat or a project holds, as a row of glyphs in its list row (Chats and Projects): arXiv papers, other PDFs, notes, graphs, boards, code panels, and recordings, each the glyph its panel or tab wears, with how many beside it when more than one, and its name in a Tooltip. Kinds it holds none of are left out; nothing is drawn for an empty chat. */
const KINDS: { kind: ChatArtifactKind; icon: ReactNode; one: string; many: string }[] = [
  { kind: "arxiv", icon: <ScrollText />, one: "arXiv paper", many: "arXiv papers" },
  { kind: "pdf", icon: <FileText />, one: "PDF", many: "PDFs" },
  { kind: "note", icon: <NotebookPen />, one: "note", many: "notes" },
  { kind: "graph", icon: <ChartSpline />, one: "graph", many: "graphs" },
  { kind: "whiteboard", icon: <PenTool />, one: "board", many: "boards" },
  { kind: "code", icon: <FileCode />, one: "code panel", many: "code panels" },
  { kind: "recording", icon: <Mic />, one: "recording", many: "recordings" },
];

/* Adds up the artifacts of several chats (a project's). */
export function sumArtifacts(all: (ChatArtifacts | undefined)[]): ChatArtifacts {
  const out: ChatArtifacts = {};
  for (const one of all) for (const [kind, count] of Object.entries(one ?? {}) as [ChatArtifactKind, number][]) out[kind] = (out[kind] ?? 0) + count;
  return out;
}

export function ArtifactGlyphs({ artifacts }: { artifacts?: ChatArtifacts }) {
  const shown = KINDS.filter(({ kind }) => (artifacts?.[kind] ?? 0) > 0);
  if (!shown.length) return null;
  return (
    <TooltipGroup>
      <span className="flex items-center gap-2.5 text-muted-foreground" aria-label={shown.map(({ kind, one, many }) => `${artifacts![kind]} ${artifacts![kind] === 1 ? one : many}`).join(", ")} role="img">
        {shown.map(({ kind, icon, one, many }) => {
          const count = artifacts![kind]!;
          return (
            <Tooltip key={kind} content={`${count} ${count === 1 ? one : many}`}>
              <span className="inline-flex items-center gap-1 type-tiny tabular-nums [&>svg]:size-4" aria-hidden="true">
                {icon}
                {count > 1 && count}
              </span>
            </Tooltip>
          );
        })}
      </span>
    </TooltipGroup>
  );
}
