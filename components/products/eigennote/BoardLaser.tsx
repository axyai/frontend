"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The laser pointer, after Notewise's pointer tool: three modes, a color, a dot size, and a fade-out delay for the two that leave a mark. Dot is a glowing dot that follows the pointer, hovering or pressed. Line draws a trail behind the pressed pointer whose tail fades the Line fade-out delay after each part was drawn, so the length of the trail is how far the pointer travels in that time. Delay draws a stroke that holds for as long as the pointer is down and, once it lifts, for the Delay fade-out delay, and then fades over half a second. It is an overlay, never an object: nothing is stored, selected, or undone. Positions are page units, so the dot keeps its place on the paper at any zoom. Under Reduced and Off the fades are cut: a mark is whole until it expires and then gone. The color arrives as --board-ink; the glow is in globals.css. */

type XY = { x: number; y: number };
type LaserPoint = XY & { t: number };
export type LaserType = "dot" | "line" | "delay";
export type LaserState = {
  /* Where the dot is, when there is one: hovering, or pressed. */
  at: XY | null;
  held: boolean;
  /* What the Line and Delay modes have drawn, oldest first. */
  trail: readonly LaserPoint[];
  /* When the pointer lifted, for Delay's hold and fade. */
  releasedAt: number | null;
  /* The clock at the last change; the layer ages the trail against it without reading the time while it renders. */
  now: number;
};

export const idleLaser: LaserState = { at: null, held: false, trail: [], releasedAt: null, now: 0 };
export type LaserSource = {
  get: () => LaserState;
  subscribe: (listener: () => void) => () => void;
  hover: (at: XY) => void;
  leave: () => void;
  press: (at: XY) => void;
  move: (at: XY, type: LaserType) => void;
  release: () => void;
  hide: () => void;
};

/* How often a trail is redrawn while there is anything to age, and how long Delay's fade takes once its hold is over, in milliseconds. */
const TICK_MS = 33;
export const DELAY_FADE_MS = 500;

export function createLaserSource(getSettings: () => { type: LaserType; lineFade: number; delayFade: number }): LaserSource {
  let value = idleLaser;
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;
  const now = () => performance.now();
  const set = (next: LaserState) => {
    value = next === idleLaser ? idleLaser : { ...next, now: now() };
    listeners.forEach((listener) => listener());
  };
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
  };
  /* Drop what has expired, and stop ticking once nothing is left to age. */
  const tick = () => {
    const { type, lineFade, delayFade } = getSettings();
    const time = now();
    let trail = value.trail;
    if (type === "line") trail = trail.filter((point) => time - point.t < lineFade);
    let releasedAt = value.releasedAt;
    let at = value.at;
    if (type === "delay" && releasedAt !== null && time - releasedAt >= delayFade + DELAY_FADE_MS) {
      /* The held stroke and its dot are gone together. */
      trail = [];
      releasedAt = null;
      at = null;
    }
    if (trail.length === 0 && !at && !value.held) {
      stop();
      set(idleLaser);
      return;
    }
    if (trail.length === 0 && value.trail.length === 0 && releasedAt === value.releasedAt) {
      /* A dot alone has no clock to run. */
      stop();
      return;
    }
    set({ ...value, at, trail, releasedAt });
  };
  const run = () => {
    if (timer === undefined) timer = setInterval(tick, TICK_MS);
  };
  return {
    get: () => value,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hover(at) {
      if (value.held) return;
      set({ ...value, at });
      if (value.trail.length > 0) run();
    },
    leave() {
      if (value.held) return;
      if (value.trail.length === 0) {
        stop();
        set(idleLaser);
      } else set({ ...value, at: null });
    },
    press(at) {
      const { type } = getSettings();
      set({ at, held: true, trail: type === "dot" ? [] : [{ ...at, t: now() }], releasedAt: null, now: 0 });
      if (type !== "dot") run();
    },
    move(at, type) {
      if (!value.held) return;
      const trail = type === "dot" ? value.trail : [...value.trail, { ...at, t: now() }];
      set({ ...value, at, trail });
    },
    release() {
      if (!value.held) return;
      const { type } = getSettings();
      if (type === "delay") {
        set({ ...value, held: false, releasedAt: now() });
        run();
      } else set({ ...value, held: false });
    },
    hide() {
      stop();
      if (value !== idleLaser) set(idleLaser);
    },
  };
}

const numberOf = (value: number) => Math.round(value * 100) / 100;

export function LaserLayer({ source }: { source: LaserSource }) {
  const state = useSyncExternalStore(source.subscribe, source.get, () => idleLaser);
  const { laser } = useToolSettings();
  const { motion } = useAppearance();
  if (!state.at && state.trail.length === 0) return null;
  const radius = laser.size / 2;
  const width = Math.max(2, laser.size * 0.5);
  const full = motion === "full";
  const ink = { "--board-ink": laser.color } as CSSProperties;

  /* One opacity per segment: Line thins each by its age, Delay holds the whole stroke and then fades it. */
  const life = (point: LaserPoint) => {
    if (laser.type === "line") return Math.max(0, 1 - (state.now - point.t) / laser.lineFade);
    if (laser.type === "delay" && state.releasedAt !== null) return Math.max(0, 1 - (state.now - state.releasedAt - laser.delayFade) / DELAY_FADE_MS);
    return 1;
  };
  const shown = (amount: number) => (full ? amount : amount > 0 ? 1 : 0);
  const segments = state.trail.slice(1).map((point, index) => ({ from: state.trail[index], to: point, alpha: shown(life(point)) }));

  return (
    <g aria-hidden="true" pointerEvents="none" style={ink} data-laser-type={laser.type} data-board-overlay="">
      {segments.map(
        ({ from, to, alpha }) =>
          alpha > 0.01 && <path key={`${from.t}-${to.t}`} className="fill-[none] stroke-(--board-ink) [stroke-linecap:round]" d={`M${numberOf(from.x)} ${numberOf(from.y)}L${numberOf(to.x)} ${numberOf(to.y)}`} strokeWidth={numberOf(width)} opacity={numberOf(alpha * 0.85)} />,
      )}
      {state.at && (
        <g opacity={laser.type === "delay" && state.releasedAt !== null ? numberOf(shown(life({ ...state.at, t: 0 }))) : 1}>
          <circle className="fill-(--board-ink)" cx={numberOf(state.at.x)} cy={numberOf(state.at.y)} r={numberOf(radius * 2)} opacity={0.2} />
          <circle className="fill-(--board-ink)" cx={numberOf(state.at.x)} cy={numberOf(state.at.y)} r={numberOf(radius * 1.5)} opacity={0.4} />
          <circle className="fill-(--board-ink)" cx={numberOf(state.at.x)} cy={numberOf(state.at.y)} r={numberOf(radius)} opacity={0.9} />
        </g>
      )}
    </g>
  );
}
