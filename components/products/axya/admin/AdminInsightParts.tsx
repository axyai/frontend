"use client";

import type { ReactNode } from "react";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Skeleton, emptyState } from "@/components/feedback/EmptyState";
import { Avatar } from "@razzui/ui/people/Avatar";
import type { PersonRef } from "@/lib/api/admin-insights";
import { cn } from "@razzui/ui/lib/utils";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";

/* The pieces the Billing and Operations pages share: a list of rows on the page ground divided by hairlines, its empty line, a person who links to their page, and the words for counts and durations. */

const listClass = "@container/rows m-0 flex list-none flex-col overflow-hidden rounded-(--radius-surface) border border-line p-0 [&>li+li]:border-t [&>li+li]:border-t-line";

/* A short list divided by hairlines. While loading it holds `skeletons` rows shaped like the content; with nothing in it, it says so in `empty`. */
export function RowList({ label, loading, empty, skeletons = 2, children }: { label: string; loading?: boolean; empty: ReactNode; skeletons?: number; children: ReactNode[] }) {
  if (loading)
    return (
      <ul aria-label={label} aria-busy="true" className={listClass}>
        {Array.from({ length: skeletons }, (_, index) => (
          <li key={index} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="size-7 rounded-full" />
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="ms-auto h-3.5 w-24" />
          </li>
        ))}
      </ul>
    );
  if (children.length === 0) return <p className={cn("muted m-0 px-4 py-5 type-small", emptyState)}>{empty}</p>;
  return (
    <ul aria-label={label} className={listClass}>
      {children}
    </ul>
  );
}

/* One row of a RowList, sized by the list's own width: in a wide list the person (or what the row is about), the details, and the end sit on one line; in a narrow one the person and the end share the first line and the details take the second. */
export function Row({ lead, children, end }: { lead: ReactNode; children?: ReactNode; end?: ReactNode }) {
  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 px-4 py-3 @min-[760px]/rows:grid-cols-[260px_minmax(0,1fr)_auto]">
      <div className="min-w-0">{lead}</div>
      {children ? (
        <div className="col-span-2 row-start-2 flex min-w-0 flex-col gap-0.5 @min-[760px]/rows:col-span-1 @min-[760px]/rows:col-start-2 @min-[760px]/rows:row-start-1">{children}</div>
      ) : (
        <div className="hidden @min-[760px]/rows:block" />
      )}
      {end ? <div className="col-start-2 row-start-1 flex items-center justify-end gap-x-3 type-small whitespace-nowrap @min-[760px]/rows:col-start-3">{end}</div> : null}
    </li>
  );
}

/* A person with their avatar, name, and address, linking to their page in the panel. */
export function PersonLink({ person, note }: { person: PersonRef; note?: ReactNode }) {
  const { href, go } = useAdmin();
  const to = `/people/${person.id}`;
  return (
    <a
      href={href(to)}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        go(to);
      }}
      className="group flex min-w-0 items-center gap-2.5 rounded-(--radius-inset)"
    >
      <Avatar name={person.full_name || person.username} src={person.avatar_url ?? undefined} size="sm" aria-hidden="true" role={undefined} />
      <span className="flex min-w-0 flex-col leading-tight">
        <Clamp className="type-small font-medium underline decoration-transparent underline-offset-[3px] transition-[text-decoration-color] duration-(--motion-control-duration) group-hover:decoration-current">
          {person.full_name || person.username}
        </Clamp>
        <Clamp className="muted type-tiny">{note ?? person.email}</Clamp>
      </span>
    </a>
  );
}

/* Figures without their notes until the answer is in, so a skeleton never sits over a sentence about zero. */
export const settled = <T extends { note?: ReactNode }>(items: T[], ready: boolean): T[] => (ready ? items : items.map((item) => ({ ...item, note: undefined })));

/* "1 paper", "3 papers". */
export const count = (n: number, one: string, other = `${one}s`) => `${new Intl.NumberFormat("en-US").format(n)} ${n === 1 ? one : other}`;

/* A duration in words, to the unit that matters: under a second, seconds, minutes, or hours. */
export function formatSeconds(seconds: number | null) {
  if (seconds === null) return "Not measured";
  if (seconds < 1) return "Under a second";
  if (seconds < 90) return `${Math.round(seconds)} s`;
  if (seconds < 90 * 60) return `${Math.round(seconds / 60)} min`;
  return `${Math.round((seconds / 3600) * 10) / 10} h`;
}

/* A date in the reader's words, without the time. */
export const formatDay = (value: string | Date, timeZone?: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: new Date(value).getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    timeZone,
  });

/* A sentence's first letter in capitals, for words stored in lower case. */
export const capital = (value: string) => (value ? value[0].toUpperCase() + value.slice(1).replace(/_/g, " ") : value);
