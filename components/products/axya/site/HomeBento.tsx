"use client";

import { Check } from "@razzui/ui/icons";
import { BrandMarks } from "@/components/BrandMarks";
import { BrandMark } from "@/components/products/Shared";
import { siteConfig } from "@/config/site";
import { chatBubble } from "@razzui/ui/chat/Conversation";
import { Loader } from "@razzui/ui/feedback/Loader";
import { BentoGrid, BentoTile } from "@razzui/ui/layout/BentoGrid";
import { AvatarGroup } from "@razzui/ui/people/Avatar";
import { PresenceStack, TypingIndicator } from "@razzui/ui/people/Presence";
import { CommentCard } from "@/components/products/axya/CommentCard";
import { LaneStack } from "@/components/products/axya/fusion/FusionParts";
import { HomeSection } from "@/components/products/axya/site/HomeParts";
import type { ContextItem } from "@/lib/axya/ContextItems";
import { cn } from "@razzui/ui/lib/utils";
import { demoPapers, demoPeople, demoProjects, demoReaderPage, demoTyping } from "@/data/axya-demo";

/* The pieces of the home page's feature bento (HomeBento, at the end of this file): each a still picture of a part of the product, built from the product's own components and the site's demo data. */

const projectPapers: ContextItem[] = [demoPapers.bourgade, demoPapers.benArousBourgade].map((paper) => ({ id: paper.file, kind: "pdf", text: paper.file, fileName: paper.file, preview: paper.title }));

const instructions = "Use the notation of Anderson, Guionnet, and Zeitouni. Cite the page a claim comes from, and say when an argument is a heuristic.";

/* A project as its page opens it: the name, who is in it, and what every chat in it starts from. */
function Project() {
  return (
    <div aria-hidden="true" inert className="flex w-full min-w-0 flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1 truncate font-semibold">{demoProjects[0].label}</span>
        <AvatarGroup people={demoPeople} size="xs" label="People in this project" />
      </div>
      <p className="m-0 rounded-(--radius) border border-line bg-background px-3 py-2.5 leading-[1.55]">{instructions}</p>
      <p className="m-0 type-small text-muted-foreground">{projectPapers.length} papers, 4 chats</p>
    </div>
  );
}

/* Each provider's mark in its own brand color, set by shared classes in app/globals.css because a brand's color is the brand's and does not follow the theme: Claude's clay for Anthropic, OpenAI's own monochrome (the page's ink), Gemini's blue spark with Google's red, yellow, and green at its points, Mistral's yellow-to-red bands, and DeepSeek's blue. */
const providers: { brand: string; name: string }[] = [
  { brand: "anthropic", name: "Anthropic" },
  { brand: "openai", name: "OpenAI" },
  { brand: "googlegemini", name: "Gemini" },
  { brand: "mistralai", name: "Mistral" },
  { brand: "deepseek", name: "DeepSeek" },
];

/* The providers a reader can bring a key from, as a plain row of their marks and names. */
export function Keys() {
  return (
    <ul aria-label="Providers" className="m-0 flex w-full min-w-0 list-none flex-wrap items-center gap-x-6 gap-y-3.5 p-0">
      {providers.map((provider) => (
        <li key={provider.brand} className="flex items-center gap-2">
          <BrandMark brand={provider.brand} paint className="size-[18px]" />
          <span>{provider.name}</span>
        </li>
      ))}
      <li className="text-muted-foreground">Any compatible server</li>
    </ul>
  );
}

const sourceLinks = [
  { id: "forgejo", mark: <BrandMarks.forgejo aria-hidden="true" className="size-[18px] shrink-0" />, name: "Forgejo", href: siteConfig.links.source },
  { id: "github", mark: <BrandMarks.gitHub aria-hidden="true" className="size-[18px] shrink-0" />, name: "GitHub mirror", href: siteConfig.links.github },
];

