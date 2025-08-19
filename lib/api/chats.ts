import { apiFetch as request } from "@/lib/api/http";

/* The backend's chats (backend/src/chats): rows as the routes return them, in snake_case. GET /chats returns every chat in use that the person takes part in at once (no paging), newest activity first, each with the person's own `starred`; `includeArchived` adds the ones they archived for themselves. Only the chat's owner deletes it, which moves it to the trash (lib/api/trash.ts). */

export type PersonRow = { id: string; username: string; full_name: string; avatar_url: string | null };

export type ChatRow = {
  id: string;
  title: string;
  project_id: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  last_active_at: string;
  model_id: string;
  model_version: string;
  /* Learning mode, kept for the chat (backend/src/ai/learning-instructions.ts). */
  learn?: boolean;
  total_messages_count?: number;
  creator?: PersonRow | null;
  /* The signed-in person's own participation, on the list route only. */
  participants?: { is_archived: boolean }[];
  _count?: { messages: number };
  /* The reader's own star; on the list route and the chat's own. */
  starred?: boolean;
  /* How many of each thing the chat holds (backend chats.service artifactsOf), on the list route only. */
  artifacts?: ChatArtifacts;
};
export type ChatArtifactKind = "arxiv" | "pdf" | "note" | "graph" | "whiteboard" | "code" | "recording";
export type ChatArtifacts = Partial<Record<ChatArtifactKind, number>>;

export type QuotaRow = { limit: number; used: number; remaining: number; scope: "chat" | "project"; id: string };

export const listChatRows = (includeArchived = true) => request<ChatRow[]>("/chats", { query: { includeArchived: includeArchived ? "true" : undefined } });

/* The chat with its access settled (404 for one the person cannot see). The route also returns every message; the chat page reads them a page at a time through lib/api/messages.ts instead. */
export const getChatRow = (id: string, signal?: AbortSignal) => request<ChatRow & { quota?: QuotaRow }>(`/chats/${encodeURIComponent(id)}`, { signal });

/* Everyone who can read the chat, the people a message here can name with @username: its owner, its participants, and for a project's chat the project's owner and active members. */
export const listChatPeopleRows = (id: string, signal?: AbortSignal) => request<PersonRow[]>(`/chats/${encodeURIComponent(id)}/people`, { signal });

export const createChatRow = (input: { title: string; project_id?: string; model_id?: string }) => request<ChatRow>("/chats", { method: "POST", body: input });

export const updateChatRow = (id: string, patch: { title?: string; project_id?: string | null; model_id?: string }) => request<ChatRow>(`/chats/${encodeURIComponent(id)}`, { method: "PATCH", body: patch });


export const archiveChatRow = (id: string) => request<unknown>(`/chats/${encodeURIComponent(id)}/archive`, { method: "POST" });

export const unarchiveChatRow = (id: string) => request<unknown>(`/chats/${encodeURIComponent(id)}/unarchive`, { method: "POST" });
