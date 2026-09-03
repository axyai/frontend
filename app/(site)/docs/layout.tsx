import type { ReactNode } from "react";
import { DocsFrame } from "@/components/products/axya/site/DocsFrame";

/* Every page under /docs, the not-found page included, sits in the docs' frame: the guides' sidebar, the search, and the page's contents. */
export default function DocsLayout({ children }: { children: ReactNode }) {
  return <DocsFrame>{children}</DocsFrame>;
}
