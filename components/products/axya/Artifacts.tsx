"use client";

import { useId, useMemo, useState, type CSSProperties } from "react";
import { Maximize, Play, ZoomIn, ZoomOut } from "@razzui/ui/icons";
import { languageLabels, normalizeLanguage } from "@razzui/ui/content/CodeTokenizer";
import { Button } from "@razzui/ui/buttons/Button";
import { Math as Tex } from "@razzui/ui/content/Math";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { GraphPlot, artifactSeries } from "@/components/products/axya/GraphPlot";
import { Board } from "@/components/products/eigennote/Board";
import type { Hue } from "@razzui/ui/pickers/ColorSelect";
import { drawMolecule, formulaOf, parseMol, parseSmiles } from "@/lib/axya/artifacts/Molecule";
import { parseGraphLines, type Viewport } from "@/lib/axya/artifacts/Expression";
import { defaultGraphView, graphHueOrder, zoomGraphView } from "@/lib/axya/GraphPanelState";
import { parseDiagram, type FlowDiagram, type FlowNode, type SequenceDiagram } from "@/lib/axya/artifacts/Diagram";
import type { ArtifactData } from "@/lib/axya/Artifacts";
import { defaultNotePageSettings } from "@/lib/eigennote/PageSizes";
import { cn } from "@razzui/ui/lib/utils";
import { ArtifactCode, ArtifactError, ArtifactFrame } from "@/components/products/axya/artifacts/Frame";
import { GatesArtifact } from "@/components/products/axya/artifacts/GatesArtifact";
import { LatexArtifact, TikzArtifact } from "@/components/products/axya/artifacts/LatexArtifact";
import { LeanArtifact } from "@/components/products/axya/artifacts/LeanArtifact";
import { DerivationArtifact, FlashcardsArtifact, QuizArtifact, WalkthroughArtifact } from "@/components/products/axya/artifacts/LearningArtifacts";
import { FitchArtifact, ProofTreeArtifact, TruthTableArtifact } from "@/components/products/axya/artifacts/LogicArtifacts";
import { PlotArtifact } from "@/components/products/axya/artifacts/PlotArtifact";
import { QuantumArtifact } from "@/components/products/axya/artifacts/QuantumArtifact";
import { MatrixArtifact, TableArtifact } from "@/components/products/axya/artifacts/TableArtifacts";
import { VerificationArtifact } from "@/components/products/axya/artifacts/VerificationArtifact";

export { TikzArtifact };

/* The artifacts an Axya reply can carry, drawn from their data as SVG and HTML with no external engine. The older ones live here (chemistry, the block-diagram circuit, code with stored output, the Desmos-style graph, Mermaid diagrams, the whiteboard); the others are in ./artifacts (Lean, logic, gate circuits, quantum circuits, verification, plots, TikZ and LaTeX with Compile, tables, matrices, and the learning artifacts: walkthroughs, derivations, quizzes, and flashcards). Each sits in one frame (artifacts/Frame.tsx): a title, the source's Copy, and the artifact's own tools. ArtifactView picks the renderer for a kind. */

/* ---------- Chemistry ---------- */

