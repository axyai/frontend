import katex from "katex";
import type { Box } from "@/lib/eigennote/canvas/strokes";
import type { LatexSettings } from "@/lib/eigennote/ToolSettings";

/* Eigennote's LaTeX blocks (frontend lib/canvas/latexBlock.ts, latexRender.ts, hooks/canvas/useLatexTool.ts) as plain data. As in the product the source is the stored form: an expression, its size, color, and Block (display) switch, and where it sits; what is drawn is rendered again from those. The product renders with MathJax to SVG paths because its Fabric canvas cannot load fonts; here the page is SVG with HTML inside, so KaTeX (the kit's one TeX engine, whose fonts the app already loads) renders it as real text, sharp at any zoom, with MathML for assistive technology. Like the product's, errors are thrown and shown against the input rather than drawn onto the page, and nothing can fetch: KaTeX's `trust` stays off, so no \href, \includegraphics, or \url. The size it lays out to is measured in the insert dialog and stored, as for text. Where the product slips this follows what it meant: the product inserts every expression at its defaults (20px, black, Block) whatever the LaTeX tool's settings say, and an edit updates the selected block or else the first on the page; here a new block takes the tool's size, color, and Block switch, and an edit updates the block that was double clicked. */

type XY = { x: number; y: number };

export type LatexObject = {
  id: string;
  kind: "latex";
  /* The top left corner of the block, in page units. */
  x: number;
  y: number;
  latex: string;
  displayMode: boolean;
  color: string;
  fontSize: number;
  /* The laid-out size in page units, measured when the expression was inserted or last edited. */
  width: number;
  height: number;
  /* Degrees clockwise about the center of the block; absent when it is not turned. */
  rotation?: number;
  locked: boolean;
  group?: string;
  label?: string;
};

export type LatexStyle = Pick<LatexObject, "displayMode" | "color" | "fontSize">;
export const latexStyleOf = (settings: LatexSettings): LatexStyle => ({ displayMode: settings.displayMode, color: settings.color, fontSize: settings.fontSize });

let latexCounter = 0;
export const newLatexId = () => {
  latexCounter += 1;
  return `latex-${latexCounter}`;
};

export function createLatex(style: LatexStyle, at: XY, latex: string, size: { width: number; height: number }): LatexObject {
  return { id: newLatexId(), kind: "latex", x: at.x, y: at.y, latex, ...style, ...size, locked: false };
}

/* renderLatexToSvg's contract on KaTeX: HTML for a source, or the parser's message for the input. */
export type LatexRender = { ok: true; html: string } | { ok: false; error: string };
export function renderLatex(latex: string, displayMode: boolean): LatexRender {
  const source = latex.trim();
  if (!source) return { ok: false, error: "Nothing to render" };
  try {
    return { ok: true, html: katex.renderToString(source, { displayMode, throwOnError: true, strict: "ignore", trust: false, output: "htmlAndMathml" }) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.replace(/^KaTeX parse error: /, "") : "Could not parse this expression" };
  }
}

/* A page re-renders the same few expressions on every paint, so rendered HTML is kept per source. */
const rendered = new Map<string, string>();
export function latexHtml(block: Pick<LatexObject, "latex" | "displayMode">) {
  const key = `${block.displayMode ? "D" : "I"}${block.latex}`;
  let html = rendered.get(key);
  if (html === undefined) {
    const result = renderLatex(block.latex, block.displayMode);
    html = result.ok ? result.html : "";
    if (rendered.size > 200) rendered.clear();
    rendered.set(key, html);
  }
  return html;
}

export const latexBounds = (block: LatexObject): Box => ({ minX: block.x, minY: block.y, maxX: block.x + block.width, maxY: block.y + block.height });

export const translateLatex = (block: LatexObject, dx: number, dy: number): LatexObject => ({ ...block, x: block.x + dx, y: block.y + dy });

/* Mathematics never mirrors; a flip of a mixed selection moves the block to its mirrored place. */
export function flipLatex(block: LatexObject, axis: "horizontal" | "vertical", center: XY): LatexObject {
  if (axis === "horizontal") return { ...block, x: 2 * center.x - block.x - block.width };
  return { ...block, y: 2 * center.y - block.y - block.height };
}

export function latexName(block: LatexObject) {
  const source = block.latex.trim().replace(/\s+/g, " ");
  return source.length > 40 ? `${source.slice(0, 40)}...` : source;
}
