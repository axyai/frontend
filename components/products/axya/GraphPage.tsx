"use client";

import { DEFAULT_SHELL_VARIANT } from "@/lib/axya/ShellStyle";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Maximize, Minus, Network, Plus } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { MathText, plainMath } from "@razzui/ui/content/Math";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { AxyaReadFailure, AxyaShell } from "@/components/products/axya/Shell";
import { Loader } from "@razzui/ui/feedback/Loader";
import { EmptyState } from "@/components/feedback/EmptyState";
import { useShellControls, type ShellPane } from "@razzui/ui/workspace/Shell";
import { UNREACHABLE } from "@razzui/ui/lib/failure";
import {
  buildAxyaGraph,
  type GraphNode,
  type GraphNodeKind,
} from "@/lib/axya/GraphData";
import {
  navigateAxya,
  retryAxyaSidebar,
  selectAxyaChat,
  selectAxyaProject,
  useAxyaSidebarState,
} from "@/lib/axya/SidebarState";
import { cn } from "@razzui/ui/lib/utils";
import type { ShellVariant } from "@razzui/ui/lib/workspace";
import { sidebarNavSectionTitle } from "@razzui/ui/navigation/SidebarNav";

/* Proposed for Axya, not a port: the Axya frontend lists Graph in its rail but has no page behind it. The map fills the content area. Nodes are dots sized by how connected they are, labelled beside them, over an SVG of edges; the layout is the one in lib/axya/GraphData.ts (each project with its chats fanned beside it, chats in no project in short columns), where no label meets another label, a dot, or another project's line, and the same chats and projects always land in the same place. Drag to pan, wheel or the buttons to zoom, Fit to come back; a node reached with Tab is panned into view. Hovering or focusing lights a neighbourhood, selecting pins it and opens the details card; double-click opens the chat or project. No physics at runtime. The projects and chats are the database's, through the sidebar store: every project and the chats loaded so far (the first page unless the Chats page loaded more), with a muted line saying how many of the total that is. */

export type AxyaGraphPageProps = { variant?: ShellVariant; signedIn?: boolean };

/* A kind is told apart by its dot's color and, for a project, its size; no glyph is drawn on a node or in the filters. */
const kinds: { kind: GraphNodeKind; label: string }[] = [
  { kind: "project", label: "Projects" },
  { kind: "chat", label: "Chats" },
  { kind: "paper", label: "Papers" },
];
const kindNames: Record<GraphNodeKind, string> = {
  project: "Project",
  chat: "Chat",
  paper: "Paper",
};
const ZOOM_MIN = 0.4;
const ZOOM_MAX = 2.5;

