import type { JSONContent } from "@tiptap/react";
import { parseMarkdown, type Block, type Inline } from "@razzui/ui/content/MarkdownParser";
import type { PanelKind } from "@/lib/api/panels";

/* What each kind of panel stores on the server, in the format the backend checks (backend/src/panels/panel-content.ts), and how content that came from somewhere else becomes a panel: an answer's plot a graph, a code block code, a reply's prose a note. Every content names its format and the format's version, so a later shape can be migrated from it. No React. */

export type NoteContent = { format: "axya.note"; version: 1; doc: JSONContent };

export type GraphItem = {
  id: string;
  /* The line as typed: "y = sin(a x)", "(cos(t), sin(t))", "(1, 2)", "a = 2". */
  text: string;
  hue?: string;
  hidden?: boolean;
  /* A constant's slider. */
  min?: number;
  max?: number;
  step?: number;
  /* A parametric curve's range of t, or a function's domain. */
  from?: number;
  to?: number;
};
export type GraphView = { xmin: number; xmax: number; ymin: number; ymax: number };
export type GraphContent = { format: "axya.graph"; version: 1; view: GraphView; items: GraphItem[] };

export type BoardPageContent = { id: string; settings: { size: string; orientation: string; background: string; color: string }; objects: unknown[] };
export type WhiteboardContent = { format: "axya.whiteboard"; version: 1; pages: BoardPageContent[] };

export type CodeContent = { format: "axya.code"; version: 1; language: string; source: string };

export type PanelContentOf = { note: NoteContent; graph: GraphContent; whiteboard: WhiteboardContent; code: CodeContent };
export type AnyPanelContent = PanelContentOf[PanelKind];

export const DEFAULT_GRAPH_VIEW: GraphView = { xmin: -10, xmax: 10, ymin: -7, ymax: 7 };

/* Each kind's name as a title, and as a noun inside a sentence ("New note", "a new graph"). The note and the board are Eigennote's, embedded here, and say so at their foot (panels/PanelParts.tsx, PanelFoot). */
export const panelKindNames: Record<PanelKind, string> = { note: "Note", graph: "Graph", whiteboard: "Board", code: "Code" };
export const panelKindNouns: Record<PanelKind, string> = { note: "note", graph: "graph", whiteboard: "board", code: "code" };

