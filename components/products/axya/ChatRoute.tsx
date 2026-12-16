"use client";

import { BrandMark } from "@/components/products/Shared";
import { drawingAttachment, encodeImages } from "@/lib/axya/ChatImages";
import type { ChatAttachment } from "@razzui/ui/chat/Attachments";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Archive, ArchiveRestore, ArrowLeft, Bell, Ellipsis, FileText, GraduationCap, ListChecks, PenLine, Sigma, Telescope, Trash2 } from "@razzui/ui/icons";
import { BellOff, Flashcards } from "@/components/AxyaIcons";
import { Button } from "@razzui/ui/buttons/Button";
import { HeaderNavList, type HeaderMenu } from "@razzui/ui/navigation/HeaderNav";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { plainMath } from "@razzui/ui/content/Math";
import { EditableTitle } from "@razzui/ui/inputs/EditableTitle";
import { Skeleton } from "@/components/feedback/EmptyState";
import { ErrorPage } from "@razzui/ui/special/ErrorPage";
import { AcademicGreeting } from "@/components/products/axya/AcademicGreeting";
import { AxyaOnboardingFlow } from "@/components/products/axya/OnboardingFlow";
import { AxyaModelControl } from "@/components/products/axya/ModelPicker";
import { learnCommand, paperCommand, pathCommand, practiceCommand, promptCommands, reviewCommand, slashCommands } from "@/components/products/axya/SlashCommands";
import { startReview } from "@/lib/axya/learn/Review";
import { planLearningPath } from "@/lib/axya/learn/Paths";
import { PdfFetchDialog } from "@/components/products/axya/PdfFetchDialog";
import { paperAddress } from "@/components/products/axya/PdfAddress";
import { AxyaReadFailure, AxyaShell } from "@/components/products/axya/Shell";
import { ChatGone, ChatStar } from "@/components/products/axya/ChatGone";
import { ChatPanel, type ChatHistory, type ChatMessage, type ChatResponder, type ChatPanelProps, type ChatToolRun } from "@/components/products/axya/ChatPanel";
import type { Profile } from "@/components/people/ProfileHoverCard";
import { axyaStarters, type Starter } from "@/lib/axya/Starters";
import { ApiError } from "@/lib/api/http";
import { streamChatMessage, type NoKeyRefusal, type StreamRequest, type StreamSource } from "@/lib/api/stream";
import type { MessageDto, SourceDto } from "@/lib/dto/axya";
import type { ReferenceSource } from "@razzui/ui/content/References";
import { useShellControls, useShellActions } from "@razzui/ui/workspace/Shell";
import type { PdfGoTo } from "@/components/products/axya/PdfPanel";
import { fetchChatPaper, uploadChatPdfs } from "@/components/products/axya/PdfDocuments";
import { DeskBody, DeskHeader, DeskOpener, DeskRail, openAskedPanel, useDesk, type Desk } from "@/components/products/axya/panels/PanelDesk";
import { PanelOpenProvider, ReplyNoteAction, panelCommands, runPanelCommand } from "@/components/products/axya/panels/PanelOpen";
import { flushPanels, useChatPanels } from "@/lib/axya/panels/PanelStore";
import { addContextItem, highlightContextItem, type ContextItem } from "@/lib/axya/ContextItems";
import { MAX_UPLOAD_BYTES } from "@/lib/api/storage";
import { recordCommand, recordingPlace, transcriptItem, transcriptQuote, useChatMedia, type RecordingPlace } from "@/lib/axya/media/ChatSources";
import { startLecture } from "@/lib/axya/media/Recorder";
import { MEDIA_ACCEPT } from "@/lib/axya/media/Recordings";
import { fetchChat, listMessages, sourceOf as sourceOfRow, updateChat } from "@/lib/axya/AxyaApi";
import { mergeRows, threadFromRows } from "@/lib/axya/MessageTree";
import { chooseLocalTestModel, currentChatModel } from "@/lib/axya/ChatModels";
import { peekFirstMessage, startChatWithMessage, takeFirstMessage } from "@/lib/axya/ChatHandoff";
import { axyaMe, useAxyaMe } from "@/lib/axya/Me";
import { MentionPeople } from "@/components/products/axya/Mentions";
import { muteRow, useMutes } from "@/lib/axya/Notifications";
import { SEEK_PAGE, pagesBackTo } from "@/lib/axya/MessageJump";
import { useAxyaOnboardingDone } from "@/lib/axya/Onboarding";
import { canDeleteAxyaChat, trashAxyaChat, navigateAxya, noteAxyaChatActivity, noteAxyaChatRenamed, renameAxyaChat, updateAxyaChat, useAxyaSidebarState } from "@/lib/axya/SidebarState";
import { openEntry } from "@/lib/navigation";
import { PlanComposerNotice } from "@/components/products/axya/PlanNotices";
import { planLimitOf, type PlanLimitRefusal } from "@/lib/api/usage";
import { refreshPlanUsage } from "@/lib/axya/PlanUsage";
import { failureSentence, UNREACHABLE } from "@razzui/ui/lib/failure";
import { PresenceStack } from "@razzui/ui/people/Presence";
import { useChatLive } from "@/lib/axya/live/ChatLive";
import { deleteMessage } from "@/lib/axya/MessageDelete";
import { liveOf } from "@/lib/axya/live/LiveConnection";
import { FusionAgain, FusionReplyFrame, fusionBody } from "@/components/products/axya/fusion/FusionReply";
import { FusionComposerLine } from "@/components/products/axya/fusion/FusionPicker";
import { applyRunEvent, clearRun, endRun, isFusionEvent, ownRun, runNow, stoppedBlock, useFusionLive } from "@/lib/axya/fusion/FusionRuns";
import { fusionTail, plainAnswer } from "@/lib/axya/fusion/FusionFormat";
import { FoundSourcesProvider, liveFoundReference, withStoredSources } from "@/components/products/axya/research/FoundSources";
import { ResearchReplyFrame } from "@/components/products/axya/research/ResearchFrame";
import { SearchControl } from "@/components/products/axya/research/SearchControl";
import { LearnControl } from "@/components/products/axya/learn/LearnControl";
import { ArtifactHostProvider } from "@/components/products/axya/artifacts/ArtifactHost";
import { carryHomeLearn, chooseLearn, learnBody, requestLearnPhase } from "@/lib/axya/learn/LearnChoice";
import { AddFrom } from "@/components/products/axya/connections/AddFrom";
import { SOURCES_ITEM, fileItem, fileQuoteBody, linkedPlace, linkedSnippet, notePassage, type LinkedPlace } from "@/lib/axya/connections/ChatSources";
import { applySearchEvent, clearSearch, proposeResearch } from "@/lib/axya/research/ResearchApi";
import { useResearchLive } from "@/lib/axya/research/ResearchText";
import { carryHomeSearch, searchBody, searchChoiceOf } from "@/lib/axya/research/SearchChoice";
import { plainStored, readToolCalls, type StoredToolCall } from "@/lib/axya/research/StoredBlocks";
import { QuestionCard } from "@/components/products/axya/learn/QuestionCard";
import { LearnAssessment, LearnPlan } from "@/components/products/axya/learn/LearnPlan";
import { useLearnQuestions } from "@/lib/axya/learn/Questions";

