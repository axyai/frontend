"use client";

import { demoProjects, demoRecent } from "@/data/axya-demo";
import { createContext, createElement, useContext, useEffect, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import type { ChatSummaryDto, ProjectSummaryDto } from "@/lib/dto/axya";
import { createChat, createProject, listChats, listProjects, updateChat, updateProject } from "@/lib/axya/AxyaApi";
import { starRow, trashChatRow, trashProjectRow, unstarRow } from "@/lib/api/trash";
import { movedManyToTrashToast, movedToTrashToast, onAxyaRestored } from "@/lib/axya/Trash";
import { axyaMe, onAxyaMe } from "@/lib/axya/Me";
import { failureSentence } from "@razzui/ui/lib/failure";
import { openEntry } from "@/lib/navigation";

/* The Axya account's chats and projects, which every Axya page and the shell's rail share. Two stores behind one interface. Inside the signed-in app (AxyaLiveProvider, mounted by app/(user)/layout.tsx) it is the live store: on first use it reads every project and every chat from the backend (the routes do not page), and every write shows at once, is sent, and on refusal is put back with a failure toast carrying the server's own sentence and a re-read. Anywhere else (the website's hero, which mounts the chat page as a still demo) it is the sample store: a few labelled sample rows, never sent anywhere. Deleting a chat or a project (its owner only) moves it to the trash, with an Undo in the toast; the trash page (TrashPage.tsx) has its own store (lib/axya/Trash.ts), so `trash` stays empty in the live store. Stars are the reader's own and kept on the server. Times are ISO strings, rendered through RelativeTime. */

export type AxyaChat = {
  id: string;
  label: string;
  /* When the chat began and when it was last active, as ISO strings. */
  createdAt?: string;
  updatedAt?: string;
  lastMessage?: string;
  archived?: boolean;
  projectId?: string;
  /* An optional emoji shown beside the name; the backend does not store one yet. */
  icon?: string;
  model?: string;
  /* The chat's owner, the only person who may delete it. */
  ownerId?: string | null;
  /* The reader's own star. */
  starred?: boolean;
  /* What the chat holds (papers, panels by kind, recordings), for the list rows' glyphs. */
  artifacts?: import("@/lib/api/chats").ChatArtifacts;
};
export type AxyaProject = {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  /* Null where the backend does not say how many. */
  chats: number | null;
  papers: number;
  starred?: boolean;
  /* The reader's role; null for a project they are a member of, whose role only its page reads. */
  role?: "owner" | "admin" | "editor" | "viewer" | null;
  ownerId?: string;
};
/* A chat or project in the trash, which only the sample store holds: the backend has no trash yet. */
export type AxyaTrashed = {
  id: string;
  deletedAt: string;
  daysLeft: number;
  item: { kind: "chat"; chat: AxyaChat } | { kind: "project"; project: AxyaProject };
};
export type AxyaSidebarStatus = "loading" | "ready" | "error";

type SidebarState = {
  chats: AxyaChat[];
  selectedChatId: string;
  selectedProjectId: string;
  projects: AxyaProject[];
  trash: AxyaTrashed[];
  auth: { control: boolean; signedIn: boolean } | null;
  status: AxyaSidebarStatus;
  error: string | null;
  refreshing: boolean;
  chatTotal: number;
  archivedTotal: number;
  /* Always null: the chats route returns every chat at once. */
  nextOffset: number | null;
  revision: number;
  /* Whether this is the signed-in app's store, which reads and writes the backend. */
  live: boolean;
};

/* ---------- The sample store (the website's demo) ---------- */

const SAMPLE_NOW = Date.parse("2026-10-17T12:00:00Z");
const before = (days: number, hours = 0) => new Date(SAMPLE_NOW - (days * 24 + hours) * 3_600_000).toISOString();
/* The sample session's rows are the website's demo (data/axya-demo.ts), so the hero's window, which mounts the real shell on this store, lists the same projects and chats its scene talks about. The ids stay the sample ids every other demo maps (lib/sample/ids.ts). */
const sampleChats: AxyaChat[] = [
  { id: "c1", projectId: "spectral", label: demoRecent[0].label, createdAt: "2026-03-02T09:30:00.000Z", updatedAt: before(0, 2) },
  { id: "c2", projectId: "spectral", label: demoRecent[1].label, createdAt: "2026-02-18T14:05:00.000Z", updatedAt: before(1, 3) },
  { id: "c3", projectId: "clustering", label: demoRecent[2].label, updatedAt: before(4, 1) },
  { id: "c4", projectId: "lean", label: demoRecent[3].label, updatedAt: before(14) },
];
const sampleProjects: AxyaProject[] = [
  { id: "spectral", title: demoProjects[0].label, createdAt: "2026-03-04T00:00:00.000Z", updatedAt: before(0, 2), chats: 2, papers: 12, role: "owner" },
  { id: "clustering", title: demoProjects[1].label, createdAt: "2026-02-11T00:00:00.000Z", updatedAt: before(1), chats: 1, papers: 4, role: "owner" },
  { id: "lean", title: demoProjects[2].label, createdAt: "2026-01-19T00:00:00.000Z", updatedAt: before(4), chats: 1, papers: 0, role: "owner" },
];

const base = { trash: [], auth: null, error: null, refreshing: false, nextOffset: null, revision: 0, archivedTotal: 0 } as const;
const sampleInitial: SidebarState = { ...base, trash: [], chats: sampleChats, projects: sampleProjects, selectedChatId: "c1", selectedProjectId: "spectral", status: "ready", chatTotal: sampleChats.length, live: false };
const liveInitial: SidebarState = { ...base, trash: [], chats: [], projects: [], selectedChatId: "", selectedProjectId: "", status: "loading", chatTotal: 0, live: true };

type Store = { state: SidebarState; initial: SidebarState; listeners: Set<() => void> };
const makeStore = (initial: SidebarState): Store => ({ state: initial, initial, listeners: new Set() });
const sample = makeStore(sampleInitial);
const live = makeStore(liveInitial);

/* How many live providers are mounted: while any is, the module's writes go to the live store. */
let liveMounts = 0;
const current = () => (liveMounts > 0 ? live : sample);
const isLive = () => liveMounts > 0;

function update(patch: Partial<SidebarState>, store: Store = current()) {
  store.state = { ...store.state, ...patch };
  store.listeners.forEach((listener) => listener());
}
const state = () => current().state;

const AxyaLiveContext = createContext(false);

/* The signed-in app's data: everything under it reads and writes the backend. */
export function AxyaLiveProvider({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    liveMounts += 1;
    return () => {
      liveMounts -= 1;
    };
  }, []);
  return createElement(AxyaLiveContext.Provider, { value: true }, children);
}

