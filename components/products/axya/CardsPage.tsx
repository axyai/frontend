"use client";

import { DEFAULT_SHELL_VARIANT } from "@/lib/axya/ShellStyle";
import { type ShellVariant } from "@razzui/ui/lib/workspace";
import { useCallback, useEffect, useState } from "react";
import { Flashcards } from "@/components/AxyaIcons";
import { Trash2 } from "@razzui/ui/icons";
import { Button } from "@razzui/ui/buttons/Button";
import { Markdown } from "@razzui/ui/content/Markdown";
import { MathText } from "@razzui/ui/content/Math";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { EmptyState, Skeleton } from "@/components/feedback/EmptyState";
import { SegmentedProgress } from "@razzui/ui/feedback/Progress";
import { toast } from "@razzui/ui/feedback/Toast";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Kbd } from "@razzui/ui/foundations/Kbd";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import { ListPageHeader, listPageFrame } from "@/components/products/axya/ListPage";
import { AxyaReadFailure, AxyaShell } from "@/components/products/axya/Shell";
import { deleteCardRow, listCardRows, rateCardRow, reviewRound, type CardRating, type CardRow, type ReviewCardRow } from "@/lib/api/cards";
import { errorMessage } from "@/lib/api/http";
import { failureSentence } from "@razzui/ui/lib/failure";
import { navigateAxya } from "@/lib/axya/SidebarState";
import { refreshCardsDue } from "@/lib/axya/CardsDue";
import { cn } from "@razzui/ui/lib/utils";

/* The Cards page: a person's flashcards, kept from chats (a reply's `cards` artifact, Save to my cards), and their review. The review comes first: the cards due now, one at a time, the front until Show answer (or Space), then the back with four ratings, each saying when that rating brings the card back (Again, Hard, Good, Easy; or 1 to 4). FSRS-6 schedules each card to come back just before it would be forgotten (backend/src/cards). With nothing due it says when the next card is. Under it, every card, newest first, with when it is due and Delete. */

const RATINGS: { rating: CardRating; label: string }[] = [
  { rating: 1, label: "Again" },
  { rating: 2, label: "Hard" },
  { rating: 3, label: "Good" },
  { rating: 4, label: "Easy" },
];

const panel = "flex flex-col border border-line rounded-(--radius) bg-card";

function Prose({ text, className }: { text: string; className?: string }) {
  return <Markdown source={text} size="base" anchors={false} className={cn("[&>:first-child]:mt-0 [&>:last-child]:mb-0", className)} />;
}

type Loaded = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; cards: CardRow[]; round: ReviewCardRow[]; due: number; at: number };

export function AxyaCardsPage({ variant = DEFAULT_SHELL_VARIANT }: { variant?: ShellVariant }) {
  return (
    <AxyaShell active="cards" variant={variant}>
      <CardsContent />
    </AxyaShell>
  );
}

