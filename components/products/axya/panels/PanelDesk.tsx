"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, History, LayoutGrid, MessageSquarePlus, MoreHorizontal, Pencil, Plus, Save, Trash2 } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Menu, type MenuSection } from "@razzui/ui/overlays/Menu";
import { RailNav } from "@razzui/ui/navigation/SidebarNav";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { EmptyState, Skeleton } from "@/components/feedback/EmptyState";
import { toast } from "@razzui/ui/feedback/Toast";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { useShellControls, useShellActions } from "@razzui/ui/workspace/Shell";
import { PaneHeader } from "@razzui/ui/workspace/Pane";
import { AxyaPanelPreview } from "@/components/products/axya/PanelPreview";
import type { PdfAddToChat, PdfGoTo } from "@/components/products/axya/PdfPanel";
import { showChatPdf, useChatPdfs } from "@/components/products/axya/PdfDocuments";
import { RenameField } from "@/components/products/axya/RenameField";
import { BoardDesk } from "@/components/products/axya/panels/BoardDesk";
import { CodeDesk } from "@/components/products/axya/panels/CodeDesk";
import { GraphDesk } from "@/components/products/axya/panels/GraphDesk";
import { HistoryView } from "@/components/products/axya/panels/HistoryView";
import { NoteDesk } from "@/components/products/axya/panels/NoteDesk";
import { KindGlyph, kindGlyphs } from "@/components/products/axya/panels/PanelParts";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { panelSelection } from "@/components/products/axya/panels/PanelSelection";
import type { PanelKind } from "@/lib/api/panels";
import { addContextItem } from "@/lib/axya/ContextItems";
import { panelKindNames, panelKindNouns } from "@/lib/axya/panels/PanelContent";
import { createPanel, deletePanel, flushPanel, openPanelDocument, renamePanel, useChatPanels, usePanelDocument, type PanelSummary } from "@/lib/axya/panels/PanelStore";
import { failureSentence } from "@razzui/ui/lib/failure";
import { planLimitOf } from "@/lib/api/usage";
import { sharesNotes, useLive } from "@/lib/axya/live/LiveConnection";
import { openPlans, usePlanUsage } from "@/lib/axya/PlanUsage";
import { MediaDesk } from "@/components/products/axya/media/MediaDesk";
import { LinkedFileDesk, SourcesDesk } from "@/components/products/axya/connections/DeskSources";
import { SOURCES_ITEM, placeOfItem } from "@/lib/axya/connections/ChatSources";
import { useLinkedSources } from "@/lib/axya/connections/LinkedSources";
import { useChatRecordings } from "@/lib/axya/media/Recordings";

/* The side pane of a chat as a desk: what is on it for this conversation (the PDF reader and the chat's panels: notes, graphs, whiteboards, and code), one at a time, with a switcher in the pane's header rather than a row of tabs, so the pane stays a calm page beside the conversation. The header names what is open and lists the rest (and makes a new panel); beside it, for a panel, Ask about this (the panel, or what is selected in it, goes with the next message), its History, and More (rename, save a version, delete for good through the kit's delete-forever dialog, for its creator or the chat's owner). With the pane closed, its rail shows a tile for each thing on the desk. On a phone all of it is the pane's sheet. The address carries what is open (`?panel=<id>`, `pdf`, or `desk`), so a reload returns to it. The reader is kept mounted once shown, so leaving it and coming back keeps its paper, page, and zoom. */

export type DeskItem = string;
/* `version`: the version History opens on, when something asked for one (a message's panel chip). */
type DeskState = { active: DeskItem | null; history: boolean; version?: number | null };

const desks = new Map<string, DeskState>();
const deskListeners = new Set<() => void>();
const noDesk: DeskState = { active: null, history: false };

function readAddress(): DeskItem | null {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("panel");
}
function writeAddress(item: DeskItem | null) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (item) url.searchParams.set("panel", item);
  else url.searchParams.delete("panel");
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
}

