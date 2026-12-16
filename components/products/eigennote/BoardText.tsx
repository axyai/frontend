"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import type { XY } from "@/lib/eigennote/canvas/geometry";
import { objectTransform, toLocalPoint } from "@/lib/eigennote/canvas/objects";
import { A4_PAGE, type PageBox } from "@/lib/eigennote/canvas/strokes";
import type { TextObject } from "@/lib/eigennote/canvas/text";
import { cn } from "@razzui/ui/lib/utils";

/* A board text's body, which a connector's label draws too. */
export const boardText = "inline-block [font-family:Inter,var(--font-sans)] font-normal not-italic leading-[1.16] whitespace-pre text-[var(--board-ink,black)] select-none data-bold:font-bold data-italic:italic data-underline:underline data-[align=center]:text-center data-[align=right]:text-right";

/* Text boxes on a board sheet: HTML inside an SVG foreignObject, so the page's text is real text laid out by the browser, in page units at any zoom. A placed box is inert to the pointer (the sheet picks it by its stored box) and an edit is a textarea in the same place and type, which grows with what is typed, as Fabric's IText does. Typography and chrome come from the board-text classes in globals.css; the box's own color is its data, passed as --board-ink. */

const numberOf = (value: number) => Math.round(value * 100) / 100;

const typeStyle = (text: TextObject) => ({ fontSize: text.fontSize, "--board-ink": text.color }) as CSSProperties;
const typeData = (text: TextObject) => ({
  "data-bold": text.bold || undefined,
  "data-italic": text.italic || undefined,
  "data-underline": text.underline || undefined,
  "data-align": text.align,
});

export const TextView = memo(function TextView({
  text,
  name,
  selected,
  dx = 0,
  dy = 0,
  onActivate,
}: {
  text: TextObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  onActivate: (id: string, extend: boolean) => void;
}) {
  const transform = objectTransform(text, dx, dy);
  /* A little room past the measured box, so a font that sets a hair wider than it measured is not clipped. */
  const slack = text.fontSize;
  return (
    <g
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={text.locked || undefined}
      data-text-id={text.id}
      transform={transform}
      onClick={(event) => {
        if (event.detail === 0) onActivate(text.id, event.shiftKey);
      }}
    >
      <foreignObject className="overflow-visible pointer-events-none" x={numberOf(text.x)} y={numberOf(text.y)} width={numberOf(text.width + slack)} height={numberOf(text.height + slack)} aria-hidden="true">
        <div className={boardText} style={typeStyle(text)} {...typeData(text)}>
          {text.text}
        </div>
      </foreignObject>
    </g>
  );
});

/* The character boundary nearest a page point, on the line nearest it, measured on the editor's hidden copy of its text: each boundary's caret is read as a client point and taken back into the box's own unturned frame through the sheet's screen matrix and toLocalPoint, so zoom and a turn are undone. The placed text is not asked (caretPositionFromPoint): it takes no pointer and may be turned. Null when nothing can be measured. */
function caretOffset(measure: HTMLElement | null, text: TextObject, at: XY): number | null {
  const node = measure?.firstChild;
  const matrix = measure?.closest("svg")?.getScreenCTM()?.inverse();
  if (!(node instanceof Text) || !matrix) return null;
  const target = toLocalPoint(text, at);
  /* The copy ends in a zero-width space that is not part of the value. */
  const length = Math.max(0, (node.textContent ?? "").length - 1);
  const range = window.document.createRange();
  const marks: { offset: number; x: number; y: number }[] = [];
  for (let offset = 0; offset <= length; offset += 1) {
    range.setStart(node, offset);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    const page = new DOMPoint(rect.left + rect.width / 2, rect.top + rect.height / 2).matrixTransform(matrix);
    const local = toLocalPoint(text, { x: page.x, y: page.y });
    marks.push({ offset, x: local.x, y: local.y });
  }
  if (marks.length === 0) return null;
  const nearestLine = Math.min(...marks.map((mark) => Math.abs(mark.y - target.y)));
  const onLine = marks.filter((mark) => Math.abs(mark.y - target.y) <= nearestLine + 0.5);
  return onLine.reduce((best, mark) => (Math.abs(mark.x - target.x) < Math.abs(best.x - target.x) ? mark : best)).offset;
}

/* Editing in place: a textarea laid over a hidden copy of its text, which sets the box's size as it grows and is what gets measured when the edit ends. Escape or a press anywhere else ends the edit; Enter is a new line, as in IText. A double press opens it with the caret under the press (`caret`, a page point); otherwise the caret is at the end. */
export function TextEditor({ text, page = A4_PAGE, caret, onDone }: { text: TextObject; page?: PageBox; caret?: XY; onDone: (value: string, size: { width: number; height: number }) => void }) {
  const [value, setValue] = useState(text.text);
  const line = useRef<HTMLSpanElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);

  /* Focus on the next frame, as the frontend defers enterEditing, so the press that opened the box has finished moving focus first. */
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const field = area.current;
      if (!field) return;
      field.focus({ preventScroll: true });
      const offset = (caret && caretOffset(line.current, text, caret)) ?? field.value.length;
      field.setSelectionRange(offset, offset);
    });
    return () => cancelAnimationFrame(frame);
  }, [caret, text]);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDone(value, { width: Math.max(1, line.current?.offsetWidth ?? text.width), height: Math.max(1, line.current?.offsetHeight ?? text.height) });
  };

  return (
    /* The frame is the page's own size, so a box typed toward a landscape page's far edge keeps growing until the paper ends. */
    <foreignObject className="overflow-visible pointer-events-none" x={numberOf(text.x)} y={numberOf(text.y)} width={page.width} height={page.height}>
      <div className={cn("relative min-w-0.5 pointer-events-auto outline-1 outline-(--board-accent) outline-offset-2 [&>textarea]:absolute [&>textarea]:inset-0 [&>textarea]:[font:inherit] [&>textarea]:leading-[inherit] [&>textarea]:whitespace-pre [&>textarea]:w-[calc(100%_+_2px)] [&>textarea]:h-full [&>textarea]:min-w-0 [&>textarea]:m-0 [&>textarea]:p-0 [&>textarea]:border-0 [&>textarea]:overflow-hidden [&>textarea]:[resize:none] [&>textarea]:bg-transparent [&>textarea]:text-inherit [&>textarea]:[caret-color:var(--board-ink,black)] [&>textarea]:[text-decoration:inherit] [&>textarea]:outline-none", boardText)} style={typeStyle(text)} {...typeData(text)}>
        {/* The zero-width space gives a trailing new line its height. */}
        <span ref={line} className="block invisible" aria-hidden="true">
          {`${value}\u200b`}
        </span>
        <textarea
          ref={area}
          aria-label="Text"
          rows={1}
          wrap="off"
          spellCheck={false}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => {
            /* Leaving the window is not leaving the box: focus comes back to it. */
            if (window.document.hasFocus()) finish();
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key !== "Escape") return;
            event.preventDefault();
            area.current?.closest("svg")?.focus({ preventScroll: true });
          }}
        />
      </div>
    </foreignObject>
  );
}