/* The signed-in app's Home (a new chat) and chat pages: the kit's chat page (AxyaShell, the editable title and header menus, ChatPanel's thread and composer) on the backend. Home greets the person by first name over the centred composer and its starters; sending creates the chat (POST /chats, titled from the first words) and opens it, where the message is sent. A chat's page reads the chat (a 404 is the general error page inside the shell) and its messages thirty a page (Load older for the rest), and sends through the streamed route (lib/api/stream.ts): the question shows at once, the reply streams into the thread, Stop or Escape ends it, Regenerate asks for another version of the newest reply, and the version picker steps between them. A refusal before the stream marks the question Not sent with the server's sentence; when nothing can answer, the composer gives way to a card that says how to fix it. Sources, references, deep research, the context meter, attachments, shared-chat presence, editing a sent question, and the thumbs are not part of this page yet. */

/* Messages per page of a stored history. */
const HISTORY_PAGE = 30;

/* The model chosen in the composer, sent with every message. */
function chosenModel() {
  const choice = currentChatModel();
  return choice ? { provider: choice.provider, model: choice.model } : {};
}

/* A source as a reply's chips, its Sources row, and the References dialog read it, carrying its PDF and offsets so opening it marks the exact passage. */
type PassageSource = ReferenceSource & { pdfId?: string | null; start?: number | null; end?: number | null } & RecordingPlace & LinkedPlace;
function referenceOf(source: SourceDto): PassageSource {
  /* A moment of a recording carries its time in place of a page (media/ChatSources.tsx). */
  return { kind: "source", id: source.id, label: source.label, fileName: source.fileName, page: source.page ?? undefined, snippet: linkedSnippet(source, source.snippet), score: source.score ?? undefined, pdfId: source.pdfId, start: source.start, end: source.end, ...recordingPlace(source), ...linkedPlace(source) };
}
function liveReferenceOf(source: StreamSource): PassageSource {
  /* A web page or an index paper a grounded answer found (research/FoundSources.tsx). */
  const found = liveFoundReference(source as unknown as Parameters<typeof liveFoundReference>[0]);
  if (found) return found;
  return { kind: "source", id: `offered:${source.label}`, label: source.label, fileName: source.file_name, page: source.page ?? undefined, snippet: linkedSnippet({ fileId: source.source_file_id }, source.snippet), score: source.score ?? undefined, pdfId: source.pdf_id, start: source.start, end: source.end, ...recordingPlace({ recordingId: source.recording_id, startMs: source.start_ms, endMs: source.end_ms }), ...linkedPlace({ fileId: source.source_file_id, lineStart: source.line_start, lineEnd: source.line_end }) };
}
/* A question's quoted passages as the reference cards it shows. */
function quoteItemOf(source: SourceDto): ContextItem {
  const spoken = transcriptItem(source);
  if (spoken) return spoken;
  if (source.fileId) return { id: source.id, kind: "file", text: source.snippet, fileName: source.fileName, fileId: source.fileId, lineStart: source.lineStart, lineEnd: source.lineEnd, page: source.page ?? undefined };
  return { id: source.id, kind: "highlight", text: source.snippet, fileName: source.fileName, page: source.page ?? 1, pdfId: source.pdfId ?? undefined, highlightId: source.highlightId ?? undefined, start: source.start, end: source.end };
}

/* A stored message as a turn of the thread: its row, when it was sent, its question (for versions), how a reply ended, its sources (a reply's cited sources, a question's quoted passages), and who asked when it was someone else on a shared chat. */
function storedMessage(dto: MessageDto, meId: string | null): ChatMessage {
  const someoneElse = dto.role === "user" && dto.author && meId && dto.author.id !== meId;
  const research = dto.role === "assistant" && dto.content.includes("```research\n");
  const author: Profile | undefined = someoneElse && dto.author ? { name: dto.author.name, handle: dto.author.username, initials: dto.author.initials, stats: { contributions: 0, solved: 0, followers: 0 } } : undefined;
  return {
    id: dto.id,
    rowId: dto.id,
    stored: true,
    role: dto.role,
    text: dto.content,
    createdAt: dto.createdAt,
    parentRowId: dto.role === "assistant" ? (dto.parentId ?? undefined) : undefined,
    /* A research run says how it ended itself (research/ResearchFrame.tsx), so it carries no reply outcome or Try again. */
    outcome: dto.role === "assistant" && dto.status !== "complete" && !research ? dto.status : undefined,
    failure: dto.role === "assistant" && dto.status === "failed" && !research ? "The reply failed part way." : undefined,
    retryable: dto.status === "failed" && !research ? true : undefined,
    replyDeleted: dto.replyDeleted || undefined,
    author,
    /* The images sent with a question, shown again as they were sent. */
    attachments: dto.role === "user" && dto.images.length ? dto.images.map((image, index) => ({ id: image.id, name: `Image ${index + 1}`, size: 0, type: image.type, url: image.url })) : undefined,
    /* The tools it called (backend tools/tools-format.ts), drawn as they were while it streamed. */
    tools: dto.role === "assistant" && dto.content.includes("```tools\n") ? readToolCalls(dto.content).map(storedToolRun) : undefined,
    /* With the web pages, index papers, and research sources its stored block carries (research/FoundSources.tsx). */
    sources: dto.role === "assistant" ? withStoredSources(dto.sources.length ? dto.sources.filter((source) => !source.quote).map(referenceOf) : undefined, dto.content, dto.id) : undefined,
    context: dto.role === "user" && (dto.sources.some((source) => source.quote) || dto.panels?.length) ? [...dto.sources.filter((source) => source.quote).map(quoteItemOf), ...(dto.panels ?? []).map(panelItemOf)] : undefined,
  };
}

