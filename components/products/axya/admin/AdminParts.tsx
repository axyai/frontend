"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight } from "@razzui/ui/icons";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Skeleton } from "@/components/feedback/EmptyState";
import { ApiError } from "@/lib/api/http";
import { cn } from "@razzui/ui/lib/utils";
import { useAdmin } from "@/components/products/axya/admin/AdminContext";

/* The pieces every page of the operators' panel shares: reading one route with every state (loading after a short delay, refreshing over the old answer, error with Retry), the page's frame and heading, a section with its source, and the number formats. */

export type Read<T> = {
  state: "loading" | "refreshing" | "ready" | "error";
  data: T | null;
  error: unknown;
  reload: () => void;
};

/* Reads `load` when the page opens and whenever `key` changes; a newer read cancels an older one, and a refresh keeps the last answer on screen. */
export function useAdminRead<T>(load: (signal: AbortSignal) => Promise<T>, key: string = ""): Read<T> {
  const [state, setState] = useState<Read<T>["state"]>("loading");
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const loader = useRef(load);
  const had = useRef(false);
  /* The newest loader, kept for the read below without making it a dependency: a page passes a new function on every render. */
  useEffect(() => {
    loader.current = load;
  });
  useEffect(() => {
    const controller = new AbortController();
    setState(had.current ? "refreshing" : "loading");
    loader
      .current(controller.signal)
      .then((answer) => {
        if (controller.signal.aborted) return;
        had.current = true;
        setData(answer);
        setError(null);
        setState("ready");
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted || (reason instanceof DOMException && reason.name === "AbortError")) return;
        setError(reason);
        setState("error");
      });
    return () => controller.abort();
  }, [key, tick]);
  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { state, data, error, reload };
}

/* The page's column: a heading, a sentence about what the page holds, its actions, and the content, in one scrolling region. */
export function AdminPage({ title, description, actions, before, children }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; before?: ReactNode; children: ReactNode }) {
  return (
    <ScrollFade className="h-full" surface="background">
      <div className="mx-auto w-full max-w-(--page-width) px-4 pt-7 pb-16 @min-[640px]/content:px-8 @min-[640px]/content:pt-9">
        {before && <div className="mb-4">{before}</div>}
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 max-w-[640px] flex-col gap-1.5">
            <h1 className="page-title">{title}</h1>
            {description && <p className="muted m-0 type-base leading-relaxed">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        <div className="mt-8 flex flex-col gap-10">{children}</div>
      </div>
    </ScrollFade>
  );
}

/* A titled part of a page. `source` says where its numbers come from, so every figure can be traced. */
export function AdminSection({ title, description, aside, source, children, className, id }: { title: ReactNode; description?: ReactNode; aside?: ReactNode; source?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-4", className)} aria-labelledby={id ? `${id}-title` : undefined}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={id ? `${id}-title` : undefined} className="m-0 type-large font-semibold">
            {title}
          </h2>
          {description && <p className="muted m-0 type-small">{description}</p>}
        </div>
        {aside && <div className="flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      {children}
      {source && <p className="muted m-0 type-tiny">{source}</p>}
    </section>
  );
}

/* Figures side by side in one hairline grid. Each takes at least `min` pixels and the row shares what is left, so a short last row stretches instead of leaving a gap: the hairlines are each figure's own top and start borders, and the frame clips the ones on its outer edge. */
export function FigureGrid({ items, loading = false, min = 180, size = "large", label }: { items: { label: ReactNode; value: ReactNode; note?: ReactNode }[]; loading?: boolean; min?: number; size?: "large" | "medium"; label?: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-(--radius-surface) border border-line">
      <dl aria-label={label} className="-ms-px -mt-px m-0 flex flex-wrap">
        {items.map((item, index) => (
          <div key={index} className="flex min-w-0 flex-[1_1_var(--figure-min)] flex-col gap-1 border-s border-t border-line px-4 py-3.5 @min-[720px]/content:px-5" style={{ "--figure-min": `${min}px` } as CSSProperties}>
            <dt className="muted type-small">{item.label}</dt>
            <dd className={cn("m-0 font-semibold tabular-nums", size === "large" ? "text-[28px] leading-[1.1] tracking-[-0.02em]" : "type-large")}>{loading ? <Skeleton className={size === "large" ? "my-1 h-6 w-16" : "my-1 h-4 w-12"} /> : item.value}</dd>
            {item.note && <dd className="muted m-0 type-tiny">{item.note}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

/* A link to another page of the panel, written for the host it is on. */
export function AdminLink({ to, children, className }: { to: string; children: ReactNode; className?: string }) {
  const { href, go } = useAdmin();
  return (
    <a
      href={href(to)}
      className={cn("inline-flex items-center gap-1 text-foreground underline decoration-[color-mix(in_oklch,var(--foreground)_30%,transparent)] underline-offset-[3px] transition-[text-decoration-color] duration-(--motion-control-duration) hover:decoration-current rounded-(--radius-inset)", className)}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        go(to);
      }}
    >
      {children}
      <ArrowUpRight className="size-3 opacity-60" aria-hidden="true" />
    </a>
  );
}

const integer = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export const formatCount = (value: number) => integer.format(value);
export const formatCompact = (value: number) => (Math.abs(value) < 10_000 ? integer.format(value) : compact.format(value));

export function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const power = Math.min(units.length - 1, Math.floor(Math.log10(Math.abs(bytes)) / 3));
  const value = bytes / 1000 ** power;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: value < 10 && power > 0 ? 1 : 0 }).format(value)} ${units[power]}`;
}

export function formatMoney(amount: number | null, currency: string | null) {
  if (amount === null) return null;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: (currency || "usd").toUpperCase() }).format(amount);
  } catch {
    return `${amount} ${currency ?? ""}`.trim();
  }
}

export function formatDuration(seconds: number) {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days} d ${hours} h`;
  if (hours) return `${hours} h ${minutes} min`;
  return `${Math.max(minutes, 0)} min`;
}

const PLAN_NAMES: Record<string, string> = { free: "Free", pro: "Pro", max: "Max", ultra: "Ultra", enterprise: "Enterprise" };
export const planName = (plan: string | null | undefined) => (plan ? (PLAN_NAMES[plan] ?? plan.charAt(0).toUpperCase() + plan.slice(1)) : "Free");
/* Each plan keeps one hue on every page, so Pro reads the same in a badge, a bar, and a legend. */
export const PLAN_HUES = { free: "gray", pro: "blue", max: "purple", ultra: "amber", enterprise: "teal" } as const;
export const planHue = (plan: string) => (PLAN_HUES as Record<string, (typeof PLAN_HUES)[keyof typeof PLAN_HUES]>)[plan] ?? "indigo";

/* A refusal the server worded, or the request's own failure. */
export const reasonOf = (reason: unknown, fallback = "Something went wrong. Try again.") => (reason instanceof ApiError || reason instanceof Error ? reason.message || fallback : fallback);
