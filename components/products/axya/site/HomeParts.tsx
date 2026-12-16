"use client";

import type { ReactNode } from "react";
import { useReveal } from "@/components/site/Site";
import { cn } from "@razzui/ui/lib/utils";

/* What the home page's sections share, so they read as one language however their layouts differ: one card (the site tiles' radius tier, hairline edge, and quiet fill, 26px in), one stage (the same card, larger, for a working piece of the product), and one section shape (centered title and sentence, content, centered call to action). */

export const homeStage = "relative isolate overflow-hidden rounded-(--radius-surface) border border-line bg-[color-mix(in_oklch,var(--surface)_55%,var(--background))]";
/* On the marketing pages an answer piece stands without the small print under it (how it was computed, what was not checked); the app and the docs keep it. */
export const sitePiece = "[&_p.border-t-line.type-tiny]:hidden";

/* Every section of the home page has one shape, so the page reads as one voice however its content is laid out: the title centered, one sentence under it, and the content. A section that truly needs a call to action passes one, and it sits centered at the section's foot; most sections have none. `wide` lets the content run past the column (a strip that scrolls to the page's edges). */
export function HomeSection({ id, title, lede, cta, wide = false, children, className }: { id?: string; title: ReactNode; lede?: ReactNode; cta?: ReactNode; wide?: boolean; children: ReactNode; className?: string }) {
  const ref = useReveal<HTMLElement>();
  const titleId = id ? `${id}-title` : undefined;
  return (
    <section ref={ref} id={id} aria-labelledby={titleId} className={cn("site-section min-w-0 py-(--site-section) [.site-section+&]:pt-0", className)}>
      <div className="site-container">
        <div className="mx-auto mb-14 flex max-w-[920px] flex-col items-center gap-4 text-center">
          <h2 id={titleId} className="site-heading-1">
            {title}
          </h2>
          {lede && <p className="site-lede mx-auto!">{lede}</p>}
        </div>
        {!wide && children}
      </div>
      {wide && children}
      {cta && <div className="site-container mt-14 flex flex-wrap justify-center gap-3">{cta}</div>}
    </section>
  );
}