/* ---------- Rows into records ---------- */

function chatOf(row: ChatSummaryDto): AxyaChat {
  return {
    id: row.id,
    label: row.title,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    archived: row.archived || undefined,
    projectId: row.project?.id,
    model: row.model,
    ownerId: row.ownerId,
    starred: row.starred || undefined,
    artifacts: row.artifacts,
  };
}
function projectOf(row: ProjectSummaryDto): AxyaProject {
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    chats: row.chatCount,
    papers: row.paperCount,
    role: row.role,
    ownerId: row.ownerId,
    starred: row.starred || undefined,
  };
}
export const axyaChatOf = chatOf;

/* The project rows name their owner by id only, so which ones are the reader's is settled once the reader is known, whichever arrives first. */
function withOwnRole(project: AxyaProject): AxyaProject {
  const me = axyaMe();
  return me && project.ownerId === me.id ? { ...project, role: "owner" } : project;
}
onAxyaMe(() => {
  if (live.state.projects.length > 0) update({ projects: live.state.projects.map(withOwnRole) }, live);
});

const byActivity = (a: { updatedAt?: string }, b: { updatedAt?: string }) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "");

/* ---------- Reading ---------- */

let started = false;
let loaded = false;

function read(): Promise<void> {
  const store = live;
  if (store.state.status === "ready") update({ refreshing: true }, store);
  return Promise.all([listProjects(axyaMe()?.person ?? null), listChats({ withArchived: true })]).then(
    ([projects, chats]) => {
      loaded = true;
      const records = chats.items.map(chatOf).sort(byActivity);
      update(
        {
          projects: projects.items.map(projectOf).map(withOwnRole),
          chats: records,
          chatTotal: records.length,
          archivedTotal: records.filter((chat) => chat.archived).length,
          status: "ready",
          error: null,
          refreshing: false,
          revision: store.state.revision + 1,
        },
        store,
      );
    },
    (error: unknown) => {
      update(loaded ? { refreshing: false, revision: store.state.revision + 1 } : { status: "error", error: failureSentence(error, "Could not read your chats and projects."), refreshing: false, revision: store.state.revision + 1 }, store);
      if (loaded) toast({ title: "Could not refresh your chats and projects", description: failureSentence(error), tone: "failure" });
    },
  );
}

