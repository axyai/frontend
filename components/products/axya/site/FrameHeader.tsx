"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BrandMarks } from "@/components/BrandMarks";
import { BookOpen, CreditCard, Info, Mail, Menu, ScrollText, Sigma } from "@thry/ui/icons";
import { Button } from "@thry/ui/buttons/Button";
import { ProfileMenu } from "@/components/account/ProfileMenu";
import { HeaderNav, HeaderNavList, type HeaderMenu } from "@thry/ui/navigation/HeaderNav";
import { Drawer } from "@thry/ui/overlays/Drawer";
import { ProductMark } from "@thry/ui/brand/ProductLogo";
import { SiteAction } from "@/components/site/Site";
import { ThemeToggle } from "@thry/ui/theme/ThemeToggle";
import { axyaPages, axyaResources } from "@/lib/axya/Site";
import { entryHref } from "@/lib/navigation";
import { cn } from "@thry/ui/lib/utils";

/* The site's header: the Axya mark and name on the start side, the menubar in the true middle (Features and Pricing, each a page; Resources, a panel of the docs, the changelog, the about and contact pages, and the source), and on the end side Sign in as a quiet text action beside Start researching, the one filled button. A visitor who is signed in sees Open Axya and their account menu instead. Below 760px of the frame's width the menubar and the actions move into a Menu sheet. Every switch is a container query on the frame, so the server's render and the browser's agree at every width and nothing moves on hydration; only the signed-in state waits for the browser, in a slot that keeps its place and fades in. */

const resourceIcons: Record<(typeof axyaResources)[number]["id"], ReactNode> = {
  docs: <BookOpen />,
  changelog: <ScrollText />,
  about: <Info />,
  contact: <Mail />,
  source: <BrandMarks.forgejo />,
};

const resources: HeaderMenu = {
  id: "resources",
  label: "Resources",
  style: "site",
  items: axyaResources.map((item) => ({ id: item.id, label: item.label, description: item.description, icon: resourceIcons[item.id], href: item.href })),
};

/* The menubar, in reading order: Features and Pricing are pages, Resources a panel. */
export const axyaSiteMenus: HeaderMenu[] = [
  { id: "features", label: "Features", href: axyaPages.features.path, items: [] },
  { id: "pricing", label: "Pricing", href: axyaPages.pricing.path, items: [] },
  resources,
];

/* The phone sheet lists the same pages as one section of icon rows, so Features and Pricing read as pages beside the resources. */
const phoneMenus: HeaderMenu[] = [
  {
    id: "pages",
    label: "Pages",
    style: "site",
    items: [
      { id: "features", label: "Features", description: "Every part of Axya", icon: <Sigma />, href: axyaPages.features.path },
      { id: "pricing", label: "Pricing", description: "Free, Pro, Max, and Ultra", icon: <CreditCard />, href: axyaPages.pricing.path },
      ...resources.items,
    ],
  },
];

/* The two ways in, or Open Axya and the account menu. `short` is the label where the full one would crowd the menubar. */
function Actions({ signedIn, sheet = false }: { signedIn: boolean; sheet?: boolean }) {
  if (signedIn)
    return (
      <>
        <SiteAction href={entryHref("axya-new")} className={sheet ? "flex-1" : undefined}>
          Open Axya
        </SiteAction>
        {!sheet && <ProfileMenu product="axya" compact />}
      </>
    );
  return (
    <>
      <SiteAction variant="quiet" href={entryHref("sign-in")} className={sheet ? "flex-1" : undefined}>
        Sign in
      </SiteAction>
      <SiteAction href={entryHref("sign-up")} className={sheet ? "flex-1" : undefined}>
        {sheet ? (
          "Start researching"
        ) : (
          <>
            <span className="@max-[1023px]/frame:hidden">Start researching</span>
            <span className="hidden @max-[1023px]/frame:inline">Get started</span>
          </>
        )}
      </SiteAction>
    </>
  );
}

export function FrameHeader({ signedIn, ready, scrolled }: { signedIn: boolean; ready: boolean; scrolled: boolean }) {
  const [sheet, setSheet] = useState(false);
  /* A sheet left open when the frame grows to the menubar's width closes, so it never reopens over a desktop header. */
  useEffect(() => {
    if (!sheet) return;
    const wide = window.matchMedia("(min-width: 760px)");
    const close = () => wide.matches && setSheet(false);
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, [sheet]);
  return (
    <header
      data-scrolled={scrolled || undefined}
      className="absolute inset-x-0 top-0 z-30 border-b border-transparent bg-transparent transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200 data-scrolled:border-line data-scrolled:bg-[color-mix(in_oklab,var(--background)_80%,transparent)] data-scrolled:shadow-(--lit-drop) data-scrolled:backdrop-blur-xl"
    >
      <div className="mx-auto grid h-16 w-full max-w-(--page-width) grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-[clamp(24px,4cqi,32px)]">
        <a
          href={entryHref("axya-home")}
          aria-label="Axya home"
          className="-ms-1.5 inline-flex items-center gap-2 justify-self-start rounded-(--radius) px-1.5 py-1 text-foreground no-underline"
        >
          <ProductMark product="axya" className="size-[22px]" />
          <span aria-hidden="true" className="text-[19px] font-semibold leading-none tracking-[-0.02em]">
            Axya
          </span>
        </a>
        <div className="@max-[759px]/frame:hidden">
          <HeaderNav label="Site" menus={axyaSiteMenus} />
        </div>
        <div className="hidden @max-[759px]/frame:block" />
        <div className="flex min-w-0 items-center justify-end gap-1.5">
          <ThemeToggle variant="quiet" />
          <div data-ready={ready || undefined} inert={!ready} className="flex items-center gap-1.5 opacity-0 transition-opacity duration-(--motion-fade-duration) ease-(--motion-ease) data-ready:opacity-100 @max-[759px]/frame:hidden">
            <Actions signedIn={ready && signedIn} />
          </div>
          <Button icon variant="quiet" aria-label="Menu" aria-expanded={sheet} aria-controls="axya-site-menu" onClick={() => setSheet((open) => !open)} className="hidden @max-[759px]/frame:inline-flex">
            <Menu />
          </Button>
        </div>
      </div>
      <Drawer
        id="axya-site-menu"
        open={sheet}
        onClose={() => setSheet(false)}
        title="Menu"
        height="auto"
        footer={
          <div className={cn("flex w-full items-center gap-2", !ready && "invisible")}>
            <Actions signedIn={ready && signedIn} sheet />
          </div>
        }
      >
        <div className="min-h-0 flex-1 overflow-y-auto">
          <HeaderNavList label="Site" menus={phoneMenus} onNavigate={() => setSheet(false)} />
        </div>
      </Drawer>
    </header>
  );
}
