"use client";

import { useState } from "react";
import { Copy, Quote } from "@razzui/ui/icons";
import { MessageSquareText } from "@/components/AxyaIcons";
import { Button } from "@razzui/ui/buttons/Button";
import { chatBubble } from "@razzui/ui/chat/Conversation";
import { ColorRow } from "@razzui/ui/pickers/ColorSelect";
import { CommentCard } from "@/components/products/axya/CommentCard";
import { ContextChipList } from "@/components/products/axya/ContextChip";
import { PaperSheet } from "@/components/products/axya/site/PaperSheet";
import { homeStage } from "@/components/products/axya/site/HomeParts";
import { highlightColors } from "@/lib/axya/PdfAnnotations";
import { demoPassageChip, demoReader, demoReaderPage } from "@/data/axya-demo";

/* Reading beside the chat: a page of the paper as the reader shows it, with the passage marked and the reader's bar over the selection (the six highlight colors, Comment, Copy, and Add to chat), the comment on the passage once there is one, and beside the page the person's next question, which carries the passage as a chip in the highlight's color. Choosing a color recolors the mark and the chip; Comment opens the comment card; Add to chat puts the passage on the question, and pressing it again takes it off. Live, calling nothing. */

export function ReadingStage() {
  const [color, setColor] = useState("yellow");
  const [added, setAdded] = useState(true);
  const [commented, setCommented] = useState(true);
  const name = highlightColors.find((entry) => entry.id === color)?.name.toLowerCase() ?? color;
  const ignore = () => undefined;
  return (
    <div className={`${homeStage} grid grid-cols-1 gap-0 @min-[900px]/site:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]`}>
      <div className="flex min-w-0 justify-center px-[clamp(16px,3.5cqi,44px)] pt-[clamp(20px,3.5cqi,40px)] mask-[linear-gradient(to_bottom,black_84%,transparent)]">
        <div className="w-full max-w-[540px]">
          <PaperSheet
            page={{ title: demoReaderPage.paper.title, byline: `${demoReaderPage.paper.authors}, ${demoReaderPage.paper.venue}`, before: demoReaderPage.before, passage: demoReaderPage.passage, after: demoReaderPage.after }}
            color={color}
            rest={6}
            className="rounded-t-(--radius-card)"
            aside={
              <div className="my-1.5 flex w-max max-w-full flex-wrap items-center gap-1 self-center rounded-(--radius-popover) border border-line bg-panel p-1.5 text-foreground shadow-(--popover-shadow) [font-family:var(--font-sans)]">
                <ColorRow value={color} onChange={setColor} colors={highlightColors} label="Highlight color" />
                <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-line" />
                <Button variant="quiet" aria-pressed={commented} onClick={() => setCommented((value) => !value)}>
                  <MessageSquareText />
                  Comment
                </Button>
                <Button icon variant="quiet" aria-label="Copy" tabIndex={-1} inert>
                  <Copy />
                </Button>
                <Button variant={added ? "raised" : "primary"} aria-pressed={added} onClick={() => setAdded((value) => !value)}>
                  <Quote />
                  {added ? "Added" : "Add to chat"}
                </Button>
              </div>
            }
          />
        </div>
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-5 border-t border-line p-[clamp(16px,2.6cqi,28px)] @min-[900px]/site:border-s @min-[900px]/site:border-t-0">
        {commented && (
          <div className="rounded-(--radius-tray) border border-line bg-panel p-1 shadow-(--lit-drop)">
            <CommentCard readOnly currentUser={demoReader.name} highlight={{ id: "reading-comment", pageNumber: 1, text: demoReaderPage.passage, tone: color, note: demoReaderPage.comment.note, isComment: true, createdBy: demoReaderPage.comment.author, createdAt: demoReaderPage.comment.createdAt }} onColor={ignore} onEdit={ignore} onDelete={ignore} onCopy={ignore} onAddToChat={ignore} />
          </div>
        )}
        <div className="flex min-w-0 flex-col items-end gap-2">
          {added && <ContextChipList items={[demoPassageChip(color)]} label="Sent with the question" className="justify-end" />}
          <div className={`max-w-[92%] px-4 py-3 text-[14px] ${chatBubble}`}>Is the smoothness assumption needed, or only convenient for the proof?</div>
        </div>
        <p className="sr-only" aria-live="polite">
          {added ? `The passage goes with the question, marked in ${name}.` : "The passage does not go with the question."}
        </p>
      </div>
    </div>
  );
}
