"use client";

import { BrandMarks } from "@/components/BrandMarks";
import { LinkRow, LinkRows } from "@/components/products/axya/site/LinkCard";
import { PageHeader } from "@/components/products/axya/site/PageHeader";
import { siteConfig } from "@/config/site";

/* Axya's /careers, in one column: one line on who should write, then the address to write to and the source to read first, as plain rows. The address is an ordinary link the person may press; nothing opens a mail app by itself. */
export function AxyaCareersPage() {
  return (
    <>
      <PageHeader title="Careers" stack lede="Show us something you built, and tell us what you want to build here." />
      <div className="site-container pb-(--site-section)">
        <LinkRows label="How to reach us" className="max-w-[880px]">
          <LinkRow href={`mailto:${siteConfig.contact.email}?subject=${encodeURIComponent("Working on Axya")}`} title="Write to us" detail={siteConfig.contact.email} />
          <LinkRow href={siteConfig.links.source} external mark={<BrandMarks.forgejo aria-hidden="true" />} title="Read the source first" detail={siteConfig.links.source.replace(/^https?:\/\//, "")} />
        </LinkRows>
      </div>
    </>
  );
}
