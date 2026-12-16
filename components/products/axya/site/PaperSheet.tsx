"use client";

import type { CSSProperties, ReactNode } from "react";
import { MathText } from "@razzui/ui/content/Math";
import { paperMock } from "@razzui/ui/chat/RetrievalChunks";
import { cn } from "@razzui/ui/lib/utils";

/* A page of a paper as Axya's reader shows it, white in every theme: the title, the authors and where it appeared, the paragraph whose passage is marked in a highlight color, and the rest of the page as quiet lines (what the page goes on to say is not quoted). `color` picks the highlight; a new `pulse` flashes the mark, as the reader does when a citation opens it (a still outline under Reduced and Off). `aside` floats over the page beside the mark, for a comment. */

export type PaperSheetContent = { title: string; byline: string; before: string; passage: string; after: string };

/* The rest of the page: line lengths as a share of the column, a short one ending each paragraph. */
const restLines = [100, 98, 100, 96, 100, 62, 0, 100, 97, 100, 99, 100, 44, 0, 100, 100, 95, 100, 71];

export function PaperSheet({ page, color = "yellow", pulse = 0, rest = restLines.length, aside, className }: { page: PaperSheetContent; color?: string; pulse?: number; rest?: number; aside?: ReactNode; className?: string }) {
  return (
    <figure className={cn("relative m-0 flex w-full min-w-0 flex-col gap-3 px-[clamp(20px,7%,40px)] pt-[clamp(22px,7%,44px)] pb-10 text-(--paper-ink) [font-family:'Latin_Modern_Roman',Georgia,serif]", paperMock, className)} aria-label={`${page.title}, ${page.byline}`}>
      <p className="m-0 text-center text-[19px] font-bold leading-snug text-balance">{page.title}</p>
      <p className="m-0 text-center text-[13px] leading-snug text-(--paper-folio)">{page.byline}</p>
      <p className="m-0 mt-3 text-[13px] font-bold">Abstract</p>
      <p className="m-0 text-justify text-[14px] leading-[1.6] [hyphens:auto]">
        <MathText text={page.before} />{" "}
        <mark
          key={pulse}
          className="[--hl:var(--highlight-yellow)] rounded-[2px] bg-[color-mix(in_oklch,var(--hl)_48%,transparent)] px-0 py-px text-inherit [box-decoration-break:clone] [-webkit-box-decoration-break:clone] transition-[background-color] duration-(--motion-control-duration) ease-[ease] data-[color=blue]:[--hl:var(--highlight-blue)] data-[color=green]:[--hl:var(--highlight-green)] data-[color=orange]:[--hl:var(--highlight-orange)] data-[color=purple]:[--hl:var(--highlight-purple)] data-[color=red]:[--hl:var(--highlight-red)] motion-full:data-pulse:[animation:axya-mark-pulse_1.1s_var(--motion-ease)_2] motion-still:data-pulse:outline-2 motion-still:data-pulse:outline-offset-1 motion-still:data-pulse:outline-(--hl)"
          data-color={color}
          data-pulse={pulse > 0 || undefined}
        >
          <MathText text={page.passage} />
        </mark>{" "}
        <MathText text={page.after} />
      </p>
      {aside}
      {rest > 0 && (
        <div aria-hidden="true" className="mt-4 flex flex-col gap-[9px]">
          <span className="mb-1 h-[7px] w-[34%] rounded-full bg-(--paper-sheet-line)" />
          {restLines.slice(0, rest).map((width, index) => (width ? <span key={index} className="h-[5px] rounded-full bg-(--paper-sheet-line) [width:var(--w)]" style={{ "--w": `${width}%` } as CSSProperties} /> : <span key={index} className="h-1" />))}
        </div>
      )}
    </figure>
  );
}
