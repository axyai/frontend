"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@razzui/ui/lib/utils";

/* The head of every inner page of Axya's site: the title in two tones (what the page is, then its quieter second half, on its own line when `stack` is set), one lede, a quiet line under it (a date), the page's actions, and an `aside` that stands across from the title on a wide page and under it on a narrow one (the billing switch on pricing, the release on the changelog). Everything starts at the column's left edge, so the header lines up with the content under it, and a hairline closes it when `rule` is set. */
export function PageHeader({ title, muted, stack = false, lede, actions, aside, meta, rule = false, className }: { title: ReactNode; muted?: ReactNode; stack?: boolean; lede?: ReactNode; actions?: ReactNode; aside?: ReactNode; meta?: ReactNode; rule?: boolean; className?: string }) {
  return (
    <header className={cn("site-container site-page-head", className)} data-align="start">
      <div className={cn("grid grid-cols-1 items-end gap-x-16 gap-y-10 pt-[clamp(56px,7cqi,104px)] pb-[clamp(40px,5cqi,64px)] @min-[960px]/site:grid-cols-[minmax(0,1fr)_auto]", rule && "border-b border-line")}>
        <div className="flex min-w-0 max-w-[880px] flex-col gap-5">
          <h1 className="site-title text-[clamp(34px,4.8cqi,56px)]! leading-[1.06]! tracking-[-0.025em]!">
            {title}
            {muted && stack && <br />}
            {muted && <span className="text-muted-foreground">{stack ? muted : <> {muted}</>}</span>}
          </h1>
          {lede && <p className="site-lede">{lede}</p>}
          {meta && <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-2 text-(length:--site-small) text-muted-foreground">{meta}</p>}
          {actions && <div className="mt-1 flex flex-wrap items-center gap-3">{actions}</div>}
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </div>
    </header>
  );
}

/* Whether this browser holds a session: the access cookie the sign-in page sets. The server and the first paint both say no, and the cookie is read once the page has hydrated, so a signed-in visitor's links change after the first paint without a mismatch. */
const noSubscription = () => () => undefined;
const readCookie = () => /(?:^|;\s*)accessToken=[^;]+/.test(document.cookie);
export function usePageSignedIn() {
  return useSyncExternalStore(noSubscription, readCookie, () => false);
}
