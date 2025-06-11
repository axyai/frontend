"use client";

import { BrandMarks } from "@/components/BrandMarks";
import { ClosingCall } from "@/components/products/axya/site/ClosingCall";
import { LinkRow, LinkRows } from "@/components/products/axya/site/LinkCard";
import { PageHeader } from "@/components/products/axya/site/PageHeader";
import { siteConfig } from "@/config/site";

/* Axya's /about, in one column on the header's left edge: what Axya is and who it is for, in three sentences set large; then where its source lives, Forgejo first and GitHub as the mirror, as plain rows. No founding story, no numbers. */

const lines = [
  "Axya is for people whose work runs on mathematics: mathematicians, physicists, engineers, and the students becoming them.",
  "It reads your papers with you, typesets the mathematics, and opens the passage behind every claim.",
  "Your papers and questions stay yours: never sold, and handled by code you can read.",
];

const address = (href: string) => href.replace(/^https?:\/\//, "");

export function AxyaAboutPage() {
  return (
    <>
      <PageHeader title="About Axya" stack lede="A research assistant for mathematics and the sciences." />
      <div className="site-container pb-(--site-section)">
        <div className="flex max-w-[880px] flex-col gap-[clamp(20px,2.6cqi,32px)] border-t border-line pt-[clamp(40px,5cqi,64px)]">
          {lines.map((line) => (
            <p key={line} className="m-0 text-[clamp(19px,2.1cqi,25px)] leading-[1.45] font-medium tracking-[-0.01em] text-foreground">
              {line}
            </p>
          ))}
        </div>
        <section aria-labelledby="about-source" className="mt-[clamp(56px,7cqi,96px)] flex max-w-[880px] flex-col gap-5">
          <h2 id="about-source" className="site-heading-1 text-[clamp(22px,2.4cqi,28px)]!">
            Read the source
          </h2>
          <LinkRows label="Where the source lives">
            <LinkRow href={siteConfig.links.source} external mark={<BrandMarks.forgejo aria-hidden="true" />} title="Forgejo" detail={address(siteConfig.links.source)} />
            <LinkRow href={siteConfig.links.github} external mark={<BrandMarks.gitHub aria-hidden="true" />} title="GitHub mirror" detail={address(siteConfig.links.github)} />
          </LinkRows>
        </section>
      </div>
      <ClosingCall />
    </>
  );
}
