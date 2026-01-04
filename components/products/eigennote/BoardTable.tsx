"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  CELL_PADDING,
  columnOffset,
  isHeaderCell,
  rowOffset,
  TABLE_FONT_SIZE,
  tableHeight,
  tableWidth,
  withCell,
  type TableObject,
} from "@/lib/eigennote/canvas/table";
import { objectTransform } from "@/lib/eigennote/canvas/objects";
import { TRANSPARENT_FILL } from "@/lib/eigennote/ToolSettings";

/* A table on a board sheet: its fill, a tint on the header row and column, the ruling, and each cell's text clipped to its cell. The colors are the table's data, passed as --board-ink; the type and the header tint are the board-table classes in globals.css. A cell is edited in place by a textarea laid over it (TableCellEditor). */

const numberOf = (value: number) => Math.round(value * 100) / 100;
const inkOf = (table: TableObject) => ({ "--board-ink": table.strokeColor }) as CSSProperties;

export function TableParts({ table }: { table: TableObject }) {
  const width = tableWidth(table);
  const height = tableHeight(table);
  let rules = "";
  let at = 0;
  for (let row = 0; row <= table.rowHeights.length; row += 1) {
    rules += `M${table.x} ${numberOf(table.y + at)}H${numberOf(table.x + width)}`;
    at += table.rowHeights[row] ?? 0;
  }
  at = 0;
  for (let column = 0; column <= table.columnWidths.length; column += 1) {
    rules += `M${numberOf(table.x + at)} ${table.y}V${numberOf(table.y + height)}`;
    at += table.columnWidths[column] ?? 0;
  }
  return (
    <g style={inkOf(table)}>
      {table.fill !== TRANSPARENT_FILL && <rect x={table.x} y={table.y} width={numberOf(width)} height={numberOf(height)} fill={table.fill} />}
      {table.headerRow && <rect className="fill-(--board-ink) [fill-opacity:0.1]" x={table.x} y={table.y} width={numberOf(width)} height={table.rowHeights[0]} />}
      {table.headerColumn && <rect className="fill-(--board-ink) [fill-opacity:0.1]" x={table.x} y={table.y} width={table.columnWidths[0]} height={numberOf(height)} />}
      <path d={rules} fill="none" stroke={table.strokeColor} strokeWidth={numberOf(table.strokeWidth)} strokeLinecap="butt" />
      {table.cells.map((cells, row) =>
        cells.map((text, column) =>
          text ? (
            /* A nested svg clips its text to the cell. */
            <svg key={`${row}-${column}`} x={numberOf(table.x + columnOffset(table, column))} y={numberOf(table.y + rowOffset(table, row))} width={table.columnWidths[column]} height={table.rowHeights[row]} overflow="hidden">
              <text className="fill-(--board-ink) [font-family:Inter,var(--font-sans)] type-base select-none data-header:font-bold" data-header={isHeaderCell(table, row, column) || undefined} x={CELL_PADDING} y={CELL_PADDING + TABLE_FONT_SIZE}>
                {text.split("\n").map((line, index) => (
                  <tspan key={index} x={CELL_PADDING} dy={index === 0 ? 0 : TABLE_FONT_SIZE * 1.3}>
                    {line}
                  </tspan>
                ))}
              </text>
            </svg>
          ) : null,
        ),
      )}
    </g>
  );
}

export const TableView = memo(function TableView({
  table,
  name,
  selected,
  dx = 0,
  dy = 0,
  onActivate,
}: {
  table: TableObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  onActivate: (id: string, extend: boolean) => void;
}) {
  const transform = objectTransform(table, dx, dy);
  return (
    <g
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={table.locked || undefined}
      transform={transform}
      onClick={(event) => {
        if (event.detail === 0) onActivate(table.id, event.shiftKey);
      }}
    >
      <TableParts table={table} />
    </g>
  );
});

/* Editing one cell in place: a textarea over the cell, in the cell's type. Enter or a press elsewhere keeps the text, Shift+Enter is a new line, Tab keeps it and moves to the next cell, Escape leaves the cell as it was. */
export function TableCellEditor({
  table,
  row,
  column,
  onDone,
}: {
  table: TableObject;
  row: number;
  column: number;
  /* The edited table, and the cell to carry on in when Tab moved on. */
  onDone: (next: TableObject | null, move?: { row: number; column: number }) => void;
}) {
  const [value, setValue] = useState(table.cells[row][column]);
  const area = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const field = area.current;
      if (!field) return;
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const finish = (keep: boolean, move?: { row: number; column: number }) => {
    if (finished.current) return;
    finished.current = true;
    onDone(keep ? withCell(table, row, column, value) : null, move);
  };
  const next = () => {
    const last = table.columnWidths.length - 1;
    if (column < last) return { row, column: column + 1 };
    if (row < table.rowHeights.length - 1) return { row: row + 1, column: 0 };
    return undefined;
  };
  return (
    <foreignObject x={numberOf(table.x + columnOffset(table, column))} y={numberOf(table.y + rowOffset(table, row))} width={table.columnWidths[column]} height={table.rowHeights[row]}>
      <textarea
        ref={area}
        aria-label={`Row ${row + 1}, column ${column + 1}`}
        className="[box-sizing:border-box] w-full h-full [resize:none] border-2 border-(--board-accent) p-2 bg-[var(--note-page-background,white)] text-(--board-ink) [font:400_14px/1.3_Inter,var(--font-sans)] outline-none data-header:font-bold"
        data-header={isHeaderCell(table, row, column) || undefined}
        style={inkOf(table)}
        spellCheck={false}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          if (window.document.hasFocus()) finish(true);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") {
            event.preventDefault();
            finish(false);
          } else if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            finish(true);
          } else if (event.key === "Tab" && !event.shiftKey) {
            const move = next();
            if (!move) return;
            event.preventDefault();
            finish(true, move);
          }
        }}
      />
    </foreignObject>
  );
}
