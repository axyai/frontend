"use client";

import { PanelFoot } from "@/components/products/axya/panels/PanelParts";
import { useEffect, useRef } from "react";
import { ScrollFade } from "@razzui/ui/foundations/ScrollFade";
import { FileViewer, type FilePlace } from "@/components/products/axya/connections/FileViewer";
import { SourcesList } from "@/components/products/axya/connections/SourcesList";
import { readChatPdfs, showChatPdf } from "@/components/products/axya/PdfDocuments";
import type { Desk } from "@/components/products/axya/panels/PanelDesk";
import { SOURCES_ITEM, fileItem, passageOf, type FileQuote } from "@/lib/axya/connections/ChatSources";
import { addContextItem } from "@/lib/axya/ContextItems";
import { useLinkedSources } from "@/lib/axya/connections/LinkedSources";

/* A chat's linked sources on its desk: the list of what the chat is linked to, and a linked file open in the viewer. A PDF a source brought in is one of the chat's papers, so it opens in the reader. */

export function SourcesDesk({ desk }: { desk: Desk }) {
  const chatId = desk.chatId;
  const linked = useLinkedSources({ chatId });
  /* A source that finishes reading may have added papers to the chat: the reader's list is read again. */
  const reading = linked.sources.filter((source) => source.status === "reading").length;
  const was = useRef(reading);
  useEffect(() => {
    if (was.current > reading) void readChatPdfs(chatId);
    was.current = reading;
  }, [reading, chatId]);
  return (
    <>
    <ScrollFade className="min-h-0 flex-1" innerClassName="mx-auto w-full max-w-xl px-2 py-3" surface="panel" role="region" aria-label="Sources">
      <SourcesList
        owner={{ chatId }}
        onOpenFile={(file) => {
          if (file.pdf_id) {
            void showChatPdf(chatId, file.pdf_id);
            desk.select("pdf");
          } else desk.select(fileItem({ fileId: file.id }));
        }}
      />
    </ScrollFade>
    <PanelFoot>{linked.sources.length ? `Linked from ${[...new Set(linked.sources.map((source) => source.provider_name))].join(" and ")}` : undefined}</PanelFoot>
    </>
  );
}

export function LinkedFileDesk({ desk, place }: { desk: Desk; place: FilePlace }) {
  const chatId = desk.chatId;
  const linked = useLinkedSources({ chatId });
  /* Lines chosen in the source join the chat's next question, as a chip that opens them again. */
  const quote = (chosen: FileQuote) => {
    addContextItem(chatId, { id: `file-${chosen.fileId}-${chosen.lineStart}-${chosen.lineEnd}`, kind: "file", text: chosen.text, fileName: chosen.path, fileId: chosen.fileId, lineStart: chosen.lineStart, lineEnd: chosen.lineEnd });
  };
  return <FileViewer place={{ ...place, passage: passageOf(fileItem(place)) }} onOpenFile={(fileId) => desk.select(fileItem({ fileId }))} onBack={() => desk.select(SOURCES_ITEM)} onQuote={linked.canEdit ? quote : undefined} />;
}
