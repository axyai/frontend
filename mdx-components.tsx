import type { MDXComponents } from "mdx/types";
import { docsMdxComponents } from "@/components/products/axya/site/DocsMdx";

/* Every MDX file the site compiles is drawn with these: today that is the docs pages in content/docs, copied from the docs repository by scripts/sync-content.mjs. */
export function useMDXComponents(components: MDXComponents): MDXComponents {
  return { ...docsMdxComponents, ...components };
}