/* SMILES (organic subset, bracket atoms, branches, rings) and MOL V2000 drawn as a skeletal formula with the formula beneath. Aromatic bonds draw as a single line with a dashed inner line, not as Kekule alternation; stereo marks, isotopes, and 3D are ignored. */
export function ChemistryArtifact({ format, content }: { format: "smiles" | "mol"; content: string }) {
  const molecule = useMemo(() => (format === "smiles" ? parseSmiles(content) : parseMol(content)), [format, content]);
  const drawing = useMemo(() => (molecule ? drawMolecule(molecule) : null), [molecule]);
  const title = `Chemical structure (${format === "smiles" ? "SMILES" : "MOL"})`;
  if (!molecule || !drawing) {
    return (
      <ArtifactFrame title={title} source={content}>
        <ArtifactError title="This structure could not be read." source={content}>
          {format === "smiles" ? "Check the brackets, branches, and paired closing digits." : "The file is not a MOL V2000 block."}
        </ArtifactError>
      </ArtifactFrame>
    );
  }
  const gap = 11;
  return (
    <ArtifactFrame title={title} detail={formulaOf(molecule)} source={content}>
      <div className="flex justify-center p-3 bg-background">
        <svg viewBox={`0 0 ${drawing.width} ${drawing.height}`} className="block h-auto w-full max-w-md" role="img" aria-label={`Structure, formula ${formulaOf(molecule)}`}>
          {drawing.bonds.map((bond, index) => {
            const a = drawing.atoms[bond.a];
            const b = drawing.atoms[bond.b];
            const dx = bond.x2 - bond.x1;
            const dy = bond.y2 - bond.y1;
            const d = Math.sqrt(dx * dx + dy * dy) || 1;
            const ux = dx / d;
            const uy = dy / d;
            const startCut = a.label ? gap : 0;
            const endCut = b.label ? gap : 0;
            const x1 = bond.x1 + ux * startCut;
            const y1 = bond.y1 + uy * startCut;
            const x2 = bond.x2 - ux * endCut;
            const y2 = bond.y2 - uy * endCut;
            const nx = -uy;
            const ny = ux;
            const offset = 4;
            const line = (shiftX: number, shiftY: number, extra?: string, trim = 0) => (
              <line
                x1={x1 + shiftX + ux * trim}
                y1={y1 + shiftY + uy * trim}
                x2={x2 + shiftX - ux * trim}
                y2={y2 + shiftY - uy * trim}
                className="stroke-foreground [stroke-width:1.6] [stroke-linecap:round] fill-[none]"
                strokeDasharray={extra}
              />
            );
            return (
              <g key={index}>
                {bond.order === 1 && line(0, 0)}
                {bond.order === 2 &&
                  (bond.inner ? (
                    <>
                      {line(0, 0)}
                      {line(bond.inner.x * offset * 1.4, bond.inner.y * offset * 1.4, undefined, 5)}
                    </>
                  ) : (
                    <>
                      {line(nx * offset * 0.5, ny * offset * 0.5)}
                      {line(-nx * offset * 0.5, -ny * offset * 0.5)}
                    </>
                  ))}
                {bond.order === 3 && (
                  <>
                    {line(0, 0)}
                    {line(nx * offset, ny * offset)}
                    {line(-nx * offset, -ny * offset)}
                  </>
                )}
                {bond.order === 1.5 && (
                  <>
                    {line(0, 0)}
                    {bond.inner ? line(bond.inner.x * offset * 1.4, bond.inner.y * offset * 1.4, "3 3", 5) : line(nx * offset, ny * offset, "3 3")}
                  </>
                )}
              </g>
            );
          })}
          {drawing.atoms.map((atom, index) =>
            atom.label ? (
              <text key={index} x={atom.x} y={atom.y} className="fill-foreground text-[15px] font-semibold [paint-order:stroke] stroke-background [stroke-width:6px] [stroke-linejoin:round] data-[element=O]:fill-hue-red data-[element=N]:fill-hue-blue data-[element=S]:fill-hue-amber data-[element=Cl]:fill-hue-green data-[element=F]:fill-hue-green data-[element=Br]:fill-hue-orange data-[element=P]:fill-hue-purple" data-element={atom.element} textAnchor="middle" dominantBaseline="central">
                {atom.label}
                {atom.hydrogens > 0 && "H"}
                {atom.hydrogens > 1 && (
                  <tspan className="text-[10px]" dy="4">
                    {atom.hydrogens}
                  </tspan>
                )}
                {atom.charge !== 0 && (
                  <tspan className="text-[10px]" dy={atom.hydrogens > 1 ? -9 : -5}>
                    {Math.abs(atom.charge) > 1 ? Math.abs(atom.charge) : ""}
                    {atom.charge > 0 ? "+" : "−"}
                  </tspan>
                )}
              </text>
            ) : null,
          )}
        </svg>
      </div>
    </ArtifactFrame>
  );
}

/* ---------- Circuit ---------- */

type CircuitNode = { id: string; label?: string; type?: string; position?: { x: number; y: number } };
type CircuitEdge = { source: string; target: string; label?: string; animated?: boolean };
type CircuitDefinition = { title?: string; description?: string; nodes: CircuitNode[]; edges: CircuitEdge[] };

