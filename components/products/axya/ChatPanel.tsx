"use client";

import {
  Fragment,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowUp, CircleAlert, Globe, Layers, ListPlus, Pencil, Plus, RotateCw, Square, Telescope, Trash2, X } from "@razzui/ui/icons";
import {
  AttachButton,
  AttachmentDropOverlay,
  AttachmentList,
  ComposerAttachments,
  releaseAttachments,
  useAttachments,
  type AttachmentLimits,
  type AttachmentsState,
  type ChatAttachment,
} from "@razzui/ui/chat/Attachments";
import {
  ApprovalRequest,
  type ApprovalDecision,
  type ApprovalKind,
} from "@razzui/ui/chat/ApprovalRequest";
import { useRouter } from "next/navigation";
import { BranchPicker, BranchView } from "@razzui/ui/chat/BranchPicker";
import { Checkpoint } from "@razzui/ui/chat/Checkpoint";
import {
  ClarifyingQuestions,
  clarifyingAnswerText,
  type ClarifyingAnswers,
  type ClarifyingQuestion,
} from "@razzui/ui/chat/ClarifyingQuestions";
import { ContextMeter, type ContextPart } from "@razzui/ui/chat/ContextMeter";
import { ConversationMap, type ConversationMapTurn } from "@razzui/ui/chat/ConversationMap";
import type { FeedbackDraft, FeedbackReason } from "@razzui/ui/chat/FeedbackPopover";
import { DayMarker, SystemMarker } from "@razzui/ui/chat/MessageMarker";
import { Alert } from "@razzui/ui/feedback/Alert";
import { toast } from "@razzui/ui/feedback/Toast";
import { dayKey } from "@razzui/ui/data-display/Timeline";
import {
  MessageRow,
  MessageScroller,
  MessageScrollerProvider,
  useMessageScroller,
  type MessageScrollerOpen,
} from "@razzui/ui/chat/MessageScroller";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { GhostAcceptBar, GhostMirror, typeIntoTextarea, useGhostCompletion, type GhostSuggest } from "@razzui/ui/content/GhostCompletion";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageMarkdown,
  Reasoning,
  ReplyActions,
  Source,
  Sources,
  Suggestion,
  Suggestions,
  ToolCall,
  type ReplyFeedback,
  type ToolState,
} from "@razzui/ui/chat/Conversation";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import {
  ReferencesDialog,
  type ReferenceSource,
} from "@razzui/ui/content/References";
import { TypingIndicator } from "@razzui/ui/people/Presence";
import { PersonLink, type Profile } from "@/components/people/ProfileHoverCard";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Badge } from "@razzui/ui/feedback/Badge";
import { ArtifactView } from "@/components/products/axya/Artifacts";
import type { ArtifactData } from "@/lib/axya/Artifacts";
import {
  PdfReferenceInline,
  splitPdfReferences,
} from "@/components/products/axya/PdfReference";
import { ModelPicker } from "@/components/products/axya/ModelPicker";
import { DictationButton, DictationMeter } from "@/components/products/axya/dictation/Dictation";
import { useDictatedSend, useDictation } from "@/components/products/axya/dictation/useDictation";
import { ContextChip, ContextChipList } from "@/components/products/axya/ContextChip";
import { replyFences, replyMarks } from "@/components/products/axya/ReplyArtifacts";
import { plainAnswer, withoutFusionBlock } from "@/lib/axya/fusion/FusionFormat";
import { plainStored, withoutStoredBlocks } from "@/lib/axya/research/StoredBlocks";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { TextShimmer } from "@razzui/ui/motion/TextShimmer";
import { applyThreadChange, type ThreadFeed } from "@/lib/axya/live/ThreadFeed";
import {
  CommandChip,
  OptionBar,
  SlashMenu,
  commandText,
  detectSlash,
  slashOptionId,
  useCommandValidation,
  validateCommand,
  type ActiveCommand,
  type SlashCommand,
  type SlashMatch,
} from "@/components/products/axya/SlashCommands";
import { useMentionMarks, useMentionMenu } from "@/components/products/axya/Mentions";
import { useShowMessage } from "@/components/products/axya/ShowMessage";
import {
  activeIds,
  activePath,
  addSibling,
  append,
  fork,
  fromLinear,
  lastActiveId,
  prepend,
  removeLeaf,
  restore,
  select,
  siblingsOf,
  slotOf,
  updateMessage,
  versionsOf,
  type MessageTree,
} from "@/lib/axya/MessageTree";
import { modelById } from "@/lib/axya/Models";
import {
  addContextItem,
  removeContextItem,
  takeContextItems,
  useContextItems,
  type ContextItem,
} from "@/lib/axya/ContextItems";
import { newClientMessageId } from "@/lib/api/stream";
import { cn } from "@razzui/ui/lib/utils";

/* The composer, its input, its toolbar, and its mode switch, which the hero demo, the greeting, and the library's chat examples draw too. Built as TeXeR's assistant composer is: one recessed field (the control surface, its stroke taking the focus color with a halo) on the tray radius with 4px inside it, the text at the default size growing from one line, and one row of tools under it. */
/* The composer is a tray-tier container: padded at the tray tier so the send button and the toolbar's controls sit concentric with its corner (the leaf radius plus the tray's gap). */
export const composerClass = "composer flex flex-col rounded-(--radius-tray) border border-line bg-surface p-(--pad-tray) shadow-(--lit-recessed) transition-[border-color,box-shadow] duration-(--motion-control-duration) ease-(--motion-ease) focus-within:border-[color-mix(in_srgb,var(--focus)_55%,transparent)]";
export const composerInput = "composer-input border-0 bg-transparent text-foreground outline-none placeholder:text-muted-foreground";
/* No rule between the field and its tools: the composer is one quiet surface, and the filled Send is the only solid thing in it. */
export const composerToolbar = "";
export const composerSend = "";
export const composerMode = "border border-transparent rounded-(--radius) bg-transparent text-muted-foreground transition-[background-color,border-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-surface-hover hover:text-foreground aria-checked:border-[color-mix(in_oklch,var(--accent)_35%,transparent)] aria-checked:bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] aria-checked:text-accent aria-checked:hover:bg-[color-mix(in_oklch,var(--accent)_20%,transparent)]";

export type MessageCommand = {
  command: string;
  values: Record<string, string>;
};
export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  reasoning?: string;
  /* Seconds the model thought, for "Thought for Ns"; 4 when left out. */
  reasoningSeconds?: number;
  /* Passages the reply leaned on, shown in the references dialog. */
  sources?: ReferenceSource[];
  /* Slash commands sent with the message, shown as chips in the bubble. */
  commands?: MessageCommand[];
  /* Chemistry, circuits, code, graphs, diagrams, TikZ, and whiteboards drawn under the reply. */
  artifacts?: ArtifactData[];
  /* Files sent with a user message (chat/Attachments), shown above its bubble. */
  attachments?: ChatAttachment[];
  /* What the message carried besides its text (lib/axya/ContextItems.ts): PDF highlights as reference cards that open the PDF at their page, panels as chips. */
  context?: ContextItem[];
  /* A turn that is not a message: `questions` is a deep research run's clarifying questions, read only once answered; `summary` is the marker a compaction leaves in place of the turns before it. */
  kind?: "questions" | "summary";
  questions?: { items: readonly ClarifyingQuestion[]; answers: ClarifyingAnswers };
  /* Tools a reply called, each a ToolCall row; one waiting for permission hosts its ApprovalRequest. */
  tools?: ChatToolRun[];
  /* Who sent a user turn on a shared chat, when it is not the reader: a run of their turns opens with their name and face. The reader's own turns leave it out. */
  author?: Profile;
  /* When it was sent (ISO), for the day separators. */
  createdAt?: string;
  /* A row the database holds (`rowId`), as a stored history loads: a stored reply's thumbs are saved, and a stored prompt with no stored reply says so. */
  stored?: boolean;
  rowId?: string;
  /* What the reader thought of a stored reply. */
  feedback?: ReplyFeedback;
  /* A write the database refused or that failed: the turn says Not sent, with Retry and Remove. */
  status?: "failed";
  /* Why a turn was not sent, in the server's words, shown beside Not sent. */
  failure?: string;
  /* The id the browser gave a sent question, reused when it is sent again after a failure before the stream began. */
  clientId?: string;
  /* A reply that did not finish: the reader stopped it, or it failed part way (with `failure` and, when it may help, Try again). */
  outcome?: "stopped" | "failed";
  retryable?: boolean;
  /* The quiet line under a reply, such as how much of the conversation the model saw. */
  notice?: string;
  /* A stored reply's question, by its row id; replies that share one are versions of each other. */
  parentRowId?: string;
  /* A reply someone else in a shared chat asked for, while it is written: who asked (lib/axya/live/ThreadFeed.ts). */
  answering?: string;
  /* A question whose reply was deleted: it stands alone on purpose, so the thread does not say its reply was not saved. */
  replyDeleted?: boolean;
};

/* What the signed-in app asks of its host for a reply: a question sent (with the id the browser gave it), or another version of a stored reply. */
export type ChatReplyRequest =
  | { kind: "send"; text: string; clientId: string; context?: ContextItem[]; /* Images to send with the question (keepImages). */ images?: ChatAttachment[] }
  /* `replyText` is the stored reply being answered again, so the host can tell what kind it is (a research run is researched again, not answered as a chat). */
  | { kind: "regenerate"; replyRowId: string; replyText?: string };
/* What the host hands back as the reply arrives. `stored` is the question's row once the server has it; `done` is the stored reply's row; `failed` is the server's sentence, with the stored row of what arrived when there is one. */
export type ChatReplySink = {
  stored: (questionRowId: string) => void;
  notice: (message: string) => void;
  delta: (text: string) => void;
  /* The passages offered to the model, before its text, so each [Source n] is a chip as it arrives. */
  sources: (sources: ReferenceSource[]) => void;
  /* `sources` is what the stored reply cited, which replaces what was offered. */
  done: (reply: { rowId: string; text: string; createdAt: string; sources?: ReferenceSource[] }) => void;
  failed: (failure: { message: string; retryable: boolean; rowId: string | null }) => void;
  /* A tool call the model made, drawn as a ToolCall row above the reply's text; `toolResult` fills it in when it finishes. */
  tool?: (tool: ChatToolRun) => void;
  toolResult?: (toolId: string, patch: Partial<ChatToolRun>) => void;
};
/* Starts a reply from the backend. It rejects before anything is streamed for a refusal (the turn is then Not sent, with the server's sentence), with an AbortError when the signal stops it, and otherwise ends through the sink. */
export type ChatResponder = (request: ChatReplyRequest, sink: ChatReplySink, signal: AbortSignal) => Promise<void>;

/* A stored history (Axya's chat page reads it from the database through lib/axya/AxyaApi.ts). A change of `key` replaces the thread with `messages`, as one path; `onLoadOlder` resolves with the page before the first turn, oldest first. */
export type ChatHistory = {
  key: string;
  state: "loading" | "ready" | "error";
  messages?: readonly ChatMessage[];
  /* The stored thread as a tree of versions, in place of `messages` as one path. */
  tree?: MessageTree;
  hasEarlier?: boolean;
  /* An older page; `merge` places it in the thread when it is more than one path (replies with versions). With `through` (a stored message's row), every page back to the one that holds it, for a link to that message. */
  onLoadOlder?: (through?: string) => Promise<{ messages: ChatMessage[]; hasEarlier: boolean; merge?: (current: MessageTree) => MessageTree }>;
  onRetry?: () => void;
  error?: string;
};

/* A tool call in a reply, with the permission it asked for. */
export type ChatToolRun = {
  id: string;
  name: string;
  title: string;
  kind: ApprovalKind;
  source?: string;
  summary: string;
  args?: unknown;
  argsLanguage?: string;
  output?: unknown;
  duration?: number;
  state: ToolState;
  /* The reader's answer; null while it waits, left out for a call that never asked. */
  decision?: ApprovalDecision | null;
};

/* What fills the model's window for this chat: labelled sample counts from the host, which the meter never estimates. */
export type ChatContextWindow = { parts: readonly ContextPart[]; state?: "ready" | "loading" };

/* A restore point drawn in the thread: after `nodeId` while that turn ends the thread's path, or before `before` (the summary a compaction left) otherwise. */
type ChatCheckpoint = { id: string; nodeId: string; before?: string; label: string; at: number };
type QueuedMessage = {
  id: string;
  text: string;
  commands: ActiveCommand[];
  attachments: ChatAttachment[];
  context: ContextItem[];
};

/* What the composer takes: the product's own accept rule (ResearchPromptInput's file input), images, PDFs, text, Markdown, and Word files. Files stay on the device as object URLs; nothing is uploaded. */
const attachable = "image/*,application/pdf,.txt,.md,.doc,.docx";

/* arXiv ids and DOIs in a draft, as the product's detectSmartInput finds them; a DOI loses trailing punctuation. */
const arxivPattern = /\b\d{4}\.\d{4,5}(?:v\d+)?\b/g;
const doiPattern = /\b10\.\d{4,}\/[^\s"'<>]+/g;
type Identifier = { command: "arxiv" | "doi"; value: string };
function identifiersIn(text: string): Identifier[] {
  const found: Identifier[] = [];
  for (const match of text.matchAll(doiPattern)) found.push({ command: "doi", value: match[0].replace(/[.,;:)\]]+$/, "") });
  for (const match of text.matchAll(arxivPattern)) if (!found.some((entry) => entry.value.includes(match[0]))) found.push({ command: "arxiv", value: match[0] });
  return found;
}

/* How long a simulated reply streams. The first reply of a page opened with `streaming` runs longer so the queue can be exercised. */
const REPLY_MS = 2400;
const LONG_REPLY_MS = 9000;
const REGENERATE_MS = 1600;

