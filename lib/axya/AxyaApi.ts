import type { ChatSummaryDto, SourceDto, MessageDto, ProjectDto, ProjectPatch, ProjectSummaryDto, Role } from "@/lib/dto/axya";
import type { Page, Person } from "@/lib/dto/common";
import { ApiError } from "@/lib/api/http";
import { archiveChatRow, createChatRow, getChatRow, listChatRows, unarchiveChatRow, updateChatRow, type ChatRow, type PersonRow } from "@/lib/api/chats";
import { listMessageRows, type MessageRow, type MessageSourceRow } from "@/lib/api/messages";
import { createProjectRow, getProjectRow, listProjectRows, updateProjectRow, type ProjectDetailRow, type ProjectRow } from "@/lib/api/projects";
import { inviteMember, listMemberRows, removeMemberRow, updateMemberRow, type MemberRole, type MemberRow } from "@/lib/api/members";

/* Axya's pages' view of the backend: each function calls the real route (through the typed clients in lib/api/) and maps the backend's snake_case row into the shapes in lib/dto/axya.ts, one mapping function per shape. A field the backend does not have is its honest empty value (null, false, [], 0), and a feature the backend has no route for rejects with AxyaUnavailableError, which the pages show as their not-available state in one plain sentence. Nothing is invented. */

/* A feature the backend has no route for yet. */
export class AxyaUnavailableError extends Error {
  readonly feature: string;
  constructor(feature: string, message: string) {
    super(message);
    this.name = "AxyaUnavailableError";
    this.feature = feature;
  }
}
const unavailable = (feature: string, message: string) => Promise.reject(new AxyaUnavailableError(feature, message));
export const isUnavailable = (error: unknown): error is AxyaUnavailableError => error instanceof AxyaUnavailableError;
/* A request the backend refused as missing or hidden from the reader. */
export const isMissing = (error: unknown) => error instanceof ApiError && (error.status === 404 || error.status === 400);

/* ---------- Mapping ---------- */

export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words.length === 1 ? words[0].slice(0, 2) : `${words[0][0]}${words[words.length - 1][0]}`).toUpperCase();
}

export function personOf(row: PersonRow): Person {
  const name = row.full_name?.trim() || row.username;
  return { id: row.id, name, username: row.username, initials: initialsOf(name) };
}

export function chatSummaryOf(row: ChatRow): ChatSummaryDto {
  return {
    id: row.id,
    title: row.title,
    learn: row.learn ?? false,
    icon: null,
    model: row.model_id,
    archived: row.participants?.[0]?.is_archived ?? false,
    starred: row.starred ?? false,
    trashedAt: null,
    daysLeft: null,
    /* The row carries the project's id only; the pages name it from the projects they hold. */
    project: row.project_id ? { id: row.project_id, title: "", icon: null } : null,
    messageCount: row._count?.messages ?? row.total_messages_count ?? 0,
    lastMessage: null,
    createdAt: row.created_at,
    updatedAt: row.last_active_at ?? row.updated_at,
    ownerId: row.created_by,
    artifacts: row.artifacts,
  };
}

/* A stored source as the pages read it; `id` is unique within the message. */
export function sourceOf(row: MessageSourceRow, messageId: string): SourceDto {
  return {
    kind: "source",
    id: `${messageId}:${row.kind}:${row.position}`,
    label: row.label,
    fileName: row.file_name,
    page: row.page,
    snippet: row.snippet,
    score: row.score,
    knowledgeFileId: null,
    pdfId: row.pdf_id,
    start: row.start,
    end: row.end,
    quote: row.kind === "quote",
    highlightId: row.highlight_id,
    recordingId: row.recording_id ?? null,
    startMs: row.start_ms ?? null,
    endMs: row.end_ms ?? null,
    fileId: row.source_file_id ?? null,
    lineStart: row.line_start ?? null,
    lineEnd: row.line_end ?? null,
  };
}

