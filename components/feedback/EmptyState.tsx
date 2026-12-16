"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@razzui/ui/lib/utils";

/* What a few places still draw by hand for a small "nothing here" line (a project's empty chats, an admin list): a plain muted block, no border. Full empty states are EmptyState. */
export const emptyState = "empty-state";
export const emptyStateTile = "empty-state-tile rounded-(--radius) bg-surface text-muted-foreground";

/* The field behind an empty state: sparse columns of ASCII drifting down, like a terminal's rain but thin, in the muted ink at low strength. A column wakes now and then, runs a short trail that fades toward its tail, and goes quiet; most columns are quiet at any moment. Drawn on a canvas sized to the device's pixels; it holds one still frame under Reduced or Off motion and pauses while the page is hidden or the field is off screen. */
const GLYPHS = "01+-=*/<>|{}[]()#%&~^:;.";
const CELL = 16;
function AsciiField() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context) return;
    type Drop = { y: number; speed: number; length: number; glyphs: string[] } | null;
    let columns: Drop[] = [];
    let rows = 0;
    let frame = 0;
    let last = 0;
    let visible = true;
    const pick = () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    const spawn = (scatter: boolean): Drop => {
      const length = 5 + Math.floor(Math.random() * 9);
      return { y: scatter ? Math.random() * (rows + length) : -Math.random() * rows, speed: 2.5 + Math.random() * 4, length, glyphs: Array.from({ length }, pick) };
    };
    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      const { width, height } = element.getBoundingClientRect();
      element.width = Math.max(1, Math.round(width * ratio));
      element.height = Math.max(1, Math.round(height * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      rows = Math.ceil(height / CELL);
      /* About one column in five runs at once. */
      columns = Array.from({ length: Math.ceil(width / CELL) }, () => (Math.random() < 0.2 ? spawn(true) : null));
    };
    const still = () => document.documentElement.dataset.motion === "reduced" || document.documentElement.dataset.motion === "off";
    const draw = () => {
      const { width, height } = element.getBoundingClientRect();
      context.clearRect(0, 0, width, height);
      context.font = `12px ui-monospace, SFMono-Regular, Menlo, monospace`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = getComputedStyle(element).color;
      columns.forEach((drop, column) => {
        if (!drop) return;
        for (let index = 0; index < drop.length; index++) {
          const row = Math.floor(drop.y) - index;
          if (row < 0 || row > rows) continue;
          /* The head is the brightest; the trail fades to nothing. */
          context.globalAlpha = (index === 0 ? 0.55 : 0.35) * (1 - index / drop.length);
          context.fillText(drop.glyphs[index], column * CELL + CELL / 2, row * CELL + CELL / 2);
        }
      });
      context.globalAlpha = 1;
    };
    const step = (time: number) => {
      frame = requestAnimationFrame(step);
      if (!visible || document.hidden) return;
      const seconds = Math.min(0.1, (time - (last || time)) / 1000);
      last = time;
      columns = columns.map((drop) => {
        if (!drop) return Math.random() < 0.0025 ? spawn(false) : null;
        const next = { ...drop, y: drop.y + drop.speed * seconds };
        /* Now and then a glyph in the trail changes, as a terminal's would. */
        if (Math.random() < 0.04) next.glyphs = drop.glyphs.map((glyph) => (Math.random() < 0.2 ? pick() : glyph));
        return next.y - next.length > rows ? null : next;
      });
      draw();
    };
    resize();
    draw();
    const size = new ResizeObserver(() => {
      resize();
      draw();
    });
    size.observe(element);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    seen.observe(element);
    if (!still()) frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
    };
  }, []);
  return <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full text-muted-foreground" aria-hidden="true" />;
}

/* An empty page or panel: no card and no glyph. The ASCII field fills the space, and the title, a short line, and an optional action sit in its middle over a soft wash of the surface it stands on (--empty-ground: the page's background, a pane's panel color, set by the pane), so they always read and the wash never shows as a darker blob. Hosts supply the copy. `icon` is accepted for older callers and not drawn. */
export function EmptyState({
  title,
  description,
  action,
  size = "panel",
  className,
}: {
  icon?: ReactNode;
  /* `page`: a whole page with nothing in it (Cards, Trash, an empty list, a search before it runs) takes most of the screen's height, so the field reads as the page's ground; `panel` (the default): a pane, a sidebar, or a block inside a page. */
  size?: "page" | "panel";
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative isolate flex w-full items-center justify-center overflow-hidden px-6 py-16 align-center", size === "page" ? "min-h-[70vh]" : "min-h-64", className)}>
      <AsciiField />
      <div className="relative flex max-w-xl flex-col items-center gap-3 px-12 py-10 [background:radial-gradient(closest-side,color-mix(in_oklch,var(--empty-ground,var(--background))_94%,transparent)_45%,transparent)]">
        <h2 className="type-large font-semibold">{title}</h2>
        {description && <p className="muted type-small">{description}</p>}
        {action && <div className="mt-1 flex items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span className={cn("block rounded-(--radius) bg-surface [animation:pulse_1.6s_var(--motion-ease)_infinite]", className)} aria-hidden="true" />;
}

/* A grid of card-shaped placeholders: an aspect-4/3 block over two bars, in one to four columns as the content region widens. */
export function SkeletonGrid({
  count = 8,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-4 @min-[560px]/content:grid-cols-2 @min-[860px]/content:grid-cols-3 @min-[1160px]/content:grid-cols-4",
        className,
      )}
      role="status"
      aria-label="Loading"
      aria-busy="true"
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex flex-col gap-2">
          <Skeleton className="aspect-4/3 w-full" />
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}
