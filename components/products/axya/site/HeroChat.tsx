"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, FilePlus, StickyNote, ZoomIn, ZoomOut } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Message, MessageMarkdown, MessageText, Reasoning } from "@razzui/ui/chat/Conversation";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { EditableTitle } from "@razzui/ui/inputs/EditableTitle";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { DiagramArtifact } from "@/components/products/axya/Artifacts";
import { CommentCard } from "@/components/products/axya/CommentCard";
import { ReplyArtifact } from "@/components/products/axya/ReplyArtifacts";
import { AxyaShell } from "@/components/products/axya/Shell";
import { deskCard } from "@/components/products/axya/panels/PanelDesk";
import { KindGlyph } from "@/components/products/axya/panels/PanelParts";
import { SiteComposer } from "@/components/products/axya/site/SiteComposer";
import { PaperSheet } from "@/components/products/axya/site/PaperSheet";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { cn } from "@razzui/ui/lib/utils";
import { demoChatTitle, demoCitedPage, demoConversation, demoFollowUp, demoLeanFollowUp, demoPlanFollowUp, demoReader, demoReaderPage } from "@/data/axya-demo";

/* Axya's chat page as the hero's window shows it: the app's own shell (components/products/axya/Shell.tsx) in the floating style everyone starts with, on the sample session, so its sidebar, search, header, and desk are the app's; the chat's title (the star, the bell, and the chat's menu do nothing in a picture, so they are left out); and the desk open on the PDF reader in the desk's card, playing a short research scene on a loop, in three versions taken in turn: the reader types a follow-up (in TeX, why the smallest gap is of order n^(-4/3); a Lean proof that the first n odd numbers sum to n squared; the plan of Bourgade's proof), sends it, Axya thinks, and the answer streams back with its mathematics typeset and what it needs beside the words (a graph and a citation; Lean 4 with its goals; the proof's plan as a diagram and its citations); then, where the answer cites, the pointer presses the citation and the reader opens the paper on the passage it rests on, marked. Every part is the product's own (the shell, the thread's messages, reasoning, Markdown with KaTeX and citation chips, the reply's artifacts, the paper, the comment) or drawn with its classes (the composer, without the research modes the app does not have), fed by the fixtures in data/axya-demo.ts; nothing calls an API. The paper tabs switch when pressed (the host passes presses through, see useWheelThrough.ts), and the thread and the reader scroll under the wheel; a paper the visitor chose stays in front. It runs only while it is on screen, and under Reduced and Off it is the scene's last frame, still. */

export type HeroPaper = "bourgade" | "ben-arous";
type Paper = HeroPaper;
/* The desk opens on the reader only; the older hero (components/products/axya/AxyaHero.tsx, no longer on the site) still names panes, so the names stay. */
export type HeroPane = "pdf" | "note" | "graph" | "code";

const papers: { id: Paper; label: string }[] = [
  { id: "bourgade", label: demoReaderPage.paper.file },
  { id: "ben-arous", label: demoCitedPage.paper.file },
];

/* The press-through id: TabStrip names each tab `${controls}-tab-${id}`. */
export const heroPaperControls = "axya-hero-paper";

const ignore = () => undefined;
const [firstQuestion, firstReply] = demoConversation;
/* The two scenes, one per loop in turn: the follow-up typed, the reply that streams back, the citation the pointer presses, and the paper open before and after it. */
const scripts: readonly { typed: string; reply: (typeof demoConversation)[number]; chip: string | null; rest: HeroPaper; opens: HeroPaper }[] = [
  { typed: demoFollowUp.typed, reply: demoFollowUp.reply, chip: "Source 1", rest: "bourgade", opens: "ben-arous" },
  { typed: demoLeanFollowUp.typed, reply: demoLeanFollowUp.reply, chip: null, rest: "ben-arous", opens: "ben-arous" },
  { typed: demoPlanFollowUp.typed, reply: demoPlanFollowUp.reply, chip: "Source 2", rest: "ben-arous", opens: "bourgade" },
];

/* The desk's header on the plate, as the chat page's is while the reader is open: the switcher naming what is shown. */
function DeskSwitcher() {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <Button variant="quiet" className="min-w-0 max-w-full shrink gap-2 px-2" aria-label="PDF reader. Choose what to show">
        <KindGlyph kind="pdf" />
        <Clamp className="min-w-0 font-medium">PDF reader</Clamp>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
    </div>
  );
}

