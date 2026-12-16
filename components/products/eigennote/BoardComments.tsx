"use client";

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, ChevronUp, RotateCcw } from "@razzui/ui/icons";
import { CommentPins, type CommentPin, type CommentPoint } from "@razzui/ui/collaboration/CommentAnchors";
import { CommentThread, type ThreadComment } from "@razzui/ui/collaboration/CommentThread";
import { Button } from "@razzui/ui/buttons/Button";
import type { Profile } from "@razzui/ui/people/ProfileHoverCard";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { isTypingTarget } from "@/lib/eigennote/canvas/keys";
import { toolForKey } from "@/lib/eigennote/ToolSettings";
import { cn } from "@razzui/ui/lib/utils";

/* Comments pinned on a board's pages (a proposal: Eigennote has no comments; the kit's seeded note comments are what they show). One sheet's layer is SheetComments, gap-4's CommentPins over the threads on that page, in page fractions as LiveCursorLayer places cursors, so a pin holds its spot at any zoom and scroll; its thread opens in CommentPins' Popover as gap-4's CommentThread under a header ("Comment 2 of 5" with Previous and Next). The layer is an overlay, never ink: it is an HTML child of the sheet outside its svg, marked `data-board-overlay`, so nothing that reads the page's objects (undo, covers, the page overview, export) ever meets it. Board mounts one per page from its `comments` prop and owns the one open thread across pages; any other BoardSheet host can mount it alone, read only when it passes no handlers. */

export type BoardCommentThread = {
  /* The first comment's id. */
  id: string;
  /* A BoardPageDefinition id. */
  pageId: string;
  /* Fractions of that page, 0 to 1, as LiveCursorLayer places cursors. */
  x: number;
  y: number;
  /* The first comment, then its replies in order. */
  comments: ThreadComment[];
  resolved?: { by: Profile; at: number | string } | null;
  lastReadAt?: number | string | null;
};

export type BoardComments = {
  threads: readonly BoardCommentThread[];
  /* Null when signed out. */
  currentUser: Profile | null;
  /* Who @ can mention; the note's people. */
  people?: readonly Profile[];
  state?: "ready" | "loading" | "error";
  onRetry?: () => void;
  /* Returns the new thread's id so it stays open; omit every on* to make the layer read only. */
  onAdd?: (pageId: string, point: { x: number; y: number }, body: string) => string | void | Promise<string | void>;
  onReply?: (threadId: string, body: string) => void;
  onEdit?: (commentId: string, body: string) => void;
  onResolve?: (threadId: string, resolved: boolean) => void;
  /* The first comment deletes the thread. */
  onDelete?: (commentId: string) => void;
  onRead?: (threadId: string) => void;
  onRequireSignIn?: () => void;
  /* A fixed clock for examples. */
  now?: number;
};

/* Where a thread with no position stands, for a host whose rows predate positions: a column down the page's right margin, a pin's height apart, wrapping into a second column after fourteen. */
export function marginPoint(index: number): { x: number; y: number } {
  const row = index % 14;
  const column = Math.floor(index / 14) % 2;
  return { x: 0.955 - column * 0.05, y: 0.06 + row * 0.064 };
}

/* The id the draft pin of a page answers to while its first comment is being written. */
export const draftThreadId = (pageId: string) => `draft:${pageId}`;
export const isDraftThreadId = (id: string | null | undefined) => Boolean(id?.startsWith("draft:"));

const toMs = (value: number | string) => (typeof value === "number" ? value : new Date(value).getTime());

/* When a thread was made: its first comment. */
export const threadMadeAt = (thread: BoardCommentThread) => (thread.comments[0] ? toMs(thread.comments[0].createdAt) : Number.POSITIVE_INFINITY);

/* Pin numbers across a note: pages in order, then each page's threads in the order they were made. Resolved threads are counted too, so resolving one never renumbers the rest; threads on pages that are gone are not. */
export function numberThreads(pageIds: readonly string[], threads: readonly BoardCommentThread[]): Map<string, number> {
  const order = new Map(pageIds.map((id, index) => [id, index]));
  const sorted = threads
    .map((thread, index) => ({ thread, index }))
    .filter(({ thread }) => order.has(thread.pageId) && thread.comments.length > 0)
    .sort((a, b) => (order.get(a.thread.pageId) ?? 0) - (order.get(b.thread.pageId) ?? 0) || threadMadeAt(a.thread) - threadMadeAt(b.thread) || a.index - b.index);
  return new Map(sorted.map(({ thread }, index) => [thread.id, index + 1]));
}

