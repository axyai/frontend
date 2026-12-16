"use client";

import { TabStrip, tabItems } from "@razzui/ui/navigation/Tabs";
import { useState, type ReactNode } from "react";
import { Check, CircleAlert, Minus } from "@razzui/ui/icons";
import { DescriptionList } from "@razzui/ui/data-display/DescriptionList";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Skeleton } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { adminApi, type AlertsStatus, type ConfigCheck } from "@/lib/api/admin";
import { configuredCookieDomain } from "@/lib/session-cookies";
import { cn } from "@razzui/ui/lib/utils";
import { ServiceHealth } from "@/components/products/axya/admin/AdminHealth";
import { AdminPage, AdminSection, formatBytes, formatDuration, useAdminRead } from "@/components/products/axya/admin/AdminParts";

const NEED: Record<ConfigCheck["need"], string> = { required: "Required", recommended: "Recommended", optional: "Optional" };

const DESTINATION: Record<NonNullable<AlertsStatus["destination"]>, string> = { slack: "Slack", discord: "Discord", webhook: "a webhook" };
const PHASE: Record<NonNullable<AlertsStatus["last"]>["phase"], string> = { alert: "Alert", reminder: "Reminder", resolved: "Resolved" };

/* The site's own settings, written into its build: whether it reports errors, and which hosts share a session. */
const SITE_REPORTS_ERRORS = !!process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
const SESSION_DOMAIN = configuredCookieDomain();

/* A value with a muted line under it, as the Monitoring rows read. */
function Explained({ children, note }: { children: ReactNode; note: ReactNode }) {
  return (
    <span className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2">{children}</span>
      <span className="muted">{note}</span>
    </span>
  );
}

/* One setting by name: whether it is set, how much it matters, and, when it is missing, what does not work. Never its value. */
function ConfigRow({ item }: { item: ConfigCheck }) {
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <span className={cn("mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full [&>svg]:size-3.5", item.set ? "bg-[color-mix(in_oklch,var(--success)_16%,transparent)] text-success" : item.problem ? "bg-[color-mix(in_oklch,var(--danger)_16%,transparent)] text-danger" : "bg-surface text-muted-foreground")} aria-hidden="true">
        {item.set ? <Check /> : item.problem ? <CircleAlert /> : <Minus />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <code className="[font-family:ui-monospace,monospace] text-[12.5px]">{item.name}</code>
          <span className="sr-only">{item.set ? "is set" : "is not set"}</span>
          {!item.set && <Badge tone={item.problem ? "failure" : item.need === "recommended" ? "warning" : "neutral"}>{NEED[item.need]}</Badge>}
        </span>
        {!item.set && <span className="muted type-small">{item.without}</span>}
      </span>
    </li>
  );
}

