import { formatQuantity } from "./Plot";
import { failed, isRecord, readJsonObject, text, type Read } from "./Json";

/* Structured tables and matrices. A table's numeric columns are right-aligned on the decimal point (missing decimals are padded invisibly, so 1.5 and 12.25 line up without being rewritten as 1.50), with each column's unit in its heading. A matrix is typeset through KaTeX, and a numeric square one also gets its determinant (exact for integers, by Bareiss elimination), trace, and rank, and a 2 by 2 its eigenvalues. No React. */

export type TableCell = { text: string; number?: number; whole?: string; fraction?: string };
export type TableColumn = { label: string; unit?: string; numeric: boolean; fractionDigits: number };
export type DataTable = { caption?: string; columns: TableColumn[]; rows: TableCell[][]; note?: string };

export const tableLimits = { rows: 200, columns: 12, matrixSize: 12, computedSize: 8 };

const numberText = /^[-−]?\d[\d,]*(?:\.\d+)?$|^[-−]?\.\d+$/;

function cellOf(value: unknown): TableCell | string {
  if (value === null || value === undefined) return { text: "" };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "A cell holds a number that is not finite.";
    const written = String(value);
    if (/e/i.test(written)) return { text: formatQuantity(value, 6), number: value };
    const [whole, fraction = ""] = written.replace("-", "−").split(".");
    return { text: written, number: value, whole, fraction };
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (numberText.test(trimmed)) {
      const [whole, fraction = ""] = trimmed.replace("-", "−").split(".");
      return { text: trimmed, number: Number(trimmed.replace(/,/g, "").replace("−", "-")), whole, fraction };
    }
    return { text: trimmed };
  }
  if (typeof value === "boolean") return { text: value ? "true" : "false" };
  return "A cell holds something other than text, a number, or null.";
}

export function parseTable(content: string): Read<DataTable> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const spec = body.value;
  if (!Array.isArray(spec.columns) || spec.columns.length === 0) return failed('"columns" lists the headings, such as ["Star", {"label": "Mass", "unit": "kg"}].');
  if (!Array.isArray(spec.rows)) return failed('"rows" is a list of rows, each a list of cells.');
  if (spec.columns.length > tableLimits.columns) return failed(`A table shows up to ${tableLimits.columns} columns.`);
  if (spec.rows.length > tableLimits.rows) return failed(`A table shows up to ${tableLimits.rows} rows.`);
  const heads = spec.columns.map((column) => (typeof column === "string" ? { label: column } : isRecord(column) ? { label: text(column.label) ?? "", unit: text(column.unit) } : null));
  if (heads.some((head) => !head || !head.label)) return failed("Each column needs a label.");
  const rows: TableCell[][] = [];
  for (const [index, row] of spec.rows.entries()) {
    if (!Array.isArray(row)) return failed(`Row ${index + 1} is not a list of cells.`);
    if (row.length !== heads.length) return failed(`Row ${index + 1} has ${row.length} cells for ${heads.length} columns.`);
    const cells: TableCell[] = [];
    for (const value of row) {
      const cell = cellOf(value);
      if (typeof cell === "string") return failed(`Row ${index + 1}: ${cell}`);
      cells.push(cell);
    }
    rows.push(cells);
  }
  const columns: TableColumn[] = heads.map((head, at) => {
    const filled = rows.map((row) => row[at]).filter((cell) => cell.text !== "");
    const numeric = filled.length > 0 && filled.every((cell) => cell.number !== undefined);
    const fractionDigits = numeric ? Math.max(0, ...filled.map((cell) => cell.fraction?.length ?? 0)) : 0;
    return { label: head!.label, unit: head!.unit, numeric, fractionDigits };
  });
  return { ok: true, value: { caption: text(spec.caption ?? spec.title), columns, rows, note: text(spec.note) } };
}

/* ---------- Matrices ---------- */

export type MatrixEntry = { tex: string; value?: number };
export type MatrixFacts = { determinant?: string; trace?: string; rank?: number; eigenvalues?: string[] };
export type Matrix = { name?: string; brackets: "pmatrix" | "bmatrix" | "vmatrix" | "Bmatrix"; rows: MatrixEntry[][]; facts: MatrixFacts | null };

const texNumber = (value: number) => {
  if (Number.isInteger(value)) return String(value);
  const rounded = Number(value.toPrecision(6));
  return String(rounded);
};

/* The determinant of an integer matrix, exactly: Bareiss's fraction-free elimination keeps every intermediate an integer, held as BigInt. */
export function integerDeterminant(matrix: number[][]): bigint {
  const n = matrix.length;
  const zero = BigInt(0);
  const a = matrix.map((row) => row.map((value) => BigInt(value)));
  let sign = BigInt(1);
  let previous = BigInt(1);
  for (let k = 0; k < n - 1; k += 1) {
    if (a[k][k] === zero) {
      const swap = a.findIndex((row, r) => r > k && row[k] !== zero);
      if (swap < 0) return zero;
      [a[k], a[swap]] = [a[swap], a[k]];
      sign = -sign;
    }
    for (let i = k + 1; i < n; i += 1)
      for (let j = k + 1; j < n; j += 1) a[i][j] = (a[i][j] * a[k][k] - a[i][k] * a[k][j]) / previous;
    previous = a[k][k];
  }
  return sign * a[n - 1][n - 1];
}

