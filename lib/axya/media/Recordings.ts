"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { ApiError } from "@/lib/api/http";
import { finishRecordingUpload, getRecording, getTranscript, listChatRecordings, renameRecordingRow, retryRecordingRow, startRecording, trashRecordingRow, type RecordingKind, type RecordingRow, type RecordingStatus, type TranscriptRow } from "@/lib/api/recordings";
import { putToBucket } from "@/lib/api/storage";
import { planLimitOf, type PlanLimitRefusal } from "@/lib/api/usage";
import { refreshPlanUsage } from "@/lib/axya/PlanUsage";
import { movedToTrashToast } from "@/lib/axya/Trash";
import { acquireLive, releaseLive } from "@/lib/axya/live/LiveConnection";
import { followRecording } from "@/lib/axya/media/MediaOpen";
import { failureSentence } from "@razzui/ui/lib/failure";
import { mediaKindOf } from "@/lib/axya/media/Transcript";
import { entryHref } from "@/lib/navigation";

/* A chat's recordings for the player: the ones the backend holds (GET /recordings/chat/:id) and the uploads on their way, in a module-memory store keyed by chat, so the desk, the composer's attach control, and the recorder share one list. Bringing one in goes start (the plan is checked, and refuses, before a byte moves), PUT to the bucket with progress, then finish; the server then transcribes it in pieces and says so through the chat's live connection (`recording.changed`), which this store follows; it also reads a recording's row every ten seconds while it is being transcribed, for a line that is down. Each recording's transcript is kept beside it and read again as it grows. */

export type MediaStatus = RecordingStatus | "upload-failed";

export type MediaItem = {
  /* The recording's id, or "upload-n" until the server has made one. */
  id: string;
  title: string;
  kind: RecordingKind;
  source: "recorded" | "upload";
  status: MediaStatus;
  /* 0 to 1: the upload while uploading, then the pieces transcribed. */
  progress: number;
  /* Why it failed, in the server's words. */
  error: string | null;
  /* The plan's refusal, when that is why. */
  refusal: PlanLimitRefusal | null;
  durationMs: number;
  /* Where the browser plays it from: a signed address, or the chosen file's object URL while it uploads. */
  url: string | null;
  peaks: number[] | null;
  transcriber: "speech" | "test" | null;
  stills: RecordingRow["stills_status"];
  createdAt: string;
  createdBy: string | null;
  creatorName: string | null;
};

type ChatMedia = { status: "loading" | "ready" | "error"; error: string | null; items: MediaItem[]; canEdit: boolean };