function setDesk(chatId: string, next: DeskState) {
  desks.set(chatId, next);
  deskListeners.forEach((listener) => listener());
}

/* What the desk shows for a chat, and the way to change it; kept per chat for the session and carried in the address. */
export function useDesk(chatId: string) {
  const state = useSyncExternalStore(
    (listener) => {
      deskListeners.add(listener);
      return () => {
        deskListeners.delete(listener);
      };
    },
    () => desks.get(chatId) ?? noDesk,
    () => noDesk,
  );
  useEffect(() => {
    if (!desks.has(chatId)) setDesk(chatId, { active: readAddress(), history: false });
  }, [chatId]);
  return {
    chatId,
    chosen: state.active,
    history: state.history,
    version: state.version ?? null,
    select: (item: DeskItem, options: { history?: boolean; version?: number | null } = {}) => {
      setDesk(chatId, { active: item, history: options.history ?? false, version: options.version ?? null });
      writeAddress(item);
    },
    setHistory: (history: boolean) => setDesk(chatId, { ...(desks.get(chatId) ?? noDesk), history, version: null }),
    /* Holds what the desk fell back to, so a panel someone else makes or saves in a shared chat never swaps the pane out from under the reader. */
    settle: (item: DeskItem) => {
      if (!desks.get(chatId)?.active) setDesk(chatId, { active: item, history: false });
    },
  };
}
export type Desk = ReturnType<typeof useDesk>;

/* The item open now: the one chosen (while it exists), else the reader when the chat has papers, else its most recently changed panel, else its recordings, else the empty desk. The empty desk is only ever shown while the desk is empty. */
function useActive(desk: Desk) {
  const panels = useChatPanels(desk.chatId);
  const papers = useChatPdfs(desk.chatId);
  /* The chat's recordings (media/MediaDesk.tsx), on the desk as "media". */
  const recordings = useChatRecordings(desk.chatId);
  const known = panels.status === "ready" && papers.status !== "loading" && recordings.status !== "loading";
  const chosen = desk.chosen;
  /* What the chat is linked to at GitHub, Google Drive, or Dropbox (connections/DeskSources.tsx): the list as "sources", a linked file as "file:<id>". */
  const linked = useLinkedSources({ chatId: desk.chatId });
  const empty = papers.docs.length === 0 && panels.panels.length === 0 && recordings.items.length === 0 && linked.sources.length === 0;
  const exists = (chosen === "desk" && empty) || chosen === "pdf" || chosen === "media" || chosen === SOURCES_ITEM || placeOfItem(chosen) !== null || panels.panels.some((panel) => panel.id === chosen);
  const fallback = papers.docs.length > 0 ? "pdf" : panels.panels.length > 0 ? [...panels.panels].sort((a, b) => b.last_modified_at.localeCompare(a.last_modified_at))[0].id : recordings.items.length > 0 ? "media" : "desk";
  const active = chosen && (exists || !known) ? chosen : known ? fallback : (chosen ?? "loading");
  const settle = desk.settle;
  useEffect(() => {
    if (!chosen && known) settle(fallback);
  }, [chosen, known, fallback, settle]);
  const panel = panels.panels.find((entry) => entry.id === active) ?? null;
  return { active, panel, panels, papers, recordings, linked };
}

/* Graphs and whiteboards come with a plan's tools (Pro and above); notes and code with every plan. */
export const TOOL_KINDS: readonly PanelKind[] = ["graph", "whiteboard"];

/* Whether the person's plan includes the tools; true until the plan is read, since the server checks again. */
export function usePanelTools() {
  const usage = usePlanUsage();
  return usage.status === "ready" ? usage.usage.entitlements.tools : true;
}

/* The New section of the switcher and of the empty desk: each panel kind (graphs and Eigennote locked to the plans that have them), then a paper and a recording, which open the reader and the recordings on their own way to add one. */
const newItems = (onNew: (kind: PanelKind) => void, tools: boolean) =>
  (["note", "graph", "whiteboard", "code"] as const).map((kind) => {
    const locked = !tools && TOOL_KINDS.includes(kind);
    return {
      id: `new-${kind}`,
      label: `New ${panelKindNouns[kind]}`,
      description: locked ? "Comes with Pro. See plans" : undefined,
      icon: kindGlyphs[kind],
      onSelect: () => (locked ? openPlans() : onNew(kind)),
    };
  });
