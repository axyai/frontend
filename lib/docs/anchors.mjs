// The id a docs heading gets, from its text. One module for both places that need it: next.config.ts runs `rehypeAnchors` on every page as it compiles, and scripts/sync-content.mjs runs it to list each page's headings for the contents beside the page and for the search, so the two always agree. Plain JavaScript with no imports, because the sync script runs under Node before anything is compiled.

/** A heading's text as an address fragment: lower case, letters and digits of any script kept, accents dropped, everything else one hyphen. */
export function anchorOf(text) {
  const slug = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

/** The text of a hast node as a reader sees it in the source: inline code and TeX keep their characters, markup is dropped. */
function textOf(node) {
  if (node.type === "text") return node.value;
  return Array.isArray(node.children) ? node.children.map(textOf).join("") : "";
}

/** A rehype plugin: every h2 and h3 gets an id from its text (a repeated one gets -2, -3, and so on), and `onHeadings`, when given, receives the list in reading order. It must run before rehype-katex, so a heading's mathematics is read as its TeX. */
export default function rehypeAnchors(options = {}) {
  return (tree) => {
    const seen = new Map();
    const headings = [];
    const visit = (node) => {
      if (node.type === "element" && (node.tagName === "h2" || node.tagName === "h3")) {
        const title = textOf(node).replace(/\s+/g, " ").trim();
        const base = anchorOf(title);
        const count = (seen.get(base) ?? 0) + 1;
        seen.set(base, count);
        const id = count === 1 ? base : `${base}-${count}`;
        node.properties = { ...node.properties, id };
        headings.push({ id, title, depth: node.tagName === "h2" ? 2 : 3 });
        return;
      }
      if (Array.isArray(node.children)) for (const child of node.children) visit(child);
    };
    visit(tree);
    if (typeof options.onHeadings === "function") options.onHeadings(headings);
  };
}
