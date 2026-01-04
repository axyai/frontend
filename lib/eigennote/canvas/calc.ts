import { evaluateCalc } from "@/lib/eigennote/Calc";
import { renderLatex } from "@/lib/eigennote/canvas/latex";
import type { Box } from "@/lib/eigennote/canvas/strokes";

/* The Calculate tool's result block as the frontend keeps it (lib/canvas/calcBlock.ts, hooks/canvas/useCalcTool.ts): a press with the tool asks for a unit-aware expression and a double press edits one. As with a LaTeX block the stored form is the source, the expression, not its answer, so the block works the expression out again each time it is drawn; it is typeset as the maths around it, "9.81 m/s^2 * 3 kg = 29.43 N". An expression that no longer evaluates is still drawn, as itself followed by the reason in the danger color, because dropping it would lose the working and keeping the old answer would be a lie. The product's block is 20 pixels, black. The evaluator is the local fixture in lib/eigennote/Calc.ts, not the product's mathjs, and the typesetting is KaTeX rather than MathJax paths, as for LaTeX blocks. */

type XY = { x: number; y: number };

export type CalcObject = {
  id: string;
  kind: "calc";
  /* The top left corner of the block, in page units. */
  x: number;
  y: number;
  expression: string;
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

export type CalcStyle = Pick<CalcObject, "color" | "fontSize">;
export const defaultCalcStyle: CalcStyle = { color: "#000000", fontSize: 20 };

let calcCounter = 0;
export const newCalcId = () => {
  calcCounter += 1;
  return `calc-${calcCounter}`;
};

export const createCalc = (expression: string, at: XY, size: { width: number; height: number }, style: CalcStyle = defaultCalcStyle): CalcObject => ({
  id: newCalcId(),
  kind: "calc",
  x: at.x,
  y: at.y,
  expression,
  ...style,
  ...size,
  locked: false,
});

/* Make arbitrary text safe inside a TeX \text{} group. */
function escapeText(input: string) {
  return input
    .replace(/\\/g, "\\backslash ")
    .replace(/([{}$&#^_%~])/g, "\\$1")
    .slice(0, 200);
}

/* The expression as maths: numbers as they are, names and units upright, a dot for a product, "to" an arrow, and exponents raised. */
export function calcTex(expression: string): string {
  const pieces = expression.trim().match(/\d+\.?\d*(?:e[+-]?\d+)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|\s+|./gi) ?? [];
  const tex = pieces
    .map((piece) => {
      if (/^\s+$/.test(piece)) return "\\,";
      if (/^[\d.]/.test(piece)) {
        const exponent = /^(.+?)e([+-]?\d+)$/i.exec(piece);
        return exponent ? `${exponent[1]}\\times 10^{${Number(exponent[2])}}` : piece;
      }
      if (/^[A-Za-z_]/.test(piece)) return piece === "to" ? "\\to " : `\\mathrm{${piece.replace(/_/g, "\\_")}}`;
      if (piece === "*" || piece === "·" || piece === "×") return "\\cdot ";
      if (/^[{}$&#%~\\]$/.test(piece)) return `\\${piece}`;
      return piece;
    })
    .join("");
  return tex.replace(/\^\(([^()]*)\)/g, "^{$1}").replace(/\^(-?\d+(?:\.\d+)?)/g, "^{$1}");
}

export type CalcRender = { html: string; error: boolean };

/* A page redraws the same few calculations on every paint, so each expression is worked out and typeset once. */
const rendered = new Map<string, CalcRender>();
export function calcRender(expression: string): CalcRender {
  const key = expression.trim();
  let output = rendered.get(key);
  if (output === undefined) {
    const result = evaluateCalc(key);
    const tex = result.ok ? `${calcTex(key)} = ${result.latex}` : `\\text{${escapeText(key)}}\\;\\;\\text{(${escapeText(result.error)})}`;
    const typeset = renderLatex(tex, false);
    output = { html: typeset.ok ? typeset.html : "", error: !result.ok };
    if (rendered.size > 200) rendered.clear();
    rendered.set(key, output);
  }
  return output;
}

export const calcBounds = (block: CalcObject): Box => ({ minX: block.x, minY: block.y, maxX: block.x + block.width, maxY: block.y + block.height });

export const translateCalc = (block: CalcObject, dx: number, dy: number): CalcObject => ({ ...block, x: block.x + dx, y: block.y + dy });

/* Mathematics never mirrors; a flip of a mixed selection moves the block to its mirrored place. */
export function flipCalc(block: CalcObject, axis: "horizontal" | "vertical", center: XY): CalcObject {
  if (axis === "horizontal") return { ...block, x: 2 * center.x - block.x - block.width };
  return { ...block, y: 2 * center.y - block.y - block.height };
}

export function calcName(block: CalcObject) {
  const source = block.expression.trim().replace(/\s+/g, " ");
  return source.length > 40 ? `${source.slice(0, 40)}...` : source;
}
