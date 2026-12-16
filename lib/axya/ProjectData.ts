"use client";

import { useEffect, useSyncExternalStore } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import type { ProjectDto } from "@/lib/dto/axya";
import { findProject, inviteProjectMember, removeProjectMember, setProjectMemberRole, updateProject } from "@/lib/axya/AxyaApi";
import { axyaMe } from "@/lib/axya/Me";
import { failureSentence } from "@razzui/ui/lib/failure";
import type { AxyaChat, AxyaProject } from "@/lib/axya/SidebarState";
import type { MemberRole } from "@/lib/api/members";

/* What an Axya project holds beyond its chats. The backend stores a project's title, description, instructions, members with roles, its chats, and its storage quota; knowledge files, connected sources, MCP servers, memory, and the project settings have no backend yet, so the page shows each in its not-available state and nothing here pretends to save them. A project is read from the backend (GET /projects/:id with GET /project-members) when its page first shows it; the instructions, role changes, and removals write to its rows, shown at once and put back with a failure toast carrying the server's sentence and a re-read when refused. Times are ISO strings. */

export type KnowledgeKind = "pdf" | "tex" | "bib" | "csv" | "ipynb" | "md";
export type KnowledgeStatus = "indexed" | "indexing" | "failed";
export type KnowledgeFile = {
  id: string;
  name: string;
  kind: KnowledgeKind;
  /* Bytes. */
  size: number;
  /* When it was added, as an ISO string. */
  addedAt: string;
  status: KnowledgeStatus;
  pages?: number;
  arxiv?: string;
  /* Where it came from: uploaded, or synced from a connection. */
  source?: "upload" | "drive" | "github" | "zotero" | "overleaf" | "arxiv";
  /* Off means the assistant will not retrieve from it, without removing it. */
  included: boolean;
};
export type ConnectionId =
  "drive" | "github" | "onedrive" | "zotero" | "overleaf" | "arxiv";
export type Connection = {
  id: ConnectionId;
  connected: boolean;
  /* What was linked: a folder, a repository, a library, a search. */
  target?: string;
  /* When it last synced, as an ISO string. */
  syncedAt?: string;
  files?: number;
};
export type McpServer = {
  id: string;
  name: string;
  url: string;
  tools: number;
  status: "connected" | "error" | "off";
  description?: string;
  /* Which catalogue entry it was added from, for its mark. */
  catalogId?: string;
};
/* A memory is one statement the assistant keeps and sends with every prompt in the project. */
export type Memory = {
  id: string;
  text: string;
};
/* A person in the project: the owner (who has no member row, so no `memberId`) or a member row with its role and status. Presence is not stored, so nobody is shown online. */
export type Member = {
  memberId: string | null;
  userId: string;
  name: string;
  username: string;
  initials: string;
  avatarUrl: string | null;
  role: "owner" | "admin" | "editor" | "viewer";
  status: string;
};
export type ProjectSettings = {
  model: string;
  citationStyle: "apa" | "bibtex" | "plain";
  /* Retrieve from everything, or only files marked included. */
  retrieval: "all" | "included";
  /* Whether new chats in the project start with the instructions and memory. */
  inheritContext: boolean;
  visibility: "private" | "members" | "link";
};
export type ProjectKnowledge = {
  instructions: string;
  files: KnowledgeFile[];
  connections: Connection[];
  servers: McpServer[];
  memory: Memory[];
  members: Member[];
  settings: ProjectSettings;
};

