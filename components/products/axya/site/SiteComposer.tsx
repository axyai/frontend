"use client";

import type { ReactNode } from "react";
import { ArrowUp, Mic, Paperclip } from "@thry/ui/icons";
import { Button } from "@thry/ui/buttons/Button";

/* The app's composer as a picture, drawn with ChatPanel's own composer classes: the chips a message carries, the field's text or its placeholder, then attach, the microphone, the model, and Send, exactly the controls a chat in the app has (no research modes, which the app does not offer). The host shows it inside something inert, or passes `onSend` to make Send a real button of its demo. */
export function SiteComposer({ text, placeholder = "Message Axya", context, model, onSend, className }: { text?: string; placeholder?: string; context?: ReactNode; model?: ReactNode; onSend?: () => void; className?: string }) {
  return (
    <div>
      {context && <div className="flex flex-wrap items-center gap-1.5 px-1 pt-1">{context}</div>}
      <div data-empty={text ? undefined : ""}>
        {text || placeholder}
      </div>
      <div>
        <Button icon variant="quiet" aria-label="Attach files" tabIndex={-1}>
          <Paperclip />
        </Button>
        <Button icon variant="quiet" aria-label="Dictate" tabIndex={-1}>
          <Mic />
        </Button>
        <span className="flex-1" />
        {model && <span className="inline-flex h-8 items-center px-2 type-small text-muted-foreground">{model}</span>}
        <Button icon variant="primary" aria-label="Send" disabled={!onSend && !text} tabIndex={onSend ? undefined : -1} onClick={onSend}>
          <ArrowUp />
        </Button>
      </div>
    </div>
  );
}
