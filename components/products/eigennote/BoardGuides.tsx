"use client";

import { useSyncExternalStore } from "react";
import type { XY } from "@/lib/eigennote/canvas/geometry";
import type { SnapDrawing } from "@/lib/eigennote/canvas/snapping";

/* The snapping and binding overlay inside a sheet's svg (lib/eigennote/canvas/snapping.ts and connectors.ts draw nothing themselves): hairline guides across the aligned objects from the farthest to the nearest, small crosses where edges meet, spacing marks in each equal gap (a short line with end ticks, no numbers), and the outline of the object a connector's end would bind to. It is drawn from an imperative source the gesture writes on its own frame, the way the live stroke and the laser are, so per-move work never goes through React state; nothing here is stored, and like every overlay it carries `data-board-overlay` so an export leaves it out. Guides come and go at once because they follow the pointer, under every motion preference; the binding outline fades in on the fade duration, which Off zeroes. Colors are the board sheet's tokens (app/globals.css, with their dark-paper values in Board.tsx's noteDesk) held to the paper, which is light in every theme: the guides in the pink hue, the binding outline in the paper's accent. */

/* `binding` is the target's outline in page units, named by the target so a new target fades in afresh. */
export type BoardBindingOutline = { id: string; points: readonly XY[] };
export type BoardGuideState = { snap: SnapDrawing | null; binding?: BoardBindingOutline | null };
export type GuideSource = { get: () => BoardGuideState; set: (next: BoardGuideState) => void; subscribe: (listener: () => void) => () => void };

export const idleGuides: BoardGuideState = { snap: null, binding: null };

const isIdle = (state: BoardGuideState) => state.snap === null && !state.binding;

export function createGuideSource(): GuideSource {
  let value = idleGuides;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (next === value || (isIdle(next) && isIdle(value)) || (next.snap === null && value.snap === null && next.binding === value.binding)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const numberOf = (value: number) => Math.round(value * 100) / 100;

/* `scale` is the sheet's pixels per page unit, so crosses and ticks keep one size on screen at any zoom. */
export function BoardGuides({ source, scale }: { source: GuideSource; scale: number }) {
  const { snap, binding } = useSyncExternalStore(source.subscribe, source.get, () => idleGuides);
  if ((!snap && !binding) || scale <= 0) return null;
  const cross = 3 / scale;
  const tick = 4 / scale;
  return (
    <g aria-hidden="true" pointerEvents="none" data-board-overlay="">
      {binding && binding.points.length > 1 && <path key={`b-${binding.id}`} className="fill-[none] stroke-(--board-accent) [stroke-width:2] [stroke-linejoin:round] [vector-effect:non-scaling-stroke] [animation:board-binding-in_var(--motion-fade-duration)_var(--motion-ease)]" d={`M${binding.points.map((point) => `${numberOf(point.x)} ${numberOf(point.y)}`).join("L")}Z`} />}
      {snap?.guides.map((guide, index) =>
        guide.axis === "x" ? (
          <line key={`g${index}`} className="fill-[none] stroke-(--board-guide) [stroke-width:1] [vector-effect:non-scaling-stroke]" x1={numberOf(guide.at)} y1={numberOf(guide.from)} x2={numberOf(guide.at)} y2={numberOf(guide.to)} />
        ) : (
          <line key={`g${index}`} className="fill-[none] stroke-(--board-guide) [stroke-width:1] [vector-effect:non-scaling-stroke]" x1={numberOf(guide.from)} y1={numberOf(guide.at)} x2={numberOf(guide.to)} y2={numberOf(guide.at)} />
        ),
      )}
      {snap?.crosses.map((point, index) => (
        <path
          key={`c${index}`}
          className="fill-[none] stroke-(--board-guide) [stroke-width:1] [vector-effect:non-scaling-stroke]"
          d={`M${numberOf(point.x - cross)} ${numberOf(point.y - cross)}L${numberOf(point.x + cross)} ${numberOf(point.y + cross)}M${numberOf(point.x - cross)} ${numberOf(point.y + cross)}L${numberOf(point.x + cross)} ${numberOf(point.y - cross)}`}
        />
      ))}
      {snap?.marks.map((mark, index) => (
        <path
          key={`m${index}`}
          className="fill-[none] stroke-(--board-guide) [stroke-width:1] [vector-effect:non-scaling-stroke]"
          d={
            mark.axis === "x"
              ? `M${numberOf(mark.from)} ${numberOf(mark.at)}H${numberOf(mark.to)}M${numberOf(mark.from)} ${numberOf(mark.at - tick)}V${numberOf(mark.at + tick)}M${numberOf(mark.to)} ${numberOf(mark.at - tick)}V${numberOf(mark.at + tick)}`
              : `M${numberOf(mark.at)} ${numberOf(mark.from)}V${numberOf(mark.to)}M${numberOf(mark.at - tick)} ${numberOf(mark.from)}H${numberOf(mark.at + tick)}M${numberOf(mark.at - tick)} ${numberOf(mark.to)}H${numberOf(mark.at + tick)}`
          }
        />
      ))}
    </g>
  );
}
