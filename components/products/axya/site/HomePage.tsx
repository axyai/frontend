"use client";

import dynamic from "next/dynamic";
import { ArrowRight } from "@razzui/ui/icons";
import { ClosingCall } from "@/components/products/axya/site/ClosingCall";
import { HomeBento } from "@/components/products/axya/site/HomeBento";
import { HomeHero } from "@/components/products/axya/site/HomeHero";
import { HomeSection } from "@/components/products/axya/site/HomeParts";
import { HomeSources } from "@/components/products/axya/site/HomeSources";
import { NearView } from "@/components/products/axya/site/NearView";
import { PapersStage } from "@/components/products/axya/site/PapersStage";
import { SiteAction, SiteFaq } from "@/components/site/Site";
import { axyaFaq, axyaPages, axyaPartHref } from "@/lib/axya/Site";

/* Axya's home page, inside the site frame (site/SiteFrame.tsx). Every section has one shape (a centered title and sentence, then a working piece of the product). Only three places ask the visitor to do something: the hero, one link under the three sections about answers, and the closing call; a button under every section was too much, while the piece's layout changes from section to section so the page has a rhythm: the hero, with the motto and Axya's chat page playing a research scene in a wide window; citations that open the reader on the passage, one surface split in two; highlights and comments, split the other way; proofs to step through, one at a time; two circuits side by side; physics plots, one at a time; the desk beside the chat, as a window; paper search, as a list; the rest of a line of work, as a bento; the questions; and the closing call. The heavy pieces (the proof checkers, the quantum simulation, the plots, the desk) load only as their section comes near (site/NearView.tsx), each in a box that already holds its room, so the first screen never waits for them and nothing shifts when they arrive. The home page shows no prices; the header and the footer lead to them. */

const loading = () => null;
const AnswersStage = dynamic(() => import("@/components/products/axya/site/LiveStages").then((module) => module.AnswersStage), { ssr: false, loading });
const DeskStage = dynamic(() => import("@/components/products/axya/site/DeskStage").then((module) => module.DeskStage), { ssr: false, loading });

export function AxyaHomePage() {
  return (
    <div className="flex w-full min-w-0 flex-col [--site-section:clamp(80px,10.5cqi,148px)]">
      <HomeHero />
      <HomeSources />
      <HomeSection
        id="answers"
        title="Answers that show their work"
        lede="Proofs, circuits, and plots you can check, with the mathematics typeset."
      >
        <NearView minHeight="700px">
          <AnswersStage
            action={
              <SiteAction variant="quiet" href={axyaPartHref("artifacts")}>
                See every kind
                <ArrowRight aria-hidden="true" />
              </SiteAction>
            }
          />
        </NearView>
      </HomeSection>
      <HomeSection
        id="desk"
        title="Keep working beside the conversation"
        lede="Turn an answer into a note, a graph, or code, and keep working on it."
      >
        <NearView minHeight="720px">
          <DeskStage />
        </NearView>
      </HomeSection>
      <HomeSection
        id="papers"
        title="Find the paper, keep it, ask about it"
        lede="Search the literature, keep what matters, and bring any paper into the conversation."
      >
        <PapersStage />
      </HomeSection>
      <HomeBento />
      <SiteFaq
        id="questions"
        title="Frequently asked questions"
        questions={axyaFaq}
      />
      <ClosingCall secondary={{ label: "See every feature", href: axyaPages.features.path }} />
    </div>
  );
}
