"use client";

import { useSyncExternalStore } from "react";
import { rebind, rerouteConnectors } from "@/lib/eigennote/canvas/connectors";
import { emptyHistory, pushHistory, takeRedo, takeUndo, type History } from "@/lib/eigennote/canvas/history";
import { flipObject, newIdFor, translateObject, unionBounds, type BoardObject } from "@/lib/eigennote/canvas/objects";
import { sampleEllipse } from "@/lib/eigennote/canvas/strokes";
import { turnSelection } from "@/lib/eigennote/canvas/transform";

/* The objects of every board in the session, in module memory like the other local stores in lib/eigennote: per document, per page, the ink, shapes, and blocks in paint order and that page's undo history, plus the document's one selection and a session clipboard. The store itself saves nothing: the Note's document is its note's own id, and lib/eigennote/NoteInk.ts loads each page's ink into it from the database and saves it back. DEFAULT_BOARD is the in-memory sample that the #board entry and Axya's Whiteboard panel open, which no note row holds and a reload starts again. */

export const DEFAULT_BOARD = "spectral-theorem-notes";
export const DEFAULT_PAGE = "page-1";

export type BoardSelection = { page: string; ids: readonly string[] };
export type BoardPageState = { objects: readonly BoardObject[]; history: History<readonly BoardObject[]> };
type BoardState = { pages: Readonly<Record<string, BoardPageState>>; selection: BoardSelection | null };

const EMPTY_PAGE: BoardPageState = { objects: [], history: emptyHistory() };

/* The sample note opens with the ellipse on its first page, selected so the selection toolbar shows on arrival. */
function seed(document: string): BoardState {
  if (document !== DEFAULT_BOARD) return { pages: {}, selection: null };
  const ellipse = sampleEllipse();
  return { pages: { [DEFAULT_PAGE]: { objects: [ellipse], history: emptyHistory() } }, selection: { page: DEFAULT_PAGE, ids: [ellipse.id] } };
}

const boards = new Map<string, BoardState>();
const seeds = new Map<string, BoardState>();
const listeners = new Map<string, Set<() => void>>();

const seedFor = (document: string) => {
  let state = seeds.get(document);
  if (!state) {
    state = seed(document);
    seeds.set(document, state);
  }
  return state;
};
const board = (document: string) => boards.get(document) ?? seedFor(document);

function set(document: string, next: BoardState) {
  boards.set(document, next);
  listeners.get(document)?.forEach((listener) => listener());
}

/* One subscribe function per document, so useSyncExternalStore does not resubscribe on every render. */
const subscribers = new Map<string, (listener: () => void) => () => void>();
function subscribeTo(document: string) {
  let subscribe = subscribers.get(document);
  if (!subscribe) {
    subscribe = (listener: () => void) => {
      let group = listeners.get(document);
      if (!group) {
        group = new Set();
        listeners.set(document, group);
      }
      group.add(listener);
      return () => {
        group.delete(listener);
      };
    };
    subscribers.set(document, subscribe);
  }
  return subscribe;
}

/* Give a board of its own (a library example's, say) the objects it opens with, per page, without a selection or any history. Only an empty board takes a seed: the sample note is never touched, and a board already drawn on this session, or already seeded, keeps what it has, so edits survive navigation. The seed is what the server renders too, so it agrees with the browser. */
export function seedBoard(document: string, pages: Readonly<Record<string, readonly BoardObject[]>>) {
  if (document === DEFAULT_BOARD || boards.has(document)) return;
  const current = seeds.get(document);
  if (current && Object.values(current.pages).some((page) => page.objects.length > 0)) return;
  /* A seed's connectors are routed onto their targets as it is taken, as any write would route them. */
  seeds.set(document, { pages: Object.fromEntries(Object.entries(pages).map(([page, objects]) => [page, { objects: rerouteConnectors([], objects), history: emptyHistory() }])), selection: null });
  listeners.get(document)?.forEach((listener) => listener());
}

