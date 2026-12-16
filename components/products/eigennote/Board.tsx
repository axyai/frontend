"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Eye } from "@razzui/ui/icons";
import { avatarTone } from "@razzui/ui/people/Avatar";
import { LiveCursorLayer, followFrame, type PresencePerson, personHue } from "@razzui/ui/people/Presence";
import { BoardSheet } from "@/components/products/eigennote/BoardCanvas";
import { commentStepOf, isDraftThreadId, numberThreads, SheetComments, type BoardComments, type BoardCommentThread } from "@/components/products/eigennote/BoardComments";
import { BoardToolbar, type BoardToolbarMode, type BoardToolbarPlacement } from "@/components/products/eigennote/toolbar/BoardToolbar";
import { useDeskNavigation } from "@/components/products/eigennote/useDeskNavigation";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { DEFAULT_BOARD } from "@/lib/eigennote/canvas/board";
import { isTypingTarget, runBoardKey } from "@/lib/eigennote/canvas/keys";
import { showRuler } from "@/lib/eigennote/canvas/ruler";
import { isDarkPaper, pageColorValue, pageDimensions, type NotePageSettings } from "@/lib/eigennote/PageSizes";
import { getToolSettings, setActiveTool, useToolSettings } from "@/lib/eigennote/ToolSettings";
import { usePlatform } from "@razzui/ui/lib/keys";
import { PRESENCE_TICK, useSimulatedCursors, type SimulatedPoint } from "@/lib/presence/useSimulatedPresence";
import { cn } from "@razzui/ui/lib/utils";

/* The desk a note's pages lie on, which the shared note view lays them on too; the desk a board's canvas lies on, which the library's board examples lay out too; and a board sheet's image, which a note's cover draws too. */
export const noteDesk = "note-desk data-dark:[&_.board-sheet]:[--board-focus:color-mix(in_oklch,var(--focus)_60%,white)]! relative-color:data-dark:[&_.board-sheet]:[--board-focus:oklch(from_var(--focus)_0.88_c_h)]! data-dark:[&_.board-sheet]:[--board-guide:color-mix(in_oklch,var(--hue-pink)_70%,white)]! relative-color:data-dark:[&_.board-sheet]:[--board-guide:oklch(from_var(--hue-pink)_0.8_c_h)]! data-dark:[&_.board-sheet]:[--paper-rule:var(--paper-rule-dark)]! data-dark:[&_.board-sheet]:[--paper-rule-bold:var(--paper-rule-bold-dark)]! data-dark:[&_.board-sheet]:[--paper-dot:var(--paper-dot-dark)]! data-dark:[&_.board-sheet]:[--board-accent:color-mix(in_oklch,var(--accent)_70%,white)]! data-dark:[&_.board-sheet]:[--board-danger:color-mix(in_oklch,var(--danger)_70%,white)]! data-dark:[&_.board-sheet]:[--board-tag:color-mix(in_oklch,var(--foreground),white_90%)]! data-dark:[&_.board-sheet]:[--board-tag-text:color-mix(in_oklch,var(--background),black_85%)]! relative-color:data-dark:[&_.board-sheet]:[--board-accent:oklch(from_var(--accent)_0.8_c_h)]! relative-color:data-dark:[&_.board-sheet]:[--board-danger:oklch(from_var(--danger)_0.74_c_h)]!";
export const canvasDesk = "canvas-desk bg-background data-[tool=hand]:cursor-grab data-[tool=hand]:active:cursor-grabbing";
export const boardSheetImage = "absolute inset-0 z-[-1] w-full h-full object-cover pointer-events-none";

export type BoardPageDefinition = { id: string; settings: NotePageSettings; image?: string; loading?: boolean };

/* Someone else working on the board: the page they are on (an index, clamped to the pages that exist) and where on it their pointer starts, 0 to 1. */
export type BoardCollaborator = PresencePerson & { page: number; start: SimulatedPoint };

