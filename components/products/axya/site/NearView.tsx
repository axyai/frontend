"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@razzui/ui/lib/utils";

/* Holds a heavy piece of the product back until it comes within a screen or so of the view, so the first screen never waits on a simulation or a plot. The box keeps the room the piece will take (`minHeight`, a CSS length), so nothing below shifts when it arrives. The site scrolls inside its frame, not the window, so the watch is on the frame's scroller (an observer on the window would only see an element once it is already on screen). Once mounted, the piece stays. */
export function NearView({ minHeight, margin = 900, className, children }: { minHeight: string; margin?: number; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (!element || near) return;
    const root = element.closest<HTMLElement>(".scroll-fade-viewport");
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { root, rootMargin: `${margin}px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near, margin]);
  return (
    <div ref={box} className={cn("min-w-0 min-h-(--near-min)", className)} style={{ "--near-min": minHeight } as CSSProperties}>
      {near ? children : <div aria-hidden="true" className="h-(--near-min) w-full rounded-(--radius-surface) bg-[color-mix(in_oklch,var(--surface)_40%,transparent)]" />}
    </div>
  );
}