/* The simulated replies: sample Markdown let out in word bursts on a timer, as a model's arrives, carrying a list, display maths, a table, a short code fence, a small mermaid fence, and a TikZ figure between them. Nothing is sent or stored. */
const chatReplies = [
  [
    "Here is a sketch in three steps.",
    "",
    "1. Start from the definition and reduce to a single eigenvalue.",
    "2. Check that the bound survives the reduction.",
    "3. Close with a union bound over the spectrum.",
    "",
    "The estimate the last step needs is",
    "",
    "$$\\mathbb{P}\\left(\\delta_{\\min} \\le \\frac{x}{n^{3/2}}\\right) \\le C x^{2}.$$",
    "",
    "If you share the step you are unsure of, I can go through it line by line.",
  ].join("\n"),
  [
    "The two routes compare like this:",
    "",
    "| | Erdős–Yau | Short-time comparison |",
    "|---|---|---|",
    "| Dyson Brownian motion | A long run | Time $n^{-1+\\delta}$ |",
    "| Local law | Optimal | Optimal, with rigidity |",
    "| Gap estimate | Indirect | Direct |",
    "",
    "A quick numerical check of the order:",
    "",
    "```python",
    "import numpy as np",
    "h = np.random.randn(400, 400)",
    "h = (h + h.T) / np.sqrt(800)",
    "print(np.diff(np.linalg.eigvalsh(h)).min() * 400 ** 1.5)",
    "```",
  ].join("\n"),
  [
    "The argument has this shape:",
    "",
    "```mermaid",
    "graph LR",
    "  A[Local law] --> B[Rigidity]",
    "  B --> C[Comparison]",
    "  C --> D[Smallest gap]",
    "```",
    "",
    "And the picture behind the comparison step, two eigenvalue paths under Dyson Brownian motion:",
    "",
    "```tikz",
    "\\begin{tikzpicture}",
    "  \\draw[->] (0,0) -- (4,0) node[right] {$t$};",
    "  \\draw[->] (0,0) -- (0,2.5) node[above] {$\\lambda$};",
    "  \\draw[thick, blue] (0,0.6) .. controls (1.5,0.7) .. (4,1.6);",
    "  \\draw[thick, red] (0,1.1) .. controls (1.5,1.2) .. (4,2.1);",
    "\\end{tikzpicture}",
    "```",
  ].join("\n"),
];
const assistantReplies = [
  "Reading the project. I will propose the change as a diff you can accept or reject.",
  "Checking the definitions the change touches first, then I will propose the edit as a diff.",
];
const regeneratedReplies = [
  "Put another way: the bound comes from comparing with a simpler model where the answer is known, and the work is in showing the comparison costs nothing at the scale that matters.",
  "A shorter version: the key estimate is uniform, so the comparison step loses nothing, and the rest of the argument goes through as in the standard case.",
];
const longReply = [
  "Here is the argument in four steps.",
  "",
  "1. **Local law.** The resolvent is close to the semicircle's Stieltjes transform down to scale $n^{-1+\\varepsilon}$, uniformly in the bulk.",
  "2. **Rigidity.** Every eigenvalue sits within $n^{-1+\\varepsilon}$ of its classical location with overwhelming probability.",
  "3. **Short-time comparison.** Running Dyson Brownian motion for time $n^{-1+\\delta}$ relaxes the local statistics without moving the gaps by more than their own size.",
  "4. **Gaussian-divisible ensembles.** Here the smallest gap is computed directly, which gives the order $n^{-3/2}$ and its limiting law.",
].join("\n");

/* Reasons for a Poor response: a proposal, since the product only shows a toast on a thumbs-down. The answers stay in this session. */
const feedbackReasons: readonly FeedbackReason[] = [
  { value: "not-factual", label: "Not factual" },
  { value: "instructions", label: "Didn't follow instructions" },
  { value: "citation", label: "Wrong citation" },
  { value: "long", label: "Too long" },
];

/* Deep research, simulated: the questions a run asks before it starts, the tools it asks permission for, and the reply it writes once they have run. Axya's own deep research is a backend run; nothing here is fetched or executed. */
export const axyaResearchQuestions: readonly ClarifyingQuestion[] = [
  {
    id: "scope",
    prompt: "What should the research cover?",
    options: [
      { value: "theorem", label: "The main theorem only" },
      { value: "proof", label: "The theorem and its proof technique" },
      { value: "related", label: "Related work as well" },
    ],
  },
  {
    id: "sources",
    prompt: "Which sources should it use?",
    mode: "multiple",
    options: [
      { value: "arxiv", label: "arXiv" },
      { value: "zotero", label: "My Zotero library" },
      { value: "attached", label: "The attached PDFs" },
    ],
  },
  {
    id: "length",
    prompt: "How long should the answer be?",
    other: false,
    options: [
      { value: "paragraph", label: "A paragraph" },
      { value: "page", label: "About a page" },
      { value: "report", label: "A full report" },
    ],
  },
];
const researchQuestions = axyaResearchQuestions;
const researchReply =
  "The smallest gap result rests on three inputs, and the sources agree on each. The local law and rigidity come from the earlier work on Wigner matrices; the new step is a short-time comparison that needs only time $n^{-1+\\delta}$ of Dyson Brownian motion. The simulation agrees with the predicted order: the rescaled smallest gap $n^{3/2}\\,\\delta_{\\min}$ settles near a constant as $n$ grows. Two papers in the library extend the method to the spectral edge; none treats band matrices yet.";
const researchTools = (round: number): ChatToolRun[] => [
  {
    id: `zotero-${round}`,
    name: "zotero_search",
    title: "Search Zotero",
    kind: "mcp",
    source: "Zotero, an MCP server",
    summary: "smallest eigenvalue gap Wigner",
    args: { query: "smallest eigenvalue gap Wigner", collection: "Random matrices", limit: 10 },
    output: { results: [{ key: "ErdosYau2017", title: "Dynamical approach to random matrix theory" }, { key: "Gap2024", title: "The smallest gap of Wigner matrices" }], total: 2 },
    duration: 820,
    state: "approval-requested",
    decision: null,
  },
  {
    id: `fetch-${round}`,
    name: "fetch_url",
    title: "Fetch a web page",
    kind: "web",
    source: "Web fetch",
    summary: "GET https://arxiv.org/abs/2402.01173",
    args: { method: "GET", url: "https://arxiv.org/abs/2402.01173" },
    output: "200 OK, 48 KB: abstract, authors, and version history of 2402.01173.",
    duration: 640,
    state: "approval-requested",
    decision: null,
  },
  {
    id: `python-${round}`,
    name: "run_python",
    title: "Run Python",
    kind: "code",
    source: "Code sandbox",
    summary: "Simulate the smallest gap for n = 100 to 800",
    args: "import numpy as np\n\nfor n in (100, 200, 400, 800):\n    h = np.random.randn(n, n)\n    h = (h + h.T) / np.sqrt(2 * n)\n    gaps = np.diff(np.linalg.eigvalsh(h))\n    print(n, n ** 1.5 * gaps.min())",
    argsLanguage: "python",
    output: "100 0.41\n200 0.38\n400 0.40\n800 0.39",
    duration: 1900,
    state: "approval-requested",
    decision: null,
  },
];

/* The versions of a turn the reader can step between: its siblings of the same role, leaving out a summary a compaction put beside the first turn. */
function turnVersions(tree: MessageTree, id: string) {
  const self = tree.nodes[id]?.message;
  const versions = siblingsOf(tree, id).filter((message) => message.role === self?.role && message.kind !== "summary");
  return { index: Math.max(0, versions.findIndex((message) => message.id === id)), count: versions.length, versions };
}

/* Where each word burst of a reply ends: two to five words at a time, from the position so nothing is random. */
function burstEnds(text: string): number[] {
  const ends: number[] = [];
  const words = /\S+\s*/g;
  let count = 0;
  let size = 2;
  while (words.exec(text)) {
    count += 1;
    if (count >= size) {
      ends.push(words.lastIndex);
      count = 0;
      size = 2 + ((ends.length * 7) % 4);
    }
  }
  if (ends[ends.length - 1] !== text.length) ends.push(text.length);
  return ends;
}

/* The reply that is arriving, owned by its timer. */
type Live = { id: string; full: string; ends: number[]; step: number; every: number };
const makeLive = (id: string, full: string, duration: number): Live => {
  const ends = burstEnds(full);
  return { id, full, ends, step: 0, every: Math.max(40, Math.round(duration / ends.length)) };
};

/* A question's commands as the backend reads them, one line each: a prompt command as the instruction its options build ("Explain the spectral theorem step by step, …"), any other as typed ("/arxiv 2402.01173"). */
function commandLines(commands: MessageCommand[], definitions: readonly SlashCommand[] = []) {
  return commands
    .map((entry) => commandText(definitions.find((definition) => definition.id === entry.command), entry.values, entry.command))
    .join("\n");
}

function CommandBadges({ commands }: { commands: MessageCommand[] }) {
  if (!commands.length) return null;
  return (
    <span className="flex flex-wrap gap-1 pb-1.5">
      {commands.map((entry, index) => {
        const first = Object.values(entry.values).find((value) =>
          value?.trim(),
        );
        return (
          <Badge key={`${entry.command}-${index}`} tone="accent">
            /{entry.command}
            {first ? `: ${first}` : ""}
          </Badge>
        );
      })}
    </span>
  );
}

/* A passage on a message or over the composer as the source its card opens: with its PDF and offsets when it is a real PDF's, so the reader can mark it exactly. */
function passageSource(item: ContextItem): ReferenceSource {
  const source: ReferenceSource & { pdfId?: string; start?: number | null; end?: number | null; recordingId?: string; startMs?: number | null; endMs?: number | null; fileId?: string; lineStart?: number | null; lineEnd?: number | null } = {
    kind: "source",
    id: item.id,
    label: "PDF reference",
    fileName: item.fileName ?? "",
    page: item.page ?? 1,
    snippet: item.text,
    pdfId: item.pdfId,
    start: item.start,
    end: item.end,
    /* A stretch of a recording's transcript opens the player at its time. */
    recordingId: item.recordingId,
    startMs: item.startMs,
    endMs: item.endMs,
    /* Lines of a linked file open the viewer on those lines. */
    fileId: item.fileId,
    lineStart: item.lineStart,
    lineEnd: item.lineEnd,
  };
  return source;
}

/* A person's message is Markdown like a reply (code fences, lists, mathematics), drawn as elements, never as markup. Its own line breaks stay: the bubble keeps white space, so a line typed on its own stays on its own. */
function PromptMarkdown({ text, id }: { text: string; id: string }) {
  const mentions = useMentionMarks();
  return <MessageMarkdown text={text} idPrefix={`prompt-${id}`} surface="panel" className="leading-[inherit]" marks={mentions} />;
}

/* A user message's text, with each PDF passage the panel's Add to chat put in the draft drawn as a reference card that opens the PDF at its page. */
function UserText({
  text,
  id,
  onOpenSource,
}: {
  text: string;
  id: string;
  onOpenSource?: (source: ReferenceSource) => void;
}) {
  const parts = splitPdfReferences(text);
  if (!parts.some((part) => typeof part !== "string"))
    return <PromptMarkdown text={text} id={id} />;
  return (
    <span className="flex flex-col items-start gap-1">
      {parts.map((part, index) =>
        typeof part === "string" ? (
          <PromptMarkdown key={index} text={part} id={`${id}-${index}`} />
        ) : (
          <PdfReferenceInline
            key={index}
            reference={part}
            onOpen={
              onOpenSource
                ? () =>
                    onOpenSource({
                      kind: "source",
                      id: `ref-${index}`,
                      label: "PDF reference",
                      fileName: part.fileName,
                      page: part.page,
                      snippet: part.text,
                    })
                : undefined
            }
          />
        ),
      )}
    </span>
  );
}

/* One version of a sent prompt: its files and context above the bubble, lined up on the reader's side, then the bubble when there is text or a command. A PDF highlight it carried is a reference card that opens the PDF panel at its page; a panel is a chip. */
function PromptBody({
  message,
  onOpenSource,
  onOpenPanel,
}: {
  message: ChatMessage;
  onOpenSource?: (source: ReferenceSource) => void;
  onOpenPanel?: (item: ContextItem) => void;
}) {
  /* A quoted stretch of a transcript, or lines of a linked file, is a chip, like a panel: it has a time or lines, not a page. */
  const chip = (item: ContextItem) => item.kind === "panel" || item.kind === "transcript" || item.kind === "file" || !item.fileName;
  const passages = message.context?.filter((item) => !chip(item)) ?? [];
  const panels = message.context?.filter(chip) ?? [];
  return (
    <div className="flex min-w-0 flex-col items-end gap-2">
      {panels.length > 0 && (
        <ul className="flex max-w-full flex-wrap justify-end gap-2" aria-label="Context">
          {panels.map((item) => (
            <ContextChip key={item.id} item={item} onOpen={item.kind === "transcript" || item.kind === "file" ? (onOpenSource ? () => onOpenSource(passageSource(item)) : undefined) : onOpenPanel && item.panelId ? () => onOpenPanel(item) : undefined} />
          ))}
        </ul>
      )}
      {passages.map((item) => (
        <PdfReferenceInline
          key={item.id}
          reference={{ text: item.text, fileName: item.fileName ?? "", page: item.page ?? 1 }}
          className="max-w-[85%]"
          onOpen={onOpenSource ? () => onOpenSource(passageSource(item)) : undefined}
        />
      ))}
      {message.attachments && (
        <AttachmentList
          variant="message"
          align="end"
          items={message.attachments}
        />
      )}
      {(message.text || (message.commands?.length ?? 0) > 0) && (
        <Message from="user" className="w-full">
          {message.commands && <CommandBadges commands={message.commands} />}
          <UserText text={message.text} id={message.id} onOpenSource={onOpenSource} />
        </Message>
      )}
    </div>
  );
}