/* Replaces a board's pages with objects read from elsewhere (a whiteboard panel saved on the server), each page's undo history starting empty and nothing selected; routed onto their targets as any write is. */
export function loadBoard(document: string, pages: Readonly<Record<string, readonly BoardObject[]>>) {
  set(document, { pages: Object.fromEntries(Object.entries(pages).map(([page, objects]) => [page, { objects: rerouteConnectors([], objects), history: emptyHistory() }])), selection: null });
}

/* Every page's objects of a board, and a way to hear each change to it, for a host that saves the board somewhere. */
export const boardObjects = (document: string): Readonly<Record<string, readonly BoardObject[]>> => Object.fromEntries(Object.entries(board(document).pages).map(([page, state]) => [page, state.objects]));
export const subscribeBoard = (document: string, listener: () => void) => subscribeTo(document)(listener);

const pageOf = (state: BoardState, page: string) => state.pages[page] ?? EMPTY_PAGE;
const serverPage = (document: string, page: string) => pageOf(seedFor(document), page);

export function useBoardPage(document: string, page: string): BoardPageState {
  return useSyncExternalStore(subscribeTo(document), () => pageOf(board(document), page), () => serverPage(document, page));
}

export function useBoardSelection(document: string): BoardSelection | null {
  return useSyncExternalStore(subscribeTo(document), () => board(document).selection, () => seedFor(document).selection);
}

export const getPageObjects = (document: string, page: string) => pageOf(board(document), page).objects;
export const getSelection = (document: string) => board(document).selection;

/* What one write puts on a page: new objects, routed against `from` (the page as the change began) unless it is undo or redo; a history to set, or `step`, which records the routed page as one undoable step. */
type PageWrite = { objects?: readonly BoardObject[]; from?: readonly BoardObject[]; history?: BoardPageState["history"]; step?: boolean };

/* The store's one write. Every write of objects except undo and redo passes through `rerouteConnectors` (lib/eigennote/canvas/connectors.ts), so the connectors bound to whatever changed are carried with it in the same step; undo and redo pass no `from`, because their snapshots already agree. */
function writePage(document: string, page: string, write: PageWrite, selection?: BoardSelection | null) {
  const state = board(document);
  const current = pageOf(state, page);
  const objects = write.objects ? (write.from ? rerouteConnectors(write.from, write.objects) : write.objects) : current.objects;
  const history = write.step ? pushHistory(current.history, { before: current.objects, after: objects }) : (write.history ?? current.history);
  set(document, { pages: { ...state.pages, [page]: { objects, history } }, selection: selection === undefined ? state.selection : selection });
}

/* Replace a page's objects as one undoable step. */
export function commitPage(document: string, page: string, next: readonly BoardObject[], selection?: BoardSelection | null) {
  const current = pageOf(board(document), page);
  if (next === current.objects) {
    if (selection !== undefined) setSelection(document, selection);
    return;
  }
  writePage(document, page, { objects: next, from: current.objects, step: true }, selection);
}

/* A gesture that changes the page many times but is one step, the eraser's drag: the frontend suppresses its per-object snapshots and checkpoints once on release. */
const openEdits = new Map<string, readonly BoardObject[]>();
const editKey = (document: string, page: string) => `${document}\u0000${page}`;

export function beginEdit(document: string, page: string) {
  const key = editKey(document, page);
  if (!openEdits.has(key)) openEdits.set(key, pageOf(board(document), page).objects);
}
/* A gesture replays from the page its edit began with, so its connectors are routed against that page rather than the last frame's. */
export function liveEdit(document: string, page: string, next: readonly BoardObject[]) {
  writePage(document, page, { objects: next, from: openEdits.get(editKey(document, page)) ?? pageOf(board(document), page).objects });
}
export function endEdit(document: string, page: string) {
  const key = editKey(document, page);
  const before = openEdits.get(key);
  if (before === undefined) return;
  openEdits.delete(key);
  const current = pageOf(board(document), page);
  if (current.objects === before) return;
  writePage(document, page, { history: pushHistory(current.history, { before, after: current.objects }) });
}

/* Undo and redo discard the selection, as the frontend's discardActiveObject does after applying a step. */
export function undo(document: string, page: string) {
  endEdit(document, page);
  const taken = takeUndo(pageOf(board(document), page).history);
  if (taken) writePage(document, page, { objects: taken.entry.before, history: taken.history }, null);
}
export function redo(document: string, page: string) {
  endEdit(document, page);
  const taken = takeRedo(pageOf(board(document), page).history);
  if (taken) writePage(document, page, { objects: taken.entry.after, history: taken.history }, null);
}

