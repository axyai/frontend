"use client";

import { useCallback, useRef, useState } from "react";
import { ArrowRight } from "@razzui/ui/icons";
import { HeroChat, heroPaperControls, type HeroPaper } from "@/components/products/axya/site/HeroChat";
import { usePressThrough, useWheelThrough } from "@/components/products/axya/site/useWheelThrough";
import { ShaderLayer } from "@razzui/ui/backgrounds/ShaderBackground";
import { SiteAction } from "@/components/site/Site";

import { SiteWindow } from "@razzui/ui/site/SiteHero";
import { axyaPages } from "@/lib/axya/Site";
import { entryHref } from "@/lib/navigation";

/* The hero's background: Aurora, soft curtains of light, faint, fading in under the header and out above the window. Each page of the site has a look of its own (sign-in Silk, sign-up Contours). */
const HERO_LOOK = "aurora" as const;

/* The home page's hero: the motto as the title, the one place on the site it appears, over two lines; the lede and the two ways in under it, then the product itself in its window, the app framed as a panel. Behind it a faint field of threads, one of the kit's shader looks, fading out toward the window. */

/* The window's own size: the product at this size is the product as a laptop shows it. */
const WIDTH = 1280;
/* Tall enough that the sidebar of the sample session fits without scrolling, so nothing in the still window shows a scroll edge. */
const HEIGHT = 840;

export type HomeHeroProps = {
  className?: string;
};

export function HomeHero({ className }: HomeHeroProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState<HeroPaper | undefined>(undefined);
  useWheelThrough(frame);
  const press = useCallback((tab: HTMLElement) => {
    const [controls, id] = tab.id.split("-tab-");
    if (controls === heroPaperControls) setPaper(id as HeroPaper);
  }, []);
  usePressThrough(frame, press);
  const forgetPaper = useCallback(() => setPaper(undefined), []);
  return (
    <section aria-labelledby="axya-hero-title" className={`relative isolate min-w-0 pt-[clamp(56px,7cqi,104px)] ${className ?? ""}`}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[min(860px,92%)] overflow-hidden mask-[linear-gradient(to_bottom,transparent,black_22%,black_55%,transparent)] [&>*]:absolute [&>*]:inset-0">
        <ShaderLayer look={HERO_LOOK} intensity={0.4} grain={0} speed={0.35} />
      </div>
      <div className="site-container">
        <div className="flex flex-col items-center text-center">
          <h1 id="axya-hero-title" className="m-0 text-[clamp(40px,5.3cqi,78px)] font-semibold leading-[1.02] tracking-[-0.035em] text-balance text-foreground">
            Research at the
            <br />
            speed of thought
          </h1>
          <p className="site-lede mt-7! text-[clamp(17px,1.45cqi,20px)]!">Ask about your papers. Get answers you can check.</p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <SiteAction size="lg" href={entryHref("sign-up")}>
              Start researching
              <ArrowRight aria-hidden="true" />
            </SiteAction>
            <SiteAction size="lg" variant="raised" href={axyaPages.features.path}>
              See every feature
            </SiteAction>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-[clamp(40px,4.5cqi,64px)] w-full max-w-(--page-width) px-[clamp(24px,4cqi,32px)]">
        <div ref={frame} className="@container/hero-window data-pointing:cursor-pointer">
          <SiteWindow look="app" width={WIDTH} height={HEIGHT} fade={false} className="[--site-window-scale:calc(100cqw/1280px)]" label="Axya's chat page: a reader asks why the smallest gap between eigenvalues is of order n to the minus four thirds, Axya answers with the mathematics typeset, a citation, and a graph, and the cited paper opens in the reader beside the chat on the marked passage.">
            <HeroChat paper={paper} onLoop={forgetPaper} />
          </SiteWindow>
        </div>
      </div>
    </section>
  );
}
