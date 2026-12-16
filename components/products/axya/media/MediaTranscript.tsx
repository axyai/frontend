"use client";

import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent } from "react";
import { Copy, MessageSquarePlus } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Math as Formula, splitMath } from "@razzui/ui/content/Math";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { Tooltip, TooltipGroup } from "@razzui/ui/overlays/Tooltip";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import type { TranscriptPassage } from "@/lib/api/recordings";
import { clock, quoteOf } from "@/lib/axya/media/Transcript";

/* A lecture's transcript, read along with its playback: timed paragraphs, each with its start in the margin (pressing it plays from there) and its sentences, which light as they are spoken and can be pressed to play from that sentence. Mathematics a transcriber wrote between dollar signs is typeset. The stretch a citation or a quote points at stays marked in the highlighter's amber; the words a search found are marked in blue, and the sentence of the current match carries a light blue band (a ring would box every line the sentence runs over; a band on every match would bury the words). While the recording plays, the paragraph being spoken is kept in view, unless the reader scrolled in the last few seconds. Selecting text offers Copy and Add to chat, which quotes the whole sentences the selection runs through, with their times. The paragraph starts are one roving tab stop (Up, Down, Home, and End move between them). Only the paragraphs whose state changed are drawn again as the clock moves. */

export type TranscriptQuote = { text: string; start_ms: number; end_ms: number };

/* How long after the reader's own scroll the transcript leaves the position alone. */
const HANDS_OFF_MS = 4000;

const sentenceClass =
  "rounded-(--radius-inset) [box-decoration-break:clone] cursor-pointer transition-[background-color] duration-(--motion-fade-duration) ease-(--motion-ease) hover:bg-[color-mix(in_oklch,var(--foreground)_6%,transparent)] data-now:bg-[color-mix(in_oklch,var(--foreground)_10%,transparent)] data-cited:bg-[color-mix(in_oklch,var(--hue-amber)_34%,transparent)]! data-[hit=current]:bg-[color-mix(in_oklch,var(--hue-blue)_18%,transparent)]!";