/* Reads everything again: after a failed first read the loading look returns; with rows shown they stay, dimmed by the page. */
export function retryAxyaSidebar() {
  started = true;
  update(loaded ? { status: "ready", error: null, refreshing: true } : { status: "loading", error: null }, live);
  return read();
}

/* Every chat arrives in the first read; nothing more to load. */
export async function loadMoreAxyaChats(): Promise<AxyaChat[]> {
  return [];
}

export function useAxyaSidebarState() {
  const inLive = useContext(AxyaLiveContext);
  const store = inLive ? live : sample;
  useEffect(() => {
    if (inLive && !started) {
      started = true;
      void read();
    }
  }, [inLive]);
  return useSyncExternalStore(
    (listener) => {
      store.listeners.add(listener);
      return () => {
        store.listeners.delete(listener);
      };
    },
    () => store.state,
    () => store.initial,
  );
}

/* Reads the lists again in the background, after something elsewhere changed them (a restore from the trash). */
export function refreshAxyaLists() {
  if (isLive() && started) void read();
}
onAxyaRestored((result) => {
  if (result.kind === "chat" || result.kind === "project") refreshAxyaLists();
});

/* Forgets the live rows, as signing out does. */
export function resetAxyaSidebar() {
  started = false;
  loaded = false;
  update(liveInitial, live);
}

/* ---------- Writing ---------- */

/* Sends a write in the background; a refusal runs `undo`, says what failed with the server's sentence, and reads the lists again. Outside the live store nothing is sent. */
function commit<T>(change: string, send: () => Promise<T>, undo: () => void, done?: (value: T) => void) {
  if (!isLive()) return;
  send().then(done, (error: unknown) => {
    undo();
    toast({ title: `Could not ${change}`, description: failureSentence(error, "The change was not saved."), tone: "failure" });
    void read();
  });
}

function patchChat(id: string, patch: Partial<AxyaChat>) {
  update({ chats: state().chats.map((chat) => (chat.id === id ? { ...chat, ...patch } : chat)) });
}
function patchProject(id: string, patch: Partial<AxyaProject>) {
  update({ projects: state().projects.map((project) => (project.id === id ? { ...project, ...patch } : project)) });
}

export function syncAxyaAuthControl(control: boolean) {
  if (state().auth?.control !== control) update({ auth: { control, signedIn: control } });
}
export function setAxyaSignedIn(control: boolean, signedIn: boolean) {
  update({ auth: { control, signedIn } });
}
export function selectAxyaChat(id: string) {
  if (state().chats.some((chat) => chat.id === id)) update({ selectedChatId: id });
}
export function selectAxyaProject(id: string) {
  if (state().projects.some((project) => project.id === id)) update({ selectedProjectId: id });
}

/* Starts a chat on the backend and resolves with its record once the row exists (the new-chat page then opens it); rejects with the server's sentence. In the sample store it is local. */
export async function startAxyaChat(title: string, projectId?: string): Promise<AxyaChat> {
  if (!isLive()) {
    const now = new Date().toISOString();
    const chat: AxyaChat = { id: `new-${Date.now()}`, label: title, projectId, createdAt: now, updatedAt: now };
    update({ chats: [chat, ...state().chats] });
    return chat;
  }
  const chat = chatOf(await createChat({ title, projectId }));
  update({ chats: [chat, ...state().chats.filter((entry) => entry.id !== chat.id)], chatTotal: state().chatTotal + 1 });
  if (projectId) patchProject(projectId, { updatedAt: chat.updatedAt });
  return chat;
}

/* A chat the open page has read that the list does not hold (a project chat the reader is not a participant in) stays out of the rail; one it does hold takes the page's newer title. */
export function noteAxyaChatActivity(id: string, at = new Date().toISOString()) {
  const chat = state().chats.find((entry) => entry.id === id);
  if (!chat) return;
  update({ chats: state().chats.map((entry) => (entry.id === id ? { ...entry, updatedAt: at } : entry)).sort(byActivity) });
}