/* A stored tool call as the ToolCall row it was while the reply streamed. A long answer is not kept, so its row shows the summary alone. */
function storedToolRun(call: StoredToolCall): ChatToolRun {
  return { id: call.id, name: call.name, title: call.title, kind: "mcp", source: call.source, summary: call.ok ? `${call.summary}${call.summary ? ", " : ""}${call.result}` : call.result, args: call.args, argsLanguage: "json", output: call.output_cut ? undefined : (call.output ?? undefined), duration: call.duration_ms, state: call.ok ? "output-available" : "output-error" };
}

/* The version a sent panel chip carried, from its id (`panel-<id>-<version>`, below); null for a chip on the composer. */
function panelVersionOf(item: ContextItem): number | null {
  const match = /^panel-[0-9a-f-]{36}-(\d+)$/i.exec(item.id);
  return match ? Number(match[1]) : null;
}

/* A panel a question carried, as the chip it shows: its title, and the part selected or the version asked about. */
function panelItemOf(panel: NonNullable<MessageDto["panels"]>[number]): ContextItem {
  return { id: `panel-${panel.id}-${panel.versionNumber}`, kind: "panel", panel: panel.title, panelId: panel.id, text: panel.selection ?? panel.title, preview: panel.selection ? `Selected: ${panel.selection.replace(/\s+/g, " ").slice(0, 120)}` : `Version ${panel.versionNumber}${panel.deleted ? ", since deleted" : ""}` };
}

/* The passages a question carries from the reader, as the stream's quotes. */
function quotesOf(context: ContextItem[] | undefined) {
  const quotes = (context ?? []).flatMap<NonNullable<StreamRequest["quotes"]>[number]>((item) => {
    /* A stretch of a recording's transcript goes with its recording and its times, and lines of a linked file with the file and its lines. */
    const spoken = transcriptQuote(item);
    if (spoken) return [spoken];
    const lines = fileQuoteBody(item);
    return lines ? [lines] : item.pdfId && item.text.trim() ? [{ pdf_id: item.pdfId, page: item.page ?? 1, text: item.text.slice(0, 4000), ...(item.highlightId && /^[0-9a-f-]{36}$/i.test(item.highlightId) ? { highlight_id: item.highlightId } : {}) }] : [];
  });
  return quotes.length ? quotes.slice(0, 5) : undefined;
}

/* The panels a question carries from beside the chat, with the part selected in each. */
function panelsOf(context: ContextItem[] | undefined) {
  const panels = (context ?? []).flatMap((item) => (item.kind === "panel" && item.panelId ? [{ panel_id: item.panelId, ...(item.selection ? { selection: item.selection.slice(0, 20_000) } : {}) }] : []));
  return panels.length ? panels.slice(0, 4) : undefined;
}

/* The paper the address asks the reader to open (`?pdf=<id>&page=<n>&at=<start>-<end>`, as the library's Open in the reader and a source from another chat write it). */
function paperFromAddress(params: URLSearchParams): PdfGoTo | null {
  const pdfId = params.get("pdf");
  if (!pdfId || !/^[0-9a-f-]{36}$/i.test(pdfId)) return null;
  const page = Number(params.get("page"));
  const at = /^(\d+)-(\d+)$/.exec(params.get("at") ?? "");
  return { id: 1, pdfId, fileName: "", page: Number.isInteger(page) && page > 0 ? page : 1, ...(at && Number(at[2]) > Number(at[1]) ? { start: Number(at[1]), end: Number(at[2]) } : {}) };
}

/* Once read, the paper's part of the address goes, so a reload opens the reader as it is then; `panel=pdf` stays. */
function forgetPaperAddress() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("pdf")) return;
  for (const name of ["pdf", "page", "at"]) url.searchParams.delete(name);
  url.searchParams.set("panel", "pdf");
  window.history.replaceState(window.history.state, "", url);
}

/* The streamed route as ChatPanel's responder: the question (or a regenerate) goes out with the chosen model, and each event is handed to the thread. A question that carries panels first saves what is unsaved in them, so the model reads what is on screen. */
function responderFor(chatId: string): ChatResponder {
  return async (request, sink, signal) => {
    const panels = request.kind === "send" ? panelsOf(request.context) : undefined;
    if (panels) await flushPanels(panels.map((panel) => panel.panel_id));
    /* Fusion when it is on, or how this reply's "Answer again" asked it; else the chosen model. */
    const asking = fusionBody(request) ?? chosenModel();
    /* Deep research: the question becomes a plan that waits for approval (research/ResearchFrame.tsx), through its own route. */
    if (request.kind === "send" && searchChoiceOf(chatId) === "research" && !("fusion" in asking)) {
      const planned = await proposeResearch(chatId, { content: request.text, client_message_id: request.clientId, ...chosenModel() }, liveOf(chatId)?.current.connectionId);
      sink.stored(planned.user_message.id);
      sink.done({ rowId: planned.assistant_message.id, text: planned.assistant_message.content, createdAt: planned.assistant_message.created_at });
      noteAxyaChatActivity(chatId);
      return;
    }
    /* Regenerate on a research run researches its question again: a new plan beside the old run, waiting for approval like the first. */
    if (request.kind === "regenerate" && request.replyText?.includes("```research\n")) {
      const planned = await proposeResearch(chatId, { regenerate_of: request.replyRowId, ...chosenModel() }, liveOf(chatId)?.current.connectionId);
      sink.done({ rowId: planned.assistant_message.id, text: planned.assistant_message.content, createdAt: planned.assistant_message.created_at });
      noteAxyaChatActivity(chatId);
      return;
    }
    /* Search before answering when the composer's Search control is on (research/SearchControl.tsx); a fusion never searches. */
    const search = "fusion" in asking ? {} : searchBody(chatId);
    clearSearch(chatId);
    /* Learning mode when the composer's Learn control is on (learn/LearnControl.tsx). */
    const learn = learnBody(chatId);
    /* Images with the question, scaled down and encoded here (lib/axya/ChatImages.ts). */
    const images = request.kind === "send" && request.images?.length ? await encodeImages(request.images) : [];
    const body = request.kind === "send" ? { content: request.text, client_message_id: request.clientId, quotes: quotesOf(request.context), panels, ...asking, ...search, ...learn, ...(images.length ? { images } : {}) } : { regenerate_of: request.replyRowId, ...asking, ...search, ...learn };
    const fused = ownRun(chatId);
    /* The others in the chat see the question and the reply through the live connection; this page reads them from its own stream, so the server leaves its connection out. */
    const live = liveOf(chatId);
    live?.stopTyping();
    try {
      await streamChatMessage(chatId, body, {
        signal,
        live: live?.current.connectionId,
        onEvent: (event) => {
          /* A fusion's drafts go to its lanes (fusion/FusionLanes.tsx); its answer arrives as text like any reply's. */
          if (isFusionEvent(event)) applyRunEvent(fused, event);
          else if ((event as { type: string }).type === "search") applySearchEvent(chatId, event as unknown as { type: string } & Record<string, unknown>);
          else if (event.type === "meta") {
            clearRun(fused);
            sink.stored(event.user_message_id);
          } else if (event.type === "notice") sink.notice(event.message);
          else if (event.type === "sources") sink.sources(event.sources.map(liveReferenceOf));
          else if (event.type === "text") sink.delta(event.delta);
          else if (event.type === "tool") sink.tool?.({ id: event.id, name: event.name, title: event.title, kind: "mcp", source: event.source, summary: event.summary, args: event.args, argsLanguage: "json", state: "input-available" });
          else if (event.type === "tool_result") sink.toolResult?.(event.id, { state: event.ok ? "output-available" : "output-error", summary: event.summary, output: event.output ?? undefined, duration: event.duration_ms });
          else if (event.type === "done") {
            const cited = event.assistant_message.sources;
            sink.done({ rowId: event.assistant_message.id, text: event.assistant_message.content, createdAt: event.assistant_message.created_at, sources: withStoredSources(cited ? cited.map((row) => referenceOf(sourceOfRow(row, event.assistant_message.id))) : undefined, event.assistant_message.content, event.assistant_message.id) });
            noteAxyaChatActivity(chatId);
            void refreshPlanUsage();
            clearRun(fused);
          } else if (event.type === "error") {
            /* A fused reply that failed keeps its drafts: the block stored with it goes after what arrived. */
            const tail = fusionTail(event.assistant_message?.content ?? "");
            if (tail) sink.delta(tail);
            endRun(fused);
            sink.failed({ message: event.message, retryable: event.retryable, rowId: event.assistant_message?.id ?? null });
            void refreshPlanUsage();
          }
        },
      });
    } catch (error) {
      /* Stopped part way through a fusion: the drafts that arrived stay with the reply, as the server keeps them. */
      const run = runNow(fused);
      if (signal.aborted && run && run.phase !== "ended") sink.delta(stoppedBlock(run));
      endRun(fused);
      throw error;
    }
  };
}

