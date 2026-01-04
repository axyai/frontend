"use client";

import { memo, type CSSProperties } from "react";
import { calcRender, type CalcObject, type CalcStyle } from "@/lib/eigennote/canvas/calc";
import { objectTransform } from "@/lib/eigennote/canvas/objects";
import { boardLatex } from "@/components/products/eigennote/BoardLatex";

/* A calculation on a board sheet: the typeset expression and its answer in a foreignObject, inert to the pointer like text and LaTeX. It draws with the board-latex classes, the way the product renders it through the same pipeline as a LaTeX block; an expression that no longer evaluates is drawn with its reason and takes the danger color from CSS. */

const numberOf = (value: number) => Math.round(value * 100) / 100;
export const calcInk = (style: CalcStyle) => ({ fontSize: style.fontSize, "--board-ink": style.color }) as CSSProperties;

export const CalcView = memo(function CalcView({
  block,
  name,
  selected,
  dx = 0,
  dy = 0,
  onActivate,
}: {
  block: CalcObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  onActivate: (id: string, extend: boolean) => void;
}) {
  const transform = objectTransform(block, dx, dy);
  const slack = block.fontSize;
  const { html, error } = calcRender(block.expression);
  return (
    <g
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={block.locked || undefined}
      data-calc-id={block.id}
      transform={transform}
      onClick={(event) => {
        if (event.detail === 0) onActivate(block.id, event.shiftKey);
      }}
    >
      <foreignObject className="overflow-visible pointer-events-none" x={numberOf(block.x)} y={numberOf(block.y)} width={numberOf(block.width + slack)} height={numberOf(block.height + slack)} aria-hidden="true">
        <div className={boardLatex} data-error={error || undefined} style={calcInk(block)} dangerouslySetInnerHTML={{ __html: html }} />
      </foreignObject>
    </g>
  );
});