/* Brand marks live in public/brands as monochrome SVGs (Simple Icons, CC0; OneDrive from Wikimedia Commons; Lean's square mark from lean-lang.org with its background knocked out) and are drawn through a mask so they take the current color. */
export const connectionCatalog: {
  id: ConnectionId;
  name: string;
  description: string;
  targetLabel: string;
  brand: string;
}[] = [
  {
    id: "arxiv",
    name: "arXiv",
    description: "Add new papers matching a search as they appear",
    targetLabel: "Search",
    brand: "arxiv",
  },
  {
    id: "github",
    name: "GitHub",
    description: "Read a repository: code, notebooks, and its README",
    targetLabel: "Repository",
    brand: "github",
  },
  {
    id: "overleaf",
    name: "Overleaf",
    description: "Follow a LaTeX project as you write it",
    targetLabel: "Project",
    brand: "overleaf",
  },
  {
    id: "drive",
    name: "Google Drive",
    description: "Sync a folder into the project knowledge",
    targetLabel: "Folder",
    brand: "googledrive",
  },
  {
    id: "onedrive",
    name: "OneDrive",
    description: "Sync a folder from OneDrive",
    targetLabel: "Folder",
    brand: "onedrive",
  },
  {
    id: "zotero",
    name: "Zotero",
    description: "Pull a library or collection with its PDFs and BibTeX",
    targetLabel: "Collection",
    brand: "zotero",
  },
];

const KB = 1024;
const MB = KB * KB;
const empty = (): ProjectKnowledge => ({
  instructions: "",
  files: [],
  connections: connectionCatalog.map((entry) => ({
    id: entry.id,
    connected: false,
  })),
  servers: [],
  memory: [],
  members: [],
  settings: {
    model: "axya-r1",
    citationStyle: "apa",
    retrieval: "all",
    inheritContext: true,
    visibility: "members",
  },
});

export type ProjectQuota = ProjectDto["quota"];
/* loading until the first answer; missing when the backend has no such project or the reader cannot see it (the page shows the general 404). */
export type ProjectReadStatus = "loading" | "ready" | "error" | "missing";
export type ProjectRecord = {
  status: ProjectReadStatus;
  error: string | null;
  /* A re-read with the project already shown (after a refused write): the page keeps it, dimmed. */
  refreshing: boolean;
  knowledge: ProjectKnowledge;
  quota: ProjectQuota | null;
  /* The reader's role, which decides what the routes accept; null when it is not known. */
  role: ProjectDto["role"];
  /* The project's chats from every member, newest first, and how many there are. */
  chats: AxyaChat[];
  chatTotal: number;
  /* The project as its page read it, for a project the rail does not list yet. */
  project: AxyaProject | null;
  /* A learning path's steps, when the project is one, and how many messages each chat holds (a step is started once its chat has any). */
  path: ProjectDto["path"];
  chatMessages: Record<string, number>;
};

const loadingRecord: ProjectRecord = { status: "loading", error: null, refreshing: false, knowledge: empty(), quota: null, role: null, chats: [], chatTotal: 0, project: null, path: null, chatMessages: {} };

