"use client";

import { PanelFoot, ToolRow } from "@/components/products/axya/panels/PanelParts";
import { useEffect, useRef, useState } from "react";
import { AudioWaveform, Mic, Upload, Video } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { EmptyState, Skeleton } from "@/components/feedback/EmptyState";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { StatusDot } from "@razzui/ui/feedback/StatusDot";
import { LiveWaveform } from "@razzui/ui/voice/LiveWaveform";
import { PlanLimitNotice } from "@/components/products/axya/PlanNotices";
import { MediaPlayer } from "@/components/products/axya/media/MediaPlayer";
import type { TranscriptQuote } from "@/components/products/axya/media/MediaTranscript";
import { addContextItem } from "@/lib/axya/ContextItems";
import { useAxyaMe } from "@/lib/axya/Me";
import { closeRecording, openRecording, useMediaView } from "@/lib/axya/media/MediaOpen";
import { clearLectureProblem, discardLecture, discardLectureDraft, finishLecture, lectureElapsed, lectureTitle, pauseLecture, resumeLecture, saveLectureDraft, startLecture, useLecture, useLectureDrafts, type LectureDraft, type LectureState } from "@/lib/axya/media/Recorder";
import { MEDIA_ACCEPT, addRecordingFiles, useChatRecordings, type MediaItem } from "@/lib/axya/media/Recordings";
import { clock, lengthLabel } from "@/lib/axya/media/Transcript";
import { cn } from "@razzui/ui/lib/utils";

/* The recordings of a chat, on the desk beside it: the list (each with its length and where it stands: uploading, being transcribed, ready, or failed with why), Record and Upload for someone who may write in the chat, and one recording open in the player (MediaPlayer.tsx). Recording a lecture happens here: a card with the red Recording mark, the time, a waveform of what the microphone hears, Pause, Finish, and Discard; it is its own surface, away from the message box, so it is never taken for dictation. A recording a reload interrupted is offered back above the list. */

/* The glyph of a recording by its kind, in the recordings' hue. */
function MediaTile({ kind, className }: { kind: "audio" | "video"; className?: string }) {
  return (
    <span className={cn("inline-flex size-9 shrink-0 items-center justify-center rounded-(--radius-inset) bg-[color-mix(in_oklch,currentColor_12%,transparent)] text-hue-pink [&>svg]:size-4.5", className)} aria-hidden="true">
      {kind === "video" ? <Video /> : <AudioWaveform />}
    </span>
  );
}

/* Where a recording stands, as the second line of its row. */
function standing(item: MediaItem) {
  if (item.status === "uploading") return `Uploading ${Math.round(item.progress * 100)}%`;
  if (item.status === "upload-failed") return item.error ?? "The upload failed";
  if (item.status === "queued" || item.status === "transcribing") return item.progress > 0 ? `Transcribing ${Math.round(item.progress * 100)}%` : "Transcribing";
  if (item.status === "failed") return item.error ?? "This recording could not be transcribed";
  return null;
}

function Row({ item, onOpen }: { item: MediaItem; onOpen: () => void }) {
  const state = standing(item);
  const failed = item.status === "failed" || item.status === "upload-failed";
  return (
    <li>
      <button type="button" className="flex w-full items-center gap-3 rounded-(--radius-tray) border-0 bg-transparent px-2.5 py-2.5 align-start text-foreground transition-[background-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:bg-surface-hover" onClick={onOpen}>
        <MediaTile kind={item.kind} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Clamp className="type-base font-medium">{item.title || "Recording"}</Clamp>
          <Clamp className={cn("type-tiny text-muted-foreground", failed && "text-(--failure)")}>
            {state ?? (
              <>
                {item.creatorName ? `${item.creatorName}, ` : ""}
                <RelativeTime value={item.createdAt} absoluteAfterDays={7} details={false} />
              </>
            )}
          </Clamp>
        </span>
        {item.durationMs > 0 && <span className="shrink-0 type-tiny tabular-nums text-muted-foreground">{lengthLabel(item.durationMs)}</span>}
      </button>
    </li>
  );
}