/* Comments by someone else after the reader last read the thread; a thread with no read time has nothing marked, as CommentThread reads it. */
function hasUnread(thread: BoardCommentThread, reader: Profile | null) {
  if (thread.lastReadAt === null || thread.lastReadAt === undefined) return false;
  const readAt = toMs(thread.lastReadAt);
  return thread.comments.some((comment) => toMs(comment.createdAt) > readAt && comment.author.handle !== reader?.handle);
}

/* N opens the next thread and Shift+N the previous, from anywhere in a board except while typing or inside a list or menu that takes letters. 0 when the event is neither. */
const LETTER_WIDGETS = "[role='listbox'], [role='menu'], [role='menuitem'], [role='option'], [role='combobox'], [role='slider']";
export function commentStepOf(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "target">): 1 | -1 | 0 {
  if (event.key.toLowerCase() !== "n" || event.ctrlKey || event.metaKey || event.altKey) return 0;
  const target = event.target;
  if (isTypingTarget(target) || (target instanceof Element && target.closest(LETTER_WIDGETS))) return 0;
  return event.shiftKey ? -1 : 1;
}

/* A tool's own letter or digit with no modifier, pressed on a pin or the ghost: it goes on to the host's tool keys, so the reader can leave comment mode by key as from the page (the ghost holds the focus while placing). Inside a thread the host's keys leave it alone, since the thread is a dialog. */
const isToolKey = (event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "target">) =>
  event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !isTypingTarget(event.target) && toolForKey(event.key) !== undefined;

/* Who reads a read-only layer when nobody is signed in. CommentThread offers Sign in to reply to a signed-out reader; a layer with no handlers offers nothing to sign in for, so it reads as a reader who may not write. Never shown, never mentioned. */
const NO_WRITER: Profile = { name: "", handle: "", stats: { contributions: 0, solved: 0, followers: 0 } };

type Draft = { point: CommentPoint; sending?: { body: string; at: number; failed: boolean } };

export type SheetCommentsProps = {
  pageId: string;
  /* The page's place in the note, from 1, for the layer's name. */
  page: number;
  comments: BoardComments;
  /* Pin numbers across the note (Board's numberThreads); without it, this page's threads are numbered by when they were made. */
  numbers?: ReadonlyMap<string, number>;
  /* How many threads the note has, for "Comment 2 of 5"; by default this page's. */
  total?: number;
  /* How many threads Previous and Next walk through (open ones, unless resolved ones are shown), so they are disabled when there is nowhere else to go; by default this page's. */
  stepCount?: number;
  /* The number a thread placed here would take; by default the next after this page's. */
  nextNumber?: number;
  /* The open thread; without it the layer keeps its own. */
  activeId?: string | null;
  onActiveChange?: (id: string | null) => void;
  showResolved?: boolean;
  /* A ghost pin follows the pointer and a press drops a draft (CommentPins' placing); needs `onAdd` and a reader. */
  placing?: boolean;
  /* Placing ended without a draft: Escape from the ghost. */
  onCancelPlacing?: () => void;
  /* Previous and Next in a thread's header; without it they step through this page's threads. */
  onStep?: (from: string, direction: 1 | -1) => void;
  className?: string;
};

