"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Message, MessageMarkdown, Source, Sources } from "@razzui/ui/chat/Conversation";
import { ResearchReport, type ReportSection } from "@razzui/ui/chat/ResearchReport";
import type { ReferenceSource } from "@razzui/ui/content/References";
import { MathText } from "@razzui/ui/content/Math";
import { MessageSquare } from "@razzui/ui/icons";
import { TabStrip } from "@razzui/ui/navigation/Tabs";
import { Avatar, AvatarGroup } from "@razzui/ui/people/Avatar";
import { TypingIndicator } from "@razzui/ui/people/Presence";
import { fusionFences, fusionMarks } from "@/components/products/axya/fusion/FusionMarks";
import { FusionContext } from "@/components/products/axya/fusion/FusionParts";
import { FusionSummary } from "@/components/products/axya/fusion/FusionSummary";
import { homeStage, sitePiece } from "@/components/products/axya/site/HomeParts";
import type { DraftLabel, FusionRecord, StoredDraft } from "@/lib/axya/fusion/FusionFormat";
import { modelById } from "@/lib/axya/Models";
import { cn } from "@razzui/ui/lib/utils";
import { demoPeople, demoProjects } from "@/data/axya-demo";

/* The features page's own working pieces, each inside the frame of a chat so it reads as a conversation: an answer that searched papers and the web, a deep-research report, a fused answer with its support marks and a disagreement, and a chat two people share. Each is drawn by the chat's own components from fixtures in this file; nothing is asked, searched, or sent. The mathematics and the papers are real: Montgomery's pair correlation theorem (1973), Odlyzko's computations of the zeros (1987), Ben Arous and Bourgade on extreme gaps (2013), the rearrangements of the alternating harmonic series, and the rigidity of eigenvalues of Wigner matrices. */

/* A chat as the app frames it: its title over the thread. `end` sits at the far side of the title (who is here). */
export function ChatFrame({ title, end, children, className, bodyClassName }: { title: string; end?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <div className={cn(homeStage, "flex w-full min-w-0 flex-col", className)}>
      <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-line px-5">
        <MessageSquare aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate type-small font-medium">
          <MathText text={title} />
        </span>
        {end}
      </div>
      <div className={cn("flex min-w-0 flex-col px-[clamp(16px,4cqi,48px)] py-8", sitePiece, bodyClassName)}>
        <div className="mx-auto flex w-full max-w-[760px] min-w-0 flex-col gap-5">{children}</div>
      </div>
    </div>
  );
}

/* The person's turn, with its mathematics typeset. */
export function Asked({ text, by }: { text: string; by?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-end gap-1.5">
      {by && (
        <span className="inline-flex items-center gap-2 type-tiny text-muted-foreground">
          <Avatar name={by} size="xs" aria-hidden="true" role={undefined} />
          {by}
        </span>
      )}
      <Message from="user" className="w-full [&>div]:text-[14px]">
        <MathText text={text} />
      </Message>
    </div>
  );
}

const paper = (label: string, title: string, detail: string, snippet: string): ReferenceSource => ({ kind: "source", id: `site-${label}-${title}`, label, fileName: title, detail, snippet, tag: "Paper", tagTone: "indigo" });

const montgomery = (label: string) => paper(label, "The pair correlation of zeros of the zeta function", "Proceedings of Symposia in Pure Mathematics 24, 1973", "Assuming the Riemann hypothesis, the pair correlation of the zeros is found for a restricted class of test functions, and conjectured in general.");
const odlyzko = (label: string) => paper(label, "On the distribution of spacings between zeros of the zeta function", "Mathematics of Computation 48, 1987", "A numerical study of the spacings between zeros, far up the critical line, finds close agreement with the Gaussian unitary ensemble.");
const benArousBourgade = (label: string) => paper(label, "Extreme gaps between eigenvalues of random matrices", "Annals of Probability 41, 2013", "The smallest and largest gaps between eigenvalues are found, and compared with the extreme gaps between zeros of the Riemann zeta function.");
const encyclopedia = (label: string): ReferenceSource => ({ kind: "source", id: `site-${label}-web`, label, fileName: "Montgomery's pair correlation conjecture", detail: "en.wikipedia.org", snippet: "The conjecture is unproved in general; Montgomery's theorem covers part of the range, and computations of the zeros support the rest.", tag: "Web", tagTone: "teal", url: "https://en.wikipedia.org/wiki/Montgomery%27s_pair_correlation_conjecture", openLabel: "Open" });