/* The time recorded so far, written into the element twice a second without a render; in the last five minutes before the recording stops by itself, what is left, in the warning tone. */
function Elapsed({ limitMs, className }: { limitMs: number; className?: string }) {
  const element = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const tick = () => {
      const node = element.current;
      if (!node) return;
      const elapsed = lectureElapsed();
      const left = limitMs - elapsed;
      const ending = limitMs > 0 && left <= 5 * 60_000;
      node.textContent = ending ? `${clock(Math.max(0, left))} left` : clock(elapsed);
      node.toggleAttribute("data-ending", ending);
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [limitMs]);
  return (
    <span ref={element} className={cn("tabular-nums data-ending:text-warning", className)}>
      0:00
    </span>
  );
}

/* Whether the recorder's own card is on screen, so the bar that follows a recording around the app stays away while it is. */
let cardsShown = 0;
const cardListeners = new Set<() => void>();
export const recorderCardShown = () => cardsShown > 0;
export function onRecorderCard(listener: () => void) {
  cardListeners.add(listener);
  return () => {
    cardListeners.delete(listener);
  };
}

function RecorderCard({ lecture }: { lecture: LectureState }) {
  const card = useRef<HTMLDivElement>(null);
  const [discarding, setDiscarding] = useState(false);
  useEffect(() => {
    const element = card.current;
    if (!element) return;
    let shown = false;
    const set = (next: boolean) => {
      if (next === shown) return;
      shown = next;
      cardsShown += next ? 1 : -1;
      cardListeners.forEach((listener) => listener());
    };
    const observer = new IntersectionObserver(([entry]) => set(entry.isIntersecting));
    observer.observe(element);
    return () => {
      observer.disconnect();
      set(false);
    };
  }, []);
  const recording = lecture.phase === "recording";
  const paused = lecture.phase === "paused";
  return (
    <div ref={card} className="flex flex-col gap-3 rounded-(--radius-card) border border-line bg-card p-4" role="group" aria-label="Recorder" data-recorder={lecture.phase}>
      <div className="flex items-center gap-3">
        {lecture.phase === "asking" ? <StatusDot tone="neutral" pulse label="Allow the microphone" /> : lecture.phase === "saving" ? <StatusDot tone="neutral" pulse label="Saving" /> : <StatusDot tone={recording ? "failure" : "neutral"} pulse={recording} label={recording ? "Recording" : "Paused"} className="font-medium" />}
        <span className="flex-1" />
        {(recording || paused) && <Elapsed limitMs={lecture.limitMs} className="type-large font-semibold" />}
      </div>
      {(recording || paused) && lecture.source && <LiveWaveform source={lecture.source} active={recording} height={48} label={recording ? "What the microphone hears" : "Paused"} />}
      {(recording || paused) && (
        <div className="flex items-center gap-2">
          <Button onClick={recording ? pauseLecture : resumeLecture}>{recording ? "Pause" : "Resume"}</Button>
          <Button variant="primary" onClick={() => void finishLecture()}>
            Finish
          </Button>
          <span className="flex-1" />
          <Button variant="quiet" onClick={() => setDiscarding(true)}>
            Discard
          </Button>
        </div>
      )}
      {discarding && <ConfirmDialog
        open
        onClose={() => setDiscarding(false)}
        onConfirm={() => {
          setDiscarding(false);
          void discardLecture();
        }}
        title="Discard this recording?"
        description={`${clock(lectureElapsed())} of recording will be gone for good.`}
        confirmLabel="Discard"
        cancelLabel="Keep recording"
        destructive
      />}
    </div>
  );
}

function DraftRow({ draft }: { draft: LectureDraft }) {
  return (
    <li className="flex items-center gap-3 rounded-(--radius-card) border border-line bg-card px-3 py-2.5">
      <MediaTile kind="audio" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Clamp className="type-base font-medium">{lectureTitle(new Date(draft.startedAt))}</Clamp>
        <span className="type-tiny text-muted-foreground">Interrupted at {clock(draft.elapsedMs)}</span>
      </span>
      <Button className="h-8 min-h-8 shrink-0" onClick={() => void saveLectureDraft(draft)}>
        Save
      </Button>
      <Button variant="quiet" className="h-8 min-h-8 shrink-0" onClick={() => void discardLectureDraft(draft)}>
        Discard
      </Button>
    </li>
  );
}

