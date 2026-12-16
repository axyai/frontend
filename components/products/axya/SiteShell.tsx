"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Toaster } from "@razzui/ui/feedback/Toast";
import { FrameHeader, axyaSiteMenus } from "@/components/products/axya/site/FrameHeader";
import type { ShellVariant } from "@razzui/ui/lib/workspace";

export { axyaSiteMenus };

/* The frame of Axya's public website: the site header (site/FrameHeader.tsx) floating over one scrolling column that holds the page and, under it, `footer`. The frame fills the window and the page scrolls inside it and beneath the header, which is clear at the top and takes TeXeR's scrolled ground (the page's background at 80% under a blur, a hairline, and a soft drop) once the page has scrolled. It is a container (`frame`), and every part of the header switches on the frame's width with container queries, so the first paint is already right at every width. Links inside the frame move between the site's pages without a reload, and a new page opens at its top, or at the section its address names. */

/* Whether this browser holds a session: the access cookie the sign-in page sets. */
function subscribeCookie() {
  return () => undefined;
}
function readSession() {
  return /(?:^|;\s*)accessToken=[^;]+/.test(document.cookie);
}
export function useSignedIn() {
  return useSyncExternalStore(subscribeCookie, readSession, () => false);
}

/* False on the server and during hydration, true after: what waits for the browser renders only once this is true, so the two renders agree. */
function subscribeNothing() {
  return () => undefined;
}
function useHydrated() {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

export type AxyaSiteShellProps = {
  /* Kept for callers of the earlier frame, which sat on the app's shell; the site frame has one layout. */
  variant?: ShellVariant;
  /* Closes the page under its content. */
  footer?: ReactNode;
  children: ReactNode;
};

export function AxyaSiteShell({ footer, children }: AxyaSiteShellProps) {
  const signedIn = useSignedIn();
  const ready = useHydrated();
  const router = useRouter();
  const pathname = usePathname();
  const viewport = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);

  /* A new page opens at its top, or at the section its address names: the page scrolls inside the frame, which the router does not scroll for it. */
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const target = hash ? document.getElementById(hash) : null;
    if (target) target.scrollIntoView({ block: "start" });
    else element.scrollTo({ top: 0 });
  }, [pathname]);

  /* The header's hairline shows once the page has left its top. */
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const update = () => setScrolled(element.scrollTop > 4);
    update();
    element.addEventListener("scroll", update, { passive: true });
    return () => element.removeEventListener("scroll", update);
  }, []);

  /* A plain click on a link to another page of this site goes through the router, so the frame stays and only the page changes. A link to a section of the page already open is left to the browser. */
  useEffect(() => {
    const follow = (event: globalThis.MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || anchor.target || anchor.hasAttribute("download") || !anchor.href) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.hash) return;
      event.preventDefault();
      router.push(url.pathname + url.search + url.hash);
    };
    document.addEventListener("click", follow);
    return () => document.removeEventListener("click", follow);
  }, [router]);

  return (
    <div className="@container/frame relative flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      <a className="skip-link fixed left-2 top-2 z-100 px-3 py-2" href="#content">
        Skip to content
      </a>
      <FrameHeader signedIn={signedIn} ready={ready} scrolled={scrolled} />
      <ScrollFade className="min-h-0 flex-1" surface="background" viewportRef={viewport}>
        {/* The header floats over the column (FrameHeader), so the column starts under it and the page scrolls beneath it. */}
        <div className="flex min-h-full flex-col pt-16">
          <main id="content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
            {children}
          </main>
          {footer}
        </div>
      </ScrollFade>
      <Toaster />
    </div>
  );
}
