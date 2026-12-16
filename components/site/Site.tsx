"use client";

import { useEffect, useId, useRef, type ComponentProps, type MouseEventHandler, type ReactNode } from "react";
import { Accordion } from "@razzui/ui/layout/Accordion";
import { Button } from "@razzui/ui/buttons/Button";
import { ArrowUpRight } from "@razzui/ui/icons";
import { ScrollRevealText } from "@/components/motion/ScrollRevealText";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { cn } from "@razzui/ui/lib/utils";

/* The site kit: the sections every product's website is built from, one design for all four (overdrive/site-system.md), each built on the library's own parts: SiteShowcase puts one of the product's real components on a stage, ScrollRevealText sets a statement, Accordion holds the questions. `Site` is the root: it carries the type scale and rhythm as tokens and the site's one heading face (`heading="serif"` sets Latin Modern for Thry, TeXeR, and Eigennote; the default is the UI sans, Axya's). Every section is a `SiteSection` with a title and a lede and never anything above the title. Each part's styles are its own Tailwind classes here; app/globals.css holds only what every part shares: the `.site` root's tokens and container, the type scale (`.site-display` to `.site-small`), the column (`.site-container`), and the reveal motion. */

export type SiteHeading = "serif" | "sans";

export function Site({ heading = "sans", className, children, ...props }: ComponentProps<"div"> & { heading?: SiteHeading }) {
  return (
    <div {...props} className={cn("site", className)} data-heading={heading}>
      {children}
    </div>
  );
}

/* Rises into view once (12px and a fade under Full, the fade alone under Reduced, nothing under Off). Whatever is already on screen when the page opens is left as it is, so nothing above the fold blinks. */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const { motion } = useAppearance();
  useEffect(() => {
    const element = ref.current;
    if (!element || motion === "off" || typeof IntersectionObserver === "undefined") return;
    let first = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!first) element.dataset.reveal = "shown";
          observer.disconnect();
        } else if (first) element.dataset.reveal = "hidden";
        first = false;
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      delete element.dataset.reveal;
    };
  }, [motion]);
  return ref;
}

type ActionProps = {
  children: ReactNode;
  href?: string;
  onClick?: MouseEventHandler<HTMLElement>;
  variant?: "primary" | "raised" | "quiet";
  /* Opens in a new tab, marked with the out arrow. */
  external?: boolean;
  /* Opens in a new tab without the arrow, for an icon-only link whose tooltip names where it goes. */
  newTab?: boolean;
  "aria-expanded"?: boolean;
  "aria-controls"?: string;
  /* "lg" is the page-level call to action (a hero's, a closing call's, a plan's): taller, wider, and in the large type, as the kit's TeXeR site sizes them. Header and inline actions keep the control height. */
  size?: "lg";
  className?: string;
};

const LARGE = "h-11 min-h-11 px-5 type-large";

/* A site action is the library's default Button: an action renders Button itself, and a link renders an anchor with exactly Button's markup and classes, so both press, light, and size the same as every button in the kit. An external link carries the out arrow; nothing else moves or adds to it. */
export function SiteAction({ children, href, onClick, variant = "primary", external = false, newTab = false, size, className, ...aria }: ActionProps) {
  if (!href)
    return (
      <Button variant={variant} onClick={onClick} className={cn(size === "lg" && LARGE, className)} {...aria}>
        {children}
      </Button>
    );
  return (
    <a
      href={href}
      onClick={onClick}
      target={external || newTab ? "_blank" : undefined}
      rel={external || newTab ? "noreferrer" : undefined}
      data-control="button"
      data-variant={variant}
      className={cn("button inline-flex h-(--control-height) min-h-(--control-height) shrink-0 items-center justify-center gap-2 whitespace-nowrap px-3 no-underline [&>svg]:size-4 [&>svg]:shrink-0 [&>span>svg:not([class*='size-'])]:size-4 [&>span>svg]:shrink-0", size === "lg" && LARGE, className)}
    >
      {children}
      {external && <ArrowUpRight aria-hidden="true" />}
    </a>
  );
}

export function SiteActions({ align = "center", children, className }: { align?: "start" | "center"; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-3", align === "center" && "justify-center", className)}>
      {children}
    </div>
  );
}

export type SiteSectionProps = {
  title?: ReactNode;
  /* The title's second half, in the muted color on the same line: "Built like software. Read like a book." */
  muted?: ReactNode;
  lede?: ReactNode;
  align?: "start" | "center";
  /* An action at the heading's end (a link to more), set across from the title. */
  aside?: ReactNode;
  /* A hairline over the section, for a change of subject. */
  rule?: boolean;
  id?: string;
  children?: ReactNode;
  className?: string;
};

