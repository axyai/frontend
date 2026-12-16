"use client";

import { useMemo, useState } from "react";
import { ChartSpline, FileCode, History, House, MessageSquarePlus, NotebookPen, RotateCcw, Sigma, ZoomIn, ZoomOut } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { CodeDiff } from "@razzui/ui/content/CodeDiff";
import { Markdown } from "@razzui/ui/content/Markdown";
import { MathText } from "@razzui/ui/content/Math";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Slider } from "@razzui/ui/inputs/Slider";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { Menu } from "@razzui/ui/overlays/Menu";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { GraphPlot } from "@/components/products/axya/GraphPlot";
import { ArtifactCode } from "@/components/products/axya/artifacts/Frame";
import { findExtrema, findRoots } from "@/lib/axya/panels/Graph";
import type { Viewport } from "@/lib/axya/artifacts/Expression";
import type { ContextItem } from "@/lib/axya/ContextItems";
import { cn } from "@razzui/ui/lib/utils";

/* The desk beside a chat, as a visitor can try it: a graph, a note, a code panel, and a panel's history, switched from the strip in its header. The graph is a damped oscillator drawn by the plot the app's answers and panels share (GraphPlot), with the damping γ and the frequency ω on sliders, and roots and turning points found numerically by the Graph panel's own finders (lib/axya/panels/Graph.ts) and marked on the curve; the view pans by dragging and zooms with the keys or the buttons. The note is Markdown with its mathematics typeset; the code panel holds the same curve in TikZ; the history lists the graph's versions and shows any of them against the current one as a diff. Ask about this puts the open panel on the next message as a chip, as the app does. Nothing here is saved or sent. */

const home: Viewport = { xmin: -0.6, xmax: 10.4, ymin: -1.25, ymax: 1.25 };

const note = [
  "## Damped oscillator",
  "",
  "For $\\ddot{x} + 2\\gamma\\dot{x} + \\omega_0^2 x = 0$ with $\\gamma < \\omega_0$, the motion is",
  "",
  "$$x(t) = A\\,e^{-\\gamma t}\\cos(\\omega t + \\varphi), \\qquad \\omega = \\sqrt{\\omega_0^2 - \\gamma^2}.$$",
  "",
  "- Successive zeros are $\\pi/\\omega$ apart.",
  "- The envelope halves after $t = \\ln 2/\\gamma$.",
].join("\n");

const tikz = ["\\begin{tikzpicture}", "  \\draw[->] (0,0) -- (6.4,0) node[right] {$t$};", "  \\draw[->] (0,-1.2) -- (0,1.3) node[above] {$x$};", "  \\draw[domain=0:6.2, samples=200, smooth]", "    plot (\\x, {exp(-0.25*\\x)*cos(3*\\x r)});", "\\end{tikzpicture}"].join("\n");

/* The graph's versions, newest first, as the History view lists them: what each held, who saved it, and how it came to be. */
const versions = [
  { id: "v3", label: "Version 3", how: "Saved by Maryam Mirzakhani", at: "2026-11-11T16:20:00Z", text: "y = e^(-γx) cos(ωx)\nγ = 0.25\nω = 3" },
  { id: "v2", label: "Version 2", how: "Saved by Emmy Noether", at: "2026-11-10T09:05:00Z", text: "y = e^(-0.25x) cos(3x)\ny = e^(-0.25x)" },
  { id: "v1", label: "Version 1", how: "Made from a reply", at: "2026-11-09T18:40:00Z", text: "y = e^(-0.25x) cos(3x)" },
] as const;

const items = [
  { id: "graph", label: "Graph" },
  { id: "note", label: "Note" },
  { id: "code", label: "Code" },
  { id: "history", label: "History" },
] as const;
type Item = (typeof items)[number]["id"];

const panelNames: Record<Item, string> = { graph: "Damped oscillator", note: "Damped oscillator, notes", code: "oscillator.tex", history: "Damped oscillator" };

/* A number as the expression list writes it. */
const short = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, ""));
/* A found point as the list reports it: three decimals are enough to read. */
const at = (value: number) => String(Number(value.toFixed(3)));