/* The kind an older panel type is read as. */
export function kindOfType(type: string): PanelKind {
  if (type === "desmos") return "graph";
  if (type === "latex") return "code";
  return type === "note" || type === "graph" || type === "whiteboard" || type === "code" ? type : "note";
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function emptyContent<K extends PanelKind>(kind: K): PanelContentOf[K] {
  const made: { [Key in PanelKind]: PanelContentOf[Key] } = {
    note: { format: "axya.note", version: 1, doc: { type: "doc", content: [{ type: "paragraph" }] } },
    graph: { format: "axya.graph", version: 1, view: { ...DEFAULT_GRAPH_VIEW }, items: [] },
    whiteboard: { format: "axya.whiteboard", version: 1, pages: [{ id: "page-1", settings: { size: "a4", orientation: "portrait", background: "grid", color: "white" }, objects: [] }] },
    code: { format: "axya.code", version: 1, language: "python", source: "" },
  };
  return made[kind];
}

/* A stored content read as the current format of its kind: anything missing or from before the formats is filled from the empty content, so an editor always gets a whole document. */
export function readContent<K extends PanelKind>(kind: K, raw: unknown): PanelContentOf[K] {
  const empty = emptyContent(kind);
  if (!isRecord(raw)) return empty;
  if (kind === "note") {
    const doc = isRecord(raw.doc) && raw.doc.type === "doc" ? (raw.doc as JSONContent) : (empty as NoteContent).doc;
    return { format: "axya.note", version: 1, doc } as PanelContentOf[K];
  }
  if (kind === "code") {
    const source = typeof raw.source === "string" ? raw.source : typeof raw.code === "string" ? raw.code : "";
    const language = typeof raw.language === "string" ? raw.language : typeof raw.lang === "string" ? raw.lang : "python";
    return { format: "axya.code", version: 1, language, source } as PanelContentOf[K];
  }
  if (kind === "graph") {
    const view = isRecord(raw.view) && finite(raw.view.xmin) && finite(raw.view.xmax) && finite(raw.view.ymin) && finite(raw.view.ymax) && raw.view.xmin < raw.view.xmax && raw.view.ymin < raw.view.ymax ? (raw.view as GraphView) : { ...DEFAULT_GRAPH_VIEW };
    const items = (Array.isArray(raw.items) ? raw.items : []).filter((item): item is GraphItem => isRecord(item) && typeof item.id === "string" && typeof item.text === "string");
    return { format: "axya.graph", version: 1, view, items } as PanelContentOf[K];
  }
  const pages = (Array.isArray(raw.pages) ? raw.pages : []).filter((page): page is BoardPageContent => isRecord(page) && typeof page.id === "string" && Array.isArray(page.objects));
  return { format: "axya.whiteboard", version: 1, pages: pages.length ? pages : (empty as WhiteboardContent).pages } as PanelContentOf[K];
}

/* ---------- From an answer ---------- */

/* A plot artifact's JSON (lib/axya/artifacts/Plot.ts's format) as a graph: its constants become sliders, its curves y = f(x) lines, its parametric curves (x(t), y(t)) lines with their range of t, its data points points, and its axes the view. Formulas are kept as written, since the graph reads them with the same evaluator. */
export function graphFromPlot(source: string): GraphContent {
  let spec: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(source);
    if (isRecord(parsed)) spec = parsed;
  } catch {
    spec = {};
  }
  const items: GraphItem[] = [];
  let next = 1;
  const id = () => `g${next++}`;
  const hues = ["blue", "amber", "pink", "indigo", "orange", "teal", "purple", "green", "red"];
  const hueOf = (value: unknown, index: number) => (typeof value === "string" && hues.includes(value) ? value : hues[index % hues.length]);
  if (isRecord(spec.constants)) {
    for (const [name, value] of Object.entries(spec.constants)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) continue;
      if (typeof value === "number") {
        /* The slider runs from zero to a round number past twice the value (1, 2, or 5 times a power of ten), on the value's own side of zero. */
        const reach = Math.abs(value) * 2 || 1;
        const power = 10 ** Math.floor(Math.log10(reach));
        const round = [1, 2, 5, 10].map((step) => step * power).find((bound) => bound >= reach) ?? 10 * power;
        items.push({ id: id(), text: `${name} = ${value}`, min: value < 0 ? -round : 0, max: value < 0 ? 0 : round });
      } else if (typeof value === "string") items.push({ id: id(), text: `${name} = ${value}` });
    }
  }
  let curve = 0;
  for (const entry of Array.isArray(spec.curves) ? spec.curves : []) {
    if (!isRecord(entry) || typeof entry.y !== "string") continue;
    const domain = Array.isArray(entry.domain) && entry.domain.length === 2 && entry.domain.every(finite) ? { from: entry.domain[0] as number, to: entry.domain[1] as number } : {};
    items.push({ id: id(), text: `y = ${entry.y}`, hue: hueOf(entry.hue, curve++), ...domain });
  }
  for (const entry of Array.isArray(spec.parametric) ? spec.parametric : []) {
    if (!isRecord(entry) || typeof entry.x !== "string" || typeof entry.y !== "string") continue;
    const range = Array.isArray(entry.t) && entry.t.length === 2 && entry.t.every(finite) ? { from: entry.t[0] as number, to: entry.t[1] as number } : { from: 0, to: 2 * Math.PI };
    items.push({ id: id(), text: `(${entry.x}, ${entry.y})`, hue: hueOf(entry.hue, curve++), ...range });
  }
  for (const series of Array.isArray(spec.series) ? spec.series : []) {
    if (!isRecord(series) || !Array.isArray(series.points)) continue;
    const hue = hueOf(series.hue, curve++);
    for (const point of series.points.slice(0, 60)) if (Array.isArray(point) && finite(point[0]) && finite(point[1])) items.push({ id: id(), text: `(${point[0]}, ${point[1]})`, hue });
  }
  const axis = (value: unknown) => (isRecord(value) ? value : {});
  const x = axis(spec.x);
  const y = axis(spec.y);
  const view: GraphView = {
    xmin: finite(x.min) ? x.min : DEFAULT_GRAPH_VIEW.xmin,
    xmax: finite(x.max) ? x.max : DEFAULT_GRAPH_VIEW.xmax,
    ymin: finite(y.min) ? y.min : DEFAULT_GRAPH_VIEW.ymin,
    ymax: finite(y.max) ? y.max : DEFAULT_GRAPH_VIEW.ymax,
  };
  if (view.xmin >= view.xmax || view.ymin >= view.ymax) Object.assign(view, DEFAULT_GRAPH_VIEW);
  return { format: "axya.graph", version: 1, view, items: items.slice(0, 200) };
}

