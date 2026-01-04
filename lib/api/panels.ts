import { apiFetch as request } from "@/lib/api/http";

/* The backend's panels (backend/src/panels): the note, graph, whiteboard, and code panels beside a chat, their versions, and the pictures on a whiteboard. Everyone who reads the chat reads its panels; people who write in it edit them; a panel's creator or the chat's owner deletes it for good. A save goes through the server's version rule (backend/src/panels/version-rule.ts): it rewrites the working version or starts a new one, and `checkpoint` seals it as a version of its own. A save that would write over someone else's newer save is refused with 409 `{ code: "conflict", revision, version_number }`. */

export type PanelKind = "note" | "graph" | "whiteboard" | "code";

export type PanelPerson = { id: string; username: string; full_name: string; avatar_url: string | null };

export type PanelSummaryRow = {
  id: string;
  chat_id: string;
  type: string;
  kind: PanelKind;
  title: string;
  created_at: string;
  created_by: string | null;
  creator: PanelPerson | null;
  last_modified_at: string;
  last_modified_by: string;
  last_modifier: PanelPerson | null;
  current_version_id: string | null;
  version_number: number;
  version_open: boolean;
  saved_at: string;
  revision: string | null;
  can_edit: boolean;
  can_delete: boolean;
};

export type PanelRow = PanelSummaryRow & { current_content: Record<string, unknown> };

export type PanelSaveRow = {
  panel_id: string;
  version_id: string;
  version_number: number;
  revision: string;
  saved_at: string;
  created: boolean;
  unchanged: boolean;
  version_open: boolean;
};

export type PanelVersionRow = {
  id: string;
  version_number: number;
  saved_at: string;
  created_by: string | null;
  creator: PanelPerson | null;
  /* Everyone whose change is in the version, the person it is credited to first (several for a note or code edited together live). */
  contributors?: PanelPerson[];
  open: boolean;
  current: boolean;
  origin: "created" | "saved" | "restored";
  restored_from: number | null;
};

export type PanelVersionSide = { id: string; version_number: number; saved_at: string; creator: PanelPerson | null; content: Record<string, unknown>; text: string };

export type PanelDiffRow = { language: string; old_version: PanelVersionSide; new_version: PanelVersionSide; patch: unknown[] };

export type PanelRestoreRow = { panel_id: string; version_id: string; version_number: number; revision: string; saved_at: string; restored_from_version: number; version_open: boolean; content: Record<string, unknown> };

export const listPanelRows = (chatId: string, signal?: AbortSignal) => request<PanelSummaryRow[]>(`/panels/chat/${encodeURIComponent(chatId)}`, { signal });

export const getPanelRow = (id: string, signal?: AbortSignal) => request<PanelRow>(`/panels/${encodeURIComponent(id)}`, { signal });

export const createPanelRow = (input: { chat_id: string; type: PanelKind; title: string; content?: Record<string, unknown> }) => request<PanelRow>("/panels", { method: "POST", body: input });

export const renamePanelRow = (id: string, title: string) => request<{ id: string; title: string }>(`/panels/${encodeURIComponent(id)}`, { method: "PATCH", body: { title } });

export const savePanelContent = (id: string, input: { content: Record<string, unknown>; base?: string | null; checkpoint?: boolean }, signal?: AbortSignal) =>
  request<PanelSaveRow>(`/panels/${encodeURIComponent(id)}/content`, { method: "PATCH", body: { content: input.content, ...(input.base ? { base: input.base } : {}), ...(input.checkpoint ? { checkpoint: true } : {}) }, signal });

export const listPanelVersions = (id: string, signal?: AbortSignal) => request<PanelVersionRow[]>(`/panels/${encodeURIComponent(id)}/versions`, { signal });

export const getPanelVersion = (id: string, versionId: string, signal?: AbortSignal) => request<PanelVersionSide>(`/panels/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}`, { signal });

export const diffPanelVersions = (id: string, versionId: string, compareWith: "current" | string = "current", signal?: AbortSignal) =>
  request<PanelDiffRow>(`/panels/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}/diff`, { query: { compareWith }, signal });

export const restorePanelVersion = (id: string, versionId: string) => request<PanelRestoreRow>(`/panels/${encodeURIComponent(id)}/restore/${encodeURIComponent(versionId)}`, { method: "POST" });


export const panelImageUrl = (id: string, key: string, signal?: AbortSignal) => request<{ url: string; expires_in: number }>(`/panels/${encodeURIComponent(id)}/image`, { query: { key }, signal });

export const panelAccessOf = (chatId: string, signal?: AbortSignal) => request<{ can_edit: boolean; is_chat_owner: boolean }>(`/panels/chat/${encodeURIComponent(chatId)}/access`, { signal });
