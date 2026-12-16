"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import { ArrowDown, ArrowUp, ClipboardPaste, CopyPlus, CornerDownRight, FlipHorizontal, FlipVertical, Group, Lock, LockOpen, MoveUpRight, Pencil, Scissors, Ungroup } from "@razzui/ui/icons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Button } from "@razzui/ui/buttons/Button";
import { Loader } from "@razzui/ui/feedback/Loader";
import { toast } from "@razzui/ui/feedback/Toast";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { createLiveSource, LiveLayer, ObjectView } from "@/components/products/eigennote/BoardInk";
import { createLaserSource, LaserLayer } from "@/components/products/eigennote/BoardLaser";
import { BoardGuides, createGuideSource } from "@/components/products/eigennote/BoardGuides";
import { ConnectorEndHandles, boardHandle } from "@/components/products/eigennote/BoardConnector";
import { captionDraft, connectorsFollowing, isConnector } from "@/lib/eigennote/canvas/connectors";
import type { ShapeObject } from "@/lib/eigennote/canvas/shapes";
import { CalcDialog } from "@/components/products/eigennote/CalcDialog";
import { RulerLayer } from "@/components/products/eigennote/BoardRuler";
import { TableCellEditor } from "@/components/products/eigennote/BoardTable";
import type { TableObject } from "@/lib/eigennote/canvas/table";
import { LatexDialog, type LatexRequest } from "@/components/products/eigennote/BoardLatex";
import { TextEditor } from "@/components/products/eigennote/BoardText";
import { DRAWING_TOOLS, useBoardGestures } from "@/components/products/eigennote/useBoardGestures";
import { usePlatform } from "@razzui/ui/lib/keys";
import {
  addObject,
  beginEdit,
  bringToFront,
  copySelection,
  cutSelection,
  DEFAULT_BOARD,
  deleteSelection,
  duplicateSelection,
  endEdit,
  flipSelection,
  getPageObjects,
  getSelection,
  groupSelection,
  liveEdit,
  paste,
  removeObject,
  replaceObject,
  sendToBack,
  setSelection,
  setSelectionLocked,
  ungroupSelection,
  useBoardPage,
  useBoardSelection,
  useClipboardFilled,
  withGroups,
} from "@/lib/eigennote/canvas/board";
import { isTypingTarget, runBoardKey } from "@/lib/eigennote/canvas/keys";
import { nextCalcPlace, onCalcRequest } from "@/lib/eigennote/canvas/requests";
import { getRuler, hideRuler, keepRulerOnPage } from "@/lib/eigennote/canvas/ruler";
import { boxAround } from "@/lib/eigennote/canvas/geometry";
import { isInk, mirrors, objectBounds, objectNames, objectTransform, rotationOf, translateObject, unionBounds, type BoardObject } from "@/lib/eigennote/canvas/objects";
import {
  frameCorners,
  handleCursor,
  handleLayout,
  handlePoint,
  objectFrame,
  resizeLimits,
  resizeSelectionBy,
  selectionFrame,
  turnSelection,
  visibleHandles,
  type Frame,
  type Handle,
  type HandleLayout,
} from "@/lib/eigennote/canvas/transform";
import type { Box, PageBox } from "@/lib/eigennote/canvas/strokes";
import { formatLength, useMeasurementSystem } from "@/lib/eigennote/Measure";
import { pageDimensions, type PageOrientation, type PageSizeId } from "@/lib/eigennote/PageSizes";
import { createCalc, defaultCalcStyle, type CalcObject } from "@/lib/eigennote/canvas/calc";
import { addBoardImage, createImage } from "@/lib/eigennote/canvas/image";
import { createLatex, latexStyleOf } from "@/lib/eigennote/canvas/latex";
import { isBlankText, type TextObject } from "@/lib/eigennote/canvas/text";
import { getToolSettings, useToolSettings, type ToolType } from "@/lib/eigennote/ToolSettings";
import { cn } from "@razzui/ui/lib/utils";

/* Eigennote's board surface on its own: one sheet that draws, with the SelectionToolbar over its selection; the tool palette is toolbar/BoardToolbar.tsx. Every tool works on the sheet's objects (lib/eigennote/canvas) or, for the Laser, the Ruler, and the Hand, on the view, with undo and redo per page and the SelectionToolbar over the real selection. A connector (a line or an arrow, BoardConnector.tsx) selected alone shows its two end handles in place of the frame, its caption is written in place by the text boxes' editor, and while its target is dragged it is drawn where it will land. The Board (Board.tsx) lays its sheets on a desk; Axya's Whiteboard panel embeds the same sheet inside a chat, which is the point of sharing it. */

export type BoardPaper = "plain" | "grid" | "lined" | "dots" | "graph";
export const boardPapers: readonly { value: BoardPaper; label: string }[] = [
  { value: "plain", label: "Plain" },
  { value: "grid", label: "Grid" },
  { value: "lined", label: "Lined" },
  { value: "dots", label: "Dots" },
  { value: "graph", label: "Graph" },
];

/* Hosts from the first port still say "select" and "image"; they mean the lasso and the image tool. */
export type BoardTool = ToolType | "select" | "image";
export const normalizeBoardTool = (tool: BoardTool): ToolType => (tool === "select" ? "lasso" : tool === "image" ? "images" : tool);


/* What opened the Calculate dialog: Insert calculation in the Note options menu (a place on the page), or Edit or a double press on a calculation (the block). */
type CalcRequest = { at: { x: number; y: number }; block?: CalcObject };

type SelectionAction = { id: string; label: string; icon: ReactNode; onClick?: () => void; danger?: boolean };

/* Eigennote's SelectionToolbar: a p-1 card 48px above the selection, its 28px buttons at the item radius. Groups collapse so no divider leads, trails, or doubles. */
export function SelectionToolbar({ groups, className, style, ref }: { groups: SelectionAction[][]; className?: string; style?: CSSProperties; ref?: Ref<HTMLDivElement> }) {
  const present = groups.filter((group) => group.length > 0);
  return (
    <div ref={ref} role="toolbar" aria-label="Selection" className={cn("selection-toolbar flex items-center gap-0.5 p-1 [&_.button]:rounded-(--radius-item)! border border-line rounded-(--radius-popover) bg-[color-mix(in_srgb,var(--panel)_95%,transparent)] glass shadow-(--popover-shadow)", className)} style={style} data-board-overlay="" onClick={(event) => event.stopPropagation()}>
      <TooltipGroup>
      {present.map((group, index) => (
        <span key={group[0].id} className="flex items-center gap-0.5">
          {index > 0 && <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />}
          {group.map((action) => (
            <Tooltip key={action.id} content={action.label} labels>
              <Button icon variant="quiet" tone={action.danger ? "failure" : undefined} className="h-7 min-h-7 w-7 [.selection-toolbar_&]:data-[variant=quiet]:[&:not([data-button-tone])]:text-muted-foreground! [.selection-toolbar_&]:data-[variant=quiet]:[&:not([data-button-tone])]:hover:not-disabled:bg-surface-hover! [.selection-toolbar_&]:data-[variant=quiet]:[&:not([data-button-tone])]:hover:not-disabled:text-foreground!" onClick={action.onClick}>
                {action.icon}
              </Button>
            </Tooltip>
          ))}
        </span>
      ))}
      </TooltipGroup>
    </div>
  );
}