function GraphView() {
  const [gamma, setGamma] = useState(0.25);
  const [omega, setOmega] = useState(3);
  const [view, setView] = useState<Viewport>(home);
  const [find, setFind] = useState({ roots: true, extrema: false });
  const f = useMemo(() => (x: number) => Math.exp(-gamma * x) * Math.cos(omega * x), [gamma, omega]);
  const roots = useMemo(() => (find.roots ? findRoots(f, Math.max(0, view.xmin), view.xmax) : []), [f, find.roots, view]);
  const turns = useMemo(() => (find.extrema ? findExtrema(f, Math.max(0, view.xmin), view.xmax) : []), [f, find.extrema, view]);
  const g = short(gamma);
  const w = short(omega);
  const expressions = [
    { id: "envelope-up", latex: `y=e^{-${g}x}`, hue: "gray" as const },
    { id: "envelope-down", latex: `y=-e^{-${g}x}`, hue: "gray" as const },
    { id: "curve", latex: `y=e^{-${g}x}\\cos(${w}x)`, hue: "blue" as const },
    ...roots.slice(0, 24).map((point, index) => ({ id: `root-${index}`, latex: `(${point.x.toFixed(4)},0)`, hue: "red" as const })),
    ...turns.slice(0, 24).map((point, index) => ({ id: `turn-${index}`, latex: `(${point.x.toFixed(4)},${point.y.toFixed(4)})`, hue: "green" as const })),
  ];
  const zoom = (factor: number) => {
    const cx = (view.xmin + view.xmax) / 2;
    const cy = (view.ymin + view.ymax) / 2;
    setView({ xmin: cx - ((cx - view.xmin) * factor), xmax: cx + ((view.xmax - cx) * factor), ymin: cy - ((cy - view.ymin) * factor), ymax: cy + ((view.ymax - cy) * factor) });
  };
  const found = [find.roots && roots.length > 0 && `Roots at x ≈ ${roots.slice(0, 3).map((point) => at(point.x)).join(", ")}${roots.length > 3 ? ", …" : ""}`, find.extrema && turns.length > 0 && `Turning points at x ≈ ${turns.slice(0, 3).map((point) => at(point.x)).join(", ")}${turns.length > 3 ? ", …" : ""}`].filter(Boolean);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TooltipGroup>
        <div className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-2 [scrollbar-width:none]" role="toolbar" aria-label="Graph tools">
          <Menu
            label="Find points"
            align="start"
            sections={[
              {
                id: "find",
                label: "Mark on the curve",
                items: [
                  { id: "roots", label: "Roots", description: "Where the curve crosses y = 0", checked: find.roots, keepOpen: true, onSelect: () => setFind((current) => ({ ...current, roots: !current.roots })) },
                  { id: "extrema", label: "Maxima and minima", description: "Where the curve turns", checked: find.extrema, keepOpen: true, onSelect: () => setFind((current) => ({ ...current, extrema: !current.extrema })) },
                ],
              },
            ]}
            trigger={
              <Button variant="quiet" className="h-8 min-h-8 shrink-0 gap-1.5 px-2 [&>svg]:size-3.5" aria-pressed={find.roots || find.extrema}>
                <Sigma />
                Find
              </Button>
            }
          />
          <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-line" />
          <Tooltip content="Zoom in" shortcut="+" labels>
            <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => zoom(0.8)}>
              <ZoomIn />
            </Button>
          </Tooltip>
          <Tooltip content="Zoom out" shortcut="-" labels>
            <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => zoom(1.25)}>
              <ZoomOut />
            </Button>
          </Tooltip>
          <Tooltip content="Home view" shortcut="0" labels>
            <Button icon variant="quiet" className="size-8 min-h-8" onClick={() => setView(home)}>
              <House />
            </Button>
          </Tooltip>
        </div>
      </TooltipGroup>
      <div className="grid min-h-0 flex-1 grid-cols-1 @min-[720px]/desk:grid-cols-[264px_minmax(0,1fr)]">
        <ol className="order-2 m-0 flex list-none flex-col border-t border-line p-0 @min-[720px]/desk:order-none @min-[720px]/desk:border-t-0 @min-[720px]/desk:border-e" aria-label="Expressions">
          <li className="flex items-center gap-2.5 border-b border-line px-3 py-3">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-hue-blue" />
            <span className="min-w-0 text-[15px] text-foreground">
              <MathText text="$y = e^{-\gamma x}\cos(\omega x)$" />
            </span>
          </li>
          <li className="flex flex-col gap-1 border-b border-line px-3 pt-2.5 pb-3">
            <Slider label="γ, the damping" value={gamma} onChange={setGamma} min={0} max={1} step={0.01} readout={(value) => short(value)} />
          </li>
          <li className="flex flex-col gap-1 border-b border-line px-3 pt-2.5 pb-3">
            <Slider label="ω, the frequency" value={omega} onChange={setOmega} min={0.5} max={8} step={0.1} readout={(value) => short(value)} />
          </li>
          <li className="flex items-center gap-2.5 px-3 py-3 type-small text-muted-foreground">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-hue-gray" />
            <MathText text="$y = \pm e^{-\gamma x}$, the envelope" />
          </li>
          <li className="mt-auto px-3 pt-2 pb-3 type-micro leading-relaxed text-muted-foreground" aria-live="polite">
            {found.length > 0 ? found.map((line) => (String(line).endsWith("…") ? line : `${line}.`)).join(" ") : "Find marks the roots and the turning points on the curve."}
          </li>
        </ol>
        <div className="min-w-0 p-3">
          <GraphPlot expressions={expressions} view={view} onViewChange={setView} home={home} label="Damped oscillator" className="overflow-hidden rounded-(--radius-card) border border-line" />
        </div>
      </div>
    </div>
  );
}

