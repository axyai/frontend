import type { init } from "@sentry/nextjs";
import { scrubEvent, scrubSpan } from "./scrub";

/**
 * Error reporting for the site, to Sentry, off unless NEXT_PUBLIC_SENTRY_DSN is set (written into the build, as the browser needs it). The same rules as the API's (backend/src/common/monitoring): the SDK is told to collect nothing personal (no user, cookies, headers, bodies, query strings, local variables, or source lines), breadcrumbs and session replay are off, tracing is off unless NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE says otherwise, and every report is rebuilt from an allowlist (scrub.ts) before it is sent. The operators' panel records nothing beyond that either.
 */

type Options = NonNullable<Parameters<typeof init>[0]>;

/** The SDK integrations that gather what a report must not carry: clicks, console lines, and requests (breadcrumbs), the page's address and the browser's headers, sessions, replays, feedback, source lines, local variables, and the installed packages. */
const DROPPED_INTEGRATIONS = new Set(["Breadcrumbs", "HttpContext", "BrowserSession", "Replay", "ReplayCanvas", "Feedback", "RequestData", "ContextLines", "LocalVariables", "LocalVariablesAsync", "Console", "Modules"]);

/** NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE as a share between 0 and 1; anything else, or nothing, is 0 (no tracing). */
export function tracesSampleRate(value: string | undefined = process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE): number {
  const rate = Number((value ?? "").trim());
  return Number.isFinite(rate) && rate > 0 ? Math.min(rate, 1) : 0;
}

/** The options Sentry starts with in the browser, on the site's server, or at the edge, or null when it stays off (no DSN, or a test run). */
export function sentryOptions(where: "browser" | "server" | "edge", dsn: string | undefined = process.env.NEXT_PUBLIC_SENTRY_DSN, rateSetting?: string): Options | null {
  const address = dsn?.trim();
  if (!address || process.env.NODE_ENV === "test") return null;
  const rate = tracesSampleRate(rateSetting ?? process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE);
  const dropped = rate > 0 ? DROPPED_INTEGRATIONS : new Set([...DROPPED_INTEGRATIONS, "BrowserTracing"]);
  return {
    dsn: address,
    environment: process.env.NODE_ENV || "development",
    // Never the machine's own name.
    ...(where === "browser" ? {} : { serverName: "site" }),
    ...(rate > 0 ? { tracesSampleRate: rate } : {}),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    integrations: (defaults) => defaults.filter((integration) => !dropped.has(integration.name)),
    // In the browser the route is the page's own path as a pattern (/chat/:id); on the server the SDK names it from the route (GET /chat/[id]).
    beforeSend: (event) => scrubEvent(event, where === "browser" && typeof window !== "undefined" ? window.location.pathname : undefined),
    beforeSendSpan: scrubSpan,
  };
}
