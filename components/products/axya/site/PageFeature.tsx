"use client";

import type { ReactNode } from "react";
import { useReveal } from "@/components/site/Site";
import { cn } from "@razzui/ui/lib/utils";

/* One idea of a page, shown with a working piece of the product: a title, a few sentences, and the piece on its stage. `layout` sets the rhythm a page varies: "start" puts the words beside the stage on its left, "end" on its right, and "wide" sets the words over a stage the width of the column. Beside a stage, the words hold still near the top while a tall stage scrolls past them. On a narrow page the words always come first. `heading` is the title's level, h2 for a page section and h3 inside one. */
export type PageFeatureLayout = "start" | "end" | "wide";

export function PageFeature({
  id,
  title,
  body,
  layout = "start",
  heading = "h3",
  stageClassName,
  children,
  className,
}: {
  id?: string;
  title: ReactNode;
  body: ReactNode;
  layout?: PageFeatureLayout;
  heading?: "h2" | "h3";
  stageClassName?: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useReveal<HTMLDivElement>();
  const Heading = heading;
  const titleId = id ? `${id}-title` : undefined;
  const words = (
    <div className={cn("flex min-w-0 flex-col gap-4", layout === "wide" ? "max-w-[720px]" : "@min-[960px]/site:max-w-[420px]")}>
      <Heading id={titleId} className={cn("m-0 site-heading-1", heading === "h3" && "text-[clamp(24px,2.6cqi,30px)]!")}>
        {title}
      </Heading>
      <div className="flex flex-col gap-3 text-(length:--site-body) leading-[1.65] text-muted-foreground text-pretty [&_p]:m-0">{body}</div>
    </div>
  );
  const stage = (
    <figure className="m-0 flex min-w-0 flex-col gap-3">
      <div className={cn("@container/stage relative flex min-h-[360px] min-w-0 items-center justify-center overflow-hidden rounded-(--radius-surface) border border-line bg-(--site-fill) p-[clamp(16px,3.5cqi,40px)]", stageClassName)}>{children}</div>
    </figure>
  );
  return (
    <div ref={ref} id={id} aria-labelledby={titleId} role={id ? "region" : undefined} className={cn("grid min-w-0 scroll-mt-6 grid-cols-1 items-start gap-x-16 gap-y-8", layout === "start" && "@min-[960px]/site:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]", layout === "end" && "@min-[960px]/site:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]", className)}>
      <div className={cn("min-w-0", layout !== "wide" && "@min-[960px]/site:sticky @min-[960px]/site:top-14 @min-[960px]/site:pt-6", layout === "end" && "@min-[960px]/site:order-2")}>{words}</div>
      <div className={cn("min-w-0", layout === "end" && "@min-[960px]/site:order-1")}>{stage}</div>
    </div>
  );
}