export function messageOf(row: MessageRow): MessageDto {
  return {
    id: row.id,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    images: row.images ?? [],
    reasoning: null,
    reasoningSeconds: null,
    model: row.model ?? null,
    promptTokens: row.prompt_tokens ?? 0,
    completionTokens: row.completion_tokens ?? 0,
    feedback: null,
    createdAt: row.created_at,
    sources: (row.sources ?? []).map((source) => sourceOf(source, row.id)),
    panels: (row.panel_references ?? []).map((ref) => ({ id: ref.panel_id, title: ref.panel.title, type: ref.panel.type, versionNumber: ref.panel_version.version_number, selection: ref.reference_text.trim() ? ref.reference_text : null, deleted: !ref.panel.is_active })),
    parentId: row.parent_message_id,
    status: row.status === "stopped" || row.status === "failed" ? row.status : "complete",
    provider: row.provider ?? null,
    author: row.role === "user" && row.user ? personOf(row.user) : null,
    ...(row.reply_deleted ? { replyDeleted: true } : {}),
  };
}

const memberRole = (stored: string): Role => (stored === "admin" || stored === "editor" ? stored : "viewer");

export function projectSummaryOf(row: ProjectRow, me: Person | null): ProjectSummaryDto {
  const owned = me !== null && row.created_by === me.id;
  return {
    id: row.id,
    title: row.title,
    description: row.description?.trim() ? row.description : null,
    icon: null,
    starred: row.starred ?? false,
    role: owned ? "owner" : null,
    owner: owned ? me : null,
    ownerId: row.created_by,
    memberCount: 0,
    chatCount: null,
    paperCount: 0,
    fileCount: 0,
    storageBytes: 0,
    trashedAt: null,
    daysLeft: null,
    createdAt: row.created_at,
    updatedAt: row.last_activity_at ?? row.updated_at,
  };
}

export function projectOf(row: ProjectDetailRow, members: MemberRow[], me: Person | null): ProjectDto {
  const summary = projectSummaryOf(row, me);
  const mine = me ? members.find((member) => member.user_id === me.id && member.status === "active") : undefined;
  const role: Role | null = summary.role ?? (mine ? memberRole(mine.role) : null);
  const people = members.flatMap((member) =>
    member.user ? [{ id: member.id, person: personOf(member.user), avatarUrl: member.user.avatar_url, role: memberRole(member.role), status: member.status, joinedAt: member.joined_at }] : [],
  );
  const owner = members.find((member) => member.user_id === row.created_by)?.user;
  return {
    ...summary,
    role,
    owner: summary.owner ?? (owner ? personOf(owner) : null),
    memberCount: people.filter((member) => member.status === "active").length,
    chatCount: row.chats.length,
    instructions: row.instructions ?? "",
    settings: { model: "", citationStyle: "plain", retrieval: "all", inheritContext: false, visibility: "members" },
    members: people,
    chats: row.chats.map((chat) => ({ id: chat.id, title: chat.title, createdAt: chat.created_at })),
    files: [],
    connections: [],
    servers: [],
    memory: [],
    quota: { storage: [row.quota?.used ?? 0, row.quota?.limit ?? 0], files: [0, 0], chats: [row.chats.length, 0], servers: [0, 0], instructions: [(row.instructions ?? "").length, 20_000] },
    githubRepoUrl: row.github_repo_url,
    path: row.path ?? null,
    chatMessages: Object.fromEntries(row.chats.map((chat) => [chat.id, chat._count?.messages ?? 0])),
  };
}

/* ---------- Chats ---------- */

/* Every chat the reader takes part in (the route does not page), archived included, newest activity first; `project` narrows to one project's. */
export async function listChats(options: { project?: string; archived?: boolean; withArchived?: boolean } = {}): Promise<Page<ChatSummaryDto>> {
  const rows = await listChatRows(true);
  const items = rows
    .map(chatSummaryOf)
    .filter((chat) => (options.project ? chat.project?.id === options.project : true))
    .filter((chat) => (options.archived !== undefined ? chat.archived === options.archived : options.withArchived || !chat.archived));
  return { items, total: items.length, limit: items.length, offset: 0, nextOffset: null };
}

/* A chat's row, with access settled: rejects with a 404 ApiError for one the reader cannot see. */
export const fetchChat = async (id: string, signal?: AbortSignal) => chatSummaryOf(await getChatRow(id, signal));

