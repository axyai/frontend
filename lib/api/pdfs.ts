import { apiFetch as request } from "@/lib/api/http";

/* The backend's PDFs (backend/src/modules/pdf): a chat's papers, their reading state, one page's text as the server read it, and highlights. Every route answers 404 for a PDF in a chat the person cannot see, and 403 for one they may read but not change. */

export type PdfTextStatus = "pending" | "ready" | "failed";

export type PdfRow = {
  id: string;
  chat_id: string;
  file_name: string;
  file_size: number;
  /* A signed download address, good for an hour. */
  s3_url: string;
  source_type: "upload" | "arxiv" | "doi" | "github" | "drive" | "dropbox" | "test";
  arxiv_id: string | null;
  doi: string | null;
  uploaded_by: string;
  uploaded_at: string;
  is_active: boolean;
  total_pages: number | null;
  /* Whether the server has read the PDF's text: pending (queued or reading), ready, or failed with `text_error`, a sentence for the person. */
  text_status: PdfTextStatus;
  text_error: string | null;
  text_attempts: number;
  /* Set when the uploader's plan reads fewer pages than the PDF has: how many were read, and the sentence that says so (the file is kept). */
  pages_read?: number | null;
  text_notice?: string | null;
  /* How the text is read: from the file's own text layer, or optically for a scan, a few pages at a time (`optical_done` of `optical_total` so far). */
  text_source?: "layer" | "optical";
  optical_done?: number;
  optical_total?: number;
  parsed_at: string | null;
  uploader?: { id: string; username: string; full_name: string } | null;
};

export type PdfTextStateRow = Pick<PdfRow, "id" | "text_status" | "text_error" | "total_pages" | "pages_read" | "text_notice" | "parsed_at" | "text_attempts" | "text_source" | "optical_done" | "optical_total">;

/* A highlight's rectangle, each value a percentage of its page's width or height. */
export type PageRectRow = { x: number; y: number; width: number; height: number };

export type HighlightRow = {
  id: string;
  pdf_id: string;
  page_number: number;
  text_content: string;
  bounding_box: PageRectRow;
  rects: PageRectRow[];
  /* One of the six named colors (yellow, green, blue, red, purple, orange) or a hex. */
  color: string;
  note: string | null;
  is_comment: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  edited_at: string | null;
  author: { id: string; username: string; full_name: string; avatar_url: string | null } | null;
};

export const listChatPdfRows = (chatId: string, signal?: AbortSignal) => request<PdfRow[]>(`/pdfs/chat/${encodeURIComponent(chatId)}`, { signal });

export const getPdfRow = (id: string, signal?: AbortSignal) => request<PdfRow>(`/pdfs/${encodeURIComponent(id)}`, { signal });

export const getPdfTextState = (id: string, signal?: AbortSignal) => request<PdfTextStateRow>(`/pdfs/${encodeURIComponent(id)}/text-state`, { signal });

/* Reads the PDF's text again (Retry after a failure). */
export const retryPdfText = (id: string) => request<PdfTextStateRow>(`/pdfs/${encodeURIComponent(id)}/text`, { method: "POST" });

/* One page's text as the server read it; source offsets count characters in it. */
export const getPdfPageText = (id: string, page: number, signal?: AbortSignal) => request<{ pdf_id: string; page: number; text: string }>(`/pdfs/${encodeURIComponent(id)}/pages/${page}`, { signal });

/* Records a PDF the browser has just uploaded to a key the server issued for this chat. */
export const recordPdfRow = (input: { chatId: string; fileName: string; fileSize: number; s3Key: string }) => request<PdfRow>("/pdfs", { method: "POST", body: { ...input, sourceType: "upload" } });

/* Hides a PDF from its chat (its uploader or the chat's owner). */
export const hidePdfRow = (id: string) => request<void>(`/pdfs/${encodeURIComponent(id)}`, { method: "DELETE" });

export const listHighlightRows = (pdfId: string, signal?: AbortSignal) => request<HighlightRow[]>(`/pdfs/${encodeURIComponent(pdfId)}/highlights`, { signal });

export const createHighlightRow = (input: { pdfId: string; pageNumber: number; textContent: string; rects: PageRectRow[]; color: string; note?: string; isComment?: boolean }) =>
  request<HighlightRow>("/pdfs/highlights", { method: "POST", body: input });

export const updateHighlightRow = (id: string, patch: { color?: string; note?: string | null }) => request<HighlightRow>(`/pdfs/highlights/${encodeURIComponent(id)}`, { method: "PUT", body: patch });

export const deleteHighlightRow = (id: string) => request<void>(`/pdfs/highlights/${encodeURIComponent(id)}`, { method: "DELETE" });

/* Fetches a paper from arXiv by its id, or by DOI, into the chat (the server downloads and stores it). */
export const fetchArxivPdf = (chatId: string, arxivId: string) => request<PdfRow>("/arxiv/fetch", { method: "POST", body: { chatId, arxivId } });
export const fetchDoiPdf = (chatId: string, doi: string) => request<PdfRow>("/doi/fetch", { method: "POST", body: { chatId, doi } });
