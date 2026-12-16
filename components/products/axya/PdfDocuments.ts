"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { ApiError } from "@/lib/api/http";
import { fetchArxivPdf, fetchDoiPdf, getPdfTextState, listChatPdfRows, recordPdfRow, retryPdfText, type PdfRow, type PdfTextStatus } from "@/lib/api/pdfs";
import type { PaperAddress } from "@/components/products/axya/PdfAddress";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_LABEL, presignUpload, putToBucket } from "@/lib/api/storage";
import { failureSentence } from "@razzui/ui/lib/failure";
import { planLimitOf } from "@/lib/api/usage";
import { openPlans, planUsageNow, refreshPlanUsage, sizeLabel, uploadAllowance } from "@/lib/axya/PlanUsage";
import { acquireLive, releaseLive } from "@/lib/axya/live/LiveConnection";
import { entryHref } from "@/lib/navigation";
import { scanOf, scanProgressOf, type ScanProgress } from "@/components/products/axya/PdfScan";

/* A chat's papers for the reader: the PDFs the backend holds for the chat (GET /pdfs/chat/:id), and the uploads on their way. A module-memory store keyed by chat, so the reader and the composer's attach control share one list. An upload goes presign, PUT to the bucket with progress, then record; the recorded PDF is then read by the server in the background, and its state (Reading the paper, ready, failed) is polled every two seconds until it settles. A signed download address lasts an hour, so the list is read again when an address has expired. */

/* The address that opens a chat on one of its papers in the reader, at a page when given, and with a passage marked when its offsets in the page's text are given (ChatRoute reads `pdf`, `page`, and `at`). */
export function readerHref(pdf: { id: string; chat_id: string }, page?: number, at?: { start: number; end: number } | null) {
  const params = new URLSearchParams({ panel: "pdf", pdf: pdf.id, ...(page && page > 1 ? { page: String(page) } : {}), ...(at && at.end > at.start ? { at: `${at.start}-${at.end}` } : {}) });
  return `${entryHref("axya-chat", pdf.chat_id)}?${params}`;
}

export type ReaderDocStatus = "uploading" | "upload-failed" | PdfTextStatus;

export type ReaderDoc = {
  /* The PDF's id, or "upload-n" while it is uploading. */
  id: string;
  fileName: string;
  /* Where the browser reads the file: a signed download address, or the chosen file's object URL while it uploads. */
  url: string | null;
  status: ReaderDocStatus;
  /* 0 to 1 while uploading. */
  progress: number;
  /* Why reading or the upload failed, in the server's words. */
  error: string | null;
  totalPages: number | null;
  /* A read that kept the file but read only part of it (the plan's page limit), in the server's words. */
  notice: string | null;
  /* A scan (no text layer), read from its pictures a few pages at a time: how many pages are read so far, of how many. Its words have no positions on the page, so a citation marks the page. */
  scan?: ScanProgress | null;
  uploadedAt: string;
  uploaderId: string | null;
  /* For a paper being fetched by its arXiv id or DOI rather than uploaded: where it is fetched from, as the reader says it. */
  fetchedFrom?: string;
};

/* `focus` asks the reader to show a paper (one just added); its key changes per request. */
type ChatDocs = { status: "loading" | "ready" | "error"; error: string | null; docs: ReaderDoc[]; readAt: number; focus: { id: string; key: number } | null };