/* The desk's body open on the PDF reader, drawn as the app's reader is (components/products/axya/PdfPanel.tsx) in the desk's floating card: the open papers as tabs with Add a PDF and Annotations beside them, the page tools under them, and the page itself. */
function Reader({ paper, pulse, pulsed, scrollRef }: { paper: Paper; pulse: number; pulsed: Paper | "none"; scrollRef: RefObject<HTMLDivElement | null> }) {
  const cited = paper === "ben-arous";
  const page = cited ? demoCitedPage : demoReaderPage;
  return (
    <section aria-label="PDF reader" className={deskCard}>
      <div className="flex h-(--control-height) shrink-0 items-center gap-1 px-3">
        <div className="min-w-0 flex-1">
          <TabStrip label="Open papers" size="sm" controls={heroPaperControls} items={papers} value={paper} onChange={ignore} />
        </div>
        <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" aria-label="Add a PDF">
          <FilePlus />
        </Button>
        <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" aria-label="Annotations">
          <StickyNote />
        </Button>
      </div>
      <div className="flex h-(--control-height) shrink-0 items-center gap-0.5 border-b border-b-line px-2">
        <Button icon variant="quiet" className="size-8 min-h-8" aria-label="Previous page">
          <ChevronLeft />
        </Button>
        <span className="muted px-1 type-tiny tabular-nums">1 / 24</span>
        <Button icon variant="quiet" className="size-8 min-h-8" aria-label="Next page">
          <ChevronRight />
        </Button>
        <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
        <Button icon variant="quiet" className="size-8 min-h-8" aria-label="Zoom out">
          <ZoomOut />
        </Button>
        <Button icon variant="quiet" className="size-8 min-h-8" aria-label="Zoom in">
          <ZoomIn />
        </Button>
        <span className="flex-1" />
        <span aria-label="Highlight color: yellow" className="me-2 size-4 rounded-full border border-[color-mix(in_oklch,var(--highlight-yellow)_70%,var(--foreground))] bg-(--highlight-yellow)" />
      </div>
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto bg-panel px-5 pt-3 pb-6 [scrollbar-width:thin]">
        <PaperSheet
          key={paper}
          page={{ title: page.paper.title, byline: `${page.paper.authors}, ${page.paper.venue}`, before: page.before, passage: page.passage, after: page.after }}
          color={cited ? "blue" : "yellow"}
          pulse={paper === pulsed ? pulse : 0}
          rest={14}
          aside={
            cited ? undefined : (
              <div className="my-2 w-[86%] self-end rounded-(--radius-tray) border border-line bg-panel p-1 text-foreground shadow-(--popover-shadow) [font-family:var(--font-sans)]">
                <CommentCard readOnly currentUser={demoReader.name} highlight={{ id: "c1", pageNumber: 1, text: demoReaderPage.passage, tone: "yellow", note: demoReaderPage.comment.note, isComment: true, createdBy: demoReaderPage.comment.author, createdAt: demoReaderPage.comment.createdAt }} onColor={ignore} onEdit={ignore} onDelete={ignore} onCopy={ignore} onAddToChat={ignore} />
              </div>
            )
          }
        />
      </div>
    </section>
  );
}

/* The scene, as the steps it passes through. */
type Step = "rest" | "typing" | "thinking" | "streaming" | "drawn" | "pointing" | "pressed" | "opened";
const order: Step[] = ["rest", "typing", "thinking", "streaming", "drawn", "pointing", "pressed", "opened"];
/* How long each step holds before the next, in ms; typing and streaming end when their text has arrived. */
const hold: Record<Step, number> = { rest: 1400, typing: 700, thinking: 1500, streaming: 900, drawn: 900, pointing: 900, pressed: 350, opened: 8000 };

type Scene = { step: Step; typed: number; streamed: number; pulse: number; script: number };
const start: Scene = { step: "rest", typed: 0, streamed: 0, pulse: 0, script: 0 };
const last: Scene = { step: "opened", typed: scripts[0].typed.length, streamed: scripts[0].reply.text.length, pulse: 0, script: 0 };