const addItems = (desk: Desk) => [
  { id: "add-paper", label: "Add a paper", icon: kindGlyphs.pdf, onSelect: () => desk.select("pdf") },
  { id: "add-recording", label: "Record a lecture", icon: kindGlyphs.media, onSelect: () => desk.select("media") },
];

/* Makes a panel and opens it, or says why it could not be made. */
export async function newPanel(desk: Desk, kind: PanelKind) {
  try {
    const made = await createPanel(desk.chatId, kind);
    desk.select(made.id);
    return made;
  } catch (error) {
    const limit = planLimitOf(error);
    toast({ title: limit ? `${panelKindNames[kind]} panels are not on your plan` : `Could not make a new ${panelKindNouns[kind]}`, description: failureSentence(error), tone: limit ? "neutral" : "failure", action: limit?.upgrade ? { label: "See plans", onClick: openPlans } : undefined });
    return null;
  }
}

/* Opens a panel a sent message carried: as it is now when the message asked about this version (or when the panel has moved on and the message's version cannot be told), else in its History on the version the message asked about, which says so and offers the current one. A panel deleted since says so. */
export function openAskedPanel(desk: Desk, panels: PanelSummary[], panelId: string, version: number | null) {
  const panel = panels.find((entry) => entry.id === panelId);
  if (!panel) {
    toast({ title: "That panel was deleted", description: "The message keeps what it asked about, but the panel is no longer on the desk.", tone: "neutral" });
    return false;
  }
  if (version === null || version === panel.version_number) desk.select(panel.id);
  else desk.select(panel.id, { history: true, version });
  return true;
}

/* Puts a panel (or the part of it selected) on the next message, as a chip over the composer. */
export function askAboutPanel(chatId: string, panel: PanelSummary) {
  const selection = panelSelection(panel.id);
  void flushPanel(panel.id);
  const added = addContextItem(chatId, {
    id: selection ? `panel-${panel.id}-${selection.length}-${selection.slice(0, 24)}` : `panel-${panel.id}`,
    kind: "panel",
    panel: panel.title,
    panelId: panel.id,
    panelKind: panel.kind,
    text: selection || `${panelKindNames[panel.kind]} panel`,
    preview: selection ? `Selected: ${selection.replace(/\s+/g, " ").slice(0, 120)}` : `The whole ${panelKindNouns[panel.kind]}`,
    selection: selection || undefined,
  });
  toast({ title: added ? `${panel.title} goes with your next message` : `${panel.title} is already on your next message`, tone: added ? "success" : "neutral" });
}

/* ---------- The header ---------- */