/* One version of a reply: its reasoning (thinking while it arrives, closing once when it ends), the tools it called (one waiting for permission hosts its ApprovalRequest, which settles into a one-line outcome), the text, and its artifacts. */
function ReplyBody({
  message,
  live,
  onOpenSource,
  onDecide,
  replyFrame,
  toolBody,
}: {
  message: ChatMessage;
  live: boolean;
  onOpenSource?: (source: ReferenceSource) => void;
  onDecide?: (tool: ChatToolRun, decision: ApprovalDecision) => void;
  replyFrame?: ChatPanelProps["replyFrame"];
  toolBody?: ChatPanelProps["toolBody"];
}) {
  const body = (
    <div className="flex min-w-0 flex-col gap-3">
      {message.reasoning && (
        <Reasoning duration={message.reasoningSeconds ?? 4} streaming={live}>
          {message.reasoning}
        </Reasoning>
      )}
      {message.tools && message.tools.length > 0 && (
        <div className="flex min-w-0 flex-col">
          {message.tools.map((tool) => (
            <ToolCall
              key={tool.id}
              name={tool.name}
              title={tool.title}
              state={tool.state}
              summary={tool.summary}
              input={tool.args}
              output={tool.state === "output-available" ? tool.output : undefined}
              duration={tool.state === "output-available" ? tool.duration : undefined}
            >
              {tool.decision !== undefined && (
                <ApprovalRequest
                  tool={tool.title}
                  source={tool.source}
                  kind={tool.kind}
                  summary={tool.summary}
                  args={tool.args}
                  argsLanguage={tool.argsLanguage}
                  decision={tool.decision}
                  onDecide={(decision) => onDecide?.(tool, decision)}
                  disabled={!onDecide}
                />
              )}
              {toolBody?.(message, tool)}
            </ToolCall>
          ))}
        </div>
      )}
      {/* Before the first word arrives the thinking label under the reply says it is coming, so an empty reply draws no caret of its own above it. */}
      {(message.text.trim() || !live) && (
        <MessageMarkdown
          text={withoutFusionBlock(withoutStoredBlocks(message.text))}
          streaming={live}
          sources={message.sources}
          onOpenSource={onOpenSource}
          fences={replyFences}
          marks={replyMarks}
          idPrefix={`reply-${message.id}`}
        />
      )}
      {/* The passages a finished reply cited, each opening its page. */}
      {!live && message.sources && message.sources.length > 0 && (
        <Sources count={message.sources.length}>
          {message.sources.map((source) => (
            <Source key={source.id} title={`${source.label}: ${source.fileName}`} detail={source.detail ?? (source.page !== undefined ? `Page ${source.page}` : undefined)} onOpen={onOpenSource ? () => onOpenSource(source) : undefined} />
          ))}
        </Sources>
      )}
      {message.artifacts?.map((artifact, index) => (
        <ArtifactView key={index} artifact={artifact} />
      ))}
    </div>
  );
  return replyFrame ? <>{replyFrame(message, live, body)}</> : body;
}

/* A sent prompt opened for editing: the autosizing field over Cancel and Send. Enter sends and Shift+Enter breaks a line, as in the composer; Escape cancels. */
function PromptEditor({
  initial,
  onCancel,
  onSend,
}: {
  initial: string;
  onCancel: () => void;
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const field = useRef<HTMLTextAreaElement>(null);
  /* The caret starts at the end of the prompt. */
  useLayoutEffect(() => {
    const element = field.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);
  const text = draft.trim();
  return (
    <div className="flex w-full max-w-[85%] flex-col gap-2">
      <Textarea
        ref={field}
        aria-label="Edit message"
        value={draft}
        minRows={2}
        maxRows={10}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (text) onSend(text);
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          }
        }}
      />
      <div className="flex justify-end gap-2">
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!text} onClick={() => onSend(text)}>
          Send
        </Button>
      </div>
    </div>
  );
}

export type ChatSuggestion = {
  label: string;
  prompt: string;
  /* On Home: a few words on what it does, and its glyph. */
  detail?: string;
  icon?: ReactNode;
};

export type ChatPanelProps = {
  initialMessages?: ChatMessage[];
  /* The thread as a tree of versions (lib/axya/MessageTree.ts), in place of `initialMessages`. */
  initialTree?: MessageTree;
  /* Open with a reply already streaming; messages sent meanwhile join the queue. */
  streaming?: boolean;
  /* Compact fits a sidebar: no model picker or research toggles in the composer, tighter type. */
  compact?: boolean;
  /* Assistant variant: no research toggles, the model picker sits in the composer, sizes to its content. */
  variant?: "chat" | "assistant";
  placeholder?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  /* Home heading above the centered composer; suggestions render below the composer. Other empty/assistant layouts retain their usual flow. */
  emptyHero?: ReactNode;
  /* One-tap prompts shown while the thread is empty. */
  suggestions?: ChatSuggestion[];
  /* Context chips rendered above the composer (files, selections). */
  context?: ReactNode;
  /* Host content shown in the scroll region while the thread is empty, at the thread's width: a project's overview above the composer that starts its first chat. Replaces the empty state. */
  lead?: ReactNode;
  /* The lead is a page rather than the head of a thread: it scrolls as one, from its top, with no Jump to latest. */
  leadPage?: boolean;
  /* Slash commands available from the composer; omit to disable "/" detection. */
  commands?: SlashCommand[];
  model?: string;
  onModelChange?: (value: string) => void;
  /* Where a cited passage lives: the host scrolls its PDF panel to the page. Without it the dialog offers no Open. */
  onOpenSource?: (source: ReferenceSource) => void;
  /* Hosts can keep composer preferences outside per-thread remounts. Omit these for isolated local controls. */
  webSearch?: boolean;
  onWebSearchChange?: (value: boolean) => void;
  deepResearch?: boolean;
  onDeepResearchChange?: (value: boolean) => void;
  /* After a sent turn shows. A returned promise is the write: its rejection marks the turn Not sent. Today's hosts return nothing. */
  onSend?: (text: string, message: ChatMessage) => void | Promise<unknown>;
  /* Text a host wants appended to the draft (a PDF selection sent to the chat). A new id inserts once and focuses the composer. */
  insert?: { id: number; text: string } | null;
  /* Where the thread opens (chat/MessageScroller): its end by default, or its last prompt with the answer below, as Axya's chat page does. */
  openAt?: MessageScrollerOpen;
  /* A stored message to take the reader to, by its row: the thread reads back to it, scrolls to it, and marks it for a moment (a notification's link). */
  showRow?: string | null;
  /* The paperclip, paste, and drop: on in every host with the product's accept rule; limits narrow it, false hides it. */
  attach?: AttachmentLimits | false;
  /* Files attached are handed to the host at once (Axya's chat uploads PDFs into its reader) instead of staying on the composer. */
  onAttachFiles?: (files: File[]) => void;
  /* Images attached in the composer stay with the message and go to the model with the question, while other files still go to onAttachFiles. */
  keepImages?: boolean;
  /* The chat's key in lib/axya/ContextItems.ts: its items show as chips over the field and go with the next message. */
  contextKey?: string;
  /* How full the model's window is, as labelled sample counts: a ContextMeter beside the model picker, against the model's own window from lib/axya/Models.ts, with Compact past 80%. Full chat only. */
  contextWindow?: ChatContextWindow;
  /* Who else in a shared chat is typing, by name: the shared TypingIndicator over the composer. Left out, there is none. */
  typing?: readonly string[];
  /* Changes to the thread made elsewhere (another person in a shared chat, a reconnect's catch-up): applied as they come, without moving a reader who scrolled up (Jump to latest appears). */
  feed?: ThreadFeed;
  /* Each change to the draft, for "is typing" on a shared chat; never told what is typed. */
  onDraftInput?: (draft: string) => void;
  /* A stored history in place of the samples: loading as placeholder rows, a failure as an Alert with Try again, older pages through the thread's head. */
  history?: ChatHistory;
  /* Forces the history's state, for the library. */
  historyState?: "loading" | "error";
  /* The thread is stored: replies, which stay this page's simulation, say Not saved. */
  persisted?: boolean;
  /* A stored reply's thumbs (`stored` messages); a rejection puts the thumb back and says so in a toast. */
  onReplyFeedback?: (message: ChatMessage, feedback: ReplyFeedback) => Promise<unknown>;
  /* Ghost completion at the end of the draft (content/GhostCompletion): the host's suggestion in gray after the caret, Tab to take it, the Right arrow for a word, Escape to wave it off; hidden while the slash menu is open. */
  suggest?: GhostSuggest;
  /* The signed-in app: replies stream from the backend through the host in place of the simulation. Stop (and Escape) ends a reply; editing a sent prompt, the thumbs, web search, deep research, and the context meter are left out until the backend has them. */
  respond?: ChatResponder;
  /* A refusal before the stream began (no key, a duplicate, a wait), after the turn is marked Not sent, for the host to act on. */
  onRefused?: (error: unknown, prompt: ChatMessage) => void;
  /* The composer starts something elsewhere (a new chat, a chat in a project): sending hands the text over and waits, showing the send button busy, and the thread stays as it is. A rejection keeps the draft. */
  onStart?: (text: string) => Promise<unknown>;
  /* In place of the composer: a host's card when nothing can answer (no key). */
  composerBlock?: ReactNode;
  /* Over the composer, which stays usable: a host's line or notice (the plan's messages left, or a refusal for the plan). */
  composerNotice?: ReactNode;
  /* A refusal before the stream that keeps the question: it leaves the thread and goes back into the composer, unsent, rather than staying as Not sent (the plan's monthly limit). onRefused still follows. */
  keepInComposer?: (error: unknown) => boolean;
  /* The composer's model control, in place of the sample picker. */
  modelPicker?: ReactNode;
  /* Something the host asks of the thread once per new id: send a message as if typed (a new chat's first question), or send the last question that was not sent again (after choosing another model). */
  command?: { id: number; kind: "send"; text: string; files?: ChatAttachment[] } | { id: number; kind: "retry" } | { id: number; kind: "regenerate"; rowId: string } | null;
  /* A picked command marked `immediate` (one that makes a panel, or fetches a paper): the host acts on it, given the words typed beside it, and returns true, or "took-text" when it used those words; the typed command leaves the draft without becoming a chip. */
  onImmediateCommand?: (command: SlashCommand, text: string) => boolean | "took-text";
  /* Opens a panel a sent message carried (its chip), at the version it carried. */
  onOpenPanel?: (item: ContextItem) => void;
  /* Deletes a stored message, for the host to carry out (with Undo): given the message and everything that goes with it, itself last (a question takes every version of its reply). People delete their own questions and the replies to them; `deleteAny` is the chat's owner, who may delete anyone's. */
  onDeleteMessage?: (message: ChatMessage, rows: ChatMessage[]) => void;
  deleteAny?: boolean;
  /* A host's extra action beside a finished reply's own (keep it as a note). */
  replyAction?: (message: ChatMessage) => ReactNode;
  /* A host's frame around a reply's body, given whether it is still arriving (Axya's fused replies: their lanes, then their comparison, over the answer). */
  replyFrame?: (message: ChatMessage, live: boolean, body: ReactNode) => ReactNode;
  /* Something drawn inside a tool call's row, under its header: learning mode's question cards (learn/QuestionCard.tsx). */
  toolBody?: (message: ChatMessage, tool: ChatToolRun) => ReactNode;
  /* A host's controls in the composer's toolbar, after the paperclip (Axya's Search control). */
  composerTools?: ReactNode;
  /* A host's Add control in place of the paperclip, handed the composer's files (null when it takes none) so it can offer them itself: Axya's chat keeps the paperclip and its add-from-a-connection menu side by side where there is room and folds both into one menu where the composer is narrow, so the toolbar stays one row. */
  composerAdd?: (attachments: AttachmentsState | null) => ReactNode;
  className?: string;
};

/* A chat column: the thread through chat/MessageScroller over the composer. The thread is a tree of versions (lib/axya/MessageTree.ts): Regenerate adds a version of a reply that streams in beside the earlier one, a sent prompt can be edited and sent again as a new version, and BranchPicker steps between them. Replies are simulated word bursts. */
export function ChatPanel(props: ChatPanelProps) {
  return (
    <MessageScrollerProvider>
      <ChatColumn {...props} />
    </MessageScrollerProvider>
  );
}

