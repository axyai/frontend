"use client";

import { useId, type ReactNode } from "react";
import { BrandMarks } from "@/components/BrandMarks";
import { Tooltip, TooltipGroup } from "@thry/ui/overlays/Tooltip";
import { ProductMark } from "@thry/ui/brand/ProductLogo";
import { SiteAction } from "@/components/site/Site";
import { ThemeToggle } from "@thry/ui/theme/ThemeToggle";
import { siteConfig } from "@/config/site";
import {
  axyaFooterColumns,
  axyaPages,
  axyaSocials,
  type AxyaSiteLink,
} from "@/lib/axya/Site";
import { entryHref } from "@/lib/navigation";
import { cn } from "@thry/ui/lib/utils";

/* The site's footer, on the site's column so its edges line up with every section above. The start side holds the mark, one line on what Axya is, and the ways to reach it (LinkedIn, X, the address, and the theme beside them); the end side is the site map in four columns (two on a narrow footer). Under a hairline, the copyright line: the year and the name, that the source is open (Forgejo and the GitHub mirror, each with its mark), and the two legal pages, which a reader looks for at the very foot. No newsletter and no wordmark mat. Every address comes from lib/axya/Site.ts, and through it from config/site.ts. */

const linkClass =
  "rounded-(--radius-inset) text-[14px] leading-6 text-muted-foreground no-underline transition-[color] duration-(--motion-control-duration) ease-(--motion-ease) hover:text-foreground";

function FooterLink({ link }: { link: AxyaSiteLink }) {
  return (
    <a
      href={link.href}
      target={link.external ? "_blank" : undefined}
      rel={link.external ? "noreferrer" : undefined}
      className={linkClass}
    >
      {link.label}
    </a>
  );
}

/* Where Axya is elsewhere, in this order: its own Git server, the mirror, then LinkedIn, X, and the address. */
const icon = "size-4";
function elsewhere(): {
  id: string;
  label: string;
  href: string;
  newTab: boolean;
  glyph: ReactNode;
}[] {
  const social = (id: "linkedin" | "x" | "mail") =>
    axyaSocials.find((entry) => entry.id === id);
  const rows: {
    id: string;
    label: string;
    href: string | undefined;
    newTab: boolean;
    glyph: ReactNode;
  }[] = [
    {
      id: "forgejo",
      label: "Forgejo",
      href: siteConfig.links.source,
      newTab: true,
      glyph: <BrandMarks.forgejo aria-hidden="true" className={icon} />,
    },
    {
      id: "github",
      label: "GitHub",
      href: siteConfig.links.github,
      newTab: true,
      glyph: <BrandMarks.gitHub aria-hidden="true" className={icon} />,
    },
    {
      id: "linkedin",
      label: social("linkedin")?.label ?? "LinkedIn",
      href: social("linkedin")?.href,
      newTab: true,
      glyph: <BrandMarks.linkedIn aria-hidden="true" className={icon} />,
    },
    {
      id: "x",
      label: social("x")?.label ?? "X",
      href: social("x")?.href,
      newTab: true,
      glyph: <BrandMarks.x aria-hidden="true" className="size-3.5" />,
    },
    {
      id: "mail",
      label: social("mail")?.label ?? "Email",
      href: social("mail")?.href,
      newTab: false,
      glyph: <BrandMarks.mail aria-hidden="true" className={icon} />,
    },
  ];
  return rows.filter(
    (
      row,
    ): row is {
      id: string;
      label: string;
      href: string;
      newTab: boolean;
      glyph: ReactNode;
    } => typeof row.href === "string",
  );
}

/* The welcome mat at the foot of the page: the mark and its mirror image, edge to edge, so the two halves meet in the middle. Decorative. */
function WelcomeMat() {
  const half =
    "block aspect-square h-full shrink-0 bg-[color-mix(in_oklch,var(--foreground)_9%,var(--background))] [mask-size:contain] [mask-position:center] [mask-repeat:no-repeat]";
  const mask = { maskImage: 'url("/logos/axya-mark.svg")' };
  return (
    <div
      aria-hidden="true"
      className="flex h-[clamp(150px,32cqi,400px)] w-full items-stretch justify-center overflow-hidden pt-2 pb-[clamp(24px,5cqi,56px)]"
    >
      <span className={half} style={mask} />
      <span className={cn(half, "-scale-x-100 -scale-y-100")} style={mask} />
    </div>
  );
}