/* A sentence's words with its formulas typeset, and the words a search found marked. */
function Sentence({ text, words }: { text: string; words: readonly string[] }) {
  const parts = splitMath(text);
  const pattern = words.length ? new RegExp(`(${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi") : null;
  return (
    <>
      {parts.map((part, index) =>
        part.tex ? (
          <Formula key={index} tex={part.value} />
        ) : pattern ? (
          <span key={index}>
            {part.value.split(pattern).map((piece, at) =>
              at % 2 ? (
                <mark key={at} className="rounded-(--radius-inset) bg-[color-mix(in_oklch,var(--hue-blue)_45%,transparent)] text-inherit">
                  {piece}
                </mark>
              ) : (
                piece
              ),
            )}
          </span>
        ) : (
          <span key={index}>{part.value}</span>
        ),
      )}
    </>
  );
}

const NO_WORDS: readonly string[] = [];

const PassageView = memo(function PassageView({
  passage,
  index,
  now,
  cited,
  hits,
  currentHit,
  words,
  focusable,
  onSeek,
}: {
  passage: TranscriptPassage;
  index: number;
  /* The sentence being spoken, or -1 when this is not the paragraph being spoken. */
  now: number;
  /* The sentences of this paragraph a citation marks, as a string of their indexes ("0,1,2"), so the memo compares it by value. */
  cited: string;
  hits: string;
  currentHit: number;
  /* The words searched for, joined by a space; marked in the sentences the search found. */
  words: string;
  focusable: boolean;
  onSeek: (ms: number) => void;
}) {
  const citedSet = new Set(cited ? cited.split(",").map(Number) : []);
  const hitSet = new Set(hits ? hits.split(",").map(Number) : []);
  const found = words ? words.split(" ") : NO_WORDS;
  return (
    <li className="group/passage min-w-0" data-passage={index} data-active={now >= 0 ? "" : undefined}>
      <div className="flex min-w-0 items-baseline gap-3">
        <button
          type="button"
          tabIndex={focusable ? 0 : -1}
          data-stamp=""
          className="w-11 shrink-0 rounded-(--radius-inset) border-0 bg-transparent px-0 py-px text-end type-tiny tabular-nums text-muted-foreground transition-[color] duration-(--motion-control-duration) ease-(--motion-ease) hover:text-foreground group-data-active/passage:text-foreground group-data-active/passage:font-medium"
          aria-label={`Play from ${clock(passage.start_ms)}`}
          onClick={() => onSeek(passage.start_ms)}
        >
          {clock(passage.start_ms)}
        </button>
        <div className="min-w-0 flex-1">
          {passage.speaker && <p className="m-0 mb-0.5 type-tiny font-medium text-muted-foreground">{passage.speaker}</p>}
          <p className="m-0 text-[13.5px] leading-[1.65] wrap-anywhere text-foreground">
            {passage.sentences.map((sentence, at) => (
              <span key={at}>
                {at > 0 && " "}
                <span
                  className={sentenceClass}
                  data-s={`${index}:${at}`}
                  data-now={at === now ? "" : undefined}
                  data-cited={citedSet.has(at) ? "" : undefined}
                  data-hit={hitSet.has(at) ? (at === currentHit ? "current" : "") : undefined}
                  onClick={() => {
                    /* A press plays from the sentence; the end of a selection does not. */
                    if (window.getSelection()?.isCollapsed !== false) onSeek(sentence.start_ms);
                  }}
                >
                  <Sentence text={sentence.text} words={hitSet.has(at) ? found : NO_WORDS} />
                </span>
              </span>
            ))}
          </p>
        </div>
      </div>
    </li>
  );
});

export function MediaTranscript({
  passages,
  position,
  cited,
  hits,
  currentHit,
  query,
  scrollTo,
  searchScroll,
  playing,
  onSeek,
  onQuote,
}: {
  passages: readonly TranscriptPassage[];
  /* The paragraph and the sentence being spoken; -1 before the first. */
  position: { passage: number; sentence: number };
  /* `passage:sentence` keys a citation or a quote marks. */
  cited: ReadonlySet<string>;
  /* `passage:sentence` keys a search found, and the one it stands on. */
  hits: ReadonlySet<string>;
  currentHit: string | null;
  /* What was searched for, so its words are marked inside the sentences found. */
  query: string;
  /* A paragraph to bring into view now, whatever the reader last did: the one a citation opened, and the one a search stepped to. Each one's key changes per request. */
  scrollTo: { passage: number; key: number } | null;
  searchScroll: { passage: number; key: number } | null;
  playing: boolean;
  onSeek: (ms: number) => void;
  /* Adds the selected sentences to the chat as a quote; without it only Copy is offered. */
  onQuote?: (quote: TranscriptQuote) => void;
}) {
  const { motion } = useAppearance();
  const viewport = useRef<HTMLDivElement>(null);
  const handsOff = useRef(0);
  const [focusIndex, setFocusIndex] = useState(0);
  const [selection, setSelection] = useState<{ quote: TranscriptQuote; x: number; y: number } | null>(null);
  const roving = Math.min(focusIndex, Math.max(0, passages.length - 1));

  const bring = (index: number, smooth: boolean) => {
    const element = viewport.current;
    const item = element?.querySelector<HTMLElement>(`[data-passage="${index}"]`);
    if (!element || !item) return;
    const frame = element.getBoundingClientRect();
    const box = item.getBoundingClientRect();
    if (box.top >= frame.top && box.bottom <= frame.bottom) return;
    element.scrollTo({ top: element.scrollTop + box.top - frame.top - Math.min(element.clientHeight / 4, 72), behavior: smooth && motion === "full" ? "smooth" : "auto" });
  };

  /* The reader's own scrolling pauses following for a few seconds. */
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const mark = () => {
      handsOff.current = performance.now();
    };
    element.addEventListener("wheel", mark, { passive: true });
    element.addEventListener("touchmove", mark, { passive: true });
    element.addEventListener("keydown", mark);
    return () => {
      element.removeEventListener("wheel", mark);
      element.removeEventListener("touchmove", mark);
      element.removeEventListener("keydown", mark);
    };
  }, []);

  /* Playback keeps the paragraph being spoken in view. */
  useEffect(() => {
    if (!playing || position.passage < 0 || performance.now() - handsOff.current < HANDS_OFF_MS) return;
    bring(position.passage, true);
    // Only a new paragraph moves the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position.passage, playing]);

  /* A citation or a search step brings its paragraph into view at once. */
  const scrollKey = scrollTo?.key;
  useLayoutEffect(() => {
    if (!scrollTo) return;
    handsOff.current = 0;
    bring(scrollTo.passage, false);
    // Each request scrolls once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey]);
  const searchKey = searchScroll?.key;
  useLayoutEffect(() => {
    if (!searchScroll) return;
    handsOff.current = performance.now();
    bring(searchScroll.passage, false);
    // Each step scrolls once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey]);

  /* A selection inside the transcript offers its actions under its end. */
  useEffect(() => {
    const read = () => {
      const chosen = document.getSelection();
      const element = viewport.current;
      if (!chosen || chosen.isCollapsed || !element || !chosen.anchorNode || !element.contains(chosen.anchorNode) || !chosen.focusNode || !element.contains(chosen.focusNode)) return setSelection(null);
      /* Every sentence the selection touches, wherever its ends fall (inside a formula, between two sentences, on the paragraph itself). */
      const range = chosen.getRangeAt(0);
      const touched = [...element.querySelectorAll<HTMLElement>("[data-s]")].filter((sentence) => range.intersectsNode(sentence));
      const from = touched[0]?.dataset.s;
      const to = touched[touched.length - 1]?.dataset.s;
      const quote = from && to ? quoteOf(passages, from, to) : null;
      if (!quote) return setSelection(null);
      const box = range.getBoundingClientRect();
      setSelection({ quote, x: box.left + box.width / 2, y: box.bottom + 8 });
    };
    const settle = () => window.setTimeout(read, 0);
    document.addEventListener("mouseup", settle);
    document.addEventListener("keyup", settle);
    document.addEventListener("touchend", settle);
    return () => {
      document.removeEventListener("mouseup", settle);
      document.removeEventListener("keyup", settle);
      document.removeEventListener("touchend", settle);
    };
  }, [passages]);

  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    if (!(event.target instanceof HTMLElement) || !event.target.hasAttribute("data-stamp")) return;
    const last = passages.length - 1;
    const next = event.key === "ArrowDown" ? Math.min(last, roving + 1) : event.key === "ArrowUp" ? Math.max(0, roving - 1) : event.key === "Home" ? 0 : event.key === "End" ? last : null;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    handsOff.current = performance.now();
    setFocusIndex(next);
    event.currentTarget.querySelectorAll<HTMLElement>("[data-stamp]")[next]?.focus();
  };
  const onFocus = (event: FocusEvent<HTMLOListElement>) => {
    const stamps = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-stamp]")];
    const index = stamps.indexOf(event.target as HTMLElement);
    if (index >= 0 && index !== roving) setFocusIndex(index);
  };

  /* Which sentences of each paragraph are marked, as strings the memoized paragraphs compare by value. */
  const byPassage = (keys: ReadonlySet<string>) => {
    const map = new Map<number, number[]>();
    for (const key of keys) {
      const [passage, sentence] = key.split(":").map(Number);
      map.set(passage, [...(map.get(passage) ?? []), sentence]);
    }
    return map;
  };
  const citedBy = byPassage(cited);
  const hitsBy = byPassage(hits);
  const [hitPassage, hitSentence] = currentHit ? currentHit.split(":").map(Number) : [-1, -1];
  const words = query.trim().split(/\s+/).filter((word) => word.length > 1).join(" ");
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ScrollFade fade="none" className="min-h-0 flex-1" surface="panel" viewportRef={viewport} role="region" aria-label="Transcript">
        <ol className="m-0 flex list-none flex-col gap-5 py-5 ps-2 pe-5" onKeyDown={onKeyDown} onFocus={onFocus}>
          {passages.map((passage, index) => (
            <PassageView
              key={passage.index}
              passage={passage}
              index={index}
              now={index === position.passage ? position.sentence : -1}
              cited={(citedBy.get(index) ?? []).join(",")}
              hits={(hitsBy.get(index) ?? []).join(",")}
              currentHit={index === hitPassage ? hitSentence : -1}
              words={hitsBy.has(index) ? words : ""}
              focusable={index === roving}
              onSeek={onSeek}
            />
          ))}
        </ol>
      </ScrollFade>
      {selection && (
        <div
          className="fixed z-50 flex items-center gap-0.5 rounded-(--radius-popover) border border-line bg-(--popover) p-1 text-foreground shadow-(--popover-shadow) glass [animation:popover-enter_var(--motion-fade-duration)_var(--motion-ease)] [translate:-50%_0] left-(--at-x) top-(--at-y) motion-off:[animation:none] [&_.button]:rounded-(--radius-item)!"
          role="dialog"
          aria-label="Selection actions"
          style={{ "--at-x": `${Math.max(60, Math.min(window.innerWidth - 60, selection.x))}px`, "--at-y": `${Math.min(window.innerHeight - 56, selection.y)}px` } as CSSProperties}
          onMouseDown={(event) => event.preventDefault()}
        >
          <TooltipGroup>
            <Tooltip content="Copy" labels>
              <Button
                icon
                variant="quiet"
                className="size-8 min-h-8"
                onClick={() => {
                  void navigator.clipboard?.writeText(selection.quote.text).catch(() => undefined);
                  document.getSelection()?.removeAllRanges();
                  setSelection(null);
                }}
              >
                <Copy />
              </Button>
            </Tooltip>
            {onQuote && (
              <Tooltip content="Add to chat" labels>
                <Button
                  icon
                  variant="quiet"
                  className="size-8 min-h-8"
                  onClick={() => {
                    onQuote(selection.quote);
                    document.getSelection()?.removeAllRanges();
                    setSelection(null);
                  }}
                >
                  <MessageSquarePlus />
                </Button>
              </Tooltip>
            )}
          </TooltipGroup>
        </div>
      )}
    </div>
  );
}