function ChatColumn({
  initialMessages = [],
  initialTree,
  streaming = false,
  compact = false,
  variant = "chat",
  placeholder = "Ask anything. Type / for commands, @ for a paper or an author",
  emptyTitle,
  emptyHero,
  emptyDescription = "Ask about this page, request a proof sketch, or paste a problem.",
  suggestions = [],
  context,
  lead,
  leadPage = false,
  commands: availableCommands,
  model: controlledModel,
  onModelChange,
  webSearch: controlledWebSearch,
  onWebSearchChange,
  deepResearch: controlledDeepResearch,
  onDeepResearchChange,
  onSend,
  insert,
  openAt = "end",
  showRow,
  attach,
  onAttachFiles,
  keepImages = false,
  contextKey,
  contextWindow,
  typing,
  feed,
  onDraftInput,
  history,
  historyState,
  persisted = false,
  onReplyFeedback,
  className,
  onOpenSource,
  suggest,
  respond,
  onRefused,
  onStart,
  composerBlock,
  composerNotice,
  keepInComposer,
  onImmediateCommand,
  onOpenPanel,
  onDeleteMessage,
  deleteAny = false,
  replyAction,
  replyFrame,
  toolBody,
  modelPicker,
  composerTools,
  composerAdd,
  command,
}: ChatPanelProps) {
  /* The signed-in app's chat: real replies, and the controls the backend cannot serve yet left out. */
  const real = respond !== undefined || onStart !== undefined;
  const scroller = useMessageScroller();
  const contextItems = useContextItems(contextKey ?? "");
  const attaching = attach !== false;
  /* Identifiers in the draft the reader declined to turn into a command chip. */
  const [declined, setDeclined] = useState<ReadonlySet<string>>(() => new Set());
  const root = useRef<HTMLDivElement>(null);
  /* A page opened with `streaming` has its first reply already arriving. */
  const [initialLive] = useState(() =>
    streaming ? makeLive("live-0", longReply, LONG_REPLY_MS) : null,
  );
  const [tree, setTree] = useState<MessageTree>(() => {
    const start = initialTree ?? fromLinear(initialMessages);
    return initialLive
      ? append(start, {
          id: initialLive.id,
          role: "assistant",
          text: "",
          reasoning: "Reading the thread so far.",
        })
      : start;
  });
  const [liveId, setLiveId] = useState<string | null>(initialLive?.id ?? null);
  /* The tree as last rendered, for a reply that ends after the render that started it. */
  const treeNow = useRef(tree);
  useLayoutEffect(() => {
    treeNow.current = tree;
  });
  const live = useRef<Live | null>(initialLive);
  const counter = useRef(0);
  const nextId = (kind: string) => `${kind}${++counter.current}`;
  /* Deep research before it runs: asking for clarification, then the questions docked over the composer. */
  const [agent, setAgent] = useState<"asking" | "questions" | null>(null);
  const [questionsOpen, setQuestionsOpen] = useState(true);
  const questionsId = useId();
  /* The research run in progress: its reply waits for every tool to be decided and run, then streams. Kept in a ref the handlers write through, so a timer never reads a stale run. */
  const research = useRef<{ replyId: string; full: string; pending: Set<string> } | null>(null);
  const [researchReplyId, setResearchReplyId] = useState<string | null>(null);
  /* Tools allowed for this chat with Always allow, for this session only. */
  const allowed = useRef(new Set<string>());
  const [checkpoints, setCheckpoints] = useState<ChatCheckpoint[]>([]);
  const [compacting, setCompacting] = useState(false);
  /* The simulation's timers, stopped on unmount. */
  const timers = useRef(new Set<number>());
  const later = (run: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, ms);
    timers.current.add(timer);
  };
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach((timer) => window.clearTimeout(timer));
      pending.clear();
    };
  }, []);
  const busy = liveId !== null || agent !== null || researchReplyId !== null || compacting;
  const path = activeIds(tree);
  const messages = path.flatMap((id) => {
    const message = tree.nodes[id]?.message;
    return message ? [message] : [];
  });
  const [draft, setDraft] = useState("");
  const [localWebSearch, setWebSearch] = useState(false);
  const [localDeepResearch, setDeepResearch] = useState(false);
  const webSearch = controlledWebSearch ?? localWebSearch;
  const deepResearch = controlledDeepResearch ?? localDeepResearch;
  const [model, setModel] = useState(controlledModel ?? "axya-r1");
  const [referencesFor, setReferencesFor] = useState<string | null>(null);
  const referenced = messages.find((entry) => entry.id === referencesFor);
  const [feedback, setFeedback] = useState<Record<string, ReplyFeedback>>({});
  /* Why a reply was poor, kept only in the session: messages.feedback stores up or down and nothing else. */
  const [, setFeedbackNotes] = useState<Record<string, FeedbackDraft>>({});
  /* A stored history replaces the thread when its key changes, as one path, with its stored thumbs; versions made afterwards stay in the session. */
  const [seenHistory, setSeenHistory] = useState<string | null>(null);
  const [earlier, setEarlier] = useState(false);
  if (history && history.state === "ready" && history.messages && history.key !== seenHistory) {
    setSeenHistory(history.key);
    /* Turns of this session that are not stored yet (a reply already arriving on a page opened with `streaming`, a prompt sent while the history loaded) carry on after the stored ones. */
    const storedIds = new Set(history.messages.map((message) => message.id));
    const session = activePath(tree).filter((message) => !message.stored && !storedIds.has(message.id));
    setTree(session.reduce((next, message) => append(next, message), history.tree ?? fromLinear([...history.messages])));
    setEarlier(Boolean(history.hasEarlier));
    setFeedback(Object.fromEntries(history.messages.flatMap((message): [string, ReplyFeedback][] => (message.feedback ? [[message.id, message.feedback]] : []))));
  }
  /* One polite line for the whole panel: "Message not sent" when a write fails. */
  const [notice, setNotice] = useState("");
  const historyLoading = historyState === "loading" || (historyState === undefined && history?.state === "loading");
  const historyFailed = historyState === "error" || (historyState === undefined && history?.state === "error");
  /* An older page of the stored history joins the thread: at its head for "Load older", or every page back to one message for a link to it (ShowMessage.ts). */
  const loadOlder = async (through?: string) => {
    if (!history?.onLoadOlder) return;
    const page = await history.onLoadOlder(through);
    setTree((current) => (page.merge ? page.merge(current) : prepend(current, page.messages)));
    setEarlier(page.hasEarlier);
    /* An older page's stored thumbs show too; a vote cast this session wins. */
    const stored = page.messages.flatMap((message): [string, ReplyFeedback][] => (message.feedback ? [[message.id, message.feedback]] : []));
    if (stored.length > 0) setFeedback((current) => ({ ...Object.fromEntries(stored), ...current }));
  };
  useShowMessage({ rowId: showRow, tree, setTree, ready: Boolean(history) && seenHistory === history?.key && history?.state === "ready", earlier, loadOlder: history?.onLoadOlder ? loadOlder : null, scroller });
  /* The sent prompt open for editing, and the row whose Edit button takes focus back after it closes. */
  const [editing, setEditing] = useState<string | null>(null);
  const restoreEdit = useRef<string | null>(null);
  const [queue, setQueue] = useState<QueuedMessage[]>([]);
  /* The queue as it is now, for work that ends on a timer (a compaction) and sends its head next. */
  const queueNow = useRef(queue);
  useLayoutEffect(() => {
    queueNow.current = queue;
  });
  /* The composer's files. take() hands them to the message (or its place in the queue); every file taken is kept here and freed on unmount, and a queued one that is removed is freed then. */
  const attachments = useAttachments({
    accept: (attach && attach.accept) || attachable,
    maxSize: attach ? attach.maxSize : undefined,
    maxFiles: attach ? attach.maxFiles : undefined,
    disabled: !attaching,
  });
  const taken = useRef<ChatAttachment[]>([]);
  useEffect(() => {
    const held = taken.current;
    return () => releaseAttachments(held);
  }, []);
  /* A host that takes files gets them as soon as they pass the composer's checks. */
  const handOff = useEffectEvent(() => {
    if (!onAttachFiles || attachments.items.length === 0) return;
    /* A host that keeps images with the message takes only the other files; the images stay in the composer and go with the question. */
    if (keepImages) {
      const others = attachments.items.filter((item) => !item.type.startsWith("image/"));
      if (others.length === 0) return;
      const taken = others.flatMap((item) => (item.file ? [item.file] : []));
      others.forEach((item) => attachments.remove(item.id));
      onAttachFiles(taken);
      return;
    }
    const files = attachments.take();
    releaseAttachments(files);
    onAttachFiles(files.flatMap((item) => (item.file ? [item.file] : [])));
  });
  useEffect(() => {
    handOff();
  }, [attachments.items]);
  const [activeCommands, setActiveCommands] = useState<ActiveCommand[]>([]);
  const router = useRouter();
  const [expandedCommand, setExpandedCommand] = useState<string | null>(null);
  /* The option being filled in a chip, for the option bar above the composer, and the highlighted choice when it has choices. */
  const [optionFocus, setOptionFocus] = useState<{ commandId: string; name: string } | null>(null);
  const [choiceIndex, setChoiceIndex] = useState(0);
  const [slash, setSlash] = useState<SlashMatch | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const textarea = useRef<HTMLTextAreaElement>(null);
  /* Where the caret is and whether the field has focus, for the ghost completion. */
  const [draftCaret, setDraftCaret] = useState<number | null>(null);
  const [draftFocused, setDraftFocused] = useState(false);
  const readCaret = (node: HTMLTextAreaElement) => setDraftCaret(node.selectionStart === node.selectionEnd ? node.selectionEnd : null);
  const ghost = useGhostCompletion({
    value: draft,
    caret: draftCaret,
    focused: draftFocused,
    suggest,
    enabled: Boolean(suggest) && !slash,
    insert: (text) => typeIntoTextarea(textarea.current, text),
  });
  /* The field grows to hold a suggestion that runs past its last line, up to its own max height. */
  const growForGhost = (height: number | null) => {
    const node = textarea.current;
    if (!node) return;
    if (height === null) node.style.removeProperty("min-height");
    else node.style.minHeight = `${Math.min(parseFloat(getComputedStyle(node).maxHeight) || height, Math.ceil(height))}px`;
  };
  const slashMenuId = useId();
  /* "@" names someone in the chat (Mentions.tsx); with nobody to name it stays a character. */
  const mentions = useMentionMenu({ field: textarea, setDraft });
  const currentModel = controlledModel ?? model;
  const assistant = variant === "assistant";
  const [seenInsert, setSeenInsert] = useState<number | null>(null);
  /* A new insert id lands in the draft during render, like the other host-driven props here; the effect only moves focus once it has. */
  if (insert && insert.id !== seenInsert) {
    setSeenInsert(insert.id);
    setDraft(draft.trim() ? `${draft}\n\n${insert.text}` : insert.text);
  }
  useEffect(() => {
    if (seenInsert !== null) textarea.current?.focus();
  }, [seenInsert]);
  const home = !!emptyHero && messages.length === 0 && !compact && !assistant;
  const updateCommand = useCommandValidation(activeCommands, setActiveCommands);
  const commandsBlocked = activeCommands.some(
    (command) =>
      command.validationState === "validating" ||
      command.validationState === "invalid",
  );
  /* Dictation types into the draft at the caret; Send while it records stops it and sends once the words are in. */
  const dictation = useDictation(textarea);
  const canSubmit =
    (draft.trim().length > 0 ||
      activeCommands.length > 0 ||
      attachments.items.length > 0 ||
      contextItems.length > 0) &&
    !commandsBlocked;
  /* An arXiv id or a DOI typed or pasted into the draft, offered once as the /arxiv or /doi chip, when the composer has those commands and no chip holds it yet. */
  const offered = availableCommands
    ? identifiersIn(draft).find(
        (entry) =>
          availableCommands.some((command) => command.id === entry.command) &&
          !declined.has(entry.value) &&
          !activeCommands.some((command) => Object.values(command.values).includes(entry.value)),
      )
    : undefined;
  const acceptOffer = (entry: Identifier) => {
    const command = availableCommands?.find((candidate) => candidate.id === entry.command);
    if (!command) return;
    const at = draft.indexOf(entry.value);
    setDraft((draft.slice(0, at) + draft.slice(at + entry.value.length)).replace(/[ \t]{2,}/g, " ").trim());
    const values = { [command.parameters[0]?.name ?? "id"]: entry.value };
    const created: ActiveCommand = {
      id: `${command.id}-${nextId("c")}`,
      command: command.id,
      parameters: command.parameters,
      values,
      validationState: "idle",
    };
    setActiveCommands((current) => [...current, created]);
    updateCommand(created.id, values);
    textarea.current?.focus();
  };

  /* Starts a reply streaming into the node `id`, which the caller has just added with no text. */
  const stream = (id: string, full: string, duration: number) => {
    live.current = makeLive(id, full, duration);
    setLiveId(id);
  };
  const replyText = () =>
    assistant
      ? assistantReplies[counter.current % assistantReplies.length]
      : chatReplies[counter.current % chatReplies.length];

  /* The reply streaming from the backend (`respond`): its node, the text arrived so far, the request's controller, the question it answers, whether the server has opened the stream, and the frame that will paint the next text. Text is painted at most once a frame; MessageMarkdown evens out the pace and settles half-written markup. */
  type RealReply = { id: string; text: string; controller: AbortController; request: ChatReplyRequest; promptId: string | null; opened: boolean; frame: number };
  const realReply = useRef<RealReply | null>(null);
  /* Changes from elsewhere join the tree as they come; the reply this page is writing itself is left alone. */
  useEffect(() => {
    if (!feed) return;
    return feed.subscribe((change) => setTree((current) => applyThreadChange(current, change, realReply.current?.id ?? null)));
  }, [feed]);
  /* The latest dispatch, for a reply that ends and sends the head of the queue. */
  const dispatchNow = useRef<((text: string, sent: ActiveCommand[], files: ChatAttachment[], context?: ContextItem[]) => void) | null>(null);
  const [starting, setStarting] = useState(false);
  /* Leaving the page stops the reply (the server keeps what arrived). Development's double mount unmounts and mounts at once, so the stop waits a tick and is skipped when the panel is still mounted. */
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const current = realReply.current;
      window.setTimeout(() => {
        if (mounted.current || !current) return;
        cancelAnimationFrame(current.frame);
        current.controller.abort();
      }, 0);
    };
  }, []);
  const paintReal = (current: RealReply) => {
    current.frame = 0;
    const { id, text } = current;
    setTree((tree) => updateMessage(tree, id, (message) => ({ ...message, text })));
  };
  /* The reply has ended one way or another: the composer is free, and the head of the queue goes next. */
  const endReal = (current: RealReply) => {
    cancelAnimationFrame(current.frame);
    if (realReply.current === current) realReply.current = null;
    setLiveId(null);
    const [next, ...rest] = queueNow.current;
    if (next) {
      setQueue(rest);
      dispatchNow.current?.(next.text, next.commands, next.attachments, next.context);
    }
  };
  const runReal = (request: ChatReplyRequest, replyId: string, promptId: string | null) => {
    if (!respond) return;
    const current: RealReply = { id: replyId, text: "", controller: new AbortController(), request, promptId, opened: false, frame: 0 };
    realReply.current = current;
    setLiveId(replyId);
    const live = () => realReply.current === current;
    const sink: ChatReplySink = {
      stored: (rowId) => {
        current.opened = true;
        if (promptId) setTree((tree) => updateMessage(tree, promptId, (message) => ({ ...message, rowId, stored: true, status: undefined, failure: undefined })));
      },
      notice: (message) => setTree((tree) => updateMessage(tree, replyId, (entry) => ({ ...entry, notice: message }))),
      sources: (sources) => {
        if (live()) setTree((tree) => updateMessage(tree, replyId, (entry) => ({ ...entry, sources: sources.length ? sources : undefined })));
      },
      delta: (text) => {
        if (!live()) return;
        current.opened = true;
        current.text += text;
        if (!current.frame) current.frame = requestAnimationFrame(() => paintReal(current));
      },
      done: (reply) => {
        if (!live()) return;
        setTree((tree) => updateMessage(tree, replyId, (message) => ({ ...message, text: reply.text || current.text, rowId: reply.rowId, stored: true, createdAt: reply.createdAt, ...(reply.sources ? { sources: reply.sources.length ? reply.sources : undefined } : {}) })));
        endReal(current);
      },
      failed: (failure) => {
        if (!live()) return;
        setTree((tree) => updateMessage(tree, replyId, (message) => ({ ...message, text: current.text, outcome: "failed", failure: failure.message, retryable: failure.retryable, rowId: failure.rowId ?? undefined, stored: failure.rowId !== null })));
        endReal(current);
      },
      tool: (tool) => {
        if (!live()) return;
        current.opened = true;
        setTree((tree) => updateMessage(tree, replyId, (message) => ({ ...message, tools: [...(message.tools ?? []), tool] })));
      },
      toolResult: (toolId, patch) => {
        if (!live()) return;
        setTree((tree) => updateMessage(tree, replyId, (message) => ({ ...message, tools: message.tools?.map((tool) => (tool.id === toolId ? { ...tool, ...patch } : tool)) })));
      },
    };
    respond(request, sink, current.controller.signal).catch((error: unknown) => {
      if (!live()) return;
      cancelAnimationFrame(current.frame);
      const message = error instanceof Error && error.message ? error.message : "The reply could not be started.";
      if (current.controller.signal.aborted) {
        /* Stopped: what arrived stays, marked Stopped; with nothing arrived the reply goes, and a question sent with it goes back into the composer. */
        if (current.text) {
          setTree((tree) => updateMessage(tree, replyId, (entry) => ({ ...entry, text: current.text, outcome: "stopped", stored: true })));
        } else {
          setTree((tree) => {
            const without = removeLeaf(tree, replyId);
            return promptId && request.kind === "send" ? removeLeaf(without, promptId) : without;
          });
          if (request.kind === "send") setDraft((draft) => (draft.trim() ? draft : request.text));
        }
      } else if (!current.opened && promptId && request.kind === "send" && keepInComposer?.(error)) {
        /* Refused, nothing stored, and the host keeps the question: it goes back into the composer to send later. */
        const prompt = treeNow.current.nodes[promptId]?.message;
        setTree((tree) => removeLeaf(removeLeaf(tree, replyId), promptId));
        setDraft((draft) => (draft.trim() ? draft : request.text));
        if (prompt) onRefused?.(error, prompt);
      } else if (!current.opened) {
        /* Refused before the stream began, so nothing was stored: the question says Not sent with the server's sentence, and the host decides the rest. */
        setTree((tree) => {
          const without = removeLeaf(tree, replyId);
          return promptId ? updateMessage(without, promptId, (entry) => ({ ...entry, status: "failed", failure: message })) : without;
        });
        if (promptId) {
          setNotice("Message not sent");
          const prompt = treeNow.current.nodes[promptId]?.message;
          if (prompt) onRefused?.(error, prompt);
        } else toast({ title: "Could not answer again", description: message, tone: "failure" });
      } else {
        /* The connection closed part way: what arrived stays, with the sentence and Try again. */
        setTree((tree) => updateMessage(tree, replyId, (entry) => ({ ...entry, text: current.text, outcome: "failed", failure: message, retryable: true })));
      }
      endReal(current);
    });
  };
  const stopReal = () => realReply.current?.controller.abort();
  /* A failed reply again: another version when part of it was stored, or else the question sent once more. */
  const retryReply = (message: ChatMessage) => {
    if (busy) return;
    if (message.rowId) {
      regenerate(message);
      return;
    }
    const parent = treeNow.current.nodes[message.id]?.parent;
    const prompt = parent ? treeNow.current.nodes[parent]?.message : null;
    if (!prompt || prompt.role !== "user") return;
    setTree((current) => removeLeaf(removeLeaf(current, message.id), prompt.id));
    dispatch(prompt.text, [], [], prompt.context ?? []);
  };

  /* Hands a sent turn to the host; a write it refuses or that fails marks the turn Not sent. */
  const deliver = (prompt: ChatMessage) => {
    const result = onSend?.(prompt.text, prompt);
    if (!(result instanceof Promise)) return;
    setNotice("");
    result.catch(() => {
      setTree((current) => updateMessage(current, prompt.id, (message) => ({ ...message, status: "failed" })));
      setNotice("Message not sent");
    });
  };
  const retrySend = (message: ChatMessage) => {
    if (respond) {
      if (busy) return;
      const replyId = nextId("a");
      setTree((current) => append(updateMessage(current, message.id, (entry) => ({ ...entry, status: undefined, failure: undefined })), { id: replyId, role: "assistant", text: "", createdAt: sentAt() }));
      runReal({ kind: "send", text: message.text, clientId: message.clientId ?? newClientMessageId(), context: message.context }, replyId, message.id);
      return;
    }
    setTree((current) => updateMessage(current, message.id, (entry) => ({ ...entry, status: undefined })));
    deliver({ ...message, status: undefined });
  };
  /* Takes a turn that was never sent out of the thread, with the reply under it. */
  const removeTurn = (message: ChatMessage) => {
    const replies = tree.nodes[message.id]?.children ?? [];
    if (realReply.current && replies.includes(realReply.current.id)) realReply.current.controller.abort();
    const stopped = live.current !== null && replies.includes(live.current.id);
    if (stopped) {
      live.current = null;
      setLiveId(null);
    }
    setTree((current) => removeLeaf(replies.reduce((next, child) => removeLeaf(next, child), current), message.id));
    /* The reply it stopped was what the queue waited for. */
    const [next, ...rest] = queue;
    if (stopped && next) {
      setQueue(rest);
      dispatch(next.text, next.commands, next.attachments, next.context);
    }
  };
  /* Whether the reader may delete a stored message: their own question, a reply to it, or any when they own the chat; never one still being written. */
  const mayDelete = (message: ChatMessage) => {
    if (!onDeleteMessage || !message.rowId || message.answering || message.status === "failed" || liveId === message.id) return false;
    if (deleteAny) return true;
    if (message.role === "user") return !message.author;
    const asked = tree.nodes[tree.nodes[message.id]?.parent ?? ""]?.message;
    return asked?.role === "user" && !asked.author;
  };
  const deleteAction = (message: ChatMessage) =>
    mayDelete(message) ? (
      <MessageAction
        label="Delete"
        disabled={busy}
        onClick={() => {
          const versions = message.role === "user" ? (tree.nodes[message.id]?.children ?? []).flatMap((child) => (tree.nodes[child]?.message?.role === "assistant" && tree.nodes[child]?.message?.rowId ? [tree.nodes[child].message as ChatMessage] : [])) : [];
          onDeleteMessage?.(message, [...versions, message]);
        }}
      >
        <Trash2 />
      </MessageAction>
    ) : null;
  /* A stored reply's thumb is saved at once and put back, with a toast, if the save fails; a simulated reply's stays local. */
  const changeFeedback = (message: ChatMessage, next: ReplyFeedback) => {
    const previous = feedback[message.id] ?? null;
    setFeedback((current) => ({ ...current, [message.id]: next }));
    if (!message.stored || !onReplyFeedback) return;
    onReplyFeedback(message, next).catch(() => {
      setFeedback((current) => ({ ...current, [message.id]: previous }));
      toast({ title: "Couldn't save your feedback", description: "The thumb is back as it was.", tone: "failure" });
    });
  };

  /* On a stored chat a new turn carries when it was sent, so it joins today's day separator rather than the last stored day. */
  const sentAt = () => (persisted ? new Date().toISOString() : undefined);

  /* Dispatch a message: it lands in the thread and its reply starts streaming under it. */
  const dispatch = (text: string, sent: ActiveCommand[], files: ChatAttachment[], context: ContextItem[] = []) => {
    const createdAt = sentAt();
    const prompt: ChatMessage = {
      id: nextId("u"),
      role: "user",
      text,
      commands: sent.map((command) => ({
        command: command.command,
        values: command.values,
      })),
      attachments: files.length > 0 ? files : undefined,
      context: context.length > 0 ? context : undefined,
      createdAt,
    };
    const replyId = nextId("a");
    if (respond) {
      /* The backend reads the question as text: its commands go first, one per line, as they were typed. A message that is only passages from the reader asks about them. */
      const asked = text || (context.length === 0 ? "" : context.every((item) => item.kind === "panel") ? (context.length === 1 ? "Look at this panel." : "Look at these panels.") : context.length === 1 ? "Explain this passage." : "Explain these passages.");
      const content = [commandLines(prompt.commands ?? [], availableCommands), asked].filter(Boolean).join("\n\n");
      const clientId = newClientMessageId();
      setTree((current) => append(append(current, { ...prompt, text: asked, clientId }), { id: replyId, role: "assistant", text: "", createdAt }));
      /* Images go with the question to the model (the host encodes them); other files went to the host as they were attached. */
      const images = files.filter((file) => file.type.startsWith("image/"));
      runReal({ kind: "send", text: content, clientId, context: context.length > 0 ? context : undefined, images: images.length > 0 ? images : undefined }, replyId, prompt.id);
      return;
    }
    const full = replyText();
    setTree((current) =>
      append(append(current, prompt), {
        id: replyId,
        role: "assistant",
        text: "",
        reasoning: "Analyzing your request.",
        createdAt,
      }),
    );
    stream(replyId, full, REPLY_MS);
    deliver(prompt);
  };

  /* The latest regenerate, for a host's command to answer a reply again. */
  const regenerateNow = useRef<((message: ChatMessage) => void) | null>(null);
  /* The host's command runs once per id, after the render that brought it. */
  const runCommand = useEffectEvent((next: NonNullable<ChatPanelProps["command"]>) => {
    if (next.kind === "send") {
      if (busy) setQueue((current) => [...current, { id: nextId("q"), text: next.text, commands: [], attachments: next.files ?? [], context: [] }]);
      else dispatch(next.text, [], next.files ?? []);
      return;
    }
    if (next.kind === "regenerate") {
      /* Another version of the newest stored reply, as its own Regenerate does. */
      const last = activePath(treeNow.current).at(-1);
      if (last?.role === "assistant" && last.rowId === next.rowId) regenerateNow.current?.(last);
      return;
    }
    const failed = [...activePath(treeNow.current)].reverse().find((message) => message.role === "user" && message.status === "failed");
    if (failed) retrySend(failed);
  });
  const ranCommand = useRef<number | null>(null);
  useEffect(() => {
    if (!command || ranCommand.current === command.id) return;
    ranCommand.current = command.id;
    runCommand(command);
  }, [command]);

  useLayoutEffect(() => {
    dispatchNow.current = dispatch;
  });

  /* One word burst of the arriving reply; the last one frees the composer, or sends the head of the queue. */
  const tick = useEffectEvent(() => {
    const current = live.current;
    if (!current) return;
    current.step += 1;
    const end = current.ends[Math.min(current.step, current.ends.length - 1)];
    const text = current.full.slice(0, end);
    const id = current.id;
    setTree((tree) => updateMessage(tree, id, (message) => ({ ...message, text })));
    if (current.step < current.ends.length - 1) return;
    live.current = null;
    setLiveId(null);
    /* A research run ends with a restore point after its reply. */
    if (research.current?.replyId === id) {
      research.current = null;
      setResearchReplyId(null);
      setCheckpoints((list) => [...list, { id: nextId("k"), nodeId: id, label: "Research run", at: Date.now() }]);
    }
    const [next, ...rest] = queue;
    if (next) {
      setQueue(rest);
      dispatch(next.text, next.commands, next.attachments, next.context);
    }
  });

  /* Deep research, full chat only: the prompt lands, the run asks for clarification, and its questions dock over the composer. */
  const askFirst = (prompt: ChatMessage) => {
    setTree((current) => append(current, prompt));
    setAgent("asking");
    setQuestionsOpen(true);
    later(() => setAgent("questions"), 900);
  };
  const setTool = (replyId: string, toolId: string, patch: Partial<ChatToolRun>) =>
    setTree((current) =>
      updateMessage(current, replyId, (message) => ({
        ...message,
        tools: message.tools?.map((tool) => (tool.id === toolId ? { ...tool, ...patch } : tool)),
      })),
    );
  /* A tool that runs: a moment approved, then running, then its output. When the last one settles the reply streams. */
  const settle = (toolId: string) => {
    const current = research.current;
    if (!current) return;
    current.pending.delete(toolId);
    if (current.pending.size === 0) stream(current.replyId, current.full, REPLY_MS);
  };
  const run = (replyId: string, tool: ChatToolRun) => {
    setTool(replyId, tool.id, { state: "input-available" });
    later(() => {
      setTool(replyId, tool.id, { state: "output-available" });
      settle(tool.id);
    }, tool.duration ?? 900);
  };
  const decide = (replyId: string, tool: ChatToolRun, decision: ApprovalDecision) => {
    if (decision === "always") allowed.current.add(tool.name);
    if (decision === "deny") {
      setTool(replyId, tool.id, { decision, state: "output-denied" });
      settle(tool.id);
      return;
    }
    setTool(replyId, tool.id, { decision, state: "approval-responded" });
    later(() => run(replyId, tool), 400);
  };

  /* The answers go in as one compact user turn, the questions move into the thread read only, and the research reply starts with its tools. */
  const startResearch = (answers: ClarifyingAnswers) =>
    new Promise<void>((resolve) =>
      later(() => {
        resolve();
        const questionsNode = nextId("q");
        const answerId = nextId("u");
        const replyId = nextId("a");
        const tools = researchTools(counter.current).map((tool): ChatToolRun =>
          allowed.current.has(tool.name) ? { ...tool, state: "input-available", decision: undefined } : tool,
        );
        const summary = researchQuestions
          .map((question) => `${question.prompt} ${clarifyingAnswerText(question, answers[question.id]) ?? "Skipped"}`)
          .join("\n");
        setTree((current) =>
          append(
            append(append(current, { id: questionsNode, role: "assistant", kind: "questions", text: "", questions: { items: researchQuestions, answers } }), { id: answerId, role: "user", text: summary }),
            { id: replyId, role: "assistant", text: "", reasoning: "Planning the search, then reading what the tools return.", tools },
          ),
        );
        setAgent(null);
        setResearchReplyId(replyId);
        research.current = { replyId, full: researchReply, pending: new Set(tools.map((tool) => tool.id)) };
        /* Tools already allowed for this chat run without asking. */
        for (const tool of tools) if (tool.decision === undefined) run(replyId, tool);
      }, 600),
    );

  /* Compaction, simulated (Axya has none): a restore point first, the busy marker, then a summary in place of the earlier turns on the thread's path. They stay in the tree, so restoring the restore point brings them back. */
  const compactConversation = () => {
    if (busy || path.length === 0) return;
    const summaryId = nextId("s");
    setCheckpoints((list) => [...list, { id: nextId("k"), nodeId: lastActiveId(tree), before: summaryId, label: "Before compaction", at: Date.now() }]);
    setCompacting(true);
    later(() => {
      setTree((current) => {
        const first = activeIds(current)[0];
        return first
          ? addSibling(current, first, {
              id: summaryId,
              role: "assistant",
              kind: "summary",
              text: "Earlier turns covered what 2402.01173 proves about the smallest eigenvalue gap, how its short-time comparison differs from the Erdős–Yau route, and the local law and rigidity it needs. This summary is simulated here: Axya does not compact conversations.",
            })
          : current;
      });
      setCompacting(false);
      /* Messages queued while it compacted go out now, in order, as they do after a reply. */
      const [next, ...rest] = queueNow.current;
      if (next) {
        setQueue(rest);
        dispatch(next.text, next.commands, next.attachments, next.context);
      }
    }, 1400);
  };
  const restoreTo = (checkpoint: ChatCheckpoint) => {
    scroller.keepInPlace(slotOf(tree, checkpoint.nodeId));
    setTree((current) => restore(current, checkpoint.nodeId));
  };
  /* The timer runs only while a reply arrives, and stops on unmount. */
  useEffect(() => {
    const current = live.current;
    if (!liveId || !current || current.id !== liveId) return;
    const timer = window.setInterval(tick, current.every);
    return () => window.clearInterval(timer);
  }, [liveId]);

  /* A new version of a reply streams in beside the earlier one, which stays one step away in its picker. */
  const regenerate = (message: ChatMessage) => {
    if (busy) return;
    const id = nextId("a");
    if (respond) {
      if (!message.rowId) return;
      scroller.keepInPlace(slotOf(tree, message.id));
      setTree((current) => addSibling(current, message.id, { id, role: "assistant", text: "", createdAt: sentAt() }));
      runReal({ kind: "regenerate", replyRowId: message.rowId, replyText: message.text }, id, null);
      return;
    }
    scroller.keepInPlace(slotOf(tree, message.id));
    setTree((current) =>
      addSibling(current, message.id, {
        id,
        role: "assistant",
        text: "",
        reasoning: message.reasoning ? "Reading the thread again." : undefined,
      }),
    );
    stream(
      id,
      assistant
        ? assistantReplies[(counter.current + 1) % assistantReplies.length]
        : regeneratedReplies[counter.current % regeneratedReplies.length],
      REGENERATE_MS,
    );
  };
  useLayoutEffect(() => {
    regenerateNow.current = regenerate;
  });

  /* An edited prompt is sent as a new version of that turn, and a new reply streams under it; the first wording and what followed it stay one step away. */
  const resend = (message: ChatMessage, text: string) => {
    const promptId = nextId("u");
    const replyId = nextId("a");
    const full = replyText();
    scroller.keepInPlace(slotOf(tree, message.id));
    /* The new version is the reader's own, sent now and kept in this session: it carries the original's files, chips, and context, never its stored row, its author, or a failed write. */
    const edited: ChatMessage = {
      id: promptId,
      role: "user",
      text,
      commands: message.commands,
      attachments: message.attachments,
      context: message.context,
      createdAt: sentAt(),
    };
    setTree((current) =>
      append(fork(current, message.id, edited), {
        id: replyId,
        role: "assistant",
        text: "",
        reasoning: "Analyzing your request.",
      }),
    );
    stream(replyId, full, REPLY_MS);
    restoreEdit.current = slotOf(tree, message.id);
    setEditing(null);
  };
  const cancelEdit = (message: ChatMessage) => {
    restoreEdit.current = slotOf(tree, message.id);
    setEditing(null);
  };
  /* Focus that was in a closed editor returns to that turn's Edit. */
  useLayoutEffect(() => {
    const slot = restoreEdit.current;
    if (editing !== null || !slot) return;
    restoreEdit.current = null;
    root.current
      ?.querySelector<HTMLElement>(`[data-message-id="${slot}"] .chat-prompt-edit`)
      ?.focus({ preventScroll: true });
  }, [editing]);

  /* Another version of a turn: the turn stays where it is on screen and the turns after it are the chosen branch's. */
  const pick = (id: string, index: number) => {
    const target = turnVersions(tree, id).versions[index];
    if (!target) return;
    scroller.keepInPlace(slotOf(tree, id));
    setTree((current) => select(current, id, versionsOf(current, target.id).index));
  };

  function send(prompt = draft) {
    if (prompt === draft && dictation.takeSend()) return;
    const text = prompt.trim();
    if (!text && activeCommands.length === 0 && attachments.items.length === 0 && contextItems.length === 0)
      return;
    /* Axya validates every chip before sending and expands the first that fails. */
    const results = activeCommands.map((command) => validateCommand(command));
    if (results.some((result) => !result.isValid)) {
      setActiveCommands((current) =>
        current.map((command, index) => ({
          ...command,
          validationState: results[index].isValid ? "valid" : "invalid",
          validationError: results[index].error,
        })),
      );
      const failing =
        activeCommands[results.findIndex((result) => !result.isValid)];
      setExpandedCommand(failing?.id ?? null);
      return;
    }
    if (onStart) {
      if (starting) return;
      const content = [commandLines(activeCommands.map((command) => ({ command: command.command, values: command.values })), availableCommands), text].filter(Boolean).join("\n\n");
      setStarting(true);
      onStart(content).then(
        () => {
          setDraft("");
          setActiveCommands([]);
          setSlash(null);
        },
        (error: unknown) => toast({ title: "Could not start the chat", description: error instanceof Error && error.message ? error.message : "Try again in a moment.", tone: "failure" }),
      ).finally(() => setStarting(false));
      return;
    }
    const sent = activeCommands;
    const files = attachments.take();
    taken.current.push(...files);
    const context = contextKey ? takeContextItems(contextKey) : [];
    setDraft("");
    setActiveCommands([]);
    setSlash(null);
    setDeclined(new Set());
    if (busy) {
      setQueue((current) => [
        ...current,
        {
          id: nextId("q"),
          text,
          commands: sent,
          attachments: files,
          context,
        },
      ]);
      return;
    }
    /* With Deep research on, a full chat asks its clarifying questions before it researches. */
    if (deepResearch && !compact && !assistant && !real) {
      const prompt: ChatMessage = {
        id: nextId("u"),
        role: "user",
        text,
        commands: sent.map((command) => ({ command: command.command, values: command.values })),
        attachments: files.length > 0 ? files : undefined,
        context: context.length > 0 ? context : undefined,
        createdAt: sentAt(),
      };
      askFirst(prompt);
      deliver(prompt);
      return;
    }
    dispatch(text, sent, files, context);
  }
  useDictatedSend(dictation, send);

  function pickCommand(command: SlashCommand) {
    if (!slash) return;
    /* Remove the typed "/query" and add the chip, expanded so its first parameter takes focus. */
    const cursor = textarea.current?.selectionStart ?? draft.length;
    const rest = draft.slice(0, slash.position) + draft.slice(cursor);
    setDraft(rest);
    /* A command that opens a page takes the words typed beside it there (Search papers searches them); the draft keeps them. */
    if (command.href) {
      setSlash(null);
      router.push(command.href(rest.replace(/\s+/g, " ").trim()));
      return;
    }
    const handled = command.immediate ? onImmediateCommand?.(command, rest.trim()) : false;
    if (handled) {
      /* The host used the typed words (a paper's id), so they leave the draft with the command. */
      if (handled === "took-text") setDraft("");
      setSlash(null);
      return;
    }
    const created: ActiveCommand = {
      id: `${command.id}-${nextId("c")}`,
      command: command.id,
      parameters: command.parameters,
      values: {},
      validationState: "idle",
    };
    setActiveCommands((current) => [...current, created]);
    setExpandedCommand(created.id);
    setSlash(null);
  }

  /* Editing a queued message brings its text, chips, and files back into the composer (the files as fresh attachments, the queued copies freed). */
  function editQueued(entry: QueuedMessage) {
    setQueue((current) => current.filter((item) => item.id !== entry.id));
    setDraft(entry.text);
    setActiveCommands(entry.commands);
    if (contextKey) entry.context.forEach((item) => addContextItem(contextKey, item));
    const files = entry.attachments.flatMap((item) => (item.file ? [item.file] : []));
    releaseAttachments(entry.attachments);
    if (files.length > 0) attachments.add(files);
    textarea.current?.focus();
  }
  function removeQueued(entry: QueuedMessage) {
    setQueue((current) => current.filter((item) => item.id !== entry.id));
    releaseAttachments(entry.attachments);
  }
  function moveQueued(id: string, direction: -1 | 1) {
    setQueue((current) => {
      const index = current.findIndex((item) => item.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  /* The context meter: the host's sample parts against the current model's window (lib/axya/Models.ts, `context` × 1000), full chat only. Once the thread's path opens on a compaction's summary, the earlier messages count only as much as the summary. Compact is offered from 80%. */
  const compacted = messages[0]?.kind === "summary";
  const meterModel = modelById(currentModel);
  const meterParts = contextWindow
    ? contextWindow.parts.map((part) => (compacted && part.key === "history" ? { ...part, tokens: Math.round(part.tokens * 0.12) } : part))
    : [];
  const meterLimit = (meterModel?.context ?? 0) * 1000;
  const meterUsed = meterParts.reduce((sum, part) => sum + Math.max(0, part.tokens), 0);
  const meter =
    contextWindow && !compact && !assistant
      ? {
          parts: meterParts,
          limit: meterLimit,
          model: meterModel?.name,
          warning: (meterLimit > 0 && meterUsed / meterLimit >= 0.8 && messages.length > 0 && contextWindow.state !== "loading") || compacting,
        }
      : null;

  /* A restore point in the thread: Current where the thread now ends; Restore asks first, then moves the end of the thread's path there, deleting nothing. */
  const lastId = path[path.length - 1];
  const checkpointRow = (checkpoint: ChatCheckpoint) => (
    <MessageRow key={checkpoint.id} id={checkpoint.id}>
      <Checkpoint
        label={checkpoint.label}
        at={checkpoint.at}
        current={checkpoint.nodeId === lastId}
        onRestore={() => restoreTo(checkpoint)}
        confirmDescription="Later messages stay in this chat as another version."
        disabled={busy}
      />
    </MessageRow>
  );

  /* A turn with the restore points drawn before and after it, and the note on a stored prompt whose reply was never stored. */
  const itemRows = (message: ChatMessage, index: number, items: readonly ChatMessage[]) => {
    const next = items[index + 1] ?? messages[messages.indexOf(message) + 1];
    return (
      <Fragment key={slotOf(tree, message.id)}>
        {checkpoints
          .filter((checkpoint) => checkpoint.before === message.id && !path.includes(checkpoint.nodeId))
          .map(checkpointRow)}
        {turnRow(message)}
        {message.stored && message.role === "user" && !message.replyDeleted && next?.role !== "assistant" && !(liveId && tree.nodes[message.id]?.children.includes(liveId)) && (
          <MessageRow id={`unsaved-${message.id}`}>
            <SystemMarker icon={<CircleAlert />}>Reply not saved</SystemMarker>
          </MessageRow>
        )}
        {checkpoints
          .filter((checkpoint) => checkpoint.nodeId === message.id)
          .map(checkpointRow)}
      </Fragment>
    );
  };
  /* The thread by day, for turns that carry when they were sent. */
  const days: { key: string; date?: string; items: ChatMessage[] }[] = [];
  for (const message of messages) {
    const key = message.createdAt ? dayKey(new Date(message.createdAt), "UTC") : null;
    const last = days[days.length - 1];
    if (last && (key === null || key === last.key)) last.items.push(message);
    else days.push({ key: key ?? "session", date: key ? message.createdAt : undefined, items: [message] });
  }

  /* The conversation map's ticks: one per turn, named by who spoke and how it opens. */
  const mapTurns: ConversationMapTurn[] = messages
    .filter((message) => !message.kind && message.text.trim())
    .map((message) => {
      const opening = message.text.replace(/[#*`>$|]/g, "").replace(/\s+/g, " ").trim();
      const who = message.role === "user" ? (message.author?.name ?? "You") : "Axya";
      return { id: slotOf(tree, message.id), kind: message.role, title: `${who}: ${opening.slice(0, 80)}`, preview: opening.slice(0, 240) };
    });

  /* On a shared chat, the user turns that open a run by someone other than the reader, which carry an author line. */
  const authorLines = new Set<string>();
  let lastAuthor: string | null = null;
  for (const message of messages) {
    if (message.role !== "user" || message.kind) continue;
    const name = message.author?.name ?? null;
    if (name && name !== lastAuthor) authorLines.add(message.id);
    lastAuthor = name;
  }

  /* One turn of the thread, keyed by its place in the tree so switching versions keeps it mounted. */
  const turnRow = (message: ChatMessage) => {
    const slot = slotOf(tree, message.id);
    const turn = turnVersions(tree, message.id);
    const version = (index: number) => turn.versions[index] ?? message;
    if (message.kind === "summary")
      return (
        <MessageRow id={slot}>
          <SystemMarker icon={<Layers />} summary={message.text}>
            Earlier messages summarized
          </SystemMarker>
        </MessageRow>
      );
    if (message.kind === "questions" && message.questions)
      return (
        <MessageRow id={slot} reply>
          <ClarifyingQuestions questions={message.questions.items} submitted={message.questions.answers} />
        </MessageRow>
      );
    if (message.role === "user")
      return (
        /* A sent prompt, the anchor a new send settles on: its versions slide through BranchView, and its actions sit under the bubble: the version picker stays while the prompt has versions, and Copy and Edit show on hover and focus (always on a screen with no hover). */
        /* Only the reader's own prompt settles near the top; someone else's in a shared chat arrives like a reply, followed at the live edge and counted in Jump to latest when the reader has scrolled up. */
        <MessageRow id={slot} anchor={!message.author} reply={Boolean(message.author)} className="chat-user-turn flex min-w-0 flex-col items-end gap-1.5 group/chat-user-turn">
          {message.author && authorLines.has(message.id) && <PersonLink profile={message.author} avatar="xs" />}
          {editing === message.id ? (
            <PromptEditor initial={message.text} onCancel={() => cancelEdit(message)} onSend={(text) => resend(message, text)} />
          ) : (
            <>
              <BranchView index={turn.index} className="w-full">
                {(index) => <PromptBody message={version(index)} onOpenSource={onOpenSource} onOpenPanel={onOpenPanel} />}
              </BranchView>
              {(message.text || turn.count > 1) && (
                <MessageActions className="justify-end [.chat-user-turn_&]:[&_.copy-button]:transition-[opacity,background-color,border-color,box-shadow]! [.chat-user-turn_&]:[&_.copy-button]:duration-(--motion-control-duration)! [.chat-user-turn_&]:[&_.copy-button]:ease-(--motion-ease)! [.chat-user-turn_&]:[&_.reply-action]:transition-[opacity,background-color,border-color,box-shadow]! [.chat-user-turn_&]:[&_.reply-action]:duration-(--motion-control-duration)! [.chat-user-turn_&]:[&_.reply-action]:ease-(--motion-ease)! group-hover/chat-user-turn:opacity-100! group-focus-within/chat-user-turn:opacity-100! [@media(hover:_hover)]:group-[:not(:hover,_:focus-within)]/chat-user-turn:[&_.copy-button]:opacity-0! [@media(hover:_hover)]:group-[:not(:hover,_:focus-within)]/chat-user-turn:[&_.reply-action]:opacity-0!">
                  <BranchPicker index={turn.index} count={turn.count} onIndexChange={(index) => pick(message.id, index)} noun="prompt" label="Prompt versions" disabled={busy} />
                  {message.text && <CopyButton text={message.text} label="Copy" copiedMessage="Prompt copied" />}
                  {/* Only the reader's own prompts can be edited; someone else's on a shared chat can be copied. */}
                  {message.text && !message.author && !real && (
                    <MessageAction label="Edit" className="chat-prompt-edit" disabled={busy} onClick={() => setEditing(message.id)}>
                      <Pencil />
                    </MessageAction>
                  )}
                  {deleteAction(message)}
                </MessageActions>
              )}
              {/* A write the database refused or that failed: the turn stays, with Retry and Remove. */}
              {message.status === "failed" && (
                <div className="flex flex-wrap items-center justify-end gap-1 type-small text-(--failure) light:text-[color-mix(in_oklch,var(--failure),var(--foreground)_20%)]">
                  <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                  <span className="me-1">{message.failure ? `Not sent. ${message.failure}` : "Not sent"}</span>
                  {(!real || lastId === message.id) && (
                    <Button variant="quiet" className="h-7 min-h-7 px-2" disabled={real && busy} onClick={() => retrySend(message)}>
                      Retry
                    </Button>
                  )}
                  <Button variant="quiet" className="h-7 min-h-7 px-2" onClick={() => removeTurn(message)}>
                    Remove
                  </Button>
                </div>
              )}
            </>
          )}
        </MessageRow>
      );
    const arriving = liveId === message.id || Boolean(message.answering);
    return (
      <MessageRow id={slot} reply>
        <Message from="assistant">
          <BranchView index={turn.index}>
            {(index) => (
              <ReplyBody
                message={version(index)}
                live={liveId === version(index).id || Boolean(version(index).answering)}
                onOpenSource={onOpenSource}
                onDecide={(tool, decision) => decide(version(index).id, tool, decision)}
                replyFrame={replyFrame}
                toolBody={toolBody}
              />
            )}
          </BranchView>
          {/* A reply on its way: the kit's thinking label, which carries its own polite status, where its actions will be. A research reply waiting on its tools has no actions yet. */}
          {/* A reply that failed part way keeps what arrived, with the server's sentence and Try again. */}
          {!arriving && message.outcome === "failed" && (
            <div className="flex flex-wrap items-center gap-1 type-small text-(--failure) light:text-[color-mix(in_oklch,var(--failure),var(--foreground)_20%)]" role="status">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              <span className="me-1">{message.failure ?? "The reply did not finish."}</span>
              {message.retryable !== false && lastId === message.id && (
                <Button variant="quiet" className="h-7 min-h-7 px-2" disabled={busy} onClick={() => retryReply(message)}>
                  Try again
                </Button>
              )}
            </div>
          )}
          {arriving ? (
            /* A reply someone else asked for says whose question it answers while it is written. */
            <TextShimmer text={message.answering ? `Axya is answering ${message.answering}` : "Generating response"} className="muted type-small" />
          ) : researchReplyId === message.id ? null : (
            <ReplyActions
              key={message.id}
              text={plainAnswer(plainStored(message.text))}
              versions={{ index: turn.index, count: turn.count, onIndexChange: (index) => pick(message.id, index), disabled: busy }}
              feedbackReasons={real ? undefined : feedbackReasons}
              onFeedbackReasons={real ? undefined : (reasons, note) => setFeedbackNotes((current) => ({ ...current, [message.id]: { reasons, note } }))}
              /* Another version is asked of the backend for the newest stored reply only, the one the next question will follow. */
              onRegenerate={!real ? () => regenerate(message) : message.rowId && lastId === message.id ? () => regenerate(message) : undefined}
              regenerateDisabled={busy}
              feedback={real ? undefined : (feedback[message.id] ?? null)}
              onFeedbackChange={real ? undefined : (next) => changeFeedback(message, next)}
              references={message.sources?.length}
              onReferences={message.sources && !compact ? () => setReferencesFor(message.id) : undefined}
            >
              {message.outcome === "stopped" && <span className="muted px-1 type-tiny">Stopped</span>}
              {/* The page simulates replies and the database stores only the user's turns, so a simulated reply on a stored chat says so, once, in the row. */}
              {!real && persisted && !message.stored && <span className="muted px-1 type-tiny">Not saved</span>}
              {replyAction?.(message)}
              {deleteAction(message)}
            </ReplyActions>
          )}
          {message.notice && <p className="muted m-0 type-tiny">{message.notice}</p>}
        </Message>
      </MessageRow>
    );
  };

  /* On Home the starters stand one above another, centered under the composer, each a pill with its glyph, its name, and a few muted words on what it does. */
  const suggestionList =
    suggestions.length > 0 && home ? (
      <ul className="m-0 flex list-none flex-col items-center gap-2 p-0" aria-label="Start with">
        {suggestions.map((suggestion) => (
          <li key={suggestion.label} className="max-w-full">
            <button
              type="button"
              className="inline-flex h-9 max-w-full items-center gap-2.5 rounded-full border border-line bg-surface ps-3 pe-4 type-small text-foreground transition-[background-color,border-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:border-[color-mix(in_oklch,var(--line),var(--foreground)_15%)] hover:bg-surface-hover"
              onClick={() => send(suggestion.prompt)}
            >
              {suggestion.icon && <span className="flex shrink-0 text-muted-foreground [&>svg]:size-4" aria-hidden="true">{suggestion.icon}</span>}
              <span className="shrink-0 font-medium">{suggestion.label}</span>
              {suggestion.detail && <Clamp className="muted min-w-0">{suggestion.detail}</Clamp>}
            </button>
          </li>
        ))}
      </ul>
    ) : suggestions.length > 0 ? (
      <Suggestions center={home}>
        {suggestions.map((suggestion) => (
          <Suggestion
            key={suggestion.label}
            onSelect={() => send(suggestion.prompt)}
          >
            {suggestion.label}
          </Suggestion>
        ))}
      </Suggestions>
    ) : null;

  return (
    /* Files can be dropped anywhere on the chat column; the overlay covers it while they are held over it and says why when they will be refused. */
    <div
      ref={root}
      className={cn(
        "chat-panel relative h-full min-h-0 @container/chat [&_.composer-input]:[field-sizing:content]",
        home
          ? "chat-panel-home grid grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] [&_.suggestion-card]:border-transparent! [&_.suggestion-card]:bg-transparent! [&_.suggestion-card]:text-muted-foreground! [&_.suggestion-card]:text-[13px]! [&_.suggestion-card:hover]:bg-surface-hover! [&_.suggestion-card:hover]:text-foreground!"
          : "flex flex-col",
        compact && "[&_.chat-reply]:text-[14px]! [&_.chat-reply]:leading-[1.6]! [&_.chat-bubble]:text-[14px]! [&_.chat-bubble]:leading-[1.6]!",
        className,
      )}
      {...(attaching ? attachments.dropProps : {})}
      onKeyDown={
        respond
          ? (event) => {
              if (event.key === "Escape" && !event.defaultPrevented && realReply.current) {
                event.preventDefault();
                stopReal();
              }
            }
          : undefined
      }
    >
      {/* A page in place of the empty thread (a project's overview) scrolls as a page, at the thread's width. */}
      {leadPage && lead && messages.length === 0 && !historyLoading ? (
        <ScrollFade className="min-h-0 flex-1" surface="background" innerClassName="mx-auto flex w-full max-w-280 flex-col gap-6 px-4 py-6 @min-[720px]/content:px-8">
          {lead}
        </ScrollFade>
      ) : (
      /* The thread scrolls through the shared MessageScroller: it follows the reply while the reader is at the bottom, settles a sent prompt near the top, and offers Jump to latest. Each turn's row is keyed by its place in the tree, so switching versions keeps it mounted. */
      <MessageScroller
        open={openAt}
        /* Busy only while a row is being written; a run waiting on the reader (its questions, a tool's approval) leaves the log free to announce. */
        streaming={liveId !== null || compacting || messages.some((entry) => Boolean(entry.answering))}
        overlay={compact || assistant ? undefined : <ConversationMap turns={mapTurns} />}
        state={historyLoading ? "loading" : "ready"}
        history={
          history && messages.length > 0 && !historyFailed
            ? {
                hasEarlier: earlier,
                onLoadOlder: () => loadOlder(),
              }
            : undefined
        }
        beginning={false}
        className={cn(!home && (assistant && messages.length === 0 ? "shrink-0" : "flex-1"))}
        surface={compact ? "panel" : "background"}
        viewportClassName={home ? "flex flex-col justify-end" : undefined}
        contentClassName={cn(
          "mx-auto flex w-full flex-col gap-6",
          /* Home keeps the narrower 960px column: its greeting and composer read best there, and too wide a line is hard to follow. */
          home
            ? "max-w-240 px-4 @min-[720px]/content:px-8 pt-4 pb-6"
            : compact
              ? "gap-4 px-3 py-4"
              : assistant
                ? "gap-5 px-5 py-5"
                : "max-w-280 px-4 @min-[720px]/content:px-8 py-6",
        )}
      >
        {/* A stored history that failed to load: the request's own failure, with Retry. */}
        {historyFailed ? (
          <Alert
            tone="failure"
            title="Could not load this chat"
            actions={
              history?.onRetry && (
                <Button onClick={history.onRetry}>
                  <RotateCw />
                  Retry
                </Button>
              )
            }
          >
            {history?.error ?? "The conversation could not be read. Nothing in it has changed."}
          </Alert>
        ) : historyLoading ? null : messages.length === 0 && lead ? (
          lead
        ) : messages.length === 0 ? (
          <div
            className={cn(
              "flex flex-col",
              /* Home's greeting stands twice as far above the composer as the column's own gap would put it. */
              home
                ? "items-center pb-8 align-center"
                : assistant
                  ? "items-start gap-4"
                  : "muted items-center gap-1 py-10 align-center type-small",
            )}
          >
            {emptyHero}
            {!emptyHero && emptyTitle && (
              <div
                className={
                  assistant ? "type-large font-semibold" : "type-base"
                }
              >
                {emptyTitle}
              </div>
            )}
            {!emptyHero && emptyDescription && (
              <div className={cn(assistant && "muted type-small")}>
                {emptyDescription}
              </div>
            )}
            {!home && suggestionList}
          </div>
        ) : null}
        {/* Turns that know their day (a stored history) sit under that day's separator, whose pill stays at the top while the day is on screen; turns from this session join the last day. */}
        {days.map((day) =>
          day.date ? (
            <DayMarker key={day.key} date={day.date} fadeAtRest className={compact ? "gap-4" : "gap-6"}>
              {day.items.map(itemRows)}
            </DayMarker>
          ) : (
            <Fragment key={day.key}>{day.items.map(itemRows)}</Fragment>
          ),
        )}
        {/* Deep research asking before it starts, and a compaction at work: polite statuses at the live edge. */}
        {agent === "asking" && (
          <MessageRow id="agent-status">
            <TextShimmer text="Asking for clarification" className="muted type-small" />
          </MessageRow>
        )}
        {compacting && (
          <MessageRow id="compacting">
            <SystemMarker busy>Compacting conversation</SystemMarker>
          </MessageRow>
        )}
      </MessageScroller>
      )}
      <div
        className={cn(
          "mx-auto w-full",
          home
            ? "max-w-240 px-4 @min-[720px]/content:px-8"
            : compact
              ? "px-3 pb-3"
              : assistant
                ? "px-5 pb-5"
                : "max-w-280 px-4 @min-[720px]/content:px-8 pb-6",
        )}
      >
        {/* A deep research run's questions, docked over the composer under a header that folds them away; the body stays mounted, inert while closed. */}
        {agent === "questions" && (
          <section className="mb-2 flex flex-col" aria-label="Clarifying questions">
            <button
              type="button"
              className="flex min-h-8 w-full items-center gap-2 px-2 type-small border-0 rounded-(--radius) bg-transparent text-muted-foreground [font-style:inherit] [font-variant:inherit] [font-weight:inherit] [font-stretch:inherit] [font-size:inherit] [font-family:inherit] leading-[inherit] cursor-pointer transition-[color,background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover hover:text-foreground"
              aria-expanded={questionsOpen}
              aria-controls={questionsId}
              onClick={() => setQuestionsOpen(!questionsOpen)}
            >
              <span className="min-w-0 flex-1 align-start font-medium">
                {researchQuestions.length} questions before research
              </span>
              <AnimatedIcon name="chevron-down" active={questionsOpen} size={14} />
            </button>
            <DisclosureBody open={questionsOpen} id={questionsId}>
              <div className="pt-1">
                <ClarifyingQuestions questions={researchQuestions} onSubmit={startResearch} />
              </div>
            </DisclosureBody>
          </section>
        )}
        {queue.length > 0 && (
          <section
            aria-label="Queued messages"
            className="mb-2 flex flex-col border border-line rounded-(--radius-tray) bg-panel"
          >
            <header className="flex items-center gap-2 px-3 py-2 border-b border-b-line text-muted-foreground">
              <span className="type-small font-medium">
                {queue.length} queued
              </span>
              <Clamp className="muted min-w-0 flex-1 type-tiny">
                Sends in order when the reply finishes
              </Clamp>
              <Button
                variant="quiet"
                onClick={() => {
                  queue.forEach((entry) => releaseAttachments(entry.attachments));
                  setQueue([]);
                }}
              >
                Clear
              </Button>
            </header>
            <ol className="flex flex-col">
              {queue.map((entry, index) => (
                <li
                  key={entry.id}
                  className="flex items-start gap-2 px-3 py-2 [&+&]:border-t [&+&]:border-t-[color-mix(in_oklch,var(--line)_50%,transparent)]"
                >
                  <Badge mono className="mt-1.5">
                    {index + 1}
                  </Badge>
                  <span className="min-w-0 flex-1 py-1.5">
                    {entry.commands.length > 0 && (
                      <CommandBadges
                        commands={entry.commands.map((command) => ({
                          command: command.command,
                          values: command.values,
                        }))}
                      />
                    )}
                    {entry.text && (
                      <Clamp lines={2} className="type-base">
                        {entry.text}
                      </Clamp>
                    )}
                    {entry.attachments.length > 0 && (
                      <span className="muted type-tiny">
                        {entry.attachments.length}{" "}
                        {entry.attachments.length === 1 ? "file" : "files"}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center">
                    <Button
                      icon
                      variant="quiet"
                      aria-label={`Move message ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => moveQueued(entry.id, -1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      icon
                      variant="quiet"
                      aria-label={`Move message ${index + 1} down`}
                      disabled={index === queue.length - 1}
                      onClick={() => moveQueued(entry.id, 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      icon
                      variant="quiet"
                      aria-label={`Edit message ${index + 1}`}
                      onClick={() => editQueued(entry)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      icon
                      variant="quiet"
                      aria-label={`Remove message ${index + 1}`}
                      onClick={() => removeQueued(entry)}
                    >
                      <X />
                    </Button>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {context && (
          <div className="flex flex-wrap items-center gap-1.5 pb-2">
            {context}
          </div>
        )}
        {/* Who else is typing on a shared chat; the status stays mounted so each change is announced. */}
        {typing && <TypingIndicator names={[...typing]} className="px-1 pb-1.5" />}
        {/* Files are attached by the button, a paste of files, or a drop anywhere on the chat column. */}
        {!composerBlock && composerNotice}
        {composerBlock ?? (
        <div className={cn("relative flex flex-col", composerClass)}>
          {slash && availableCommands && (
            <SlashMenu
              id={slashMenuId}
              commands={slash.commands}
              selectedIndex={slashIndex}
              onSelect={pickCommand}
            />
          )}
          {!slash && mentions.menu}
          {/* While a chip's option is being filled: its name and what it wants, or that it is required, and its choices (SlashCommands' OptionBar). */}
          {!slash && !mentions.open && optionFocus && (() => {
            const command = activeCommands.find((entry) => entry.id === optionFocus.commandId);
            const parameter = command?.parameters.find((entry) => entry.name === optionFocus.name);
            if (!command || !parameter) return null;
            return (
              <OptionBar
                parameter={parameter}
                missing={parameter.required && !command.values[parameter.name]?.trim() && command.validationState === "invalid"}
                highlight={choiceIndex}
                onChoose={(value) => updateCommand(command.id, { ...command.values, [parameter.name]: value })}
              />
            );
          })()}
          <ComposerAttachments
            attachments={attachments}
            className="px-1 pt-1"
            onEmptied={() => textarea.current?.focus()}
          />
          {contextKey && (
            <ContextChipList
              items={contextItems}
              className="px-1 pt-1"
              onRemove={(id) => removeContextItem(contextKey, id)}
              onOpen={
                onOpenSource
                  ? (item) => item.fileName && onOpenSource(passageSource(item))
                  : undefined
              }
              onEmptied={() => textarea.current?.focus()}
            />
          )}
          {activeCommands.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 px-1 pt-1">
              {activeCommands.map((command) => (
                <CommandChip
                  key={command.id}
                  command={command}
                  expanded={expandedCommand === command.id}
                  onExpand={() => setExpandedCommand(command.id)}
                  onCollapse={() => {
                    setOptionFocus((current) => (current?.commandId === command.id ? null : current));
                    setExpandedCommand((current) =>
                      current === command.id ? null : current,
                    );
                    /* A chip that closes with its required fields still empty reads as invalid, as in Axya. */
                    if (command.validationState === "idle")
                      updateCommand(command.id, command.values);
                  }}
                  onUpdate={(values) => updateCommand(command.id, values)}
                  onFocusOption={(name) => {
                    setOptionFocus(name ? { commandId: command.id, name } : null);
                    setChoiceIndex(0);
                  }}
                  onChoiceKey={(key) => {
                    const parameter = command.parameters.find((entry) => entry.name === optionFocus?.name);
                    const choices = parameter?.choices ?? [];
                    if (!parameter || !choices.length) return false;
                    if (key === "enter") {
                      const choice = choices[Math.min(choiceIndex, choices.length - 1)];
                      updateCommand(command.id, { ...command.values, [parameter.name]: choice.value });
                      return true;
                    }
                    setChoiceIndex((index) => (index + (key === "down" ? 1 : choices.length - 1)) % choices.length);
                    return true;
                  }}
                  onRemove={() => {
                    setActiveCommands((current) =>
                      current.filter((entry) => entry.id !== command.id),
                    );
                    if (expandedCommand === command.id)
                      setExpandedCommand(null);
                  }}
                />
              ))}
            </div>
          )}
          {/* One quiet offer between the chips and the field: the identifier becomes its command chip, whose validation is the only status, because nothing is fetched. Dismissing it leaves the text alone. */}
          {offered && (
            <div className="flex min-w-0 items-center gap-0.5 px-1 pt-1">
              <Button
                variant="quiet"
                className="h-7 min-h-7 min-w-0 gap-1.5 px-2 type-small"
                onClick={() => acceptOffer(offered)}
              >
                <Plus aria-hidden="true" />
                <Clamp className="min-w-0">
                  {offered.command === "arxiv" ? "Add arXiv" : "Add DOI"} {offered.value}
                </Clamp>
              </Button>
              <Tooltip content="Dismiss" labels>
                <Button
                  variant="quiet"
                  icon
                  className="size-7 min-h-7 [&>svg]:size-3.5"
                  aria-label="Dismiss"
                  onClick={() =>
                    setDeclined((current) => new Set(current).add(offered.value))
                  }
                >
                  <X />
                </Button>
              </Tooltip>
            </div>
          )}
          {suggest && <GhostMirror field={textarea} value={draft} ghost={ghost.shown} onGrow={growForGhost} />}
          {/* The open slash menu is this field's list: the highlighted command is its active descendant, so a screen reader follows the arrows. */}
          <textarea
            ref={textarea}
            aria-label="Message"
            aria-autocomplete={availableCommands ? "list" : undefined}
            aria-controls={slash && availableCommands ? slashMenuId : undefined}
            aria-activedescendant={
              slash && availableCommands && slash.commands[slashIndex]
                ? slashOptionId(slashMenuId, slash.commands[slashIndex].id)
                : undefined
            }
            {...(!slash ? mentions.aria : null)}
            className={cn(
              "resize-none px-2 py-2", composerInput,
              /* Two lines tall at rest in the chat (one and a bit beside a document), growing with the draft before it scrolls. */
              compact
                ? "min-h-11 max-h-40"
                : "min-h-18 max-h-80",
              (activeCommands.length > 0 ||
                attachments.items.length > 0 ||
                attachments.refusals.length > 0 ||
                (contextKey !== undefined && contextItems.length > 0) ||
                offered !== undefined) &&
                "pt-2",
            )}
            placeholder={
              busy && !compact && !assistant ? "Queue a message" : placeholder
            }
            value={draft}
            rows={1}
            onPaste={attaching ? attachments.onPaste : undefined}
            onSelect={suggest ? (event) => readCaret(event.currentTarget) : undefined}
            onFocus={suggest ? (event) => {
              setDraftFocused(true);
              readCaret(event.currentTarget);
            } : undefined}
            onBlur={suggest ? () => setDraftFocused(false) : undefined}
            onChange={(event) => {
              const value = event.target.value;
              setDraft(value);
              onDraftInput?.(value);
              if (suggest) readCaret(event.target);
              mentions.onInput(value, event.target.selectionStart ?? value.length);
              if (!availableCommands) return;
              const match = detectSlash(
                value,
                event.target.selectionStart ?? value.length,
                availableCommands,
              );
              setSlash(match);
              setSlashIndex(0);
            }}
            onKeyDown={(event) => {
              if (slash && availableCommands) {
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  setSlashIndex((index) =>
                    Math.min(slash.commands.length - 1, index + 1),
                  );
                  return;
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  setSlashIndex((index) => Math.max(0, index - 1));
                  return;
                }
                if (event.key === "Enter" || event.key === "Tab") {
                  event.preventDefault();
                  pickCommand(slash.commands[slashIndex]);
                  return;
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setSlash(null);
                  return;
                }
              }
              if (mentions.onKeyDown(event)) return;
              if (ghost.onKeyDown(event)) return;
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
          />
          {suggest && (
            <>
              <GhostAcceptBar completion={ghost} />
              <span className="sr-only" aria-live="polite">
                {ghost.announcement}
              </span>
            </>
          )}
          {/* A real composer's toolbar is one row at every width: the host folds its tools where it is narrow, and the model's name gives way before anything wraps. */}
          <div className={cn("flex min-h-(--control-height) items-center gap-1", real ? "@max-[480px]/chat:gap-0.5" : "flex-wrap", composerToolbar)}>
            {composerAdd ? composerAdd(attaching ? attachments : null) : attaching && <AttachButton attachments={attachments} />}
            {composerTools}
            {real && <DictationButton dictation={dictation} />}
            {!compact && !assistant && !real && (
              <>
                {/* Research modes are pressed buttons, not switches: on reads as a tinted plate, off as a quiet label. Still role=switch so the state is one attribute. */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={webSearch}
                  aria-label="Web search"
                  className={cn("inline-flex h-8 items-center gap-2 px-2.5 type-small", composerMode)}
                  onClick={() => {
                    setWebSearch(!webSearch);
                    onWebSearchChange?.(!webSearch);
                  }}
                >
                  <Globe className="size-4" aria-hidden="true" />
                  Web search
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={deepResearch}
                  aria-label="Deep research"
                  className={cn("inline-flex h-8 items-center gap-2 px-2.5 type-small", composerMode)}
                  onClick={() => {
                    setDeepResearch(!deepResearch);
                    onDeepResearchChange?.(!deepResearch);
                  }}
                >
                  <Telescope className="size-4" aria-hidden="true" />
                  Deep research
                </button>
              </>
            )}
            <DictationMeter dictation={dictation} className="flex-1" />
            {meter && (
              <>
                {meter.warning && (
                  <BusyButton
                    variant="quiet"
                    className="h-7 min-h-7 px-2 type-small"
                    state={compacting ? "busy" : "idle"}
                    busyLabel="Compacting"
                    aria-label="Compact conversation"
                    onClick={compactConversation}
                  >
                    Compact
                  </BusyButton>
                )}
                <ContextMeter
                  parts={meter.parts}
                  limit={meter.limit}
                  model={meter.model}
                  state={contextWindow?.state}
                  note="Sample counts"
                />
              </>
            )}
            {!compact &&
              (modelPicker ?? (
                <ModelPicker
                  value={currentModel}
                  onChange={(value) => {
                    setModel(value);
                    onModelChange?.(value);
                  }}
                />
              ))}
            {/* A reply streaming from the backend: Stop ends it (as Escape does), keeping what arrived. */}
            {respond && liveId !== null && (
              <Tooltip content="Stop" labels>
                <Button icon aria-label="Stop" className="[&>svg]:fill-current [&>svg]:size-3.5" onClick={stopReal}>
                  <Square />
                </Button>
              </Tooltip>
            )}
            {onStart ? (
              <BusyButton icon variant="primary" className={composerSend} aria-label="Send" state={starting ? "busy" : "idle"} busyLabel="Starting the chat" disabled={!canSubmit && !starting && dictation.phase !== "recording"} onClick={() => send()}>
                <ArrowUp />
              </BusyButton>
            ) : (
              <Tooltip content="Queue until the reply finishes" disabled={!busy}>
                <Button
                  icon
                  variant="primary"
                  className={composerSend}
                  aria-label={busy ? "Add to queue" : "Send"}
                  disabled={!canSubmit && dictation.phase !== "recording"}
                  onClick={() => send()}
                >
                  {busy ? <ListPlus /> : <ArrowUp />}
                </Button>
              </Tooltip>
            )}
          </div>
        </div>
        )}
      </div>
      {attaching && (
        <AttachmentDropOverlay
          drag={attachments.drag}
          reason={attachments.dragReason}
          label="Drop to attach to this chat"
        />
      )}
      {home && (
        <ScrollFade
          className="min-h-0"
          innerClassName="mx-auto max-w-240 px-4 @min-[720px]/content:px-8 py-6"
          surface="background"
        >
          {suggestionList}
        </ScrollFade>
      )}
      <span className="sr-only" role="status">
        {notice}
      </span>
      <ReferencesDialog
        open={referenced !== undefined}
        onClose={() => setReferencesFor(null)}
        entries={referenced?.sources ?? []}
        onOpenSource={
          onOpenSource
            ? (source) => {
                setReferencesFor(null);
                onOpenSource(source);
              }
            : undefined
        }
      />
    </div>
  );
}
