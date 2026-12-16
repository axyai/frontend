"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ElementType } from "react";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { scrollParent, tokenize } from "@razzui/ui/motion/textMotion";
import { cn } from "@razzui/ui/lib/utils";

/* A passage whose words light up one after another as it is scrolled through, from dim and soft to full: the reading position made visible, for a statement on a long page. Behavior after React Bits' ScrollReveal (MIT) without GSAP, and without its rotation. Progress is measured against the element's own scroller (the nearest scrolling ancestor, or the page), so it works inside a pane, a card, or the library gallery, and it is written to one custom property on the passage without re-rendering; every word derives its own brightness from that number in CSS. It starts as the passage enters near the bottom of the scroller and finishes when its end reaches `end` of the way down. The words are ordinary text, so screen readers and selection read them as written. Reduced and Off show the passage fully lit and do not listen to scrolling. */

export type ScrollRevealTextProps = {
  text: string;
  /* Soften unlit words with a blur as well as dimming them. */
  blur?: boolean;
  /* Where along the scroller's height (0 top, 1 bottom) the first word starts and the last word finishes lighting. */
  start?: number;
  end?: number;
  as?: ElementType;
  className?: string;
};

/* The passage carries one number, `--reveal` from 0 to 1, and each word works out its own light from it: word `--i` of `--n` brightens over the stretch `--reveal-soft` words wide that the progress sweeps across, from `--reveal-dim` to full, and sharpens from a blur as it does. Without `data-active` (Reduced and Off) every word is simply lit. */
export function ScrollRevealText({ text, blur = true, start = 0.9, end = 0.4, as: Tag = "p", className }: ScrollRevealTextProps) {
  const { motion } = useAppearance();
  const root = useRef<HTMLElement>(null);
  const active = motion === "full";
  const tokens = tokenize(text);
  const count = tokens.filter((token) => token.kind === "word").length;

  /* Before paint, so the first frame is already at the right brightness. */
  useLayoutEffect(() => {
    const element = root.current;
    if (!element || !active) return;
    const scroller = scrollParent(element);
    const target: HTMLElement | Window = scroller ?? window;
    let frame = 0;
    /* Progress runs from the passage's top at `start` to its bottom at `end`, kept within the travel the scroller actually has: a passage already above `start` at the top of the scroll starts there, and one the scroller cannot carry up to `end` finishes at the end of the scroll, so it always goes from dim to fully lit. */
    const measure = () => {
      frame = 0;
      const page = document.scrollingElement ?? document.documentElement;
      const box = element.getBoundingClientRect();
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      const height = scroller ? scroller.clientHeight : page.clientHeight;
      const scrolled = scroller ? scroller.scrollTop : page.scrollTop;
      const travel = Math.max(0, (scroller ? scroller.scrollHeight : page.scrollHeight) - height);
      const first = Math.min(top + height * start, box.top + scrolled);
      const last = Math.max(top + height * end - box.height, box.top + scrolled - travel);
      const span = first - last;
      const progress = span > 1 ? Math.min(1, Math.max(0, (first - box.top) / span)) : 1;
      element.style.setProperty("--reveal", progress.toFixed(4));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    /* Listen only while the passage is near the visible part of its scroller. */
    let listening = false;
    const listen = (on: boolean) => {
      if (on === listening) return;
      listening = on;
      if (on) target.addEventListener("scroll", schedule, { passive: true });
      else target.removeEventListener("scroll", schedule);
      schedule();
    };
    const visibility = new IntersectionObserver(([entry]) => listen(entry.isIntersecting), { root: scroller, rootMargin: "25% 0px" });
    visibility.observe(element);
    const resize = new ResizeObserver(schedule);
    resize.observe(element);
    if (scroller) resize.observe(scroller);
    return () => {
      visibility.disconnect();
      resize.disconnect();
      listen(false);
      if (frame) cancelAnimationFrame(frame);
      element.style.removeProperty("--reveal");
    };
  }, [active, start, end]);

  let index = 0;
  return (
    /* Words are atomic boxes (so each can blur), which bidi treats as neutral, so the passage takes its direction from its own text rather than the page's. */
    <Tag ref={root} className={cn("group/scroll-reveal-text [--text-fade:calc(var(--motion-fade-duration)_*_3)] [--reveal:1] [--reveal-soft:6] [--reveal-dim:0.16]", className)} dir="auto" data-active={active || undefined} data-blur={blur || undefined} style={{ "--n": count } as CSSProperties}>
      {tokens.map((token, position) =>
        token.kind === "space" ? (
          token.text
        ) : (
          <span key={position} className="inline-block group-data-active/scroll-reveal-text:[--lit:clamp(0,calc((var(--reveal)_*_(var(--n)_+_var(--reveal-soft))_-_var(--i))_/_var(--reveal-soft)),1)] group-data-active/scroll-reveal-text:opacity-[calc(var(--reveal-dim)_+_(1_-_var(--reveal-dim))_*_var(--lit))] group-data-active/scroll-reveal-text:group-data-blur/scroll-reveal-text:[filter:blur(calc((1_-_var(--lit))_*_3px))]" style={{ "--i": index++ } as CSSProperties}>
            {token.text}
          </span>
        ),
      )}
    </Tag>
  );
}
