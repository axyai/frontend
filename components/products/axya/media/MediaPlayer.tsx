"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronUp, MoreHorizontal, Pencil, Search, Trash2, X } from "@razzui/ui/icons";
import { Alert } from "@razzui/ui/feedback/Alert";
import { Badge } from "@razzui/ui/feedback/Badge";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { InputGroup } from "@razzui/ui/inputs/InputGroup";
import { Menu } from "@razzui/ui/overlays/Menu";
import { Progress } from "@razzui/ui/feedback/Progress";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Skeleton } from "@/components/feedback/EmptyState";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { AudioPlayer, type AudioPlayerHandle } from "@razzui/ui/media/AudioPlayer";
import { VideoPlayer, type VideoChapter } from "@razzui/ui/media/VideoPlayer";
import { PlanLimitNotice } from "@/components/products/axya/PlanNotices";
import { RenameField } from "@/components/products/axya/RenameField";
import { MediaTranscript, type TranscriptQuote } from "@/components/products/axya/media/MediaTranscript";
import { canRetryUpload, dismissUpload, refreshRecordingUrl, renameRecording, retryRecording, retryUpload, trashRecording, useTranscript, type MediaItem } from "@/lib/axya/media/Recordings";
import type { MediaGoTo } from "@/lib/axya/media/MediaOpen";
import { clock, marked, passageAt, searchTranscript, sentenceAt, stillAt } from "@/lib/axya/media/Transcript";

/* One recording, open on the desk: the recording itself (the audio player with its waveform, or the video with its picture, each with speed, volume, and its own keys), a video's stills as a strip under the picture (pressing one plays from it, and the player's timeline is cut at each), and the transcript, which follows playback, seeks when a paragraph or a sentence is pressed, and can be searched. A citation or a quote opens here (`goTo`): the recording plays from that moment, its paragraph is brought into view, and the words stay marked. Keys work anywhere in the pane outside a field: K or Space plays and pauses, J and L jump ten seconds, Left and Right five, and / opens the search. While it uploads or is transcribed the pane says so with its progress, and the transcript shows as far as it has got; a failure is one sentence with Retry. */

/* A recording larger than this is not decoded in the browser for its waveform: it plays over a flat track. */
const DECODE_UP_TO_MS = 45 * 60_000;
const FLAT = [0];
const NOTHING: ReadonlySet<string> = new Set();

