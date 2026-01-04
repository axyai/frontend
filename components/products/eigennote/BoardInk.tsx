"use client";

import { memo, useSyncExternalStore } from "react";
import { CalcView } from "@/components/products/eigennote/BoardCalc";
import { ImageView } from "@/components/products/eigennote/BoardImage";
import { LatexView } from "@/components/products/eigennote/BoardLatex";
import { TableParts, TableView } from "@/components/products/eigennote/BoardTable";
import type { TableObject } from "@/lib/eigennote/canvas/table";
import { TextView } from "@/components/products/eigennote/BoardText";
import { ConnectorView, ShapeParts } from "@/components/products/eigennote/BoardConnector";
import { objectTransform, type BoardObject } from "@/lib/eigennote/canvas/objects";
import { isConnectorShape, type ShapeObject } from "@/lib/eigennote/canvas/shapes";
import { cachedShape, type Box, type Stroke, type StrokeShape } from "@/lib/eigennote/canvas/strokes";

/* The painted layers of a board sheet. Ink and shapes are SVG rather than Canvas 2D: objects are stored as vectors in page units, so SVG draws them crisp at every zoom with no backing-store resizing, keeps one element per object for selection outlines and accessible names, and leaves hit testing to plain geometry in lib/eigennote/canvas/hitTest.ts. Colors of ink and shapes are the note's data; every color of the tool chrome comes from the board-* classes in globals.css, whose fill and stroke override the neutral fallback attributes here. */

const numberOf = (value: number) => Math.round(value * 100) / 100;

export const StrokePath = memo(function StrokePath({
  stroke,
  name,
  selected,
  dx = 0,
  dy = 0,
  onActivate,
}: {
  stroke: Stroke;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  /* Assistive technology's click on the stroke (pointer clicks are handled by the sheet's geometry). */
  onActivate: (id: string, extend: boolean) => void;
}) {
  const shape = cachedShape(stroke);
  const transform = objectTransform(stroke, dx, dy);
  const dot = stroke.points.length === 1;
  return (
    <path
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={stroke.locked || undefined}
      d={shape.d}
      transform={transform}
      opacity={stroke.opacity < 1 ? numberOf(stroke.opacity) : undefined}
      fill={shape.mode === "fill" ? stroke.color : "none"}
      stroke={shape.mode === "stroke" ? stroke.color : undefined}
      strokeWidth={shape.mode === "stroke" ? numberOf(shape.width) : undefined}
      strokeLinecap={shape.mode === "stroke" ? (stroke.cap === "butt" && dot ? "square" : stroke.cap) : undefined}
      strokeLinejoin="round"
      strokeDasharray={shape.mode === "stroke" && stroke.dash ? stroke.dash.join(" ") : undefined}
      onClick={(event) => {
        if (event.detail === 0) onActivate(stroke.id, event.shiftKey);
      }}
    />
  );
});

export const ShapeView = memo(function ShapeView({
  shape,
  name,
  selected,
  dx = 0,
  dy = 0,
  onActivate,
}: {
  shape: ShapeObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  onActivate: (id: string, extend: boolean) => void;
}) {
  const transform = objectTransform(shape, dx, dy);
  return (
    <g
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={shape.locked || undefined}
      data-shape={shape.shape}
      transform={transform}
      onClick={(event) => {
        if (event.detail === 0) onActivate(shape.id, event.shiftKey);
      }}
    >
      <ShapeParts shape={shape} />
    </g>
  );
});

/* Any object on the page, drawn by its kind; a line or an arrow is a connector (BoardConnector.tsx), whose caption hides while it is being written. */
export function ObjectView({
  object,
  captionHidden,
  ...props
}: {
  object: BoardObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  captionHidden?: boolean;
  onActivate: (id: string, extend: boolean) => void;
}) {
  if (object.kind === "shape") return isConnectorShape(object) ? <ConnectorView shape={object} captionHidden={captionHidden} {...props} /> : <ShapeView shape={object} {...props} />;
  if (object.kind === "text") return <TextView text={object} {...props} />;
  if (object.kind === "latex") return <LatexView block={object} {...props} />;
  if (object.kind === "calc") return <CalcView block={object} {...props} />;
  if (object.kind === "table") return <TableView table={object} {...props} />;
  if (object.kind === "image") return <ImageView image={object} {...props} />;
  return <StrokePath stroke={object} {...props} />;
}

