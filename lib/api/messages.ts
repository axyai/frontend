import { apiFetch as request } from "@/lib/api/http";
import type { PersonRow } from "@/lib/api/chats";

/* The backend's messages (backend/src/messages). GET /messages pages a chat's messages by time: `limit` (1 to 200) newest before the message `before`, oldest first, with no total, so a page that comes back full may have more before it. Assistant messages are written only by the streamed chat route (lib/api/stream.ts); the browser never posts one. */

/* A passage tied to a message (backend/src/ai/sources.ts): on a reply, a source it cited (kind "cited", its label "Source n" as the reply wrote it); on a question, a passage quoted from the reader (kind "quote"). `start` and `end` are character offsets in the server's text of the page (GET /pdfs/:id/pages/:page); `pdf_id` is null once the PDF is deleted. */
export type MessageSourceRow = {
  kind: "cited" | "quote";
  position: number;
  label: string;
  pdf_id: string | null;
  /* For a moment of a recording (backend/src/modules/recordings): the recording, and where the passage starts and ends in it, in milliseconds; `page` is then null and `file_name` is the recording's title. */
  recording_id?: string | null;
  start_ms?: number | null;
  end_ms?: number | null;
  /* For lines of a linked file (backend/src/connections): the file, one version of it, and the lines the passage covers; `file_name` is then its path. */
  source_file_id?: string | null;
  line_start?: number | null;
  line_end?: number | null;
  file_name: string;
  page: number | null;
  snippet: string;
  start: number | null;
  end: number | null;
  score: number | null;
  highlight_id: string | null;
};

export type MessagePanelRow = { panel_id: string; panel_version_id: string; reference_text: string; reference_position: number; panel: { title: string; type: string; is_active: boolean }; panel_version: { version_number: number } };

export type MessageRow = {
  id: string;
  /* A question's images, with addresses the browser can show for an hour (the backend's messages.service.ts, withImages). */
  images?: { id: string; type: string; url: string }[];
  chat_id: string;
  user_id: string | null;
  content: string;
  role: "user" | "assistant" | "system";
  created_at: string;
  updated_at: string;
  is_edited: boolean;
  /* A reply's question; a regenerated reply shares it with the reply it replaced. */
  parent_message_id: string | null;
  model?: string | null;
  provider?: string | null;
  status?: "complete" | "stopped" | "failed" | null;
  prompt_tokens?: number | null;
  completion_tokens?: number | null;
  key_source?: "own" | "platform" | "local" | null;
  client_message_id?: string | null;
  /* On a question in a listed thread: a reply to it was deleted, so it stands without one on purpose. */
  reply_deleted?: boolean;
  user?: PersonRow | null;
  sources?: MessageSourceRow[];
  /* A question's panels from beside the chat, at the version asked about (backend/src/ai/panel-context.ts). */
  panel_references?: MessagePanelRow[];
};

/* Deletes a message: it leaves the thread for everyone and can be put back for 30 days. A question takes its replies with it; `removed_ids` names everything that went. */
export const deleteMessageRow = (id: string) => request<{ id: string; removed_ids: string[]; deleted_at: string; purge_at: string }>(`/messages/${encodeURIComponent(id)}`, { method: "DELETE" });

/* Puts a deleted message back, with the replies deleted with it. */
export const restoreMessageRow = (id: string) => request<{ messages: MessageRow[] }>(`/messages/${encodeURIComponent(id)}/restore`, { method: "POST" });

export const listMessageRows = (chatId: string, options: { limit: number; before?: string }, signal?: AbortSignal) =>
  request<MessageRow[]>("/messages", { query: { chatId, limit: options.limit, before: options.before }, signal });