export type BoardProps = {
  /* The ink the sheets show. */
  document?: string;
  pages: BoardPageDefinition[];
  currentIndex: number;
  onCurrentIndexChange: (index: number) => void;
  /* Percent; 100 is every page at its real size (794px for A4 portrait). */
  zoom: number;
  onZoomChange: (zoom: number) => void;
  /* The desk edge the toolbar sits on. */
  toolbar?: BoardToolbarPlacement;
  /* floating: a card over the desk. docked: a bar along that edge that takes its own space. */
  toolbarMode?: Exclude<BoardToolbarMode, "inline">;
  /* Forces the toolbar's compact form on or off; by default it follows the desk's width. A tall side bar has room for every tool however narrow the desk is. */
  toolbarCompact?: boolean;
  /* The pages read-only, a View only pill where the toolbar sits, no selection toolbar. */
  viewOnly?: boolean;
  /* The pill's Make a copy to edit. */
  onMakeCopy?: () => void;
  /* Collaborators with access right now; their simulated pointers are drawn on their pages. */
  collaborators?: BoardCollaborator[];
  /* The collaborator whose pointer the desk keeps in view, until the desk is scrolled or pressed. */
  following?: string | null;
  onStopFollowing?: () => void;
  /* Threads pinned on the pages, with what the reader may do to them; with them the toolbar offers the Comment tool (unless view only, which reads them and writes nothing). */
  comments?: BoardComments;
  className?: string;
};

/* Desk pixels a followed cursor keeps from the desk's edges, or from a floating toolbar's clearance, before the desk scrolls to it. */
const FOLLOW_MARGIN = 64;
const NO_THREADS: readonly BoardCommentThread[] = [];

/* Scroll the desk so a point on one of its sheets (fractions of the page) stands in view, clear of the desk's padding (where a floating toolbar sits) by the follow margin; a point already in view stays put. */
function keepInView(desk: HTMLElement, sheet: HTMLElement, point: SimulatedPoint, smooth: boolean) {
  const page = sheet.getBoundingClientRect();
  const view = desk.getBoundingClientRect();
  const pad = getComputedStyle(desk);
  const edge = (value: string) => Math.max(FOLLOW_MARGIN, (parseFloat(value) || 0) + 16);
  const x = page.left - view.left + point.x * page.width;
  const y = page.top - view.top + point.y * page.height;
  const inside = x >= edge(pad.paddingLeft) && x <= desk.clientWidth - edge(pad.paddingRight) && y >= edge(pad.paddingTop) && y <= desk.clientHeight - edge(pad.paddingBottom);
  if (inside) return;
  desk.scrollBy({ left: x - desk.clientWidth / 2, top: y - desk.clientHeight / 2, behavior: smooth ? "smooth" : "auto" });
}

/* Collaborators' simulated pointers on one sheet, in page fractions so they stay on the same spot of the page at any zoom and scroll. A followed pointer that leaves the visible desk scrolls it back into the middle. */
function SheetCursors({ people, following }: { people: BoardCollaborator[]; following: string | null }) {
  const { motion } = useAppearance();
  const box = useRef<HTMLDivElement>(null);
  const points = useSimulatedCursors(people.map((person) => person.start));
  const followed = people.findIndex((person) => person.name === following);
  const target = followed >= 0 ? points[followed] : undefined;
  useEffect(() => {
    const sheet = box.current;
    const desk = sheet?.closest<HTMLElement>(".canvas-desk");
    if (!target || !sheet || !desk) return;
    keepInView(desk, sheet, target, motion === "full");
  }, [target, motion]);
  return (
    <div ref={box} className="pointer-events-none absolute inset-0" aria-hidden="true" data-board-overlay="">
      <LiveCursorLayer
        units="normalized"
        glide={PRESENCE_TICK}
        cursors={people.map((person, index) => ({ name: person.name, x: points[index]?.x ?? person.start.x, y: points[index]?.y ?? person.start.y }))}
      />
    </div>
  );
}

/* The Comment tool's key, when nothing that takes letters has the focus. */
const isCommentKey = (event: KeyboardEvent) =>
  event.key.toLowerCase() === "c" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !isTypingTarget(event.target) && !(event.target instanceof Element && event.target.closest("dialog, [role='dialog'], [role='listbox'], [role='menu'], [role='combobox']"));

