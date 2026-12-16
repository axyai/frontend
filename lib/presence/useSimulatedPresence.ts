"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";

/* Simulated collaborators for previews and product samples: wandering pointers and who is typing. Timers pause while the tab is hidden and stop while disabled; nothing talks to a network. Hosts map the 0 to 1 points onto their own surface (a page, a text grid, a card). */

export type SimulatedPoint = { x: number; y: number };

/* Full motion streams small steps every PRESENCE_TICK ms, so pass it as LiveCursor's `glide`; Reduced and Off jump now and then instead. */
export const PRESENCE_TICK = 120;
const PRESENCE_JUMP = 1400;
const TYPING_TICK = 1600;

const pick = (): SimulatedPoint => ({ x: 0.06 + Math.random() * 0.84, y: 0.1 + Math.random() * 0.8 });

/* Runs the latest `step` every `delay` ms while enabled and the tab is visible. */
function useVisibleInterval(step: () => void, delay: number, enabled: boolean) {
  const latest = useRef(step);
  useLayoutEffect(() => {
    latest.current = step;
  });
  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    const start = () => {
      if (timer === undefined && !document.hidden) timer = window.setInterval(() => latest.current(), delay);
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [delay, enabled]);
}

/* One wandering point per start, as 0 to 1 fractions. Under Full each walker eases toward a target, rests, and picks another; under Reduced and Off it jumps. The walker at `idle` stays put. Only the first render's `starts` are read, so change the count by remounting with a new key. */
export function useSimulatedCursors(
  starts: readonly SimulatedPoint[],
  { enabled = true, idle = null }: { enabled?: boolean; idle?: number | null } = {},
) {
  const { motion } = useAppearance();
  const smooth = motion === "full";
  const [points, setPoints] = useState<SimulatedPoint[]>(() => starts.map(({ x, y }) => ({ x, y })));
  const walkers = useRef(starts.map((point) => ({ x: point.x, y: point.y, tx: point.x, ty: point.y, rest: 0 })));
  useVisibleInterval(
    () => {
      walkers.current.forEach((walker, index) => {
        if (index === idle) return;
        if (!smooth) {
          if (Math.random() < 0.4) Object.assign(walker, pick());
          return;
        }
        if (walker.rest > 0) {
          walker.rest -= 1;
          return;
        }
        const dx = walker.tx - walker.x;
        const dy = walker.ty - walker.y;
        const distance = Math.hypot(dx, dy);
        const move = Math.max(0.012, distance * 0.16);
        if (distance <= move) {
          const next = pick();
          Object.assign(walker, { x: walker.tx, y: walker.ty, tx: next.x, ty: next.y, rest: 4 + Math.floor(Math.random() * 22) });
        } else {
          walker.x += (dx / distance) * move;
          walker.y += (dy / distance) * move;
        }
      });
      setPoints(walkers.current.map(({ x, y }) => ({ x, y })));
    },
    smooth ? PRESENCE_TICK : PRESENCE_JUMP,
    enabled,
  );
  return points;
}

/* Who among `names` is typing right now: the first starts typing, then each starts and stops at random. Empty while disabled. */
export function useSimulatedTyping(names: readonly string[], { enabled = true }: { enabled?: boolean } = {}) {
  const [typing, setTyping] = useState<string[]>(() => names.slice(0, 1));
  useVisibleInterval(
    () =>
      setTyping((current) => {
        const next = names.filter((name) => Math.random() < (current.includes(name) ? 0.6 : 0.35));
        return next.length === current.length && next.every((name, index) => name === current[index]) ? current : next;
      }),
    TYPING_TICK,
    enabled,
  );
  return enabled ? typing.filter((name) => names.includes(name)) : [];
}