export function SheetComments({
  pageId,
  page,
  comments,
  numbers: numbersProp,
  total: totalProp,
  stepCount: stepCountProp,
  nextNumber,
  activeId: activeProp,
  onActiveChange,
  showResolved = false,
  placing = false,
  onCancelPlacing,
  onStep,
  className,
}: SheetCommentsProps) {
  const { threads, currentUser, people: peopleProp, state = "ready", onAdd, onReply, onEdit, onResolve, onDelete, onRead, onRequireSignIn, now } = comments;
  const [ownActive, setOwnActive] = useState<string | null>(null);
  const activeId = activeProp === undefined ? ownActive : activeProp;
  const setActive = (id: string | null) => {
    if (activeProp === undefined) setOwnActive(id);
    onActiveChange?.(id);
  };
  const draftId = draftThreadId(pageId);
  const [draft, setDraft] = useState<Draft | null>(null);
  /* A draft nobody is sending goes as soon as its thread is no longer the open one: closing an empty draft discards it. */
  if (draft && !draft.sending && activeId !== draftId) setDraft(null);
  /* CommentPins ends placing after a press too; only an ending with no press in it is the reader putting the tool down. */
  const placed = useRef(false);

  const readOnly = !onAdd && !onReply && !onEdit && !onResolve && !onDelete;
  const here = useMemo(() => threads.filter((thread) => thread.pageId === pageId && thread.comments.length > 0), [threads, pageId]);
  const numbers = useMemo(() => numbersProp ?? numberThreads([pageId], here), [numbersProp, pageId, here]);
  const byId = useMemo(() => new Map(here.map((thread) => [thread.id, thread])), [here]);
  const people = useMemo(() => {
    if (peopleProp) return peopleProp;
    const seen = new Map<string, Profile>();
    for (const thread of threads) for (const comment of thread.comments) seen.set(comment.author.handle, comment.author);
    if (currentUser) seen.set(currentUser.handle, currentUser);
    return [...seen.values()];
  }, [peopleProp, threads, currentUser]);
  const total = totalProp ?? here.length;
  const viewer = currentUser ?? (readOnly ? NO_WRITER : null);
  const canPlace = placing && !readOnly && Boolean(onAdd) && currentUser !== null && state === "ready";

  if (state !== "ready") return null;

  const pins: CommentPin[] = here
    .map((thread) => ({
      id: thread.id,
      x: thread.x,
      y: thread.y,
      author: thread.comments[0]?.author.name ?? "",
      number: numbers.get(thread.id),
      unread: hasUnread(thread, currentUser),
      resolved: Boolean(thread.resolved),
      preview: thread.comments[0]?.body.split("\n")[0],
    }))
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0));
  if (draft && currentUser) pins.push({ id: draftId, ...draft.point, author: currentUser.name, number: nextNumber ?? here.length + 1 });

  /* Without a host to step across pages, Previous and Next walk this page's threads in number order (open ones, unless resolved ones are shown). */
  const stepCount = stepCountProp ?? pins.filter((pin) => pin.id !== draftId && (showResolved || !pin.resolved)).length;
  const step = (from: string, direction: 1 | -1) => {
    if (onStep) {
      onStep(from, direction);
      return;
    }
    const list = pins.filter((pin) => pin.id !== draftId && (showResolved || !pin.resolved || pin.id === from));
    const index = list.findIndex((pin) => pin.id === from);
    const next = list[(index + direction + list.length) % list.length];
    if (next && next.id !== from) setActive(next.id);
  };

  const settle = (id: string | void) => {
    setDraft(null);
    setActive(id ?? null);
  };
  const send = (body: string) => {
    const current = draft;
    if (!current || !onAdd) return;
    const sending = { body, at: now ?? Date.now(), failed: false };
    setDraft({ ...current, sending });
    const fail = () => setDraft((value) => (value ? { ...value, sending: { ...sending, failed: true } } : value));
    let result: ReturnType<NonNullable<BoardComments["onAdd"]>>;
    try {
      result = onAdd(pageId, current.point, body);
    } catch {
      fail();
      return;
    }
    if (result && typeof (result as Promise<string | void>).then === "function") (result as Promise<string | void>).then(settle, fail);
    else settle(result as string | void);
  };

  const renderThread = (pin: CommentPin, number: number) => {
    if (pin.id === draftId) {
      if (!draft || !currentUser) return null;
      const sent = draft.sending;
      return (
        <div className="flex min-w-0 flex-col gap-2">
          <div className="board-comment-header flex min-h-7 items-center">
            <span className="type-tiny text-muted-foreground">New comment</span>
          </div>
          <CommentThread
            thread={{ id: draftId, comments: sent ? [{ id: `${draftId}-sending`, author: currentUser, body: sent.body, createdAt: sent.at }] : [] }}
            variant="plain"
            currentUser={currentUser}
            people={people}
            canEdit={() => false}
            onReply={sent ? undefined : send}
            autoFocus={!sent}
            now={now}
          />
          {sent?.failed && (
            <div className="flex flex-wrap items-center gap-2" role="alert">
              <p className="min-w-0 flex-1 type-small text-(--failure) light:text-[color-mix(in_oklch,var(--failure)_80%,var(--foreground))]">The comment could not be added.</p>
              <Button variant="quiet" className="h-7 min-h-7 px-2 type-tiny" onClick={() => send(sent.body)}>
                <RotateCcw aria-hidden="true" />
                Try again
              </Button>
            </div>
          )}
        </div>
      );
    }
    const thread = byId.get(pin.id);
    if (!thread) return null;
    /* Somewhere else to go: another thread among those stepped through, this one aside. */
    const elsewhere = stepCount - (showResolved || !thread.resolved ? 1 : 0) > 0;
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <div className="board-comment-header flex min-h-7 items-center gap-0.5">
          <span className="min-w-0 flex-1 type-tiny tabular-nums text-muted-foreground">{`Comment ${number} of ${total}`}</span>
          <Tooltip content="Previous comment" shortcut="Shift+N" labels>
            <Button variant="quiet" icon className="size-7 min-h-7 [.board-comment-header_&]:rounded-(--radius-item)!" aria-keyshortcuts="Shift+N" disabled={!elsewhere} onClick={() => step(thread.id, -1)}>
              <ChevronUp aria-hidden="true" />
            </Button>
          </Tooltip>
          <Tooltip content="Next comment" shortcut="N" labels>
            <Button variant="quiet" icon className="size-7 min-h-7 [.board-comment-header_&]:rounded-(--radius-item)!" aria-keyshortcuts="N" disabled={!elsewhere} onClick={() => step(thread.id, 1)}>
              <ChevronDown aria-hidden="true" />
            </Button>
          </Tooltip>
        </div>
        <CommentThread
          key={thread.id}
          thread={{ id: thread.id, comments: thread.comments, resolved: thread.resolved ?? null }}
          variant="plain"
          currentUser={viewer}
          people={people}
          lastReadAt={thread.lastReadAt ?? null}
          canEdit={readOnly ? () => false : undefined}
          onReply={onReply ? (body) => onReply(thread.id, body) : undefined}
          onEdit={onEdit}
          onDelete={onDelete}
          onResolvedChange={onResolve ? (resolved) => onResolve(thread.id, resolved) : undefined}
          onRead={onRead ? () => onRead(thread.id) : undefined}
          onRequireSignIn={onRequireSignIn}
          now={now}
        />
      </div>
    );
  };

  const placingHere = canPlace && activeId === null;
  /* Placing holds the focus on the ghost pin; when it ends without a draft (Escape, or a tool key), the ghost goes, so the page under it takes the focus first and the board's keys keep working. */
  const focusSheet = (from: Element) => from.closest(".board-sheet")?.querySelector<SVGSVGElement>(".board-surface[tabindex]")?.focus({ preventScroll: true });
  return (
    /* The layer's keys and presses are its own: they reach the sheet and the desk through React (a pin's popover is portaled but still a child here), where Delete, the arrows, and Mod+Z mean the ink. Only N and Shift+N go on, to step between threads, and a tool's key pressed on a pin or the ghost, to change tools. While placing, a press on a pin already there opens it, as in Figma's comment mode, rather than dropping a new pin on top of it: the board's stylesheet gives those pins the pointer back, and the press is kept from the placing layer here (the click that follows opens the thread). */
    <div
      className={cn("pointer-events-none absolute inset-0 [&_.comment-pins[data-placing]_.comment-pin:not(.comment-pin-ghost)]:pointer-events-auto!", className)}
      data-board-overlay=""
      onKeyDown={(event) => {
        if (commentStepOf(event)) return;
        if (!isToolKey(event)) {
          event.stopPropagation();
          return;
        }
        if (event.target instanceof Element && event.target.closest(".comment-pin-ghost")) focusSheet(event.currentTarget);
      }}
      onPointerDownCapture={(event) => {
        if (placingHere && event.target instanceof Element && event.target.closest(".comment-pin:not(.comment-pin-ghost)")) event.stopPropagation();
      }}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <CommentPins
        pins={pins}
        activeId={activeId}
        onActiveChange={setActive}
        renderThread={renderThread}
        placing={placingHere}
        onPlace={(point) => {
          placed.current = true;
          setDraft({ point });
          setActive(draftId);
        }}
        onPlacingChange={(next) => {
          if (next) return;
          if (placed.current) {
            placed.current = false;
            return;
          }
          const ghost = window.document.activeElement;
          if (ghost instanceof Element && ghost.closest(".comment-pin-ghost")) focusSheet(ghost);
          onCancelPlacing?.();
        }}
        showResolved={showResolved}
        label={`Comments on page ${page}`}
      />
    </div>
  );
}
