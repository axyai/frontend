import { llmsFullTxt } from "@/lib/docs/markdown";

/* /llms-full.txt: every docs page in full, as Markdown, for assistants that read the whole manual at once. */
export const dynamic = "force-static";

export function GET() {
  return new Response(llmsFullTxt(), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" } });
}