/* A page of a chat's messages: the newest `limit` before `before`, oldest first. The route sends no total, so one more than the page is asked for to know whether more come before it. */
export async function listMessages(chatId: string, options: { limit: number; before?: string }, signal?: AbortSignal): Promise<{ messages: MessageDto[]; hasEarlier: boolean }> {
  const rows = await listMessageRows(chatId, { limit: options.limit + 1, before: options.before }, signal);
  const hasEarlier = rows.length > options.limit;
  return { messages: (hasEarlier ? rows.slice(rows.length - options.limit) : rows).filter((row) => row.role !== "system").map(messageOf), hasEarlier };
}

export const createChat = async (input: { title: string; projectId?: string }) => chatSummaryOf(await createChatRow({ title: input.title, project_id: input.projectId }));

/* A chat's title or project. Archiving is per person and has its own routes; stars and the trash have theirs (lib/api/trash.ts); an icon and a chat's own model have no backend. */
export async function updateChat(id: string, patch: Partial<{ title: string; icon: string | null; model: string; archived: boolean; trashed: boolean; projectId: string | null }>): Promise<{ updatedAt: string }> {
  if (patch.icon !== undefined) return unavailable("chat-icon", "Chat icons are not saved yet.");
  if (patch.trashed !== undefined) return unavailable("trash", "Move a chat to the trash with its own route.");
  if (patch.archived !== undefined) {
    await (patch.archived ? archiveChatRow(id) : unarchiveChatRow(id));
    if (patch.title === undefined && patch.projectId === undefined) return { updatedAt: new Date().toISOString() };
  }
  const body: { title?: string; project_id?: string | null } = {};
  if (patch.title !== undefined) body.title = patch.title;
  if (patch.projectId !== undefined) body.project_id = patch.projectId;
  if (Object.keys(body).length === 0) return { updatedAt: new Date().toISOString() };
  const row = await updateChatRow(id, body);
  return { updatedAt: row.last_active_at ?? row.updated_at };
}

/* ---------- Projects ---------- */

export async function listProjects(me: Person | null): Promise<Page<ProjectSummaryDto>> {
  const items = (await listProjectRows()).filter((row) => !row.is_archived).map((row) => projectSummaryOf(row, me));
  return { items, total: items.length, limit: items.length, offset: 0, nextOffset: null };
}

export async function fetchProject(id: string, me: Person | null, signal?: AbortSignal): Promise<ProjectDto> {
  const [row, members] = await Promise.all([getProjectRow(id, signal), listMemberRows(id, signal)]);
  return projectOf(row, members, me);
}
/* fetchProject for a page that must tell a missing project from a failed read: null when there is no such project or the reader cannot see it (the route's 404, or an id that is not a project's 400). */
export async function findProject(id: string, me: Person | null, signal?: AbortSignal): Promise<ProjectDto | null> {
  try {
    return await fetchProject(id, me, signal);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}
export const createProject = async (input: { title: string; description?: string }, me: Person | null) => projectSummaryOf(await createProjectRow({ title: input.title, description: input.description ?? "" }), me);

/* A project's title, description, or instructions. Stars and the trash have their own routes (lib/api/trash.ts); an icon and settings have no backend. */
export async function updateProject(id: string, patch: ProjectPatch, me: Person | null): Promise<ProjectSummaryDto> {
  if (patch.starred !== undefined) return unavailable("star", "Star a project with its own route.");
  if (patch.trashed !== undefined) return unavailable("trash", "Move a project to the trash with its own route.");
  if (patch.icon !== undefined || patch.model !== undefined || patch.citationStyle !== undefined || patch.retrieval !== undefined || patch.inheritContext !== undefined || patch.visibility !== undefined)
    return unavailable("project-settings", "Project settings are not saved yet.");
  const body: { title?: string; description?: string; instructions?: string } = {};
  if (patch.title !== undefined) body.title = patch.title;
  if (patch.description !== undefined) body.description = patch.description ?? "";
  if (patch.instructions !== undefined) body.instructions = patch.instructions;
  return projectSummaryOf(await updateProjectRow(id, body), me);
}

/* Members: listed with the project; a role change and a removal go to the member's row. Inviting sends mail in production. */
export const setProjectMemberRole = (memberId: string, role: MemberRole) => updateMemberRow(memberId, { role });
export const removeProjectMember = (memberId: string) => removeMemberRow(memberId);
export const inviteProjectMember = (projectId: string, email: string, role: MemberRole) => inviteMember({ project_id: projectId, email, role });
