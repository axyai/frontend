"use client";

import { useId, useState, type ReactNode } from "react";
import { Atom, ChartSpline, CircuitBoard, FileCode, FileText, FlaskConical, Footprints, Grid3x3, ListChecks, ListTree, PenTool, ShieldCheck, Sigma, Table, Workflow } from "@razzui/ui/icons";
import { Flashcards } from "@/components/AxyaIcons";
import type { MarkdownFence, MarkdownFenceRenderer } from "@razzui/ui/content/Markdown";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { DisclosureBody } from "@razzui/ui/navigation/DisclosureBody";
import { ArtifactView } from "@/components/products/axya/Artifacts";
import { ArtifactPanelAction, CodeFenceWithPanel } from "@/components/products/axya/panels/PanelOpen";
import { PendingArtifact } from "@/components/products/axya/artifacts/Frame";
import type { ArtifactData } from "@/lib/axya/Artifacts";
import { artifactOfFence, fenceLabel, fenceNames } from "@/lib/axya/artifacts/Fence";
import { fusionFences, fusionMarks } from "@/components/products/axya/fusion/FusionMarks";

/* The fenced blocks of a chat reply that Axya draws as artifacts (the fence names and formats are in lib/axya/artifacts/Fence.ts), each drawn by Artifacts.tsx's ArtifactView. Plain code fences stay Markdown's own CodeSnippet. A small artifact is drawn in the flow; a large one (TikZ and LaTeX always, the rest past the sizes below) is a one-line titled card that opens the artifact in place. While the reply is still arriving, a fence that has not closed is a quiet pending block naming what is being written, never a half-parsed figure; it becomes the artifact when its fence closes. */

export function fenceArtifact(fence: Pick<MarkdownFence, "language" | "code">): ArtifactData | null {
  return artifactOfFence(fence.language, fence.code);
}

const complexDiagram = /flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|journey|gantt/;

function circuitSize(content: string) {
  try {
    const parsed = JSON.parse(content) as { nodes?: unknown; edges?: unknown; title?: unknown };
    return { nodes: Array.isArray(parsed.nodes) ? parsed.nodes.length : 0, edges: Array.isArray(parsed.edges) ? parsed.edges.length : 0, title: typeof parsed.title === "string" ? parsed.title : undefined };
  } catch {
    return { nodes: 0, edges: 0, title: undefined };
  }
}

