import type { ReactNode } from "react";
import { Analytics } from "@/components/app/Analytics";
import { AxyaSiteFrame } from "@/components/products/axya/site/SiteFrame";

/* The public site: one frame (header, footer, welcome mat) kept across its pages, with analytics and, when NEXT_PUBLIC_UMAMI_RECORDER_URL is set, session replays. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AxyaSiteFrame>{children}</AxyaSiteFrame>
      <Analytics recorder />
    </>
  );
}
