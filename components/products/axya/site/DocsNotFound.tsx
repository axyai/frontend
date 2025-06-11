"use client";
import { docsProse } from "@/components/products/axya/site/DocsMdx";
import { SiteAction } from "@/components/site/Site";

/* An address under /docs that names no page: said inside the docs' own frame, so the sidebar and the search are right there, with the two ways on. */
export function DocsNotFound() {
  return (
    <article className="mx-auto w-full max-w-170 @min-[720px]/docs:mx-0">
      <div className={docsProse}>
        <h1 className="m-0 text-[clamp(32px,4cqi,42px)] leading-[1.12] font-[650] tracking-[-0.025em] text-balance text-foreground">This page is not in the docs</h1>
        <p className="m-0">The address may be mistyped, or the page has moved.</p>
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <SiteAction>
          Search the docs
        </SiteAction>
        <SiteAction variant="raised">
          Open the overview
        </SiteAction>
      </div>
    </article>
  );
}
