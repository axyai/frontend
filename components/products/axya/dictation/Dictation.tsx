"use client";

import { useEffect, useRef, useState } from "react";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { LiveWaveform } from "@razzui/ui/voice/LiveWaveform";
import { VoiceButton, type VoiceButtonState } from "@razzui/ui/voice/VoiceButton";
import { DICTATION_LIMIT_MS, dictationClock, type DictationPhase } from "@/lib/axya/dictation/machine";
import type { Dictation } from "@/components/products/axya/dictation/useDictation";
import { cn } from "@razzui/ui/lib/utils";

/* The composer's two pieces of dictation. The button sits among the tools and is the only control: the microphone at rest, a spinner while the browser asks for the microphone or the clip is transcribed, a red dot while recording. The meter takes the empty stretch of the toolbar between the tools and the model: while recording it draws what the microphone hears and counts the time, and is an empty spacer otherwise, so the composer keeps its size and nothing beside it moves. Where that stretch is too narrow to draw in (a phone), the button's ring swells with the voice instead: the level is shown once, by one of the two. */

const buttonState: Record<DictationPhase, VoiceButtonState> = { idle: "idle", asking: "requesting", recording: "recording", transcribing: "processing" };

export function DictationButton({ dictation }: { dictation: Dictation }) {
  /* Each dictation that lands is said once, then the status empties so the next one is said again. */
  const [said, setSaid] = useState(dictation.inserted);
  useEffect(() => {
    if (said === dictation.inserted) return;
    const timer = window.setTimeout(() => setSaid(dictation.inserted), 2000);
    return () => window.clearTimeout(timer);
  }, [said, dictation.inserted]);
  return (
    <>
      <VoiceButton variant="quiet" ariaLabel="Dictate" state={buttonState[dictation.phase]} source={dictation.roomy ? undefined : (dictation.source ?? undefined)} onPress={dictation.press} />
      <span role="status" className="sr-only">
        {said === dictation.inserted ? "" : "Transcribed"}
      </span>
    </>
  );
}

/* The time since the recording began, written into the element twice a second without a render; it turns to the warning tone for the last ten seconds before the limit. */
function Elapsed({ startedAt }: { startedAt: number }) {
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const tick = () => {
      const node = element.current;
      if (!node) return;
      const elapsed = performance.now() - startedAt;
      node.textContent = dictationClock(elapsed);
      node.toggleAttribute("data-ending", DICTATION_LIMIT_MS - elapsed <= 10_000);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return (
    <span ref={element} className="shrink-0 type-small tabular-nums text-muted-foreground data-ending:text-warning">
      0:00
    </span>
  );
}

export function DictationMeter({ dictation: { phase, source, startedAt, roomy, meter }, className }: { dictation: Dictation; className?: string }) {
  /* A waveform that may not move says nothing, so under Reduced and Off motion the time stands alone. */
  const { motion } = useAppearance();
  return (
    <span ref={meter} className={cn("flex min-w-0 basis-0 items-center gap-2 overflow-hidden", className)} aria-hidden="true">
      {phase === "recording" && source !== null && startedAt !== null && roomy && (
        <>
          {motion === "full" && (
            <span className="min-w-0 max-w-56 flex-1">
              <LiveWaveform source={source} active height={24} barWidth={2} barGap={2} decorative />
            </span>
          )}
          <Elapsed startedAt={startedAt} />
        </>
      )}
    </span>
  );
}
