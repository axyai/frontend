"use client";

import { Fragment, type ReactNode } from "react";
import { Markdown } from "@razzui/ui/content/Markdown";
import { InlineCitation, chatReply } from "@razzui/ui/chat/Conversation";
import { useStreamRelease } from "@razzui/ui/motion/StreamingText";
import type { AxyaSiteSource } from "@/lib/axya/Site";
import { cn } from "@razzui/ui/lib/utils";

/* A reply that cites its sources by name ("Local law") instead of by number, for Axya's site, which numbers nothing. It is drawn as Conversation's MessageMarkdown draws a reply: content/Markdown in the reply's reading size, paced by StreamingText's useStreamRelease while `streaming` (the even pace under Full, as it arrives under Reduced, whole under Off), with each `[@key]` in the text turned into Conversation's InlineCitation chip for that source through Markdown's transformText, so hovering a chip previews its passage and pressing it opens the card. A citation still arriving waits off screen until its closing bracket, so a half-written chip never shows as text. */

const citation = /(\[@[a-z0-9-]+\])/;
const whole = /^\[@([a-z0-9-]+)\]$/;

export function CitedReply({
  text,
  sources,
  streaming = false,
  onOpenSource,
  idPrefix = "axya-site-reply",
  className,
}: {
  text: string;
  sources: readonly AxyaSiteSource[];
  streaming?: boolean;
  /* Where a cited passage lives; the card offers Open page when the host can show it. */
  onOpenSource?: (source: AxyaSiteSource) => void;
  idPrefix?: string;
  className?: string;
}) {
  const release = useStreamRelease({ text, streaming, smooth: true, by: "word", pieces: false });
  let shown = text.slice(0, release.shown);
  /* Hold back an unclosed citation until it is whole. */
  const open = shown.lastIndexOf("[@");
  if (open > shown.lastIndexOf("]")) shown = shown.slice(0, open);
  const transform = (run: string, key: string): ReactNode =>
    run.split(citation).map((part, index) => {
      const match = whole.exec(part);
      if (!match) return part;
      const source = sources.find((entry) => entry.key === match[1]);
      if (!source) return null;
      return (
        <Fragment key={`${key}.${index}`}>
          <InlineCitation
            label={source.label}
            sources={[{ id: source.key, title: source.title, detail: source.detail, description: source.passage }]}
            onOpenSource={onOpenSource ? () => onOpenSource(source) : undefined}
          />
        </Fragment>
      );
    });
  return (
    <div className={cn("min-w-0", chatReply, className)}>
      <Markdown source={shown} streaming={!release.done} size="base" anchors={false} idPrefix={idPrefix} transformText={transform} />
    </div>
  );
}
