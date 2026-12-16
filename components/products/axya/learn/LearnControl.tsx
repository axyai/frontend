"use client";

import { GraduationCap } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { chooseLearn, useLearnOn } from "@/lib/axya/learn/LearnChoice";

/* The composer's Learn control, beside Search and built the same way: a quiet icon while off, like the paperclip, and the word Learn tinted green while on (the icon alone where the chat is narrow). On, the model teaches as a tutor: it finds out what the person already holds with a quiz before explaining, teaches one step at a time with walkthroughs and derivations, and checks each step (backend/src/ai/learning-instructions.ts). A switch, remembered per chat (lib/axya/learn/LearnChoice.ts). */

const onClass =
  "inline-flex h-(--control-height) shrink-0 items-center gap-1.5 px-2.5 type-small whitespace-nowrap @max-[480px]/chat:w-(--control-height) @max-[480px]/chat:justify-center @max-[480px]/chat:px-0 rounded-(--radius) border border-[color-mix(in_oklch,var(--hue-green)_40%,transparent)] bg-[color-mix(in_oklch,var(--hue-green)_14%,transparent)] text-(--hue-green) transition-[background-color,border-color,color] duration-(--motion-control-duration) ease-[ease] hover:bg-[color-mix(in_oklch,var(--hue-green)_20%,transparent)]";

export function LearnControl({ chatId }: { chatId: string | null }) {
  const on = useLearnOn(chatId);
  const toggle = () => chooseLearn(chatId, !on);
  return (
    <Tooltip
      content={
        on
          ? "Learn is on: Axya teaches rather than answers, with hints first, then steps, and short questions to check you have it. Press to turn it off."
          : "Learn: Axya teaches rather than answers, with hints first, then steps, and short questions to check you have it."
      }
    >
      {on ? (
        <button type="button" role="switch" aria-checked="true" aria-label="Learn" className={onClass} onClick={toggle}>
          <span className="@max-[480px]/chat:hidden">Learn</span>
          <GraduationCap className="hidden size-4 @max-[480px]/chat:block" aria-hidden="true" />
        </button>
      ) : (
        /* Off, the word stays beside the icon, so the control says what it is (the icon alone where the chat is narrow). */
        <Button variant="quiet" role="switch" aria-checked="false" aria-label="Learn" className="px-2.5 @max-[480px]/chat:w-(--control-height) @max-[480px]/chat:px-0" onClick={toggle}>
          <GraduationCap />
          <span className="@max-[480px]/chat:hidden">Learn</span>
        </Button>
      )}
    </Tooltip>
  );
}