/* A view-only board reads its comments and writes nothing: no composer, no edits, no resolving, no new pins. */
const readOnlyComments = ({ threads, currentUser, people, state, onRetry, onRead, now }: BoardComments): BoardComments => ({ threads, currentUser, people, state, onRetry, onRead, now });

/* Where the toolbar sits round the desk: a docked bar on the bottom or right edge comes after the desk, and a floating card leaves the desk's padding clear on its own edge only, so the pages never start under it. BoardToolbar's library stage lays itself out the same way. */
export const boardToolbarLayout = "data-[toolbar=bottom]:[&>.tool-palette-docked]:[order:1]! data-[toolbar=right]:[&>.tool-palette-docked]:[order:1]! data-[toolbar-mode=floating]:data-[toolbar=top]:[&_.canvas-desk]:pt-20! data-[toolbar-mode=floating]:data-[toolbar=bottom]:[&_.canvas-desk]:pb-20! data-[toolbar-mode=floating]:data-[toolbar=left]:[&_.canvas-desk]:ps-18! data-[toolbar-mode=floating]:data-[toolbar=right]:[&_.canvas-desk]:pe-18!";

export function Board({
  document = DEFAULT_BOARD,
  pages,
  currentIndex,
  onCurrentIndexChange,
  zoom,
  onZoomChange,
  toolbar = "top",
  toolbarMode = "floating",
  toolbarCompact,
  viewOnly = false,
  onMakeCopy,
  collaborators = [],
  following = null,
  onStopFollowing,
  comments,
  className,
}: BoardProps) {
  const platform = usePlatform();
  const { motion } = useAppearance();
  const toolSettings = useToolSettings();
  const stored = toolSettings.activeTool;
  const commenting = Boolean(comments) && !viewOnly;
  const commentState = comments?.state ?? "ready";
  const signedIn = Boolean(comments?.currentUser);
  /* The Comment tool works only where comments are offered to a signed-in reader and are not still loading; anywhere else a stored Comment tool reads as Select (the sheets' gestures and the toolbar's plate), and the store keeps it for the host that offered it. */
  const tool = stored === "comment" && !(commenting && signedIn && commentState !== "loading") ? "lasso" : stored;
  const desk = useRef<HTMLDivElement>(null);
  const navigation = useDeskNavigation({ desk, hand: tool === "hand", zoom, onZoom: onZoomChange });

  const pageIndex = Math.min(currentIndex, pages.length - 1);
  const current = pages[pageIndex] ?? pages[0];
  const currentPageId = current?.id ?? "page-1";
  const settings = current?.settings;
  /* Each page stacks at its own real width scaled by zoom, as the frontend lays them out: an A5 page stands narrower than an A4 one and a landscape page wider, and 100% is every page at its real size. */
  const boxOf = (page: BoardPageDefinition | undefined) => pageDimensions(page?.settings.size ?? "a4", page?.settings.orientation ?? "portrait");
  const currentBox = boxOf(current);
  /* Choosing the Ruler lays it on the current page. */
  useEffect(() => {
    if (tool === "ruler") showRuler(document, currentPageId, undefined, { width: currentBox.width, height: currentBox.height });
  }, [tool, currentPageId, document, currentBox.width, currentBox.height]);

  const live = collaborators.length > 0;
  const followed = live ? collaborators.find((person) => person.name === following) : undefined;

  /* Comments: numbered across the note in page order, one thread open at a time across every page, and the sheet under the pointer (else the current page, while the focus is in the board) placing while the Comment tool is out and nothing is open. A thread whose page is gone or still loading is not drawn. */
  const threads = comments?.threads ?? NO_THREADS;
  const layer = comments && viewOnly ? readOnlyComments(comments) : comments;
  const pageIds = pages.map((page) => page.id).join("\u0000");
  const numbers = useMemo(() => numberThreads(pageIds.split("\u0000"), threads), [pageIds, threads]);
  const showResolved = toolSettings.comment.showResolved;
  const [activeId, setActiveId] = useState<string | null>(null);
  const openId = activeId !== null && (isDraftThreadId(activeId) || numbers.has(activeId)) ? activeId : null;
  const [hovered, setHovered] = useState<string | null>(null);
  /* The sheets report the pointer only while the Comment tool is out, so a sheet left under another tool is forgotten rather than placed on when the tool comes back. */
  if (tool !== "comment" && hovered !== null) setHovered(null);
  /* Whether the reader is in this board (the focus is inside it), so that of several boards on one page (the library's gallery) only the one in use places on its current page; a sheet under the pointer places wherever it is. */
  const [focused, setFocused] = useState(false);
  const drawn = (id: string) => pages.some((page) => page.id === id && !page.loading);
  const placingOn = tool === "comment" && commentState === "ready" && openId === null ? (hovered && drawn(hovered) ? hovered : focused ? currentPageId : null) : null;
  /* How many threads N, Shift+N, Previous, and Next walk through: the drawn ones, resolved ones only when shown. */
  const stepCount = threads.filter((thread) => numbers.has(thread.id) && drawn(thread.pageId) && (showResolved || !thread.resolved)).length;
  /* The number a thread placed on the page at `index` takes: the next after every thread on the pages up to it. */
  const nextNumberFor = (index: number) => threads.filter((thread) => numbers.has(thread.id) && pages.findIndex((page) => page.id === thread.pageId) <= index).length + 1;
  /* Escape from the ghost pin puts the Comment tool down for the one before it. */
  const putDown = () => {
    const previous = getToolSettings().previousTool;
    setActiveTool(previous && previous !== "comment" ? previous : "lasso");
  };
  /* N and Shift+N, and a thread's Previous and Next: the next or previous thread in page order (open ones, unless resolved ones are shown), its page made current and its pin scrolled into view. */
  const step = (from: string | null, direction: 1 | -1) => {
    /* While the comments load or have failed, no pin is drawn, so there is nothing to step to. */
    if (commentState !== "ready") return;
    const list = threads
      .filter((thread) => numbers.has(thread.id) && drawn(thread.pageId) && (showResolved || !thread.resolved || thread.id === from))
      .sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0));
    if (list.length === 0) return;
    const index = from ? list.findIndex((thread) => thread.id === from) : -1;
    const next = index < 0 ? list[direction === 1 ? 0 : list.length - 1] : list[(index + direction + list.length) % list.length];
    if (next.id === from) return;
    setActiveId(next.id);
    const at = pages.findIndex((page) => page.id === next.pageId);
    if (at >= 0 && at !== pageIndex) onCurrentIndexChange(at);
    const view = desk.current;
    const sheet = view?.querySelector<HTMLElement>(`[data-page-id="${CSS.escape(next.pageId)}"]`);
    if (view && sheet) keepInView(view, sheet, next, motion === "full");
  };

  return (
    /* Board keys from anywhere in the board (the toolbar, the desk) act on the current page; a sheet handles its own first and marks the event. A docked toolbar takes its own row or column beside the desk; a floating one sits over it, and the desk keeps clear of it only on that edge. */
    <div
      className={cn("relative flex min-h-0 flex-1", boardToolbarLayout, !viewOnly && (toolbar === "left" || toolbar === "right") ? "flex-row" : "flex-col", className)}
      data-toolbar={viewOnly ? "top" : toolbar}
      data-toolbar-mode={viewOnly ? "floating" : toolbarMode}
      data-commenting={commenting || undefined}
      onFocus={commenting ? () => setFocused(true) : undefined}
      onBlur={
        commenting
          ? (event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
            }
          : undefined
      }
      onKeyDown={(event) => {
        if (event.defaultPrevented) return;
        const direction = comments ? commentStepOf(event) : 0;
        if (direction) {
          event.preventDefault();
          step(openId, direction);
          return;
        }
        /* C reaches the host's tool keys (useBoardShortcuts) only when the tool can be taken up: signed out it asks to sign in, and while the comments load it waits. */
        if (commenting && isCommentKey(event) && (!signedIn || commentState === "loading")) {
          event.preventDefault();
          if (!signedIn) comments?.onRequireSignIn?.();
          return;
        }
        if (!viewOnly && runBoardKey(event, platform, document, currentPageId)) event.preventDefault();
      }}
    >
      {viewOnly ? (
        <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 px-3 py-1.5 type-tiny font-medium border border-line rounded-full bg-[color-mix(in_srgb,var(--panel)_90%,transparent)] glass text-muted-foreground shadow-(--menu-shadow)">
          <Eye className="size-3.5" aria-hidden="true" />
          View only
          {onMakeCopy && (
            <>
              <button type="button" className="text-accent hover:underline" onClick={onMakeCopy}>
                Make a copy to edit
              </button>
            </>
          )}
        </div>
      ) : (
        <BoardToolbar
          placement={toolbar}
          mode={toolbarMode}
          compact={toolbarCompact}
          tool={stored}
          document={document}
          page={currentPageId}
          commenting={commenting ? { state: commentState, onRetry: comments?.onRetry, signedIn, onRequireSignIn: comments?.onRequireSignIn } : undefined}
        />
      )}
      <div
        className={cn("flex min-h-0 min-w-0 flex-1 flex-col", noteDesk)}
        data-background={settings?.color}
        data-dark={(settings && isDarkPaper(settings.color)) || undefined}
        style={{ "--note-page-background": pageColorValue(settings?.color ?? "white") } as CSSProperties}
      >
        {/* The desk is a canvas you scroll around, not a list: plain scrolling, no edge fade over the pages. */}
        <div
          ref={desk}
          className={cn("flex min-h-0 flex-1 flex-col items-center-safe gap-6 overflow-auto p-6", canvasDesk, live && cn(personHue, followFrame, "outline-2 outline-transparent -outline-offset-2 [&.canvas-desk]:transition-[outline-color] [&.canvas-desk]:duration-(--motion-control-duration) [&.canvas-desk]:ease-[ease] [&.canvas-desk]:data-following:shadow-none data-following:outline-(--avatar)"))}
          data-tone={followed ? avatarTone(followed.name) : undefined}
          data-following={followed ? "" : undefined}
          data-tool={tool === "hand" ? "hand" : undefined}
          onWheel={followed ? onStopFollowing : undefined}
          onPointerDown={(event) => {
            if (followed) onStopFollowing?.();
            navigation.onPointerDown(event);
          }}
          onPointerMove={navigation.onPointerMove}
          onPointerUp={navigation.onPointerUp}
          onPointerCancel={navigation.onPointerCancel}
        >
          {pages.map((page, index) => {
            const here = live ? collaborators.filter((person) => Math.min(person.page, pages.length - 1) === index) : [];
            return (
              <BoardSheet
                key={page.id}
                document={document}
                sheet={page.settings.background}
                page={index + 1}
                pageId={page.id}
                width={boxOf(page).width * (zoom / 100)}
                size={page.settings.size}
                orientation={page.settings.orientation}
                tool={tool}
                readOnly={viewOnly || page.loading}
                loading={page.loading}
                onActivate={() => onCurrentIndexChange(index)}
                onPointerEnter={tool === "comment" ? () => setHovered(page.id) : undefined}
                onPointerLeave={tool === "comment" ? () => setHovered((value) => (value === page.id ? null : value)) : undefined}
                data-page-id={page.id}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- a session object URL the user chose. */}
                {page.image && <img className={boardSheetImage} src={page.image} alt="" />}
                {layer && !page.loading && (
                  <SheetComments
                    pageId={page.id}
                    page={index + 1}
                    comments={layer}
                    numbers={numbers}
                    total={numbers.size}
                    stepCount={stepCount}
                    nextNumber={nextNumberFor(index)}
                    activeId={openId}
                    onActiveChange={setActiveId}
                    showResolved={showResolved}
                    placing={placingOn === page.id}
                    onCancelPlacing={putDown}
                    onStep={step}
                  />
                )}
                {here.length > 0 && <SheetCursors key={here.map((person) => person.name).join(" ")} people={here} following={followed?.name ?? null} />}
              </BoardSheet>
            );
          })}
        </div>
      </div>
    </div>
  );
}
