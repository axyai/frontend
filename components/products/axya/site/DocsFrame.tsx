"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BookOpen, Hash, Menu, Search } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Kbd } from "@razzui/ui/foundations/Kbd";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { CommandPalette, type CommandItem, type CommandKind } from "@razzui/ui/navigation/CommandPalette";
import { SidebarNav, type SidebarNavItem } from "@razzui/ui/navigation/SidebarNav";
import { MobileToc, TableOfContents, type TocItem } from "@razzui/ui/navigation/TableOfContents";
import { Drawer } from "@razzui/ui/overlays/Drawer";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { docBySlug, docGroups, docHref, docSlugOf } from "@/lib/docs/content";
import { cn } from "@razzui/ui/lib/utils";

/* The docs inside the site frame: on a wide frame the guides' sidebar on the start side, the page in the middle, and its contents ("On this page") on the end side, both sidebars staying put while the page scrolls; below 1000px of the column the contents fold into a bar over the page that follows the reader, and below 720px the sidebar goes into the kit's sheet, opened from that bar. Everything is read from content/docs.json (lib/docs/content.ts). The search is the kit's CommandPalette over every page's title, description, keywords, and headings; Mod+K, or / when no field has focus, opens it from anywhere in the docs. The page scrolls inside the frame, not the window, so the contents watch the frame's scroller. */

const searchKinds: Record<string, CommandKind> = {
  page: { label: "Page", plural: "Pages", icon: <BookOpen /> },
  heading: { label: "Section", plural: "Sections", icon: <Hash /> },
};

type Target = { href: string; anchor: string };

/* A page's description and summary as search words, so a search finds what a page is about and not only what it is called. Short words would match almost anything, so they are left out. */
function words(...texts: (string | undefined)[]) {
  return Array.from(
    new Set(
      texts
        .join(" ")
        .toLowerCase()
        .split(/[^\p{L}\p{N}-]+/u)
        .filter((word) => word.length > 3),
    ),
  );
}

const searchItems: CommandItem<Target>[] = docGroups.flatMap((group) =>
  group.items.flatMap((page) => {
    const href = docHref(page.slug);
    return [
      { id: href, label: page.title, description: page.builtIn ? "Docs" : group.title, kind: "page", keywords: [group.title, ...(page.keywords ?? []), ...words(page.description, page.summary)], data: { href, anchor: "" } },
      ...(page.headings ?? []).map((heading) => ({ id: `${href}#${heading.id}`, label: heading.title, description: page.title, kind: "heading", keywords: [page.title], data: { href, anchor: heading.id } })),
    ];
  }),
);

const navItems: SidebarNavItem[] = docGroups.map((group) => ({ id: `group:${group.title}`, label: group.title, kind: "section", children: group.items.map((page) => ({ id: docHref(page.slug), label: page.title })) }));

/* Opens the search from inside a docs page (the not-found page offers it). */
const DocsSearch = createContext<() => void>(() => undefined);
export const useDocsSearch = () => useContext(DocsSearch);

/* The scroller the page reads in: the site frame's, found from the docs' own element once it is in the document. */
function useScrollRoot() {
  const root = useRef<HTMLElement | null>(null);
  const [ready, setReady] = useState(false);
  const anchor = useCallback((node: HTMLElement | null) => {
    root.current = node?.closest<HTMLElement>(".scroll-fade-viewport") ?? null;
    setReady(node !== null);
  }, []);
  return { root, ready, anchor };
}

/* The keys that open the search: Mod+K anywhere, and / when it would not be typed into a field. */
function useSearchKeys(open: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const mod = event.metaKey || event.ctrlKey;
      const slash = event.key === "/" && !mod && !event.shiftKey;
      if (!(mod && event.key.toLowerCase() === "k") && !slash) return;
      if (slash && event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])")) return;
      event.preventDefault();
      open();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
}

function SearchTrigger({ onOpen }: { onOpen: () => void }) {
  return (
    <Button className="search-trigger w-full" aria-label="Search docs" aria-keyshortcuts="Control+K /" onClick={onOpen}>
      <Search />
      Search docs
      <span className="flex-1" />
      <Kbd shortcut="Mod+K" />
    </Button>
  );
}

function DocsNav({ selected, onSelect }: { selected?: string; onSelect: (href: string) => void }) {
  return <SidebarNav label="Documentation" items={navItems} selectedId={selected} emptyLabel="No guides yet" onSelect={(id) => onSelect(id)} />;
}

