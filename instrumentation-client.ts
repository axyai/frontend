import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/monitoring/sentry";

/* Loaded by Next.js before the page's own code: error reporting in the browser, off unless NEXT_PUBLIC_SENTRY_DSN is set, with no session replay and nothing personal (lib/monitoring/sentry.ts). */
const options = sentryOptions("browser");
if (options) Sentry.init(options);

/* Names navigations for tracing, which is off unless NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE is above 0. */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
