"use client";

import { useEffect, type ReactNode } from "react";
import Cookies from "js-cookie";
import { signInHref } from "@/lib/account/redirect";
import { AxyaLiveProvider } from "@/lib/axya/SidebarState";

/* The signed-in app's frame (app/(user)/layout.tsx): everything under it reads and writes the backend through the live sidebar store. Without a session the reader goes to sign in and comes back to the page they asked for; the invitation page has its own signed-out state, so it is left alone. */
export function AxyaAppFrame({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (window.location.pathname.startsWith("/invite")) return;
    if (!Cookies.get("accessToken") && !Cookies.get("refreshToken")) window.location.replace(signInHref(window.location.pathname + window.location.search));
  }, []);
  return <AxyaLiveProvider>{children}</AxyaLiveProvider>;
}