export function SiteFooter({ className }: { className?: string }) {
  const id = useId();
  const outward = elsewhere();
  const year = new Date().getFullYear();
  return (
    <footer
      className={cn(
        "@container/axya-footer w-full min-w-0 border-t border-line bg-background text-foreground",
        className,
      )}
    >
      <div className="mx-auto flex w-full min-w-0 max-w-(--page-width) flex-col px-[clamp(24px,4cqi,32px)]">
        <div className="grid w-full min-w-0 grid-cols-1 gap-12 pt-16 pb-14 @min-[960px]/axya-footer:grid-cols-12 @min-[960px]/axya-footer:gap-8 @min-[960px]/axya-footer:pt-20 @min-[960px]/axya-footer:pb-20">
          <div className="flex min-w-0 flex-col items-start gap-5 @min-[960px]/axya-footer:col-span-4">
            <a
              href={entryHref("axya-home")}
              aria-label="Axya home"
              className="-ms-1 inline-flex items-center gap-2 rounded-(--radius) px-1 py-0.5 text-foreground no-underline"
            >
              <ProductMark product="axya" className="size-[22px]" />
              <span
                aria-hidden="true"
                className="text-[19px] font-semibold leading-none tracking-[-0.02em]"
              >
                Axya
              </span>
            </a>
            <p className="m-0 max-w-[34ch] text-[15px] leading-[1.55] text-muted-foreground text-pretty">
              Research you can check.
            </p>
            <TooltipGroup>
              <div className="-ms-2.5 flex items-center gap-1">
                <ul
                  aria-label="Axya elsewhere"
                  className="m-0 flex list-none items-center gap-0.5 p-0"
                >
                  {outward.map((social) => (
                    <li key={social.id} className="flex">
                      <Tooltip content={social.label} labels>
                        <SiteAction
                          variant="quiet"
                          href={social.href}
                          newTab={social.newTab}
                          className="w-(--control-height) px-0"
                        >
                          {social.glyph}
                        </SiteAction>
                      </Tooltip>
                    </li>
                  ))}
                </ul>
              </div>
            </TooltipGroup>
          </div>
          <nav
            aria-label="Site map"
            className="grid w-full min-w-0 grid-cols-2 gap-x-6 gap-y-10 @min-[640px]/axya-footer:grid-cols-4 @min-[960px]/axya-footer:col-span-7 @min-[960px]/axya-footer:col-start-6"
          >
            {axyaFooterColumns.map((column) => (
              <div key={column.id} className="flex min-w-0 flex-col gap-3">
                <h2
                  id={`${id}-${column.id}`}
                  className="m-0 text-[14px] font-semibold leading-6 text-foreground"
                >
                  {column.label}
                </h2>
                <ul
                  aria-labelledby={`${id}-${column.id}`}
                  className="m-0 flex list-none flex-col gap-2 p-0"
                >
                  {column.links.map((link) => (
                    <li key={link.label} className="flex">
                      <FooterLink link={link} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="flex w-full min-w-0 flex-col gap-3 border-t border-line py-7 text-[13px] leading-6 text-muted-foreground @min-[760px]/axya-footer:flex-row @min-[760px]/axya-footer:items-center @min-[760px]/axya-footer:justify-between">
          <p className="m-0 text-foreground">&copy; {year} Axya</p>
          <div className="flex items-center gap-4">
            <ThemeToggle variant="quiet" />
            <ul
              aria-label="Legal"
              className="m-0 flex list-none items-center gap-5 p-0"
            >
              <li className="flex">
                <a
                  href={axyaPages.terms.path}
                  className={cn(linkClass, "text-[13px]")}
                >
                  Terms
                </a>
              </li>
              <li className="flex">
                <a
                  href={axyaPages.privacy.path}
                  className={cn(linkClass, "text-[13px]")}
                >
                  Privacy
                </a>
              </li>
              <li className="flex">
                <a
                  href={axyaPages.contact.path}
                  className={cn(linkClass, "text-[13px]")}
                >
                  Contact
                </a>
              </li>
            </ul>
          </div>
        </div>
        <WelcomeMat />
      </div>
    </footer>
  );
}