export function AxyaGraphPage({
  variant = DEFAULT_SHELL_VARIANT,
  signedIn = true,
}: AxyaGraphPageProps) {
  const { chats, projects, chatTotal, archivedTotal, nextOffset, live, status, error } =
    useAxyaSidebarState();
  /* Archived chats stay off the map, so both counts leave them out. */
  const loadedChats = chats.filter((chat) => !chat.archived).length;
  const activeTotal = Math.max(loadedChats, chatTotal - archivedTotal);
  const graph = useMemo(
    () =>
      buildAxyaGraph(
        chats.filter((chat) => !chat.archived),
        projects,
        { samples: !live },
      ),
    [chats, projects, live],
  );
  const [hidden, setHidden] = useState<Set<GraphNodeKind>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /* Pan is relative to the centred position; zoom null means "fit the stage". */
  const [view, setView] = useState<{
    x: number;
    y: number;
    zoom: number | null;
  }>({ x: 0, y: 0, zoom: null });
  const [size, setSize] = useState({ width: 0, height: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const focus = hovered ?? selected;
  const visible = graph.nodes.filter((node) => !hidden.has(node.kind));
  const visibleIds = new Set(visible.map((node) => node.id));
  const edges = graph.edges.filter(
    (edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to),
  );
  const neighbours = (id: string) =>
    edges
      .filter((edge) => edge.from === id || edge.to === id)
      .map((edge) => (edge.from === id ? edge.to : edge.from));
  const active = selected
    ? (graph.nodes.find((node) => node.id === selected) ?? null)
    : null;
  const related = active
    ? neighbours(active.id)
        .map((id) => graph.nodes.find((node) => node.id === id))
        .filter((node): node is GraphNode => Boolean(node))
    : [];
  const linked = focus ? new Set([focus, ...neighbours(focus)]) : null;
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const open = (node: GraphNode) => {
    if (node.kind === "chat") {
      const chatId = node.id.slice("chat:".length);
      selectAxyaChat(chatId);
      if (live) navigateAxya("chat", chatId);
      else navigateAxya("chat");
    } else if (node.kind === "project") {
      const projectId = node.id.slice("project:".length);
      selectAxyaProject(projectId);
      if (live) navigateAxya("project", projectId);
      else navigateAxya("project");
    }
  };

  /* The map is drawn at the size its layout gives it (lib/axya/GraphData.ts) and only moved and scaled as a whole, so a resize recentres it and never stretches an edge. */
  const world = { width: Math.max(1, graph.width), height: Math.max(1, graph.height) };
  /* Fit leaves the header clear; the details are in the right pane, beside the map rather than over it. */
  const fitZoom = Math.min(1, Math.max(0, size.width - 96) / world.width, Math.max(0, size.height - 160) / world.height);
  const zoom = view.zoom ?? fitZoom;
  const centre = { x: size.width / 2, y: size.height / 2 + 24 };

  /* Zoom about a point: the world point under it stays under it. */
  const zoomTo = (target: number, at?: { x: number; y: number }) =>
    setView((current) => {
      const from = current.zoom ?? fitZoom;
      const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, target));
      const anchor = at ?? centre;
      const ratio = next / from;
      return {
        zoom: next,
        x: anchor.x - centre.x - (anchor.x - centre.x - current.x) * ratio,
        y: anchor.y - centre.y - (anchor.y - centre.y - current.y) * ratio,
      };
    });
  /* The wheel zooms the map and must not scroll the gallery or page around it, so it is a native listener that is not passive (React's wheel handler cannot prevent the default); it reads the latest zoom through the handler it calls. */
  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const element = stage.current;
    if (!element) return;
    const bounds = element.getBoundingClientRect();
    zoomTo(zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1), {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
    });
  };
  const wheel = useRef(onWheel);
  useEffect(() => {
    wheel.current = onWheel;
  });
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const listener = (event: WheelEvent) => wheel.current(event);
    element.addEventListener("wheel", listener, { passive: false });
    return () => element.removeEventListener("wheel", listener);
  }, []);
  /* A node reached from the keyboard may sit outside the stage: pan just enough to bring it in, keeping clear of the header. */
  const reveal = (node: GraphNode) => {
    const x = centre.x + view.x + (node.x - world.width / 2) * zoom;
    const y = centre.y + view.y + (node.y - world.height / 2) * zoom;
    const margin = 48;
    const right = size.width - margin;
    const top = 120;
    const bottom = size.height - 80;
    const dx = x < margin ? margin - x : x > right ? right - x : 0;
    const dy = y < top ? top - y : y > bottom ? bottom - y : 0;
    if (dx || dy)
      setView((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
  };
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    drag.current = { x: event.clientX, y: event.clientY, moved: true };
    setView((current) => ({
      ...current,
      x: current.x + dx,
      y: current.y + dy,
    }));
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    if (!drag.current.moved) setSelected(null);
    drag.current = null;
    setDragging(false);
    event.currentTarget.releasePointerCapture(event.pointerId);
  };

  /* The details live in the shell's right pane, like a paper in Papers: the chosen node's kind, name, and what it is, Open, and what it connects to; with nothing chosen, how to choose. Choosing a node opens the pane (GraphPaneSync); closing it keeps the choice. */
  const kindDot = "size-2.5 shrink-0 rounded-full bg-muted-foreground data-[kind=project]:bg-hue-blue data-[kind=chat]:bg-transparent data-[kind=chat]:shadow-[inset_0_0_0_1.5px_var(--foreground)] data-[kind=paper]:bg-hue-green";
  const pane: ShellPane = {
    title: "Details",
    sheet: "interactive",
    body: active ? (
      <div className="flex flex-col gap-6 px-4 pt-4 pb-10">
        <div>
          <p className="muted flex items-center gap-2 type-tiny">
            <span className={kindDot} data-kind={active.kind} aria-hidden="true" />
            {kindNames[active.kind]}
          </p>
          <h2 className="mt-2 type-lead font-semibold leading-snug">
            <MathText text={active.label} />
          </h2>
          <p className="muted mt-1 type-small">{active.detail}</p>
        </div>
        {active.kind !== "paper" && (
          <Button className="self-start" onClick={() => open(active)}>
            {active.kind === "chat" ? "Open chat" : "Open project"}
          </Button>
        )}
        <section aria-labelledby="graph-related">
          <h3 id="graph-related" className={cn("flex items-center justify-between py-1", sidebarNavSectionTitle)}>
            Connected <span className="tabular-nums">{related.length}</span>
          </h3>
          {related.length === 0 ? (
            <p className="muted px-2 type-small">No visible connections.</p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {related.map((node) => (
                <li key={node.id}>
                  <button
                    type="button"
                    className="sidebar-nav-item flex min-h-8 w-full items-center gap-2 px-2 py-1.5 bg-transparent text-foreground border-0 rounded-(--radius) align-left type-small transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:not-disabled:bg-surface-hover focus-visible:bg-surface-hover data-[selected=true]:bg-surface-hover data-[selected=true]:font-semibold disabled:opacity-45! disabled:cursor-not-allowed"
                    onClick={() => setSelected(node.id)}
                    onMouseEnter={() => setHovered(node.id)}
                    onMouseLeave={() => setHovered(null)}
                  >
                    <span
                      className="size-2 shrink-0 rounded-full bg-muted-foreground data-[kind=project]:bg-hue-blue data-[kind=chat]:bg-transparent data-[kind=chat]:shadow-[inset_0_0_0_1.5px_currentColor] data-[kind=paper]:bg-hue-green group-aria-[pressed=false]/graph-chip:opacity-35"
                      data-kind={node.kind}
                      aria-hidden="true"
                    />
                    <Clamp className="min-w-0 flex-1">
                      <MathText text={node.label} />
                    </Clamp>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    ) : (
      <div className="flex h-full items-center justify-center p-(--pad-surface)">
        <EmptyState icon={<Network />} title="No node chosen" description="Choose a chat, a project, or a paper on the map to see what it connects to." />
      </div>
    ),
  };

  return (
    <AxyaShell active="graph" variant={variant} signedIn={signedIn} right={pane} defaultRightWidth={340}>
      <div
        ref={stage}
        className={cn(
          /* Clipped rather than hidden: focusing a node outside the stage must never scroll the stage itself, which would shift the whole map with no way back. */
          "graph-stage relative h-full min-h-0 w-full select-none overflow-clip group/graph-stage [background:radial-gradient(_color-mix(in_oklch,var(--line)_80%,transparent)_1px,transparent_1px_)_0_0_/_24px_24px,var(--background)] cursor-grab",
          dragging && "graph-stage-dragging cursor-grabbing",
        )}
        data-focus={focus ? "" : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <figure
          className="graph-world absolute inset-0 origin-top-left transition-[transform] duration-(--motion-control-duration) ease-(--motion-ease) [.graph-stage-dragging_&]:[transition:none] [:root[data-motion=reduced]_&]:transition-[box-shadow,opacity,color]"
          aria-label="Relationship map"
          style={{
            transform: `translate(${centre.x + view.x}px, ${centre.y + view.y}px) scale(${zoom}) translate(${-world.width / 2}px, ${-world.height / 2}px)`,
          }}
        >
          <svg
            className="absolute inset-0 overflow-visible"
            width={world.width}
            height={world.height}
            aria-hidden="true"
          >
            {edges.map((edge) => {
              const from = byId.get(edge.from);
              const to = byId.get(edge.to);
              if (!from || !to) return null;
              const lit = linked?.has(edge.from) && linked?.has(edge.to);
              return (
                <line
                  key={edge.id}
                  className="graph-edge stroke-[color-mix(in_oklch,var(--muted-foreground)_45%,var(--line))] [stroke-width:1.25px] [stroke-linecap:round] transition-[stroke,opacity] duration-(--motion-control-duration) ease-[ease] data-[kind=cites]:[stroke-dasharray:3_5] group-data-focus/graph-stage:opacity-18 group-data-focus/graph-stage:data-lit:opacity-100 group-data-focus/graph-stage:data-lit:stroke-foreground group-data-focus/graph-stage:data-lit:[stroke-width:1.5px]"
                  data-kind={edge.kind}
                  data-lit={lit || undefined}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                />
              );
            })}
            {/* The dots, as circles in the same SVG as the edges: every ring is a circle on the node's own centre, so they stay concentric at any zoom (box-shadow rings on a scaled element land between device pixels and look lopsided). A project is a filled dot inside a faint ring, a chat a hollow ring, a paper a filled dot; the chosen node gets a ring of its color 3px out. */}
            {visible.map((node) => {
              const lit = hovered === node.id;
              const chosen = selected === node.id;
              return (
                <g
                  key={node.id}
                  className="graph-dot [--node:var(--muted-foreground)] data-[kind=project]:[--node:var(--hue-blue)] data-[kind=chat]:[--node:var(--foreground)] data-[kind=paper]:[--node:var(--hue-green)] transition-[opacity] duration-(--motion-control-duration) ease-(--motion-ease) data-dimmed:opacity-22"
                  data-kind={node.kind}
                  data-dimmed={(linked ? !linked.has(node.id) : false) || undefined}
                >
                  {chosen && <circle cx={node.x} cy={node.y} r={node.r + 4} fill="none" stroke="var(--node)" strokeWidth={2} />}
                  <g
                    className="[transform-box:fill-box] [transform-origin:center] transition-[transform] duration-(--motion-control-duration) ease-(--motion-ease) motion-reduced:transition-none motion-off:transition-none"
                    style={{ transform: lit ? "scale(1.12)" : undefined }}
                  >
                    {node.kind === "project" && !chosen && <circle cx={node.x} cy={node.y} r={node.r + 3.5} fill="none" stroke="color-mix(in oklch, var(--node) 40%, transparent)" strokeWidth={1} />}
                    {node.kind === "chat" ? (
                      <circle cx={node.x} cy={node.y} r={node.r - 1} fill="var(--panel)" stroke="var(--node)" strokeWidth={2} />
                    ) : (
                      <circle cx={node.x} cy={node.y} r={node.r} fill="color-mix(in oklch, var(--node) 85%, var(--background))" />
                    )}
                  </g>
                </g>
              );
            })}
          </svg>
          <ul className="contents" aria-label="Nodes">
            {visible.map((node) => {
              const { r } = node;
              const dimmed = linked ? !linked.has(node.id) : false;
              return (
                <li
                  key={node.id}
                  className="absolute"
                  style={{ left: node.x, top: node.y }}
                >
                  <button
                    type="button"
                    className={cn(
                      "graph-node absolute flex -translate-y-1/2 items-center gap-2.5 group/graph-node [--node:var(--muted-foreground)] border-0 p-0 text-foreground cursor-pointer transition-[opacity] duration-(--motion-control-duration) ease-[ease] data-[kind=project]:[--node:var(--hue-blue)] data-[kind=chat]:[--node:var(--foreground)] data-[kind=paper]:[--node:var(--hue-green)] data-dimmed:opacity-22 focus-visible:outline-none",
                      node.side === "left" && "flex-row-reverse",
                    )}
                    data-kind={node.kind}
                    data-dimmed={dimmed || undefined}
                    aria-pressed={selected === node.id}
                    aria-label={`${plainMath(node.label)}, ${node.kind}`}
                    style={
                      node.side === "left"
                        ? { right: -r, height: r * 2 }
                        : { left: -r, height: r * 2 }
                    }
                    onClick={() =>
                      setSelected((current) =>
                        current === node.id ? null : node.id,
                      )
                    }
                    onDoubleClick={() => open(node)}
                    onMouseEnter={() => setHovered(node.id)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => {
                      setHovered(node.id);
                      reveal(node);
                    }}
                    onBlur={() => setHovered(null)}
                  >
                    {/* The dot is drawn in the SVG under the labels; this is its hit area. */}
                    <span className="shrink-0 rounded-full" style={{ width: r * 2, height: r * 2 }} aria-hidden="true" />
                    <Clamp
                      className={cn(
                        "max-w-52 type-tiny group-focus-visible/graph-node:text-foreground text-muted-foreground [text-shadow:0_0_6px_var(--background),0_0_2px_var(--background)] transition-[color] duration-(--motion-control-duration) ease-[ease] group-data-[kind=project]/graph-node:text-foreground group-hover/graph-node:text-foreground group-aria-pressed/graph-node:text-foreground",
                        node.kind === "project" && "type-small font-semibold",
                      )}
                    >
                      <MathText text={node.label} />
                    </Clamp>
                  </button>
                </li>
              );
            })}
          </ul>
        </figure>

        {/* Title, legend, and filters float over the map. */}
        <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-4 p-6">
          <div className="pointer-events-auto">
            <h1 className="page-title">Graph</h1>
            {!live && <p className="muted mt-1 type-small">Which project each chat belongs to and which papers it cited.</p>}
            {/* The map draws the chats loaded so far; when that is not all of them, it says how many it shows. */}
            {nextOffset !== null && loadedChats < activeTotal && (
              <p className="muted mt-0.5 type-tiny tabular-nums">
                Showing {loadedChats} of {activeTotal} chats
              </p>
            )}
          </div>
          <div
            className="pointer-events-auto flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Show"
          >
            {kinds.filter(({ kind }) => !live || kind !== "paper").map(({ kind, label }) => (
              <button
                key={kind}
                type="button"
                className="chip inline-flex h-8 items-center gap-1.5 px-3 type-small group/graph-chip not-[:hover]:not-[[aria-pressed=true]]:bg-[color-mix(in_srgb,var(--panel)_85%,transparent)]! [-webkit-backdrop-filter:blur(8px)] [backdrop-filter:blur(8px)]"
                data-kind={kind}
                aria-pressed={!hidden.has(kind)}
                onClick={() =>
                  setHidden((current) => {
                    const next = new Set(current);
                    if (next.has(kind)) next.delete(kind);
                    else next.add(kind);
                    return next;
                  })
                }
              >
                <span
                  className="size-2 rounded-full bg-muted-foreground data-[kind=project]:bg-hue-blue data-[kind=chat]:bg-transparent data-[kind=chat]:shadow-[inset_0_0_0_1.5px_currentColor] data-[kind=paper]:bg-hue-green group-aria-[pressed=false]/graph-chip:opacity-35"
                  data-kind={kind}
                  aria-hidden="true"
                />
                {label}
                <span className="tabular-nums text-muted-foreground [.chip[aria-pressed=true]_&]:text-inherit">
                  {graph.nodes.filter((node) => node.kind === kind).length}
                </span>
              </button>
            ))}
          </div>
        </header>

        {live && status === "loading" ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" role="status" aria-label="Loading the graph">
            <Loader size="lg" />
          </div>
        ) : live && status === "error" ? (
          <div className="absolute inset-0 flex items-center justify-center px-6">
            <AxyaReadFailure fill title="Could not load your chats and projects" message={error ?? UNREACHABLE} onRetry={() => void retryAxyaSidebar()} />
          </div>
        ) : (
          visible.length === 0 && (
            <p className="muted pointer-events-none absolute inset-0 flex items-center justify-center px-6 align-center type-small">
              {graph.nodes.length === 0
                ? "No chats or projects yet."
                : "Nothing to show. Turn a kind back on above."}
            </p>
          )
        )}

        {/* Zoom sits bottom-left like a map. */}
        <div
          className="absolute bottom-6 left-6 flex items-center gap-0.5 p-1 border border-line bg-[color-mix(in_srgb,var(--panel)_88%,transparent)] glass shadow-(--popover-shadow) rounded-(--radius-popover)"
          role="toolbar"
          aria-label="Zoom"
        >
          <TooltipGroup>
            <Tooltip content="Zoom out" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => zoomTo(zoom / 1.25)}>
                <Minus />
              </Button>
            </Tooltip>
            <span className="muted w-11 shrink-0 tabular-nums align-center type-tiny">
              {Math.round(zoom * 100)}%
            </span>
            <Tooltip content="Zoom in" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => zoomTo(zoom * 1.25)}>
                <Plus />
              </Button>
            </Tooltip>
            <Tooltip content="Fit" labels>
              <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => setView({ x: 0, y: 0, zoom: null })}>
                <Maximize />
              </Button>
            </Tooltip>
          </TooltipGroup>
        </div>

        <GraphPaneSync id={selected} />
      </div>
    </AxyaShell>
  );
}

/* Opens the right pane when a node is chosen, once per choice; on a phone the shell knows it is one only after its first measure, so it is asked again then. */
function GraphPaneSync({ id }: { id: string | null }) {
  const { openRight, mobile } = useShellControls();
  useEffect(() => {
    if (id) openRight();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, mobile]);
  return null;
}