const NO_IDS: readonly string[] = [];
const NO_OBJECTS: readonly BoardObject[] = [];
/* Screen pixels between the selection's painted edge and its outline, and between the outline and the toolbar. */
const OUTLINE_GAP = 4;
const TOOLBAR_RISE = 48;
const TOOLBAR_DROP = 12;

/* An element's rendered width, followed through resizes; a callback ref, so it tracks the element across mounts. */
function useWidth(initial: number) {
  const [width, setWidth] = useState(initial);
  const observer = useRef<ResizeObserver | null>(null);
  const ref = useCallback((node: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!node) return;
    const next = new ResizeObserver(() => setWidth(node.offsetWidth));
    next.observe(node);
    observer.current = next;
  }, []);
  return [width, ref] as const;
}

const grow = (box: Box, by: number): Box => ({ minX: box.minX - by, minY: box.minY - by, maxX: box.maxX + by, maxY: box.maxY + by });
/* Wholly on the paper, give or take a page unit of a stroke's width. */
const withinPage = (box: Box, page: PageBox) => box.minX >= -1 && box.minY >= -1 && box.maxX <= page.width + 1 && box.maxY <= page.height + 1;
const shift = (box: Box, dx: number, dy: number): Box => ({ minX: box.minX + dx, minY: box.minY + dy, maxX: box.maxX + dx, maxY: box.maxY + dy });
const merge = (a: Box | null, b: Box | null): Box | null =>
  !a ? b : !b ? a : { minX: Math.min(a.minX, b.minX), minY: Math.min(a.minY, b.minY), maxX: Math.max(a.maxX, b.maxX), maxY: Math.max(a.maxY, b.maxY) };

/* What the three handles that are controls report: Width and Height in page units with their limits and the account's units as text, Turn in degrees. Their keys reach the sheet, which reads which control has them from `data-handle-control`. */
type HandleKind = "width" | "height" | "turn";
type SliderValue = { now: number; min: number; max: number; text: string };
type HandleControls = { width: SliderValue; height: SliderValue; turn: SliderValue };
const handleKinds: readonly HandleKind[] = ["width", "height", "turn"];

/* The eight resize handles and the turn handle of the selection, in page units sized from the sheet's scale. They sit on the grown frame and turn with it; a press on one is read by useBoardGestures from the same layout, so the drawn handle and the grab area always agree. Three of them are also controls for the keyboard and assistive technology, in the Tab order right after the sheet (APG sliders): the right side handle is Width, the bottom one Height, the turn handle Turn. The other six are pointer targets only. A side handle with no room to show still takes the focus, and shows while it has it. */
function SelectionHandles({ frame, layout, controls }: { frame: Frame; layout: HandleLayout; controls: HandleControls }) {
  const stemTo = handlePoint(frame, "rotate", layout.gap, layout.stem, layout.stemSide);
  const root = handlePoint(frame, "rotate", layout.gap, 0, layout.stemSide);
  const square = (handle: Exclude<Handle, "rotate">) => {
    const at = handlePoint(frame, handle, layout.gap, layout.stem, layout.stemSide);
    return { x: at.x - layout.size / 2, y: at.y - layout.size / 2, width: layout.size, height: layout.size, transform: frame.angle ? `rotate(${frame.angle} ${at.x} ${at.y})` : undefined };
  };
  const slider = (kind: HandleKind, label: string, value: SliderValue, orientation?: "horizontal" | "vertical") => ({
    role: "slider",
    tabIndex: 0,
    "aria-label": label,
    "aria-orientation": orientation,
    "aria-valuemin": Math.round(value.min),
    "aria-valuemax": Math.round(value.max),
    "aria-valuenow": Math.round(value.now),
    "aria-valuetext": value.text,
    "data-control": "",
    "data-handle-control": kind,
  });
  const turn = handlePoint(frame, "rotate", layout.gap, layout.stem, layout.stemSide);
  return (
    <g data-board-overlay="">
      <g aria-hidden="true">
        <line className="stroke-(--board-accent) [stroke-width:1] [vector-effect:non-scaling-stroke]" x1={root.x} y1={root.y} x2={stemTo.x} y2={stemTo.y} />
        {visibleHandles(layout)
          .filter((handle): handle is Exclude<Handle, "rotate" | "e" | "s"> => handle !== "rotate" && handle !== "e" && handle !== "s")
          .map((handle) => (
            <rect key={handle} className={boardHandle} data-handle={handle} data-cursor={handleCursor(frame, handle)} {...square(handle)} />
          ))}
      </g>
      <rect className={boardHandle} data-handle="e" data-cursor={handleCursor(frame, "e")} data-hidden={!layout.sidesAcross || undefined} {...square("e")} {...slider("width", "Width", controls.width, "horizontal")} />
      <rect className={boardHandle} data-handle="s" data-cursor={handleCursor(frame, "s")} data-hidden={!layout.sidesDown || undefined} {...square("s")} {...slider("height", "Height", controls.height, "vertical")} />
      <circle className={boardHandle} data-handle="rotate" cx={turn.x} cy={turn.y} r={layout.size * 0.6} {...slider("turn", "Turn", controls.turn)} />
    </g>
  );
}

/* An angle as the Turn slider and the status read it: whole degrees from 0 to 359, clockwise. */
const turnDegrees = (angle: number) => ((Math.round(angle) % 360) + 360) % 360;
/* A turn of several objects as said once the key is let go: how far, and which way. */
const turnedBy = (degrees: number) => {
  const amount = Math.round(degrees);
  return amount === 0 ? "Not turned" : `Turned ${Math.abs(amount)} degrees ${amount > 0 ? "clockwise" : "counterclockwise"}`;
};

/* Arrow keys as directions on the page, which is physical whatever the reading direction. */
const ARROWS: Readonly<Record<string, { x: number; y: number }>> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };
/* The keys whose release ends a held keyboard edit. */
const HELD_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"]);

/* A keyboard edit in progress: the page as the first press found it, the unlocked selection and its frame then, and the total so far (a move's x and y, a resize's change of width or height, a turn's degrees), replayed onto the snapshot on every repeat and written through the store's open edit, so a held key is one undo step. */
type HeldEdit = { kind: "move" | HandleKind; snapshot: readonly BoardObject[]; ids: ReadonlySet<string>; free: readonly BoardObject[]; frame: Frame; x: number; y: number };