export function DocsFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { motion } = useAppearance();
  const { root, ready, anchor } = useScrollRoot();
  const [searchOpen, setSearchOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  useSearchKeys(openSearch);

  const slug = docSlugOf(pathname);
  const page = docBySlug(slug);
  const selected = page ? docHref(page.slug) : undefined;
  const toc: TocItem[] = useMemo(() => (page?.headings ?? []).map((heading) => ({ title: heading.title, url: `#${heading.id}`, depth: heading.depth })), [page]);

  /* A section of the page already open is scrolled to in place; anything else is a page change, which the site frame opens at the section its address names. */
  const go = (target: Target) => {
    if (target.href === pathname && target.anchor) {
      document.getElementById(target.anchor)?.scrollIntoView({ block: "start", behavior: motion === "full" ? "smooth" : "auto" });
      window.history.replaceState(null, "", `#${target.anchor}`);
      return;
    }
    router.push(target.anchor ? `${target.href}#${target.anchor}` : target.href);
  };
  const open = (href: string) => {
    setSheet(false);
    if (href !== pathname) router.push(href);
  };

  return (
    <DocsSearch.Provider value={openSearch}>
      <div ref={anchor} className="site-container @container/docs">
        <div className="grid grid-cols-1 @min-[720px]/docs:grid-cols-[196px_minmax(0,1fr)] @min-[720px]/docs:gap-x-10 @min-[1000px]/docs:grid-cols-[208px_minmax(0,1fr)_176px] @min-[1000px]/docs:gap-x-12">
          <aside aria-label="Guides" className="hidden @min-[720px]/docs:block">
            {/* As tall as the frame's scroller (the window less the 60px site header), so a long list scrolls inside it. */}
            <div className="sticky top-0 flex max-h-[calc(100dvh-60px)] flex-col pt-10 pb-6">
              <SearchTrigger onOpen={openSearch} />
              <ScrollFade className="mt-3 min-h-0 flex-1" surface="background">
                <DocsNav selected={selected} onSelect={open} />
              </ScrollFade>
            </div>
          </aside>
          {/* A page without contents (the overview, the not-found page) takes the contents' column too. */}
          <div className={cn("min-w-0", !toc.length && "@min-[1000px]/docs:col-span-2")}>
            {/* The bar over the page on a narrower frame, at the top of the page's column so it never covers the sidebar. Below 1000px it holds the page's contents (the kit's MobileToc, which is a bar of its own, so from 720px this is only its sticky place, set out by the toc's inset to line up with the text); below 720px, where the column is the whole width, the sheet's button and the search sit either side of it. */}
            <div className={cn("sticky top-0 z-20 -mx-(--site-gutter) flex h-12 items-center gap-1 border-b border-line bg-background px-(--site-gutter) @min-[720px]/docs:mx-[-20px] @min-[720px]/docs:mt-6 @min-[720px]/docs:border-0 @min-[720px]/docs:bg-transparent @min-[720px]/docs:px-0", toc.length ? "@min-[1000px]/docs:hidden" : "@min-[720px]/docs:hidden")}>
              <Button variant="raised" aria-expanded={sheet} aria-controls="axya-docs-sheet" onClick={() => setSheet(true)} className="shrink-0 @min-[720px]/docs:hidden">
                <Menu />
                Guides
              </Button>
              <div className="min-w-0 flex-1">{ready && toc.length > 0 && <MobileToc key={slug} items={toc} scrollRoot={root} />}</div>
              <Button icon variant="quiet" aria-label="Search docs" onClick={openSearch} className="shrink-0 @min-[720px]/docs:hidden">
                <Search />
              </Button>
            </div>
            <div className="pt-[clamp(28px,4cqi,40px)] pb-[clamp(64px,8cqi,112px)]">{children}</div>
          </div>
          {toc.length > 0 && (
            <div className="hidden @min-[1000px]/docs:block">
              {/* Held at the sidebar's height, so the two columns line up while the page scrolls between them. */}
              <div className="sticky top-0 pt-10">{ready && <TableOfContents key={slug} items={toc} scrollRoot={root} variant="compact" />}</div>
            </div>
          )}
        </div>
      </div>

      <Drawer id="axya-docs-sheet" open={sheet} onClose={() => setSheet(false)} title="Guides" height="tall">
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-4">
          <SearchTrigger
            onOpen={() => {
              setSheet(false);
              openSearch();
            }}
          />
          <DocsNav selected={selected} onSelect={open} />
        </div>
      </Drawer>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search docs"
        placeholder="Search the guides"
        hint="Pages and sections"
        emptyText="No page or section matches. Try another word."
        storageKey="axya-docs-search-recent"
        kinds={searchKinds}
        items={searchItems}
        onSelect={(item) => {
          if (item.data) go(item.data);
        }}
      />
    </DocsSearch.Provider>
  );
}
