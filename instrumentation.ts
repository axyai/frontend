import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/monitoring/sentry";

/* Started once per server process by Next.js: error reporting for the site's own server and edge code, off unless NEXT_PUBLIC_SENTRY_DSN is set (lib/monitoring/sentry.ts). */
export function register() {
  const options = sentryOptions(process.env.NEXT_RUNTIME === "edge" ? "edge" : "server");
  if (options) Sentry.init(options);
}

/* A server component, route handler, or proxy that throws is reported here, named by its route (GET /chat/[id]), never by the address asked for. A no-op while reporting is off. */
export const onRequestError = Sentry.captureRequestError;
