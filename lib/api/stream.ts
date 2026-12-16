import Cookies from "js-cookie";
import { refreshAccessToken } from "@/lib/api-client";
import { ApiError } from "@/lib/api/http";
import type { MessageRow } from "@/lib/api/messages";
import type { FusionLineup } from "@/lib/api/fusion";
import type { FusionStreamEvent } from "@/lib/axya/fusion/FusionRuns";
import { answeredWithError, unreachable } from "@razzui/ui/lib/failure";
import { API_URL } from "@/lib/site-urls";

/* The streamed chat, POST /chats/:id/messages/stream (backend/src/ai/ai-chat.controller.ts). The server stores the person's message and the reply itself; the browser sends one message and reads server-sent events back: a `: open` comment, `: keep-alive` comments, and `event: <type>\ndata: <json>\n\n` frames whose JSON carries `type` (meta, sources, notice, text, usage, then done, or error instead of usage and done). A refusal before the stream starts is plain JSON with nothing stored, rejected here as an ApiError (402 no_key, 400 no_model, 409 duplicate, 429 rate_limited, 403, 404, 400 validation). Aborting the signal closes the connection, which stops the model at the provider; the server keeps what arrived marked stopped. */

export type StreamProvider = "anthropic" | "openai" | "gemini" | "openrouter" | "mistral" | "groq" | "xai" | "deepseek" | "compatible" | "platform" | "local";

export type StreamRequest = {
  content?: string;
  model?: string;
  provider?: string;
  client_message_id?: string;
  regenerate_of?: string;
  /* Passages added from the reader, stored with the question and always offered to the model (at most 5, each up to 4,000 characters). */
  quotes?: ({ pdf_id: string; page: number; text: string; highlight_id?: string } | { recording_id: string; start_ms: number; end_ms: number; text: string } | { source_file_id: string; line_start: number; line_end: number; text: string } | { source_file_id: string; page: number; text: string })[];
  /* Panels from beside the chat that go with the question, each with the part selected in it when there is one. */
  panels?: { panel_id: string; selection?: string }[];
  /* Several models at once, then one fused answer: the drafting models and the one that writes it (lib/axya/fusion). */
  fusion?: FusionLineup;
  /* Learning mode: the model teaches as a tutor (backend/src/ai/learning-instructions.ts). */
  learn?: boolean;
  /* Moves a learning chat to a phase: measuring a new subject (/learn), practice (/practice), or teaching. */
  learn_phase?: "probe" | "practice" | "teach";
  /* Images with the question, in base64 (lib/axya/ChatImages.ts): at most four. */
  images?: { media_type: string; data: string }[];
};

/* One source offered for an answer, in the `sources` event: a quote from the reader or a retrieved passage, its label as the model was told to cite it, and a snippet of at most 400 characters. */
export type StreamSource = { label: string; kind: "quote" | "passage"; pdf_id: string | null; file_name: string; page: number | null; snippet: string; start: number | null; end: number | null; score: number | null; highlight_id: string | null; /* For a moment of a recording: the recording and its start and end in milliseconds, with no PDF and no page. */ recording_id?: string | null; start_ms?: number | null; end_ms?: number | null; /* For lines of a linked file: the file and the lines. */ source_file_id?: string | null; line_start?: number | null; line_end?: number | null };

export type StoredReply = MessageRow & { user?: { id: string; username: string; full_name: string; avatar_url: string | null } | null };

export type StreamEvent =
  | { type: "meta"; user_message_id: string; regenerate_of: string | null; parent_message_id: string | null; provider: string; provider_name: string; model: string; model_name: string; source: "own" | "platform" | "local" }
  | { type: "notice"; code: "trimmed"; message: string; sent: number; total: number }
  | { type: "sources"; sources: StreamSource[] }
  | { type: "text"; delta: string }
  /* A tool call the model made (the backend's tools/chat-tools.ts, sheaf's arXiv search first), and its result. */
  | { type: "tool"; id: string; name: string; title: string; source: string; summary: string; args: Record<string, unknown> }
  | { type: "tool_result"; id: string; ok: boolean; summary: string; output: unknown; duration_ms: number; /* Learning mode posed a question: the reply ends and waits for the answer on its card. */ pause?: boolean }
  | { type: "usage"; input_tokens: number; output_tokens: number; requests: number; duration_ms: number; source: string }
  | { type: "done"; assistant_message: StoredReply }
  | { type: "error"; message: string; code: string; retryable: boolean; assistant_message: StoredReply | null }
  /* A fusion's drafts, between `sources` and the fused answer's text (lib/axya/fusion/FusionRuns.ts). */
  | FusionStreamEvent;

