import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, FileText, PenLine } from "@razzui/ui/icons";
import { Breadcrumbs } from "@razzui/ui/navigation/Breadcrumbs";
import { docsProse } from "@/components/products/axya/site/DocsMdx";
import { docEditHref, docGroupOf, docHref, docMarkdownHref, docNeighbors, type DocPage } from "@/lib/docs/content";

/* One docs page around its MDX: where it sits (Docs, its group, the page), the page itself in the docs' type, then how to change it (its source on Forgejo, and the same page as Markdown), and the pages before and after it in the sidebar's order. Rendered on the server: everything here is a plain link. */

const quietLink = "inline-flex items-center gap-1.5 rounded-(--radius-inset) type-small text-muted-foreground no-underline transition-[color] duration-(--motion-control-duration) ease-(--motion-ease) hover:text-foreground [&>svg]:size-3.5";

const pagerLink = "group/pager flex min-w-0 flex-col gap-1.5 rounded-(--radius-card) border border-line px-4 py-3.5 no-underline transition-[border-color,background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:border-[color-mix(in_oklch,var(--foreground)_18%,var(--line))] hover:bg-surface-hover";

export function DocsPager({ slug }: { slug: string }) {
  const { previous, next } = docNeighbors(slug);
  if (!previous && !next) return null;
  return (
    <nav aria-label="Previous and next page" className="grid grid-cols-1 gap-3 @min-[560px]/docs:grid-cols-2">
      {previous ? (
        <Link href={docHref(previous.slug)} className={pagerLink}>
          <span className="flex items-center gap-1 type-tiny text-muted-foreground">
            <ArrowLeft className="size-3.5 transition-transform duration-(--motion-control-duration) ease-(--motion-ease) group-hover/pager:-translate-x-0.5 rtl:-scale-x-100" aria-hidden="true" />
            Previous
          </span>
          <span className="truncate type-base font-medium text-foreground">{previous.title}</span>
        </Link>
      ) : (
        <span aria-hidden="true" className="hidden @min-[560px]/docs:block" />
      )}
      {next && (
        <Link href={docHref(next.slug)} className={`${pagerLink} items-end text-end`}>
          <span className="flex items-center gap-1 type-tiny text-muted-foreground">
            Next
            <ArrowRight className="size-3.5 transition-transform duration-(--motion-control-duration) ease-(--motion-ease) group-hover/pager:translate-x-0.5 rtl:-scale-x-100" aria-hidden="true" />
          </span>
          <span className="max-w-full truncate type-base font-medium text-foreground">{next.title}</span>
        </Link>
      )}
    </nav>
  );
}

export function DocsArticle({ page, children }: { page: DocPage; children: ReactNode }) {
  const group = docGroupOf(page.slug);
  return (
    <article className="mx-auto w-full max-w-170 @min-[720px]/docs:mx-0">
      <Breadcrumbs className="-ms-1 mb-5" items={[{ label: "Docs", href: docHref("") }, ...(group ? [{ label: group }] : []), { label: page.title }]} />
      <div className={docsProse}>{children}</div>
      <footer className="mt-16 flex flex-col gap-6 border-t border-line pt-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href={docEditHref(page.slug)} target="_blank" rel="noreferrer" className={quietLink}>
            <PenLine aria-hidden="true" />
            Edit this page
          </a>
          {/* A text file, not a page of the site, so it opens on its own rather than through the router. */}
          <a href={docMarkdownHref(page.slug)} target="_blank" rel="noreferrer" className={quietLink}>
            <FileText aria-hidden="true" />
            View as Markdown
          </a>
        </div>
        <DocsPager slug={page.slug} />
      </footer>
    </article>
  );
}
