"use client";

import { RotateCw } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Skeleton } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { StatusDot, type StatusTone } from "@razzui/ui/feedback/StatusDot";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { adminApi, type ServiceState } from "@/lib/api/admin";
import { cn } from "@razzui/ui/lib/utils";
import { AdminSection, useAdminRead } from "@/components/products/axya/admin/AdminParts";

const STATE: Record<ServiceState, { tone: StatusTone; label: string }> = {
  ok: { tone: "success", label: "Answering" },
  down: { tone: "failure", label: "Not answering" },
  unused: { tone: "neutral", label: "Not used" },
  unset: { tone: "warning", label: "Not set up" },
};

/* Every service the API depends on, as the server sees it right now: each asked from the server with a three-second deadline (never from this browser), with what was asked, how long it took, and why it failed. */
export function ServiceHealth({ title = "Service health", compact = false }: { title?: string; compact?: boolean }) {
  const read = useAdminRead((signal) => adminApi.health(signal));
  const services = read.data?.services ?? [];
  const down = services.filter((service) => service.state === "down").length;
  return (
    <AdminSection
      id="health"
      title={title}
      description={read.data ? (down ? `${down === 1 ? "One service is" : `${down} services are`} not answering.` : "Everything the API depends on is answering or not in use.") : "Each service is asked by the server, with a three-second deadline."}
      aside={
        <>
          {read.data && (
            <span className="muted type-tiny">
              Checked <RelativeTime value={read.data.checked_at} />
            </span>
          )}
          <Button variant="quiet" onClick={read.reload} disabled={read.state === "loading" || read.state === "refreshing"} aria-label="Check every service again">
            <RotateCw />
            Check again
          </Button>
        </>
      }
    >
      {read.state === "error" ? (
        <LoadFailure what="the service checks" reason={read.error} onRetry={read.reload} size="panel" />
      ) : (
        <ul className={cn("m-0 grid list-none gap-px overflow-hidden rounded-(--radius-surface) border border-line bg-line p-0 transition-opacity duration-(--motion-fade-duration)", !compact && "@min-[720px]/content:grid-cols-2", read.state === "refreshing" && "opacity-60")} aria-busy={read.state === "loading" || read.state === "refreshing"}>
          {read.state === "loading"
            ? Array.from({ length: 6 }, (_, index) => (
                <li key={index} className="flex flex-col gap-2 bg-background px-4 py-3.5">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-48" />
                </li>
              ))
            : services.map((service) => {
                const state = STATE[service.state];
                return (
                  <li key={service.id} className="flex min-w-0 items-start gap-3 bg-background px-4 py-3.5">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <div className="flex items-center justify-between gap-3">
                        <span className="type-base font-medium">{service.name}</span>
                        <StatusDot tone={state.tone} label={state.label} variant="pill" />
                      </div>
                      <Clamp className={cn("muted type-tiny", /:\/\/|SELECT/.test(service.target) && "[font-family:ui-monospace,monospace]")}>{service.target}</Clamp>
                      {service.detail && service.state !== "ok" && <p className="m-0 type-small text-muted-foreground">{service.detail}</p>}
                    </div>
                    {service.ms !== null && service.state === "ok" && <span className="muted shrink-0 pt-0.5 type-tiny tabular-nums">{service.ms} ms</span>}
                  </li>
                );
              })}
        </ul>
      )}
    </AdminSection>
  );
}
