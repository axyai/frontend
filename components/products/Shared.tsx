"use client";

/* Axya's marks for the third-party brands it names: the model providers and the places files and papers come from. The products' own logos and marks are the kit's (@thry/ui/brand/ProductLogo). */
import { cn } from "@thry/ui/lib/utils";

/* The brands whose mark has a shared paint class in its own colors (app/globals.css). */
const PAINTED = new Set(["anthropic", "openai", "googlegemini", "mistralai", "deepseek", "github", "googledrive", "dropbox", "onedrive", "zotero"]);

/* A third-party mark from public/brands (Simple Icons and Wikimedia Commons SVGs, Lean's own square mark, and for LaTeX the TeX mark from Material Icon Theme, MIT, as TeXeR's file tree uses it, used as published), drawn through a mask so it takes the current color like every other glyph in a row, or with `paint` the brand's own colors where it has them. Decorative: the row's text names the brand. */
export function BrandMark({
  brand,
  paint = false,
  className,
}: {
  brand: string;
  paint?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn("block size-4 shrink-0 [mask-size:contain] [mask-position:center] [mask-repeat:no-repeat]", paint && PAINTED.has(brand) ? `brand-paint-${brand}` : "bg-current", className)}
      style={{
        maskImage: `url("/brands/${brand}.${brand === "lean" ? "png" : "svg"}")`,
      }}
    />
  );
}