export function DeskHeader({ desk }: { desk: Desk }) {
  const { active, panel, panels, papers, recordings, linked } = useActive(desk);
  const [renaming, setRenaming] = useState(false);
  const onSources = active === SOURCES_ITEM || placeOfItem(active) !== null;
  /* The paper the reader shows: the one last asked for, else the newest (PdfPanel.tsx keeps the same rule). */
  const shownPdf = papers.docs.find((paper) => paper.id === papers.focus?.id) ?? papers.docs[papers.docs.length - 1] ?? null;
  const label = active === "pdf" ? (shownPdf?.fileName ?? "PDF reader") : active === "media" ? "Recordings" : onSources ? "Sources" : active === "desk" || active === "loading" ? "Desk" : (panel?.title ?? "Panel");
  const glyph = active === "pdf" ? "pdf" : active === "media" ? "media" : onSources ? "sources" : panel ? panel.kind : "desk";
  const canMake = panels.status === "ready" && panels.canEdit;
  const tools = usePanelTools();
  /* What is on the desk, one line each and only what is there, in three groups: the chat's papers, each opening in the reader; its panels; and its recordings and linked sources. Then what can be added. */
  const paperItems = papers.docs.map((paper) => ({ id: `pdf-${paper.id}`, label: paper.fileName, icon: kindGlyphs.pdf, checked: active === "pdf" && paper.id === shownPdf?.id, onSelect: () => {
    desk.select("pdf");
    void showChatPdf(desk.chatId, paper.id);
  } }));
  const panelItems = panels.panels.map((entry) => ({ id: entry.id, label: plainMath(entry.title), icon: kindGlyphs[entry.kind], checked: active === entry.id, onSelect: () => desk.select(entry.id) }));
  const otherItems = [
    ...(recordings.items.length ? [{ id: "media", label: "Recordings", icon: kindGlyphs.media, checked: active === "media", onSelect: () => desk.select("media") }] : []),
    ...(linked.sources.length ? [{ id: SOURCES_ITEM, label: "Sources", icon: kindGlyphs.sources, checked: onSources, onSelect: () => desk.select(SOURCES_ITEM) }] : []),
  ];
  const switcher: MenuSection[] = [
    ...(paperItems.length ? [{ id: "papers", label: "Papers", items: paperItems }] : []),
    ...(panelItems.length ? [{ id: "panels", label: "Panels", items: panelItems }] : []),
    ...(otherItems.length ? [{ id: "more", label: "Recordings and sources", items: otherItems }] : []),
    ...(canMake ? [{ id: "new", label: "New", items: [...newItems((kind) => void newPanel(desk, kind), tools), ...addItems(desk)] }] : []),
  ];
  const more: MenuSection[] = panel
    ? [
        {
          id: "panel",
          items: [
            ...(panel.can_edit ? [{ id: "rename", label: "Rename", icon: <Pencil />, onSelect: () => setRenaming(true) }] : []),
            ...(panel.can_edit ? [{ id: "checkpoint", label: "Save a version", icon: <Save />, onSelect: () => void flushPanel(panel.id, { checkpoint: true }).then(() => toast({ title: "Saved as a version", tone: "success" })) }] : []),
            { id: "history", label: "Version history", icon: <History />, checked: desk.history, onSelect: () => desk.setHistory(!desk.history) },
          ],
        },
        ...(panel.can_edit
          ? [
              {
                id: "danger",
                items: [
                  {
                    id: "delete",
                    label: "Move to trash",
                    icon: <Trash2 />,
                    destructive: true,
                    onSelect: () => {
                      deletePanel(desk.chatId, panel.id);
                      desk.select("desk");
                    },
                  },
                ],
              },
            ]
          : []),
      ]
    : [];

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {renaming && panel ? (
        <RenameField
          value={panel.title}
          label="Panel title"
          className="min-w-0 flex-1"
          onDone={(name) => {
            setRenaming(false);
            if (name) renamePanel(desk.chatId, panel.id, name);
          }}
        />
      ) : (
        <Menu
          label="What is on the desk"
          align="start"
          sections={switcher}
          /* Wide enough for a panel's whole title: the kit's menu stops at 18rem, which cut most of them. */
          className="menu-content flex flex-col gap-0.5 z-100 w-max min-w-56 max-w-[min(30rem,calc(100vw-32px))] p-(--pad-popover)"
          trigger={
            <Button variant="quiet" className="min-w-0 max-w-full shrink gap-2 px-2" aria-label={`${plainMath(label)}. Choose what to show`}>
              <KindGlyph kind={glyph} />
              <Clamp className="min-w-0 font-medium">
                <MathText text={label} />
              </Clamp>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Button>
          }
        />
      )}
      <span className="min-w-0 flex-1" />
      {panel && !renaming && (
        <TooltipGroup>
          {panel.can_edit && (
            <Tooltip content="Ask about this in the chat" labels>
              <Button icon variant="quiet" className="shrink-0" onClick={() => askAboutPanel(desk.chatId, panel)}>
                <MessageSquarePlus />
              </Button>
            </Tooltip>
          )}
          <Tooltip content="More" labels>
            <Menu
              label={`More for ${panel.title}`}
              align="end"
              sections={more}
              trigger={
                <Button icon variant="quiet" className="shrink-0">
                  <MoreHorizontal />
                </Button>
              }
            />
          </Tooltip>
        </TooltipGroup>
      )}
    </div>
  );
}