/* A section's vertical room, and none above it when it follows another section (the gap is the one before's). */
const sectionSpace = "site-section min-w-0 py-(--site-section) [.site-section+&]:pt-0 [.site-page-head[data-align=center]+&]:pt-[clamp(8px,2cqi,24px)]";

/* Every section: a two-tone title (the claim, then its quieter half), an optional lede, and the content 48px under them, in the site's column. */
export function SiteSection({ title, muted, lede, align = "start", aside, rule = false, id, children, className }: SiteSectionProps) {
  const titleId = useId();
  const ref = useReveal<HTMLElement>();
  return (
    <section ref={ref} id={id} aria-labelledby={title ? titleId : undefined} className={cn(sectionSpace, className)}>
      <div className="site-container">
        {rule && <div aria-hidden="true" className="mb-(--site-section) h-0 border-t border-line" />}
        {(title || lede) && (
          <div className={cn("mb-12 flex flex-wrap items-end gap-x-12 gap-y-5", align === "center" ? "justify-center text-center" : "justify-between")}>
            <div className={cn("flex max-w-[920px] flex-col gap-3.5", align === "center" && "items-center [&_.site-lede]:mx-auto!")}>
              {title && (
                <h2 id={titleId} className="site-heading-1">
                  {title}
                  {muted && <span className="text-muted-foreground"> {muted}</span>}
                </h2>
              )}
              {lede && <p className="site-lede">{lede}</p>}
            </div>
            {aside && <div className="shrink-0">{aside}</div>}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

/* A showcase: one of the product's real components on a large stage (a framed surface it sits on at its own size), and, under the stage, up to three points as plain columns of a title and a line. `tall` gives the stage more room for a component that wants it (a graph, a shelf). */
export type SitePoint = { id: string; title: string; body: ReactNode };

export function SiteShowcase({ children, points, tall = false, className }: { children: ReactNode; points?: readonly SitePoint[]; tall?: boolean; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-10", className)}>
      <div
        className={cn(
          "relative flex min-w-0 items-center justify-center overflow-hidden rounded-(--radius-surface) border border-line bg-[color-mix(in_oklch,var(--surface)_55%,var(--background))] p-[clamp(16px,4cqi,48px)]",
          tall ? "min-h-[clamp(360px,46cqi,560px)]" : "min-h-[clamp(280px,34cqi,440px)]",
        )}
      >
        {children}
      </div>
      {points && (
        <ul className={cn("m-0 grid list-none grid-cols-1 gap-x-10 gap-y-6 p-0", points.length % 2 === 0 ? "@min-[720px]/site:grid-cols-2" : "@min-[720px]/site:grid-cols-3", points.length === 4 && "@min-[1040px]/site:grid-cols-4")}>
          {points.map((point) => (
            <li key={point.id} className="flex min-w-0 flex-col gap-1.5">
              <h3 className="site-heading-2">{point.title}</h3>
              <p className="site-small">{point.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* The top of every page but home: the page's title, its lede, and an optional date line and actions. Start-aligned pages (the legal documents) sit on a hairline. */
export function SitePageHeader({ title, lede, meta, actions, align = "center", className }: { title: ReactNode; lede?: ReactNode; meta?: ReactNode; actions?: ReactNode; align?: "start" | "center"; className?: string }) {
  return (
    <header className={cn("site-container site-page-head", className)} data-align={align}>
      <div className={cn("flex flex-col gap-4 pt-[clamp(64px,8cqi,112px)] pb-[clamp(48px,6cqi,80px)]", align === "center" ? "items-center text-center [&_.site-lede]:mx-auto!" : "border-b border-line")}>
        <h1 className="site-title">{title}</h1>
        {lede && <p className="site-lede">{lede}</p>}
        {meta && <p className="m-0 text-(length:--site-small) text-muted-foreground">{meta}</p>}
        {actions && (
          <SiteActions align={align} className="mt-2">
            {actions}
          </SiteActions>
        )}
      </div>
    </header>
  );
}

/* A statement: one paragraph set large and centered, its words brightening as it scrolls through the view (the library's ScrollRevealText, dimming only, never blurring; whole and still under Reduced and Off), with an optional signature under it. */
export function SiteStatement({ text, signature, className }: { text: string; signature?: ReactNode; className?: string }) {
  return (
    <section aria-label="Statement" className={cn(sectionSpace, className)}>
      <div className="site-container flex flex-col items-center gap-7 text-center">
        <ScrollRevealText text={text} blur={false} className="m-0 max-w-[30ch] [font-family:var(--site-heading)] text-[clamp(30px,4.2cqi,46px)] [font-weight:var(--site-heading-weight)] leading-[1.22] tracking-[-0.015em] text-balance" />
        {signature && <p className="m-0 text-(length:--site-small) text-muted-foreground">{signature}</p>}
      </div>
    </section>
  );
}

export type SiteHue = "blue" | "teal" | "green" | "amber" | "orange" | "red" | "pink" | "purple" | "indigo";

/* An icon square's tint and ink in a palette hue (the accent when none is named). */
const hueIcon: Record<SiteHue | "accent", string> = {
  accent: "bg-[color-mix(in_oklch,var(--accent)_14%,transparent)] text-accent",
  blue: "bg-[color-mix(in_oklch,var(--hue-blue)_14%,transparent)] text-hue-blue",
  teal: "bg-[color-mix(in_oklch,var(--hue-teal)_14%,transparent)] text-hue-teal",
  green: "bg-[color-mix(in_oklch,var(--hue-green)_14%,transparent)] text-hue-green",
  amber: "bg-[color-mix(in_oklch,var(--hue-amber)_14%,transparent)] text-hue-amber",
  orange: "bg-[color-mix(in_oklch,var(--hue-orange)_14%,transparent)] text-hue-orange",
  red: "bg-[color-mix(in_oklch,var(--hue-red)_14%,transparent)] text-hue-red",
  pink: "bg-[color-mix(in_oklch,var(--hue-pink)_14%,transparent)] text-hue-pink",
  purple: "bg-[color-mix(in_oklch,var(--hue-purple)_14%,transparent)] text-hue-purple",
  indigo: "bg-[color-mix(in_oklch,var(--hue-indigo)_14%,transparent)] text-hue-indigo",
};

export type SiteCardItem = {
  id: string;
  title: string;
  body: ReactNode;
  icon?: ReactNode;
  /* A live picture over the title, in place of the icon. */
  visual?: ReactNode;
  /* Hairline rows of specifics under the line, each with a small icon. */
  specs?: readonly { id: string; icon: ReactNode; label: string }[];
  /* The icon square's palette hue; the accent by default. */
  hue?: SiteHue;
};

/* Cards for specifics: an icon in a tinted square, a title, a line, and hairline rows of details; `fill` draws them filled and edgeless. One column, two from 560px of the site's width, then `columns`. */
export function SiteCards({ cards, columns = 3, fill = false, label, className }: { cards: readonly SiteCardItem[]; columns?: 2 | 3 | 4; fill?: boolean; label?: string; className?: string }) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "m-0 grid list-none grid-cols-1 gap-4 p-0 @min-[560px]/site:grid-cols-2",
        columns === 3 && "@min-[900px]/site:grid-cols-3",
        columns === 4 && "@min-[900px]/site:grid-cols-4",
        className,
      )}
    >
      {cards.map((card) => (
        <li
          key={card.id}
          className={cn(
            "flex min-w-0 flex-col gap-2 rounded-(--radius-surface) border p-[26px]",
            fill ? "border-transparent bg-[color-mix(in_oklch,var(--surface)_55%,var(--background))]" : "border-line bg-[color-mix(in_oklch,var(--surface)_70%,var(--background))]",
          )}
        >
          {card.visual ? (
            <div className="-mx-2 -mt-2 mb-4 flex min-h-[200px] items-center justify-center overflow-hidden rounded-(--radius-card) bg-[color-mix(in_oklch,var(--surface)_55%,var(--background))]">{card.visual}</div>
          ) : (
            card.icon && (
              <span className={cn("mb-2.5 grid size-8 place-items-center rounded-(--radius-item) [&>svg]:size-4", hueIcon[card.hue ?? "accent"])} aria-hidden="true">
                {card.icon}
              </span>
            )
          )}
          <h3 className="site-heading-2">{card.title}</h3>
          <p className="site-small">{card.body}</p>
          {card.specs && (
            <ul className="m-0 mt-3 flex list-none flex-col p-0">
              {card.specs.map((spec) => (
                <li key={spec.id} className="flex items-center gap-2.5 border-t border-line py-[9px] text-[13px] text-muted-foreground [&>svg]:size-3.5 [&>svg]:shrink-0">
                  {spec.icon}
                  {spec.label}
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

export type SiteQuestion = { id: string; question: string; answer: ReactNode };

/* Questions: the section's title (FAQ unless a page names it otherwise) and lede centered over the library's Accordion as cards, each question its own card that opens to its answer, and a way to ask more centered under them. */
export function SiteFaq({ id, title = "FAQ", lede, questions, contact, className }: { id?: string; title?: ReactNode; lede?: ReactNode; questions: readonly SiteQuestion[]; contact?: ReactNode; className?: string }) {
  const titleId = useId();
  const ref = useReveal<HTMLElement>();
  return (
    <section ref={ref} id={id} aria-labelledby={titleId} className={cn(sectionSpace, className)}>
      <div className="site-container flex flex-col items-center gap-10">
        <div className="flex max-w-[920px] flex-col items-center gap-4 text-center">
          <h2 id={titleId} className="site-heading-1">
            {title}
          </h2>
          {lede && <p className="site-lede">{lede}</p>}
        </div>
        <Accordion
          className="w-full max-w-[760px]"
          items={questions.map((item) => ({ id: item.id, title: item.question, content: <p className="m-0">{item.answer}</p> }))}
          type="single"
          collapsible
          defaultValue={[]}
          headingLevel={3}
          variant="cards"
        />
        {contact && <div className="flex justify-center">{contact}</div>}
      </div>
    </section>
  );
}

/* The closing call: a contained panel, its own background behind (the hero's, quieter), the title in two lines (the second muted), and the actions. */
export function SiteCta({ title, muted, background, children, className }: { title: ReactNode; muted?: ReactNode; background?: ReactNode; children: ReactNode; className?: string }) {
  const titleId = useId();
  const ref = useReveal<HTMLElement>();
  return (
    <section ref={ref} aria-labelledby={titleId} className={cn(sectionSpace, className)}>
      <div className="site-container">
        <div className="relative isolate flex flex-col items-center gap-8 overflow-hidden rounded-(--radius-surface) border border-line bg-[color-mix(in_oklch,var(--surface)_60%,var(--background))] px-6 py-[clamp(64px,9cqi,112px)] text-center">
          {background && (
            <div aria-hidden="true" className="absolute inset-0 -z-10 opacity-85 [&>*]:absolute [&>*]:inset-0">
              {background}
            </div>
          )}
          <h2 id={titleId} className="site-heading-1 text-[clamp(30px,4cqi,44px)]!">
            {title}
            {muted && (
              <>
                <br />
                <span className="text-muted-foreground">{muted}</span>
              </>
            )}
          </h2>
          <SiteActions>{children}</SiteActions>
        </div>
      </div>
    </section>
  );
}

export type SitePathStep = { id: string; icon: ReactNode; title: string; body: ReactNode };

/* Steps joined by a line, the last one in the accent, without numbers: across from 768px of the site's width, down a rail below it. */
export function SitePath({ steps, label, className }: { steps: readonly SitePathStep[]; label?: string; className?: string }) {
  return (
    <ol
      aria-label={label}
      className={cn(
        "m-0 grid list-none grid-cols-1 p-0 @min-[768px]/site:gap-6",
        steps.length === 3 && "@min-[768px]/site:grid-cols-3",
        steps.length === 4 && "@min-[768px]/site:grid-cols-4",
        steps.length === 5 && "@min-[768px]/site:grid-cols-5",
        className,
      )}
    >
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        return (
          <li key={step.id} className="relative grid min-w-0 grid-cols-[40px_minmax(0,1fr)] gap-x-4 gap-y-1 pb-7 @min-[768px]/site:flex @min-[768px]/site:flex-col @min-[768px]/site:gap-2 @min-[768px]/site:pb-0">
            <span
              aria-hidden="true"
              className={cn(
                "relative row-span-2 grid size-10 place-items-center rounded-full border bg-surface shadow-(--lit-drop) [&>svg]:size-[18px] @min-[768px]/site:mb-3",
                last ? "border-[color-mix(in_oklch,var(--accent)_50%,var(--line))] text-accent" : "border-line text-foreground",
              )}
            >
              {step.icon}
            </span>
            {!last && (
              <span
                aria-hidden="true"
                className="absolute start-5 top-12 bottom-1 w-px bg-line @min-[768px]/site:start-[52px] @min-[768px]/site:-end-3 @min-[768px]/site:top-5 @min-[768px]/site:bottom-auto @min-[768px]/site:h-px @min-[768px]/site:w-auto @min-[768px]/site:bg-linear-to-r @min-[768px]/site:from-line @min-[768px]/site:to-[color-mix(in_oklch,var(--accent)_40%,var(--line))] rtl:@min-[768px]/site:bg-linear-to-l"
              />
            )}
            <h3 className="site-heading-2">{step.title}</h3>
            <p className="site-small">{step.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
