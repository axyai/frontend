"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { toast } from "@razzui/ui/feedback/Toast";
import { transcribeSpeech } from "@/lib/api/dictation";
import { DictationController, DictationRefusal, type DictationPorts, type DictationSnapshot } from "@/lib/axya/dictation/controller";
import { insertDictated } from "@/lib/axya/dictation/insert";
import { MicrophoneError, openRecording } from "@/lib/axya/dictation/recorder";
import { transcriptionRefusal } from "@/lib/axya/dictation/refusal";

/* Dictation for one composer: press the microphone, speak, press again (or Send), and the words are typed into the draft at the caret. This joins the controller (lib/axya/dictation/controller.ts) to the browser: the microphone, the speech route, the draft's field, the composer's Send, and a toast for the one line a failure needs. Escape, from anywhere on the page, throws the recording away and leaves the draft as it was. */

export type Dictation = DictationSnapshot & {
  press: () => void;
  /* The composer's Send asks first: true when dictation took the press, and will send once the words are in. */
  takeSend: () => boolean;
  /* A draft to send now that its dictated words are in (Send was pressed while recording); a new object each time. */
  toSend: { draft: string } | null;
  /* The stretch of toolbar the meter draws in, and whether it is wide enough for a waveform and the time. Where it is not (a phone, a narrow pane), the button's own ring shows the level instead, so the level is shown once at every width. */
  meter: (node: HTMLElement | null) => void;
  roomy: boolean;
};

/* The narrowest meter that holds a waveform worth reading and the time beside it. */
const ROOMY_PX = 128;

/* Types the words through the browser's own editing, so the field's undo takes them back in one step and the composer's onChange sees them. */
function typeWords(node: HTMLTextAreaElement, words: string): string {
  const { value, selectionStart, selectionEnd } = node;
  const next = insertDictated(value, selectionStart, selectionEnd, words);
  const piece = next.value.slice(selectionStart, next.value.length - (value.length - selectionEnd));
  node.focus();
  node.setSelectionRange(selectionStart, selectionEnd);
  if (!document.execCommand("insertText", false, piece)) {
    node.setRangeText(piece, selectionStart, selectionEnd, "end");
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }
  node.setSelectionRange(next.caret, next.caret);
  /* A long dictation can end below the field's last visible line; once the field has taken its new height, the end of the words is brought into view. */
  if (next.caret >= node.value.length)
    requestAnimationFrame(() => {
      node.scrollTop = node.scrollHeight;
    });
  return node.value;
}

export function useDictation(field: RefObject<HTMLTextAreaElement | null>): Dictation {
  const [toSend, setToSend] = useState<{ draft: string } | null>(null);
  const ports: DictationPorts = {
    open: (onLost) =>
      openRecording(onLost).catch((reason: unknown) => {
        throw new DictationRefusal(reason instanceof MicrophoneError ? reason.failure : "busy");
      }),
    transcribe: (clip, durationMs, signal) =>
      transcribeSpeech(clip, durationMs, signal).then(
        (answer) => answer.text,
        (reason: unknown) => {
          if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
          throw transcriptionRefusal(reason, navigator.onLine !== false);
        },
      ),
    online: () => navigator.onLine !== false,
    insert: (words) => (field.current ? typeWords(field.current, words) : words),
    send: (draft) => setToSend({ draft }),
    focus: () => field.current?.focus(),
    notify: (line, tone, retry) => toast({ title: line, tone, action: retry ? { label: "Retry", onClick: retry } : undefined }),
  };
  const [controller] = useState(() => new DictationController(ports));
  useLayoutEffect(() => {
    controller.use(ports);
  });
  useEffect(() => controller.dispose, [controller]);

  const snapshot = useSyncExternalStore(controller.subscribe, controller.read, () => DictationController.idle);

  /* Escape cancels from wherever the keyboard is, before the chat reads it as Stop. */
  const active = snapshot.phase !== "idle";
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      controller.cancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [active, controller]);

  const [roomy, setRoomy] = useState(true);
  const watching = useRef<ResizeObserver | null>(null);
  const meter = useCallback((node: HTMLElement | null) => {
    watching.current?.disconnect();
    watching.current = null;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setRoomy(entry.contentRect.width >= ROOMY_PX));
    observer.observe(node);
    watching.current = observer;
  }, []);

  return { ...snapshot, press: controller.press, takeSend: controller.takeSend, toSend, meter, roomy };
}

/* The composer's Send, called once for each draft dictation hands back, with the composer's state as it is after the words landed. */
export function useDictatedSend({ toSend }: Dictation, send: (draft: string) => void) {
  const sendNow = useEffectEvent(send);
  useEffect(() => {
    if (toSend) sendNow(toSend.draft);
  }, [toSend]);
}
