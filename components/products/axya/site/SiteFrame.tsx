"use client";

import type { ReactNode } from "react";
import { AxyaSiteShell } from "@/components/products/axya/SiteShell";
import { SiteFooter } from "@/components/products/axya/site/SiteFooter";
import { Site } from "@/components/site/Site";

/* Every page of the public site sits in this frame, which the (site) layout keeps across pages: the site header, the page on the site kit's root (the UI sans as its heading face), and the footer. */
export function AxyaSiteFrame({ children }: { children: ReactNode }) {
  return (
    <AxyaSiteShell footer={<SiteFooter />}>
      <Site heading="sans">{children}</Site>
    </AxyaSiteShell>
  );
}
