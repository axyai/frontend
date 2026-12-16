"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Code2, FileText, Network, PenLine } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Modal } from "@razzui/ui/overlays/Modal";
import { PresenceStack, TypingIndicator } from "@razzui/ui/people/Presence";
import { finishAxyaOnboarding } from "@/lib/axya/Onboarding";
import { highlightColors } from "@/lib/axya/PdfAnnotations";

/* Port of Axya's onboarding/OnboardingFlow.tsx, which the product opens on Home (/new) for an account that has not finished or skipped it. Its structure is the product's: three steps, each a title, a sentence, and an illustration in a recessed stage; "1 of 3" beside the step dots; Skip on the first step and Back after it on the left, Next and then Finish on the right; the close button and Finish both end the flow. The steps' titles are the product's, but its sentences and pictures are template filler about spreadsheets and a person who is not in the sample cast, so the sentences here are Axya's own features (PDF highlights, collaboration, the Panels pane) and the pictures are drawn from the kit: the six highlight colors, a presence stack with a typing line, and the panel tiles. The finish button drops the product's emoji. A step slides in from the side it came from under Full, fades under Reduced, and swaps under Off. The host decides when it opens; with `account`, Skip, Close, and Finish remember it per account in browser storage under the product's key (lib/axya/Onboarding.ts), and the host reads `useAxyaOnboardingDone` to open it only on a first visit. */

type Step = { title: string; description: string; illustration: ReactNode };

const people = [
  { name: "Emmy Noether", status: "active" as const },
  { name: "Carl Friedrich Gauss", status: "active" as const },
  { name: "Sofia Kovalevskaya", status: "idle" as const },
];

const panelTiles = [
  { name: "PDF", icon: <FileText /> },
  { name: "Graph", icon: <Network /> },
  { name: "Board", icon: <PenLine /> },
  { name: "Code", icon: <Code2 /> },
];

const steps: Step[] = [
  {
    title: "Highlight what you need",
    description: "Select a passage in a PDF to highlight it, comment on it, or bring it into the chat.",
    illustration: (
      <div className="flex flex-wrap items-center justify-center gap-2">
        {highlightColors.map((color, index) => (
          <span
            key={color.id}
            className="inline-flex size-10 items-center justify-center type-small font-semibold rounded-full bg-(--disc) text-[color-mix(in_oklch,var(--disc)_22%,var(--on-highlight))] [animation:axya-onboarding-pop_300ms_var(--motion-ease)_both] [animation-delay:calc(var(--i,0)_*_100ms)] motion-reduced:[animation:none] motion-off:[animation:none] motion-reduce:[html:not([data-motion])_&]:[animation:none]"
            style={{ "--disc": color.value, "--i": index } as CSSProperties}
          >
            A
          </span>
        ))}
      </div>
    ),
  },
  {
    title: "Work on it together",
    description: "Invite people to a chat or a project and work on it together in real time.",
    illustration: (
      <div className="flex items-center gap-3 px-4 py-3 border border-[color-mix(in_oklch,var(--accent)_25%,var(--line))] rounded-(--radius-card) bg-[color-mix(in_oklch,var(--accent)_8%,var(--card))] shadow-(--lit-drop)">
        <PresenceStack people={people} label="People in this chat" />
        <TypingIndicator names={["Carl"]} className="type-small" />
      </div>
    ),
  },
  {
    title: "Analyze and visualize",
    description: "Open panels beside the chat for the paper, a graph, a board, and code, each with its own history.",
    illustration: (
      <ul className="flex flex-wrap items-start justify-center gap-4">
        {panelTiles.map((tile) => (
          <li key={tile.name} className="flex flex-col items-center gap-1.5">
            <span className="inline-flex size-10 items-center justify-center [&>svg]:size-5 border border-line rounded-(--radius) bg-[linear-gradient(var(--lit-direction),var(--button-top),var(--surface)_85%,var(--lit-rim-surface))] shadow-(--lit-drop) text-foreground">{tile.icon}</span>
            <span className="muted type-tiny">{tile.name}</span>
          </li>
        ))}
      </ul>
    ),
  },
];

export function AxyaOnboardingFlow({
  open,
  onClose,
  onComplete,
  initialStep = 0,
  account,
}: {
  open: boolean;
  /* The close button, Escape, or an outside click. The product treats it as finishing too. */
  onClose: () => void;
  /* Skip or Finish. */
  onComplete: () => void;
  initialStep?: number;
  /* The signed-in account (or null signed out); when given, Skip, Close, and Finish record completion through lib/axya/Onboarding.ts. Left out, nothing is remembered. */
  account?: string | null;
}) {
  const remember = () => {
    if (account !== undefined) finishAxyaOnboarding(account);
  };
  const close = () => {
    remember();
    onClose();
  };
  const complete = () => {
    remember();
    onComplete();
  };
  const last = steps.length - 1;
  const [step, setStep] = useState(() => Math.min(Math.max(0, initialStep), last));
  const [direction, setDirection] = useState<1 | -1>(1);
  /* Each opening starts from the requested step. */
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setStep(Math.min(Math.max(0, initialStep), last));
      setDirection(1);
    }
  }
  const current = steps[step];
  const go = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };

  return (
    <Modal open={open} onClose={close} title={current.title} description={current.description} layout="plain" size="md">
      <div
        key={step}
        className="flex flex-col [animation:axya-onboarding-in_calc(var(--motion-fade-duration)_*_1.5)_var(--motion-ease)_both] [[dir=rtl]_&]:[--onboarding-flip:-1]"
        style={{ "--direction": direction } as CSSProperties}
      >
        <div className="flex min-h-40 items-center justify-center p-8 border border-line rounded-(--radius-surface) bg-[color-mix(in_oklch,var(--background)_55%,var(--card))] shadow-(--lit-well)" aria-hidden="true" inert>
          {current.illustration}
        </div>
      </div>
      <div className="mt-5 flex items-center justify-center gap-3">
        <span className="sr-only" aria-live="polite">
          {step + 1} of {steps.length}
        </span>
        <span className="flex items-center gap-1" aria-hidden="true">
          {steps.map((entry, index) => (
            <span key={entry.title} className="h-1.5 w-1.5 rounded-full bg-line transition-[width,background-color] duration-(--motion-fade-duration) ease-(--motion-ease) data-current:w-8 data-current:bg-accent" data-current={index === step || undefined} />
          ))}
        </span>
      </div>
      <div className="mt-5 flex items-center justify-between gap-3">
        {step === 0 ? (
          <Button variant="quiet" className="w-32" onClick={complete}>
            Skip
          </Button>
        ) : (
          <Button className="w-32" onClick={() => go(step - 1)}>
            Back
          </Button>
        )}
        <Button variant="primary" className="w-32" onClick={() => (step === last ? complete() : go(step + 1))}>
          {step === last ? "Finish" : "Next"}
        </Button>
      </div>
    </Modal>
  );
}
