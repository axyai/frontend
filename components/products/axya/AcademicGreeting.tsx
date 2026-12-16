"use client";

import { useEffect, useRef, useState } from "react";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";

/* Home's greeting: a few lines that take turns at the Full motion level only. A line holds while the pointer rests on it or the composer is in use, so it can be read to the end; there is no control for it, and the motion level in Settings stops it for good. */
export function AcademicGreeting({ name }: { name?: string }) {
  const { motion } = useAppearance();
  const [index, setIndex] = useState(0);
  const held = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const phrases = [
    name ? `What are we proving today, ${name}?` : "What are we proving today?",
    "Let’s turn “obviously” into a proof.",
    "Which paper are we reading today?",
    "Where does the argument need another step?",
    "The margins are too small. We have a chat box.",
  ];
  const count = phrases.length;

  useEffect(() => {
    const element = root.current;
    if (!element || motion !== "full") return;
    const panel = element.closest(".chat-panel");
    const raw = getComputedStyle(element)
      .getPropertyValue("--greeting-hold-duration")
      .trim();
    const delay = Number.parseFloat(raw) * (raw.endsWith("ms") ? 1 : 1000);
    if (!(delay > 0)) return;
    let visible = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
    };
    const schedule = () => {
      stop();
      if (!visible || document.hidden) return;
      timer = setTimeout(() => {
        // Do not rotate the heading while the user is composing or adjusting composer controls.
        if (
          !held.current &&
          !panel?.querySelector(".composer")?.contains(document.activeElement)
        ) {
          setIndex((current) => (current + 1) % count);
        }
        schedule();
      }, delay);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", schedule);
    panel?.addEventListener("focusin", schedule);
    panel?.addEventListener("focusout", schedule);
    return () => {
      stop();
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      panel?.removeEventListener("focusin", schedule);
      panel?.removeEventListener("focusout", schedule);
    };
  }, [count, motion]);

  return (
    <div
      ref={root}
      className="relative w-full max-w-[720px] px-8 [--greeting-hold-duration:4800ms] [--greeting-transition-duration:420ms] text-foreground motion-reduced:[--greeting-transition-duration:0ms] motion-off:[--greeting-transition-duration:0ms]"
      data-part="academic-greeting"
      data-greeting-index={index}
      data-paused={motion !== "full"}
      onPointerEnter={() => {
        held.current = true;
      }}
      onPointerLeave={() => {
        held.current = false;
      }}
    >
      <h1 className="text-[clamp(24px,3.2cqi,32px)] font-semibold tracking-[-0.015em] leading-tight">
        <span className="sr-only">
          Start a new chat{name ? `, ${name}` : ""}
        </span>
        {/* All phrases share a grid cell, reserving the tallest height without repeated screen-reader announcements. */}
        <span className="grid" aria-hidden="true">
          {phrases.map((phrase, position) => (
            <span
              key={position}
              data-part="greeting-phrase"
              className="col-start-1 row-start-1 self-end opacity-0 [filter:blur(8px)] [transform:translateY(5px)] invisible text-balance [transition:opacity_var(--greeting-transition-duration)_var(--motion-ease),filter_var(--greeting-transition-duration)_var(--motion-ease),transform_var(--greeting-transition-duration)_var(--motion-ease),visibility_0s_linear_var(--greeting-transition-duration)] data-[active=true]:opacity-100 data-[active=true]:[filter:blur(0)] data-[active=true]:[transform:translateY(0)] data-[active=true]:visible data-[active=true]:delay-[0s]!"
              data-active={position === index}
            >
              {phrase}
            </span>
          ))}
        </span>
      </h1>
    </div>
  );
}
