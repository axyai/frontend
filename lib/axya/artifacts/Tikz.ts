/* A best-effort reader for TikZ pictures, to draw a preview without LaTeX. The frontend shows only the source; this preview is our own addition and covers a small core: \draw, \fill, \filldraw, \node, and \coordinate statements with numeric coordinates (x,y), named coordinates, straight paths with --, rectangle, circle, ellipse, nodes with text (math between $ is typeset by the caller), the options ->, <-, <->, dashed, dotted, thick, very thick, red/blue/green/orange/purple/gray, and fill=. Loops, \foreach, plots, arcs, calc coordinates, styles, and libraries are not read; their statements are counted as skipped. */

export type TikzColor = "red" | "blue" | "green" | "orange" | "purple" | "gray" | "default";
export type TikzStyle = { color: TikzColor; fill?: TikzColor; tint: boolean; stroke: boolean; dashed: boolean; dotted: boolean; width: 1 | 2 | 3; arrowEnd: boolean; arrowStart: boolean };
export type TikzShape =
  | ({ type: "path"; points: [number, number][]; closed: boolean } & { style: TikzStyle })
  | ({ type: "rect"; x1: number; y1: number; x2: number; y2: number } & { style: TikzStyle })
  | ({ type: "circle"; x: number; y: number; rx: number; ry: number } & { style: TikzStyle })
  | { type: "node"; x: number; y: number; text: string; style: TikzStyle; anchor: "center" | "above" | "below" | "left" | "right" };
export type TikzPicture = { shapes: TikzShape[]; skipped: number; bounds: { minX: number; minY: number; maxX: number; maxY: number } };

const colors: TikzColor[] = ["red", "blue", "green", "orange", "purple", "gray"];

function readOptions(options: string): TikzStyle & { at?: string } {
  const style: TikzStyle = { color: "default", tint: false, stroke: true, dashed: false, dotted: false, width: 1, arrowEnd: false, arrowStart: false };
  for (const part of options.split(",").map((entry) => entry.trim()).filter(Boolean)) {
    if (part === "->") style.arrowEnd = true;
    else if (part === "<-") style.arrowStart = true;
    else if (part === "<->") style.arrowEnd = style.arrowStart = true;
    else if (part === "dashed") style.dashed = true;
    else if (part === "dotted") style.dotted = true;
    else if (part === "thick") style.width = 2;
    else if (part === "very thick" || part === "ultra thick") style.width = 3;
    else if ((colors as string[]).includes(part)) style.color = part as TikzColor;
    else if (part.startsWith("fill=")) {
      const [name, share] = part.slice(5).trim().split("!");
      style.fill = (colors as string[]).includes(name) ? (name as TikzColor) : "gray";
      /* blue!20 is a tint of blue; plain blue fills solid. */
      style.tint = share !== undefined && Number(share) < 60;
    }
  }
  return style;
}