/* Several models answer, and the answer says where they part: Fusion's row of the models it fused, and one disagreement with the side the answer took. */
function FusionPiece() {
  const sides = [
    { providers: ["anthropic", "gemini"], who: "Claude Opus 5.5 and Gemini 2.5 Pro", claim: "The variance is exactly 1 for n ≥ 2", chosen: true },
    { providers: ["openai"], who: "GPT-6 Astra", claim: "The variance is 1 − 1/n", chosen: false },
  ];
  return (
    <div aria-hidden="true" inert className="flex w-full min-w-0 flex-col gap-4">
      <p className="m-0 flex min-w-0 items-center gap-2.5">
        <LaneStack labels={["A", "B", "C"]} providers={["anthropic", "openai", "gemini"]} />
        <span className="font-medium">Fused from 3 models</span>
        <span className="truncate text-muted-foreground">1 disagreement</span>
      </p>
      <div className="overflow-hidden rounded-(--radius-card) border border-line bg-card">
        <p className="m-0 border-b border-line px-4 py-3 font-medium">The models disagree on the variance</p>
        <ul className="m-0 list-none p-0">
          {sides.map((side) => (
            <li key={side.who} className="flex min-w-0 flex-col gap-1.5 border-t border-line px-4 py-3 first:border-t-0">
              <span className="flex min-w-0 items-center gap-2 type-small text-muted-foreground">
                <LaneStack labels={side.providers.map((_, index) => (["A", "B", "C"] as const)[index])} providers={side.providers} />
                <span className="min-w-0 truncate">{side.who}</span>
              </span>
              <span>{side.claim}</span>
              {side.chosen && (
                <span className="inline-flex items-center gap-1 type-small text-success">
                  <Check className="size-3.5" aria-hidden="true" />
                  The answer follows this
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* A passage marked in the reader, and the comment left on it, as the reader's comment card draws it. */
function HighlightPiece() {
  return (
    <div aria-hidden="true" inert className="flex w-full min-w-0 flex-col gap-3">
      <p className="m-0 rounded-(--radius-card) bg-(--paper) px-5 py-4 text-(--paper-ink) [font-family:var(--content-font-family,Georgia,serif)] leading-[1.6]">
        {demoReaderPage.before} <mark className="rounded-[2px] bg-(--highlight-yellow) px-0.5 text-inherit">{demoReaderPage.passage}</mark>
      </p>
      <div className="ms-auto w-[88%] rounded-(--radius-tray) border border-line bg-panel p-1 shadow-(--popover-shadow)">
        <CommentCard readOnly currentUser={demoReaderPage.comment.author} highlight={{ id: "bento", pageNumber: 1, text: demoReaderPage.passage, tone: "yellow", note: demoReaderPage.comment.note, isComment: true, createdBy: demoReaderPage.comment.author, createdAt: demoReaderPage.comment.createdAt }} onColor={ignore} onEdit={ignore} onDelete={ignore} onCopy={ignore} onAddToChat={ignore} />
      </div>
    </div>
  );
}

/* Deep research as it runs: what it has done and what it is doing. */
function ResearchPiece() {
  const steps = [
    { label: "Searched arXiv and OpenAlex", detail: "41 papers", done: true },
    { label: "Read the 12 most cited", detail: "312 pages", done: true },
    { label: "Writing the report", detail: "with sources", done: false },
  ];
  return (
    <ol aria-hidden="true" inert className="m-0 flex w-full min-w-0 list-none flex-col gap-3.5 p-0">
      {steps.map((step) => (
        <li key={step.label} className="flex min-w-0 items-center gap-3">
          <span className={cn("grid size-6 shrink-0 place-items-center rounded-full", step.done ? "bg-[color-mix(in_oklch,var(--success)_15%,transparent)] text-success" : "border border-line text-muted-foreground")}>
            {step.done ? <Check className="size-3.5" /> : <Loader size="sm" label="" />}
          </span>
          <span className="min-w-0 flex-1 truncate">{step.label}</span>
          <span className="shrink-0 type-small text-muted-foreground tabular-nums">{step.detail}</span>
        </li>
      ))}
    </ol>
  );
}

/* A chat shared with others: who is in it now, and someone answering. */
function TogetherPiece() {
  return (
    <div aria-hidden="true" inert className="flex w-full min-w-0 flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <PresenceStack people={demoPeople.map((person) => ({ ...person, status: "active" as const }))} label="In this chat" />
        <span className="type-small text-muted-foreground">3 here now</span>
      </div>
      <div className={`ms-auto max-w-[90%] px-4 py-3 ${chatBubble}`}>Does the bound hold for the edge, or only in the bulk?</div>
      <TypingIndicator names={demoTyping} />
    </div>
  );
}

/* A recorded lecture's transcript, with the line a search found. */
function LecturePiece() {
  const lines = [
    { at: "12:04", text: "So the gaps in the bulk are of order one over n." },
    { at: "12:31", text: "The smallest gap is much smaller, of order n to the minus four thirds.", found: true },
    { at: "13:02", text: "And that is where the smoothness assumption comes in." },
  ];
  return (
    <ul aria-hidden="true" inert className="m-0 flex w-full min-w-0 list-none flex-col gap-1 p-0">
      {lines.map((line) => (
        <li key={line.at} className={cn("flex min-w-0 gap-3 rounded-(--radius-item) px-2.5 py-2", line.found && "bg-surface")}>
          <span className="shrink-0 type-small text-muted-foreground tabular-nums">{line.at}</span>
          <span className="min-w-0">{line.text}</span>
        </li>
      ))}
    </ul>
  );
}

const ignore = () => undefined;

/* Where the source lives. */
function SourcePiece() {
  return (
    <ul aria-label="Where the source lives" className="m-0 flex w-full list-none flex-col gap-3.5 p-0">
      {sourceLinks.map((entry) => (
        <li key={entry.id} className="min-w-0">
          <a href={entry.href} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-2 rounded-(--radius-inset) text-foreground no-underline underline-offset-4 hover:underline">
            {entry.mark}
            <span>{entry.name}</span>
            <span className="truncate text-muted-foreground">{entry.href.replace(/^https?:\/\//, "")}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/* The rest of what Axya does, as one bento of feature cards: each card a working picture of the product over its title and one line. Two wide cards (several models in one answer; highlights and comments), then three (deep research; a chat shared live; a lecture's transcript), then three (projects; your own keys; the open source). */
export function HomeBento() {
  return (
    <HomeSection id="workspace" title="Everything a line of research needs" lede="Several models, your papers, your lectures, and the people you work with, in one place.">
      <BentoGrid variant="site" columns={6} rowHeight="auto" label="What else Axya does">
        <BentoTile caption="band" cols={3} title="Several models, one answer" description="Fusion asks the models you pick, compares what each claims, and says where they disagree.">
          <FusionPiece />
        </BentoTile>
        <BentoTile caption="band" cols={3} title="Highlights you can talk about" description="Mark a passage, leave a comment for the people in the project, or bring it into the chat.">
          <HighlightPiece />
        </BentoTile>
        <BentoTile caption="band" cols={2} title="Research that reads first" description="Deep research searches the literature and reads the papers before it writes, with every source kept.">
          <ResearchPiece />
        </BentoTile>
        <BentoTile caption="band" cols={2} title="Ask together" description="Share a chat, and everyone in it sees the answers arrive and who is typing.">
          <TogetherPiece />
        </BentoTile>
        <BentoTile caption="band" cols={2} title="Lectures you can search" description="Record a seminar, and its transcript joins the chat, every line found by a search.">
          <LecturePiece />
        </BentoTile>
        <BentoTile caption="band" cols={2} title="Projects that remember" description="Papers, instructions, and chats stay together for everyone you invite.">
          <Project />
        </BentoTile>
        <BentoTile caption="band" cols={2} title="Your keys, your models" description="Bring a key from the provider you already use, and answers on it never count against your plan.">
          <Keys />
        </BentoTile>
        <BentoTile caption="band" cols={2} title="The source is open" description="Read how Axya handles your papers and keys, line by line.">
          <SourcePiece />
        </BentoTile>
      </BentoGrid>
    </HomeSection>
  );
}
