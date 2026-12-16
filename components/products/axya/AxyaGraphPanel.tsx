"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type Ref, type RefObject } from "react";
import { History, House, Plus, Scan, ZoomIn, ZoomOut } from "@razzui/ui/icons";
import { TrashButton } from "@razzui/ui/buttons/ActionButtons";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ColorSelect, hues, swatchProps, type Hue, colorSwatch } from "@razzui/ui/pickers/ColorSelect";
import { Math as Tex } from "@razzui/ui/content/Math";
import { MathField } from "@razzui/ui/inputs/MathField";
import { LiveCursorLayer } from "@razzui/ui/people/Presence";
import { SaveStatus, type SaveState } from "@razzui/ui/feedback/SaveStatus";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Toolbar, ToolbarButton } from "@razzui/ui/buttons/Toolbar";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { ReorderList } from "@razzui/ui/motion/ReorderList";
import { GraphPlot, type GraphPlotExpression } from "@/components/products/axya/GraphPlot";
import { parseGraphLines, type GraphNotPlotted, type Viewport } from "@/lib/axya/artifacts/Expression";
import { axyaPanelPeople } from "@/lib/axya/ChatPeople";
import {
  defaultGraphView,
  fitGraphView,
  graphHueOrder,
  nextGraphHue,
  nextGraphId,
  readGraphState,
  visibleGraphCurves,
  withGraphHues,
  writeGraphState,
  zoomGraphView,
  type GraphExpression,
  type GraphState,
} from "@/lib/axya/GraphPanelState";
import { currentAxyaPanelVersion, saveAxyaPanelVersion, setAxyaPanelEditing, useAxyaPanelHistory } from "@/lib/axya/PanelVersions";
import { matchesShortcut } from "@/lib/eigennote/canvas/keys";
import { usePlatform } from "@razzui/ui/lib/keys";
import { PRESENCE_TICK, useSimulatedCursors } from "@/lib/presence/useSimulatedPresence";
import { cn } from "@razzui/ui/lib/utils";

/* The chat's Graph panel, a port of the product's DesmosArtifact as it sits in PanelsSidebar, on the kit's one plot (GraphPlot) and parser (lib/axya/artifacts/Expression.ts) instead of Desmos. The same two header rows as every panel sit above the A4 frame region: Graph, the version, and the save state, then a toolbar (Add expression, Zoom in, Zoom out, Zoom to fit, Reset view). The body is a container query on the frame region: the expression list above the plot when narrow, a 13rem column beside it from 520px. Each expression is a ReorderList row (drag by the grip, or lift it from the keyboard) with its hue (ColorSelect over the ten `--hue-*` tokens), its LaTeX typeset until it is pressed (or Enter or F2 on it), when it becomes a MathField: Enter commits and opens a new row below, Backspace in an empty field removes the row and goes to the one above, ArrowUp on the first line and ArrowDown on the last move between rows, Escape reverts, and leaving the field commits. A line the plot cannot draw says why under it ("Not plotted: slider"). Saving follows the product's usePanelContent with Desmos's 2 second change debounce: an edit marks the panel unsaved and puts Maryam Mirzakhani among the history's editors (so History's Restore waits), and a save 2 seconds after the last change, on Mod+S, or when the panel goes appends a version through lib/axya/PanelVersions.ts, which History shows at once. With nothing unsaved the panel follows the current version, so a restore made in History shows here. The view (pan and zoom) is not part of a save; Reset view returns to the saved version's viewport. With `presence`, Henri Poincaré (lib/axya/ChatPeople.ts) moves his pointer over the plot in plot fractions. `saving` simulates a slow or refused save for the library. Not ported: Desmos itself (sliders, implicit curves, lists, polar), one history per chat, and Yjs sync. */

export const axyaPanelSavings = ["instant", "slow", "fails"] as const;
export type AxyaPanelSaving = (typeof axyaPanelSavings)[number];

