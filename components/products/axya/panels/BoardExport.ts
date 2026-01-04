/* A whiteboard page as a standalone SVG for export. The board draws text, LaTeX, calculations, and tables as HTML inside foreignObjects, styled by the app's stylesheets and fonts, its pictures from signed addresses, and its paper's pattern as a CSS background on the sheet; an SVG drawn as an image loads none of that. So the export carries it all: each element inside a foreignObject gets the styles it is drawn with written onto it (the MathML copy KaTeX keeps for screen readers stays hidden that way), the fonts those elements use are embedded as data, every picture is embedded as data, and with a background the paper is drawn behind the page with its grid, lines, or dots. */

const SVG = "http://www.w3.org/2000/svg";

/* The properties that lay out and paint text and KaTeX's boxes. */
const PROPERTIES = [
  "display", "position", "top", "right", "bottom", "left", "width", "height", "min-width", "min-height", "max-width",
  "margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "border-top-width", "border-top-style", "border-top-color", "border-bottom-width", "border-bottom-style", "border-bottom-color",
  "border-left-width", "border-left-style", "border-left-color", "border-right-width", "border-right-style", "border-right-color",
  "box-sizing", "color", "background-color", "font-family", "font-size", "font-weight", "font-style", "font-variant", "line-height",
  "letter-spacing", "word-spacing", "text-align", "text-indent", "text-transform", "text-decoration-line", "text-decoration-color", "text-decoration-style",
  "white-space", "word-break", "overflow-wrap", "vertical-align", "transform", "transform-origin", "opacity", "visibility", "overflow", "clip", "clip-path",
  "direction", "unicode-bidi", "flex-direction", "align-items", "justify-content", "gap",
] as const;

/* Any CSS color as the browser's sRGB serialization, through a canvas, so the SVG holds literal colors. */
function literalColor(value: string): string {
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return value;
  context.fillStyle = "#000000";
  context.fillStyle = value;
  return String(context.fillStyle);
}

/* A custom property of an element as a literal color, resolved by the browser. */
function colorOf(element: Element, property: string, fallback: string): string {
  const probe = document.createElement("span");
  probe.style.color = `var(${property}, ${fallback})`;
  element.appendChild(probe);
  const color = getComputedStyle(probe).color;
  probe.remove();
  return literalColor(color || fallback);
}