/* The slash commands of a chat: the ones that go with a message, and the ones that make a panel on the desk at once. */
const chatCommands = [...promptCommands, ...panelCommands, paperCommand, learnCommand, practiceCommand, reviewCommand, pathCommand, recordCommand, ...slashCommands];

/* Runs a panel command from inside the shell, opening the pane on what it made; Add a paper fetches the paper named beside it into the reader at once, or opens the dialog to name one. A viewer's chat offers neither. */
function useImmediateCommand(desk: Desk, askForPaper: (text: string) => void, send: (text: string) => void) {
  const { openRight } = useShellActions();
  return (command: { id: string }, text: string): boolean | "took-text" => {
    /* Review: practice on what the person's answers showed they are shaky on, from their knowledge graph, in learning mode's practice. */
    if (command.id === "review") {
      void startReview(text, (message) => {
        chooseLearn(desk.chatId, true);
        requestLearnPhase(desk.chatId, "practice");
        send(message);
      });
      return "took-text";
    }
    /* Plan a learning path: the goal typed beside the command becomes a project of learning chats, which opens when it is planned. */
    if (command.id === "path") {
      planLearningPath(text);
      return "took-text";
    }
    /* Learn and Practice turn learning mode on for the chat and move it to measuring a new subject or to practice problems on it, with the subject typed beside the command. */
    if (command.id === "learn" || command.id === "practice") {
      chooseLearn(desk.chatId, true);
      requestLearnPhase(desk.chatId, command.id === "learn" ? "probe" : "practice");
      const subject = text.trim().replace(/[.!?]+$/, "");
      const verb = command.id === "learn" ? "learn" : "practice";
      send(subject ? `I'd like to ${verb} ${subject}.` : `I'd like to ${verb}.`);
      return "took-text";
    }
    /* Record a lecture opens the recordings and starts the recorder there. */
    if (command.id === "record") {
      desk.select("media");
      openRight();
      void startLecture(desk.chatId, axyaMe()?.id ?? null);
      return true;
    }
    if (command.id !== "paper") return runPanelCommand(command.id, desk, openRight);
    const address = paperAddress(text);
    if (!address) {
      askForPaper(text);
      return "took-text";
    }
    fetchChatPaper(desk.chatId, address);
    desk.select("pdf");
    openRight();
    return "took-text";
  };
}