const lineCount = (content: string) => content.split("\n").filter((line) => line.trim()).length;
const gateCount = (content: string) => content.split("\n").filter((line) => /=\s*[A-Za-z]+\s*\(/.test(line)).length;
const qubitCount = (content: string) => {
  const declared = [...content.matchAll(/qreg\s+\w+\s*\[\s*(\d+)\s*\]|qubit\s*\[\s*(\d+)\s*\]|qubits\s+(\d+)/g)].reduce((sum, match) => sum + Number(match[1] ?? match[2] ?? match[3]), 0);
  return declared || Math.max(0, ...[...content.matchAll(/\bq(\d+)\b/g)].map((match) => Number(match[1]) + 1));
};
const variableCount = (content: string) => new Set(content.replace(/\\[A-Za-z]+|\b(?:and|or|not|xor|implies|iff|true|false)\b/gi, " ").match(/\b[A-Za-z][A-Za-z0-9_]*\b/g) ?? []).size;
const nodeCount = (content: string) => (content.match(/"(?:formula|sequent|conclusion)"\s*:/g) ?? []).length;
/* A learning artifact's steps, lines, or questions, by their field. */
const learningCount = (content: string, field: "claim" | "tex" | "prompt" | "front") => (content.match(new RegExp(`"${field}"\\s*:`, "g")) ?? []).length;
const rowCount = (content: string) => Math.max(0, (content.match(/\[\s*(?:"[^"]*"|-?[\d.]+|null|true|false)\s*,/g) ?? []).length);

/* Whether an artifact is too big to draw in the flow of the reply. */
export function artifactIsLarge(artifact: ArtifactData): boolean {
  switch (artifact.type) {
    case "diagram":
      return artifact.content.split("\n").length > 5 || complexDiagram.test(artifact.content);
    case "tikz":
    case "latex":
      return true;
    case "chemistry":
      return artifact.content.length > 20;
    case "circuit": {
      const size = circuitSize(artifact.content);
      return size.nodes > 6 || size.edges > 7;
    }
    case "gates":
      return gateCount(artifact.content) > 8;
    case "quantum":
      return qubitCount(artifact.content) > 5 || lineCount(artifact.content) > 22;
    case "lean":
      return lineCount(artifact.content) > 24;
    case "truth-table":
      return variableCount(artifact.content) > 3;
    case "proof":
      return nodeCount(artifact.content) > 12;
    case "fitch":
      return lineCount(artifact.content) > 14;
    case "table":
      return rowCount(artifact.content) > 12;
    case "walkthrough":
      return learningCount(artifact.content, "claim") > 14;
    case "derivation":
      return learningCount(artifact.content, "tex") > 16;
    case "cards":
      return learningCount(artifact.content, "front") > 12;
    default:
      return false;
  }
}

const diagramNames: [RegExp, string][] = [
  [/^\s*(?:flowchart|graph)\b/, "Flowchart"],
  [/^\s*sequenceDiagram\b/, "Sequence diagram"],
  [/^\s*classDiagram\b/, "Class diagram"],
  [/^\s*stateDiagram/, "State diagram"],
  [/^\s*erDiagram\b/, "Entity diagram"],
  [/^\s*gantt\b/, "Gantt chart"],
  [/^\s*journey\b/, "Journey"],
];

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* The card's one line: "Flowchart, 24 lines", "Quantum circuit, 6 qubits", "Lean proof, 30 lines". */
export function artifactTitle(artifact: ArtifactData): string {
  switch (artifact.type) {
    case "diagram": {
      const name = diagramNames.find(([pattern]) => pattern.test(artifact.content))?.[1] ?? "Diagram";
      return `${name}, ${count(artifact.content.split("\n").length, "line")}`;
    }
    case "tikz":
      return "TikZ figure";
    case "latex":
      return `LaTeX, ${count(lineCount(artifact.content), "line")}`;
    case "chemistry":
      return artifact.format === "mol" ? "Molecule, MOL file" : `Molecule, ${artifact.content.length} characters`;
    case "circuit": {
      const size = circuitSize(artifact.content);
      return `${size.title ?? "Circuit"}, ${count(size.nodes, "part")}`;
    }
    case "gates":
      return `Logic circuit, ${count(gateCount(artifact.content), "gate")}`;
    case "quantum":
      return `Quantum circuit, ${count(qubitCount(artifact.content), "qubit")}`;
    case "lean":
      return `Lean proof, ${count(lineCount(artifact.content), "line")}`;
    case "truth-table":
      return `Truth table, ${count(variableCount(artifact.content), "variable")}`;
    case "proof":
      return `${artifact.style === "nd" ? "Proof tree" : "Sequent proof"}, ${count(nodeCount(artifact.content), "formula")}`;
    case "fitch":
      return `Fitch proof, ${count(lineCount(artifact.content), "line")}`;
    case "table":
      return `Table, ${count(rowCount(artifact.content), "row")}`;
    case "plot":
      return "Plot";
    case "verification":
      return "Verification";
    case "matrix":
      return "Matrix";
    case "walkthrough":
      return `Proof walkthrough, ${count(learningCount(artifact.content, "claim"), "step")}`;
    case "derivation":
      return `Derivation, ${count(learningCount(artifact.content, "tex") + 1, "line")}`;
    case "quiz":
      return `Quiz, ${count(learningCount(artifact.content, "prompt"), "question")}`;
    case "cards":
      return `Flashcards, ${count(learningCount(artifact.content, "front"), "card")}`;
    default:
      return "Artifact";
  }
}

const glyphs: Partial<Record<ArtifactData["type"], ReactNode>> = {
  diagram: <Workflow />,
  tikz: <PenTool />,
  latex: <FileText />,
  chemistry: <FlaskConical />,
  circuit: <CircuitBoard />,
  gates: <CircuitBoard />,
  quantum: <Atom />,
  lean: <FileCode />,
  "truth-table": <Table />,
  proof: <ListTree />,
  fitch: <ListTree />,
  verification: <ShieldCheck />,
  plot: <ChartSpline />,
  table: <Table />,
  matrix: <Grid3x3 />,
  walkthrough: <Footprints />,
  derivation: <Sigma />,
  quiz: <ListChecks />,
  cards: <Flashcards />,
};

/* An artifact in a reply: drawn in the flow when it is small, a titled card that opens it in place when it is large. The card's body mounts on its first opening and then stays mounted, so closing animates too. */
export function ReplyArtifact({ artifact }: { artifact: ArtifactData }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);
  /* Inside a chat, a plot can open as a graph beside it and LaTeX or TikZ as code (panels/PanelOpen.tsx); elsewhere this draws nothing. */
  const toPanel = "content" in artifact ? <ArtifactPanelAction type={artifact.type} content={artifact.content} /> : null;
  if (!artifactIsLarge(artifact))
    return (
      <div className="my-3 flex min-w-0 flex-col items-start gap-1 [&>:first-child]:w-full">
        <ArtifactView artifact={artifact} />
        {toPanel}
      </div>
    );
  const title = artifactTitle(artifact);
  return (
    <div className="my-3 flex min-w-0 flex-col border border-line rounded-(--radius-tray) bg-surface">
      <button
        type="button"
        className="flex min-h-10 w-full min-w-0 items-center gap-2.5 px-3 py-2 align-start type-small border-0 rounded-[calc(var(--radius-tray)_-_1px)] bg-transparent text-foreground [font:inherit] cursor-pointer transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen(!open);
          setOpened(true);
        }}
      >
        <span className="inline-flex size-6 shrink-0 items-center justify-center [&>svg]:size-3.5 rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] text-accent light:text-[color-mix(in_oklch,var(--accent)_80%,var(--foreground))]" aria-hidden="true">
          {glyphs[artifact.type]}
        </span>
        <Clamp className="min-w-0 flex-1 font-medium">{title}</Clamp>
        <span className="muted shrink-0 type-tiny">{open ? "Hide" : "Show"}</span>
        <AnimatedIcon name="chevron-down" active={open} size={14} />
      </button>
      <DisclosureBody open={open} id={id}>
        {opened && (
          <div className="flex flex-col items-start gap-1 px-3 pb-3 [&>:first-child]:w-full">
            <ArtifactView artifact={artifact} />
            {toPanel}
          </div>
        )}
      </DisclosureBody>
    </div>
  );
}

/* Markdown's fence renderers for a reply: the pending block while the fence is open, the artifact once it has closed. */
const drawFence: MarkdownFenceRenderer = (fence) => {
  const artifact = fenceArtifact(fence);
  if (!artifact) return undefined;
  if (!fence.complete) return <PendingArtifact key={`fence-${fence.index}`} label={fenceLabel(fence.language)} glyph={glyphs[artifact.type]} lines={lineCount(fence.code)} />;
  return <ReplyArtifact key={`fence-${fence.index}`} artifact={artifact} />;
};

/* Any other fenced code is Markdown's own code block, with Open in a code panel under it inside a chat; flow and sequence fences stay Markdown's diagrams. */
const drawCode: MarkdownFenceRenderer = (fence) => (fence.language === "flow" || fence.language === "sequence" ? undefined : <CodeFenceWithPanel key={`fence-${fence.index}`} fence={fence} />);

export const replyFences: Record<string, MarkdownFenceRenderer> = { ...Object.fromEntries(fenceNames.map((name) => [name, drawFence])), ...fusionFences, "*": drawCode };

/* A reply's inline marks beside its citation chips: a fused answer's support marks (fusion/FusionMarks.tsx). */
export const replyMarks = fusionMarks;