const isId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export function MediaPlayer({ chatId, item, canEdit, goTo, onBack, onReplaced, onQuote }: { chatId: string; item: MediaItem; canEdit: boolean; goTo: MediaGoTo | null; onBack: () => void; onReplaced: (id: string) => void; onQuote?: (quote: TranscriptQuote, item: MediaItem) => void }) {
  const stored = isId(item.id);
  const { transcript, status, error, retry } = useTranscript(stored ? item.id : null);
  const passages = useMemo(() => transcript?.passages ?? [], [transcript]);
  const stills = useMemo(() => transcript?.stills ?? [], [transcript]);
  const player = useRef<AudioPlayerHandle>(null);
  const time = useRef(0);
  const [position, setPosition] = useState({ passage: -1, sentence: -1 });
  const [still, setStill] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const idle = useRef(0);
  const [renaming, setRenaming] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [hitIndex, setHitIndex] = useState(0);
  const [searchScroll, setSearchScroll] = useState<{ passage: number; key: number } | null>(null);

  const onTime = useCallback(
    (seconds: number) => {
      const ms = seconds * 1000;
      if (Math.abs(ms - time.current) > 1) {
        /* The clock moving is how the pane knows the recording is playing; it stops being so a moment after the clock does. */
        setPlaying(true);
        window.clearTimeout(idle.current);
        idle.current = window.setTimeout(() => setPlaying(false), 700);
      }
      if (Math.abs(ms - time.current) > 1) moved.current = Date.now();
      time.current = ms;
      const passage = passageAt(passages, ms);
      const sentence = passage >= 0 ? sentenceAt(passages[passage].sentences, ms) : -1;
      setPosition((current) => (current.passage === passage && current.sentence === sentence ? current : { passage, sentence }));
      const shown = stillAt(stills, ms);
      setStill((current) => (current === shown ? current : shown));
    },
    [passages, stills],
  );
  useEffect(() => () => window.clearTimeout(idle.current), []);

  /* Seeks, and plays when asked; a player that is still reading the file takes the seek once it can, so it is tried again for a few seconds. */
  const pending = useRef(0);
  const seekTo = useCallback((ms: number, play: boolean) => {
    window.clearInterval(pending.current);
    let tries = 0;
    const attempt = () => {
      player.current?.seek(ms / 1000);
      if (play) player.current?.play();
      tries += 1;
      if (Math.abs(time.current - ms) < 1500 || tries > 40) window.clearInterval(pending.current);
    };
    attempt();
    if (Math.abs(time.current - ms) >= 1500) pending.current = window.setInterval(attempt, 250);
  }, []);
  useEffect(() => () => window.clearInterval(pending.current), []);
  const playFrom = useCallback((ms: number) => seekTo(ms, true), [seekTo]);

  /* The same recording at a new address (a signed address lasts six hours, and a browser's recording is written again once with its seek index): the player starts over on the new source, so it is taken back to where it was, playing if it was. */
  const moved = useRef(0);
  const resume = useRef(false);
  const source = useRef({ id: item.id, url: item.url });
  useEffect(() => {
    const before = source.current;
    source.current = { id: item.id, url: item.url };
    if (before.id !== item.id || before.url === item.url || !before.url || !item.url) return;
    const playingNow = resume.current || Date.now() - moved.current < 1_500;
    resume.current = false;
    if (time.current > 0) seekTo(time.current, playingNow);
  }, [item.id, item.url, seekTo]);
  /* The player could not read its source: a fresh address is asked for, once, and playback goes on from it if the clock was moving shortly before. */
  const recover = useCallback(() => {
    resume.current = Date.now() - moved.current < 30_000;
    void refreshRecordingUrl(chatId, item.id);
  }, [chatId, item.id]);

  /* A citation or a quote: play from its start, bring its paragraph into view, and keep its words marked. Waits for the transcript when it is still being read. */
  const seen = useRef(0);
  useEffect(() => {
    if (!goTo || goTo.id === seen.current || goTo.recordingId !== item.id) return;
    if (passages.length === 0 && status === "loading") return;
    seen.current = goTo.id;
    seekTo(goTo.startMs, true);
  }, [goTo, item.id, passages, status, seekTo]);
  const asked = goTo && goTo.recordingId === item.id && passages.length > 0 ? goTo : null;
  const cited = useMemo(() => (asked && asked.endMs !== null ? marked(passages, asked.startMs, asked.endMs) : NOTHING), [asked, passages]);
  const citedScroll = useMemo(() => (asked ? { passage: Math.max(0, passageAt(passages, asked.startMs)), key: asked.id } : null), [asked, passages]);

  const hits = useMemo(() => (searching ? searchTranscript(passages, query) : []), [searching, passages, query]);
  const hitKeys = useMemo(() => new Set(hits.map((hit) => `${hit.passage}:${hit.sentence}`)), [hits]);
  const hit = hits.length ? hits[Math.min(hitIndex, hits.length - 1)] : null;
  const step = (direction: 1 | -1) => {
    if (hits.length === 0) return;
    const next = (Math.min(hitIndex, hits.length - 1) + direction + hits.length) % hits.length;
    setHitIndex(next);
    setSearchScroll((current) => ({ passage: hits[next].passage, key: (current?.key ?? 0) + 1 }));
  };
  const openSearch = () => setSearching(true);
  const closeSearch = () => {
    setSearching(false);
    setQuery("");
    setHitIndex(0);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    /* The players answer their own keys when the focus is inside them. */
    if (target.closest("input, textarea, [contenteditable='true'], [role='menu'], [data-media-player]")) return;
    const key = event.key.toLowerCase();
    if (key === "k" || (key === " " && !target.closest("button, a"))) player.current?.toggle();
    else if (key === "j") seekTo(Math.max(0, time.current - 10_000), false);
    else if (key === "l") seekTo(time.current + 10_000, false);
    else if (event.key === "ArrowLeft") seekTo(Math.max(0, time.current - 5_000), false);
    else if (event.key === "ArrowRight") seekTo(time.current + 5_000, false);
    else if (event.key === "/" && passages.length) openSearch();
    else return;
    event.preventDefault();
  };

  /* The timeline is cut where the picture changed, so the player steps from still to still. */
  const chapters: VideoChapter[] = useMemo(() => stills.map((entry, index) => ({ start: entry.at_ms / 1000, title: `Still ${index + 1}` })), [stills]);

  const working = item.status === "queued" || item.status === "transcribing";
  const title = item.title || "Recording";
  /* The recorder's own loudness when it measured it; a short file is decoded here for its waveform; a long one plays over a flat track rather than being held decoded in memory. */
  const peaks = item.peaks?.length ? item.peaks : item.durationMs > DECODE_UP_TO_MS ? FLAT : undefined;

  return (
    <div className="@container/media flex h-full min-h-0 flex-col outline-none [container-type:size]" onKeyDown={onKeyDown} aria-keyshortcuts="K J L /">
      <div className="flex h-(--control-height) shrink-0 items-center gap-1 border-b border-b-line ps-1.5 pe-1.5">
        <TooltipGroup>
          <Tooltip content="All recordings" labels>
            <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" onClick={onBack}>
              <ChevronLeft />
            </Button>
          </Tooltip>
          {renaming ? (
            <RenameField
              value={title}
              label="Recording title"
              className="min-w-0 flex-1"
              onDone={(name) => {
                setRenaming(false);
                if (name) renameRecording(chatId, item.id, name);
              }}
            />
          ) : (
            <Clamp className="min-w-0 flex-1 ps-1 type-small font-medium">{title}</Clamp>
          )}
          {item.transcriber === "test" && !renaming && (
            <Badge tone="amber" className="shrink-0">
              Test transcript
            </Badge>
          )}
          {passages.length > 0 && !renaming && (
            <Tooltip content="Search the transcript" labels>
              <Button icon variant="quiet" className="size-8 min-h-8 shrink-0" aria-pressed={searching} aria-keyshortcuts="/" onClick={() => (searching ? closeSearch() : openSearch())}>
                <Search />
              </Button>
            </Tooltip>
          )}
          {canEdit && stored && !renaming && (
            <Tooltip content="More" labels>
              <Menu
                label={`More for ${title}`}
                align="end"
                sections={[
                  { id: "recording", items: [{ id: "rename", label: "Rename", icon: <Pencil />, onSelect: () => setRenaming(true) }] },
                  {
                    id: "danger",
                    items: [
                      {
                        id: "delete",
                        label: "Move to trash",
                        icon: <Trash2 />,
                        destructive: true,
                        onSelect: () => {
                          trashRecording(chatId, item.id);
                          onBack();
                        },
                      },
                    ],
                  },
                ]}
                trigger={
                  <Button icon variant="quiet" className="size-8 min-h-8 shrink-0">
                    <MoreHorizontal />
                  </Button>
                }
              />
            </Tooltip>
          )}
        </TooltipGroup>
      </div>

      {/* An upload that did not go through is not a recording: only why, and what to do, is shown. */}
      <div className="shrink-0 border-b border-b-line" data-media-player="" hidden={item.status === "upload-failed"}>
        {item.kind === "video" ? (
          /* The picture takes at most two fifths of the pane's height, so the transcript keeps the rest. */
          <div className="mx-auto w-full max-w-[calc(40cqb_*_16_/_9_+_1.5rem)] p-3">
            <VideoPlayer ref={player} src={item.url} title={title} chapters={chapters} onTimeUpdate={onTime} onError={recover} />
          </div>
        ) : (
          <div className="px-4 py-3">
            <AudioPlayer ref={player} bare src={item.url} peaks={peaks} onTimeUpdate={onTime} onError={recover} />
          </div>
        )}
        {item.kind === "video" && stills.length > 1 && (
          <ScrollFade fade="none" axis="horizontal" surface="panel" className="pb-3" innerClassName="flex gap-2 px-3" role="group" aria-label="Stills">
            {stills.map((entry, index) =>
              entry.url ? (
                <button
                  key={entry.at_ms}
                  type="button"
                  className="relative block h-14 shrink-0 overflow-hidden rounded-(--radius-inset) border border-line bg-surface p-0 outline-offset-2 transition-[border-color] duration-(--motion-control-duration) ease-(--motion-ease) hover:border-[color-mix(in_oklch,var(--foreground)_40%,var(--line))] data-current:border-foreground"
                  data-current={index === still ? "" : undefined}
                  aria-label={`Play from the picture at ${clock(entry.at_ms)}`}
                  aria-current={index === still ? "true" : undefined}
                  /* A little past the moment the change was seen, so the picture shown is the new one. */
                  onClick={() => playFrom(entry.at_ms + 200)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- a signed address from the bucket, sized by its own width and height */}
                  <img src={entry.url} alt="" width={entry.width} height={entry.height} loading="lazy" className="block h-full w-auto" />
                  <span className="absolute bottom-0.5 start-0.5 rounded-(--radius-inset) bg-overlay px-1 type-micro tabular-nums text-[white]">{clock(entry.at_ms)}</span>
                </button>
              ) : null,
            )}
          </ScrollFade>
        )}
      </div>

      {searching && (
        <div className="flex shrink-0 items-center gap-1 border-b border-b-line px-2 py-1.5">
          <InputGroup
            autoFocus
            type="search"
            aria-label="Search the transcript"
            placeholder="Search the transcript"
            groupClassName="min-w-0 flex-1"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setHitIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                step(event.shiftKey ? -1 : 1);
              }
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                closeSearch();
              }
            }}
            end={
              query.trim() ? (
                <span className="shrink-0 type-tiny tabular-nums text-muted-foreground" role="status">
                  {hits.length ? `${Math.min(hitIndex, hits.length - 1) + 1} of ${hits.length}` : "No matches"}
                </span>
              ) : undefined
            }
          />
          <TooltipGroup>
            <Tooltip content="Previous match" labels>
              <Button icon variant="quiet" className="shrink-0" disabled={hits.length < 2} onClick={() => step(-1)}>
                <ChevronUp />
              </Button>
            </Tooltip>
            <Tooltip content="Next match" labels>
              <Button icon variant="quiet" className="shrink-0" disabled={hits.length < 2} onClick={() => step(1)}>
                <ChevronDown />
              </Button>
            </Tooltip>
            <Tooltip content="Close search" labels>
              <Button icon variant="quiet" className="shrink-0" onClick={closeSearch}>
                <X />
              </Button>
            </Tooltip>
          </TooltipGroup>
        </div>
      )}

      {item.status === "uploading" && (
        <div className="flex shrink-0 items-center gap-3 border-b border-b-line px-4 py-3">
          <Progress className="min-w-0 flex-1" label="Uploading" showValue value={Math.round(item.progress * 100)} />
          <Button variant="quiet" className="h-8 min-h-8 shrink-0" onClick={() => dismissUpload(chatId, item.id)}>
            Cancel
          </Button>
        </div>
      )}
      {item.status === "upload-failed" && (
        <div className="shrink-0 p-3">
          {item.refusal ? (
            <PlanLimitNotice refusal={item.refusal} onDismiss={() => dismissUpload(chatId, item.id)} />
          ) : (
            <Alert
              tone="failure"
              title={item.error ?? "The upload failed"}
              actions={
                <>
                  {canRetryUpload(item.id) && (
                    <Button
                      onClick={() => {
                        const next = retryUpload(chatId, item.id);
                        if (next) onReplaced(next);
                      }}
                    >
                      Retry
                    </Button>
                  )}
                  <Button variant="quiet" onClick={() => dismissUpload(chatId, item.id)}>
                    Remove
                  </Button>
                </>
              }
            />
          )}
        </div>
      )}
      {working && (
        <div className="shrink-0 border-b border-b-line px-4 py-3">
          <Progress label="Transcribing" showValue={item.progress > 0} value={item.progress > 0 ? Math.round(item.progress * 100) : null} />
        </div>
      )}
      {item.status === "failed" && (
        <div className="shrink-0 border-b border-b-line p-3">
          <Alert tone="failure" title={item.error ?? "This recording could not be transcribed"} actions={canEdit ? <Button onClick={() => retryRecording(chatId, item.id)}>Retry</Button> : undefined} />
        </div>
      )}

      {passages.length > 0 ? (
        <MediaTranscript
          passages={passages}
          position={position}
          cited={cited}
          hits={hitKeys}
          currentHit={hit ? `${hit.passage}:${hit.sentence}` : null}
          query={searching ? query : ""}
          scrollTo={citedScroll}
          searchScroll={searchScroll}
          playing={playing}
          onSeek={playFrom}
          onQuote={onQuote ? (quote) => onQuote(quote, item) : undefined}
        />
      ) : status === "error" && stored ? (
        <div className="p-3">
          <Alert tone="failure" title={error ?? "The transcript could not be read"} actions={<Button onClick={retry}>Retry</Button>} />
        </div>
      ) : item.status === "ready" && status === "ready" ? (
        <p className="m-0 flex min-h-24 flex-1 items-center justify-center p-4 type-small text-muted-foreground">No speech was heard in this recording</p>
      ) : item.status === "failed" || item.status === "upload-failed" ? null : (
        <div className="flex min-h-0 flex-1 flex-col gap-5 py-5 ps-2 pe-5" aria-busy="true" aria-label="The transcript is on its way">
          {["w-11/12", "w-3/4", "w-5/6"].map((width) => (
            <div key={width} className="flex gap-3">
              <Skeleton className="h-3 w-11 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className={`h-3 ${width}`} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