function CardsContent() {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  const load = useCallback((signal?: AbortSignal) => {
    Promise.all([listCardRows(signal), reviewRound(signal)]).then(
      ([all, round]) => setLoaded({ state: "ready", cards: all.cards, round: round.cards, due: round.due, at: Date.now() }),
      (error: unknown) => {
        if (signal?.aborted) return;
        setLoaded({ state: "error", message: failureSentence(error) });
      },
    );
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const [removing, setRemoving] = useState<CardRow | null>(null);
  const remove = async (card: CardRow) => {
    setRemoving(null);
    if (loaded.state !== "ready") return;
    setLoaded({ ...loaded, cards: loaded.cards.filter((entry) => entry.id !== card.id), round: loaded.round.filter((entry) => entry.id !== card.id) });
    try {
      await deleteCardRow(card.id);
      void refreshCardsDue();
    } catch (error) {
      toast({ title: "The card was not deleted", description: errorMessage(error), tone: "failure" });
      load();
    }
  };

  const count = loaded.state === "ready" ? `${loaded.cards.length} ${loaded.cards.length === 1 ? "card" : "cards"}${loaded.due ? `, ${loaded.due} due` : ""}` : null;

  return (
    <div className="@container/content h-full min-h-0 overflow-y-auto">
      <div className={cn(listPageFrame, "flex flex-col gap-6")}>
        <ListPageHeader title="Cards" description="Flashcards you keep from chats, brought back just before you would forget them." count={count} />
        {loaded.state === "loading" ? (
          <div className="flex flex-col gap-6" role="status" aria-label="Loading your cards" aria-busy="true">
            <div className={cn(panel, "items-center gap-4 p-8")}>
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-9 w-36" />
            </div>
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-14 w-full" />
            ))}
          </div>
        ) : loaded.state === "error" ? (
          <AxyaReadFailure title="Your cards could not be read" message={loaded.message} onRetry={() => load()} />
        ) : loaded.cards.length === 0 ? (
          <EmptyState size="page"
            icon={<Flashcards />}
            title="No cards yet"
            description="Ask for flashcards in any chat, such as “make flashcards from this”, then press Save to my cards."
            action={<Button onClick={() => navigateAxya("new")}>Start a chat</Button>}
          />
        ) : (
          <>
            <Review
              round={loaded.round}
              cards={loaded.cards}
              at={loaded.at}
              onRated={(card) => setLoaded((current) => (current.state === "ready" ? { ...current, cards: current.cards.map((entry) => (entry.id === card.id ? card : entry)), due: Math.max(0, current.due - 1) } : current))}
              onAgain={() => load()}
            />
            <section aria-labelledby="all-cards" className="flex flex-col gap-2">
              <h2 id="all-cards" className="m-0 type-large font-semibold">
                All cards
              </h2>
              <ul className="m-0 flex list-none flex-col p-0">
                {loaded.cards.map((card) => (
                  <li key={card.id} className="flex min-h-14 items-center gap-3 border-b border-b-line py-2 last:border-b-0">
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <Clamp className="block font-medium">
                        <MathText text={card.front} />
                      </Clamp>
                      <Clamp className="muted block type-small">
                        <MathText text={card.back} />
                      </Clamp>
                    </div>
                    <span className="muted hidden shrink-0 type-small @min-[560px]/content:inline">
                      {new Date(card.due).getTime() <= loaded.at ? "Due now" : <>Due <RelativeTime value={card.due} /></>}
                    </span>
                    <Tooltip content="Delete card" labels>
                      <Button icon variant="quiet" aria-label={`Delete the card ${card.front.slice(0, 60)}`} onClick={() => setRemoving(card)}>
                        <Trash2 />
                      </Button>
                    </Tooltip>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
      <ConfirmDialog
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && void remove(removing)}
        title="Delete this card?"
        description="It and its review history are deleted for good."
        confirmLabel="Delete card"
        destructive
      />
    </div>
  );
}

/* The review: one due card at a time, front, then back and the ratings. */
function Review({ round, cards, at: loadedAt, onRated, onAgain }: { round: ReviewCardRow[]; cards: CardRow[]; at: number; onRated: (card: CardRow) => void; onAgain: () => void }) {
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const card = round[at];

  const rate = useCallback(
    async (rating: CardRating) => {
      if (!card || busy) return;
      setBusy(true);
      try {
        onRated(await rateCardRow(card.id, rating));
        void refreshCardsDue();
        setShown(false);
        setAt((current) => current + 1);
      } catch (error) {
        toast({ title: "The review was not saved", description: errorMessage(error), tone: "failure" });
      } finally {
        setBusy(false);
      }
    },
    [card, busy, onRated],
  );

  /* Space shows the answer; 1 to 4 rate it. Not while typing in a field. */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!card || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (!shown && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        setShown(true);
      } else if (shown && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        void rate(Number(event.key) as CardRating);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, shown, rate]);

  if (!card) {
    const upcoming = cards.map((entry) => entry.due).filter((due) => new Date(due).getTime() > loadedAt).sort()[0];
    return (
      <section aria-label="Review" className={cn(panel, "items-center gap-2 px-6 py-10 text-center")}>
        <h2 className="m-0 type-large font-semibold">{round.length ? "That is every card due" : "Nothing to review now"}</h2>
        <p className="muted m-0 type-small">
          {upcoming ? (
            <>
              The next card is due <RelativeTime value={upcoming} />.
            </>
          ) : (
            "Every card is due again later."
          )}
        </p>
        {round.length > 0 && (
          <Button variant="quiet" className="mt-2" onClick={onAgain}>
            Check for more
          </Button>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Review" className={panel}>
      <div className="flex min-h-11 items-center gap-3 border-b border-b-line px-4 py-2">
        <SegmentedProgress value={at} segments={round.length} aria-label="Cards reviewed" valueText={(value, all) => `${value} of ${all} reviewed`} className="max-w-48 flex-1 @max-[480px]/content:hidden" />
        <span className="muted type-small tabular-nums">
          {round.length - at} left
        </span>
      </div>
      <div className="flex min-h-48 flex-col items-center justify-center gap-4 px-6 py-8 text-center" aria-live="polite">
        <Markdown source={card.front} size="md" anchors={false} className="max-w-[60ch] [&>:first-child]:mt-0 [&>:last-child]:mb-0" />
        {shown && (
          <>
            <div className="h-px w-24 bg-line" aria-hidden="true" />
            <Prose text={card.back} className="max-w-[60ch]" />
          </>
        )}
      </div>
      <div className="flex min-h-14 flex-wrap items-center justify-center gap-2 border-t border-t-line px-4 py-3">
        {!shown ? (
          <Button variant="primary" onClick={() => setShown(true)}>
            Show answer <Kbd>Space</Kbd>
          </Button>
        ) : (
          RATINGS.map(({ rating, label }) => (
            <Button key={rating} variant={rating === 3 ? "primary" : "raised"} disabled={busy} onClick={() => void rate(rating)} aria-label={`${label}, again in ${card.next[rating]}`}>
              {label}
              <span className="type-tiny font-normal opacity-75">{card.next[rating]}</span>
            </Button>
          ))
        )}
      </div>
    </section>
  );
}