const lists = new Map<string, ChatDocs>();
const listeners = new Set<() => void>();
let version = 0;
const publish = (chatId: string, next: ChatDocs) => {
  lists.set(chatId, next);
  version += 1;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const loadingState: ChatDocs = { status: "loading", error: null, docs: [], readAt: 0, focus: null };
let focusKey = 0;
const focusOn = (id: string) => ({ id, key: (focusKey += 1) });
const isChatId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

const docOf = (row: PdfRow): ReaderDoc => ({
  id: row.id,
  fileName: row.file_name,
  url: row.s3_url,
  status: row.text_status ?? "pending",
  progress: 1,
  error: row.text_error ?? null,
  totalPages: row.total_pages,
  notice: row.text_notice ?? null,
  scan: scanOf(row),
  uploadedAt: row.uploaded_at,
  uploaderId: row.uploaded_by,
});

const current = (chatId: string) => lists.get(chatId) ?? loadingState;
const patchDoc = (chatId: string, id: string, patch: Partial<ReaderDoc>) => {
  const list = current(chatId);
  publish(chatId, { ...list, docs: list.docs.map((doc) => (doc.id === id ? { ...doc, ...patch } : doc)) });
};

const reading = new Map<string, Promise<void>>();
/* Reads the chat's PDFs; uploads still on their way stay at the end. */
export function readChatPdfs(chatId: string): Promise<void> {
  if (!isChatId(chatId)) {
    publish(chatId, { status: "ready", error: null, docs: [], readAt: Date.now(), focus: null });
    return Promise.resolve();
  }
  const running = reading.get(chatId);
  if (running) return running;
  const run = listChatPdfRows(chatId)
    .then(
      (rows) => {
        const uploads = current(chatId).docs.filter((doc) => doc.status === "uploading" || doc.status === "upload-failed");
        /* Oldest first, so the tabs read in the order the papers were added. */
        const docs = [...rows].reverse().map(docOf);
        publish(chatId, { ...current(chatId), status: "ready", error: null, docs: [...docs, ...uploads], readAt: Date.now() });
        for (const doc of docs) if (doc.status === "pending") watch(chatId, doc.id);
      },
      (error: unknown) => {
        const list = current(chatId);
        publish(chatId, { ...list, status: list.docs.length ? "ready" : "error", error: failureSentence(error, "The papers in this chat could not be read.") });
      },
    )
    .finally(() => reading.delete(chatId));
  reading.set(chatId, run);
  return run;
}

/* A finished read as the live event carries it (backend/src/modules/pdf/pdf-reading.service.ts). */
export function readStateOf(event: Record<string, unknown>): Partial<ReaderDoc> {
  const failed = event.change === "read-failed" || event.text_status === "failed";
  return {
    status: failed ? "failed" : "ready",
    error: failed && typeof event.text_error === "string" ? event.text_error : null,
    ...(typeof event.total_pages === "number" ? { totalPages: event.total_pages } : {}),
    ...(failed ? {} : { notice: typeof event.text_notice === "string" ? event.text_notice : null }),
  };
}

/* Polls a PDF's reading state until it is ready or failed; the live event usually settles it first, and stops the polling. */
const watching = new Set<string>();
function watch(chatId: string, pdfId: string) {
  if (watching.has(pdfId)) return;
  watching.add(pdfId);
  let tries = 0;
  const tick = () => {
    if (!watching.has(pdfId)) return;
    tries += 1;
    getPdfTextState(pdfId).then(
      (state) => {
        if (!watching.has(pdfId)) return;
        patchDoc(chatId, pdfId, { status: state.text_status, error: state.text_error, totalPages: state.total_pages, notice: state.text_notice ?? null, scan: scanOf(state) });
        if (state.text_status === "pending" && tries < 450) window.setTimeout(tick, 2000);
        else watching.delete(pdfId);
      },
      () => {
        if (tries < 450) window.setTimeout(tick, 4000);
        else watching.delete(pdfId);
      },
    );
  };
  window.setTimeout(tick, 1200);
}

/* The chat's papers, read when first asked for. */
export function useChatPdfs(chatId: string): ChatDocs & { retry: () => void } {
  useEffect(() => {
    if (!chatId || lists.get(chatId)?.status === "ready") return;
    void readChatPdfs(chatId);
  }, [chatId]);
  /* A paper someone else added or removed in a shared chat shows up here at once (lib/axya/live/LiveConnection.ts). */
  useEffect(() => {
    if (!isChatId(chatId)) return;
    const live = acquireLive(chatId);
    const off = live.on((event) => {
      if (event.type !== "paper.changed") return;
      /* The server finished reading a paper: its state is in the event, so the reader shows it ready (or failed) at once for everyone with the chat open. */
      const pdfId = typeof event.pdf_id === "string" ? event.pdf_id : null;
      if (pdfId && (event.change === "ready" || event.change === "read-failed") && current(chatId).docs.some((doc) => doc.id === pdfId)) {
        watching.delete(pdfId);
        patchDoc(chatId, pdfId, readStateOf(event));
        return;
      }
      /* A scan being read: how many of its pages are read so far. */
      if (pdfId && event.change === "progress" && current(chatId).docs.some((doc) => doc.id === pdfId)) {
        patchDoc(chatId, pdfId, { status: "pending", error: null, ...scanProgressOf(event, current(chatId).docs.find((doc) => doc.id === pdfId)?.scan ?? null) });
        return;
      }
      void readChatPdfs(chatId);
    });
    /* What changed while the line was down (a paper added, removed, or read) is read once it is back; the first welcome is the page's start, read already. */
    let welcomes = live.current.state === "live" || live.current.state === "reconnecting" ? 1 : 0;
    const offWelcome = live.onWelcome(() => {
      welcomes += 1;
      if (welcomes > 1) void readChatPdfs(chatId);
    });
    return () => {
      off();
      offWelcome();
      releaseLive(chatId);
    };
  }, [chatId]);
  useSyncExternalStore(subscribe, () => version, () => 0);
  return { ...current(chatId), retry: () => void readChatPdfs(chatId) };
}

/* Asks the reader to show one of the chat's papers, reading the list again first when the paper is not in it yet (one a linked source has just brought in). */
export async function showChatPdf(chatId: string, pdfId: string) {
  if (!lists.get(chatId)?.docs.some((doc) => doc.id === pdfId)) await readChatPdfs(chatId);
  const list = lists.get(chatId);
  if (list) publish(chatId, { ...list, focus: focusOn(pdfId) });
}

/* Reads the PDF again on the server (Retry after reading failed). */
export function retryReading(chatId: string, pdfId: string) {
  patchDoc(chatId, pdfId, { status: "pending", error: null });
  retryPdfText(pdfId).then(
    () => watch(chatId, pdfId),
    (error: unknown) => {
      patchDoc(chatId, pdfId, { status: "failed", error: failureSentence(error) });
      toast({ title: "Could not read the paper again", description: failureSentence(error), tone: "failure" });
    },
  );
}

let uploadCount = 0;
/* The file behind each upload in the reader, so one that failed can be sent again from the reader without choosing it again. */
const uploadFiles = new Map<string, File>();
/* What an upload is refused for before it starts, in plain words; null when it may go. With the person's plan known, a file larger than the plan uploads is refused here too, naming the plan's size (the server refuses it either way). */
export function uploadRefusal(file: File): string | null {
  const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!pdf) return `${file.name} is not a PDF. Only PDF files can be added to the reader.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_UPLOAD_BYTES) return `${file.name} is larger than ${MAX_UPLOAD_LABEL}, the most a file can be.`;
  return planSizeRefusal(file);
}

/* A file larger than the person's plan uploads, as a sentence; null when it fits or the plan is not known yet. */
function planSizeRefusal(file: File): string | null {
  const usage = planUsageNow();
  if (usage.status !== "ready") return null;
  const allowed = uploadAllowance(usage.usage);
  if (file.size <= allowed.bytes) return null;
  return `${file.name} is ${sizeLabel(file.size)}, and the ${allowed.plan} plan uploads files of up to ${sizeLabel(allowed.bytes)}. A higher plan uploads larger files.`;
}

/* Too many files in one upload for the person's plan, as a sentence; null when they fit or the plan is not known yet. */
function planCountRefusal(count: number): string | null {
  const usage = planUsageNow();
  if (usage.status !== "ready") return null;
  const allowed = uploadAllowance(usage.usage);
  if (count <= allowed.files) return null;
  return `The ${allowed.plan} plan uploads up to ${allowed.files} ${allowed.files === 1 ? "file" : "files"} at a time, and this upload has ${count}. Upload them in smaller groups.`;
}

const seePlans = { label: "See plans", onClick: openPlans };

/* Uploads PDFs into the chat, each shown in the reader at once with its progress; returns the ids they will have in the reader (their upload ids until they are recorded, then their PDF ids through `onRecorded`). */
export function uploadChatPdfs(chatId: string, files: readonly File[], onRecorded?: (uploadId: string, pdfId: string) => void): string[] {
  const ids: string[] = [];
  const tooMany = planCountRefusal(files.length);
  if (tooMany) {
    toast({ title: "Too many files at once", description: tooMany, tone: "warning", action: seePlans });
    return ids;
  }
  for (const file of files) {
    const refusal = uploadRefusal(file);
    if (refusal) {
      const forPlan = planSizeRefusal(file) === refusal;
      toast({ title: forPlan ? "Larger than your plan uploads" : "Could not add the file", description: refusal, tone: forPlan ? "warning" : "failure", ...(forPlan ? { action: seePlans } : {}) });
      continue;
    }
    uploadCount += 1;
    const id = `upload-${uploadCount}`;
    const local = URL.createObjectURL(file);
    ids.push(id);
    uploadFiles.set(id, file);
    const list = current(chatId);
    publish(chatId, { ...list, status: "ready", focus: focusOn(id), docs: [...list.docs, { id, fileName: file.name, url: local, status: "uploading", progress: 0, error: null, totalPages: null, notice: null, uploadedAt: new Date().toISOString(), uploaderId: null }] });
    void (async () => {
      try {
        const signed = await presignUpload({ fileName: file.name, fileType: "application/pdf", fileSize: file.size, chatId, batchSize: files.length });
        await putToBucket(signed.uploadUrl, file, "application/pdf", { onProgress: (progress) => patchDoc(chatId, id, { progress }) });
        const row = await recordPdfRow({ chatId, fileName: file.name, fileSize: file.size, s3Key: signed.s3Key });
        /* The upload's place in the list becomes the recorded PDF, still on the local file until its signed address is read. */
        const after = current(chatId);
        publish(chatId, { ...after, focus: after.focus?.id === id ? focusOn(row.id) : after.focus, docs: after.docs.map((doc) => (doc.id === id ? { ...docOf(row), url: local } : doc)) });
        uploadFiles.delete(id);
        onRecorded?.(id, row.id);
        watch(chatId, row.id);
        void refreshPlanUsage();
      } catch (error) {
        const message = error instanceof ApiError || error instanceof Error ? failureSentence(error) : "The upload failed.";
        patchDoc(chatId, id, { status: "upload-failed", error: message });
        /* Refused for the plan: the server's sentence names the plan's limit, and the plans are one step away. */
        const limit = planLimitOf(error);
        toast({ title: limit ? `${file.name} was not uploaded` : `Could not upload ${file.name}`, description: limit ? limit.message : message, tone: limit ? "warning" : "failure", ...(limit?.upgrade ? { action: seePlans } : {}) });
      }
    })();
  }
  return ids;
}

/* Brings a paper into the chat by its arXiv id or DOI (POST /arxiv/fetch, POST /doi/fetch): the server downloads it, so the reader shows it at once as being fetched, with no measure of progress to give, then as the recorded PDF being read; a refusal stays in the reader with the server's own sentence. */
export function fetchChatPaper(chatId: string, address: PaperAddress): string {
  uploadCount += 1;
  const id = `upload-${uploadCount}`;
  const fileName = address.kind === "arxiv" ? `arXiv ${address.id}` : `DOI ${address.doi}`;
  const fetchedFrom = address.kind === "arxiv" ? "arXiv" : "its free copy";
  const list = current(chatId);
  publish(chatId, { ...list, status: "ready", focus: focusOn(id), docs: [...list.docs, { id, fileName, url: null, status: "uploading", progress: -1, error: null, totalPages: null, notice: null, uploadedAt: new Date().toISOString(), uploaderId: null, fetchedFrom }] });
  void (async () => {
    try {
      const row = address.kind === "arxiv" ? await fetchArxivPdf(chatId, address.id) : await fetchDoiPdf(chatId, address.doi);
      const after = current(chatId);
      /* The row's address is not signed yet; the list read next gives the one the browser can open. */
      publish(chatId, { ...after, focus: after.focus?.id === id ? focusOn(row.id) : after.focus, docs: after.docs.some((doc) => doc.id === row.id) ? after.docs.filter((doc) => doc.id !== id) : after.docs.map((doc) => (doc.id === id ? { ...docOf(row), url: null } : doc)) });
      await readChatPdfs(chatId);
      watch(chatId, row.id);
      void refreshPlanUsage();
    } catch (error) {
      const message = failureSentence(error, "The paper could not be fetched.");
      patchDoc(chatId, id, { status: "upload-failed", error: message });
      toast({ title: `Could not add ${fileName}`, description: message, tone: "failure" });
    }
  })();
  return id;
}

/* Drops an upload that failed from the reader. */
export function dismissUpload(chatId: string, id: string) {
  const list = current(chatId);
  const doc = list.docs.find((entry) => entry.id === id);
  if (doc?.url?.startsWith("blob:")) URL.revokeObjectURL(doc.url);
  uploadFiles.delete(id);
  publish(chatId, { ...list, docs: list.docs.filter((entry) => entry.id !== id) });
}

/* Whether a failed upload's file is still at hand to send again. */
export const canRetryUpload = (id: string) => uploadFiles.has(id);

/* Sends a failed upload's file again: the failed entry gives way to a new upload of the same file, shown at once. */
export function retryUpload(chatId: string, id: string) {
  const file = uploadFiles.get(id);
  if (!file) return;
  dismissUpload(chatId, id);
  uploadChatPdfs(chatId, [file]);
}