/* The chat column inside the shell, where the panel commands and the reply actions can reach the desk. */
function DeskChatPanel({ desk, onAgain, onLearnerAnswer, ...props }: ChatPanelProps & { desk: Desk; onAgain: (rowId: string) => void; onLearnerAnswer: (text: string, files?: ChatAttachment[]) => void }) {
  const me = useAxyaMe().user?.id ?? null;
  /* Learning mode's questions and problems, drawn as cards in their tool rows; once every question of a reply is answered, the answers go on as the learner's next message. */
  const questions = useLearnQuestions(desk.chatId);
  /* Drawings answered on cards wait here until every question of the reply is answered, then go with the learner's next message as images. */
  const drawings = useRef<ChatAttachment[]>([]);
  const { openRight } = useShellActions();
  const [asking, setAsking] = useState<{ text: string; key: number } | null>(null);
  /* Text an artifact hands to the composer (a finished quiz's Send my answers). */
  const [insert, setInsert] = useState<ChatPanelProps["insert"]>(null);
  const handOff = useCallback((text: string) => setInsert((current) => ({ id: (current?.id ?? 0) + 1, text })), []);
  const artifactHost = useMemo(() => ({ chatId: desk.chatId, toComposer: handOff }), [desk.chatId, handOff]);
  const immediate = useImmediateCommand(desk, (text) => setAsking((current) => ({ text, key: (current?.key ?? 0) + 1 })), onLearnerAnswer);
  const panels = useChatPanels(desk.chatId);
  /* A panel chip on a sent message opens that panel, at the version the message carried when it has moved on since. */
  const openPanel = (item: ContextItem) => {
    if (!item.panelId) return;
    if (openAskedPanel(desk, panels.panels, item.panelId, panelVersionOf(item))) openRight();
  };
  return (
    <PanelOpenProvider desk={desk}>
      <ArtifactHostProvider value={artifactHost}>
      {/* A paper a source card adds to the chat opens in the reader. */}
      <FoundSourcesProvider
        chatId={desk.chatId}
        canAdd={props.composerBlock === undefined}
        openReader={() => {
          desk.select("pdf");
          openRight();
        }}
      >
      {/* The people a message here can name with "@" (Mentions.tsx). */}
      <MentionPeople chatId={desk.chatId} me={me}>
      <ChatPanel
        {...props}
        insert={insert}
        commands={chatCommands}
        onImmediateCommand={immediate}
        onOpenPanel={openPanel}
        replyAction={(message) =>
          message.role === "assistant" && message.text.trim() && !message.outcome ? (
            <>
              <FusionAgain message={message} onAgain={onAgain} />
              <ReplyNoteAction text={plainAnswer(plainStored(message.text))} />
            </>
          ) : null
        }
        toolBody={(_message, tool) => {
          if (tool.source !== "Learning mode") return null;
          /* A concluded problem now shows its solution: the list is read again. */
          if (tool.name === "conclude" && tool.state === "output-available") questions.state(`conclude:${tool.id}`);
          /* The plan as the trail to the goal, and the assessment that ended measuring, in their rows (learn/LearnPlan.tsx). */
          if (tool.name === "plan" && tool.state === "output-available") return <LearnPlan plan={(tool.args ?? {}) as Record<string, unknown>} questions={questions.all} />;
          if (tool.name === "assessment" && tool.state === "output-available") return <LearnAssessment assessment={(tool.args ?? {}) as Record<string, unknown>} />;
          if (tool.name !== "ask" && tool.name !== "problem") return null;
          /* A question the server refused (the row says why) has nothing to answer. */
          if (tool.state === "output-error") return null;
          return (
            <QuestionCard
              callId={tool.id}
              name={tool.name}
              question={(tool.args ?? {}) as Record<string, unknown>}
              state={questions.state(tool.id)}
              onAnswer={async (answer, drawing) => {
                const image = drawing ? await drawingAttachment(drawing) : null;
                const next = await questions.answer(tool.id, answer);
                if (image) drawings.current.push(image);
                if (next) onLearnerAnswer(next, drawings.current.splice(0));
              }}
              onHint={() => questions.hint(tool.id)}
            />
          );
        }}
        /* A fused reply's lanes while it is written, then its comparison over the answer (fusion/FusionReply.tsx). */
        replyFrame={(message, live, body) => (
          <ResearchReplyFrame chatId={desk.chatId} message={message} live={live} onOpenSource={props.onOpenSource}>
            <FusionReplyFrame chatId={desk.chatId} message={message} live={live}>
              {body}
            </FusionReplyFrame>
          </ResearchReplyFrame>
        )}
        /* The paperclip and Add from GitHub, Google Drive, or Dropbox, one menu where the chat is narrow; what is added shows on the desk (connections/AddFrom.tsx). */
        composerAdd={(attachments) => (
          <AddFrom
            owner={{ chatId: desk.chatId }}
            attachments={attachments}
            onAdded={() => {
              desk.select(SOURCES_ITEM);
              openRight();
            }}
          />
        )}
        composerTools={
          <>
            <SearchControl chatId={desk.chatId} />
            <LearnControl chatId={desk.chatId} />
          </>
        }
      />
      </MentionPeople>
      <PdfFetchDialog
        key={asking?.key ?? 0}
        open={asking !== null}
        initialText={asking?.text ?? ""}
        chatId={desk.chatId}
        onClose={() => setAsking(null)}
        onAdded={() => {
          desk.select("pdf");
          openRight();
        }}
      />
      </FoundSourcesProvider>
      </ArtifactHostProvider>
    </PanelOpenProvider>
  );
}

/* Home: a new chat. */
/* The glyph each Home starter wears (lib/axya/Starters.ts names them). */
const starterIcons: Record<Starter["icon"], ReactNode> = {
  paper: <FileText />,
  proof: <Sigma />,
  search: <Telescope />,
  check: <ListChecks />,
  learn: <GraduationCap />,
  cards: <Flashcards />,
  lean: <BrandMark brand="lean" />,
  write: <PenLine />,
};

export function AxyaNewChatPage() {
  const me = useAxyaMe();
  /* The welcome flow opens once per browser, as it always has (lib/axya/Onboarding.ts). */
  const onboardingDone = useAxyaOnboardingDone(null);
  const [welcomeClosed, setWelcomeClosed] = useState(false);
  return (
    <AxyaShell active="new">
      <ChatPanel
        key="home"
        commands={[...promptCommands, ...slashCommands]}
        attach={false}
        modelPicker={<AxyaModelControl />}
        onStart={(text) => startChatWithMessage(text)}
        composerTools={
          <>
            <SearchControl chatId={null} />
            <LearnControl chatId={null} />
          </>
        }
        composerNotice={
          <>
            <FusionComposerLine />
            <PlanComposerNotice />
          </>
        }
        emptyHero={<AcademicGreeting name={me.user?.firstName} />}
        suggestions={axyaStarters.map((starter) => ({ ...starter, icon: starterIcons[starter.icon] }))}
      />
      <AxyaOnboardingFlow open={!onboardingDone && !welcomeClosed} account={null} onClose={() => setWelcomeClosed(true)} onComplete={() => setWelcomeClosed(true)} />
    </AxyaShell>
  );
}

type ChatMeta = { status: "loading" } | { status: "missing" } | { status: "error"; message: string } | { status: "ready"; title: string; ownerId: string | null; archived: boolean; starred: boolean; project: { id: string; title: string } | null };

/* When nothing can answer: the composer gives way to this card, with what fixes it. */
function NoKeyCard({ refusal, onLocal }: { refusal: NoKeyRefusal; onLocal: () => void }) {
  return (
    <div className="flex flex-col gap-3 border border-line rounded-(--radius-tray) bg-panel px-4 py-4 shadow-(--lit-drop)" role="status">
      <p className="m-0 type-small">{refusal.message}</p>
      <div className="flex flex-wrap items-center gap-2">
        {refusal.can_store_keys !== false && (
          <Button variant="primary" onClick={() => openEntry("axya-settings", "models")}>
            Add an API key
          </Button>
        )}
        {refusal.upgrade && (
          <Button onClick={() => openEntry("axya-settings", "billing")}>Upgrade</Button>
        )}
        {refusal.local_model && (
          <Button variant="quiet" onClick={onLocal}>
            Use the local test model
          </Button>
        )}
      </div>
    </div>
  );
}

