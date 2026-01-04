import { apiFetch as request } from "@/lib/api/http";
import type { PersonRow } from "@/lib/api/chats";

/* The backend's project members (backend/src/project-members). A member row has a role (viewer, editor, or admin) and a status (active or inactive); the project's owner is its `created_by` and usually has no row. Listing needs read access; changing a role is for the owner and admins (never above their own role); removing someone else is for the owner only, and anyone may remove themself. Inviting SENDS MAIL in production. */

export type MemberRole = "viewer" | "editor" | "admin";

export type MemberRow = {
  id: string;
  project_id: string;
  user_id: string;
  role: string;
  joined_at: string;
  invited_by: string;
  status: string;
  user?: PersonRow;
};

export const listMemberRows = (projectId: string, signal?: AbortSignal) => request<MemberRow[]>("/project-members", { query: { projectId }, signal });

export const updateMemberRow = (id: string, patch: { role?: MemberRole; status?: "active" | "inactive" }) => request<MemberRow>(`/project-members/${encodeURIComponent(id)}`, { method: "PATCH", body: patch });

export const removeMemberRow = (id: string) => request<{ success: boolean }>(`/project-members/${encodeURIComponent(id)}`, { method: "DELETE" });

/* Sends an invitation email in production. */
export const inviteMember = (input: { project_id: string; email: string; role?: MemberRole }) => request<unknown>("/project-members/invite", { method: "POST", body: input });
