import { llmsTxt } from "@/lib/docs/markdown";

/* /llms.txt (https://llmstxt.org): Axya in a few lines and its docs as Markdown, built from the same list as the docs' sidebar. */
export const dynamic = "force-static";

export function GET() {
  return new Response(llmsTxt(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" } });
}
