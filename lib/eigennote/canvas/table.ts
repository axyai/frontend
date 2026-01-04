import type { Box } from "@/lib/eigennote/canvas/strokes";
import { TRANSPARENT_FILL, type TableSettings } from "@/lib/eigennote/ToolSettings";

/* The Table tool, after Notewise's: a grid of the tool's columns and rows, ruled in its border width and color, with a header row and a header column if those are on and a fill if one is chosen. A press places one at its default size and a drag sizes it, the columns and rows sharing the dragged box evenly. Every cell holds text, edited in place by a double press; the table stores each column's width, each row's height, and the cells' text, and a drag of the box never resizes a table that is already on the page. The product's own limit is ten columns and ten rows. */

type XY = { x: number; y: number };

export const CELL_WIDTH = 96;
export const CELL_HEIGHT = 40;
/* The least a cell is given when a drag sizes a table. */
export const MIN_CELL_WIDTH = 40;
export const MIN_CELL_HEIGHT = 28;
export const TABLE_FONT_SIZE = 14;
export const CELL_PADDING = 8;

export type TableObject = {
  id: string;
  kind: "table";
  /* The top left corner of the grid. */
  x: number;
  y: number;
  columnWidths: readonly number[];
  rowHeights: readonly number[];
  /* Text by row, then column. */
  cells: readonly (readonly string[])[];
  headerRow: boolean;
  headerColumn: boolean;
  strokeWidth: number;
  strokeColor: string;
  fill: string;
  /* Degrees clockwise about the center of the grid; absent when it is not turned. */
  rotation?: number;
  locked: boolean;
  group?: string;
  label?: string;
};

let tableCounter = 0;
export const newTableId = () => {
  tableCounter += 1;
  return `table-${tableCounter}`;
};

/* A table from the tool's settings: at its default cell size from a press, or spread evenly over the box a drag drew. */
export function createTable(settings: TableSettings, start: XY, end?: XY, id = newTableId()): TableObject {
  const columns = Math.min(10, Math.max(1, Math.round(settings.columnCount)));
  const rows = Math.min(10, Math.max(1, Math.round(settings.rowCount)));
  const box = end && { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
  const cellWidth = box ? Math.max(MIN_CELL_WIDTH, box.width / columns) : CELL_WIDTH;
  const cellHeight = box ? Math.max(MIN_CELL_HEIGHT, box.height / rows) : CELL_HEIGHT;
  return {
    id,
    kind: "table",
    x: box ? box.x : start.x,
    y: box ? box.y : start.y,
    columnWidths: Array.from({ length: columns }, () => cellWidth),
    rowHeights: Array.from({ length: rows }, () => cellHeight),
    cells: Array.from({ length: rows }, () => Array.from({ length: columns }, () => "")),
    headerRow: settings.rowHeader,
    headerColumn: settings.columnHeader,
    strokeWidth: settings.strokeWidth,
    strokeColor: settings.strokeColor,
    fill: settings.fillColor || TRANSPARENT_FILL,
    locked: false,
  };
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
export const tableWidth = (table: TableObject) => sum(table.columnWidths);
export const tableHeight = (table: TableObject) => sum(table.rowHeights);

/* Where a column or row starts, measured from the grid's corner. */
export const columnOffset = (table: TableObject, column: number) => sum(table.columnWidths.slice(0, column));
export const rowOffset = (table: TableObject, row: number) => sum(table.rowHeights.slice(0, row));

export const tableBounds = (table: TableObject): Box => {
  const pad = table.strokeWidth / 2;
  return { minX: table.x - pad, minY: table.y - pad, maxX: table.x + tableWidth(table) + pad, maxY: table.y + tableHeight(table) + pad };
};

/* The cell under a point, or null outside the grid. */
export function tableCellAt(table: TableObject, at: XY): { row: number; column: number } | null {
  const x = at.x - table.x;
  const y = at.y - table.y;
  if (x < 0 || y < 0 || x > tableWidth(table) || y > tableHeight(table)) return null;
  let column = 0;
  let across = table.columnWidths[0];
  while (column < table.columnWidths.length - 1 && x > across) across += table.columnWidths[++column];
  let row = 0;
  let down = table.rowHeights[0];
  while (row < table.rowHeights.length - 1 && y > down) down += table.rowHeights[++row];
  return { row, column };
}

export const isHeaderCell = (table: TableObject, row: number, column: number) => (table.headerRow && row === 0) || (table.headerColumn && column === 0);

/* The table with one cell's text changed. */
export const withCell = (table: TableObject, row: number, column: number, text: string): TableObject => ({
  ...table,
  cells: table.cells.map((cells, at) => (at === row ? cells.map((cell, index) => (index === column ? text : cell)) : cells)),
});

export const translateTable = (table: TableObject, dx: number, dy: number): TableObject => ({ ...table, x: table.x + dx, y: table.y + dy });

/* A grid reads the same mirrored, and text never mirrors, so a flip only moves it to its mirrored place. */
export function flipTable(table: TableObject, axis: "horizontal" | "vertical", center: XY): TableObject {
  if (axis === "horizontal") return { ...table, x: 2 * center.x - table.x - tableWidth(table) };
  return { ...table, y: 2 * center.y - table.y - tableHeight(table) };
}

export function tableName(table: TableObject) {
  return `${table.rowHeights.length} by ${table.columnWidths.length} table`;
}