/* A chat's title, archive state, or project; shown at once and sent. The icon and a chat's own model have no backend. */
export function updateAxyaChat(id: string, patch: Partial<AxyaChat>) {
  const previous = state().chats.find((chat) => chat.id === id);
  const body: Parameters<typeof updateChat>[1] = {};
  if (patch.label !== undefined) body.title = patch.label;
  if (patch.archived !== undefined) body.archived = patch.archived;
  if ("projectId" in patch) body.projectId = patch.projectId ?? null;
  if (Object.keys(body).length === 0) return;
  patchChat(id, { ...patch, archived: patch.archived === undefined ? previous?.archived : patch.archived || undefined });
  const archivedDelta = patch.archived === undefined || !previous || !!previous.archived === patch.archived ? 0 : patch.archived ? 1 : -1;
  if (archivedDelta) update({ archivedTotal: state().archivedTotal + archivedDelta });
  const change = patch.label !== undefined ? "rename the chat" : patch.archived !== undefined ? (patch.archived ? "archive the chat" : "unarchive the chat") : "move the chat";
  commit(
    change,
    () => updateChat(id, body),
    () => {
      if (previous) patchChat(id, previous);
      if (archivedDelta) update({ archivedTotal: state().archivedTotal - archivedDelta });
    },
  );
}
/* A rename made elsewhere (someone else in a shared chat), shown here without sending anything. */
export function noteAxyaChatRenamed(id: string, label: string) {
  patchChat(id, { label });
}
export function renameAxyaChat(id: string, label: string) {
  updateAxyaChat(id, { label });
}

/* Moves a chat to the trash (only its owner may): it leaves the lists at once, the toast's Undo brings it back, and a refusal puts it back with the server's sentence. `title` names it when the lists do not hold it (a project chat the reader is not in). */
export function trashAxyaChat(id: string, title?: string) {
  const list = state().chats;
  const record = list.find((entry) => entry.id === id);
  const index = list.findIndex((entry) => entry.id === id);
  const chats = list.filter((entry) => entry.id !== id);
  update({ chats, chatTotal: Math.max(0, state().chatTotal - (record ? 1 : 0)), archivedTotal: Math.max(0, state().archivedTotal - (record?.archived ? 1 : 0)) });
  commit(
    "move the chat to the trash",
    () => trashChatRow(id),
    () => {
      if (!record) return;
      const restored = [...state().chats];
      restored.splice(Math.min(index, restored.length), 0, record);
      update({ chats: restored, chatTotal: state().chatTotal + 1, archivedTotal: state().archivedTotal + (record.archived ? 1 : 0) });
    },
    () => movedToTrashToast({ kind: "chat", id, title: record?.label ?? title ?? "" }),
  );
}
/* Several chats at once (the chats page's selection): one toast and one Undo; any the server refused come back with its sentence. */
export function trashAxyaChats(ids: string[]) {
  if (!isLive() || ids.length === 0) return;
  const before = state().chats;
  const gone = new Set(ids);
  const leaving = before.filter((chat) => gone.has(chat.id));
  update({ chats: before.filter((chat) => !gone.has(chat.id)), chatTotal: Math.max(0, state().chatTotal - leaving.length), archivedTotal: Math.max(0, state().archivedTotal - leaving.filter((chat) => chat.archived).length) });
  void Promise.allSettled(ids.map((id) => trashChatRow(id))).then((results) => {
    const moved = ids.filter((_, index) => results[index].status === "fulfilled");
    const refused = results.find((result) => result.status === "rejected") as PromiseRejectedResult | undefined;
    if (refused) {
      toast({ title: moved.length ? `Could not move ${ids.length - moved.length} of the chats` : "Could not move the chats to the trash", description: failureSentence(refused.reason, "The change was not saved."), tone: "failure" });
      void read();
    }
    movedManyToTrashToast(moved.map((id) => ({ kind: "chat" as const, id })));
  });
}

/* The older name, kept for pages that still call it: deleting a chat is moving it to the trash. */
export const deleteAxyaChat = trashAxyaChat;