/* Add an object on top; `select` leaves it selected, as the frontend's shape and block tools set the new object active. */
export function addObject(document: string, page: string, object: BoardObject, select = false) {
  commitPage(document, page, [...getPageObjects(document, page), object], select ? { page, ids: [object.id] } : undefined);
}

/* Swap one object for its edited self in place, keeping its depth, as one step. */
export function replaceObject(document: string, page: string, next: BoardObject, select = false) {
  const objects = getPageObjects(document, page);
  const index = objects.findIndex((object) => object.id === next.id);
  if (index < 0) return;
  commitPage(document, page, objects.map((object, at) => (at === index ? next : object)), select ? { page, ids: [next.id] } : undefined);
}

export function removeObject(document: string, page: string, id: string) {
  const objects = getPageObjects(document, page);
  if (!objects.some((object) => object.id === id)) return;
  const selection = getSelection(document);
  const kept = selection?.page === page ? selection.ids.filter((entry) => entry !== id) : undefined;
  commitPage(document, page, objects.filter((object) => object.id !== id), kept ? { page, ids: kept } : undefined);
}

/* Duplicating a page carries its objects, its connectors bound to the copies; its history starts empty. */
export function copyPage(document: string, from: string, to: string) {
  const originals = getPageObjects(document, from);
  const ids = new Map(originals.map((object) => [object.id, newIdFor(object)]));
  const objects = originals.map((object) => rebind({ ...object, id: ids.get(object.id) ?? newIdFor(object) }, ids));
  writePage(document, to, { objects, history: emptyHistory() });
}

/* Forget a deleted page, its history with it, so no undo can restore objects onto a page that is gone. */
export function dropPage(document: string, page: string) {
  const state = board(document);
  if (!(page in state.pages)) return;
  const pages = { ...state.pages };
  delete pages[page];
  set(document, { pages, selection: state.selection?.page === page ? null : state.selection });
}

// Selection

export function setSelection(document: string, selection: BoardSelection | null) {
  const state = board(document);
  const next = selection && selection.ids.length > 0 ? selection : null;
  if (next === state.selection) return;
  if (next && state.selection && next.page === state.selection.page && next.ids.length === state.selection.ids.length && next.ids.every((id, index) => id === state.selection?.ids[index])) return;
  set(document, { ...state, selection: next });
}
export const clearSelection = (document: string) => setSelection(document, null);

/* An object in a group selects its whole group. */
export function withGroups(objects: readonly BoardObject[], ids: readonly string[]) {
  const groups = new Set(objects.filter((object) => ids.includes(object.id) && object.group).map((object) => object.group));
  return objects.filter((object) => ids.includes(object.id) || (object.group && groups.has(object.group))).map((object) => object.id);
}

export function selectAll(document: string, page: string) {
  setSelection(document, { page, ids: getPageObjects(document, page).map((object) => object.id) });
}

/* The selected objects of a page, in paint order. */
export function selectedOn(document: string, page: string) {
  const selection = getSelection(document);
  if (!selection || selection.page !== page) return [];
  return getPageObjects(document, page).filter((object) => selection.ids.includes(object.id));
}

function editSelection(document: string, edit: (objects: readonly BoardObject[], ids: ReadonlySet<string>, page: string) => { objects: readonly BoardObject[]; selected?: readonly string[] } | null) {
  const selection = getSelection(document);
  if (!selection) return;
  const result = edit(getPageObjects(document, selection.page), new Set(selection.ids), selection.page);
  if (!result) return;
  const ids = result.selected ?? selection.ids;
  commitPage(document, selection.page, result.objects, ids.length ? { page: selection.page, ids } : null);
}

export function deleteSelection(document: string) {
  editSelection(document, (objects, ids) => ({ objects: objects.filter((object) => !ids.has(object.id)), selected: [] }));
}

let groupCounter = 0;
const newGroupId = () => {
  groupCounter += 1;
  return `group-${groupCounter}`;
};