const searched = {
  question: "Has Montgomery's pair correlation conjecture been proved?",
  answer: "Not in full. Assuming the Riemann hypothesis, Montgomery proved it for a restricted class of test functions [Source 1]. Beyond that range it is open [Source 2], though Odlyzko's computations near the $10^{12}$-th zero match the prediction closely [Source 3].",
  sources: [montgomery("Source 1"), encyclopedia("Source 2"), odlyzko("Source 3")],
};

const report: { question: string; title: string; sections: ReportSection[] } = {
  question: "What links the zeros of the zeta function to random matrices?",
  title: "Zeta zeros and random matrices",
  sections: [
    {
      id: "pairs",
      heading: "The pair correlation of the zeros",
      state: "done",
      body: "Assuming the Riemann hypothesis, Montgomery showed that pairs of normalized zeros are distributed with density $1 - \\left(\\frac{\\sin \\pi u}{\\pi u}\\right)^2$, for a restricted class of test functions [Source 1]. That is the pair correlation of the eigenvalues of a large matrix from the Gaussian unitary ensemble.",
      sources: [montgomery("Source 1")],
    },
    {
      id: "computation",
      heading: "Evidence from computation",
      state: "done",
      body: "Odlyzko computed the zeros near the $10^{12}$-th zero and found that the spacings between neighbours follow the Gaussian unitary ensemble closely [Source 2].",
      sources: [odlyzko("Source 2")],
    },
    {
      id: "extremes",
      heading: "The smallest and largest gaps",
      state: "done",
      body: "Ben Arous and Bourgade found the limiting laws of the extreme gaps between eigenvalues, with the smallest on the scale $n^{-4/3}$, and compared them with the extreme gaps between zeros of $\\zeta$ [Source 3].",
      sources: [benArousBourgade("Source 3")],
    },
  ],
};

const researchTabs = [
  { id: "search", label: "Search" },
  { id: "research", label: "Deep research" },
] as const;
type ResearchTab = (typeof researchTabs)[number]["id"];

/* Search and deep research, one chat at a time: an answer that read papers and a web page and cites each, and a finished research report with its contents and sources. */
export function ResearchStage({ className }: { className?: string }) {
  const [current, setCurrent] = useState<ResearchTab>("search");
  return (
    <div className={cn("flex w-full min-w-0 flex-col items-center gap-7", className)}>
      <TabStrip label="Ways to search" controls="axya-site-research" items={researchTabs.map((tab) => ({ id: tab.id, label: tab.label }))} value={current} onChange={setCurrent} />
      <div id="axya-site-research" role="tabpanel" aria-labelledby={`axya-site-research-tab-${current}`} className="w-full max-w-[920px] min-w-0">
        {current === "search" ? (
          <ChatFrame title="Pair correlation of zeta zeros">
            <Asked text={searched.question} />
            <MessageMarkdown text={searched.answer} sources={searched.sources} idPrefix="axya-site-searched" />
            <Sources count={searched.sources.length} defaultOpen>
              {searched.sources.map((source) => (
                <Source key={source.id} title={source.fileName} detail={`${source.tag}, ${source.detail}`} href={source.url} />
              ))}
            </Sources>
          </ChatFrame>
        ) : (
          <ChatFrame title={report.title}>
            <Asked text={report.question} />
            <ResearchReport title={report.title} sections={report.sections} sourcesRead={report.sections.length} />
          </ChatFrame>
        )}
      </div>
    </div>
  );
}

/* The three models that draft and the one that writes, by the names the app's own model list gives them. */
const modelName = (id: string, fallback: string) => modelById(id)?.name ?? fallback;

const draft = (label: DraftLabel, provider: string, providerName: string, model: string, name: string, claims: string[], at: number): StoredDraft => ({ label, provider, provider_name: providerName, model, name, status: "complete", note: null, text: claims.map((claim, index) => `${index + 1}. ${claim}`).join("\n"), cut: false, claims, offered: claims.length, input_tokens: 0, output_tokens: 0, start_ms: 0, end_ms: at });

