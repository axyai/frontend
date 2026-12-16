import { createElement, forwardRef } from "react";
import { BellOffIcon, BookOpenTextIcon, BookmarkCheck01Icon, Cards01Icon, GitMergeIcon, MessageSquareTextIcon, ScaleIcon } from "@hugeicons/core-free-icons";
import type { IconComponent, IconProps } from "@razzui/ui/icons";
import { cn } from "@razzui/ui/lib/utils";

/* The glyphs Axya draws that @razzui/ui/icons does not name: muted notifications, the docs, a saved paper, flashcards, fusion, a highlighted passage's note, and the judge's scale. They are the same Hugeicons Stroke Rounded drawings (MIT) and are built exactly as the kit builds its own icons (an `<svg>` whose strokes take `currentColor`, `size` 24 and `strokeWidth` 1.5 by default, decorative unless named), so they sit in a row of kit icons without a seam. */

type IconNode = readonly (readonly [string, { readonly [key: string]: string | number }])[];

/* An element keeps its own fill when it is solid; its stroke and weight come from the root, so the whole glyph answers to one value. */
function childrenOf(node: IconNode) {
  return node.map(([tag, attributes], index) => {
    const { key, stroke, strokeWidth, fill, ...rest } = attributes;
    const own: Record<string, string | number> = { ...rest, key: String(key ?? index) };
    if (!stroke) own.stroke = "none";
    else if (strokeWidth && Number(strokeWidth) !== 1.5) own.strokeWidth = strokeWidth;
    if (fill && fill !== "none") own.fill = fill;
    return createElement(tag, own);
  });
}

function icon(name: string, node: IconNode): IconComponent {
  const children = childrenOf(node);
  const Glyph = forwardRef<SVGSVGElement, IconProps>(function Glyph({ size = 24, strokeWidth = 1.5, absoluteStrokeWidth, className, children: extra, ...props }, ref) {
    void absoluteStrokeWidth;
    return createElement(
      "svg",
      {
        ref,
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": props["aria-label"] || props["aria-labelledby"] ? undefined : true,
        ...props,
        className: cn("icon", className),
        "data-icon": name,
      },
      ...children,
      extra,
    );
  });
  Glyph.displayName = name;
  return Glyph;
}

export const BellOff = /* @__PURE__ */ icon("BellOff", BellOffIcon);
export const BookOpenText = /* @__PURE__ */ icon("BookOpenText", BookOpenTextIcon);
export const BookmarkCheck = /* @__PURE__ */ icon("BookmarkCheck", BookmarkCheck01Icon);
/* Flashcards: the Cards page and the `cards` answer artifact. */
export const Flashcards = /* @__PURE__ */ icon("Flashcards", Cards01Icon);
export const GitMerge = /* @__PURE__ */ icon("GitMerge", GitMergeIcon);
export const MessageSquareText = /* @__PURE__ */ icon("MessageSquareText", MessageSquareTextIcon);
export const Scale = /* @__PURE__ */ icon("Scale", ScaleIcon);
