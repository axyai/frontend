"use client";

import type { ReactNode } from "react";
import { RotateCw, WifiOff } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { EmptyState } from "@/components/feedback/EmptyState";
import { failureSentence } from "@razzui/ui/lib/failure";
import { cn } from "@razzui/ui/lib/utils";

/* Axya keeps the kit's failure state with one change: it stands on Axya's empty state (components/feedback/EmptyState.tsx, the field of drifting ASCII behind the words), so a page that could not load reads like Axya's empty pages. */
/* What a page, a list, or a panel shows in place of content it could not load: the one failure state of the kit, so every product says it the same way. The title is "Could not load" and the thing, in the host's words (`what`: "the roadmap", "your chats"); under it the request's own sentence, or packages/ui/src/lib/failure.ts's when the request brought none or a browser's string; then Retry. Three sizes: `page` fills a content area, `panel` sits in a card or a narrow column, and `row` is one line for a sidebar or a strip, where the sentence moves to the title's place and the action is a quiet button. A host whose page still has content to show uses an Alert with the same title and Retry instead. */

export type LoadFailureProps = {
  /* The thing that did not load, as it reads after "Could not load": "the roadmap", "your chats", "problems". */
  what?: string;
  /* The whole title, for a failure that is not a load: "Could not search your chats". */
  title?: string;
  /* What the request rejected with: an Error, its message, or nothing. */
  reason?: unknown;
  onRetry?: () => void;
  size?: "page" | "panel" | "row";
  /* Replaces Retry, for a failure another action answers (Sign in, Go back). */
  action?: ReactNode;
  /* A row in a narrow rail: the title alone on one line, with the request's sentence as its tooltip, so nothing wraps. */
  brief?: boolean;
  className?: string;
};

export function LoadFailure({ what = "this page", title: titleProp, reason, onRetry, size = "page", action, brief = false, className }: LoadFailureProps) {
  const title = titleProp ?? `Could not load ${what}`;
  const sentence = failureSentence(reason);
  if (size === "row")
    return (
      <div role="status" className={cn("flex min-w-0 items-center gap-2.5 rounded-(--radius) bg-surface px-3 py-2", brief && "bg-transparent px-1 py-0", className)}>
        {!brief && <WifiOff className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
        <p className={cn("m-0 min-w-0 flex-1 type-small", brief && "truncate text-muted-foreground")} title={brief ? sentence : undefined}>
          {brief ? (
            title
          ) : (
            <>
              <span className="font-medium">{title}.</span> <span className="muted">{sentence}</span>
            </>
          )}
        </p>
        {action ??
          (onRetry && (
            <Button variant="quiet" onClick={onRetry}>
              Retry
            </Button>
          ))}
      </div>
    );
  return (
    <EmptyState
      className={cn(size === "panel" ? "px-4 py-8 [&_h2]:text-[15px]" : "py-12", className)}
      icon={<WifiOff />}
      title={title}
      description={sentence}
      action={
        action ??
        (onRetry && (
          <Button onClick={onRetry}>
            <RotateCw />
            Retry
          </Button>
        ))
      }
    />
  );
}