function parseCircuit(content: string): { definition?: CircuitDefinition; error?: string } {
  try {
    const parsed = JSON.parse(content.trim());
    if (!parsed || typeof parsed !== "object") return { error: "Circuit payload must be a JSON object." };
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) return { error: 'Circuit JSON must include "nodes" and "edges" arrays.' };
    return {
      definition: {
        title: typeof parsed.title === "string" ? parsed.title : undefined,
        description: typeof parsed.description === "string" ? parsed.description : undefined,
        nodes: parsed.nodes,
        edges: parsed.edges,
      },
    };
  } catch {
    return { error: "Invalid JSON provided for circuit diagram." };
  }
}

const circuitKinds: Record<string, Hue> = { source: "blue", voltage: "blue", current: "blue", resistor: "orange", capacitor: "teal", inductor: "purple", transistor: "pink", opamp: "indigo", ground: "gray" };

/* The frontend's circuit is a node graph (React Flow): labelled blocks with positions, joined by step edges with arrowheads and optional labels, with node borders tinted by type. Drawn the same way, fixed in place (no dragging, no zoom). It is a block diagram of connections, not a schematic with component symbols. */
export function CircuitArtifact({ content }: { content: string }) {
  const marker = useId();
  const { definition, error } = useMemo(() => parseCircuit(content), [content]);
  const layout = useMemo(() => {
    if (!definition) return null;
    const width = 132;
    const height = 44;
    const nodes = definition.nodes.map((node, index) => ({
      ...node,
      width,
      height,
      x: node.position?.x ?? (index % 4) * 180,
      y: node.position?.y ?? Math.floor(index / 4) * 140,
    }));
    const minX = Math.min(...nodes.map((node) => node.x)) - 24;
    const minY = Math.min(...nodes.map((node) => node.y)) - 24;
    const maxX = Math.max(...nodes.map((node) => node.x + width)) + 24;
    const maxY = Math.max(...nodes.map((node) => node.y + height)) + 24;
    return { nodes, minX, minY, width: maxX - minX, height: maxY - minY };
  }, [definition]);
  if (!definition || !layout) {
    return (
      <ArtifactFrame title="Circuit diagram" source={content}>
        <ArtifactError title={error ?? "Unable to render circuit diagram."} source={content}>
          The definition is a JSON object with nodes and edges.
        </ArtifactError>
      </ArtifactFrame>
    );
  }
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  return (
    <ArtifactFrame title={definition.title ?? "Circuit diagram"} detail={definition.description} source={content}>
      <div className="p-3 bg-background">
        <svg viewBox={`${layout.minX} ${layout.minY} ${layout.width} ${layout.height}`} className="block h-auto max-h-112 w-full" role="img" aria-label={definition.title ?? "Circuit diagram"}>
          <defs>
            <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" className="fill-muted-foreground" />
            </marker>
          </defs>
          {definition.edges.map((edge, index) => {
            const from = byId.get(edge.source);
            const to = byId.get(edge.target);
            if (!from || !to) return null;
            const sx = from.x + from.width / 2;
            const sy = from.y + from.height;
            const tx = to.x + to.width / 2;
            const ty = to.y;
            const mid = (sy + ty) / 2;
            const r = Math.min(8, Math.abs(tx - sx) / 2, Math.abs(ty - sy) / 4);
            const dir = tx >= sx ? 1 : -1;
            const path =
              Math.abs(tx - sx) < 1
                ? `M${sx} ${sy}V${ty}`
                : `M${sx} ${sy}V${mid - r}Q${sx} ${mid} ${sx + dir * r} ${mid}H${tx - dir * r}Q${tx} ${mid} ${tx} ${mid + r}V${ty}`;
            return (
              <g key={index}>
                <path d={path} className="fill-[none] stroke-muted-foreground [stroke-width:1.5] data-[style=dotted]:[stroke-dasharray:4_4] data-[style=thick]:[stroke-width:3] [&&]:data-animated:[stroke-dasharray:5_4] [&&]:data-animated:[animation:artifact-flow_800ms_linear_infinite] [:root[data-motion=reduced]_&]:data-animated:[animation:none] motion-reduce:[html:not([data-motion])_&]:data-animated:[animation:none]" data-animated={edge.animated || undefined} markerEnd={`url(#${marker})`} />
                {edge.label && (
                  <g>
                    <rect x={(sx + tx) / 2 - edge.label.length * 3.4 - 6} y={mid - 10} width={edge.label.length * 6.8 + 12} height={20} rx={6} className="fill-surface stroke-line" />
                    <text x={(sx + tx) / 2} y={mid} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground type-tiny">
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
          {layout.nodes.map((node) => (
            <g key={node.id} className={artifactSeries} data-hue={circuitKinds[(node.type ?? "").toLowerCase()] ?? "gray"}>
              <rect x={node.x} y={node.y} width={node.width} height={node.height} rx={12} className="fill-surface stroke-[var(--series,var(--line))] [stroke-width:1.5]" />
              <text x={node.x + node.width / 2} y={node.y + node.height / 2} textAnchor="middle" dominantBaseline="central" className="fill-foreground type-small font-medium">
                {node.label ?? node.id}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </ArtifactFrame>
  );
}

/* ---------- Code ---------- */

/* The frontend runs JavaScript in a sandboxed iframe and renders HTML. Nothing runs here: Run shows the output stored with the artifact. */
export function CodeArtifact({ language, code, output }: { language: string; code: string; output?: string }) {
  const [tab, setTab] = useState<"code" | "output">("code");
  const [ran, setRan] = useState(false);
  const runnable = language === "javascript" || language === "html";
  return (
    <ArtifactFrame
      title={normalizeLanguage(language) === "text" ? language.toUpperCase() : languageLabels[normalizeLanguage(language)]}
      source={code}
      copyLabel="Copy code"
      tools={
        <>
          <TabStrip
            label="View"
            size="sm"
            items={[
              { id: "code", label: "Code" },
              { id: "output", label: "Output" },
            ]}
            value={tab}
            onChange={setTab}
          />
          {runnable && (
            <Button
              variant="quiet"
              className="h-7 min-h-7 gap-1.5 px-2 [&>svg]:size-3.5"
              onClick={() => {
                setRan(true);
                setTab("output");
              }}
            >
              <Play />
              Run
            </Button>
          )}
        </>
      }
    >
      {tab === "code" ? (
        <ArtifactCode code={code} language={language} />
      ) : (
        <pre className="m-0 overflow-x-auto px-4 py-3 bg-panel text-foreground [font-family:ui-monospace,monospace] text-[12.5px] leading-[1.65] outline-none" tabIndex={0} aria-live="polite">
          <code>{ran && output ? output : ran ? "No output recorded for this sample." : "Run the code to see output"}</code>
        </pre>
      )}
    </ArtifactFrame>
  );
}

/* ---------- Graph ---------- */

const formatTick = (value: number) => `${Number(value.toPrecision(6))}`;

/* Desmos-style plotting without Desmos: y = f(x), x = c, and points, from LaTeX, in a read-only expression list beside GraphPlot (the kit's one plot, shared with the chat's Graph panel), which you can drag, zoom, and drive with the arrow keys and plus and minus. Implicit curves, inequalities, polar, sliders, and lists are listed but not plotted; a slider's value still reaches the lines that use it. The artifact keeps its own view, since its header shows the range and zooms. */
export function GraphArtifact({ expressions, viewport }: { expressions: { id: string; latex: string; hue?: Hue }[]; viewport?: Viewport }) {
  const initial = viewport ?? defaultGraphView;
  const [view, setView] = useState<Viewport>(initial);
  const [hidden, setHidden] = useState<string[]>([]);
  const parsed = useMemo(() => parseGraphLines(expressions.map((entry) => entry.latex)), [expressions]);
  const hueOf = (entry: { hue?: Hue }, index: number): Hue => entry.hue ?? graphHueOrder[index % graphHueOrder.length];
  const lines = expressions.map((entry, index) => ({ id: entry.id, latex: entry.latex, hue: hueOf(entry, index), hidden: hidden.includes(entry.id) }));
  const zoom = (factor: number) => setView(zoomGraphView(view, factor));
  const source = expressions.map((entry) => entry.latex).join("\n");
  return (
    <ArtifactFrame
      title="Graph"
      detail={`${formatTick(view.xmin)} to ${formatTick(view.xmax)}`}
      source={source}
      copyLabel="Copy expressions"
      tools={
        <TooltipGroup>
          <Tooltip content="Zoom in" labels>
            <Button icon variant="quiet" className="size-7 min-h-7 [&>svg]:size-3.5" onClick={() => zoom(0.8)}>
              <ZoomIn />
            </Button>
          </Tooltip>
          <Tooltip content="Zoom out" labels>
            <Button icon variant="quiet" className="size-7 min-h-7 [&>svg]:size-3.5" onClick={() => zoom(1.25)}>
              <ZoomOut />
            </Button>
          </Tooltip>
          <Tooltip content="Reset view" labels>
            <Button icon variant="quiet" className="size-7 min-h-7 [&>svg]:size-3.5" onClick={() => setView(initial)}>
              <Maximize />
            </Button>
          </Tooltip>
        </TooltipGroup>
      }
    >
      <div className="@container/graph w-full min-w-0">
        <div className="grid grid-cols-1 @min-[520px]/graph:grid-cols-[13rem_minmax(0,1fr)]">
          <ol className="m-0 flex list-none flex-col p-0 border-b border-b-line @min-[520px]/graph:border-b-0 @min-[520px]/graph:border-e @min-[520px]/graph:border-e-line" aria-label="Expressions">
            {expressions.map((entry, index) => {
              const curve = parsed[index];
              const hue = hueOf(entry, index);
              const off = hidden.includes(entry.id);
              return (
                <li key={entry.id} className="flex items-start gap-2 px-3 py-2 [&+&]:border-t [&+&]:border-t-[color-mix(in_oklch,var(--line)_50%,transparent)]">
                  <button
                    type="button"
                    className={cn("inline-flex size-6 shrink-0 items-center justify-center border-0 rounded-full bg-[color-mix(in_oklch,var(--series)_22%,transparent)] text-(--series) cursor-pointer transition-[background-color] duration-(--motion-control-duration) ease-[ease] aria-[pressed=false]:bg-transparent aria-[pressed=false]:text-muted-foreground hover:not-disabled:bg-[color-mix(in_oklch,var(--series)_34%,transparent)] disabled:bg-transparent disabled:text-muted-foreground disabled:cursor-default", artifactSeries)}
                    data-hue={hue}
                    aria-pressed={!off}
                    aria-label={`Show expression ${index + 1}`}
                    disabled={curve.kind === "unsupported"}
                    onClick={() => setHidden(off ? hidden.filter((id) => id !== entry.id) : [...hidden, entry.id])}
                  >
                    <AnimatedIcon name="eye" active={off} className="size-3.5" />
                  </button>
                  <span className="min-w-0 flex-1 py-0.5">
                    <Tex tex={entry.latex} />
                    {curve.kind === "unsupported" && <span className="muted block type-tiny">{curve.reason}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          <GraphPlot expressions={lines} view={view} onViewChange={setView} home={initial} />
        </div>
      </div>
    </ArtifactFrame>
  );
}

/* ---------- Diagram ---------- */

function FlowShapeView({ node }: { node: FlowNode }) {
  const { x, y, width: w, height: h } = node;
  const lines = node.text.split(/<br\s*\/?>|\n/);
  const cx = x + w / 2;
  const cy = y + h / 2;
  return (
    <g>
      {node.shape === "diamond" ? (
        <polygon points={`${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}`} className="fill-surface stroke-[var(--series,var(--line))] [stroke-width:1.5]" />
      ) : node.shape === "circle" ? (
        <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} className="fill-surface stroke-[var(--series,var(--line))] [stroke-width:1.5]" />
      ) : (
        <rect x={x} y={y} width={w} height={h} rx={node.shape === "stadium" ? h / 2 : node.shape === "round" ? 14 : 8} className="fill-surface stroke-[var(--series,var(--line))] [stroke-width:1.5]" />
      )}
      {node.shape === "subroutine" && (
        <>
          <line x1={x + 8} x2={x + 8} y1={y} y2={y + h} className="stroke-foreground [stroke-width:1.6] [stroke-linecap:round] fill-[none]" />
          <line x1={x + w - 8} x2={x + w - 8} y1={y} y2={y + h} className="stroke-foreground [stroke-width:1.6] [stroke-linecap:round] fill-[none]" />
        </>
      )}
      <text x={cx} y={cy - ((lines.length - 1) * 9)} textAnchor="middle" className="fill-foreground type-small font-medium">
        {lines.map((line, index) => (
          <tspan key={index} x={cx} dy={index === 0 ? "0.35em" : "1.1em"}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function FlowchartView({ diagram, marker }: { diagram: FlowDiagram; marker: string }) {
  return (
    <svg viewBox={`0 0 ${diagram.width} ${diagram.height}`} className="block h-auto max-h-128 w-full max-w-[calc(var(--w)*1.4px)]" role="img" aria-label="Flowchart" style={{ "--w": diagram.width } as CSSProperties}>
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" className="fill-muted-foreground" />
        </marker>
      </defs>
      {diagram.edges.map((edge, index) => (
        <g key={index}>
          <path d={edge.path} className="fill-[none] stroke-muted-foreground [stroke-width:1.5] data-[style=dotted]:[stroke-dasharray:4_4] data-[style=thick]:[stroke-width:3] [&&]:data-animated:[stroke-dasharray:5_4] [&&]:data-animated:[animation:artifact-flow_800ms_linear_infinite] [:root[data-motion=reduced]_&]:data-animated:[animation:none] motion-reduce:[html:not([data-motion])_&]:data-animated:[animation:none]" data-style={edge.style} markerEnd={edge.style === "open" ? undefined : `url(#${marker})`} />
          {edge.label && (
            <g>
              <rect x={edge.labelAt.x - edge.label.length * 3.4 - 6} y={edge.labelAt.y - 10} width={edge.label.length * 6.8 + 12} height={20} rx={6} className="fill-surface stroke-line" />
              <text x={edge.labelAt.x} y={edge.labelAt.y} textAnchor="middle" dominantBaseline="central" className="fill-muted-foreground type-tiny">
                {edge.label}
              </text>
            </g>
          )}
        </g>
      ))}
      {diagram.nodes.map((node) => (
        <FlowShapeView key={node.id} node={node} />
      ))}
    </svg>
  );
}

function SequenceView({ diagram, marker }: { diagram: SequenceDiagram; marker: string }) {
  return (
    <svg viewBox={`0 0 ${diagram.width} ${diagram.height}`} className="block h-auto max-h-128 w-full max-w-[calc(var(--w)*1.4px)]" role="img" aria-label="Sequence diagram" style={{ "--w": diagram.width } as CSSProperties}>
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" className="fill-muted-foreground" />
        </marker>
      </defs>
      {diagram.participants.map((participant) => (
        <g key={participant.id}>
          <line x1={participant.x} x2={participant.x} y1={40} y2={diagram.height - 8} className="stroke-foreground [stroke-width:1.6] [stroke-linecap:round] fill-[none]" strokeDasharray="4 4" />
          <rect x={participant.x - participant.label.length * 4 - 16} y={8} width={participant.label.length * 8 + 32} height={32} rx={8} className="fill-surface stroke-[var(--series,var(--line))] [stroke-width:1.5]" />
          <text x={participant.x} y={24} textAnchor="middle" dominantBaseline="central" className="fill-foreground type-small font-medium">
            {participant.label}
          </text>
        </g>
      ))}
      {diagram.messages.map((message, index) => {
        const a = diagram.participants[message.from];
        const b = diagram.participants[message.to];
        if (!a || !b) return null;
        const self = message.from === message.to;
        return (
          <g key={index}>
            {self ? (
              <path d={`M${a.x} ${message.y}h28v14h-28`} className="fill-[none] stroke-muted-foreground [stroke-width:1.5] data-[style=dotted]:[stroke-dasharray:4_4] data-[style=thick]:[stroke-width:3] [&&]:data-animated:[stroke-dasharray:5_4] [&&]:data-animated:[animation:artifact-flow_800ms_linear_infinite] [:root[data-motion=reduced]_&]:data-animated:[animation:none] motion-reduce:[html:not([data-motion])_&]:data-animated:[animation:none]" data-style={message.dashed ? "dotted" : "solid"} markerEnd={`url(#${marker})`} />
            ) : (
              <line x1={a.x} x2={b.x} y1={message.y} y2={message.y} className="fill-[none] stroke-muted-foreground [stroke-width:1.5] data-[style=dotted]:[stroke-dasharray:4_4] data-[style=thick]:[stroke-width:3] [&&]:data-animated:[stroke-dasharray:5_4] [&&]:data-animated:[animation:artifact-flow_800ms_linear_infinite] [:root[data-motion=reduced]_&]:data-animated:[animation:none] motion-reduce:[html:not([data-motion])_&]:data-animated:[animation:none]" data-style={message.dashed ? "dotted" : "solid"} markerEnd={`url(#${marker})`} />
            )}
            <text x={self ? a.x + 34 : (a.x + b.x) / 2} y={message.y - 6} textAnchor={self ? "start" : "middle"} className="fill-muted-foreground type-tiny">
              {message.text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* Flowcharts and sequence diagrams from Mermaid text, laid out and drawn here. Class, state, ER, gantt, journey, and pie diagrams, subgraphs, styling, and click handlers are not drawn; the frame says how many lines were skipped. */
export function DiagramArtifact({ content }: { content: string }) {
  const marker = useId();
  const diagram = useMemo(() => parseDiagram(content), [content]);
  const title = diagram.kind === "sequence" ? "Sequence diagram" : diagram.kind === "flowchart" ? "Flowchart" : "Diagram";
  if (diagram.kind === "unsupported") {
    return (
      <ArtifactFrame title={title} source={content}>
        <ArtifactError title="This diagram is not drawn." source={content}>
          {diagram.reason}
        </ArtifactError>
      </ArtifactFrame>
    );
  }
  return (
    <ArtifactFrame title={title} detail={diagram.skipped ? `${diagram.skipped} ${diagram.skipped === 1 ? "line" : "lines"} not drawn` : undefined} source={content}>
      <div className="flex justify-center p-3 bg-background">{diagram.kind === "flowchart" ? <FlowchartView diagram={diagram} marker={marker} /> : <SequenceView diagram={diagram} marker={marker} />}</div>
    </ArtifactFrame>
  );
}

/* ---------- Whiteboard ---------- */

const whiteboardPages = [{ id: "page-1", settings: defaultNotePageSettings }];

/* The frontend embeds tldraw. Here the same slot hosts Eigennote's Board (the component the Note and the Whiteboard panel use), on its shared sample ink; tldraw shapes are not converted. */
export function WhiteboardArtifact({ height = 380 }: { height?: number }) {
  const [zoom, setZoom] = useState(55);
  const [index, setIndex] = useState(0);
  return (
    <ArtifactFrame title="Board" detail="Eigennote">
      <div className="flex h-(--h) w-full flex-col focus:outline-none" style={{ "--h": `${height}px` } as CSSProperties}>
        <Board pages={whiteboardPages} currentIndex={index} onCurrentIndexChange={setIndex} zoom={zoom} onZoomChange={setZoom} toolbar="bottom" />
      </div>
    </ArtifactFrame>
  );
}

/* ---------- Dispatcher ---------- */

export function ArtifactView({ artifact }: { artifact: ArtifactData }) {
  switch (artifact.type) {
    case "chemistry":
      return <ChemistryArtifact format={artifact.format} content={artifact.content} />;
    case "circuit":
      return <CircuitArtifact content={artifact.content} />;
    case "gates":
      return <GatesArtifact content={artifact.content} />;
    case "quantum":
      return <QuantumArtifact content={artifact.content} />;
    case "code":
      return <CodeArtifact language={artifact.language} code={artifact.code} output={artifact.output} />;
    case "graph":
      return <GraphArtifact expressions={artifact.expressions} viewport={artifact.viewport} />;
    case "plot":
      return <PlotArtifact content={artifact.content} />;
    case "diagram":
      return <DiagramArtifact content={artifact.content} />;
    case "tikz":
      return <TikzArtifact content={artifact.content} />;
    case "latex":
      return <LatexArtifact content={artifact.content} kind="latex" />;
    case "lean":
      return <LeanArtifact content={artifact.content} />;
    case "truth-table":
      return <TruthTableArtifact content={artifact.content} />;
    case "proof":
      return <ProofTreeArtifact content={artifact.content} style={artifact.style} />;
    case "fitch":
      return <FitchArtifact content={artifact.content} />;
    case "verification":
      return <VerificationArtifact content={artifact.content} />;
    case "table":
      return <TableArtifact content={artifact.content} />;
    case "matrix":
      return <MatrixArtifact content={artifact.content} />;
    case "walkthrough":
      return <WalkthroughArtifact content={artifact.content} />;
    case "derivation":
      return <DerivationArtifact content={artifact.content} />;
    case "quiz":
      return <QuizArtifact content={artifact.content} />;
    case "cards":
      return <FlashcardsArtifact content={artifact.content} />;
    case "whiteboard":
      return <WhiteboardArtifact />;
  }
}
