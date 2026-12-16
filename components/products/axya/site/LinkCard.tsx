"use client";

import type { ReactNode } from "react";
import { cn } from "@razzui/ui/lib/utils";

/* Ways to reach something, as plain rows under hairlines: each row is the link, with what it is for at the start and its address at the end. A real brand's mark may lead a row; nothing else does. */
export function LinkRows({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <ul aria-label={label} className={cn("m-0 flex list-none flex-col border-b border-line p-0", className)}>
      {children}
    </ul>
  );
}

export function LinkRow({ href, mark, title, detail, external = false }: { href: string; mark?: ReactNode; title: string; detail: string; external?: boolean }) {
  return (
    <li className="border-t border-line">
      <a href={href} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className="group/row flex min-w-0 flex-wrap items-baseline gap-x-6 gap-y-1 rounded-(--radius-inset) py-4 text-foreground no-underline">
        <span className="flex min-w-0 flex-1 items-center gap-2.5 type-base font-medium [&>svg]:size-[18px] [&>svg]:shrink-0">
          {mark}
          {title}
          {external && <span className="sr-only"> (opens in a new tab)</span>}
        </span>
        <span className="min-w-0 truncate type-base text-muted-foreground underline-offset-4 group-hover/row:text-foreground group-hover/row:underline">{detail}</span>
      </a>
    </li>
  );
}
