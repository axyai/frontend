import type { ReactNode } from "react";
import { cn } from "@razzui/ui/lib/utils";

/* The frame and header every Axya list page shares (Chats, Projects, Papers, Trash), so they read as one family: one width for the column, the title with one muted line under it that says what the title does not, and a quiet count at the end of the header's row. The page's primary action lives in the shell's top bar, not here. */

/* The column every list page sits in: 1120px of content, centered in the content area, with more room at the sides once there is space for it. */
/* Every page's column, list or not (Chats and a chat, Projects and a project): one width and one gutter, so moving between a list and what it lists never changes where the page's edges are. */
export const pageWidth = "max-w-280 px-4 @min-[720px]/content:px-8";
export const listPageFrame = `relative mx-auto w-full ${pageWidth} py-8`;

export function ListPageHeader({
  title,
  description,
  count,
  leading,
  className,
}: {
  title: ReactNode;
  /* One line that adds to the title; never a restatement of it. */
  description?: ReactNode;
  /* The count line at the row's end, such as "37 of 48 · 11 archived". */
  count?: ReactNode;
  /* A control before the title, such as the button that opens a drawer on a narrow page. */
  leading?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}>
      <div className="flex min-w-0 items-start gap-2">
        {leading}
        <div className="min-w-0">
          <h1 className="page-title">{title}</h1>
          {description && <p className="muted mt-1 type-small">{description}</p>}
        </div>
      </div>
      {count !== undefined && count !== null && count !== false && <span className="muted type-tiny tabular-nums">{count}</span>}
    </header>
  );
}
