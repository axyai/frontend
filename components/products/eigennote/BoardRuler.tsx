"use client";

import { useMemo } from "react";
import { edgeGraduations, hideRuler, protractorGraduations, rulerGripMarks, rulerShape, useRuler, type Graduations } from "@/lib/eigennote/canvas/ruler";
import { formatLength, useMeasurementSystem } from "@/lib/eigennote/Measure";
import { useToolSettings } from "@/lib/eigennote/ToolSettings";

/* The ruler lying on a sheet (lib/eigennote/canvas/ruler.ts): a translucent straight edge, set square, or protractor graduated in the account's unit system, turned and placed by its own state. It is drawn above the ink and below the laser, takes the pointer only through the sheet's gestures, and carries a close button and, on the straight edge, the length it measures. Colors are the board-ruler classes in globals.css. */

const numberOf = (value: number) => Math.round(value * 100) / 100;

export function RulerLayer({ document, page }: { document: string; page: string }) {
  const placement = useRuler(document, page);
  const { ruler } = useToolSettings();
  const system = useMeasurementSystem();
  const size = placement.sizes[ruler.type];
  const geometry = useMemo(() => {
    const shape = rulerShape(ruler, placement.sizes);
    const parts: Graduations[] = [];
    let readout = { x: 0, y: 0 };
    let close = { x: 0, y: 0 };
    if (ruler.type === "protractor") {
      const radius = shape.halfWidth;
      const flatY = ruler.protractor === "180" ? radius / 2 : 0;
      parts.push(protractorGraduations(radius, ruler.protractor === "180" ? 180 : 360, flatY));
      readout = { x: 0, y: flatY + 22 };
      close = { x: 0, y: flatY - 22 };
      if (ruler.protractor === "360") readout = { x: 0, y: 22 };
    } else {
      for (const edge of shape.edges) parts.push(edgeGraduations(edge, system));
      if (ruler.type === "straight") {
        close = { x: -shape.halfWidth + 26, y: 0 };
        readout = { x: 0, y: 0 };
      } else {
        close = { x: shape.edges[0].a.x + shape.halfWidth * 0.62, y: shape.edges[0].a.y - shape.halfHeight * 0.62 };
        readout = { x: close.x, y: close.y + 22 };
      }
    }
    return { shape, ticks: parts.map((part) => part.ticks).join(""), labels: parts.flatMap((part) => part.labels), readout, close, grips: rulerGripMarks(ruler, placement.sizes) };
  }, [ruler, system, placement.sizes]);
  if (!placement.visible) return null;
  return (
    <g className="board-ruler" transform={`translate(${numberOf(placement.x)} ${numberOf(placement.y)}) rotate(${numberOf(placement.angle)})`} data-ruler-type={ruler.type} data-board-overlay="">
      <path className="[.board-surface[data-tool=ruler][data-ruler-cursor=ew]_&]:cursor-ew-resize [.board-surface[data-tool=ruler][data-ruler-cursor=ns]_&]:cursor-ns-resize [.board-surface[data-tool=ruler][data-ruler-cursor=nesw]_&]:cursor-nesw-resize [.board-surface[data-tool=ruler][data-ruler-cursor=nwse]_&]:cursor-nwse-resize [.board-surface[data-tool=ruler]_&]:cursor-move fill-(--ruler-body) stroke-(--ruler-ink) [stroke-width:1] [stroke-linejoin:round]" d={geometry.shape.body} />
      <path className="fill-[none] stroke-(--ruler-ink) [stroke-width:1]" d={geometry.ticks} pointerEvents="none" />
      {geometry.labels.map((label, index) => (
        <text key={index} className="fill-(--ruler-ink) [font-family:Inter,var(--font-sans)] type-micro select-none" x={numberOf(label.x)} y={numberOf(label.y)} textAnchor="middle" dominantBaseline="central" transform={label.angle ? `rotate(${numberOf(label.angle)} ${numberOf(label.x)} ${numberOf(label.y)})` : undefined} pointerEvents="none">
          {label.text}
        </text>
      ))}
      {ruler.type !== "triangle" && (
        <text className="fill-(--ruler-ink) [font-family:Inter,var(--font-sans)] type-micro select-none type-tiny font-semibold" x={numberOf(geometry.readout.x)} y={numberOf(geometry.readout.y)} textAnchor="middle" dominantBaseline="central" pointerEvents="none">
          {ruler.type === "straight" ? formatLength(size, system) : ruler.protractor === "180" ? "180°" : "360°"}
        </text>
      )}
      {!ruler.fixSize && geometry.grips.map((grip, index) => <circle key={index} className="fill-(--ruler-body) stroke-(--ruler-ink) [stroke-width:1.5] [.board-surface[data-tool=ruler]_&]:[stroke-width:2]" cx={numberOf(grip.x)} cy={numberOf(grip.y)} r={6} pointerEvents="none" aria-hidden="true" />)}
      <g
        role="button"
        tabIndex={0}
        aria-label="Put the ruler away"
        className="cursor-pointer [&_circle]:fill-(--ruler-body) [&_circle]:stroke-(--ruler-ink) [&_circle]:[stroke-width:1] [&_path]:fill-[none] [&_path]:stroke-(--ruler-ink) [&_path]:[stroke-width:1.5] [&_path]:[stroke-linecap:round] hover:[&_circle]:fill-(--ruler-ink) focus-visible:[&_circle]:fill-(--ruler-ink) hover:[&_path]:stroke-[var(--note-page-background,white)] focus-visible:[&_path]:stroke-[var(--note-page-background,white)]"
        transform={`translate(${numberOf(geometry.close.x)} ${numberOf(geometry.close.y)})`}
        onPointerDown={(event) => event.stopPropagation()}
        onClick={() => hideRuler(document, page)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          event.stopPropagation();
          hideRuler(document, page);
        }}
      >
        <circle r={9} />
        <path d="M-3.5 -3.5L3.5 3.5M3.5 -3.5L-3.5 3.5" />
      </g>
    </g>
  );
}
