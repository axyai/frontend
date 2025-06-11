"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { AxyaPageError } from "@/components/products/axya/site/SitePages";

/* A page that failed to render. The error is reported to Sentry when it is set up (lib/monitoring/sentry.ts); a no-op otherwise. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // An error from the server carries a digest and was reported there (instrumentation.ts); one raised in the browser is reported here.
  useEffect(() => {
    if (!error.digest) Sentry.captureException(error);
  }, [error]);
  return <AxyaPageError digest={error.digest} onRetry={reset} />;
}