/* Writes each foreignObject descendant's drawn styles onto its clone. The two trees match node for node. */
function inlineStyles(original: SVGSVGElement, clone: SVGSVGElement, families: Set<string>) {
  const from = original.querySelectorAll("foreignObject *");
  const to = clone.querySelectorAll("foreignObject *");
  from.forEach((element, index) => {
    const target = to[index] as HTMLElement | undefined;
    if (!target) return;
    const style = getComputedStyle(element);
    const declarations = PROPERTIES.map((name) => {
      const value = style.getPropertyValue(name);
      return value ? `${name}:${name.endsWith("color") ? literalColor(value) : value}` : "";
    }).filter(Boolean);
    target.setAttribute("style", declarations.join(";"));
    target.removeAttribute("class");
    for (const family of style.fontFamily.split(",")) families.add(family.trim().replace(/^["']|["']$/g, ""));
  });
}

async function dataUrl(url: string, signal: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/* The @font-face rules of the families in use, each with its file embedded. Fonts the page cannot read (another origin's stylesheet) are left to the viewer's own. */
async function embeddedFonts(families: Set<string>, signal: AbortSignal): Promise<string> {
  const faces: CSSFontFaceRule[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    const walk = (list: CSSRuleList) => {
      for (const rule of Array.from(list)) {
        if (rule instanceof CSSFontFaceRule) {
          const family = rule.style.getPropertyValue("font-family").trim().replace(/^["']|["']$/g, "");
          if (families.has(family)) faces.push(rule);
        } else if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules) walk((rule as CSSGroupingRule).cssRules);
      }
    };
    walk(rules);
  }
  const out = await Promise.all(
    faces.map(async (face) => {
      const src = face.style.getPropertyValue("src");
      const match = /url\(["']?([^"')]+\.woff2[^"')]*)["']?\)/.exec(src) ?? /url\(["']?([^"')]+)["']?\)/.exec(src);
      if (!match) return "";
      const data = await dataUrl(new URL(match[1], face.parentStyleSheet?.href ?? window.location.href).href, signal);
      if (!data) return "";
      const keep = ["font-family", "font-weight", "font-style", "font-stretch", "unicode-range"].map((name) => (face.style.getPropertyValue(name) ? `${name}:${face.style.getPropertyValue(name)};` : "")).join("");
      return `@font-face{${keep}src:url(${data});}`;
    }),
  );
  return out.filter(Boolean).join("\n");
}

/* The paper's pattern as an SVG pattern over the page, in page units (the sheet's tile is 24 of them), in the rule colors the sheet is drawn with. */
function paperPattern(sheet: HTMLElement, width: number, height: number): SVGElement[] {
  const kind = sheet.dataset.paper;
  if (!kind || kind === "blank" || kind === "plain") return [];
  const tile = 24;
  const scale = sheet.getBoundingClientRect().width / width || 1;
  const hair = Math.max(0.5, 1 / scale);
  const pattern = document.createElementNS(SVG, "pattern");
  pattern.setAttribute("id", "export-paper");
  pattern.setAttribute("patternUnits", "userSpaceOnUse");
  pattern.setAttribute("width", String(tile));
  pattern.setAttribute("height", String(tile));
  if (kind === "dots") {
    const dot = colorOf(sheet, "--paper-dot", "#c9ccd1");
    for (const [cx, cy] of [[0, 0], [tile, 0], [0, tile], [tile, tile]]) {
      const circle = document.createElementNS(SVG, "circle");
      circle.setAttribute("cx", String(cx));
      circle.setAttribute("cy", String(cy));
      circle.setAttribute("r", String(tile * 0.0625));
      circle.setAttribute("fill", dot);
      pattern.appendChild(circle);
    }
  } else {
    const rule = colorOf(sheet, kind === "graph" ? "--paper-rule-bold" : "--paper-rule", "#dfe3e8");
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", kind === "lined" ? `M0 ${tile - hair / 2}H${tile}` : `M${tile - hair / 2} 0V${tile}M0 ${tile - hair / 2}H${tile}`);
    path.setAttribute("stroke", rule);
    path.setAttribute("stroke-width", String(hair));
    path.setAttribute("fill", "none");
    pattern.appendChild(path);
  }
  const defs = document.createElementNS(SVG, "defs");
  defs.appendChild(pattern);
  const fill = document.createElementNS(SVG, "rect");
  fill.setAttribute("x", "0");
  fill.setAttribute("y", "0");
  fill.setAttribute("width", String(width));
  fill.setAttribute("height", String(height));
  fill.setAttribute("fill", "url(#export-paper)");
  return [defs, fill];
}

/* The page as an SVG string, `pad` page units around it, the paper and its pattern behind it with `withPaper` (the export's Background). */
export async function exportBoardPage(options: { sheet: HTMLElement; surface: SVGSVGElement; width: number; height: number; pad: number; withPaper: boolean; signal: AbortSignal }): Promise<{ image: string; width: number; height: number }> {
  const { sheet, surface, width, height, pad, withPaper, signal } = options;
  const clone = surface.cloneNode(true) as SVGSVGElement;
  const families = new Set<string>();
  inlineStyles(surface, clone, families);
  clone.querySelectorAll("[data-handle-control], [data-board-overlay]").forEach((node) => node.remove());
  /* Pictures are embedded, since an SVG drawn as an image loads nothing. */
  await Promise.all(
    Array.from(clone.querySelectorAll("image")).map(async (image) => {
      const href = image.getAttribute("href") ?? image.getAttributeNS("http://www.w3.org/1999/xlink", "href");
      if (!href || href.startsWith("data:")) return;
      const data = await dataUrl(href, signal);
      if (data) image.setAttribute("href", data);
      else image.remove();
    }),
  );
  const fonts = await embeddedFonts(families, signal);
  const total = { width: width + pad * 2, height: height + pad * 2 };
  clone.setAttribute("xmlns", SVG);
  clone.setAttribute("viewBox", `${-pad} ${-pad} ${total.width} ${total.height}`);
  clone.setAttribute("width", String(total.width));
  clone.setAttribute("height", String(total.height));
  clone.removeAttribute("class");
  clone.removeAttribute("style");
  const first = clone.firstChild;
  if (fonts) {
    const style = document.createElementNS(SVG, "style");
    style.textContent = fonts;
    clone.insertBefore(style, first);
  }
  if (withPaper) {
    const paper = document.createElementNS(SVG, "rect");
    paper.setAttribute("x", String(-pad));
    paper.setAttribute("y", String(-pad));
    paper.setAttribute("width", String(total.width));
    paper.setAttribute("height", String(total.height));
    /* The board is drawn on its paper color in every theme, so its picture is too. */
    paper.setAttribute("fill", literalColor(getComputedStyle(sheet).backgroundColor || "#ffffff"));
    clone.insertBefore(paper, first);
    for (const node of paperPattern(sheet, width, height)) clone.insertBefore(node, first);
  }
  return { image: new XMLSerializer().serializeToString(clone), ...total };
}