/* Rank by Gaussian elimination with partial pivoting, a pivot counting when it is larger than a relative tolerance. */
export function rankOf(matrix: number[][]): number {
  const a = matrix.map((row) => [...row]);
  const rows = a.length;
  const cols = a[0]?.length ?? 0;
  const scale = Math.max(1, ...a.flat().map(Math.abs));
  let rank = 0;
  for (let c = 0; c < cols && rank < rows; c += 1) {
    let pivot = rank;
    for (let r = rank + 1; r < rows; r += 1) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
    if (Math.abs(a[pivot][c]) <= scale * 1e-10) continue;
    [a[rank], a[pivot]] = [a[pivot], a[rank]];
    for (let r = rank + 1; r < rows; r += 1) {
      const factor = a[r][c] / a[rank][c];
      for (let k = c; k < cols; k += 1) a[r][k] -= factor * a[rank][k];
    }
    rank += 1;
  }
  return rank;
}

function floatDeterminant(matrix: number[][]): number {
  const a = matrix.map((row) => [...row]);
  const n = a.length;
  let det = 1;
  for (let c = 0; c < n; c += 1) {
    let pivot = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(a[r][c]) > Math.abs(a[pivot][c])) pivot = r;
    if (a[pivot][c] === 0) return 0;
    if (pivot !== c) {
      [a[c], a[pivot]] = [a[pivot], a[c]];
      det = -det;
    }
    det *= a[c][c];
    for (let r = c + 1; r < n; r += 1) {
      const factor = a[r][c] / a[c][c];
      for (let k = c; k < n; k += 1) a[r][k] -= factor * a[c][k];
    }
  }
  return det;
}

export function matrixFacts(values: number[][]): MatrixFacts {
  const n = values.length;
  const square = values.every((row) => row.length === n);
  const facts: MatrixFacts = { rank: rankOf(values) };
  if (!square) return facts;
  const integers = values.flat().every((value) => Number.isSafeInteger(value));
  facts.determinant = integers ? integerDeterminant(values).toString() : texNumber(floatDeterminant(values));
  const trace = values.reduce((sum, row, i) => sum + row[i], 0);
  facts.trace = texNumber(trace);
  if (n === 2) {
    const [[a, b], [c, d]] = values;
    const half = (a + d) / 2;
    const disc = half * half - (a * d - b * c);
    if (Math.abs(disc) < 1e-12) facts.eigenvalues = [texNumber(half)];
    else if (disc > 0) {
      const root = Math.sqrt(disc);
      const exact = Number.isInteger(disc) && !Number.isInteger(root) && Number.isInteger(half * 2);
      facts.eigenvalues = exact ? [`${texHalf(half)} + \\sqrt{${disc}}`, `${texHalf(half)} - \\sqrt{${disc}}`] : [texNumber(half + root), texNumber(half - root)];
    } else {
      const root = Math.sqrt(-disc);
      facts.eigenvalues = [`${texNumber(half)} + ${texNumber(root)}\\,i`, `${texNumber(half)} - ${texNumber(root)}\\,i`];
    }
  }
  return facts;
}

const texHalf = (value: number) => (Number.isInteger(value) ? String(value) : `\\tfrac{${value * 2}}{2}`);

function readMatrix(spec: Record<string, unknown>, index: number): Read<Matrix> {
  if (!Array.isArray(spec.rows) || spec.rows.length === 0) return failed(`Matrix ${index + 1} needs "rows", a list of rows.`);
  if (spec.rows.length > tableLimits.matrixSize) return failed(`A matrix shows up to ${tableLimits.matrixSize} rows.`);
  const width = Array.isArray(spec.rows[0]) ? spec.rows[0].length : 0;
  const rows: MatrixEntry[][] = [];
  for (const [r, row] of spec.rows.entries()) {
    if (!Array.isArray(row) || row.length !== width || width === 0 || width > tableLimits.matrixSize) return failed(`Matrix ${index + 1}: every row needs the same number of entries, up to ${tableLimits.matrixSize}.`);
    const entries: MatrixEntry[] = [];
    for (const value of row) {
      if (typeof value === "number" && Number.isFinite(value)) entries.push({ tex: texNumber(value), value });
      else if (typeof value === "string" && value.trim()) {
        const plain = /^-?\d+(?:\.\d+)?$/.test(value.trim());
        entries.push({ tex: value.trim(), value: plain ? Number(value) : undefined });
      } else return failed(`Matrix ${index + 1}, row ${r + 1}: an entry is neither a number nor TeX.`);
    }
    rows.push(entries);
  }
  const brackets = spec.brackets === "bmatrix" || spec.brackets === "vmatrix" || spec.brackets === "Bmatrix" ? spec.brackets : "pmatrix";
  const numeric = rows.every((row) => row.every((entry) => entry.value !== undefined));
  const facts = numeric && rows.length <= tableLimits.computedSize && width <= tableLimits.computedSize ? matrixFacts(rows.map((row) => row.map((entry) => entry.value!))) : null;
  return { ok: true, value: { name: text(spec.name), brackets, rows, facts } };
}

export function parseMatrices(content: string): Read<Matrix[]> {
  const body = readJsonObject(content);
  if (!body.ok) return body;
  const list = Array.isArray(body.value.matrices) ? body.value.matrices : [body.value];
  if (list.length > 6) return failed("Up to six matrices are shown in one block.");
  const out: Matrix[] = [];
  for (const [index, entry] of list.entries()) {
    if (!isRecord(entry)) return failed(`Matrix ${index + 1} is not an object.`);
    const matrix = readMatrix(entry, index);
    if (!matrix.ok) return matrix;
    out.push(matrix.value);
  }
  return { ok: true, value: out };
}

export const matrixTex = (matrix: Matrix) => `\\begin{${matrix.brackets}} ${matrix.rows.map((row) => row.map((entry) => entry.tex).join(" & ")).join(" \\\\ ")} \\end{${matrix.brackets}}`;

