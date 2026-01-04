import { apiFetch as request } from "@/lib/api/http";
import type { QuotaRow } from "@/lib/api/chats";
import type { MemberRow } from "@/lib/api/members";

/* The backend's projects (backend/src/projects). GET /projects returns every project in use that the person owns or is an active member of, all at once, newest activity first, each with the person's own `starred`. The owner is `created_by` and has no member row. Instructions are the `instructions` column. Only the owner deletes a project, which moves it and its chats to the trash (lib/api/trash.ts). */

export type ProjectRow = {
  id: string;
  title: string;
  description: string;
  instructions: string | null;
  created_at: string;
  updated_at: string;
  created_by: string;
  is_archived: boolean;
  github_repo_url: string | null;
  gdrive_folder_id: string | null;
  total_messages_count?: number;
  last_activity_at: string;
  /* The reader's own star. */
  starred?: boolean;
};

export type ProjectDetailRow = ProjectRow & {
  members: MemberRow[];
  chats: { id: string; title: string; created_at: string; _count?: { messages: number } }[];
  /* A learning path's steps, each a chat of the project (the backend's ai/learn/paths.service.ts); null for an ordinary project. */
  path?: LearningPath | null;
  quota: QuotaRow;
};

export const listProjectRows = () => request<ProjectRow[]>("/projects");

export const getProjectRow = (id: string, signal?: AbortSignal) => request<ProjectDetailRow>(`/projects/${encodeURIComponent(id)}`, { signal });

/* The route requires a description; an empty one is allowed. */
export const createProjectRow = (input: { title: string; description: string; instructions?: string }) => request<ProjectRow>("/projects", { method: "POST", body: input });

export const updateProjectRow = (id: string, patch: { title?: string; description?: string; instructions?: string }) => request<ProjectRow>(`/projects/${encodeURIComponent(id)}`, { method: "PATCH", body: patch });

/* A learning path as the backend keeps it on its project: the goal, and the steps, each one chat, with the steps it rests on. */
export type LearningPathStep = { id: string; title: string; kind: "teach" | "practice"; prompt: string; why: string; after: string[]; chat_id: string };
export type LearningPath = { v: 1; goal: string; title: string; steps: LearningPathStep[] };
