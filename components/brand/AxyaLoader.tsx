"use client";

import { MarkLoader, buildMark, type MarkLoaderProps } from "@razzui/ui/feedback/MarkLoader";

/* Axya's mark in motion (the kit's MarkLoader): one continuous range lit along the mark's stroke. The mark (public/logos/axya-mark.svg, 800 by 800) is a "V" (the bar down the left, turning at the bottom into the long diagonal up to the top right) crossed by a "\" in two pieces; the path is the "V", down the bar, round the corner, and up the diagonal, and as it is open the range bounces: it runs to the end, its head stops while its tail catches up, and it grows out again the other way, easing into each end. The range is clipped to the "V"'s own polygons, so its edges, the bar's slanted top, the corner, and the diagonal's end are the logo's and it never spills into the "\"; the track is the whole mark, the "\" too. Every parameter is MarkLoader's. */

/* The logo's polygons, flipped so y runs up. */
const flip = (poly: number[]) => poly.map((v, i) => (i % 2 ? 800 - v : v));
const outline = [
  [0, 117.16, 200, 317.16, 200, 800, 0, 800],
  [800, 0, 800, 282.84, 682.85, 400, 541.42, 541.42, 282.85, 800, 0, 800, 400, 400, 541.42, 258.58, 600, 200, 800, 0],
  [482.85, 200, 341.43, 341.42, 0, 0, 282.85, 0],
  [800, 517.15, 800, 800, 600, 600, 741.42, 458.57],
].map(flip);

/* The "V"'s center line (in the logo's coordinates, y down): the bar's center x = 100 from above its slanted top, round a fillet where it meets the diagonal's center line y = 941.4 - x (their corner, (100, 841.4), lies just below the mark), and up that line past the top right corner. */
/* The strokes are 200 wide; the band is drawn a hair wider so its edges meet the outline's without a seam, and no wider, or by the bar it spills into the diagonal's polygon beside it. */
const WIDTH = 204;
const corner = { x: 100, y: 841.4 };
/* The fillet's tangent length: a 135° turn of radius r needs r·tan(67.5°), and r must be at least half the stroke's width or the strip folds over itself at the inside of the turn (bright slivers beside the bar); the outline keeps the corner's own shape. */
const reach = Math.ceil((WIDTH / 2 + 8) * Math.tan((67.5 * Math.PI) / 180));
const before = { x: corner.x, y: corner.y - reach };
const after = { x: corner.x + reach / Math.SQRT2, y: corner.y - reach / Math.SQRT2 };
const fillet = Array.from({ length: 33 }, (_, i) => {
  const t = i / 32;
  const a = (1 - t) * (1 - t);
  const b = 2 * (1 - t) * t;
  const c = t * t;
  return { x: a * before.x + b * corner.x + c * after.x, y: a * before.y + b * corner.y + c * after.y };
});
const path = [{ x: 100, y: 100 }, ...fillet, { x: 880, y: 61.4 }];

const axya = buildMark({
  points: path.map((p) => [p.x, 800 - p.y, WIDTH] as const),
  closed: false,
  box: { x0: 0, x1: 800, y0: 0, y1: 800 },
  outline,
  // the range runs in the "V" alone: the bar and the long diagonal
  clip: outline.slice(0, 2),
});

export function AxyaLoader(props: MarkLoaderProps) {
  return <MarkLoader mark={axya} motion="bounce" {...props} />;
}

/* The loader as the glyph the kit's Loader and loading page draw: it fills the box they give it, in the current color. */
export function AxyaGlyph() {
  return <AxyaLoader label={null} size="100%" speed={0.55} length={0.32} />;
}