export function codeContent(language: string, source: string): CodeContent {
  return { format: "axya.code", version: 1, language: language || "text", source };
}

/* ---------- Markdown to a note ---------- */

function inlineNodes(inlines: Inline[], marks: JSONContent["marks"] = []): JSONContent[] {
  const out: JSONContent[] = [];
  for (const inline of inlines) {
    if (inline.type === "text" && inline.text) out.push({ type: "text", text: inline.text, ...(marks.length ? { marks } : {}) });
    else if (inline.type === "code" && inline.text) out.push({ type: "text", text: inline.text, marks: [...marks, { type: "code" }] });
    else if (inline.type === "math") out.push({ type: "inlineMath", attrs: { latex: inline.tex } });
    else if (inline.type === "break") out.push({ type: "hardBreak" });
    else if (inline.type === "em") out.push(...inlineNodes(inline.children, [...marks, { type: "italic" }]));
    else if (inline.type === "strong") out.push(...inlineNodes(inline.children, [...marks, { type: "bold" }]));
    else if (inline.type === "del") out.push(...inlineNodes(inline.children, [...marks, { type: "strike" }]));
    else if (inline.type === "link") out.push(...inlineNodes(inline.children, [...marks, { type: "link", attrs: { href: inline.href } }]));
    else if (inline.type === "spoiler") out.push(...inlineNodes(inline.children, marks));
    else if (inline.type === "image") out.push({ type: "text", text: inline.alt || inline.src, ...(marks.length ? { marks } : {}) });
  }
  return out;
}

const paragraph = (inlines: Inline[]): JSONContent => {
  const content = inlineNodes(inlines);
  return content.length ? { type: "paragraph", content } : { type: "paragraph" };
};

function blockNodes(blocks: Block[]): JSONContent[] {
  const out: JSONContent[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case "heading":
        out.push({ type: "heading", attrs: { level: Math.min(3, block.level) }, content: inlineNodes(block.children) });
        break;
      case "paragraph":
        out.push(paragraph(block.children));
        break;
      case "code":
        out.push({ type: "codeBlock", attrs: { language: block.language || null }, content: block.code ? [{ type: "text", text: block.code }] : undefined });
        break;
      case "math":
        out.push({ type: "blockMath", attrs: { latex: block.tex } });
        break;
      case "quote":
      case "callout":
      case "spoiler":
        out.push({ type: "blockquote", content: blockNodes(block.children).length ? blockNodes(block.children) : [{ type: "paragraph" }] });
        break;
      case "list": {
        const task = block.items.some((item) => item.checked !== null);
        out.push({
          type: task ? "taskList" : block.ordered ? "orderedList" : "bulletList",
          ...(block.ordered && !task ? { attrs: { start: block.start } } : {}),
          content: block.items.map((item) => ({ type: task ? "taskItem" : "listItem", ...(task ? { attrs: { checked: item.checked === true } } : {}), content: blockNodes(item.children).length ? blockNodes(item.children) : [{ type: "paragraph" }] })),
        });
        break;
      }
      case "table":
        for (const row of [block.head, ...block.rows]) out.push(paragraph(row.flatMap((cell, index) => [...(index ? [{ type: "text" as const, text: " | " }] : []), ...cell])));
        break;
      case "rule":
        out.push({ type: "horizontalRule" });
        break;
      default:
        break;
    }
  }
  return out;
}

/* A reply's Markdown as a note: headings, paragraphs, lists and task lists, quotes, code blocks, and its formulas as the editor's formula nodes, inline and displayed. */
export function noteFromMarkdown(markdown: string): NoteContent {
  const blocks = blockNodes(parseMarkdown(markdown).blocks);
  return { format: "axya.note", version: 1, doc: { type: "doc", content: blocks.length ? blocks : [{ type: "paragraph" }] } };
}

/* A short title from the first words of a text, for a panel made from it. */
export function titleFrom(text: string, fallback: string): string {
  const line = text
    .split("\n")
    .map((entry) => entry.replace(/^[#>\-*\d.\s`$\\]+/, "").replace(/[*_`$\\{}]/g, "").trim())
    .find((entry) => entry.length > 2);
  if (!line) return fallback;
  return line.length > 48 ? `${line.slice(0, 46).replace(/\s+\S*$/, "")}...` : line;
}
