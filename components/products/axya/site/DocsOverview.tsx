import { ArrowRight } from "@thry/ui/icons";
import { docsProse } from "@/components/products/axya/site/DocsMdx";
import { siteConfig } from "@/config/site";
import { cn } from "@thry/ui/lib/utils";

/* /docs: what Axya is in two sentences, then every group of the sidebar as a column of its pages' cards (title and description, the whole card the link), in the sidebar's order. With no pages (the docs repository could not be reached when the site was built) it says so plainly and offers a way to ask instead. */

const card = "group/card flex h-full min-w-0 flex-col gap-1.5 rounded-(--radius-card) border border-line bg-(--site-fill) px-5 py-4 no-underline transition-[border-color,background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:border-[color-mix(in_oklch,var(--foreground)_18%,var(--line))] hover:bg-surface-hover";

export function DocsOverview() {
  return (
    <article className="@container/overview">
      <div className={cn(docsProse, "max-w-170")}>
        <h1 className="m-0 text-[clamp(32px,4cqi,42px)] leading-[1.12] font-[650] tracking-[-0.025em] text-balance text-foreground">Documentation</h1>
        <p className="m-0">How to use Axya, from your first question to a project you share.</p>
      </div>

    </article>
  );
}
