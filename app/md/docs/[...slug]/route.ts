import { docMarkdown } from "@/lib/docs/markdown";
import { docUrl, writtenDocPages } from "@/lib/docs/content";

/* A docs page as plain Markdown. Readers ask for it at the page's own address with .md appended (/docs/chats.md), which next.config.ts rewrites to here, or on the docs host its address with .md (/chats.md), which proxy.ts rewrites to here. Built once per deploy from the same MDX the page renders. */
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return writtenDocPages.map((page) => ({ slug: page.slug.split("/") }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const slug = (await params).slug.join("/");
  const text = docMarkdown(slug);
  if (text === null) return new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return new Response(text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      // The page on the site is the one to index and link to; this is the same text.
      Link: `<${docUrl(slug)}>; rel="canonical"`,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
