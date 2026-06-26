import { apiFetch as request } from "@/lib/api/http";
import type { MovedRow } from "@/lib/api/trash";

/* The backend's recordings (backend/src/modules/recordings): a lecture, a seminar, or a talk recorded in the browser or uploaded as an audio or video file, transcribed on the server in pieces, and read back as timed paragraphs. Bringing one in is two requests around the upload: `startRecording` checks the file against the plan (402 `plan_limit` when it is too large or the month's recordings or video time are used) and answers with the address to PUT the file at, then `finishRecordingUpload` queues it. Every route answers 404 for a recording in a chat the person cannot see. */

export type RecordingKind = "audio" | "video";
export type RecordingStatus = "uploading" | "queued" | "transcribing" | "ready" | "failed";

export type RecordingRow = {
  id: string;
  chat_id: string;
  created_by: string;
  title: string;
  kind: RecordingKind;
  source: "recorded" | "upload";
  mime_type: string;
  file_size: number;
  duration_ms: number;
  width: number | null;
  height: number | null;
  status: RecordingStatus;
  /* Why it failed, as one sentence; null otherwise. */
  error: string | null;
  pieces_total: number;
  pieces_done: number;
  /* `test` when the words are the development test transcriber's script. */
  transcriber: "speech" | "test" | null;
  language: string | null;
  stills_status: "none" | "pending" | "ready" | "unavailable";
  /* Loudness over time, 0 to 1, when the recorder measured it. */
  peaks: number[] | null;
  created_at: string;
  ready_at: string | null;
  creator: { id: string; username: string; full_name: string; avatar_url: string | null } | null;
  /* A signed address to play it from, good for six hours. */
  media_url: string | null;
};

export type TranscriptSentence = { start_ms: number; end_ms: number; text: string };
export type TranscriptPassage = { index: number; start_ms: number; end_ms: number; text: string; speaker: string | null; sentences: TranscriptSentence[] };
export type TranscriptStill = { at_ms: number; width: number; height: number; url: string | null };

export type TranscriptRow = {
  id: string;
  status: RecordingStatus;
  transcriber: "speech" | "test" | null;
  language: string | null;
  duration_ms: number;
  pieces_done: number;
  pieces_total: number;
  stills_status: RecordingRow["stills_status"];
  passages: TranscriptPassage[];
  stills: TranscriptStill[];
};

export type StartedRecording = { recording: RecordingRow; upload_url: string; upload_type: string };

const path = (id: string) => `/recordings/${encodeURIComponent(id)}`;

export const listChatRecordings = (chatId: string, signal?: AbortSignal) => request<{ recordings: RecordingRow[]; can_edit: boolean }>(`/recordings/chat/${encodeURIComponent(chatId)}`, { signal });
export const getRecording = (id: string, signal?: AbortSignal) => request<RecordingRow>(path(id), { signal });
export const getTranscript = (id: string, signal?: AbortSignal) => request<TranscriptRow>(`${path(id)}/transcript`, { signal });
export const startRecording = (input: { chat_id: string; file_name: string; mime_type: string; file_size: number; duration_ms: number; source: "recorded" | "upload"; title?: string; peaks?: number[] }) => request<StartedRecording>("/recordings", { method: "POST", body: input });
export const finishRecordingUpload = (id: string) => request<RecordingRow>(`${path(id)}/uploaded`, { method: "POST" });
export const renameRecordingRow = (id: string, title: string) => request<RecordingRow>(path(id), { method: "PATCH", body: { title } });
export const retryRecordingRow = (id: string) => request<RecordingRow>(`${path(id)}/retry`, { method: "POST" });
/* Moves it to the trash; an upload stopped before it finished is removed outright (`cancelled`). */
export const trashRecordingRow = (id: string) => request<MovedRow | { id: string; cancelled: true }>(path(id), { method: "DELETE" });
