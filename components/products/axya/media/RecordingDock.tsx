"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Pause, Play } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { useShellControls } from "@razzui/ui/workspace/Shell";
import { onRecorderCard, recorderCardShown } from "@/components/products/axya/media/MediaDesk";
import { showRecordings } from "@/lib/axya/media/MediaOpen";
import { finishLecture, lectureElapsed, pauseLecture, resumeLecture, useLecture } from "@/lib/axya/media/Recorder";
import { clock } from "@/lib/axya/media/Transcript";
import { entryHref } from "@/lib/navigation";

/* A recording that is running follows the reader around the app: while the recorder's own card is not on screen (the pane is closed or shows something else, or another page is open), this sits in the page's header, beside the notifications, as one bordered group in the system's own radius and the header's control height (the red mark, the time, Pause, and Finish as quiet controls a step tighter inside it), so a lecture is never being recorded out of sight. Pressing the time goes to the recorder. On a phone it is the red mark alone, which goes to the recorder. */
export function RecordingDock() {
  const lecture = useLecture();
  const router = useRouter();
  const cardShown = useSyncExternalStore(onRecorderCard, recorderCardShown, () => false);
  const { mobile } = useShellControls();
  const time = useRef<HTMLButtonElement>(null);
  const live = lecture.phase === "recording" || lecture.phase === "paused";
  const shown = live && !cardShown;
  useEffect(() => {
    if (!shown) return;
    const tick = () => {
      if (time.current) time.current.textContent = clock(lectureElapsed());
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [shown]);
  if (!shown || !lecture.chatId) return null;
  const chatId = lecture.chatId;
  const recording = lecture.phase === "recording";
  const open = () => {
    if (!showRecordings(chatId)) router.push(`${entryHref("axya-chat", chatId)}?panel=media`);
  };
  /* A phone's header has room for the mark alone: pressing it goes to the recorder, where Pause and Finish are. */
  if (mobile)
    return (
      <button type="button" className="inline-flex size-9 shrink-0 items-center justify-center rounded-(--radius) border border-line bg-panel" aria-label={recording ? "Recording. Open the recorder" : "Recording paused. Open the recorder"} onClick={open}>
        <span className="size-2.5 rounded-full bg-(--failure) data-paused:bg-muted-foreground [animation:pulse_1.6s_var(--motion-ease)_infinite] data-paused:[animation:none] motion-off:[animation:none]" data-paused={recording ? undefined : ""} aria-hidden="true" />
      </button>
    );
  return (
    <div className="flex h-9 shrink-0 items-center gap-0.5 rounded-(--radius) border border-line bg-panel ps-3 pe-1 [animation:popover-enter_var(--motion-fade-duration)_var(--motion-ease)] motion-off:[animation:none] [&_.button]:rounded-(--radius-inset)!" role="group" aria-label={recording ? "Recording" : "Recording paused"}>
      <span className="size-2 shrink-0 rounded-full bg-(--failure) data-paused:bg-muted-foreground [animation:pulse_1.6s_var(--motion-ease)_infinite] data-paused:[animation:none] motion-off:[animation:none]" data-paused={recording ? undefined : ""} aria-hidden="true" />
      <button ref={time} type="button" className="rounded-(--radius-inset) border-0 bg-transparent px-1.5 type-small font-medium tabular-nums text-foreground hover:underline" aria-label="Open the recorder" onClick={open}>
        0:00
      </button>
      <TooltipGroup>
        <Tooltip content={recording ? "Pause" : "Resume"} labels>
          <Button icon variant="quiet" className="size-7 min-h-7 [&_svg]:size-3.5 [&_svg]:fill-current" onClick={recording ? pauseLecture : resumeLecture}>
            {recording ? <Pause /> : <Play />}
          </Button>
        </Tooltip>
      </TooltipGroup>
      <Button
        variant="quiet"
        className="h-7 min-h-7 px-2 type-small"
        onClick={() => {
          void finishLecture();
          open();
        }}
      >
        Finish
      </Button>
    </div>
  );
}
