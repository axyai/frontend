/* The shapes Axya's pages read and write: chats, messages and their sources, projects and what they hold, documents, annotations, usage, and trash. lib/axya/AxyaApi.ts maps the backend's snake_case rows into these; a field the backend does not have yet is its honest empty value (null, false, [], 0), never an invented one. */
import type { LearningPath } from "@/lib/api/projects";
import type { Person, Page } from "@/lib/dto/common";

export type Role = "owner" | "admin" | "editor" | "viewer";
export type KnowledgeKind = "pdf" | "tex" | "bib" | "csv" | "ipynb" | "md";
export type KnowledgeStatus = "indexed" | "indexing" | "failed";
export type KnowledgeSource = "upload" | "drive" | "github" | "zotero" | "overleaf" | "arxiv";
export type ServerStatus = "connected" | "error" | "off";
/* A file in a project's knowledge. `included` off means the assistant does not retrieve from it, without removing it. */
type KnowledgeFileRow = { id: string; projectId: string; name: string; kind: KnowledgeKind; sizeBytes: number; status: KnowledgeStatus; pages: number | null; arxiv: string | null; source: KnowledgeSource; included: boolean; addedAt: Date };
/* A highlight's rectangles are in percentages of the page, so they survive zoom. */
export type HighlightRect = { x: number; y: number; width: number; height: number };
type McpServerRow = { id: string; projectId: string; name: string; url: string; tools: number; status: ServerStatus; description: string | null; catalogId: string | null };

/* A source a reply cited, or a passage a question quoted: its PDF (null once deleted), page, snippet, and its offsets in the server's text of the page, so the reader can mark it exactly. */
export type SourceDto = { kind: "source"; id: string; label: string; fileName: string; page: number | null; snippet: string; score: number | null; knowledgeFileId: string | null; pdfId: string | null; start: number | null; end: number | null; quote: boolean; highlightId: string | null; /* For a moment of a recording: the recording and its start and end in milliseconds. */ recordingId?: string | null; startMs?: number | null; endMs?: number | null; /* For lines of a linked file: the file and the lines. */ fileId?: string | null; lineStart?: number | null; lineEnd?: number | null };

export type MessageDto = {
  id: string;
  /* The images sent with a question. */
  images: { id: string; type: string; url: string }[];
  role: "user" | "assistant";
  content: string;
  reasoning: string | null;
  reasoningSeconds: number | null;
  model: string | null;
  promptTokens: number;
  completionTokens: number;
  feedback: "up" | "down" | null;
  createdAt: string;
  sources: SourceDto[];
  /* The panels a question carried: each at the version asked about, with the part selected when one was. */
  panels?: { id: string; title: string; type: string; versionNumber: number; selection: string | null; deleted: boolean }[];
  /* A reply's question; regenerated replies share it. Null for questions. */
  parentId: string | null;
  /* complete, or a reply that stopped (the reader stopped it) or failed part way. */
  status: "complete" | "stopped" | "failed";
  provider: string | null;
  /* Who sent a question; null for replies and for rows whose author is gone. */
  author: Person | null;
  /* A question whose reply was deleted. */
  replyDeleted?: boolean;
};

export type ChatSummaryDto = {
  id: string;
  title: string;
  /* Learning mode, kept for the chat; left out where it is not known. */
  learn?: boolean;
  icon: string | null;
  model: string;
  archived: boolean;
  /* The reader's own star, kept on the server. */
  starred: boolean;
  trashedAt: string | null;
  daysLeft: number | null;
  project: { id: string; title: string; icon: string | null } | null;
  messageCount: number;
  lastMessage: string | null;
  createdAt: string;
  updatedAt: string;
  /* The chat's owner, the only person who may delete it. */
  ownerId: string | null;
  /* What the chat holds: papers, panels by kind, recordings (from the list route). */
  artifacts?: import("@/lib/api/chats").ChatArtifacts;
};

export type ChatDto = ChatSummaryDto & { messages: MessageDto[]; hasEarlier: boolean };

export type ChatUsageDto = { userMessages: number; assistantMessages: number; sourcedReplies: number; promptTokens: number; completionTokens: number; createdAt: string; lastActiveAt: string; model: string };

export type KnowledgeFileDto = Omit<KnowledgeFileRow, "addedAt"> & { addedAt: string };

export type ProjectSummaryDto = {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  starred: boolean;
  /* The reader's role; null on the list for a project they are a member of, whose role only the project's page reads. */
  role: Role | null;
  /* Null when the owner is someone else: the project rows carry only their id. */
  owner: Person | null;
  ownerId: string;
  memberCount: number;
  /* Null where the backend does not say (the project list). */
  chatCount: number | null;
  paperCount: number;
  fileCount: number;
  storageBytes: number;
  trashedAt: string | null;
  daysLeft: number | null;
  createdAt: string;
  updatedAt: string;
};

export type ProjectDto = ProjectSummaryDto & {
  instructions: string;
  settings: { model: string; citationStyle: "apa" | "bibtex" | "plain"; retrieval: "all" | "included"; inheritContext: boolean; visibility: "private" | "members" | "link" };
  members: { id: string; person: Person; avatarUrl: string | null; role: Role; status: string; joinedAt: string }[];
  chats: { id: string; title: string; createdAt: string }[];
  files: KnowledgeFileDto[];
  connections: { provider: string; target: string; files: number; syncedAt: string }[];
  servers: McpServerRow[];
  memory: { id: string; text: string; createdAt: string }[];
  quota: { storage: [number, number]; files: [number, number]; chats: [number, number]; servers: [number, number]; instructions: [number, number] };
  /* What the backend stores per project beyond the shapes above, kept so a page can say what is connected. */
  githubRepoUrl: string | null;
  /* A learning path's steps, when the project is one (ai/learn/paths.service.ts on the backend). */
  path: LearningPath | null;
  /* How many messages each chat holds, by chat id: a path's step counts as started once its chat has any. */
  chatMessages: Record<string, number>;
};

export type ProjectPatch = Partial<{
  title: string;
  description: string | null;
  icon: string | null;
  instructions: string;
  starred: boolean;
  model: string;
  citationStyle: "apa" | "bibtex" | "plain";
  retrieval: "all" | "included";
  inheritContext: boolean;
  visibility: "private" | "members" | "link";
  trashed: boolean;
}>;

export type DocumentDto = { id: string; fileName: string; title: string; pages: number; project: { id: string; title: string } | null; annotationCount: number; createdAt: string };

export type AnnotationDto = { id: string; page: number; text: string; rects: HighlightRect[] | null; tone: string; note: string | null; isComment: boolean; author: Person; createdAt: string; editedAt: string | null };

export type UsageDto = {
  days: { date: string; messages: number; promptTokens: number; completionTokens: number; files: number; audioMinutes: number }[];
  totals: { messages: number; promptTokens: number; completionTokens: number; files: number; audioMinutes: number };
  month: { messages: number; limit: number | null; plan: string };
};

export type TrashItemDto = { kind: "chat" | "project"; id: string; title: string; trashedAt: string; daysLeft: number; chatCount?: number };