/* The way back to the project a chat belongs to, at the start of the header as a document page has it. */
function BackToProject({ project }: { project: { id: string; title: string } }) {
  return (
    <Tooltip content={`Back to ${plainMath(project.title)}`} labels>
      <Button icon variant="quiet" onClick={() => navigateAxya("project", project.id)}>
        <ArrowLeft className="rtl:-scale-x-100" />
      </Button>
    </Tooltip>
  );
}

/* The end of a chat's header: who else is here, then the chat's menu as a quiet button. A phone has the same rows in its menu sheet, so the button stays out of that sheet. */
function ChatHeaderActions({ people, sections }: { people: { id: string; name: string; src?: string }[]; sections: MenuSection[] }) {
  const { mobile } = useShellControls();
  return (
    <TooltipGroup>
      {people.length > 0 && <PresenceStack focusable label="Also in this chat" people={people} />}
      {!mobile && (
        <Tooltip content="Chat actions" labels>
          <Menu
            label="Chat actions"
            align="end"
            sections={sections}
            trigger={
              <Button icon variant="quiet">
                <Ellipsis />
              </Button>
            }
          />
        </Tooltip>
      )}
    </TooltipGroup>
  );
}

/* True once `on` has held for `ms`, so a blink of the connection never shows. */
function useAfter(on: boolean, ms: number) {
  /* Each stretch of `on` is its own token, so an old stretch's timer never shows a new one early. */
  const stretch = useMemo(() => (on ? {} : null), [on]);
  const [shown, setShown] = useState<object | null>(null);
  useEffect(() => {
    if (!stretch) return;
    const timer = window.setTimeout(() => setShown(stretch), ms);
    return () => window.clearTimeout(timer);
  }, [stretch, ms]);
  return stretch !== null && shown === stretch;
}