/* ---------- The rail ---------- */

export function DeskRail({ desk }: { desk: Desk }) {
  const { openRight } = useShellActions();
  const { active, panels, papers, recordings, linked } = useActive(desk);
  return (
    <RailNav
      label="Panels"
      selectedId={active}
      onSelect={(id) => {
        desk.select(id);
        openRight();
      }}
      items={[
        ...(papers.docs.length ? [{ id: "pdf", label: "PDF reader", leading: kindGlyphs.pdf }] : []),
        ...(recordings.items.length ? [{ id: "media", label: "Recordings", leading: kindGlyphs.media }] : []),
        ...(linked.sources.length ? [{ id: SOURCES_ITEM, label: "Sources", leading: kindGlyphs.sources }] : []),
        ...panels.panels.map((panel) => ({ id: panel.id, label: panel.title, leading: kindGlyphs[panel.kind] })),
      ]}
    />
  );
}

/* ---------- The opener ---------- */

/* Opens the pane when asked (a source pressed, a paper added: `request`), on the reader when a passage is asked for, and once when the chat opens: always when the address names something on the desk, and on a wide screen when the chat already has papers or panels. Lives inside the shell, whose controls it uses. */
export function DeskOpener({ desk, request, pdfGoTo }: { desk: Desk; request: number; pdfGoTo: PdfGoTo | null }) {
  const { openRight, mobile } = useShellControls();
  const { panels, papers, recordings } = useActive(desk);
  const opened = useRef(false);
  useEffect(() => {
    if (request > 0) openRight();
    // Each new request opens the pane once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);
  const goTo = pdfGoTo?.id;
  useEffect(() => {
    if (goTo) desk.select("pdf");
    // A passage asked for shows the reader, once per request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo]);
  const named = readAddress() !== null;
  const hasThings = (papers.status === "ready" && papers.docs.length > 0) || (panels.status === "ready" && panels.panels.length > 0) || recordings.items.length > 0;
  useEffect(() => {
    if (opened.current) return;
    if (named || (hasThings && !mobile)) {
      opened.current = true;
      openRight();
    }
  }, [named, hasThings, mobile, openRight]);
  return null;
}

/* ---------- The body ---------- */

export type ReaderProps = { pdfGoTo: PdfGoTo | null; onPreferredWidth: (width: number) => void; onAddToChat: PdfAddToChat };

/* The desk's body: the right pane's own content, as the left pane's is, on the pane's ground with no card of its own, in every shell style; the reader pads its pages inside it. */
export const deskCard = "@container/desk flex h-full min-h-0 flex-col";

export function DeskBody({ desk, reader }: { desk: Desk; reader: ReaderProps }) {
  const { active, panel } = useActive(desk);
  /* The overlay style drops a pane's own header, which here is the switcher and its tools, so the desk carries them at its top instead. */
  const { variant, mobile } = useShellControls();
  const ownHeader = variant === "overlay" && !mobile;
  /* The reader stays mounted once it has been shown, hidden while something else is open. */
  const [readerSeen, setReaderSeen] = useState(active === "pdf");
  if (active === "pdf" && !readerSeen) setReaderSeen(true);
  /* The recordings stay mounted too, so one that is playing goes on while a note is open. */
  const [mediaSeen, setMediaSeen] = useState(active === "media");
  if (active === "media" && !mediaSeen) setMediaSeen(true);
  const filePlace = placeOfItem(active);
  return (
    /* In the floating style the desk is a card on the plate beside the chat's, as a document page's preview is, with the switcher and its tools above it on the plate. */
    <div className={deskCard} data-desk={active}>
      {ownHeader && (
        <PaneHeader className="border-b border-b-line">
          <DeskHeader desk={desk} />
        </PaneHeader>
      )}
      {readerSeen && (
        <div className="flex min-h-0 flex-1 flex-col" hidden={active !== "pdf"}>
          <AxyaPanelPreview panel="PDF" chatId={desk.chatId} pdfGoTo={reader.pdfGoTo} onPreferredWidth={reader.onPreferredWidth} onAddToChat={reader.onAddToChat} />
        </div>
      )}
      {mediaSeen && (
        <div className="flex min-h-0 flex-1 flex-col" hidden={active !== "media"}>
          <MediaDesk chatId={desk.chatId} />
        </div>
      )}
      {active === "loading" && <DeskSkeleton />}
      {active === SOURCES_ITEM && <SourcesDesk desk={desk} />}
      {filePlace && <LinkedFileDesk key={filePlace.fileId} desk={desk} place={filePlace} />}
      {active === "desk" && <DeskEmpty desk={desk} />}
      {panel && <PanelView key={panel.id} desk={desk} panel={panel} />}
    </div>
  );
}

function DeskSkeleton() {
  return (
    <div className="flex flex-col gap-3 p-4" aria-busy="true" aria-label="Reading what is on the desk">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  );
}

function PanelView({ desk, panel }: { desk: Desk; panel: PanelSummary }) {
  const doc = usePanelDocument(panel.id);
  const live = useLive(desk.chatId).snapshot;
  if (doc.status === "loading" || !doc.content)
    return doc.status === "error" ? (
      <div className="p-3">
        <Alert tone="failure" title={`Could not open ${panel.title}`} actions={<Button onClick={() => void openPanelDocument(panel.id)}>Retry</Button>}>
          {doc.error}
        </Alert>
      </div>
    ) : (
      <DeskSkeleton />
    );
  if (desk.history) return <HistoryView id={panel.id} doc={doc} editable={panel.can_edit} revision={doc.revision} asked={desk.version} onCurrent={() => desk.setHistory(false)} shared={(doc.kind === "note" || doc.kind === "code") && sharesNotes(live)} />;
  const editable = panel.can_edit;
  if (doc.kind === "note") return <NoteDesk id={panel.id} chatId={desk.chatId} doc={doc} editable={editable} />;
  if (doc.kind === "graph") return <GraphDesk id={panel.id} doc={doc} editable={editable} />;
  if (doc.kind === "whiteboard") return <BoardDesk id={panel.id} chatId={desk.chatId} doc={doc} editable={editable} />;
  return <CodeDesk id={panel.id} chatId={desk.chatId} doc={doc} editable={editable} />;
}

/* ---------- The empty desk ---------- */

/* What the desk shows while nothing is on it: the kit's empty state, in the middle of the pane, with the way to make the first thing. */
function DeskEmpty({ desk }: { desk: Desk }) {
  const { panels } = useActive(desk);
  const canMake = panels.status === "ready" && panels.canEdit;
  const tools = usePanelTools();
  if (panels.status === "error")
    return (
      <div className="p-3">
        <Alert tone="failure" title="Could not read the panels" actions={<Button onClick={() => void panels.retry()}>Retry</Button>}>
          {panels.error}
        </Alert>
      </div>
    );
  if (panels.status === "loading") return <DeskSkeleton />;
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center p-4" role="region" aria-label="Desk">
      <EmptyState
        className="border-0 px-4 py-10"
        icon={<LayoutGrid />}
        title="Nothing on the desk yet"
        description={canMake ? "Notes, graphs, boards, code, papers, and recordings for this chat open here." : "Nothing has been added to this chat."}
        action={
          canMake && (
            <>
              <Menu
                label="New"
                align="center"
                sections={[{ id: "new", items: [...newItems((kind) => void newPanel(desk, kind), tools), ...addItems(desk)] }]}
                trigger={
                  <Button variant="primary">
                    <Plus />
                    New
                  </Button>
                }
              />
            </>
          )
        }
      />
    </div>
  );
}
