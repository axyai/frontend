/* A scan (a PDF with no text layer) as the reader tracks it: the server reads it from its pictures a few pages at a time (backend/src/modules/pdf/optical-reading.service.ts), so the reader shows how many pages are read so far, of how many. Pure, so it is tested on its own. */

export type ScanProgress = { done: number; total: number };

/* A paper's row, or its reading state: a scan when the server reads it optically. */
export const scanOf = (row: { text_source?: unknown; optical_done?: unknown; optical_total?: unknown }): ScanProgress | null =>
  row.text_source === "optical" ? { done: typeof row.optical_done === "number" ? row.optical_done : 0, total: typeof row.optical_total === "number" ? row.optical_total : 0 } : null;

/* A scan's progress as the live event carries it: the pages read so far never go backwards, whichever order events arrive in, and start over when the pages to read change (a plan that now reads more). */
export function scanProgressOf(event: Record<string, unknown>, before: ScanProgress | null): { scan: ScanProgress; totalPages?: number } {
  const total = typeof event.optical_total === "number" ? event.optical_total : (before?.total ?? 0);
  const told = typeof event.optical_done === "number" ? event.optical_done : 0;
  const done = Math.max(told, before?.total === total ? before.done : 0);
  return { scan: { done: Math.min(done, total), total }, ...(typeof event.total_pages === "number" ? { totalPages: event.total_pages } : {}) };
}

/* The page a scan's read is on, for "page 12 of 40": the one after the last page stored, never past the end. */
export const scanPage = (scan: ScanProgress) => Math.min(scan.done + 1, Math.max(1, scan.total));