/* Copies land 20px down and to the right, as the frontend's duplicate and paste place them; groups copy as new groups, and a connector's ends bind to the copies made with it and to nothing left behind. */
function cloneAll(objects: readonly BoardObject[], offset: number) {
  const groups = new Map<string, string>();
  const ids = new Map(objects.map((object) => [object.id, newIdFor(object)]));
  return objects.map((object) => {
    let group = object.group;
    if (group) {
      const mapped = groups.get(group) ?? newGroupId();
      groups.set(group, mapped);
      group = mapped;
    }
    return rebind({ ...translateObject(object, offset, offset), id: ids.get(object.id) ?? newIdFor(object), group, locked: false }, ids);
  });
}

export function duplicateSelection(document: string) {
  editSelection(document, (objects, ids) => {
    const clones = cloneAll(objects.filter((object) => ids.has(object.id)), 20);
    return { objects: [...objects, ...clones], selected: clones.map((clone) => clone.id) };
  });
}

let clipboard: readonly BoardObject[] = [];
const clipboardListeners = new Set<() => void>();
const subscribeClipboard = (listener: () => void) => {
  clipboardListeners.add(listener);
  return () => {
    clipboardListeners.delete(listener);
  };
};
export const hasClipboard = () => clipboard.length > 0;
export function useClipboardFilled() {
  return useSyncExternalStore(subscribeClipboard, hasClipboard, () => false);
}

export function copySelection(document: string) {
  const selection = getSelection(document);
  if (!selection) return;
  clipboard = selectedOn(document, selection.page);
  clipboardListeners.forEach((listener) => listener());
}
export function cutSelection(document: string) {
  copySelection(document);
  deleteSelection(document);
}
/* The frontend pastes its clipboard 20px from where it was copied, every time. */
export function paste(document: string, page: string) {
  if (!clipboard.length) return;
  const clones = cloneAll(clipboard, 20);
  commitPage(document, page, [...getPageObjects(document, page), ...clones], { page, ids: clones.map((clone) => clone.id) });
}

export function bringToFront(document: string) {
  editSelection(document, (objects, ids) => ({ objects: [...objects.filter((object) => !ids.has(object.id)), ...objects.filter((object) => ids.has(object.id))] }));
}
export function sendToBack(document: string) {
  editSelection(document, (objects, ids) => ({ objects: [...objects.filter((object) => ids.has(object.id)), ...objects.filter((object) => !ids.has(object.id))] }));
}

/* Locked objects keep their place: they do not move or flip, though they can still be deleted, copied, and restacked. */
export function moveSelection(document: string, dx: number, dy: number) {
  if (dx === 0 && dy === 0) return;
  editSelection(document, (objects, ids) => ({ objects: objects.map((object) => (ids.has(object.id) && !object.locked ? translateObject(object, dx, dy) : object)) }));
}

export function flipSelection(document: string, axis: "horizontal" | "vertical") {
  editSelection(document, (objects, ids) => {
    const box = unionBounds(objects.filter((object) => ids.has(object.id) && !object.locked));
    if (!box) return null;
    const center = { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 };
    return { objects: objects.map((object) => (ids.has(object.id) && !object.locked ? flipObject(object, axis, center) : object)) };
  });
}

/* Turn what is selected by a fixed angle about its center, one undoable step; locked objects stay as they are. */
export function rotateSelectionBy(document: string, degrees: number) {
  editSelection(document, (objects, ids) => {
    const next = turnSelection(objects, ids, degrees);
    return next ? { objects: next } : null;
  });
}

export function setSelectionLocked(document: string, locked: boolean) {
  editSelection(document, (objects, ids) => ({ objects: objects.map((object) => (ids.has(object.id) ? { ...object, locked } : object)) }));
}

export function groupSelection(document: string) {
  const id = newGroupId();
  editSelection(document, (objects, ids) => (ids.size < 2 ? null : { objects: objects.map((object) => (ids.has(object.id) ? { ...object, group: id } : object)) }));
}
export function ungroupSelection(document: string) {
  editSelection(document, (objects, ids) => ({ objects: objects.map((object) => (ids.has(object.id) ? { ...object, group: undefined } : object)) }));
}