/* The streamed reply arrives a few words at a time, as a model's text does. */
function nextWords(text: string, from: number, words: number) {
  let at = from;
  for (let count = 0; count < words && at < text.length; count++) {
    const space = text.indexOf(" ", at + 1);
    at = space < 0 ? text.length : space;
  }
  return at;
}

/* `paper` is the visitor's choice, passed through from a press on the window; left out, the scene decides. `onLoop` is called as the scene starts over, so the host can forget it. */
export function HeroChat({ paper: chosenPaper, onLoop }: { pane?: HeroPane; paper?: Paper; onLoop?: () => void } = {}) {
  const { motion } = useAppearance();
  const still = motion !== "full";
  const root = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const followUp = useRef<HTMLDivElement>(null);
  const reader = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<Scene>(start);
  const [visible, setVisible] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const shown = still ? last : scene;
  const script = scripts[shown.script];
  const reply = script.reply;
  const index = order.indexOf(shown.step);
  const sent = index >= order.indexOf("thinking");
  const answering = index >= order.indexOf("streaming");
  const opened = index >= order.indexOf("opened");
  /* The scene opens the cited paper unless the visitor picked a paper themselves. */
  const paper: Paper = chosenPaper ?? (opened ? script.opens : script.rest);

  /* Runs only while the window is on screen. */
  useEffect(() => {
    const element = root.current;
    if (!element || still) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [still]);

  /* The clock: each step schedules the next; typing and streaming tick until their text is in. */
  useEffect(() => {
    if (still || !visible) return;
    const { step, typed, streamed } = scene;
    const { typed: question, reply: answer } = scripts[scene.script];
    let delay = hold[step];
    let next: Scene | null = null;
    if (step === "typing" && typed < question.length) {
      delay = 32 + ((typed * 7) % 5) * 10;
      next = { ...scene, typed: typed + 1 };
    } else if (step === "streaming" && streamed < answer.text.length) {
      delay = 110;
      next = { ...scene, streamed: nextWords(answer.text, streamed, 3) };
    } else if (step === "opened") {
      next = { ...start, pulse: scene.pulse, script: (scene.script + 1) % scripts.length };
    } else {
      /* A reply with nothing to cite goes from its figure straight to the hold. */
      const following = step === "drawn" && !scripts[scene.script].chip ? "opened" : order[order.indexOf(step) + 1];
      next = { ...scene, step: following, pulse: following === "opened" && scripts[scene.script].chip ? scene.pulse + 1 : scene.pulse };
    }
    const timer = window.setTimeout(() => setScene(next), delay);
    return () => window.clearTimeout(timer);
  }, [scene, still, visible]);

  /* The thread follows the scene: back to the first answer's end at rest, and to the follow-up once it is sent. The page itself never scrolls. */
  useEffect(() => {
    const box = thread.current;
    if (!box) return;
    if (!sent) box.scrollTo({ top: box.scrollHeight, behavior: "instant" });
    else if (followUp.current) box.scrollTo({ top: followUp.current.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 20, behavior: still ? "instant" : "smooth" });
  }, [sent, still]);

  /* The pointer comes in from the composer, settles on the citation, and presses it. */
  useEffect(() => {
    const stage = root.current;
    if (still || !stage || (shown.step !== "pointing" && shown.step !== "pressed")) {
      setCursor(null);
      return;
    }
    const chip = [...stage.querySelectorAll<HTMLElement>("[data-hero-reply] button[data-tone=accent]")].find((element) => element.textContent?.trim() === script.chip);
    if (!chip) return;
    const frame = stage.getBoundingClientRect();
    const box = chip.getBoundingClientRect();
    const scale = frame.width / stage.offsetWidth || 1;
    setCursor({ x: (box.left - frame.left + box.width * 0.62) / scale, y: (box.top - frame.top + box.height * 0.7) / scale });
  }, [shown.step, still, script.chip]);

  /* The cited page opens on its passage: the panel scrolls (never the page) until the mark sits in its upper third. */
  useEffect(() => {
    const box = reader.current;
    if (!opened || !box || paper !== script.opens || !script.chip) return;
    const mark = box.querySelector("mark");
    if (!mark) return;
    const top = mark.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTo({ top: Math.max(0, top - box.clientHeight / 3), behavior: still ? "instant" : "smooth" });
  }, [opened, paper, still, script.opens, script.chip]);

  /* A new loop puts back what the visitor changed. */
  useEffect(() => {
    if (scene.step === "rest" && !still) onLoop?.();
  }, [scene.step, still, onLoop]);

  const typing: ReactNode = shown.step === "typing" ? script.typed.slice(0, shown.typed) : sent ? "" : undefined;

  return (
    <div ref={root} className="relative h-full min-h-0 w-full bg-background text-foreground">
      {/* The real shell, in the style everyone starts with (floating), on the sample session (lib/axya/SidebarState.ts): its sidebar, search, header, and desk are the app's own; only the thread and the reader are the scene's. */}
      <AxyaShell
        active="chat"
        selectedChatId="c1"
        toasts={false}
        navigationFit="inline"
        /* The header carries the chat's title only: the star, the bell, and the chat's menu do nothing in a still picture, so they are left out. */
        bell={false}
        navigation={<EditableTitle label="Chat title" renameLabel="Rename chat" value={demoChatTitle} onChange={ignore} />}
        defaultRightOpen
        defaultRightWidth={492}
        right={{ title: "Panels", header: <DeskSwitcher />, body: <Reader paper={paper} pulse={still ? 0 : shown.pulse} pulsed={script.chip ? script.opens : "none"} scrollRef={reader} /> }}
      >
        <div className="flex h-full min-h-0 flex-col">
        <div ref={thread} className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
          <div className="mx-auto flex w-full max-w-[680px] flex-col gap-6 px-6 pt-6 pb-10">
            <Message from="user">
              <MessageText text={firstQuestion.text} />
            </Message>
            <Message from="assistant">
              <Reasoning duration={firstReply.reasoningSeconds}>{firstReply.reasoning}</Reasoning>
              <MessageMarkdown text={firstReply.text} sources={firstReply.sources} idPrefix="axya-hero-first" />
            </Message>
            {sent && (
              <div ref={followUp} className="flex min-h-[520px] flex-col gap-6">
                <Message from="user">
                  <MessageText text={script.typed} />
                </Message>
                <Message from="assistant">
                  <Reasoning duration={reply.reasoningSeconds} streaming={!answering}>
                    {reply.reasoning}
                  </Reasoning>
                  {answering && (
                    <div data-hero-reply="">
                      <MessageMarkdown text={reply.text.slice(0, shown.streamed)} streaming={shown.step === "streaming"} sources={reply.sources} idPrefix="axya-hero-reply" />
                    </div>
                  )}
                  {index >= order.indexOf("drawn") && reply.artifacts?.[0] && (
                    <div className="motion-full:[animation:popover-enter_var(--motion-fade-duration)_var(--motion-ease)]">
                      {reply.artifacts[0].type === "diagram" ? <DiagramArtifact content={reply.artifacts[0].content} /> : <ReplyArtifact artifact={reply.artifacts[0]} />}
                    </div>
                  )}
                </Message>
              </div>
            )}
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[680px] shrink-0 flex-col gap-2 px-6 pb-5">
          <SiteComposer text={typeof typing === "string" ? typing : undefined} />
        </div>
        </div>
      </AxyaShell>
      {cursor && (
        <span
          aria-hidden="true"
          className={cn("pointer-events-none absolute top-0 left-0 z-10 size-5 translate-x-(--cx) translate-y-(--cy) [transition:translate_700ms_var(--motion-ease)] starting:translate-x-[calc(var(--cx)+160px)] starting:translate-y-[calc(var(--cy)+260px)]", shown.step === "pressed" && "scale-90")}
          style={{ "--cx": `${cursor.x}px`, "--cy": `${cursor.y}px` } as CSSProperties}
        >
          <svg viewBox="0 0 20 20" className="size-5 drop-shadow-[0_2px_4px_rgb(0_0_0/0.35)]">
            <path d="M3 2.5 16 9.2l-5.7 1.6-2.6 5.4L3 2.5Z" className="fill-foreground stroke-background" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          {shown.step === "pressed" && <span className="absolute -top-2 -left-2 size-6 scale-150 rounded-full border-2 border-foreground opacity-0 transition-[opacity,scale] duration-500 ease-(--motion-ease) starting:scale-50 starting:opacity-100" />}
        </span>
      )}
    </div>
  );
}
