"use client";

import { mergeRects, type HighlightRect } from "@/lib/axya/PdfAnnotations";

/* Finding a passage in a page's text layer, for a cited source or a quoted passage: the passage's text and the text layer's are compared ignoring every space, line break, and difference of case, with ligatures and curly quotes folded, since the server read the same page with pdf.js but joined its lines and spaces its own way. A passage that is not there whole is looked for by its opening, then its ending, then a stretch from its middle; with several matches, the one nearest the passage's place on the page (from its stored offsets) wins. */

const fold = (text: string) => text.normalize("NFKC").replace(/[‘’ʼ′]/g, "'").replace(/[“”″]/g, '"').replace(/[‐‑‒–—]/g, "-").replace(/­/g, "").toLowerCase();

type FlatText = { text: string; at: { node: Text; offset: number }[] };

/* The layer's characters without space, each with the text node and offset it came from. */
function flatten(layer: Element): FlatText {
  const at: FlatText["at"] = [];
  let text = "";
  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const value = node.nodeValue ?? "";
    for (let i = 0; i < value.length; i++) {
      const folded = fold(value[i]);
      for (const char of folded) {
        if (/\s/.test(char)) continue;
        text += char;
        at.push({ node, offset: i });
      }
    }
  }
  return { text, at };
}

const squash = (text: string) => fold(text).replace(/\s+/g, "");

/* Every place `needle` starts in `hay`. */
function occurrences(hay: string, needle: string): number[] {
  const out: number[] = [];
  if (!needle) return out;
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) out.push(i);
  return out;
}

/* The range of the passage in the layer, or null when no part of it can be found. `near` is where on the page it should start, from 0 to 1. */
export function findPassage(layer: Element, passage: string, near: number | null = null): { range: Range; whole: boolean } | null {
  const flat = flatten(layer);
  const target = squash(passage);
  if (!target || !flat.text) return null;
  const pick = (starts: number[]) => (near === null || starts.length < 2 ? starts[0] : starts.reduce((best, s) => (Math.abs(s / flat.text.length - near) < Math.abs(best / flat.text.length - near) ? s : best)));
  const build = (start: number, length: number, whole: boolean) => {
    const first = flat.at[start];
    const last = flat.at[Math.min(flat.at.length - 1, start + length - 1)];
    if (!first || !last) return null;
    const range = document.createRange();
    range.setStart(first.node, first.offset);
    range.setEnd(last.node, Math.min((last.node.nodeValue ?? "").length, last.offset + 1));
    return { range, whole };
  };
  const exact = occurrences(flat.text, target);
  if (exact.length) return build(pick(exact), target.length, true);
  /* The opening and the ending found in order give the whole passage even when something between them was joined differently. */
  const piece = Math.min(60, Math.floor(target.length / 2));
  if (piece >= 12) {
    const heads = occurrences(flat.text, target.slice(0, piece));
    const tails = occurrences(flat.text, target.slice(-piece));
    for (const head of near === null ? heads : [...heads].sort((a, b) => Math.abs(a / flat.text.length - near) - Math.abs(b / flat.text.length - near))) {
      const tail = tails.find((t) => t > head && t - head < target.length * 1.5);
      if (tail !== undefined) return build(head, tail + piece - head, true);
    }
    if (heads.length) return build(pick(heads), Math.min(target.length, flat.text.length - pick(heads)), false);
    if (tails.length) {
      const tail = pick(tails);
      const start = Math.max(0, tail + piece - target.length);
      return build(start, tail + piece - start, false);
    }
    const middle = target.slice(Math.floor(target.length / 2) - piece / 2, Math.floor(target.length / 2) + piece / 2);
    const mids = occurrences(flat.text, middle);
    if (mids.length) return build(pick(mids), middle.length, false);
  }
  return null;
}

/* A range's line boxes as percentages of the page, merged into bands. */
export function percentRects(page: HTMLElement, range: Range): HighlightRect[] {
  const box = page.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) return [];
  const rects = Array.from(range.getClientRects())
    .filter((rect) => rect.width > 0.5 && rect.height > 0.5 && rect.right > box.left && rect.left < box.right && rect.bottom > box.top && rect.top < box.bottom)
    .map((rect) => ({
      x: ((rect.left - box.left) / box.width) * 100,
      y: ((rect.top - box.top) / box.height) * 100,
      width: (rect.width / box.width) * 100,
      height: (rect.height / box.height) * 100,
    }));
  return mergeRects(rects);
}