export function parseTikz(source: string): TikzPicture {
  const body = source
    .replace(/%.*$/gm, "")
    .replace(/\\begin\{tikzpicture\}(\[[^\]]*\])?/g, "")
    .replace(/\\end\{tikzpicture\}/g, "");
  const named = new Map<string, [number, number]>();
  const shapes: TikzShape[] = [];
  let skipped = 0;
  const statements = body.split(";").map((entry) => entry.trim()).filter(Boolean);
  const coordinate = (text: string): [number, number] | null => {
    const m = text.trim().match(/^\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/);
    if (m) return [Number(m[1]), Number(m[2])];
    const polar = text.trim().match(/^\(\s*(-?[\d.]+)\s*:\s*(-?[\d.]+)\s*\)$/);
    if (polar) {
      const angle = (Number(polar[1]) * Math.PI) / 180;
      return [Math.cos(angle) * Number(polar[2]), Math.sin(angle) * Number(polar[2])];
    }
    const name = text.trim().match(/^\(\s*([A-Za-z][\w.]*)\s*\)$/);
    return name ? (named.get(name[1]) ?? null) : null;
  };
  for (const statement of statements) {
    const command = statement.match(/^\\(filldraw|draw|fill|path|node|coordinate)\b\s*(\[[^\]]*\])?\s*([\s\S]*)$/);
    if (!command) {
      skipped += 1;
      continue;
    }
    const [, kind, optionText = "", rest] = command;
    const style = readOptions(optionText.slice(1, -1));
    if (kind === "fill" || kind === "filldraw") style.fill = style.fill ?? (style.color === "default" ? "gray" : style.color);
    /* \fill paints without an outline; \filldraw paints and outlines. */
    if (kind === "fill") style.stroke = false;
    if (kind === "coordinate") {
      const m = rest.match(/^\(\s*(\w+)\s*\)\s*at\s*(\([^)]*\))/);
      const at = m && coordinate(m[2]);
      if (m && at) named.set(m[1], at);
      else skipped += 1;
      continue;
    }
    if (kind === "node") {
      const m = rest.match(/^(?:\(\s*(\w+)\s*\)\s*)?at\s*(\([^)]*\))\s*\{([\s\S]*)\}$/);
      const at = m && coordinate(m[2]);
      if (m && at) {
        if (m[1]) named.set(m[1], at);
        shapes.push({ type: "node", x: at[0], y: at[1], text: m[3].trim(), style, anchor: anchorOf(optionText) });
      } else skipped += 1;
      continue;
    }
    /* A path: coordinates joined by -- or other operations. */
    const tokens = rest.match(/\([^)]*\)|--|cycle|circle\s*(?:\[[^\]]*\]|\([^)]*\))|ellipse\s*\([^)]*\)|rectangle|node\s*(?:\[[^\]]*\])?\s*\{(?:[^{}]|\{[^{}]*\})*\}|\S+/g) ?? [];
    const points: [number, number][] = [];
    let closed = false;
    let handled = true;
    for (let n = 0; n < tokens.length; n += 1) {
      const token = tokens[n];
      if (token === "--") continue;
      if (token === "cycle") {
        closed = true;
        continue;
      }
      if (token.startsWith("(")) {
        const point = coordinate(token);
        if (!point) {
          handled = false;
          break;
        }
        points.push(point);
        continue;
      }
      if (token === "rectangle") {
        const target = coordinate(tokens[n + 1] ?? "");
        const origin = points[points.length - 1];
        if (!target || !origin) {
          handled = false;
          break;
        }
        shapes.push({ type: "rect", x1: origin[0], y1: origin[1], x2: target[0], y2: target[1], style });
        n += 1;
        points.length = 0;
        continue;
      }
      if (token.startsWith("circle")) {
        const origin = points[points.length - 1];
        const radius = Number(token.match(/(-?[\d.]+)/)?.[1]);
        if (!origin || Number.isNaN(radius)) {
          handled = false;
          break;
        }
        shapes.push({ type: "circle", x: origin[0], y: origin[1], rx: radius, ry: radius, style });
        continue;
      }
      if (token.startsWith("ellipse")) {
        const origin = points[points.length - 1];
        const radii = token.match(/(-?[\d.]+)\s*and\s*(-?[\d.]+)/);
        if (!origin || !radii) {
          handled = false;
          break;
        }
        shapes.push({ type: "circle", x: origin[0], y: origin[1], rx: Number(radii[1]), ry: Number(radii[2]), style });
        continue;
      }
      if (token.startsWith("node")) {
        const origin = points[points.length - 1];
        const text = token.match(/\{((?:[^{}]|\{[^{}]*\})*)\}$/)?.[1];
        if (!origin || text === undefined) {
          handled = false;
          break;
        }
        shapes.push({ type: "node", x: origin[0], y: origin[1], text: text.trim(), style: { ...style, fill: undefined }, anchor: anchorOf(token) });
        continue;
      }
      handled = false;
      break;
    }
    if (!handled) {
      skipped += 1;
      continue;
    }
    if (points.length >= 2) shapes.push({ type: "path", points, closed, style });
  }
  const xs: number[] = [];
  const ys: number[] = [];
  for (const shape of shapes) {
    if (shape.type === "path") {
      for (const [x, y] of shape.points) {
        xs.push(x);
        ys.push(y);
      }
    } else if (shape.type === "rect") {
      xs.push(shape.x1, shape.x2);
      ys.push(shape.y1, shape.y2);
    } else if (shape.type === "circle") {
      xs.push(shape.x - shape.rx, shape.x + shape.rx);
      ys.push(shape.y - shape.ry, shape.y + shape.ry);
    } else {
      xs.push(shape.x);
      ys.push(shape.y);
    }
  }
  return { shapes, skipped, bounds: { minX: Math.min(0, ...xs), minY: Math.min(0, ...ys), maxX: Math.max(0, ...xs), maxY: Math.max(0, ...ys) } };
}

function anchorOf(options: string): "center" | "above" | "below" | "left" | "right" {
  if (/above/.test(options)) return "above";
  if (/below/.test(options)) return "below";
  if (/left/.test(options)) return "left";
  if (/right/.test(options)) return "right";
  return "center";
}