export function AxyaChatPage({ chatId }: { chatId: string }) {
  const sidebar = useAxyaSidebarState();
  const listed = sidebar.chats.find((chat) => chat.id === chatId);
  const [attempt, setAttempt] = useState(0);
  const [meta, setMeta] = useState<ChatMeta>({ status: "loading" });
  /* A chat just started from Home or a project carries its first message here; its page sends it rather than reading an empty history. */
  const [first] = useState(() => {
    const text = peekFirstMessage(chatId);
    /* A chat started from Home searches as Home was set to, before its first message goes. */
    if (text) {
      carryHomeSearch(chatId);
      carryHomeLearn(chatId);
    }
    return text;
  });
  useEffect(() => {
    takeFirstMessage(chatId);
  }, [chatId]);
  const [noKey, setNoKey] = useState<NoKeyRefusal | null>(null);
  /* A message the plan refused: it stays in the composer, under this notice. */
  const [planLimit, setPlanLimit] = useState<PlanLimitRefusal | null>(null);
  const [command, setCommand] = useState<ChatPanelProps["command"]>(first ? { id: 1, kind: "send", text: first } : null);
  /* The chat was deleted while it was open (by its owner, elsewhere). */
  const [deleted, setDeleted] = useState(false);
  /* The live connection: who is here, who is typing, and the thread's changes from elsewhere. */
  const live = useChatLive(meta.status === "ready" ? chatId : null, {
    toMessage: (dto) => storedMessage(dto, axyaMe()?.id ?? null),
    toSource: liveReferenceOf,
    onRenamed: (next) => {
      noteAxyaChatRenamed(chatId, next);
      setMeta((current) => (current.status === "ready" ? { ...current, title: next } : current));
    },
    onDeleted: () => setDeleted(true),
    /* Back after a gap: the title as it is now (a rename while away); the thread, papers, and panels read themselves again. */
    onReconnected: () => {
      fetchChat(chatId).then(
        (chat) => {
          noteAxyaChatRenamed(chatId, chat.title);
          setMeta((current) => (current.status === "ready" ? { ...current, title: chat.title, archived: chat.archived } : current));
        },
        () => undefined,
      );
    },
  });
  /* Someone else's fusion in this chat, lane by lane, from the live connection. */
  useFusionLive(live.connection);
  /* A research run's report as it is written, for everyone in the chat. */
  useResearchLive(live.connection);
  const reconnecting = useAfter(live.snapshot.state === "reconnecting", 1_500);
  const others = live.snapshot.people.filter((person) => person.user_id !== live.snapshot.me);
  /* The chat went away while open (moved to the trash, deleted, or access removed): its title, star, and desk leave with it. */
  const gone = deleted || live.snapshot.state === "gone" || live.snapshot.state === "denied";

  /* The chat itself: its title, owner, and access (404 for one the reader cannot see). */
  useEffect(() => {
    const controller = new AbortController();
    fetchChat(chatId, controller.signal).then(
      (chat) => {
        setMeta({ status: "ready", title: chat.title, ownerId: chat.ownerId, archived: chat.archived, starred: chat.starred, project: chat.project ? { id: chat.project.id, title: chat.project.title } : null });
        /* The chat's own Learn setting, as last sent from any device or by anyone in it; a chat just started from Home keeps Home's until its first message says so. */
        if (!first && chat.learn !== undefined) chooseLearn(chatId, chat.learn);
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) setMeta({ status: "missing" });
        else setMeta({ status: "error", message: failureSentence(error) });
      },
    );
    return () => controller.abort();
  }, [chatId, attempt, first]);

  /* Its messages, the newest page first, as a tree of versions. */
  const key = `${chatId}:${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; history: Omit<ChatHistory, "key" | "onRetry" | "onLoadOlder"> } | null>(null);
  const oldest = useRef<string | null>(null);
  useEffect(() => {
    if (first && attempt === 0) return;
    const controller = new AbortController();
    const meId = axyaMe()?.id ?? null;
    listMessages(chatId, { limit: HISTORY_PAGE }, controller.signal).then(
      (page) => {
        const messages = page.messages.map((message) => storedMessage(message, meId));
        oldest.current = page.messages[0]?.id ?? null;
        live.noteNewest(page.messages[page.messages.length - 1]?.id ?? null);
        setLoaded({ key, history: { state: "ready", messages, tree: threadFromRows(messages), hasEarlier: page.hasEarlier } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoaded({ key, history: { state: "error", error: failureSentence(error, "The conversation could not be read. Nothing in it has changed.") } });
      },
    );
    return () => controller.abort();
    // The live connection only notes the newest row; reading again for it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, attempt, key, first]);
  const history: ChatHistory =
    first && attempt === 0
      ? { key, state: "ready", messages: [], hasEarlier: false }
      : {
          key,
          ...(loaded?.key === key ? loaded.history : { state: "loading" as const }),
          onRetry: () => setAttempt((count) => count + 1),
          onLoadOlder: async (through) => {
            const meId = axyaMe()?.id ?? null;
            /* One page, or every page back to the message a link names (lib/axya/MessageJump.ts). */
            const page = through ? await pagesBackTo((before) => listMessages(chatId, { limit: SEEK_PAGE, before }), oldest.current ?? undefined, through) : await listMessages(chatId, { limit: HISTORY_PAGE, before: oldest.current ?? undefined });
            const messages = page.messages.map((message) => storedMessage(message, meId));
            oldest.current = page.messages[0]?.id ?? oldest.current;
            return { messages, hasEarlier: page.hasEarlier, merge: (current) => mergeRows(current, messages) };
          },
        };

  const ready = meta.status === "ready" ? meta : null;
  const title = listed?.label ?? ready?.title ?? "";
  /* The project the chat belongs to, with its name as the rail has it (renamed since the read). */
  const projectId = listed?.projectId ?? ready?.project?.id;
  const project = projectId ? { id: projectId, title: sidebar.projects.find((entry) => entry.id === projectId)?.title ?? ready?.project?.title ?? "the project" } : null;
  const archived = listed ? !!listed.archived : !!ready?.archived;
  const owner = canDeleteAxyaChat(listed ?? (ready ? { ownerId: ready.ownerId } : undefined));
  const rename = (next: string) => {
    if (!next.trim() || next === title) return;
    if (listed) renameAxyaChat(chatId, next);
    else {
      setMeta((current) => (current.status === "ready" ? { ...current, title: next } : current));
      updateChat(chatId, { title: next }).catch(() => setMeta((current) => (current.status === "ready" ? { ...current, title } : current)));
    }
  };
  const setArchived = (next: boolean) => {
    if (listed) updateAxyaChat(chatId, { archived: next });
    else void updateChat(chatId, { archived: next });
    setMeta((current) => (current.status === "ready" ? { ...current, archived: next } : current));
    if (next) navigateAxya("chats");
  };
  /* Muting this chat's notifications, here as in the sidebar's menus (lib/axya/Notifications.ts). */
  const muting = useMutes();
  const mute = muteRow(muting, "chat", chatId, title);
  const archiveRow = archived
    ? { id: "unarchive", label: "Unarchive chat", icon: <ArchiveRestore />, disabled: !ready, onSelect: () => setArchived(false) }
    : { id: "archive", label: "Archive chat", icon: <Archive />, disabled: !ready, onSelect: () => setArchived(true) };
  const muteItem = { ...mute, icon: mute.muted ? <Bell /> : <BellOff /> };
  const trashRow = {
    id: "delete",
    label: "Move to trash",
    icon: <Trash2 />,
    disabled: !ready,
    onSelect: () => {
      trashAxyaChat(chatId, title);
      navigateAxya("chats");
    },
  };
  /* A phone's menu sheet lists the rows as one menu; the header's menu sets Move to trash apart, as the rail's and the project's menus do. */
  const menus: HeaderMenu[] = [{ id: "chat", label: "Chat", items: [archiveRow, muteItem, ...(owner ? [trashRow] : [])] }];
  const sections: MenuSection[] = [{ id: "chat", items: [archiveRow, muteItem] }, ...(owner ? [{ id: "danger", items: [{ ...trashRow, destructive: true }] }] : [])];
  const [respond] = useState(() => responderFor(chatId));
  /* The reader beside the chat: its preferred width, the passage a source asked it to show, and requests to open it. */
  const [panelWidth, setPanelWidth] = useState<number>();
  /* What the pane shows: the reader, a panel, or the desk's overview (panels/PanelDesk.tsx). */
  const desk = useDesk(chatId);
  /* A paper named in the address opens in the reader as the chat opens (PdfPanel waits for the chat's papers before it looks). */
  /* Read through the router, which has the new address while a page it moved to first renders (window.location does not yet). */
  const address = useSearchParams();
  const [pdfGoTo, setPdfGoTo] = useState<PdfGoTo | null>(() => paperFromAddress(new URLSearchParams(address.toString())));
  const [paneRequest, setPaneRequest] = useState(() => (pdfGoTo ? 1 : 0));
  useEffect(forgetPaperAddress, []);
  /* The chat's recordings: a source that is a moment of one plays there, and audio and video chosen in the composer go there (media/ChatSources.tsx). */
  const showMedia = useCallback(
    () => {
      desk.select("media");
      setPaneRequest((count) => count + 1);
    },
    // The desk's select is the same for the chat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chatId],
  );
  const media = useChatMedia(chatId, showMedia);
  const openSource = useCallback((source: ReferenceSource) => {
    const passage = source as PassageSource;
    if (media.open(passage)) return;
    /* Lines of a linked file open in the viewer on the desk, on those lines (connections/DeskSources.tsx). */
    if (passage.fileId) {
      const item = fileItem({ fileId: passage.fileId, lineStart: passage.lineStart, lineEnd: passage.lineEnd, page: passage.lineStart ? null : Number(passage.page) || null });
      /* A page of a project's PDF is opened with the words it quoted, which the viewer marks on it. */
      if (!passage.lineStart) notePassage(item, passage.snippet);
      desk.select(item);
      setPaneRequest((count) => count + 1);
      return;
    }
    /* A web page or an index paper opens where it lives, in a new tab. */
    if (passage.url && !passage.pdfId) {
      window.open(passage.url, "_blank", "noopener,noreferrer");
      return;
    }
    setPdfGoTo((current) => ({
      id: (current?.id ?? 0) + 1,
      fileName: passage.fileName,
      page: Number(passage.page ?? 1),
      pdfId: passage.pdfId ?? undefined,
      text: passage.snippet.replace(/…$/, ""),
      start: passage.start ?? null,
      end: passage.end ?? null,
    }));
    setPaneRequest((count) => count + 1);
    // Opening a recording's source depends only on the chat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);
  const addPapers = useCallback(
    (chosen: File[]) => {
      /* Audio and video become recordings; the rest are papers. */
      const files = media.addFiles(chosen);
      if (files.length === 0) return;
      uploadChatPdfs(chatId, files);
      desk.select("pdf");
      setPaneRequest((count) => count + 1);
    },
    // The desk's select is the same for the chat.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chatId],
  );

  return (
    <AxyaShell
      active="chat"
      selectedChatId={chatId}
      /* The header is laid out as the document pages' are: the way back at the start (to the project a chat belongs to), the title in the middle with its star and its state, and what acts on the chat at the end. The model is chosen in the composer. */
      title={ready && !gone && project ? <BackToProject project={project} /> : undefined}
      /* The sides hold a few buttons, so the title keeps the header's one row even beside an open desk. */
      navigationFit="inline"
      navigation={
        ready && !gone ? (
          <span className="flex min-w-0 items-center gap-1">
            {/* Quiet while the line comes back: the thread catches up by itself. */}
            <EditableTitle label="Chat title" renameLabel="Rename chat" value={title} onChange={rename} status={reconnecting ? "Reconnecting" : archived ? "Archived" : undefined} />
            <ChatStar chatId={chatId} title={title} initial={ready.starred} />
          </span>
        ) : meta.status === "loading" ? (
          /* The title's place while the chat is read, so the header does not jump when it arrives. */
          <Skeleton className="h-4 w-48" />
        ) : undefined
      }
      mobileNavigation={meta.status === "missing" ? undefined : <HeaderNavList label="Axya" menus={menus} />}
      actions={
        ready && !gone ? (
          /* Who else is in the chat now (the reader is left out, and past four a count opens the rest), then the chat's menu. */
          <ChatHeaderActions people={others.map((person) => ({ id: person.user_id, name: person.name, src: person.avatar_url ?? undefined }))} sections={sections} />
        ) : undefined
      }
      /* The reader sizes the pane to its paper, up to 560px so the chat keeps its room (the reader fits wider pages to the pane); the panels keep that width, or start a little wider than the default when the reader has not been shown. */
      autoRightWidth={Math.min(panelWidth ?? 560, 560)}
      right={
        ready && !gone
          ? {
              title: "Panels",
              /* On a phone the desk is a sheet that leaves the chat usable behind it. */
              sheet: "interactive",
              rail: <DeskRail desk={desk} />,
              header: <DeskHeader desk={desk} />,
              body: (
                <DeskBody
                  desk={desk}
                  reader={{
                    pdfGoTo,
                    onPreferredWidth: setPanelWidth,
                    /* A passage added to the chat becomes a highlight chip over the composer, in its mark's color when it is one; it goes with the next message as a quote. */
                    onAddToChat: (text, pageNumber, fileName, detail) => addContextItem(chatId, highlightContextItem(text, pageNumber, fileName, detail)),
                  }}
                />
              ),
            }
          : undefined
      }
    >
      {meta.status === "missing" ? (
        <ErrorPage status={404} onBack={() => navigateAxya("chats")} onNavigate={() => navigateAxya("chats")} />
      ) : deleted || live.snapshot.state === "gone" || live.snapshot.state === "denied" ? (
        /* The chat went away while it was open: moved to the trash, deleted, or this person's access was removed; ChatGone notices a restore. */
        <ChatGone chatId={chatId} denied={live.snapshot.state === "denied"} owner={owner} />
      ) : meta.status === "error" ? (
        /* Nothing else to show: the kit's load failure at the thread's width, as the project page has it. */
        <div className="mx-auto w-full max-w-280 px-4 @min-[720px]/content:px-8 py-8">
          <AxyaReadFailure fill title="Could not load this chat" message={meta.message || UNREACHABLE} onRetry={() => setAttempt((count) => count + 1)} />
        </div>
      ) : (
        <>
          {ready && <DeskOpener desk={desk} request={paneRequest} pdfGoTo={pdfGoTo} />}
          <DeskChatPanel
            desk={desk}
            onLearnerAnswer={(text, files) => setCommand((current) => ({ id: (current?.id ?? 0) + 1, kind: "send", text, ...(files?.length ? { files } : {}) }))}
            key={chatId}
            history={history}
            persisted
            openAt="last-anchor"
            /* A notification about a message links to /chat/<id>?message=<row>: the thread goes to it. */
            showRow={/^[0-9a-f-]{36}$/i.test(address.get("message") ?? "") ? address.get("message") : null}
            /* The paperclip and a drop anywhere on the chat add PDFs to the reader, uploaded for real. */
            /* The server's ceiling here; the plan's own size and count are checked as the upload starts (PdfDocuments.ts), naming the plan. */
            attach={{ accept: `.pdf,application/pdf,${MEDIA_ACCEPT},image/png,image/jpeg,image/webp,image/gif,image/heic`, maxSize: MAX_UPLOAD_BYTES, maxFiles: 100 }}
            onAttachFiles={addPapers}
            /* Images go with the question to the model; PDFs, audio, and video go to the reader. */
            keepImages
            feed={live.feed}
            /* A person deletes their own questions and the replies to them; the chat's owner deletes any. */
            onDeleteMessage={(message, rows) => deleteMessage(message, rows, live.apply)}
            deleteAny={owner}
            typing={live.snapshot.typing}
            onDraftInput={live.typing}
            contextKey={chatId}
            onOpenSource={openSource}
            respond={respond}
            command={command}
            onAgain={(rowId) => setCommand((current) => ({ id: (current?.id ?? 0) + 1, kind: "regenerate", rowId }))}
            keepInComposer={(error) => planLimitOf(error) !== null}
            composerNotice={
              <>
                <FusionComposerLine />
                <PlanComposerNotice refusal={planLimit} onDismiss={() => setPlanLimit(null)} />
              </>
            }
            onRefused={(error) => {
              const limit = planLimitOf(error);
              if (limit) {
                setPlanLimit(limit);
                void refreshPlanUsage();
                return;
              }
              if (!(error instanceof ApiError)) return;
              if (error.status === 402 && error.body?.code === "no_key") setNoKey(error.body as unknown as NoKeyRefusal);
              /* A repeated message: the server has it already, so the chat is read again to show it and its answer. */
              if (error.status === 409 && error.body?.code === "duplicate") setAttempt((count) => count + 1);
            }}
            modelPicker={<AxyaModelControl />}
            composerBlock={
              noKey ? (
                <NoKeyCard
                  refusal={noKey}
                  onLocal={() => {
                    chooseLocalTestModel();
                    setNoKey(null);
                    setCommand((current) => ({ id: (current?.id ?? 0) + 1, kind: "retry" }));
                  }}
                />
              ) : undefined
            }
            emptyDescription="Ask something below, or attach a PDF to read it here and ask about it."
          />
        </>
      )}
    </AxyaShell>
  );
}
