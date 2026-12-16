import Link from "next/link";
import { ArrowRight, BookOpen } from "@razzui/ui/icons";
import { EmptyState } from "@/components/feedback/EmptyState";
import { DocsPager } from "@/components/products/axya/site/DocsArticle";
import { docsProse } from "@/components/products/axya/site/DocsMdx";
import { SiteAction } from "@/components/site/Site";
import { siteConfig } from "@/config/site";
import { axyaPages } from "@/lib/axya/Site";
import { docGroups, docHref } from "@/lib/docs/content";
import { cn } from "@razzui/ui/lib/utils";

/* /docs: what Axya is in two sentences, then every group of the sidebar as a column of its pages' cards (title and description, the whole card the link), in the sidebar's order. With no pages (the docs repository could not be reached when the site was built) it says so plainly and offers a way to ask instead. */

const card = "group/card flex h-full min-w-0 flex-col gap-1.5 rounded-(--radius-card) border border-line bg-(--site-fill) px-5 py-4 no-underline transition-[border-color,background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:border-[color-mix(in_oklch,var(--foreground)_18%,var(--line))] hover:bg-surface-hover";

export function DocsOverview() {
  const groups = docGroups.map((group) => ({ title: group.title, pages: group.items.filter((page) => !page.builtIn) })).filter((group) => group.pages.length > 0);
  return (
    <article className="@container/overview">
      <div className={cn(docsProse, "max-w-170")}>
        <h1 className="m-0 text-[clamp(32px,4cqi,42px)] leading-[1.12] font-[650] tracking-[-0.025em] text-balance text-foreground">Documentation</h1>
        <p className="m-0">How to use Axya, from your first question to a project you share.</p>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          className="mt-12"
          icon={<BookOpen />}
          title="The guides did not load"
          description="Write to us and we answer your question directly."
          action={
            <SiteAction variant="raised" href={axyaPages.contact.path}>
              Contact us
            </SiteAction>
          }
        />
      ) : (
        <div className="mt-12 flex flex-col gap-10">
          {groups.map((group, index) => (
            <section key={group.title} aria-labelledby={`docs-group-${index}`} className="flex min-w-0 flex-col gap-2">
              <h2 id={`docs-group-${index}`} className="m-0 type-small font-semibold text-muted-foreground">
                {group.title}
              </h2>
              <ul className="m-0 flex list-none flex-col divide-y divide-line border-y border-line p-0">
                {group.pages.map((page) => (
                  <li key={page.slug} className="min-w-0">
                    <Link href={docHref(page.slug)} className="grid grid-cols-1 gap-x-8 gap-y-0.5 py-3 no-underline @min-[640px]/overview:grid-cols-[minmax(0,260px)_minmax(0,1fr)] [&:hover>span:first-child]:underline">
                      <span className="type-base font-semibold text-foreground underline-offset-4">{page.title}</span>
                      <span className="type-base text-muted-foreground">{page.description}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="m-0 border-t border-line pt-6 type-small text-muted-foreground">
            Every guide is also plain Markdown: add <code className="rounded-(--radius-inset) bg-surface px-[5px] py-px font-mono text-[0.9em]">.md</code> to its address, or read them all in one file at{" "}
            <a href="/llms-full.txt" target="_blank" rel="noreferrer" className="rounded-(--radius-inset) font-medium text-foreground underline decoration-[color-mix(in_oklch,var(--foreground)_30%,transparent)] underline-offset-3 hover:decoration-current">
              /llms-full.txt
            </a>
            .
          </p>
          <DocsPager slug="" />
        </div>
      )}
    </article>
  );
}