const fusionRecord: FusionRecord = {
  v: 1,
  source: "site",
  mode: "fused",
  note: null,
  writer: { provider: "axya", provider_name: "Axya", model: "axya-r1", name: modelName("axya-r1", "Axya R1") },
  drafts: [
    draft("A", "anthropic", "Anthropic", "claude-sonnet-4-5", modelName("claude-sonnet-4-5", "Claude Sonnet 4.5"), ["In its usual order the series sums to $\\ln 2$.", "The absolute values form the harmonic series, which diverges, so the convergence is only conditional.", "By Riemann's rearrangement theorem, a conditionally convergent series can be reordered to reach any real sum.", "Two positive terms for each negative one give $\\tfrac32 \\ln 2$.", "One positive term for every two negative ones gives $\\tfrac12 \\ln 2$."], 5200),
    draft("B", "openai", "OpenAI", "gpt-5", modelName("gpt-5", "GPT-5"), ["The sum is $\\ln 2$, by Abel's theorem applied to the series of $\\ln(1+x)$.", "It does not converge absolutely, since $\\sum \\tfrac1n$ diverges.", "Reordering the terms can change the sum, to any real number.", "With one positive term for every two negative ones the sum is $\\tfrac12 \\ln 2$."], 6100),
    draft("C", "axya", "Axya", "axya-fast", modelName("axya-fast", "Axya Fast"), ["The series converges to $\\ln 2$.", "The convergence is conditional, not absolute.", "A rearrangement can converge to a different sum.", "One positive term for every two negative ones gives $\\ln 2 - \\tfrac12$."], 3400),
  ],
  support: { checked: 13, dropped: 0, unverifiable: 0, own: 0, marks: 4 },
  calls: 4,
  input_tokens: 0,
  output_tokens: 0,
  final_start_ms: 6100,
  final_end_ms: 11800,
};

const fused = {
  question: "Can reordering the terms of the alternating harmonic series change its sum?",
  answer: [
    "Yes. The series converges only conditionally, so its sum depends on the order of its terms.",
    "",
    "1. In its usual order, $1 - \\tfrac12 + \\tfrac13 - \\tfrac14 + \\cdots = \\ln 2$. [Support: A1, B1, C1]",
    "2. The absolute values form the harmonic series, which diverges, so the convergence is only conditional. [Support: A2, B2, C2]",
    "3. By Riemann's rearrangement theorem, the terms can be reordered to reach any real sum. [Support: A3, B3, C3]",
    "4. Two positive terms for each negative one give $1 + \\tfrac13 - \\tfrac12 + \\tfrac15 + \\tfrac17 - \\tfrac14 + \\cdots = \\tfrac32 \\ln 2$. [Support: A4]",
    "",
    "```disagreement",
    "On: the sum with one positive term for every two negative ones",
    "A5, B4: $\\tfrac12 \\ln 2$",
    "C4: $\\ln 2 - \\tfrac12$",
    "Sided with: A5, B4",
    "Why: with $p$ positive terms for every $q$ negative ones the sum is $\\ln 2 + \\tfrac12 \\ln \\tfrac{p}{q}$, and $p = 1$, $q = 2$ gives $\\tfrac12 \\ln 2$.",
    "```",
  ].join("\n"),
};

/* A fused answer as the chat keeps it: the row that says which models drafted it (open it for the drafts side by side), each claim followed by a dot per model that said it, and the one place the drafts parted, with the side the answer took and why. */
export function FusionStage({ className }: { className?: string }) {
  const view = useMemo(() => ({ record: fusionRecord, run: null }), []);
  return (
    <ChatFrame title="Rearranging the alternating harmonic series" className={cn("mx-auto max-w-[920px]", className)}>
      <Asked text={fused.question} />
      <FusionContext.Provider value={view}>
        <div className="flex min-w-0 flex-col gap-3">
          <FusionSummary record={fusionRecord} answer={fused.answer} />
          <MessageMarkdown text={fused.answer} fences={fusionFences} marks={fusionMarks} idPrefix="axya-site-fused" />
        </div>
      </FusionContext.Provider>
    </ChatFrame>
  );
}

const [first, second] = demoPeople;

/* A chat two people share inside a project: each person's turn under their name, the answers between them, who is here at the end of the title, and who is typing now. */
export function TogetherStage({ className }: { className?: string }) {
  return (
    <ChatFrame title={`${demoProjects[0].label} / Rigidity of eigenvalues`} end={<AvatarGroup people={demoPeople} size="xs" label="People in this chat" />} className={cn("mx-auto max-w-[920px]", className)}>
      <Asked by={first.name} text="What does rigidity of eigenvalues say for a Wigner matrix?" />
      <MessageMarkdown idPrefix="axya-site-together-1" text={"Each eigenvalue $\\lambda_k$ stays close to its classical location $\\gamma_k$, the $k$-th $N$-quantile of the semicircle law. With very high probability, for every $k$,\n\n$$|\\lambda_k - \\gamma_k| \\le N^{-2/3+\\varepsilon}\\,\\min(k,\\, N+1-k)^{-1/3}.$$"} />
      <Asked by={second.name} text="So in the bulk the error is of order $N^{-1+\varepsilon}$?" />
      <MessageMarkdown idPrefix="axya-site-together-2" text={"Yes. In the bulk $\\min(k, N+1-k)$ is of order $N$, so the bound becomes $N^{-1+\\varepsilon}$, just above the typical spacing $1/N$."} />
      <TypingIndicator names={[first.name]} />
    </ChatFrame>
  );
}