export type LiveInk = {
  shape: StrokeShape;
  color: string;
  opacity: number;
  cap: Stroke["cap"];
  dash: readonly number[] | null;
  /* The predicted tail of the fast latency mode: drawn, never stored. */
  tail: { d: string; width: number } | null;
};
export type LiveState = {
  ink: LiveInk | null;
  /* The shape being dragged out, drawn exactly as it will land. */
  shape: ShapeObject | null;
  /* The table being dragged out, drawn as it will land. */
  table: TableObject | null;
  lasso: { kind: "freeform"; points: string } | { kind: "rectangle"; box: Box } | null;
  eraser: { x: number; y: number; r: number } | null;
};
export const idleLive: LiveState = { ink: null, shape: null, table: null, lasso: null, eraser: null };

/* A tiny store for what a gesture paints each frame, so only LiveLayer re-renders while the pen moves. */
export type LiveSource = { get: () => LiveState; set: (next: LiveState) => void; subscribe: (listener: () => void) => () => void };
export function createLiveSource(): LiveSource {
  let value = idleLive;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (next === value) return;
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

export function LiveLayer({ source, showEraser }: { source: LiveSource; showEraser: boolean }) {
  const live = useSyncExternalStore(source.subscribe, source.get, () => idleLive);
  const { ink, shape, table, lasso } = live;
  const eraser = showEraser ? live.eraser : null;
  return (
    <g aria-hidden="true" pointerEvents="none" data-board-overlay="">
      {ink && (
        <g opacity={ink.opacity < 1 ? numberOf(ink.opacity) : undefined}>
          {ink.shape.mode === "fill" ? (
            <path d={ink.shape.d} fill={ink.color} />
          ) : (
            <path
              d={ink.shape.d}
              fill="none"
              stroke={ink.color}
              strokeWidth={numberOf(ink.shape.width)}
              strokeLinecap={ink.cap}
              strokeLinejoin="round"
              strokeDasharray={ink.dash ? ink.dash.join(" ") : undefined}
            />
          )}
          {ink.tail && <path d={ink.tail.d} fill="none" stroke={ink.color} strokeWidth={numberOf(ink.tail.width)} strokeLinecap={ink.cap} strokeLinejoin="round" />}
        </g>
      )}
      {table && <TableParts table={table} />}
      {shape && (
        <g data-live-shape={shape.shape}>
          <ShapeParts shape={shape} />
        </g>
      )}
      {lasso?.kind === "freeform" && <polyline className="fill-[color-mix(in_oklch,var(--board-accent)_8%,transparent)] stroke-[color-mix(in_oklch,var(--board-accent)_70%,transparent)] [stroke-width:1.5] [stroke-dasharray:4_4] [vector-effect:non-scaling-stroke]" points={lasso.points} fill="none" />}
      {lasso?.kind === "rectangle" && (
        <rect className="fill-[color-mix(in_oklch,var(--board-accent)_8%,transparent)] stroke-[color-mix(in_oklch,var(--board-accent)_70%,transparent)] [stroke-width:1.5] [stroke-dasharray:4_4] [vector-effect:non-scaling-stroke]" x={lasso.box.minX} y={lasso.box.minY} width={lasso.box.maxX - lasso.box.minX} height={lasso.box.maxY - lasso.box.minY} fill="none" />
      )}
      {eraser && <circle className="fill-[color-mix(in_oklch,var(--board-accent)_10%,transparent)] stroke-(--board-accent) [stroke-width:1] [vector-effect:non-scaling-stroke]" cx={eraser.x} cy={eraser.y} r={eraser.r} fill="none" />}
    </g>
  );
}
