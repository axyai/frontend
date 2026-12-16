"use client";

import type { CSSProperties } from "react";
import { Skeleton } from "@/components/feedback/EmptyState";
import { paperMock } from "@razzui/ui/chat/RetrievalChunks";
import { cn } from "@razzui/ui/lib/utils";

/* The reader's paper while nothing is drawn on it, kept apart from PdfViewer.tsx so the panel can show it without loading pdf.js on the server. */

/* A page not drawn yet: faint lines of type where the text will be. */
export function SheetLines() {
  return (
    <div className="absolute inset-0 flex flex-col gap-[2.2%] p-[9%]" aria-hidden="true">
      <Skeleton className="h-[2.4%] w-3/5 opacity-50" />
      {Array.from({ length: 10 }, (_, index) => (
        <Skeleton key={index} className={cn("h-[1.2%] opacity-40", index % 4 === 3 ? "w-3/4" : "w-full")} />
      ))}
    </div>
  );
}

export function SheetPlaceholder({ width, aspect, label }: { width: number; aspect: number; label: string }) {
  const style = { "--sheet-w": `${width}px`, "--sheet-h": `${width * aspect}px` } as CSSProperties;
  return (
    <div className="flex flex-col items-center" role="status" aria-label={label} aria-busy="true">
      <div className={cn("relative shrink-0 w-(--sheet-w) h-(--sheet-h)", paperMock)} style={style} hidden={width <= 0}>
        <SheetLines />
      </div>
    </div>
  );
}