function knowledgeOf(dto: ProjectDto): ProjectKnowledge {
  const me = axyaMe();
  const owner: Member[] =
    dto.owner && !dto.members.some((member) => member.person.id === dto.ownerId)
      ? [{ memberId: null, userId: dto.ownerId, name: dto.owner.name, username: dto.owner.username, initials: dto.owner.initials, avatarUrl: dto.ownerId === me?.id ? me.avatarUrl : null, role: "owner", status: "active" }]
      : [];
  return {
    ...empty(),
    connections: empty().connections.map((entry) => (entry.id === "github" && dto.githubRepoUrl ? { ...entry, connected: true, target: dto.githubRepoUrl.replace(/^https:\/\/github\.com\//, "") } : entry)),
    instructions: dto.instructions,
    members: [
      ...owner,
      ...dto.members.map((member): Member => ({ memberId: member.id, userId: member.person.id, name: member.person.name, username: member.person.username, initials: member.person.initials, avatarUrl: member.avatarUrl, role: member.person.id === dto.ownerId ? "owner" : member.role, status: member.status })),
    ],
  };
}

const records = new Map<string, ProjectRecord>();
const requested = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const notify = () => {
  version += 1;
  listeners.forEach((listener) => listener());
};
const recordOf = (id: string) => records.get(id) ?? loadingRecord;
function setRecord(id: string, patch: Partial<ProjectRecord>) {
  records.set(id, { ...recordOf(id), ...patch });
  notify();
}

/* Reads a project with its members and chats; a project already shown stays while the re-read runs. */
async function readProject(id: string) {
  const shown = recordOf(id).status === "ready";
  if (shown) setRecord(id, { refreshing: true });
  try {
    const dto = await findProject(id, axyaMe()?.person ?? null);
    if (!dto) {
      setRecord(id, { status: "missing", error: null, refreshing: false });
      return;
    }
    const chats: AxyaChat[] = dto.chats
      .map((chat) => ({ id: chat.id, label: chat.title, createdAt: chat.createdAt, updatedAt: chat.createdAt, projectId: id }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const project: AxyaProject = { id: dto.id, title: dto.title, description: dto.description ?? undefined, createdAt: dto.createdAt, updatedAt: dto.updatedAt, chats: chats.length, papers: 0, role: dto.role, ownerId: dto.ownerId };
    setRecord(id, { status: "ready", error: null, refreshing: false, knowledge: knowledgeOf(dto), quota: dto.quota, role: dto.role, chats, chatTotal: chats.length, project, path: dto.path, chatMessages: dto.chatMessages });
  } catch (error) {
    setRecord(id, { status: shown ? "ready" : "error", error: failureSentence(error, "Could not read the project."), refreshing: false });
    if (shown) toast({ title: "Could not refresh the project", description: failureSentence(error), tone: "failure" });
  }
}

/* The project's record, read from the backend the first time a page shows it this session. */
export function useProjectRecord(id: string): ProjectRecord {
  useEffect(() => {
    if (!id || requested.has(id)) return;
    requested.add(id);
    void readProject(id);
  }, [id]);
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => version,
    () => 0,
  );
  return recordOf(id);
}

/* Reads the project again (the loading look returns while it runs when nothing was shown). */
export function retryProject(id: string) {
  requested.add(id);
  if (recordOf(id).status !== "ready") setRecord(id, { status: "loading", error: null });
  return readProject(id);
}

/* A change to a project: shown at once, then sent; a refusal puts the record back, says what failed with the server's sentence, and reads the project again. */
function change<T>(id: string, what: string, local: (current: ProjectKnowledge) => Partial<ProjectKnowledge>, send: () => Promise<T>) {
  const before = recordOf(id).knowledge;
  setRecord(id, { knowledge: { ...before, ...local(before) } });
  send().then(undefined, (error: unknown) => {
    setRecord(id, { knowledge: before });
    toast({ title: `Could not ${what}`, description: failureSentence(error, "The change was not saved."), tone: "failure" });
    void readProject(id);
  });
}

export function setProjectInstructions(id: string, instructions: string) {
  change(id, "save the instructions", () => ({ instructions }), () => updateProject(id, { instructions }, axyaMe()?.person ?? null));
}

/* A member's role (owner and admins, never above their own); the route refuses what the reader may not do. */
export function setProjectMemberRoleOf(id: string, memberId: string, role: MemberRole) {
  change(id, "change the role", (current) => ({ members: current.members.map((member) => (member.memberId === memberId ? { ...member, role } : member)) }), () => setProjectMemberRole(memberId, role));
}
/* Removes a member (the owner may remove anyone; anyone may remove themself). */
export function removeProjectMemberOf(id: string, memberId: string, name: string) {
  change(id, `remove ${name}`, (current) => ({ members: current.members.filter((member) => member.memberId !== memberId) }), () => removeProjectMember(memberId));
}
/* Sends invitations by email (mail goes out in production); resolves with the line the dialog shows. */
export async function inviteToProject(id: string, emails: string[], role: MemberRole): Promise<string> {
  const results = await Promise.allSettled(emails.map((email) => inviteProjectMember(id, email, role)));
  const failed = results.flatMap((result, index) => (result.status === "rejected" ? [`${emails[index]}: ${failureSentence(result.reason)}`] : []));
  const sent = results.length - failed.length;
  if (failed.length === 0) return `Invitation sent to ${sent} ${sent === 1 ? "address" : "addresses"}.`;
  return `${sent > 0 ? `Sent ${sent}. ` : ""}Not sent: ${failed.join(" ")}`;
}

export function formatBytes(bytes: number) {
  if (bytes >= MB * 1024) return `${(bytes / (MB * 1024)).toFixed(1)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${Math.round(bytes / KB)} KB`;
}
