"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Source, chatBubble } from "@razzui/ui/chat/Conversation";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { TransitionPanel } from "@razzui/ui/motion/TransitionPanel";
import { plainMath } from "@razzui/ui/content/Math";
import { CitedReply } from "@/components/products/axya/CitedReply";
import { PaperSheet } from "@/components/products/axya/site/PaperSheet";
import { SiteComposer } from "@/components/products/axya/site/SiteComposer";
import { HomeSection, homeStage } from "@/components/products/axya/site/HomeParts";
import { axyaSiteAnswer, axyaSiteQuestion, axyaSiteSources, type AxyaSiteSource } from "@/lib/axya/Site";
import { entryHref } from "@/lib/navigation";
import { demoChatTitle } from "@/data/axya-demo";

/* Sources that open on the passage: one surface split as the chat page is, the answer on one side and the reader on the other. Every claim in the answer names its paper; hovering or focusing a name reads the passage, and Open page on its card (or a source under the answer) brings that paper to the front of the reader, scrolled to the passage, which flashes as the reader's does. Each half has the same header row: the chat's title over the answer, and the open papers as tabs over the reader, with the page tools under them. Live, fed by lib/axya/Site.ts, calling nothing. */

const sheet = (source: AxyaSiteSource) => ({ title: source.title, byline: source.detail, before: source.before, passage: source.passage, after: source.after });
const yearOf = (source: AxyaSiteSource) => source.detail.split(", ").pop() ?? "";
/* The citation card shows its passage as text, so the passages it reads have their TeX written out plainly; the page in the reader keeps it typeset. */
const cardSources = axyaSiteSources.map((source) => ({ ...source, passage: plainMath(source.passage) }));

export function SourcesStage() {
  const [open, setOpen] = useState(axyaSiteSources[1].key);
  const [pulse, setPulse] = useState(0);
  const current = axyaSiteSources.find((source) => source.key === open) ?? axyaSiteSources[0];
  const show = (source: AxyaSiteSource) => {
    setOpen(source.key);
    setPulse((count) => count + 1);
  };
  return (
    <div className={`${homeStage} grid grid-cols-1 @min-[900px]/site:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`}>
      <div className="flex min-w-0 flex-col">
        <div className="flex h-12 shrink-0 items-center border-b border-line px-5">
          <span className="min-w-0 truncate font-medium">{demoChatTitle}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-6 p-[clamp(20px,3.2cqi,40px)]">
        <div className="flex justify-end">
          <div className={`max-w-[88%] px-4 py-3 ${chatBubble}`}>{axyaSiteQuestion}</div>
        </div>
        <CitedReply text={axyaSiteAnswer} sources={cardSources} onOpenSource={show} idPrefix="axya-home-sources" />
        <div className="flex flex-col gap-1.5 border-t border-line pt-4">
          <p className="m-0 font-medium text-muted-foreground">Sources</p>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Sources">
            {axyaSiteSources.map((source) => (
              <Source key={source.key} title={source.title} detail={yearOf(source)} onOpen={() => show(source)} />
            ))}
          </ul>
        </div>
          {/* The chat's message box at its foot, as the chat page has it: the half reads as the chat, not as an answer floating in a box. */}
          <div aria-hidden="true" inert className="mt-auto pt-2">
            <SiteComposer />
          </div>
        </div>
      </div>
      <div className="flex min-w-0 flex-col border-t border-line bg-panel @min-[900px]/site:border-s @min-[900px]/site:border-t-0">
        {/* The reader's header is its open papers, so the two halves' headers stand level; the page tools sit under it. */}
        <div className="flex h-12 shrink-0 items-center border-b border-line px-3">
          <TabStrip label="Open papers" controls="axya-home-paper" items={axyaSiteSources.map((source) => ({ id: source.key, label: source.file }))} value={open} onChange={setOpen} size="sm" />
        </div>
        <div className="flex h-10 shrink-0 items-center gap-1 px-2" inert>
          <Button icon variant="quiet" aria-label="Previous page">
            <ChevronLeft />
          </Button>
          <span className="muted type-tiny tabular-nums">Page 1</span>
          <Button icon variant="quiet" aria-label="Next page">
            <ChevronRight />
          </Button>
          <span className="mx-1 h-4 w-px bg-line" />
          <Button icon variant="quiet" aria-label="Zoom out">
            <ZoomOut />
          </Button>
          <Button icon variant="quiet" aria-label="Zoom in">
            <ZoomIn />
          </Button>
        </div>
        <div id="axya-home-paper" role="tabpanel" aria-labelledby={`axya-home-paper-tab-${current.key}`} className="min-w-0 px-[clamp(12px,2cqi,24px)] pb-[clamp(12px,2cqi,24px)]">
          <TransitionPanel value={open}>
            {(key) => {
              const source = axyaSiteSources.find((entry) => entry.key === key) ?? axyaSiteSources[0];
              return <PaperSheet page={sheet(source)} color="blue" pulse={key === open ? pulse : 0} rest={4} className="rounded-(--radius-card)" />;
            }}
          </TransitionPanel>
        </div>
      </div>
    </div>
  );
}

export function HomeSources() {
  return (
    <HomeSection
      id="sources"
      title="Every claim opens on its passage"
      lede="Every answer points to the sentence it came from, and opens the paper there."
    >
      <SourcesStage />
    </HomeSection>
  );
}
