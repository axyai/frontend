"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { ClosingCall } from "@/components/products/axya/site/ClosingCall";
import { FusionStage, ResearchStage, TogetherStage } from "@/components/products/axya/site/FeatureStages";
import { ReadingStage } from "@/components/products/axya/site/HomeReading";
import { SourcesStage } from "@/components/products/axya/site/HomeSources";
import { NearView } from "@/components/products/axya/site/NearView";
import { PageHeader } from "@/components/products/axya/site/PageHeader";
import { PapersStage } from "@/components/products/axya/site/PapersStage";
import { SiteAction, SiteSection } from "@/components/site/Site";
import { entryHref } from "@/lib/navigation";

/* Axya's /features: what a researcher gets, one benefit at a time, in the order the work goes (ask, search, compare, read, check, find, keep working, share), each part one title, one line, and a working piece of the product at the column's full width, starting at the header's left edge. An answer is always shown inside the frame of a chat. The parts carry the ids the header's menu and the footer link to. What has no piece to show closes the page as plain rows of a name and a line. The heavy pieces (every kind of answer, the desk) load as they come near. */

const loading = () => null;
const ArtifactGallery = dynamic(() => import("@/components/products/axya/site/LiveStages").then((module) => module.ArtifactGallery), { ssr: false, loading });
const DeskStage = dynamic(() => import("@/components/products/axya/site/DeskStage").then((module) => module.DeskStage), { ssr: false, loading });

/* A stage that is a chat keeps the column's width, its strip starting at the column's edge like the title over it. */
const wide = "items-start! [&>[role=tabpanel]]:max-w-none";

const parts: { id: string; title: string; lede: string; stage: ReactNode }[] = [
  { id: "chats", title: "Citations you can open", lede: "Every claim links to the passage it came from, in your own papers.", stage: <SourcesStage /> },
  { id: "research", title: "Answers from the web and the literature", lede: "Axya reads papers and pages before it answers, and deep research turns a hard question into a cited report.", stage: <ResearchStage className={wide} /> },
  { id: "fusion", title: "Several models on one question", lede: "Fusion asks them together and writes one answer that shows where they agreed and where they did not.", stage: <FusionStage className="max-w-none" /> },
  { id: "pdf-reading", title: "Read with the chat beside you", lede: "Highlight a passage, comment on it, and send it into your next question.", stage: <ReadingStage /> },
  {
    id: "artifacts",
    title: "More than text in an answer",
    lede: "Plots, molecules, diagrams, tables, circuits, and proofs, each drawn in the answer and ready to work with.",
    stage: (
      <NearView minHeight="700px" className="w-full">
        <ArtifactGallery className={wide} />
      </NearView>
    ),
  },
  { id: "papers", title: "Find any paper and keep it", lede: "One search across five scholarly indexes, and a library that writes your citations.", stage: <PapersStage className="max-w-none" /> },
  {
    id: "panels",
    title: "Notes, graphs, and code beside the chat",
    lede: "Turn an answer into something you keep working on, with every version saved.",
    stage: (
      <NearView minHeight="720px" className="w-full">
        <DeskStage />
      </NearView>
    ),
  },
  { id: "projects", title: "Projects you share", lede: "Keep a line of work in one project, invite your group, and ask in the same chat, live.", stage: <TogetherStage className="max-w-none" /> },
];

const more: { id: string; title: string; line: string }[] = [
  { id: "dictation", title: "Dictation", line: "Say your question and Axya writes it down." },
  { id: "audio", title: "Audio recordings", line: "Record a lecture or a seminar and ask about anything that was said." },
  { id: "video", title: "Video analysis", line: "Give Axya a recorded talk and ask about any moment in it." },
  { id: "connections", title: "Connections", line: "Bring in your files from GitHub, Google Drive, Dropbox, and OneDrive, and your library from Zotero." },
  { id: "animations", title: "Animations by Thry", line: "Ask to see an idea move, and the answer plays it." },
  { id: "texer", title: "TeXeR", line: "Write the paper itself in TeXeR, included from Pro." },
  { id: "keys", title: "Your own keys", line: "Answers on your own provider key never count against your plan." },
  { id: "notifications", title: "Notifications", line: "Invitations and finished reports reach you in the app and by email." },
  { id: "trash", title: "Stars and trash", line: "Star what you return to, and get back anything you delete for 30 days." },
  { id: "security", title: "Two-factor sign-in", line: "A code by email, an authenticator app, and every device listed." },
];

export function AxyaFeaturesPage() {
  return (
    <>
      <PageHeader
        title="Everything Axya does"
        stack
        lede="One place to ask, read, check, and write up your research."
        actions={
          <>
            <SiteAction size="lg" href={entryHref("sign-up")}>Start researching</SiteAction>
            <SiteAction size="lg" variant="raised" href={entryHref("axya-pricing")}>
              See pricing
            </SiteAction>
          </>
        }
      />
      {parts.map((part, index) => (
        <SiteSection key={part.id} id={part.id} title={part.title} lede={part.lede} className={index === 0 ? "scroll-mt-24 pt-[clamp(24px,4cqi,56px)]" : "scroll-mt-28"}>
          {part.stage}
        </SiteSection>
      ))}
      <SiteSection id="more" title="Also in Axya" className="scroll-mt-28">
        <ul className="m-0 grid list-none grid-cols-1 gap-x-16 p-0 @min-[760px]/site:grid-cols-2">
          {more.map((entry) => (
            <li key={entry.id} id={entry.id} className="flex min-w-0 scroll-mt-28 flex-col gap-1 border-t border-line py-5">
              <h3 className="site-heading-2">{entry.title}</h3>
              <p className="site-small text-[15px]!">{entry.line}</p>
            </li>
          ))}
        </ul>
      </SiteSection>
      <ClosingCall />
    </>
  );
}
