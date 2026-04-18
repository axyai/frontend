import { apiFetch } from "@/lib/api/http";

/* GitHub, Google Drive, Dropbox, OneDrive, and Zotero on the backend (backend/src/connections): a person's connected accounts (`/connections`), choosing from one, what chats and projects are linked to with the files read from it (`/sources`), and the Zotero library synced into the person's papers (`/connections/zotero`). No answer carries a token. Connecting needs the plan's `connections` entitlement: without it the server answers 402 with code "plan_limit" (lib/api/usage.ts's planLimitOf reads it). */

export type ProviderId = "github" | "drive" | "dropbox" | "onedrive" | "zotero" | "test";
export type LinkKind = "repository" | "folder" | "files";

export type ProviderView = {
  id: ProviderId;
  name: string;
  /* What a link to it can be, the first being what its picker opens on; none for Zotero, which is synced into the papers library instead. */
  kinds: LinkKind[];
  library: boolean;
  /* Files are chosen in the provider's own window (Google's picker), so there is nothing to browse here. */
  picks_at_provider: boolean;
  /* False when the server has no credentials for it. */
  configured: boolean;
  sees: string;
  connected: { account: string; connected_at: string; status: "active" | "reconnect"; sync: ZoteroSync | null } | null;
};
/* How Zotero's last sync into the library went: `summary` is what it did, or while one runs how far it has got. */
export type ZoteroSync = {
  status: "syncing" | "ready" | "failed";
  error: string | null;
  synced_at: string | null;
  summary: { added: number; updated: number; removed: number; folders: number; skipped: number; truncated: boolean } | { done: number; total: number } | null;
};
export type ConnectionsOverview = { entitled: boolean; plan: string; plan_name: string; providers: ProviderView[] };

export type Place = { id: string; kind: "repository" | "folder" | "file"; name: string; detail: string | null; size: number | null; readable: boolean };
export type Places = { entries: Place[]; manage_url: string | null };

export type FileKind = "pdf" | "markdown" | "latex" | "text" | "code";
export type Preview = { total: number; readable: number; limit: number; plan_name: string; truncated: boolean; files: { path: string; size: number | null; kind: FileKind | null; reason: string | null }[] };

export type LinkedSource = {
  id: string;
  chat_id: string | null;
  project_id: string | null;
  provider: ProviderId;
  provider_name: string;
  kind: LinkKind;
  title: string;
  branch: string | null;
  paths: string | null;
  status: "reading" | "ready" | "failed";
  error: string | null;
  /* How many files it holds now. */
  files: number;
  files_total: number;
  files_done: number;
  /* How many files it did not read. */
  skipped: number;
  /* What the last refresh found; null after the first read. */
  changes: { added: number; changed: number; removed: number } | null;
  /* False once the account that linked it was disconnected: a copy, which cannot be refreshed. */
  connected: boolean;
  added_by: { id: string; name: string | null };
  read_at: string | null;
  created_at: string;
};

export type SourceFile = {
  id: string;
  source_id: string;
  provider: ProviderId;
  provider_name: string;
  chat_id: string | null;
  project_id: string | null;
  path: string;
  kind: FileKind;
  language: string | null;
  size: number;
  version: number;
  current: boolean;
  lines: number | null;
  pages: number | null;
  /* A PDF linked in a chat is one of the chat's papers. */
  pdf_id: string | null;
};
/* One file as the viewer shows it: its text, or for a project's PDF a signed address; `newer_id` is set on a version that has been replaced. */
export type SourceFileView = SourceFile & { source_title: string; newer_id: string | null; text: string | null; url: string | null };

export type LinkTarget = { kind: LinkKind; repository?: string; branch?: string; paths?: string; folder?: string; name?: string; files?: { id: string; name?: string }[] };
export type Owner = { chatId: string } | { projectId: string };
const ownerBody = (owner: Owner) => ("chatId" in owner ? { chat_id: owner.chatId } : { project_id: owner.projectId });

export const readConnections = (signal?: AbortSignal) => apiFetch<ConnectionsOverview>("/connections", { signal });
export const startConnection = (provider: ProviderId, body: { return_to?: string; chat_id?: string; project_id?: string }) => apiFetch<{ authorize_url: string }>(`/connections/${provider}/start`, { method: "POST", body });
export type Finished = { provider: ProviderId; name: string; account: string; return_to: string | null; source: LinkedSource | null };
export const finishConnection = (provider: ProviderId, body: { code: string; state: string; picked_file_ids?: string[] }) => apiFetch<Finished>(`/connections/${provider}/finish`, { method: "POST", body });
export const disconnectProvider = (provider: ProviderId) => apiFetch<{ revoked: boolean; kept: number }>(`/connections/${provider}`, { method: "DELETE" });

export const listPlaces = (provider: ProviderId, kind: LinkKind, parent?: string | null, signal?: AbortSignal) => apiFetch<Places>(`/connections/${provider}/places`, { query: { kind, parent }, signal });
export const listBranches = (provider: ProviderId, repository: string, signal?: AbortSignal) => apiFetch<{ branches: string[]; main: string }>(`/connections/${provider}/branches`, { query: { repository }, signal });
export const previewLink = (provider: ProviderId, target: LinkTarget, signal?: AbortSignal) => apiFetch<Preview>(`/connections/${provider}/preview`, { method: "POST", body: target, signal });

export const listSources = (owner: Owner, signal?: AbortSignal) => apiFetch<{ sources: LinkedSource[]; can_edit: boolean }>("/sources", { query: ownerBody(owner), signal });
export const addSource = (owner: Owner, provider: ProviderId, target: LinkTarget) => apiFetch<LinkedSource>("/sources", { method: "POST", body: { ...ownerBody(owner), provider, ...target } });
export const refreshSource = (id: string) => apiFetch<LinkedSource>(`/sources/${id}/refresh`, { method: "POST" });
export const removeSource = (id: string) => apiFetch<void>(`/sources/${id}`, { method: "DELETE" });
export const listSourceFiles = (id: string, signal?: AbortSignal) => apiFetch<{ files: SourceFile[]; skipped: { path: string; reason: string }[] }>(`/sources/${id}/files`, { signal });
export const readSourceFile = (fileId: string, signal?: AbortSignal) => apiFetch<SourceFileView>(`/sources/files/${fileId}`, { signal });

export const syncZotero = () => apiFetch<{ status: "syncing" }>("/connections/zotero/sync", { method: "POST" });
/* Brings the PDF attached in Zotero to a paper of the person's library into a chat, read there as an upload. */
export const zoteroPdfToChat = (itemId: string, chatId: string) => apiFetch<{ pdf_id: string; chat_id: string; file_name: string }>(`/connections/zotero/items/${itemId}/pdf`, { method: "POST", body: { chat_id: chatId } });
