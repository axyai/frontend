import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { ReplayFree } from "@/components/app/ReplayFree";
import { AdminFrame } from "@/components/products/axya/admin/AdminFrame";

/* Never indexed or followed, and titled like the site's own not-found page, which is what anyone but the administrator sees here; the frame names the page in the tab once the API has said who is signed in. */
export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

/* Read per request, because the panel's addresses depend on the host it was asked for. */
export const dynamic = "force-dynamic";

/* The operators' panel. At admin.<domain> its pages sit at the root (/people), which proxy.ts maps onto this folder; on the site's own domain /admin redirects there; on localhost the panel stays at /admin. The frame decides who sees anything (components/products/axya/admin/AdminFrame.tsx), and the API decides again on every request. No analytics load here, and nothing here is ever in a session replay. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const list = await headers();
  const host = (list.get("x-forwarded-host") ?? list.get("host") ?? "").split(",")[0].trim().toLowerCase();
  return (
    <ReplayFree>
      <AdminFrame base={host.startsWith("admin.") ? "" : "/admin"}>{children}</AdminFrame>
    </ReplayFree>
  );
}