/* The product's Desmos change debounce. */
export const AXYA_GRAPH_AUTOSAVE = 2000;
/* How long a slow save takes. */
const SLOW_SAVE = 1500;
/* Where Henri Poincaré's pointer starts on the plot, in fractions of it. */
const MARC_START = { x: 0.64, y: 0.36 };

const notPlotted: Record<Exclude<GraphNotPlotted, "empty">, string> = {
  inequality: "inequality",
  implicit: "implicit",
  polar: "polar",
  slider: "slider",
  list: "list",
  unrecognized: "not recognized",
};

type Edit = { id: string; draft: string; original: string };
type Work = { graph: GraphState; editing: Edit | null };
type FocusRequest = { id: string; kind: "field" | "display" } | { kind: "add" };

const isHue = (value: unknown): value is Hue => hues.some((hue) => hue.id === value);
const stateOf = (content: string) => withGraphHues(readGraphState(content));
/* A version's content as the panel compares and saves it: empty lines are left out, so a row opened and left empty is no change. */
const contentOf = (state: GraphState) => writeGraphState({ ...state, expressions: state.expressions.filter((entry) => entry.latex.trim() !== "") });
const viewOf = (content: string): Viewport => readGraphState(content).viewport ?? defaultGraphView;

/* The graph with the row being edited showing its draft; the empty list's ready row joins it while it is typed in. */
function withDraft(graph: GraphState, edit: Edit | null): GraphState {
  if (!edit) return graph;
  if (graph.expressions.some((entry) => entry.id === edit.id)) return { ...graph, expressions: graph.expressions.map((entry) => (entry.id === edit.id ? { ...entry, latex: edit.draft } : entry)) };
  return { ...graph, expressions: [...graph.expressions, { id: edit.id, latex: edit.draft, hue: nextGraphHue(graph.expressions) }] };
}

/* Ends an edit: the draft becomes the line, and a line left empty goes. */
function commit(graph: GraphState, edit: Edit | null): GraphState {
  if (!edit) return graph;
  if (!edit.draft.trim()) return { ...graph, expressions: graph.expressions.filter((entry) => entry.id !== edit.id) };
  return withDraft(graph, edit);
}

const mapExpressions = (graph: GraphState, map: (entry: GraphExpression) => GraphExpression): GraphState => ({ ...graph, expressions: graph.expressions.map(map) });