/* Stars or unstars a chat for the reader alone: shown at once, put back with the server's sentence when refused. */
export function setAxyaChatStarred(id: string, starred: boolean) {
  const previous = state().chats.find((chat) => chat.id === id)?.starred;
  patchChat(id, { starred: starred || undefined });
  commit(
    starred ? "star the chat" : "unstar the chat",
    () => (starred ? starRow("chat", id) : unstarRow("chat", id)),
    () => patchChat(id, { starred: previous }),
  );
}

/* Whether the reader may delete a chat: only its owner may. */
export function canDeleteAxyaChat(chat: Pick<AxyaChat, "ownerId"> | undefined) {
  if (!isLive()) return true;
  const me = axyaMe();
  return !!chat && !!me && chat.ownerId === me.id;
}

/* Stars or unstars a project for the reader alone, whatever their role. */
export function setAxyaProjectStarred(id: string, starred: boolean) {
  const previous = state().projects.find((project) => project.id === id)?.starred;
  patchProject(id, { starred: starred || undefined });
  commit(
    starred ? "star the project" : "unstar the project",
    () => (starred ? starRow("project", id) : unstarRow("project", id)),
    () => patchProject(id, { starred: previous }),
  );
}

/* A project's title or description; shown at once and sent; the route refuses what the reader's role does not allow. A star goes through setAxyaProjectStarred. */
export function updateAxyaProject(id: string, patch: Partial<AxyaProject>) {
  if (patch.starred !== undefined && isLive()) {
    setAxyaProjectStarred(id, patch.starred);
    const { starred: _starred, ...rest } = patch;
    if (Object.keys(rest).length === 0) return;
    patch = rest;
  }
  const previous = state().projects.find((project) => project.id === id);
  const body: { title?: string; description?: string | null } = {};
  if (patch.title !== undefined) body.title = patch.title;
  if ("description" in patch) body.description = patch.description ?? null;
  if (Object.keys(body).length === 0) return;
  patchProject(id, patch);
  commit(
    patch.title !== undefined ? "rename the project" : "change the project",
    () => updateProject(id, body, axyaMe()?.person ?? null),
    () => previous && patchProject(id, previous),
    (row) => patchProject(id, { updatedAt: row.updatedAt }),
  );
}

/* Creates a project and resolves with its record once the backend has it; rejects with the server's sentence, so the dialog that asked can say why. */
export async function createAxyaProject(title: string, description?: string): Promise<AxyaProject> {
  if (!isLive()) {
    const now = new Date().toISOString();
    const project: AxyaProject = { id: `project-new-${Date.now()}`, title, description, createdAt: now, updatedAt: now, chats: 0, papers: 0, role: "owner" };
    update({ projects: [project, ...state().projects] });
    return project;
  }
  const project = { ...projectOf(await createProject({ title, description }, axyaMe()?.person ?? null)), chats: 0 };
  update({ projects: [project, ...state().projects.filter((entry) => entry.id !== project.id)] });
  return project;
}

/* Moves a project and its chats to the trash (owner only): they leave the lists at once, the toast's Undo brings them back, and a refusal puts them back with the server's sentence. */
export function trashAxyaProject(id: string, title?: string) {
  const list = state().projects;
  const project = list.find((entry) => entry.id === id);
  if (!project) {
    commit("move the project to the trash", () => trashProjectRow(id), () => undefined, () => movedToTrashToast({ kind: "project", id, title: title ?? "" }));
    return;
  }
  const index = list.indexOf(project);
  const chats = state().chats;
  update({ projects: list.filter((entry) => entry.id !== id), chats: chats.filter((chat) => chat.projectId !== id) });
  commit(
    "move the project to the trash",
    () => trashProjectRow(id),
    () => {
      const projects = [...state().projects];
      projects.splice(Math.min(index, projects.length), 0, project);
      update({ projects, chats });
    },
    () => movedToTrashToast({ kind: "project", id, title: project.title }),
  );
}

export function canDeleteAxyaProject(project: Pick<AxyaProject, "role"> | undefined) {
  if (!isLive()) return true;
  return project?.role === "owner";
}

export type AxyaDestination = "new" | "chats" | "chat" | "projects" | "project" | "graph" | "trash";
export function navigateAxya(destination: AxyaDestination, rest?: string) {
  openEntry(`axya-${destination}`, rest);
}
