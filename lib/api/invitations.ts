import { ApiError, apiFetch } from "@/lib/api/http";

/* Accepting an invitation from its emailed link. The link carries only the token, not whether it is for a chat or a project: the chat route answers 404 for a project's token and leaves it unused, so the project route gets it next. */

export type AcceptedInvitation = { resource_type: "chat" | "project"; resource_id: string; role?: string | null };

export async function acceptInvitation(token: string): Promise<AcceptedInvitation> {
  try {
    return await apiFetch<AcceptedInvitation>("/chat-participants/accept", { method: "POST", body: { token } });
  } catch (reason) {
    if (!(reason instanceof ApiError) || reason.status !== 404) throw reason;
    return apiFetch<AcceptedInvitation>("/project-members/accept", { method: "POST", body: { token } });
  }
}