/* What the server knows about itself: its version, build, and uptime; whether every service it depends on answers; and its configuration as a checklist of names that are set or missing, never a value. Then where its metrics and the status page are, whether errors are reported and alerts sent (and the last one), and whether the site and this panel share a session. */
export function AdminSystem() {
  const read = useAdminRead((signal) => adminApi.system(signal));
  const [show, setShow] = useState<"missing" | "all">("missing");
  const data = read.data;
  if (read.state === "error" && !data)
    return (
      <AdminPage title="System">
        <LoadFailure what="the system's state" reason={read.error} onRetry={read.reload} />
      </AdminPage>
    );

  const config = data?.config ?? [];
  const problems = config.filter((item) => item.problem).length;
  const missing = config.filter((item) => !item.set);
  const shown = show === "missing" ? missing : config;
  const groups = [...new Set(shown.map((item) => item.group))];
  const alerts = data?.monitoring?.alerts ?? null;
  const reporting = data?.monitoring?.error_reporting ?? null;

  return (
    <AdminPage title="System" description="The running API, the services it depends on, and its configuration by name. No value of any setting leaves the server.">
      <AdminSection id="api" title="This server" source={data ? <>Read <RelativeTime value={new Date().toISOString()} />. Build details come from the hosting platform when it sets them.</> : undefined}>
        <DescriptionList
          columns={2}
          loading={!data}
          items={[
            { term: "Version", description: data?.api.version, mono: true },
            { term: "Environment", description: data ? <Badge tone={data.api.environment === "production" ? "success" : "warning"}>{data.api.environment[0].toUpperCase() + data.api.environment.slice(1)}</Badge> : null },
            { term: "Running for", description: data ? <>{formatDuration(data.api.uptime_seconds)}, since <RelativeTime value={data.api.started_at} absoluteAfterDays={0} /></> : null },
            { term: "Node", description: data?.api.node, mono: true },
            { term: "Memory", description: data ? `${formatBytes(data.api.memory.rss_bytes)} in all, ${formatBytes(data.api.memory.heap_used_bytes)} of ${formatBytes(data.api.memory.heap_total_bytes)} heap in use` : null },
            { term: "Commit", description: data?.build.commit ? `${data.build.commit}${data.build.branch ? ` on ${data.build.branch}` : ""}` : null, mono: true },
            { term: "Deployment", description: data?.build.deployment, mono: true },
          ]}
          emptyText="Not reported"
        />
      </AdminSection>

      <ServiceHealth title="Services" />

      <AdminSection
        id="config"
        title="Configuration"
        description={data ? (problems ? `${problems === 1 ? "One required setting is" : `${problems} required settings are`} missing, and ${missing.length - problems} others are not set.` : missing.length ? `Every required setting is set; ${missing.length} others are not.` : "Every setting is set.") : "Each setting by name, set or missing."}
        aside={<TabStrip label="Which settings" size="sm" value={show} onChange={setShow} items={tabItems([{ value: "missing", label: "Not set" }, { value: "all", label: "All" }] as const)} />}
        source="Checked by name only: the server reports whether each one has a value, never the value."
      >
        {!data ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <p className="muted m-0 type-small">Every setting has a value.</p>
        ) : (
          <div className="grid gap-6 @min-[900px]/content:grid-cols-2">
            {groups.map((group) => (
              <section key={group} aria-label={group} className="flex min-w-0 flex-col gap-2">
                <h3 className="muted m-0 type-small font-semibold">{group}</h3>
                <ul className="m-0 flex list-none flex-col overflow-hidden rounded-(--radius-surface) border border-line p-0 [&>li+li]:border-t [&>li+li]:border-t-line">
                  {shown.filter((item) => item.group === group).map((item) => (
                    <ConfigRow key={item.name} item={item} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </AdminSection>

      <AdminSection id="links" title="Monitoring">
        <DescriptionList
          columns={2}
          loading={!data}
          items={[
            {
              term: "Metrics",
              description: data ? (
                <span className="flex flex-col gap-1">
                  <code className="[font-family:ui-monospace,monospace] text-[12.5px]">{data.links.metrics}</code>
                  <span className="muted">{data.links.metrics_protected ? "Prometheus text, for a scraper that sends METRICS_TOKEN as a bearer token." : "METRICS_TOKEN is not set: the route is closed in production and open on other machines."}</span>
                </span>
              ) : null,
              copy: data?.links.metrics,
            },
            {
              term: "Status page",
              description: data ? (
                <a className="text-foreground underline underline-offset-[3px]" href={data.links.status} target="_blank" rel="noreferrer">
                  {data.links.status.replace(/^https:\/\//, "")}
                </a>
              ) : null,
            },
            {
              term: "Alerts",
              description: data ? (
                alerts?.configured ? (
                  <Explained
                    note={
                      <>
                        Every {alerts.every_minutes} minutes the server checks its services, failing reads, storage, Stripe, and mail, and posts what an operator must act on: once however many copies of the server run, again while it lasts, and an all-clear when it passes.
                        {alerts.checked_at ? (
                          <>
                            {" "}
                            Last checked <RelativeTime value={alerts.checked_at} />.
                          </>
                        ) : null}
                      </>
                    }
                  >
                    <Badge tone="success">On</Badge>
                    <span>Posted to {alerts.destination ? DESTINATION[alerts.destination] : "a webhook"}</span>
                  </Explained>
                ) : (
                  <Explained note="ALERT_WEBHOOK_URL is not set: nothing is posted when a service goes down, reads fail, or mail bounces. Only this panel shows it.">
                    <Badge tone="warning">Off</Badge>
                  </Explained>
                )
              ) : null,
            },
            {
              term: "Last alert",
              description: data ? (
                alerts?.last ? (
                  <Explained
                    note={
                      <>
                        <RelativeTime value={alerts.last.at} />
                        {alerts.last.delivered ? ", taken by the webhook." : `, but the webhook did not take it (${alerts.last.status ?? "no answer"}); it is tried again at the next check.`}
                      </>
                    }
                  >
                    <Badge tone={alerts.last.phase === "resolved" ? "success" : alerts.last.delivered ? "warning" : "failure"}>{PHASE[alerts.last.phase]}</Badge>
                    <span>{alerts.last.subject}</span>
                  </Explained>
                ) : (
                  <span className="muted">{alerts?.configured ? "None sent yet." : "None: alerts are off."}</span>
                )
              ) : null,
            },
            {
              term: "Open now",
              description: data ? (
                alerts?.open.length ? (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {alerts.open.map((item) => (
                      <li key={item.kind} className="flex flex-col gap-0.5">
                        <span className="flex flex-wrap items-center gap-2">
                          <Badge tone="failure">Open</Badge>
                          <span>{item.summary ? `${item.subject} ${item.summary}` : item.subject}</span>
                        </span>
                        {item.since ? (
                          <span className="muted">
                            Since <RelativeTime value={item.since} />
                            {item.last_sent_at ? (
                              <>
                                , last posted <RelativeTime value={item.last_sent_at} />
                              </>
                            ) : null}
                            .
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted">Nothing.</span>
                )
              ) : null,
            },
            {
              term: "Error reporting",
              description: data ? (
                <Explained
                  note={
                    reporting?.configured || SITE_REPORTS_ERRORS
                      ? `Failures are reported to Sentry with the error, its stack, the route, and an anonymous request id; never a body, a cookie, a header, a query string, or who asked.${reporting && reporting.traces_sample_rate > 0 ? ` ${Math.round(reporting.traces_sample_rate * 1000) / 10}% of API requests are traced.` : ""}`
                      : "SENTRY_DSN (API) and NEXT_PUBLIC_SENTRY_DSN (site) are not set: errors are only in the servers' logs."
                  }
                >
                  <Badge tone={reporting?.configured ? "success" : "neutral"}>API {reporting?.configured ? "on" : "off"}</Badge>
                  <Badge tone={SITE_REPORTS_ERRORS ? "success" : "neutral"}>Site {SITE_REPORTS_ERRORS ? "on" : "off"}</Badge>
                </Explained>
              ) : null,
            },
            {
              term: "Sessions",
              description: (
                <Explained note={SESSION_DOMAIN ? `One sign-in covers the site and this panel: the session cookies are written for ${SESSION_DOMAIN.slice(1)} and every host under it, and signing out clears them everywhere.` : "Each host keeps its own session, so this panel is signed in to separately from the site. Set NEXT_PUBLIC_SESSION_COOKIE_DOMAIN to share one."}>
                  <Badge tone={SESSION_DOMAIN ? "success" : "neutral"}>{SESSION_DOMAIN ? "Shared" : "This host only"}</Badge>
                  {SESSION_DOMAIN ? <code className="[font-family:ui-monospace,monospace] text-[12.5px]">{SESSION_DOMAIN}</code> : null}
                </Explained>
              ),
            },
          ]}
        />
      </AdminSection>
    </AdminPage>
  );
}
