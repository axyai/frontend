import { apiFetch as request } from "@/lib/api/http";
import type { PersonRow } from "@/lib/api/chats";

/* The backend's trash and stars (backend/src/trash). Deleting a chat, a project, a panel, a paper, or a recording moves it to the trash for 30 days: it disappears everywhere else, and the person who moved it and its owner can restore it or, the owner only, delete it for good from here. Stars are each person's own, on chats and projects. */

export type TrashKind = "chat" | "project" | "panel" | "paper" | "recording";

export type TrashPlaceRow = { kind: "project" | "chat" | "personal"; id: string | null; title: string | null; available: boolean; state?: "in_use" | "in_trash" | "no_access" | "gone" };

export type TrashRow = {
  kind: TrashKind;
  id: string;
  title: string;
  deleted_at: string;
  purge_at: string;
  days_left: number;
  deleted_by: PersonRow | null;
  owner: PersonRow | null;
  place: TrashPlaceRow;
  can_restore: boolean;
  can_delete_forever: boolean;
  delete_refusal: string | null;
  detail: { messages?: number; papers?: number; panels?: number; recordings?: number; chats?: number; members?: number; panel_kind?: string; file_size?: number; recording_kind?: string; duration_ms?: number };
};

export type RestoreRow = { kind: TrashKind; id: string; title: string; restored_to: TrashPlaceRow; moved: boolean; message: string | null };

export type MovedRow = { kind: TrashKind; id: string; trashed: true; deleted_at: string; purge_at: string };

export type BulkRow = { ok: true; kind: TrashKind; id: string; moved?: boolean; message?: string | null; title?: string } | { ok: false; kind: TrashKind; id: string; status: number; message: string };

export type ItemRef = { kind: TrashKind; id: string };

const path = (kind: TrashKind, id: string) => `/trash/${kind}/${encodeURIComponent(id)}`;

export const listTrashRows = (signal?: AbortSignal) => request<{ items: TrashRow[]; retention_days: number }>("/trash", { signal });
export const restoreTrashRow = (kind: TrashKind, id: string) => request<RestoreRow>(`${path(kind, id)}/restore`, { method: "POST" });
export const deleteTrashRow = (kind: TrashKind, id: string) => request<void>(path(kind, id), { method: "DELETE" });
export const restoreTrashRows = (items: ItemRef[]) => request<{ results: BulkRow[] }>("/trash/restore", { method: "POST", body: { items } });
export const deleteTrashRows = (items: ItemRef[]) => request<{ results: BulkRow[] }>("/trash/delete", { method: "POST", body: { items } });
export const emptyTrashRows = () => request<{ deleted: number; kept: number; failed: number }>("/trash", { method: "DELETE" });

/* Moving into the trash is each thing's own DELETE route. */
export const trashChatRow = (id: string) => request<MovedRow>(`/chats/${encodeURIComponent(id)}`, { method: "DELETE" });
export const trashProjectRow = (id: string) => request<MovedRow>(`/projects/${encodeURIComponent(id)}`, { method: "DELETE" });
export const trashPanelRow = (id: string) => request<MovedRow & { deleted: true }>(`/panels/${encodeURIComponent(id)}`, { method: "DELETE" });
export const trashPaperRow = (id: string) => request<MovedRow>(`/pdfs/${encodeURIComponent(id)}`, { method: "DELETE" });

export type StarKind = "chat" | "project";
export const listStarRows = () => request<{ chats: { id: string; title: string; project_id: string | null; starred_at: string }[]; projects: { id: string; title: string; starred_at: string }[] }>("/stars");
export type StarredRow = { kind: StarKind; id: string; starred: boolean };
export const starRow = (kind: StarKind, id: string) => request<StarredRow>(`/stars/${kind}/${encodeURIComponent(id)}`, { method: "PUT" });
export const unstarRow = (kind: StarKind, id: string) => request<StarredRow>(`/stars/${kind}/${encodeURIComponent(id)}`, { method: "DELETE" });
