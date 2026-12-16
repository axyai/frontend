"use client";

import { memo, type CSSProperties } from "react";
import { connectorEnds } from "@/lib/eigennote/canvas/connectors";
import { objectTransform } from "@/lib/eigennote/canvas/objects";
import { backDash, CAPTION_PAD, captionBox, captionSizeOf, partPath, shapeParts, type ShapeObject } from "@/lib/eigennote/canvas/shapes";
import { TRANSPARENT_FILL } from "@/lib/eigennote/ToolSettings";
import { cn } from "@razzui/ui/lib/utils";
import { boardText } from "@/components/products/eigennote/BoardText";

/* A connector's handle, which the canvas draws too. */
export const boardHandle = "data-control:outline-none data-control:focus-visible:stroke-(--board-focus) data-control:focus-visible:[stroke-width:3] data-control:data-hidden:pointer-events-none data-control:data-hidden:[&:not(:focus-visible)]:opacity-0 fill-[var(--note-page-background,white)] stroke-(--board-accent) [stroke-width:1.5] [vector-effect:non-scaling-stroke] [animation:board-selection-in_var(--motion-fade-duration)_var(--motion-ease)] data-[handle=rotate]:fill-(--board-accent) data-[handle=rotate]:cursor-grab [&&]:data-[cursor=ns]:cursor-ns-resize [&&]:data-[cursor=ew]:cursor-ew-resize [&&]:data-[cursor=nesw]:cursor-nesw-resize [&&]:data-[cursor=nwse]:cursor-nwse-resize";

/* How a shape and a connector paint. A connector is a line or an arrow (lib/eigennote/canvas/connectors.ts keeps its bound ends on their targets): its run goes through shapeParts, which follows an elbow's corners, its heads are the shape's caps, and its caption is HTML in a foreignObject at the run's middle, set in the text boxes' type in the connector's own color, over a knock-out in the paper's color (--note-page-background) so the line breaks around it. Nothing here is interactive: the sheet picks a connector by its geometry, caption included (hitTest.ts), and a connector's two end handles are drawn only while it is the one thing selected. */
/* The binding outline on the object an end would bind to (drawn in BoardGuides.tsx) is in the paper's accent (--board-accent, the accent held to a lightness that reads on the paper, never --accent itself) and fades in on the fade duration, opacity only, which Off zeroes. A caption sits on a knock-out in the paper's own color, so the line breaks around its text, set in the text boxes' type and centered on the run's middle. A single selected connector's end handles are the selection handles' rings with a move cursor; a bound end is filled, as the turn handle is. */

const numberOf = (value: number) => Math.round(value * 100) / 100;

/* A shape's parts as Fabric paints them: butt ends and mitred corners, the line type's dash on outlines, solid heads in the stroke color with a hairline edge, and back lines dashed [6, 4]. */
export function ShapeParts({ shape }: { shape: ShapeObject }) {
  const fill = shape.fill === TRANSPARENT_FILL ? "none" : shape.fill;
  return shapeParts(shape).map((part, index) => {
    const d = partPath(part);
    if (part.paint === "head") return <path key={index} d={d} fill={shape.color} stroke={shape.color} strokeWidth={1} strokeLinejoin="miter" />;
    const dash = part.paint === "back" ? backDash : part.paint === "cap" ? null : shape.dash;
    return (
      <path
        key={index}
        d={d}
        fill={part.paint === "filled" ? fill : "none"}
        stroke={shape.color}
        strokeWidth={numberOf(shape.width)}
        strokeLinecap="butt"
        strokeLinejoin="miter"
        strokeDasharray={dash ? dash.join(" ") : undefined}
      />
    );
  });
}

/* The caption at the run's middle, in the connector's own frame: the knock-out, then the text centered on it. A little room past the measured box, as a text box keeps, so a font that sets a hair wider is not clipped. */
export function ConnectorCaption({ shape }: { shape: ShapeObject }) {
  const box = captionBox(shape);
  if (!box || !shape.caption) return null;
  const size = captionSizeOf(shape);
  const slack = size.fontSize;
  const middle = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
  return (
    <g aria-hidden="true">
      <rect className="fill-[var(--note-page-background,white)]" x={numberOf(box.minX)} y={numberOf(box.minY)} width={numberOf(box.maxX - box.minX)} height={numberOf(box.maxY - box.minY)} />
      <foreignObject className="overflow-visible pointer-events-none" x={numberOf(middle.x - (size.width + slack) / 2)} y={numberOf(box.minY + CAPTION_PAD)} width={numberOf(size.width + slack)} height={numberOf(size.height + slack)}>
        <div className={cn("block! w-full text-center", boardText)} data-align="center" style={{ fontSize: size.fontSize, "--board-ink": shape.color } as CSSProperties}>
          {shape.caption}
        </div>
      </foreignObject>
    </g>
  );
}

export const ConnectorView = memo(function ConnectorView({
  shape,
  name,
  selected,
  dx = 0,
  dy = 0,
  captionHidden = false,
  onActivate,
}: {
  shape: ShapeObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  /* The caption is being written in place, so the editor stands where it was. */
  captionHidden?: boolean;
  /* Assistive technology's click on the connector (pointer clicks are handled by the sheet's geometry). */
  onActivate: (id: string, extend: boolean) => void;
}) {
  return (
    <g
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={shape.locked || undefined}
      data-shape={shape.shape}
      data-connector=""
      data-route={shape.route ?? "straight"}
      transform={objectTransform(shape, dx, dy)}
      onClick={(event) => {
        if (event.detail === 0) onActivate(shape.id, event.shiftKey);
      }}
    >
      <ShapeParts shape={shape} />
      {!captionHidden && <ConnectorCaption shape={shape} />}
    </g>
  );
});

/* The two handles a single selected connector shows in place of the frame's eight: a ring on each painted end, sized from the sheet's scale so they keep one size on screen. A press on one is read by useBoardGestures from the same ends (`endAt`), so the drawn handle and the grab area agree; moving an end by keyboard is not offered this round. */
export function ConnectorEndHandles({ shape, size }: { shape: ShapeObject; size: number }) {
  const { start, end } = connectorEnds(shape);
  return (
    <g aria-hidden="true" data-board-overlay="">
      <circle className={cn("cursor-move data-bound:fill-(--board-accent)!", boardHandle)} data-end="start" data-bound={shape.startBinding ? "" : undefined} cx={numberOf(start.x)} cy={numberOf(start.y)} r={size * 0.6} />
      <circle className={cn("cursor-move data-bound:fill-(--board-accent)!", boardHandle)} data-end="end" data-bound={shape.endBinding ? "" : undefined} cx={numberOf(end.x)} cy={numberOf(end.y)} r={size * 0.6} />
    </g>
  );
}