/* The graph's history as the History view shows it. Restore adds the chosen version back as a new current version, as the app does, so nothing is lost; the list starts over when the page is reloaded. */
function HistoryView() {
  const [list, setList] = useState<{ id: string; label: string; how: string; at: string; text: string }[]>(() => versions.map((entry) => ({ ...entry })));
  const [chosen, setChosen] = useState<string>("v2");
  const current = list[0];
  const version = list.find((entry) => entry.id === chosen) ?? list[1];
  const restore = () => {
    const made = { id: `v${list.length + 1}`, label: `Version ${list.length + 1}`, how: `Restored from ${version.label.toLowerCase()}`, at: new Date().toISOString(), text: version.text };
    setList([made, ...list]);
    setChosen(made.id);
  };
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 @min-[720px]/desk:grid-cols-[264px_minmax(0,1fr)]">
      <ul className="m-0 flex list-none flex-col gap-1 border-b border-line p-2 @min-[720px]/desk:border-e @min-[720px]/desk:border-b-0" aria-label="Versions">
        {list.map((entry, index) => (
          <li key={entry.id} className="flex">
            <button
              type="button"
              aria-pressed={entry.id === chosen}
              onClick={() => setChosen(entry.id)}
              className="flex w-full min-w-0 flex-col items-start gap-0.5 rounded-(--radius-item) px-3 py-2 text-start transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover aria-pressed:bg-surface"
            >
              <span className="type-small font-medium text-foreground">
                {entry.label}
                {index === 0 && <span className="ms-2 type-tiny font-normal text-muted-foreground">Current</span>}
              </span>
              <span className="type-tiny text-muted-foreground">
                {entry.how}, <RelativeTime value={entry.at} details={false} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex min-w-0 flex-col gap-3 p-3">
        <CodeDiff before={version.text} after={current.text} language="text" title={version.id === current.id ? `${current.label}, the current one` : `${version.label} against the current version`} viewToggle={false} copy={false} />
        <div className="flex items-center justify-between gap-3">
          <p className="m-0 type-tiny text-muted-foreground" aria-live="polite">
            {current.how.startsWith("Restored") ? `${current.how}, as a new version. Nothing was deleted.` : "Restore brings a version back as a new one; nothing is ever deleted."}
          </p>
          <Button variant="raised" disabled={version.id === current.id} onClick={restore}>
            <RotateCcw />
            Restore
          </Button>
        </div>
      </div>
    </div>
  );
}

export function DeskStage({ className }: { className?: string }) {
  const [item, setItem] = useState<Item>("graph");
  const [asked, setAsked] = useState<ContextItem | null>(null);
  const glyph = { graph: <ChartSpline />, note: <NotebookPen />, code: <FileCode />, history: <History /> }[item];
  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-5", className)}>
      <div className="@container/desk flex min-h-[520px] w-full min-w-0 flex-col overflow-hidden rounded-(--radius-surface) border border-line bg-panel shadow-(--popover-shadow)">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-2">
          <span aria-hidden="true" className="ms-1 grid size-7 shrink-0 place-items-center rounded-(--radius-item) bg-surface text-muted-foreground [&>svg]:size-4">
            {glyph}
          </span>
          <div className="min-w-0 overflow-x-auto [scrollbar-width:none]">
            <TabStrip label="On the desk" size="sm" controls="axya-site-desk" items={items.map((entry) => ({ id: entry.id, label: entry.label }))} value={item} onChange={setItem} />
          </div>
          <span className="flex-1" />
          <Button variant="quiet" className="shrink-0" onClick={() => setAsked({ id: `desk-${item}`, kind: "panel", text: panelNames[item], panel: panelNames[item], preview: item === "history" ? "Versions 1 to 3" : undefined })}>
            <MessageSquarePlus />
            <span className="@max-[520px]/desk:hidden">Ask about this</span>
          </Button>
        </div>
        <div id="axya-site-desk" role="tabpanel" aria-labelledby={`axya-site-desk-tab-${item}`} className="flex min-h-0 flex-1 flex-col">
          {item === "graph" && <GraphView />}
          {item === "note" && (
            <div className="mx-auto w-full max-w-[620px] px-6 py-6">
              <Markdown source={note} idPrefix="axya-site-note" anchors={false} surface="panel" />
            </div>
          )}
          {item === "code" && (
            <div className="flex flex-col gap-3 p-3">
              <ArtifactCode code={tikz} language="latex" numbers />
              <p className="m-0 px-1 type-tiny text-muted-foreground">In the app, Compile sends this to Axya&apos;s compiler and shows the first page of the PDF, or the compiler&apos;s own error lines.</p>
            </div>
          )}
          {item === "history" && <HistoryView />}
        </div>
      </div>
      <div aria-live="polite">
        <p className="sr-only">{asked ? `${asked.panel} is on the next message.` : ""}</p>
      </div>
    </div>
  );
}
