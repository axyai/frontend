/* The docs as the site knows them: the groups, pages, and headings that scripts/sync-content.mjs read from the docs repository's nav.json and pages and wrote to content/docs.json. The sidebar, the search, the contents beside a page, the pager, the overview, the sitemap, and the Markdown copies all read this one list, so none of them can name a page the others lack. Nothing about the docs' contents is written here. Safe in the browser: it reads no files. */

import manifest from "@/content/docs.json";
import { siteConfig } from "@/config/site";
import { DOCS_URL } from "@/lib/site-urls";

export type DocHeading = { id: string; title: string; depth: 2 | 3 };

export type DocPage = {
  /* The path after /docs/; the overview's is empty. */
  slug: string;
  title: string;
  /* One line, for the overview's cards and the search. */
  description: string;
  /* One or two sentences for search engines, link previews, and llms.txt; pages without one use the description. */
  summary?: string;
  /* Search terms that are not in the title. */
  keywords?: string[];
  /* The page's h2 and h3, with the ids the build gives them. */
  headings?: DocHeading[];
  /* The overview, which the site draws itself. */
  builtIn?: boolean;
};

export type DocGroup = { title: string; items: DocPage[] };

export const docGroups: DocGroup[] = (manifest as { groups: DocGroup[] }).groups;

/* Every page in sidebar order, the overview included: the order of the pager. */
export const docPages: DocPage[] = docGroups.flatMap((group) => group.items);

/* Only the pages written in the docs repository. */
export const writtenDocPages: DocPage[] = docPages.filter((page) => !page.builtIn);

export function docHref(slug: string) {
  return slug ? `/docs/${slug}` : "/docs";
}

/* A page's one public address, for canonical links, shared links, and the sitemap: on the docs host (https://docs.<domain>/chats) once a domain is set. Links inside the site keep docHref; the proxy sends /docs/... to the docs host. */
export function docUrl(slug: string) {
  return slug ? `${DOCS_URL}/${slug}` : DOCS_URL;
}

/* The Markdown copy of a page, for AI assistants: the page's own address with .md (next.config.ts rewrites it to app/md). */
export function docMarkdownHref(slug: string) {
  return `/docs/${slug}.md`;
}

export function docBySlug(slug: string): DocPage | undefined {
  return docPages.find((page) => page.slug === slug);
}

export function docGroupOf(slug: string): string | undefined {
  return docGroups.find((group) => group.items.some((page) => page.slug === slug))?.title;
}

export function docNeighbors(slug: string): { previous?: DocPage; next?: DocPage } {
  const index = docPages.findIndex((page) => page.slug === slug);
  if (index < 0) return {};
  return { previous: docPages[index - 1], next: docPages[index + 1] };
}

/* The address of a page path, for the slug a pathname names. */
export function docSlugOf(pathname: string) {
  return pathname.replace(/^\/docs\/?/, "").replace(/\/+$/, "");
}

/* Where a page is edited: its file in the docs repository on Axya's Forgejo, on the branch the site is built from. */
export function docEditHref(slug: string) {
  const branch = process.env.DOCS_REF || "main";
  return `${siteConfig.links.source}/docs/_edit/${encodeURIComponent(branch)}/pages/${slug}.mdx`;
}