/* The refusal bodies the stream route sends before it starts. */
export type NoKeyRefusal = { message: string; code: "no_key"; upgrade: boolean; can_store_keys: boolean; local_model: boolean };
export type DuplicateRefusal = { message: string; code: "duplicate"; user_message_id: string; assistant_message_id: string | null };
export type RateLimitRefusal = { message: string; code: "rate_limited"; retry_after: number };

/* The stream ended without `done` or `error`: the connection dropped part way. */
export const STREAM_CUT = "The connection closed before the reply finished. What arrived is shown.";

async function open(path: string, body: StreamRequest, signal: AbortSignal): Promise<Response> {
  const post = async (token: string | undefined) => {
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "text/event-stream" };
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetch(`${API_URL}${path}`, { method: "POST", headers, body: JSON.stringify(body), signal, cache: "no-store" });
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
      throw new ApiError(0, unreachable());
    }
  };
  let response = await post(Cookies.get("accessToken"));
  if (response.status === 401 && Cookies.get("refreshToken")) {
    const fresh = await refreshAccessToken().catch(() => null);
    if (fresh) response = await post(fresh);
  }
  return response;
}

async function refusal(response: Response): Promise<ApiError> {
  const text = await response.text().catch(() => "");
  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = text ? JSON.parse(text) : null;
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    body = null;
  }
  const raw = body?.message;
  const message = Array.isArray(raw) ? raw.filter((line) => typeof line === "string").join(" ") : typeof raw === "string" && raw.trim() ? raw : answeredWithError(response.status);
  return new ApiError(response.status, message, body);
}

/* One frame's lines into its event, or null for a comment or a frame without JSON. */
function parseFrame(frame: string): StreamEvent | null {
  let data = "";
  for (const line of frame.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "data") data += (data ? "\n" : "") + value;
  }
  if (!data) return null;
  try {
    const event = JSON.parse(data) as StreamEvent;
    return event && typeof event === "object" && typeof event.type === "string" ? event : null;
  } catch {
    return null;
  }
}

/* Sends one message (or a regenerate) and hands each event to `onEvent` as it arrives. Resolves once the stream ends with `done` or `error`; rejects with an ApiError for a refusal before the stream, with an AbortError when the signal stops it, and with STREAM_CUT when the connection closes early. */
/* `live` is this page's live connection to the chat (lib/axya/live/LiveConnection.ts): the server leaves it out of the copy of the reply it sends everyone else, since this page reads the reply here. */
export async function streamChatMessage(chatId: string, body: StreamRequest, { signal, onEvent, live }: { signal: AbortSignal; onEvent: (event: StreamEvent) => void; live?: string | null }): Promise<void> {
  const response = await open(`/chats/${encodeURIComponent(chatId)}/messages/stream${live ? `?live=${encodeURIComponent(live)}` : ""}`, body, signal);
  if (!response.ok) throw await refusal(response);
  if (!response.body) throw new ApiError(response.status, STREAM_CUT);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let ended = false;
  try {
    while (!ended) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value.replace(/\r\n?/g, "\n");
      let cut = buffer.indexOf("\n\n");
      while (cut >= 0) {
        const event = parseFrame(buffer.slice(0, cut));
        buffer = buffer.slice(cut + 2);
        if (event) {
          onEvent(event);
          if (event.type === "done" || event.type === "error") ended = true;
        }
        cut = ended ? -1 : buffer.indexOf("\n\n");
      }
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  if (!ended) {
    if (signal.aborted) throw new DOMException("The reply was stopped.", "AbortError");
    throw new ApiError(0, STREAM_CUT);
  }
}

/* A fresh id for a message the browser sends, so a retried request is never stored twice. */
export function newClientMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