const lists = new Map<string, ChatMedia>();
const listeners = new Set<() => void>();
let version = 0;
const loadingState: ChatMedia = { status: "loading", error: null, items: [], canEdit: false };
const current = (chatId: string) => lists.get(chatId) ?? loadingState;
const publish = (chatId: string, next: ChatMedia) => {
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
const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

const itemOf = (row: RecordingRow): MediaItem => ({
  id: row.id,
  title: row.title,
  kind: row.kind,
  source: row.source,
  status: row.status,
  progress: row.pieces_total > 0 ? row.pieces_done / row.pieces_total : 0,
  error: row.error,
  refusal: null,
  durationMs: row.duration_ms,
  url: row.media_url,
  peaks: row.peaks,
  transcriber: row.transcriber,
  stills: row.stills_status,
  createdAt: row.created_at,
  createdBy: row.created_by,
  creatorName: row.creator?.full_name || row.creator?.username || null,
});

const patch = (chatId: string, id: string, change: Partial<MediaItem>) => {
  const list = current(chatId);
  if (!list.items.some((item) => item.id === id)) return;
  publish(chatId, { ...list, items: list.items.map((item) => (item.id === id ? { ...item, ...change } : item)) });
};

const reading = new Map<string, Promise<void>>();
/* Reads the chat's recordings, newest first; uploads still on their way stay at the top. */
export function readChatRecordings(chatId: string): Promise<void> {
  if (!isId(chatId)) {
    publish(chatId, { status: "ready", error: null, items: [], canEdit: false });
    return Promise.resolve();
  }
  const running = reading.get(chatId);
  if (running) return running;
  const run = listChatRecordings(chatId)
    .then(
      (answer) => {
        const uploads = current(chatId).items.filter((item) => item.status === "uploading" || item.status === "upload-failed");
        const local = new Map(current(chatId).items.map((item) => [item.id, item.url]));
        /* A recording just uploaded keeps playing from the file at hand rather than fetching it back. */
        const items = answer.recordings.map(itemOf).map((item) => ({ ...item, url: local.get(item.id)?.startsWith("blob:") ? (local.get(item.id) ?? item.url) : item.url }));
        publish(chatId, { status: "ready", error: null, items: [...uploads, ...items], canEdit: answer.can_edit });
        for (const item of items) if (item.status === "queued" || item.status === "transcribing") watch(chatId, item.id);
      },
      (error: unknown) => {
        const list = current(chatId);
        publish(chatId, { ...list, status: list.items.length ? "ready" : "error", error: failureSentence(error, "The recordings in this chat could not be read.") });
      },
    )
    .finally(() => reading.delete(chatId));
  reading.set(chatId, run);
  return run;
}

/* Reads one recording's row until it is ready or failed, every ten seconds: the live events say each step first and stop it, so this is only for a line that is down. */
const watching = new Set<string>();
function watch(chatId: string, id: string) {
  if (watching.has(id)) return;
  watching.add(id);
  const tick = () => {
    if (!watching.has(id)) return;
    getRecording(id).then(
      (row) => {
        if (!watching.has(id)) return;
        applyRow(chatId, row);
        if (row.status === "queued" || row.status === "transcribing") window.setTimeout(tick, 10_000);
        else watching.delete(id);
      },
      (error: unknown) => {
        /* Gone (trashed elsewhere) stops the watch; anything else tries again. */
        if (error instanceof ApiError && error.status === 404) watching.delete(id);
        else window.setTimeout(tick, 20_000);
      },
    );
  };
  window.setTimeout(tick, 10_000);
}

/* A fresh signed address for a recording, for a player that can no longer read the one it has: an address lasts six hours, and a browser's recording is written again once with its seek index. Asked at most once every ten seconds for one recording, so a file that cannot be played at all is not asked for in a loop; false when there is nothing new to play from. */
const refreshedAt = new Map<string, number>();
export function refreshRecordingUrl(chatId: string, id: string, now = Date.now()): Promise<boolean> {
  if (!isId(id) || now - (refreshedAt.get(id) ?? -Infinity) < 10_000) return Promise.resolve(false);
  refreshedAt.set(id, now);
  return getRecording(id).then(
    (row) => {
      if (!row.media_url) return false;
      patch(chatId, id, { url: row.media_url });
      return true;
    },
    () => false,
  );
}

function applyRow(chatId: string, row: RecordingRow) {
  const before = current(chatId).items.find((item) => item.id === row.id);
  const next = itemOf(row);
  patch(chatId, row.id, { ...next, url: before?.url?.startsWith("blob:") ? before.url : next.url });
  if (before && (before.progress !== next.progress || before.status !== next.status)) void readTranscript(row.id, true);
}

/* The chat's recordings, read when first asked for and kept in step with the chat's live connection. */
export function useChatRecordings(chatId: string): ChatMedia & { retry: () => void } {
  useEffect(() => {
    if (!chatId || lists.get(chatId)?.status === "ready") return;
    void readChatRecordings(chatId);
  }, [chatId]);
  useEffect(() => {
    if (!isId(chatId)) return;
    const live = acquireLive(chatId);
    const off = live.on((event) => {
      if (event.type !== "recording.changed") return;
      const id = typeof event.recording_id === "string" ? event.recording_id : null;
      const known = id ? current(chatId).items.find((item) => item.id === id) : undefined;
      const change = event.change;
      if (id && known && (change === "progress" || change === "ready" || change === "failed")) {
        const total = typeof event.pieces_total === "number" ? event.pieces_total : 0;
        const done = typeof event.pieces_done === "number" ? event.pieces_done : 0;
        const status = change === "ready" ? "ready" : change === "failed" ? "failed" : event.status === "queued" ? "queued" : "transcribing";
        patch(chatId, id, { status, error: typeof event.error === "string" ? event.error : null, ...(total > 0 ? { progress: done / total } : {}), ...(typeof event.duration_ms === "number" ? { durationMs: event.duration_ms } : {}) });
        if (status !== "transcribing" && status !== "queued") {
          watching.delete(id);
          void refreshPlanUsage();
          /* The finished row says the rest: who transcribed it, and its length as the file has it. */
          void getRecording(id).then(
            (row) => applyRow(chatId, row),
            () => undefined,
          );
        }
        void readTranscript(id, true);
        return;
      }
      if (id && known && change === "stills") {
        if (typeof event.stills_status === "string") patch(chatId, id, { stills: event.stills_status as MediaItem["stills"] });
        void readTranscript(id, true);
        return;
      }
      /* The stored file was written again with a seek index: a player on the stored file reads it from its new address (one still on the file just recorded keeps that). */
      if (id && known && change === "seekable") {
        if (!known.url?.startsWith("blob:")) void refreshRecordingUrl(chatId, id);
        return;
      }
      if (id && known && change === "renamed" && typeof event.title === "string") {
        patch(chatId, id, { title: event.title });
        return;
      }
      void readChatRecordings(chatId);
    });
    /* What changed while the line was down is read once it is back; the first welcome is the page's start, read already. */
    let welcomes = live.current.state === "live" || live.current.state === "reconnecting" ? 1 : 0;
    const offWelcome = live.onWelcome(() => {
      welcomes += 1;
      if (welcomes > 1) void readChatRecordings(chatId);
    });
    return () => {
      off();
      offWelcome();
      releaseLive(chatId);
    };
  }, [chatId]);
  useSyncExternalStore(subscribe, () => version, () => 0);
  return { ...current(chatId), retry: () => void readChatRecordings(chatId) };
}

/* ---------- Transcripts ---------- */

type TranscriptState = { status: "loading" | "ready" | "error"; error: string | null; transcript: TranscriptRow | null };
const transcripts = new Map<string, TranscriptState>();
const transcriptReads = new Map<string, Promise<void>>();
const noTranscript: TranscriptState = { status: "loading", error: null, transcript: null };
const stale = new Set<string>();

/* Reads a recording's transcript as far as it has got; `again` reads it once more when it is already here (a piece was just transcribed, a still taken). */
export function readTranscript(id: string, again = false): Promise<void> {
  if (!isId(id)) return Promise.resolve();
  const have = transcripts.get(id);
  /* Only a transcript somebody has open is read again. */
  if (again && !have) return Promise.resolve();
  if (!again && have?.status === "ready") return Promise.resolve();
  const running = transcriptReads.get(id);
  if (running) {
    /* A read already on its way may have missed what just changed, so one more follows it. */
    if (again) stale.add(id);
    return running;
  }
  return fetchTranscript(id);
}

function fetchTranscript(id: string): Promise<void> {
  const running = transcriptReads.get(id);
  if (running) return running;
  const run = getTranscript(id)
    .then(
      (transcript) => {
        transcripts.set(id, { status: "ready", error: null, transcript });
      },
      (error: unknown) => {
        const before = transcripts.get(id);
        transcripts.set(id, before?.transcript ? before : { status: "error", error: failureSentence(error, "The transcript could not be read."), transcript: null });
      },
    )
    .finally(() => {
      transcriptReads.delete(id);
      version += 1;
      for (const listener of listeners) listener();
      if (stale.delete(id)) void fetchTranscript(id);
    });
  transcriptReads.set(id, run);
  return run;
}

export function useTranscript(id: string | null): TranscriptState & { retry: () => void } {
  useEffect(() => {
    if (id && !transcripts.has(id)) {
      transcripts.set(id, noTranscript);
      void fetchTranscript(id);
    }
  }, [id]);
  useSyncExternalStore(subscribe, () => version, () => 0);
  return {
    ...((id && transcripts.get(id)) || noTranscript),
    retry: () => {
      if (!id) return;
      transcripts.set(id, noTranscript);
      void fetchTranscript(id);
    },
  };
}

/* ---------- Bringing one in ---------- */

/* The types the attach control and a drop take for a recording. */
export const MEDIA_ACCEPT = "audio/*,video/mp4,video/webm,video/quicktime,video/x-matroska,.m4a,.mp3,.wav,.flac,.ogg,.opus,.webm,.mp4,.mov,.mkv";

export { mediaKindOf };

/* The media type sent for a file the browser gave no type for. */
function typeOf(file: { type: string; name: string }, kind: RecordingKind): string {
  if (file.type) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byExtension: Record<string, string> = { webm: kind === "video" ? "video/webm" : "audio/webm", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", m4a: "audio/mp4", aac: "audio/mp4", mp3: "audio/mpeg", wav: "audio/wav", flac: "audio/flac", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", mkv: "video/x-matroska" };
  return byExtension[extension] ?? (kind === "video" ? "video/mp4" : "audio/mpeg");
}

/* How long a file plays, read by the browser from the file itself; a recording straight from a recorder carries no length, so it is found by seeking to the end. Null when the browser cannot play it. */
export function mediaDuration(url: string, kind: RecordingKind): Promise<number | null> {
  return new Promise((resolve) => {
    const element = document.createElement(kind === "video" ? "video" : "audio");
    let settled = false;
    const done = (ms: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      element.removeAttribute("src");
      element.load();
      resolve(ms);
    };
    const timer = window.setTimeout(() => done(null), 15_000);
    element.preload = "metadata";
    element.muted = true;
    element.addEventListener("error", () => done(null));
    element.addEventListener("loadedmetadata", () => {
      if (Number.isFinite(element.duration)) done(Math.round(element.duration * 1000));
      else element.currentTime = 1e101;
    });
    element.addEventListener("durationchange", () => {
      if (Number.isFinite(element.duration) && element.duration > 0) done(Math.round(element.duration * 1000));
    });
    element.src = url;
  });
}

let uploads = 0;
const files = new Map<string, { blob: Blob; name: string; kind: RecordingKind; source: "recorded" | "upload"; durationMs: number | null; peaks?: number[]; title?: string }>();
const aborts = new Map<string, AbortController>();

/* Adds a recording to the chat: shown at once, uploaded, then transcribed. Returns the id it has in the list until the server gives it one (`onRecorded` says which). */
export function addRecording(chatId: string, input: { blob: Blob; name: string; kind: RecordingKind; source: "recorded" | "upload"; durationMs?: number | null; peaks?: number[]; title?: string }, onRecorded?: (uploadId: string, id: string) => void): string {
  uploads += 1;
  const id = `upload-${uploads}`;
  const local = URL.createObjectURL(input.blob);
  files.set(id, { ...input, durationMs: input.durationMs ?? null });
  const list = current(chatId);
  const title = input.title ?? input.name.replace(/\.[A-Za-z0-9]{1,5}$/, "").replace(/_+/g, " ").trim();
  publish(chatId, { ...list, status: "ready", items: [{ id, title: title || "Recording", kind: input.kind, source: input.source, status: "uploading", progress: 0, error: null, refusal: null, durationMs: input.durationMs ?? 0, url: local, peaks: input.peaks ?? null, transcriber: null, stills: input.kind === "video" ? "pending" : "none", createdAt: new Date().toISOString(), createdBy: null, creatorName: null }, ...list.items] });
  const controller = new AbortController();
  aborts.set(id, controller);
  void (async () => {
    let started: Awaited<ReturnType<typeof startRecording>> | null = null;
    try {
      const durationMs = input.durationMs ?? (await mediaDuration(local, input.kind));
      if (durationMs === null) throw new ApiError(415, "This browser could not read that file as audio or video");
      patch(chatId, id, { durationMs });
      const type = typeOf({ type: input.blob.type, name: input.name }, input.kind);
      started = await startRecording({ chat_id: chatId, file_name: input.name, mime_type: type, file_size: input.blob.size, duration_ms: durationMs, source: input.source, ...(input.title ? { title: input.title } : {}), ...(input.peaks?.length ? { peaks: input.peaks } : {}) });
      if (controller.signal.aborted) throw new DOMException("The upload was stopped.", "AbortError");
      await putToBucket(started.upload_url, input.blob, started.upload_type, { onProgress: (progress) => patch(chatId, id, { progress }), signal: controller.signal });
      const row = await finishRecordingUpload(started.recording.id);
      /* The upload's place in the list becomes the recording, still playing from the file at hand. */
      const after = current(chatId);
      publish(chatId, { ...after, items: after.items.some((item) => item.id === row.id) ? after.items.filter((item) => item.id !== id).map((item) => (item.id === row.id ? { ...item, url: local } : item)) : after.items.map((item) => (item.id === id ? { ...itemOf(row), url: local } : item)) });
      files.delete(id);
      aborts.delete(id);
      /* The player follows the upload it has open to the recording it became. */
      followRecording(chatId, id, row.id);
      onRecorded?.(id, row.id);
      watch(chatId, row.id);
      void refreshPlanUsage();
    } catch (error) {
      aborts.delete(id);
      /* A recording the server started and never got the file for is given up, so its count goes back at once. */
      if (started) void trashRecordingRow(started.recording.id).catch(() => undefined);
      if (error instanceof DOMException && error.name === "AbortError") {
        dismissUpload(chatId, id);
        void refreshPlanUsage();
        return;
      }
      const refusal = planLimitOf(error);
      const message = refusal ? refusal.message : failureSentence(error, "The upload failed.");
      /* The recording's own place in the pane says why (the plan's notice, or the sentence with Retry), so nothing else does. */
      patch(chatId, id, { status: "upload-failed", error: message, refusal });
      void refreshPlanUsage();
    }
  })();
  return id;
}

/* Adds each chosen audio or video file; returns the ids they have in the list. */
export function addRecordingFiles(chatId: string, chosen: readonly File[], onRecorded?: (uploadId: string, id: string) => void): string[] {
  return chosen.flatMap((file) => {
    const kind = mediaKindOf(file);
    return kind ? [addRecording(chatId, { blob: file, name: file.name, kind, source: "upload" }, onRecorded)] : [];
  });
}

/* Stops an upload that is on its way, or drops one that failed. */
export function dismissUpload(chatId: string, id: string) {
  aborts.get(id)?.abort();
  const list = current(chatId);
  const item = list.items.find((entry) => entry.id === id);
  if (!item) return;
  if (item.url?.startsWith("blob:")) URL.revokeObjectURL(item.url);
  files.delete(id);
  publish(chatId, { ...list, items: list.items.filter((entry) => entry.id !== id) });
}

export const canRetryUpload = (id: string) => files.has(id);

/* Sends a failed upload's file again. */
export function retryUpload(chatId: string, id: string, onRecorded?: (uploadId: string, id: string) => void): string | null {
  const file = files.get(id);
  if (!file) return null;
  dismissUpload(chatId, id);
  return addRecording(chatId, file, onRecorded);
}

/* ---------- Changing one ---------- */

export function renameRecording(chatId: string, id: string, title: string) {
  const before = current(chatId).items.find((item) => item.id === id)?.title;
  const clean = title.replace(/\s+/g, " ").trim();
  if (!clean || clean === before) return;
  patch(chatId, id, { title: clean });
  renameRecordingRow(id, clean).catch((error: unknown) => {
    if (before !== undefined) patch(chatId, id, { title: before });
    toast({ title: "Could not rename the recording", description: failureSentence(error), tone: "failure" });
  });
}

/* Moves a recording to the trash: it leaves the list at once, the toast's Undo brings it back, and a refusal puts it back with the server's sentence. */
export function trashRecording(chatId: string, id: string) {
  const list = current(chatId);
  const item = list.items.find((entry) => entry.id === id);
  if (!item) return;
  publish(chatId, { ...list, items: list.items.filter((entry) => entry.id !== id) });
  watching.delete(id);
  trashRecordingRow(id).then(
    () => movedToTrashToast({ kind: "recording", id, title: item.title, onRestored: () => void readChatRecordings(chatId) }),
    (error: unknown) => {
      const after = current(chatId);
      if (!after.items.some((entry) => entry.id === id)) publish(chatId, { ...after, items: [item, ...after.items] });
      toast({ title: "Could not move the recording to the trash", description: failureSentence(error), tone: "failure" });
    },
  );
}

/* Transcribes a failed recording again, from the piece that failed. */
export function retryRecording(chatId: string, id: string) {
  patch(chatId, id, { status: "queued", error: null, refusal: null });
  retryRecordingRow(id).then(
    (row) => {
      applyRow(chatId, row);
      watch(chatId, id);
    },
    (error: unknown) => {
      const refusal = planLimitOf(error);
      patch(chatId, id, { status: "failed", error: failureSentence(error), refusal });
      toast({ title: "Could not try again", description: failureSentence(error), tone: "failure" });
    },
  );
}

/* The address that opens a chat on one of its recordings, at a time when given. */
export function recordingHref(chatId: string, recordingId: string, startMs?: number | null) {
  const params = new URLSearchParams({ panel: "media", rec: recordingId, ...(startMs ? { t: String(Math.floor(startMs / 1000)) } : {}) });
  return `${entryHref("axya-chat", chatId)}?${params}`;
}