export function AxyaGraphPanel({
  frameRef,
  viewportRef,
  readOnly = false,
  presence = false,
  chatId = "c1",
  saving = "instant",
  onOpenHistory,
}: {
  /* PanelPreview's A4 frame and its padded scroller, so useA4Frame keeps measuring while Graph is open. */
  frameRef?: Ref<HTMLDivElement>;
  viewportRef?: RefObject<HTMLDivElement | null>;
  /* A viewer's panel: the plot pans and zooms, and nothing changes. */
  readOnly?: boolean;
  /* Draw the chat's people on the Graph panel (Henri Poincaré in the sample chat). */
  presence?: boolean;
  chatId?: string;
  /* instant, slow (Saving... for a moment), or fails (every save refused, with Retry). */
  saving?: AxyaPanelSaving;
  /* Shows Version history, which opens the History tab with Graph chosen. */
  onOpenHistory?: () => void;
}) {
  const platform = usePlatform();
  const history = useAxyaPanelHistory("Graph");
  const current = currentAxyaPanelVersion(history);
  /* What the panel last saved or took from the store, as contentOf writes it; a difference from it is an unsaved change. */
  const [base, setBase] = useState(() => ({ id: current.id, content: contentOf(stateOf(current.content)) }));
  const [work, setWork] = useState<Work>(() => ({ graph: stateOf(current.content), editing: null }));
  const [view, setView] = useState<Viewport>(() => viewOf(current.content));
  const [save, setSave] = useState<"idle" | "saving" | "failed">("idle");
  const { graph, editing } = work;
  const effective = withDraft(graph, editing);
  const content = contentOf(effective);
  const dirty = content !== base.content;
  const savedView = useMemo(() => viewOf(current.content), [current.content]);

  /* Another version became current (a restore in History): taken in only while nothing is unsaved. */
  if (current.id !== base.id) {
    const next = stateOf(current.content);
    setBase({ id: current.id, content: contentOf(next) });
    if (!dirty) setWork({ graph: next, editing: editing && next.expressions.some((entry) => entry.id === editing.id) ? editing : null });
  }

  /* The list: the graph's lines, or one ready row when there are none. */
  const ready: GraphExpression = { id: nextGraphId([]), latex: "", hue: graphHueOrder[0] };
  const rows = effective.expressions.length > 0 ? effective.expressions : [ready];
  const placeholder = (id: string) => !graph.expressions.some((entry) => entry.id === id);
  const curves = parseGraphLines(rows.map((entry) => entry.latex));
  const plotted: GraphPlotExpression[] = rows.map((entry) => ({ id: entry.id, latex: entry.latex, hue: isHue(entry.hue) ? entry.hue : "gray", hidden: entry.hidden === true }));

  /* Focus moves after the render that put its target on the page. */
  const root = useRef<HTMLDivElement>(null);
  const focusRequest = useRef<FocusRequest | null>(null);
  useLayoutEffect(() => {
    const request = focusRequest.current;
    const element = root.current;
    if (!request || !element) return;
    focusRequest.current = null;
    if (request.kind === "add") {
      element.querySelector<HTMLElement>("[data-graph-add]")?.focus();
      return;
    }
    const row = element.querySelector(`[data-graph-row="${CSS.escape(request.id)}"]`);
    if (request.kind === "field") {
      const area = row?.querySelector<HTMLTextAreaElement>("textarea");
      area?.focus();
      area?.setSelectionRange(area.value.length, area.value.length);
    } else row?.querySelector<HTMLElement>("[data-graph-display]")?.focus();
  });

  /* Every change to the lines goes through here, which also clears a failed save so the next one is tried. */
  const change = (update: (work: Work) => Work, focus?: FocusRequest) => {
    if (readOnly) return;
    if (focus) focusRequest.current = focus;
    setWork(update);
    setSave((value) => (value === "failed" ? "idle" : value));
  };
  const startEdit = (entry: GraphExpression) =>
    change((value) => ({ graph: commit(value.graph, value.editing), editing: { id: entry.id, draft: entry.latex, original: entry.latex } }), { id: entry.id, kind: "field" });
  const setDraft = (draft: string) => change((value) => (value.editing ? { ...value, editing: { ...value.editing, draft } } : value));
  /* A new empty row after `afterId` (at the end without one), edited at once. */
  const addRow = (afterId?: string) => {
    const committed = commit(graph, editing);
    const fresh: GraphExpression = { id: nextGraphId(committed.expressions), latex: "", hue: nextGraphHue(committed.expressions) };
    const at = afterId ? committed.expressions.findIndex((entry) => entry.id === afterId) : -1;
    const expressions = [...committed.expressions];
    expressions.splice(at < 0 ? expressions.length : at + 1, 0, fresh);
    change(() => ({ graph: { ...committed, expressions }, editing: { id: fresh.id, draft: "", original: "" } }), { id: fresh.id, kind: "field" });
  };
  /* Ends the edit and edits the row with id `to` instead. */
  const moveEdit = (to: string) =>
    change((value) => {
      const committed = commit(value.graph, value.editing);
      const target = committed.expressions.find((entry) => entry.id === to);
      if (!target) return { graph: committed, editing: null };
      return { graph: committed, editing: { id: target.id, draft: target.latex, original: target.latex } };
    }, { id: to, kind: "field" });
  const revert = (id: string) =>
    change((value) => {
      if (value.editing?.id !== id) return value;
      /* A row opened empty and left empty was never a line. */
      const graphNow = value.editing.original === "" ? { ...value.graph, expressions: value.graph.expressions.filter((entry) => entry.id !== id) } : value.graph;
      return { graph: graphNow, editing: null };
    }, graph.expressions.some((entry) => entry.id === id && entry.latex !== "") ? { id, kind: "display" } : { kind: "add" });
  const remove = (id: string) => {
    const index = rows.findIndex((entry) => entry.id === id);
    const neighbor = rows[index + 1] ?? rows[index - 1];
    change(
      (value) => ({ graph: { ...value.graph, expressions: value.graph.expressions.filter((entry) => entry.id !== id) }, editing: value.editing?.id === id ? null : value.editing }),
      neighbor && neighbor.id !== id ? { id: neighbor.id, kind: "display" } : { kind: "add" },
    );
  };
  const setHue = (id: string, hue: string) => change((value) => ({ ...value, graph: mapExpressions(value.graph, (entry) => (entry.id === id ? { ...entry, hue } : entry)) }));
  /* Showing a line again drops `hidden` rather than writing false, so hiding and showing it is no change. */
  const toggleHidden = (id: string) =>
    change((value) => ({
      ...value,
      graph: mapExpressions(value.graph, (entry) => {
        if (entry.id !== id) return entry;
        const { hidden, ...rest } = entry;
        return hidden ? rest : { ...entry, hidden: true };
      }),
    }));
  const reorder = (items: GraphExpression[]) =>
    change((value) => ({ ...value, graph: { ...value.graph, expressions: items.flatMap((item) => value.graph.expressions.filter((entry) => entry.id === item.id)) } }));

  /* The keys of a field being edited, as in Desmos. */
  const onFieldKey = (event: KeyboardEvent<HTMLDivElement>, id: string, index: number) => {
    const area = event.target;
    if (!(area instanceof HTMLTextAreaElement) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (area.value.trim()) addRow(id);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      revert(id);
    } else if (event.key === "Backspace" && area.value === "" && index > 0) {
      event.preventDefault();
      moveEdit(rows[index - 1].id);
    } else if (event.key === "ArrowUp" && index > 0 && !area.value.slice(0, area.selectionStart).includes("\n")) {
      event.preventDefault();
      moveEdit(rows[index - 1].id);
    } else if (event.key === "ArrowDown" && index < rows.length - 1 && !area.value.slice(area.selectionEnd).includes("\n")) {
      event.preventDefault();
      moveEdit(rows[index + 1].id);
    }
  };
  /* Leaving the field commits it, unless focus only moved within it. */
  const onFieldBlur = (event: FocusEvent<HTMLDivElement>, id: string) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setWork((value) => (value.editing?.id === id ? { graph: commit(value.graph, value.editing), editing: null } : value));
  };

  /* Saving: at once, after a moment, or refused, as `saving` says. A slow save writes what was there when it started; a change made meanwhile is saved by the next one. */
  const inFlight = useRef<{ timer: number; content: string } | null>(null);
  const finish = (snapshot: string) => {
    const saved = saveAxyaPanelVersion("Graph", snapshot);
    setBase({ id: saved.id, content: snapshot });
    setSave("idle");
  };
  const runSave = () => {
    if (readOnly || !dirty || inFlight.current) return;
    if (saving === "fails") {
      setSave("failed");
      return;
    }
    if (saving === "instant") {
      finish(content);
      return;
    }
    setSave("saving");
    const snapshot = content;
    inFlight.current = {
      content: snapshot,
      timer: window.setTimeout(() => {
        inFlight.current = null;
        finish(snapshot);
      }, SLOW_SAVE),
    };
  };
  /* Leaving the panel saves what is unsaved, as the product's forceSave does; a save still running finishes at once. */
  const leave = () => {
    const pending = inFlight.current;
    if (pending) {
      window.clearTimeout(pending.timer);
      inFlight.current = null;
      saveAxyaPanelVersion("Graph", pending.content);
    }
    if (!readOnly && dirty && saving !== "fails") saveAxyaPanelVersion("Graph", content);
  };
  const latest = useRef({ runSave, leave });
  useLayoutEffect(() => {
    latest.current = { runSave, leave };
  });
  useEffect(() => {
    const handlers = latest;
    return () => handlers.current.leave();
  }, []);
  /* Saves 2 seconds after the last change; every change starts the wait again. */
  useEffect(() => {
    if (!dirty || readOnly || save !== "idle") return;
    const timer = window.setTimeout(() => latest.current.runSave(), AXYA_GRAPH_AUTOSAVE);
    return () => window.clearTimeout(timer);
  }, [content, dirty, readOnly, save]);
  /* While Maryam Mirzakhani holds unsaved changes she is among the history's editors, so History's Restore waits for her. */
  const holding = dirty && !readOnly;
  useEffect(() => {
    if (!holding) return;
    setAxyaPanelEditing("Graph", "Maryam Mirzakhani", true);
    return () => setAxyaPanelEditing("Graph", "Maryam Mirzakhani", false);
  }, [holding]);

  /* Henri Poincaré's pointer over the plot, in plot fractions. */
  const people = presence ? axyaPanelPeople(chatId, "Graph") : [];
  const [pointer] = useSimulatedCursors([MARC_START], { enabled: people.length > 0 });

  const status: SaveState = save === "failed" ? "error" : save === "saving" ? "saving" : dirty ? "unsaved" : "saved";
  const versionLabel = `Version ${current.number}${current.restoredFrom !== undefined ? `, restored from version ${current.restoredFrom}` : ""}`;

  return (
    <div
      ref={root}
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(event) => {
        if (event.defaultPrevented || !matchesShortcut(event, "Mod+S", platform)) return;
        event.preventDefault();
        runSave();
      }}
    >
      <div className="flex shrink-0 flex-col" data-axya-document-row="" style={{ height: "calc(var(--control-height) * 2)" }}>
        <div className="flex h-(--control-height) min-w-0 items-center gap-2 px-3">
          <span className="shrink-0 type-tiny font-medium">Graph</span>
          <Clamp className="muted min-w-0 flex-1 type-tiny">{versionLabel}</Clamp>
          <SaveStatus state={readOnly ? "idle" : status} onRetry={save === "failed" ? runSave : undefined} />
          {onOpenHistory && (
            <Tooltip content="Version history" labels>
              <Button variant="quiet" icon className="size-7 min-h-7 shrink-0 p-0 [&>svg]:size-3.5" onClick={onOpenHistory}>
                <History aria-hidden="true" />
              </Button>
            </Tooltip>
          )}
        </div>
        <div className="flex h-(--control-height) min-w-0 items-center px-2">
          <Toolbar label="Graph tools" variant="bare" overflow="menu">
            <ToolbarButton label="Add expression" icon={<Plus />} data-graph-add="" disabled={readOnly} onClick={() => addRow()} />
            <ToolbarButton label="Zoom in" icon={<ZoomIn />} onClick={() => setView(zoomGraphView(view, 0.8))} />
            <ToolbarButton label="Zoom out" icon={<ZoomOut />} onClick={() => setView(zoomGraphView(view, 1.25))} />
            <ToolbarButton label="Zoom to fit" icon={<Scan />} onClick={() => setView(fitGraphView(visibleGraphCurves(rows), view))} />
            <ToolbarButton label="Reset view" icon={<House />} onClick={() => setView(savedView)} />
          </Toolbar>
        </div>
      </div>
      <div ref={frameRef} className="relative min-h-0 flex-1" data-a4-frame="">
        <ScrollFade fade="none" viewportRef={viewportRef} className="h-full" innerClassName="p-3" surface="panel" role="region" aria-label="Graph">
          <div className="@container/graph-panel w-full min-w-0">
            <div className="grid grid-cols-1 items-start gap-3 @min-[520px]/graph-panel:grid-cols-[13rem_minmax(0,1fr)]">
              <ReorderList
                className="[&_ul]:gap-y-1"
                itemClassName="p-1 gap-1 rounded-(--radius-popover)"
                label="Expressions"
                items={rows}
                getKey={(entry) => entry.id}
                getLabel={(entry) => `Expression ${rows.indexOf(entry) + 1}`}
                disabled={readOnly || rows.length < 2}
                onReorder={reorder}
                renderItem={(entry, { index }) => {
                  const number = index + 1;
                  const curve = curves[index];
                  const why = curve && curve.kind === "unsupported" && curve.why !== "empty" ? notPlotted[curve.why] : null;
                  const isEditing = editing?.id === entry.id;
                  const ghost = placeholder(entry.id);
                  return (
                    <div className="flex min-w-0 items-start gap-1" data-graph-row={entry.id}>
                      {readOnly || ghost ? (
                        <span className="grid size-7 shrink-0 place-items-center" aria-hidden="true">
                          <span className={cn("block size-4", colorSwatch)} {...swatchProps(entry.hue ?? "gray", hues)} />
                        </span>
                      ) : (
                        <ColorSelect size="sm" label={`Color of expression ${number}`} value={entry.hue ?? "gray"} onChange={(hue) => setHue(entry.id, hue)} />
                      )}
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div onKeyDownCapture={(event) => onFieldKey(event, entry.id, index)} onBlur={(event) => onFieldBlur(event, entry.id)}>
                            <MathField value={editing.draft} onChange={setDraft} aria-label={`Expression ${number}`} display={false} placeholder="y=x^2" minRows={1} maxRows={4} />
                          </div>
                        ) : readOnly ? (
                          <div className="min-w-0 min-h-7 py-1 px-1.5 border-0 rounded-(--radius-item) bg-transparent text-foreground overflow-x-auto [scrollbar-width:none] transition-[background-color] duration-(--motion-control-duration) ease-[ease] [button&]:cursor-text [button&]:hover:bg-surface-hover">{entry.latex ? <Tex tex={entry.latex} /> : <span className="muted type-small">No expression</span>}</div>
                        ) : (
                          <button
                            type="button"
                            className="block w-full min-w-0 align-start min-h-7 py-1 px-1.5 border-0 rounded-(--radius-item) bg-transparent text-foreground overflow-x-auto [scrollbar-width:none] transition-[background-color] duration-(--motion-control-duration) ease-[ease] cursor-text hover:bg-surface-hover"
                            data-graph-display=""
                            onClick={() => startEdit(entry)}
                            onKeyDown={(event) => {
                              if (event.key !== "F2") return;
                              event.preventDefault();
                              startEdit(entry);
                            }}
                          >
                            <span className="sr-only">{`Edit expression ${number}: `}</span>
                            {entry.latex ? <Tex tex={entry.latex} /> : <span className="muted type-small">Type an expression</span>}
                          </button>
                        )}
                        {why && <span className="muted block px-1 type-tiny">{`Not plotted: ${why}`}</span>}
                      </div>
                      <Tooltip content={`Show expression ${number}`} labels>
                        <Button
                          icon
                          variant="quiet"
                          className="size-7 min-h-7 shrink-0 p-0 aria-[pressed=false]:not-[:hover:not(:disabled)]:text-muted-foreground!"
                          aria-pressed={entry.hidden !== true}
                          disabled={readOnly || ghost || why !== null}
                          onClick={() => toggleHidden(entry.id)}
                        >
                          <AnimatedIcon name="eye" active={entry.hidden === true} className="size-3.5" />
                        </Button>
                      </Tooltip>
                      {!readOnly && <TrashButton size="sm" tone="neutral" label={`Delete expression ${number}`} disabled={ghost} onClick={() => remove(entry.id)} />}
                    </div>
                  );
                }}
              />
              <GraphPlot className="overflow-hidden border border-line rounded-(--radius-card) [&>svg]:rounded-[calc(var(--radius-card)_-_1px)]" label="Graph plot" expressions={plotted} view={view} onViewChange={setView} home={savedView}>
                {people.length > 0 && <LiveCursorLayer units="normalized" glide={PRESENCE_TICK} cursors={people.map((person) => ({ name: person.name, x: pointer.x, y: pointer.y }))} />}
              </GraphPlot>
            </div>
          </div>
        </ScrollFade>
      </div>
    </div>
  );
}