export function MediaDesk({ chatId }: { chatId: string }) {
  const media = useChatRecordings(chatId);
  const view = useMediaView(chatId);
  const lecture = useLecture();
  const me = useAxyaMe();
  const drafts = useLectureDrafts(chatId, me.user?.id ?? null);
  const picker = useRef<HTMLInputElement>(null);
  const open = view.open ? media.items.find((item) => item.id === view.open) : undefined;
  const here = lecture.chatId === chatId && lecture.phase !== "idle";
  const elsewhere = lecture.phase !== "idle" && lecture.chatId !== chatId;

  const record = () => void startLecture(chatId, me.user?.id ?? null);

  const quote = (chosen: TranscriptQuote, item: MediaItem) => {
    addContextItem(chatId, { id: `transcript-${item.id}-${chosen.start_ms}-${chosen.end_ms}`, kind: "transcript", text: chosen.text, fileName: item.title, recordingId: item.id, startMs: chosen.start_ms, endMs: chosen.end_ms });
  };

  if (open)
    return <MediaPlayer key={open.id} chatId={chatId} item={open} canEdit={media.canEdit} goTo={view.goTo} onBack={() => closeRecording(chatId)} onReplaced={(id) => openRecording(chatId, id)} onQuote={media.canEdit ? quote : undefined} />;

  const empty = media.status === "ready" && media.items.length === 0 && drafts.length === 0 && !here;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <input
        ref={picker}
        type="file"
        className="hidden"
        accept={MEDIA_ACCEPT}
        multiple
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const ids = addRecordingFiles(chatId, [...(event.target.files ?? [])]);
          event.target.value = "";
          if (ids.length === 1) openRecording(chatId, ids[0]);
        }}
      />
      {media.canEdit && !empty && (
        <ToolRow label="Recording tools">
          {/* While a recording runs here, its card below has the controls. */}
          {!here && (
            <Button variant="quiet" className="h-8 min-h-8 shrink-0 gap-1.5 px-2 [&>svg]:size-4" disabled={lecture.phase !== "idle"} onClick={record}>
              <Mic />
              Record
            </Button>
          )}
          <Button variant="quiet" className="h-8 min-h-8 shrink-0 gap-1.5 px-2 [&>svg]:size-4" onClick={() => picker.current?.click()}>
            <Upload />
            Upload
          </Button>
        </ToolRow>
      )}
      <ScrollFade fade="none" className="min-h-0 flex-1" innerClassName="mx-auto flex min-h-full w-full max-w-xl flex-col gap-3 px-3 py-3" surface="panel" role="region" aria-label="Recordings">
        {lecture.refusal && lecture.phase === "idle" && <PlanLimitNotice refusal={lecture.refusal} onDismiss={clearLectureProblem} />}
        {lecture.problem && lecture.phase === "idle" && <Alert tone="warning" title={lecture.problem} onDismiss={clearLectureProblem} />}
        {elsewhere && <p className="m-0 px-1 type-tiny text-muted-foreground">A recording is running in another chat</p>}
        {here && <RecorderCard lecture={lecture} />}
        {drafts.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Interrupted recordings">
            {drafts.map((draft) => (
              <DraftRow key={draft.id} draft={draft} />
            ))}
          </ul>
        )}
        {media.status === "error" ? (
          <Alert tone="failure" title={media.error ?? "The recordings in this chat could not be read"} actions={<Button onClick={media.retry}>Retry</Button>} />
        ) : media.status === "loading" ? (
          <div className="flex flex-col gap-3 px-2.5 py-2.5" aria-busy="true" aria-label="Reading the recordings">
            {[0, 1].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="size-9 shrink-0" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
            ))}
          </div>
        ) : empty ? (
          <EmptyState
            className="flex-1 border-0 py-10"
            icon={<AudioWaveform />}
            title="No recordings yet"
            description={media.canEdit ? "Record a lecture here, or upload one, and its transcript stays with the chat." : "No lectures have been recorded in this chat."}
            action={
              media.canEdit ? (
                <>
                  <Button variant="primary" disabled={lecture.phase !== "idle"} onClick={record}>
                    Record
                  </Button>
                  <Button onClick={() => picker.current?.click()}>Upload</Button>
                </>
              ) : undefined
            }
          />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {media.items.map((item) => (
              <Row key={item.id} item={item} onOpen={() => openRecording(chatId, item.id)} />
            ))}
          </ul>
        )}
      </ScrollFade>
      <PanelFoot>{media.items.length ? `${media.items.length} ${media.items.length === 1 ? "recording" : "recordings"}, each with its transcript` : undefined}</PanelFoot>
    </div>
  );
}