/* The angle while the turn handle is held, in a small tag above the pointer. Its corner is a radius token in CSS, divided by the scale passed as --board-scale, since the tag is drawn in page units. */
function TurnReadout({ angle, at, scale }: { angle: number; at: { x: number; y: number }; scale: number }) {
  const width = 44 / scale;
  const height = 20 / scale;
  return (
    <g className="[&_rect]:fill-(--board-tag) [&_rect]:[rx:calc(var(--radius-inset)_/_var(--board-scale,1))] [&_rect]:[ry:calc(var(--radius-inset)_/_var(--board-scale,1))] [&_text]:fill-(--board-tag-text) [&_text]:font-semibold [&_text]:[text-anchor:middle] [&_text]:[dominant-baseline:central] [&_text]:tabular-nums" aria-hidden="true" pointerEvents="none" style={{ "--board-scale": scale } as CSSProperties} data-board-overlay="">
      <rect x={at.x - width / 2} y={at.y - 34 / scale - height / 2} width={width} height={height} />
      <text x={at.x} y={at.y - 34 / scale} fontSize={12 / scale}>
        {`${Math.round(angle)}°`}
      </text>
    </g>
  );
}

export function BoardSheet({
  sheet,
  page,
  width,
  className,
  document = DEFAULT_BOARD,
  pageId,
  tool,
  onActivate,
  readOnly = false,
  loading = false,
  size = "a4",
  orientation = "portrait",
  onPointerEnter,
  onPointerLeave,
  children,
  ...props
}: {
  sheet: BoardPaper;
  page: number;
  /* Pixel width; the sheet keeps its page's proportions and its ink lives in page units, so any width maps exactly. */
  width: number;
  /* The page's paper size and orientation (PageSizes at 96 DPI), A4 portrait by default. Its box is the page units the ink lives in; objects past its edge after a change stay stored and are clipped. */
  size?: PageSizeId;
  orientation?: PageOrientation;
  className?: string;
  /* The board and page whose ink the sheet shows; the page defaults to page-N of the sample note. */
  document?: string;
  pageId?: string;
  /* The tool the sheet acts with; without it, the shared tool store's, where a Comment tool chosen on a board that offers comments reads as Select. */
  tool?: BoardTool;
  /* A press or focus on the sheet, so a host can make it the current page. */
  onActivate?: () => void;
  /* Shows the ink as a picture: no gestures, keys, focus, or selection, as the public shared-note view needs. */
  readOnly?: boolean;
  /* The page's content has not arrived: the paper stays, the ink is not drawn, and a spinner stands in the middle. A host also passes `readOnly` so nothing can be drawn on it meanwhile. */
  loading?: boolean;
  /* The pointer coming onto the sheet and going off it, for a host that follows which sheet is under it without listening to every move. */
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  /* Overlays in the sheet's own box, such as collaborators' cursors and comment pins; they scale with the sheet at any zoom. */
  children?: ReactNode;
} & Record<`data-${string}`, string | undefined>) {
  const id = pageId ?? `page-${page}`;
  const settings = useToolSettings();
  const active = tool ? normalizeBoardTool(tool) : settings.activeTool === "comment" ? "lasso" : settings.activeTool;
  const platform = usePlatform();
  const stored = useBoardPage(document, id);
  const objects = loading ? NO_OBJECTS : stored.objects;
  /* The page's box in page units: everything that maps the pointer, places, or bounds something on the page reads it. */
  const pageBox: PageBox = useMemo(() => pageDimensions(size, orientation), [size, orientation]);
  /* After the page changes size or turns, what now lies past its edge is said once; a ruler that would stand off it is put back on it. */
  const boxKey = `${pageBox.width}x${pageBox.height}`;
  const [seenBox, setSeenBox] = useState(boxKey);
  const [outside, setOutside] = useState<{ text: string; objects: readonly BoardObject[] } | null>(null);
  if (seenBox !== boxKey) {
    setSeenBox(boxKey);
    const count = objects.filter((object) => !withinPage(objectBounds(object), pageBox)).length;
    setOutside(count === 0 ? null : { text: `${count} ${count === 1 ? "object is" : "objects are"} outside page ${page}`, objects });
  }
  useEffect(() => {
    keepRulerOnPage(document, id, pageBox);
  }, [document, id, pageBox]);
  const selection = useBoardSelection(document);
  const clipboardFilled = useClipboardFilled();
  const surface = useRef<SVGSVGElement>(null);
  const [live] = useState(createLiveSource);
  const [laser] = useState(() => createLaserSource(() => getToolSettings().laser));
  /* The text box being typed in, if any: a fresh one lives only here until it has text. */
  const [editing, setEditing] = useState<{ text: TextObject; fresh: boolean; caret?: { x: number; y: number } } | null>(null);
  const editText = useCallback(
    (text: TextObject, fresh: boolean, caret?: { x: number; y: number }) => {
      if (!fresh) setSelection(document, { page: id, ids: [text.id] });
      setEditing({ text, fresh, caret });
    },
    [document, id],
  );
  /* An edit is one undoable step: a fresh box with text is added, an emptied box is removed, a changed one replaced; the box stays selected, as the frontend leaves the IText active. */
  const finishText = (value: string, size: { width: number; height: number }) => {
    const current = editing;
    if (!current) return;
    setEditing(null);
    if (current.fresh) {
      if (!isBlankText(value)) addObject(document, id, { ...current.text, text: value, ...size }, true);
      return;
    }
    const stored = getPageObjects(document, id).find((object) => object.id === current.text.id);
    if (stored?.kind !== "text") return;
    if (isBlankText(value)) removeObject(document, id, stored.id);
    else if (value !== stored.text) replaceObject(document, id, { ...stored, text: value, ...size }, true);
  };
  /* A connector's caption being written: BoardText's editor over a transient text box at the run's middle, in the caption's own type size, or the Text tool's for a first caption, in the connector's color. Keeping it is one undoable step; an emptied caption is removed, and the connector stays selected. */
  const [captioning, setCaptioning] = useState<{ connector: ShapeObject; text: TextObject } | null>(null);
  const editCaption = useCallback(
    (connector: ShapeObject) => {
      setSelection(document, { page: id, ids: [connector.id] });
      setCaptioning({ connector, text: captionDraft(connector, getToolSettings().text.fontSize) });
    },
    [document, id],
  );
  const finishCaption = (value: string, size: { width: number; height: number }) => {
    const current = captioning;
    if (!current) return;
    setCaptioning(null);
    const stored = getPageObjects(document, id).find((object) => object.id === current.connector.id);
    if (!stored || !isConnector(stored)) return;
    if (isBlankText(value)) {
      if (stored.caption !== undefined) replaceObject(document, id, { ...stored, caption: undefined, captionSize: undefined }, true);
      return;
    }
    const captionSize = { ...size, fontSize: current.text.fontSize };
    const same = stored.caption === value && stored.captionSize?.width === captionSize.width && stored.captionSize.height === captionSize.height && stored.captionSize.fontSize === captionSize.fontSize;
    if (!same) replaceObject(document, id, { ...stored, caption: value, captionSize }, true);
  };
  /* The LaTeX dialog's request stays after it closes, so the dialog keeps its content while it animates out. */
  const [latex, setLatex] = useState<{ request: LatexRequest; open: boolean } | null>(null);
  const editLatex = useCallback(
    (request: LatexRequest) => {
      if (request.block) setSelection(document, { page: id, ids: [request.block.id] });
      setLatex({ request, open: true });
    },
    [document, id],
  );
  const closeLatex = () => setLatex((current) => (current ? { ...current, open: false } : null));
  /* An insert lands selected, as the frontend sets the new block active; an edit renders the same block again in its own style, keeping its place. Either is one undoable step. */
  const finishLatex = (source: string, size: { width: number; height: number }) => {
    const request = latex?.request;
    closeLatex();
    if (!request) return;
    if (!request.block) {
      addObject(document, id, createLatex(latexStyleOf(settings.latex), request.at, source, size), true);
      return;
    }
    const stored = getPageObjects(document, id).find((object) => object.id === request.block?.id);
    if (stored?.kind === "latex" && (stored.latex !== source || stored.width !== size.width || stored.height !== size.height)) replaceObject(document, id, { ...stored, latex: source, ...size }, true);
  };
  /* A table cell being typed in: a press on it twice puts a textarea over it, and keeping the text is one undoable step. Tab carries on in the next cell. */
  const [cell, setCell] = useState<{ table: TableObject; row: number; column: number } | null>(null);
  const editTable = useCallback(
    (request: { table: TableObject; row: number; column: number }) => {
      setSelection(document, { page: id, ids: [request.table.id] });
      setCell(request);
    },
    [document, id],
  );
  const finishCell = (next: TableObject | null, move?: { row: number; column: number }) => {
    const editing = cell;
    setCell(null);
    if (!next || !editing) return;
    const stored = getPageObjects(document, id).find((object) => object.id === next.id);
    if (stored?.kind !== "table") return;
    if (stored.cells[editing.row][editing.column] !== next.cells[editing.row][editing.column]) replaceObject(document, id, { ...stored, cells: next.cells }, true);
    if (move) {
      const updated = getPageObjects(document, id).find((object) => object.id === next.id);
      if (updated?.kind === "table") setCell({ table: updated, ...move });
    }
  };
  /* The Calculate dialog's request stays after it closes, as the LaTeX dialog's does. A new calculation lands selected where it was pressed; an edit works the same block out again, keeping its place. Either is one undoable step. */
  const [calc, setCalc] = useState<{ request: CalcRequest; open: boolean } | null>(null);
  const editCalc = useCallback(
    (request: CalcRequest) => {
      if (request.block) setSelection(document, { page: id, ids: [request.block.id] });
      setCalc({ request, open: true });
    },
    [document, id],
  );
  const closeCalc = () => setCalc((current) => (current ? { ...current, open: false } : null));
  /* The Note options menu's Insert calculation asks this page's sheet for the dialog, at the place the request names. */
  useEffect(() => {
    if (readOnly) return;
    return onCalcRequest(document, id, () => editCalc({ at: nextCalcPlace(document, id, pageBox) }));
  }, [document, id, readOnly, editCalc, pageBox]);
  const finishCalc = (expression: string, size: { width: number; height: number }) => {
    const request = calc?.request;
    closeCalc();
    if (!request) return;
    if (!request.block) {
      addObject(document, id, createCalc(expression, request.at, size), true);
      return;
    }
    const stored = getPageObjects(document, id).find((object) => object.id === request.block?.id);
    if (stored?.kind === "calc" && (stored.expression !== expression || stored.width !== size.width || stored.height !== size.height)) replaceObject(document, id, { ...stored, expression, ...size }, true);
  };
  /* The Images tool: the press remembers where it landed and opens the chooser; the chosen file is placed there. */
  const imageInput = useRef<HTMLInputElement>(null);
  const imageAt = useRef({ x: 0, y: 0 });
  const [notice, setNotice] = useState("");
  const pickImage = useCallback((at: { x: number; y: number }) => {
    imageAt.current = at;
    const input = imageInput.current;
    if (!input) return;
    input.value = "";
    input.click();
  }, []);
  const placeImage = async (file: File) => {
    try {
      const stored = await addBoardImage(file);
      setNotice("");
      addObject(document, id, createImage(stored, imageAt.current, pageBox), true);
    } catch (error) {
      const message = error instanceof Error ? error.message : "This file could not be added.";
      setNotice(message);
      toast({ title: "Could not add the image", description: message, tone: "danger" });
    }
  };
  const [guides] = useState(createGuideSource);
  const { handlers, drag, busy, readout } = useBoardGestures({ document, page: id, box: pageBox, paper: sheet, guides, tool: active, surface, live, laser, onActivate, onPickImage: readOnly ? undefined : pickImage, onEditText: readOnly ? undefined : editText, onEditLatex: readOnly ? undefined : editLatex, onEditCalc: readOnly ? undefined : editCalc, onEditTable: readOnly ? undefined : editTable, onEditCaption: readOnly ? undefined : editCaption });
  const [sheetWidth, sheetRef] = useWidth(width);
  const [toolbarWidth, toolbarRef] = useWidth(0);
  /* The keyboard edit a held key is making (see keyEdit below), the turn it has made so far for the Turn slider of several objects, and what the sheet last said about one. */
  const measurement = useMeasurementSystem();
  const held = useRef<HeldEdit | null>(null);
  const [heldTurn, setHeldTurn] = useState(0);
  const [said, setSaid] = useState<{ text: string; objects: readonly BoardObject[] } | null>(null);
  useEffect(() => {
    const pending = held;
    return () => {
      if (pending.current) endEdit(document, id);
      pending.current = null;
    };
  }, [document, id]);

  const selectedIds = !readOnly && selection?.page === id ? selection.ids : NO_IDS;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selected = useMemo(() => objects.filter((object) => selectedSet.has(object.id)), [objects, selectedSet]);
  const names = useMemo(() => objectNames(objects), [objects]);

  /* Assistive technology clicks an object's button: select it with its group, clear it if it is the whole selection, or with Shift add or remove it. */
  const activate = useCallback(
    (objectId: string, extend: boolean) => {
      const ids = withGroups(getPageObjects(document, id), [objectId]);
      const current = getSelection(document);
      const chosen = current?.page === id ? current.ids : [];
      const every = ids.every((entry) => chosen.includes(entry));
      if (extend) setSelection(document, { page: id, ids: every ? chosen.filter((entry) => !ids.includes(entry)) : [...chosen, ...ids.filter((entry) => !chosen.includes(entry))] });
      else setSelection(document, every && chosen.length === ids.length ? null : { page: id, ids });
    },
    [document, id],
  );

  /* The selection box follows a drag: locked objects stay, the rest move by the drag. */
  const scale = sheetWidth / pageBox.width;
  const offset = drag ?? { dx: 0, dy: 0 };
  const freeBox = unionBounds(selected.filter((object) => !object.locked));
  const box = merge(freeBox && shift(freeBox, offset.dx, offset.dy), unionBounds(selected.filter((object) => object.locked)));
  const gap = scale > 0 ? OUTLINE_GAP / scale : 0;
  /* One turned object is outlined by its own turned box, which follows a drag; anything else by the upright box around it. The toolbar is placed against the box around whichever is drawn. */
  const single = selected.length === 1 ? selected[0] : null;
  const turned: Frame | null = single && rotationOf(single) ? objectFrame(single) : null;
  const moved: Frame | null = turned ? { ...turned, cx: turned.cx + (single?.locked ? 0 : offset.dx), cy: turned.cy + (single?.locked ? 0 : offset.dy) } : null;
  const outline = scale > 0 && !editing && !cell && !captioning ? (moved ? boxAround(frameCorners(moved, gap)) : box && grow(box, gap)) : null;
  /* Handles stand on the unlocked selection under the Select tool, except while it is being dragged along or typed into; one connector shows its two end handles instead (BoardConnector.tsx). */
  const handlesShown = !readOnly && active === "lasso" && !editing && !cell && !captioning && drag === null && scale > 0;
  const loneConnector = handlesShown && single && !single.locked && isConnector(single) ? single : null;
  const frame = handlesShown && !loneConnector ? selectionFrame(selected) : null;
  const layout = frame ? handleLayout(frame, scale, false, pageBox) : null;
  /* While objects are dragged, the connectors bound to them that stay behind follow, routed as if the drag had landed. */
  const following = useMemo(() => {
    if (!drag) return null;
    return connectorsFollowing(objects, new Set(selected.filter((object) => !object.locked).map((object) => object.id)), drag.dx, drag.dy);
  }, [drag, objects, selected]);
  const allLocked = selected.length > 0 && selected.every((object) => object.locked);
  const canFlip = selected.some((object) => !object.locked && mirrors(object));
  const isGroup = selected.length > 1 && selected.every((object) => object.group && object.group === selected[0].group);

  /* The toolbar keeps clear of the turn handle as well as the outline, or it would sit right over the handle on its stem. */
  const knob = frame && layout ? handlePoint(frame, "rotate", layout.gap, layout.stem, layout.stemSide) : null;
  const clear = outline && knob && layout ? merge(outline, grow({ minX: knob.x, minY: knob.y, maxX: knob.x, maxY: knob.y }, layout.size)) : outline;
  /* Centered over the selection 48px above it, or under it when there is no room above; kept inside the sheet when the sheet is wider than the bar. */
  let toolbarAt: { left: number; top: number } | null = null;
  if (clear && !busy) {
    const half = toolbarWidth / 2;
    const center = ((clear.minX + clear.maxX) / 2) * scale;
    const left = toolbarWidth >= sheetWidth ? sheetWidth / 2 : Math.min(Math.max(center, half), sheetWidth - half);
    const above = clear.minY * scale - TOOLBAR_RISE;
    toolbarAt = { left, top: above >= 0 ? above : clear.maxY * scale + TOOLBAR_DROP };
  }

  /* An action that ends the selection takes the toolbar and its focus with it, so focus returns to the page and the keys keep working. Called only from click handlers, so the ref is read at click time. */
  const perform = (run: (document: string) => void) => {
    run(document);
    surface.current?.focus({ preventScroll: true });
  };
  /* Copy keeps the selection, so its glyph turns into the check for a moment once the board's clipboard holds it, as every copy action in the kit does. */
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);
  const copy = () => {
    copySelection(document);
    setCopied(true);
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 1500);
  };
  /* Edit on one selected block (text, LaTeX, or a calculation) opens the same editor a double press does; on one connector it writes the caption, beside the Straight or Elbow toggle (plain glyphs: a mode, not an animated action), which names the route a press gives. */
  const only = selected.length === 1 && !selected[0].locked ? selected[0] : null;
  const onlyConnector = only && isConnector(only) ? only : null;
  const elbow = onlyConnector?.route === "elbow";
  const edit: SelectionAction[] =
    only?.kind === "text"
      ? [{ id: "edit", label: "Edit", icon: <Pencil />, onClick: () => editText(only, false) }]
      : only?.kind === "latex"
        ? [{ id: "edit", label: "Edit", icon: <Pencil />, onClick: () => editLatex({ at: { x: only.x, y: only.y }, block: only }) }]
        : only?.kind === "calc"
          ? [{ id: "edit", label: "Edit", icon: <Pencil />, onClick: () => editCalc({ at: { x: only.x, y: only.y }, block: only }) }]
          : onlyConnector
            ? [
                { id: "edit", label: onlyConnector.caption ? "Edit caption" : "Add caption", icon: <Pencil />, onClick: () => editCaption(onlyConnector) },
                {
                  id: "route",
                  label: elbow ? "Straight route" : "Elbow route",
                  icon: elbow ? <MoveUpRight /> : <CornerDownRight />,
                  onClick: () =>
                    perform((board) => {
                      const stored = getPageObjects(board, id).find((object) => object.id === onlyConnector.id);
                      /* Straight drops the elbow's corners with its route, so nothing stale is stored; the store routes an elbow's corners on this same write. */
                      if (stored && isConnector(stored)) replaceObject(board, id, stored.route === "elbow" ? { ...stored, route: undefined, waypoints: undefined } : { ...stored, route: "elbow" }, true);
                    }),
                },
              ]
            : [];
  const actions: SelectionAction[][] = [
    edit,
    [
      { id: "copy", label: "Copy", icon: <AnimatedIcon name="copy" active={copied} />, onClick: copy },
      { id: "cut", label: "Cut", icon: <Scissors />, onClick: () => perform(cutSelection) },
      ...(clipboardFilled ? [{ id: "paste", label: "Paste", icon: <ClipboardPaste />, onClick: () => perform((board) => paste(board, id)) }] : []),
      { id: "duplicate", label: "Duplicate", icon: <CopyPlus />, onClick: () => perform(duplicateSelection) },
      { id: "delete", label: "Delete", icon: <AnimatedIcon name="trash" />, onClick: () => perform(deleteSelection), danger: true },
    ],
    isGroup
      ? [{ id: "ungroup", label: "Ungroup", icon: <Ungroup />, onClick: () => perform(ungroupSelection) }]
      : selected.length > 1
        ? [{ id: "group", label: "Group", icon: <Group />, onClick: () => perform(groupSelection) }]
        : [],
    [
      { id: "front", label: "Bring to Front", icon: <ArrowUp />, onClick: () => perform(bringToFront) },
      { id: "back", label: "Send to Back", icon: <ArrowDown />, onClick: () => perform(sendToBack) },
    ],
    !canFlip
      ? []
      : [
          { id: "flip-h", label: "Flip Horizontal", icon: <FlipHorizontal />, onClick: () => perform((board) => flipSelection(board, "horizontal")) },
          { id: "flip-v", label: "Flip Vertical", icon: <FlipVertical />, onClick: () => perform((board) => flipSelection(board, "vertical")) },
        ],
    [
      allLocked
        ? { id: "unlock", label: "Unlock", icon: <LockOpen />, onClick: () => perform((board) => setSelectionLocked(board, false)) }
        : { id: "lock", label: "Lock", icon: <Lock />, onClick: () => perform((board) => setSelectionLocked(board, true)) },
    ],
  ];

  /* Keyboard edits on the focused sheet, after Figma's: arrows move the selection by a page unit (Shift: ten), Mod+arrows resize it from its right edge (Left and Right) or its bottom edge (Up and Down) in its own frame, Alt+arrows turn it (15 degrees, Shift: one); the Width, Height, and Turn handles take the same steps as sliders. A held key is one undo step (HeldEdit), the size or the angle is said once it is let go, and locked objects take no part. With nothing selected the arrows are left alone, so they scroll the desk. */
  const finishHeld = () => {
    const current = held.current;
    if (!current) return;
    held.current = null;
    endEdit(document, id);
    setHeldTurn(0);
    const after = getPageObjects(document, id);
    const now = selectionFrame(after.filter((object) => current.ids.has(object.id)));
    let text = "";
    if (now && (current.kind === "width" || current.kind === "height")) text = `Width ${formatLength(now.w, measurement)}, height ${formatLength(now.h, measurement)}`;
    else if (now && current.kind === "turn") text = current.free.length === 1 ? `Turned to ${turnDegrees(now.angle)} degrees` : turnedBy(current.x);
    setSaid(text ? { text, objects: after } : null);
  };
  const beginHeld = (kind: HeldEdit["kind"]): HeldEdit | null => {
    if (held.current?.kind === kind) return held.current;
    finishHeld();
    const chosen = getSelection(document);
    if (chosen?.page !== id) return null;
    const snapshot = getPageObjects(document, id);
    const ids = new Set(chosen.ids);
    const free = snapshot.filter((object) => ids.has(object.id) && !object.locked);
    const start = selectionFrame(free);
    if (!start) return null;
    beginEdit(document, id);
    const next: HeldEdit = { kind, snapshot, ids, free, frame: start, x: 0, y: 0 };
    held.current = next;
    return next;
  };
  /* Nothing changed so far writes the snapshot back, so a key that met a limit leaves no undo step. */
  const replay = (current: HeldEdit) => {
    let next: readonly BoardObject[] = current.snapshot;
    if (current.x === 0 && current.y === 0) next = current.snapshot;
    else if (current.kind === "move") next = current.snapshot.map((object) => (current.ids.has(object.id) && !object.locked ? translateObject(object, current.x, current.y) : object));
    else if (current.kind === "turn") next = turnSelection(current.snapshot, current.ids, current.x) ?? current.snapshot;
    else {
      const changed = resizeSelectionBy(current.free, current.frame, current.kind === "width" ? "e" : "s", current.x);
      const byId = new Map(current.free.map((object, index) => [object.id, changed[index]]));
      next = current.snapshot.map((object) => byId.get(object.id) ?? object);
    }
    liveEdit(document, id, next);
  };
  const adjust = (kind: HeldEdit["kind"], change: { dx: number; dy: number } | { by: number } | { to: "start" | "end" }) => {
    const current = beginHeld(kind);
    if (!current) return false;
    if ("dx" in change) {
      current.x += change.dx;
      current.y += change.dy;
    } else if (kind === "width" || kind === "height") {
      const limits = resizeLimits(current.free, pageBox);
      const base = kind === "width" ? current.frame.w : current.frame.h;
      const least = kind === "width" ? limits.minW : limits.minH;
      const most = kind === "width" ? limits.maxW : limits.maxH;
      const wanted = "to" in change ? (change.to === "start" ? least : most) : base + current.x + change.by;
      current.x = Math.min(most, Math.max(least, wanted)) - base;
    } else {
      /* Home stands one object upright, or takes a turn of several back to where it began. */
      if ("to" in change) current.x = current.free.length === 1 ? -current.frame.angle : 0;
      else current.x += change.by;
      setHeldTurn(current.x);
    }
    replay(current);
    return true;
  };
  const keyEdit = (event: KeyboardEvent<HTMLDivElement>) => {
    const arrow = ARROWS[event.key];
    const target = event.target;
    if (!arrow || !(target instanceof Element) || !surface.current?.contains(target) || isTypingTarget(target) || target.closest("[role='slider']")) return false;
    const mod = platform === "mac" ? event.metaKey : event.ctrlKey;
    if (platform === "mac" ? event.ctrlKey : event.metaKey) return false;
    if (event.altKey) return !mod && arrow.x !== 0 && adjust("turn", { by: arrow.x * (event.shiftKey ? 1 : 15) });
    const step = event.shiftKey ? 10 : 1;
    if (mod) return adjust(arrow.x ? "width" : "height", { by: (arrow.x || arrow.y) * step });
    return adjust("move", { dx: arrow.x * step, dy: arrow.y * step });
  };
  /* The slider keys of the three handle controls: Right and Up add, Left and Down take away, Shift and the page keys by ten (fifteen degrees for Turn), Home and End to the limits that mean something. */
  const onHandleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const name = event.target instanceof Element ? event.target.closest("[data-handle-control]")?.getAttribute("data-handle-control") : null;
    const kind = handleKinds.find((entry) => entry === name);
    if (!kind || event.ctrlKey || event.metaKey || event.altKey) return false;
    const big = kind === "turn" ? 15 : 10;
    const step = event.shiftKey ? big : 1;
    const { key } = event;
    const change =
      key === "ArrowRight" || key === "ArrowUp"
        ? { by: step }
        : key === "ArrowLeft" || key === "ArrowDown"
          ? { by: -step }
          : key === "PageUp"
            ? { by: big }
            : key === "PageDown"
              ? { by: -big }
              : key === "Home"
                ? { to: "start" as const }
                : key === "End" && kind !== "turn"
                  ? { to: "end" as const }
                  : null;
    if (!change) return false;
    adjust(kind, change);
    return true;
  };
  const freeSelected = selected.filter((object) => !object.locked);
  const limits = frame ? resizeLimits(freeSelected, pageBox) : null;
  const turnNow = turnDegrees(freeSelected.length === 1 && frame ? frame.angle : heldTurn);
  const controls: HandleControls | null =
    frame && limits
      ? {
          width: { now: frame.w, min: limits.minW, max: limits.maxW, text: formatLength(frame.w, measurement) },
          height: { now: frame.h, min: limits.minH, max: limits.maxH, text: formatLength(frame.h, measurement) },
          turn: { now: turnNow, min: 0, max: 359, text: `${turnNow} degrees` },
        }
      : null;

  const count = selected.length;
  const noun = selected.every(isInk) ? "stroke" : "object";
  /* The off-page count and what a keyboard edit said stand until the page's objects change; a selection is said over the off-page count. */
  const offPage = outside && outside.objects === objects ? outside.text : "";
  const saidNow = said && said.objects === objects ? said.text : "";
  const status = readout ? `Rotated to ${Math.round(readout.angle)} degrees` : saidNow || (count === 0 ? offPage : `${count} ${noun}${count === 1 ? "" : "s"} selected`);

  return (
    <div
      {...props}
      ref={sheetRef}
      className={cn("board-sheet relative shrink-0 bg-(--paper) bg-none rounded-[2px] [&:not(.board-sheet)]:data-[paper=grid]:bg-[linear-gradient(var(--paper-sheet-rule)_1px,transparent_1px),linear-gradient(90deg,var(--paper-sheet-rule)_1px,transparent_1px)]! [&:not(.board-sheet)]:data-[paper=grid]:[background-size:24px_24px]! [&:not(.board-sheet)]:data-[paper=lined]:bg-[linear-gradient(var(--paper-sheet-line)_1px,transparent_1px)]! [&:not(.board-sheet)]:data-[paper=lined]:[background-size:100%_24px]! [&:not(.board-sheet)]:data-[paper=dots]:bg-[radial-gradient(var(--paper-sheet-dot)_1.5px,transparent_1.5px)]! [&:not(.board-sheet)]:data-[paper=dots]:[background-size:24px_24px]! [.note-desk[data-background]_&]:bg-[var(--note-page-background,white)] [--board-focus:color-mix(in_oklch,var(--focus)_45%,black)] [.note-desk[data-dark]_&]:[--board-focus:color-mix(in_oklch,var(--focus)_60%,white)] relative-color:[--board-focus:oklch(from_var(--focus)_0.4_c_h)] relative-color:[.note-desk[data-dark]_&]:[--board-focus:oklch(from_var(--focus)_0.88_c_h)] [--board-guide:color-mix(in_oklch,var(--hue-pink)_78%,black)] [.note-desk[data-dark]_&]:[--board-guide:color-mix(in_oklch,var(--hue-pink)_70%,white)] relative-color:[--board-guide:oklch(from_var(--hue-pink)_0.58_max(c,0.18)_h)] relative-color:[.note-desk[data-dark]_&]:[--board-guide:oklch(from_var(--hue-pink)_0.8_c_h)] isolate shadow-[calc(var(--light-x)_*_2)_calc(var(--light-y)_*_2)_12px_var(--control-shadow)] [.note-desk[data-dark]_&]:[--paper-rule:var(--paper-rule-dark)]! [.note-desk[data-dark]_&]:[--paper-rule-bold:var(--paper-rule-bold-dark)]! [.note-desk[data-dark]_&]:[--paper-dot:var(--paper-dot-dark)]! [.note-desk[data-dark]_&]:[--board-accent:color-mix(in_oklch,var(--accent)_70%,white)]! [.note-desk[data-dark]_&]:[--board-danger:color-mix(in_oklch,var(--danger)_70%,white)]! [.note-desk[data-dark]_&]:[--board-tag:color-mix(in_oklch,var(--foreground),white_90%)]! [.note-desk[data-dark]_&]:[--board-tag-text:color-mix(in_oklch,var(--background),black_85%)]! relative-color:[--board-accent:oklch(from_var(--accent)_0.5_max(c,0.1)_h)]! relative-color:[--board-danger:oklch(from_var(--danger)_0.52_max(c,0.15)_h)]! relative-color:[.note-desk[data-dark]_&]:[--board-accent:oklch(from_var(--accent)_0.8_c_h)]! relative-color:[.note-desk[data-dark]_&]:[--board-danger:oklch(from_var(--danger)_0.74_c_h)]! data-[paper=grid]:bg-[linear-gradient(to_left,var(--paper-rule)_1px,transparent_1px),linear-gradient(to_top,var(--paper-rule)_1px,transparent_1px)] data-[paper=grid]:[background-size:var(--tile-x)_var(--tile-y)] data-[paper=graph]:bg-[linear-gradient(to_left,var(--paper-rule-bold)_1px,transparent_1px),linear-gradient(to_top,var(--paper-rule-bold)_1px,transparent_1px)] data-[paper=graph]:[background-size:var(--tile-x)_var(--tile-y)] data-[paper=lined]:bg-[linear-gradient(to_top,var(--paper-rule)_1px,transparent_1px)] data-[paper=lined]:[background-size:100%_var(--tile-y)] data-[paper=dots]:bg-[radial-gradient(ellipse_6.25%_6.25%_at_0_0,var(--paper-dot)_85%,transparent_100%),radial-gradient(ellipse_6.25%_6.25%_at_100%_0,var(--paper-dot)_85%,transparent_100%),radial-gradient(ellipse_6.25%_6.25%_at_0_100%,var(--paper-dot)_85%,transparent_100%),radial-gradient(ellipse_6.25%_6.25%_at_100%_100%,var(--paper-dot)_85%,transparent_100%)] data-[paper=dots]:[background-size:var(--tile-x)_var(--tile-y)]", className)}
      data-paper={sheet}
      style={{ width, aspectRatio: `${pageBox.width} / ${pageBox.height}`, "--tile-x": `calc(100% * 24 / ${pageBox.width})`, "--tile-y": `calc(100% * 24 / ${pageBox.height})` } as CSSProperties}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onKeyDown={
        readOnly
          ? undefined
          : (event) => {
              if (event.defaultPrevented) return;
              /* The handle sliders' keys, then arrows that move, resize, or turn the selection; the default (Mod+Left is Back in a Mac's Chrome) is prevented only when something was moved. */
              if (onHandleKey(event) || keyEdit(event)) {
                event.preventDefault();
                return;
              }
              /* Escape puts a ruler away before it clears a selection. */
              if (event.key === "Escape" && getRuler(document, id).visible && !isTypingTarget(event.target)) {
                hideRuler(document, id);
                event.preventDefault();
                return;
              }
              /* A board key pressed on a handle (Delete, Escape, Mod+X) can take the selection and its handles away, and the focus with them, so the page takes the focus first and the keys keep working. */
              const fromHandle = event.target instanceof Element && event.target.closest("[data-handle-control]");
              if (runBoardKey(event, platform, document, id)) {
                event.preventDefault();
                if (fromHandle) surface.current?.focus({ preventScroll: true });
              }
            }
      }
      onKeyUp={readOnly ? undefined : (event) => HELD_KEYS.has(event.key) && finishHeld()}
      onBlur={
        readOnly
          ? undefined
          : (event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) finishHeld();
            }
      }
    >
      <svg
        ref={surface}
        className="board-surface absolute inset-0 size-full data-[tool=ruler]:data-[ruler-cursor=ew]:cursor-ew-resize data-[tool=ruler]:data-[ruler-cursor=ns]:cursor-ns-resize data-[tool=ruler]:data-[ruler-cursor=nesw]:cursor-nesw-resize data-[tool=ruler]:data-[ruler-cursor=nwse]:cursor-nwse-resize cursor-default outline-none data-[tool=pen]:cursor-crosshair data-[tool=marker]:cursor-crosshair data-[tool=shapes]:cursor-crosshair data-[tool=laser]:cursor-crosshair data-[tool=table]:cursor-crosshair data-[tool=images]:cursor-crosshair data-[tool=ruler]:cursor-default data-[tool=eraser]:cursor-none data-[tool=hand]:cursor-grab data-[tool=hand]:active:cursor-grabbing data-[tool=text]:cursor-text data-[tool=latex]:cursor-crosshair"
        viewBox={`0 0 ${pageBox.width} ${pageBox.height}`}
        preserveAspectRatio="none"
        role={readOnly ? "img" : "group"}
        aria-label={`Page ${page}`}
        aria-roledescription={readOnly ? undefined : "drawing"}
        tabIndex={readOnly ? undefined : 0}
        data-tool={readOnly ? undefined : active}
        style={{ touchAction: !readOnly && DRAWING_TOOLS.includes(active) ? "none" : "auto" }}
        onFocus={readOnly ? undefined : onActivate}
        {...(readOnly
          ? {}
          : {
              ...handlers,
              /* A press ends a keyboard edit before its own gesture begins. */
              onPointerDown: (event: PointerEvent<SVGSVGElement>) => {
                finishHeld();
                handlers.onPointerDown(event);
              },
            })}
      >
        {objects.map((object, index) => {
          if (object.id === editing?.text.id) return null;
          const chosen = selectedSet.has(object.id);
          const moving = chosen && !object.locked && drag !== null;
          /* A connector left behind by a drag of its target is drawn where it will land. */
          const shown = following?.get(object.id) ?? object;
          return (
            <ObjectView
              key={object.id}
              object={shown}
              name={names[index]}
              selected={chosen}
              dx={moving ? offset.dx : 0}
              dy={moving ? offset.dy : 0}
              captionHidden={object.id === captioning?.connector.id}
              onActivate={activate}
            />
          );
        })}
        {outline && (
          <rect
            key={selectedIds.join(" ")}
            className="fill-[none] stroke-(--board-accent) [stroke-width:1] [stroke-dasharray:4_3] [vector-effect:non-scaling-stroke] [animation:board-selection-in_var(--motion-fade-duration)_var(--motion-ease)] data-locked:[stroke-dasharray:none]"
            x={moved ? moved.cx - moved.w / 2 - gap : outline.minX}
            y={moved ? moved.cy - moved.h / 2 - gap : outline.minY}
            width={moved ? moved.w + 2 * gap : outline.maxX - outline.minX}
            height={moved ? moved.h + 2 * gap : outline.maxY - outline.minY}
            transform={moved ? `rotate(${moved.angle} ${moved.cx} ${moved.cy})` : undefined}
            fill="none"
            pointerEvents="none"
            aria-hidden="true"
            data-locked={allLocked || undefined}
            data-board-overlay=""
          />
        )}
        {frame && layout && controls && <SelectionHandles frame={frame} layout={layout} controls={controls} />}
        {loneConnector && <ConnectorEndHandles shape={loneConnector} size={10 / scale} />}
        {readout && frame && layout && <TurnReadout angle={readout.angle} at={readout.at} scale={scale} />}
        <BoardGuides source={guides} scale={scale} />
        <RulerLayer document={document} page={id} />
        {/* An editor stands in the turned frame of the object it edits. */}
        {editing && (
          <g transform={objectTransform(editing.text)}>
            <TextEditor key={editing.text.id} text={editing.text} page={pageBox} caret={editing.caret} onDone={finishText} />
          </g>
        )}
        {cell && (
          <g transform={objectTransform(cell.table)}>
            <TableCellEditor key={`${cell.table.id}-${cell.row}-${cell.column}`} table={cell.table} row={cell.row} column={cell.column} onDone={finishCell} />
          </g>
        )}
        {captioning && (
          <g transform={objectTransform(captioning.connector)}>
            <TextEditor key={captioning.text.id} text={captioning.text} page={pageBox} onDone={finishCaption} />
          </g>
        )}
        <LiveLayer source={live} showEraser={active === "eraser"} />
        <LaserLayer source={laser} />
      </svg>
      {children}
      {loading && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3" data-board-overlay="">
          <Loader size={32} tone="muted" label={`Loading page ${page}`} />
          <p className="muted type-small" aria-hidden="true">
            Loading page...
          </p>
        </div>
      )}
      {toolbarAt && <SelectionToolbar ref={toolbarRef} groups={actions} className="absolute z-10 -translate-x-1/2" style={{ left: toolbarAt.left, top: toolbarAt.top }} />}
      {!readOnly && latex && (
        /* The dialog's keys are its own, never the board's (Delete on its buttons must not delete the selection). */
        <div className="contents" onKeyDown={(event) => event.stopPropagation()}>
          <LatexDialog open={latex.open} request={latex.request} style={latex.request.block ?? latexStyleOf(settings.latex)} onClose={closeLatex} onSubmit={finishLatex} />
        </div>
      )}
      {!readOnly && calc && (
        /* The dialog's keys are its own, never the board's. */
        <div className="contents" onKeyDown={(event) => event.stopPropagation()}>
          <CalcDialog open={calc.open} onClose={closeCalc} onSubmit={finishCalc} initialExpression={calc.request.block?.expression ?? ""} editing={Boolean(calc.request.block)} style={calc.request.block ?? defaultCalcStyle} />
        </div>
      )}
      {!readOnly && (
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-label={`Add an image to page ${page}`}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void placeImage(file);
          }}
        />
      )}
      <span className="sr-only" role="status">
        {notice || status}
      </span>
    </div>
  );
}
