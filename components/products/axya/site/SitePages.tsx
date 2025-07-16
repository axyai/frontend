"use client";

import { Button } from "@thry/ui/buttons/Button";
import { SiteAction } from "@/components/site/Site";
import { Loader } from "@thry/ui/feedback/Loader";
import { ErrorPage } from "@thry/ui/special/ErrorPage";
import { LoadingPage } from "@thry/ui/special/SpecialPage";
import { useEffect, useState } from "react";
import { entryHref } from "@/lib/navigation";

/* The screens Axya shows in place of a page, all on the kit's special pages so they share one frame (the Axya mark as a minimal header, a centered body, the error shader of the status behind it): the page that does not exist, the page that failed, and the load. Each offers a way forward, and none of them flashes on a fast load. */

/* A page that does not exist: what may have happened, then the two places most visitors want next (home and the docs), so a mistyped address never ends the visit. */
export function AxyaNotFound() {
  return (
    <ErrorPage
      status={404}
      product="axya"
      title="This page does not exist"
      description="The address may be mistyped, or the page has moved."
      className="h-dvh overflow-y-auto"
      actions={
        <>
          <SiteAction href="/">Go home</SiteAction>
          <SiteAction variant="raised" href={entryHref("docs")}>
            Read the docs
          </SiteAction>
        </>
      }
    />
  );
}

/* A page that threw while rendering: Try again renders it once more, and the reference (when the server gave one) is what to quote when writing in. */
export function AxyaPageError({ digest, onRetry }: { digest?: string; onRetry: () => void }) {
  return (
    <ErrorPage
      status={500}
      product="axya"
      title="This page did not load"
      description="Something went wrong on our side."
      detail={digest ? `Reference: ${digest}` : undefined}
      className="h-dvh overflow-y-auto"
      actions={
        <>
          <Button variant="primary" onClick={onRetry}>
            Try again
          </Button>
          <SiteAction variant="quiet" href="/">
            Go home
          </SiteAction>
        </>
      }
    />
  );
}

/* The whole app failed, the frame included: the same screen, with Try again reloading everything. */
export function AxyaRootError({ digest }: { digest?: string }) {
  return (
    <ErrorPage
      status={500}
      product="axya"
      title="Axya did not load"
      description="Something went wrong on our side."
      detail={digest ? `Reference: ${digest}` : undefined}
      className="h-dvh overflow-y-auto"
      actions={
        <>
          <Button variant="primary" onClick={() => window.location.reload()}>
            Try again
          </Button>
          <SiteAction variant="quiet" href="/">
            Go home
          </SiteAction>
        </>
      }
    />
  );
}

/* The full-screen load, for a route outside the site frame. */
export function AxyaLoading() {
  return <LoadingPage product="axya" delay={400} className="h-dvh overflow-y-auto" />;
}

/* A load inside the site frame: the header and footer stay, and the brand loader holds the page's place, after a pause so a fast load never shows it. */
export function AxyaSiteLoading() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), 400);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex min-h-[70dvh] items-center justify-center opacity-0 transition-opacity duration-(--motion-fade-duration) ease-(--motion-ease) data-shown:opacity-100" data-shown={shown ? "" : undefined}>
      <Loader kind="axya" size={40} decorative />
      <span className="sr-only">Loading</span>
    </div>
  );
}
