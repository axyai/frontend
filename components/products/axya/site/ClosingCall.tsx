"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "@razzui/ui/icons";
import { ContextChipList } from "@/components/products/axya/ContextChip";
import { ShaderLayer } from "@razzui/ui/backgrounds/ShaderBackground";
import { SiteComposer } from "@/components/products/axya/site/SiteComposer";
import { homeStage } from "@/components/products/axya/site/HomeParts";
import { SiteAction, useReveal } from "@/components/site/Site";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import type { ContextItem } from "@/lib/axya/ContextItems";
import { axyaPages, axyaSiteSources } from "@/lib/axya/Site";
import { entryHref } from "@/lib/navigation";

/* The last call before the footer: one stage across the site's column with a faint shader of its own (Light rays, falling onto the composer; the hero has Aurora), the invitation set large and centered with one short sentence, then the chat's composer as the app draws it, solid, with the two papers the page has been reading attached and a question being typed, held, and erased for the next one, as a person starts; under it Start researching and the second way in, both at the site's large size. The questions are real ones a reader of those papers might ask. The typing runs only under Full motion while the stage is in view; under Reduced and Off the first question stands still. The composer is hidden from assistive technology and out of the tab order. */

const questions = [
  "Is the smoothness assumption in Bourgade's theorem on extreme gaps necessary?",
  "Summarize the proof of the local semicircle law in five steps.",
  "Compare the Erdős–Yau and Tao–Vu routes to bulk universality.",
  "Which results extend Montgomery's pair correlation to higher correlations of zeta zeros?",
];

const attached: ContextItem[] = axyaSiteSources.map((source) => ({ id: `cc-${source.key}`, kind: "pdf", text: source.file, fileName: source.file, preview: source.title }));

/* Types a question, holds it, erases it, and goes on to the next, while `running`. */
function useTypedQuestion(running: boolean) {
  const [state, setState] = useState({ index: 0, length: questions[0].length });
  useEffect(() => {
    if (!running) return;
    let index = 0;
    let length = questions[0].length;
    let phase: "hold" | "erase" | "type" = "hold";
    let timer = 0;
    const tick = () => {
      if (phase === "hold") phase = "erase";
      else if (phase === "erase") {
        length = Math.max(0, length - 2);
        if (length === 0) {
          index = (index + 1) % questions.length;
          phase = "type";
        }
      } else {
        length += 1;
        if (length >= questions[index].length) phase = "hold";
      }
      setState({ index, length });
      timer = window.setTimeout(tick, phase === "hold" ? 2600 : phase === "erase" ? 16 : 34 + ((length * 7) % 5) * 9);
    };
    timer = window.setTimeout(tick, 2600);
    return () => window.clearTimeout(timer);
  }, [running]);
  return running ? questions[state.index].slice(0, state.length) : questions[0];
}

/* `secondary` is the second way in; See pricing unless the page is the pricing page. */
export function ClosingCall({ secondary = { label: "See pricing", href: axyaPages.pricing.path } }: { secondary?: { label: string; href: string } }) {
  const ref = useReveal<HTMLElement>();
  const stage = useRef<HTMLDivElement>(null);
  const { motion } = useAppearance();
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const element = stage.current;
    if (!element || motion !== "full") return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.3 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [motion]);
  const text = useTypedQuestion(motion === "full" && inView);

  return (
    <section ref={ref} aria-labelledby="axya-closing-title" className="site-section min-w-0 py-(--site-section) [.site-section+&]:pt-0">
      <div className="site-container">
        <div ref={stage} className={`${homeStage} @container/closing flex flex-col items-center px-[clamp(20px,5cqi,64px)] py-[clamp(56px,8cqi,104px)]`}>
          <div aria-hidden="true" className="absolute inset-0 -z-10 mask-[linear-gradient(to_bottom,black,transparent_85%)] [&>*]:absolute [&>*]:inset-0">
            <ShaderLayer look="light-rays" intensity={0.35} grain={0} speed={0.3} />
          </div>
          <div className="flex flex-col items-center gap-4 text-center">
            <h2 id="axya-closing-title" className="m-0 text-[clamp(32px,4.4cqi,52px)] font-semibold leading-[1.05] tracking-[-0.03em] text-foreground">
              Bring your next question
            </h2>
            <p className="site-lede mx-auto!">Start free with your own papers.</p>
          </div>
          <div aria-hidden="true" inert className="mt-12 w-full max-w-[640px]">
            <SiteComposer text={text} context={<ContextChipList items={attached} label="Context for this message" />} className="bg-panel shadow-(--popover-shadow)" />
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <SiteAction size="lg" href={entryHref("sign-up")}>
              Start researching
              <ArrowRight aria-hidden="true" />
            </SiteAction>
            <SiteAction size="lg" variant="raised" href={secondary.href}>
              {secondary.label}
            </SiteAction>
          </div>
        </div>
      </div>
    </section>
  );
}
