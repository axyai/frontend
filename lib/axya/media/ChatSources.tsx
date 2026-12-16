"use client";

import { useCallback, useEffect } from "react";
import { AudioWaveform } from "@razzui/ui/icons";
import type { ReferenceSource } from "@razzui/ui/content/References";
import type { SlashCommand } from "@/components/products/axya/SlashCommands";
import { openRecording, registerMediaPage } from "@/lib/axya/media/MediaOpen";
import { addRecordingFiles } from "@/lib/axya/media/Recordings";
import { mediaKindOf, recordingFromAddress, type RecordingPlace } from "@/lib/axya/media/Transcript";

export { recordingPlace, transcriptItem, transcriptQuote, type RecordingPlace } from "@/lib/axya/media/Transcript";

/* Where recordings meet the chat page: a source that is a moment of a recording (how its chip, its card, and the References dialog word it, and where pressing it leads), a quoted stretch of a transcript on its way to the server and back, audio and video files chosen in the composer, and the /record command. The chat page calls these; nothing here draws. */

/* In a chat: opens the recordings and starts recording a lecture (the browser asks for the microphone); the chat page runs it. */
export const recordCommand: SlashCommand = {
  id: "record",
  label: "Record a lecture",
  description: "Record audio here and get its transcript",
  icon: <AudioWaveform />,
  aliases: ["recording", "lecture", "seminar", "talk"],
  category: "media",
  parameters: [],
  immediate: true,
};

/* What a chat page does with recordings: `open` plays a source that is a moment of a recording (false for any other source), and `addFiles` takes the audio and video among chosen files and hands back the rest. The page's recordings come forward whenever something asks (`show`), and a recording named in the address (`?rec=<id>&t=<seconds>`) opens as the chat does. */
export function useChatMedia(chatId: string, show: () => void) {
  useEffect(() => registerMediaPage(chatId, show), [chatId, show]);
  useEffect(() => {
    const named = recordingFromAddress(new URLSearchParams(window.location.search));
    if (named) openRecording(chatId, named.recordingId, named.startMs === null ? undefined : { startMs: named.startMs, endMs: null });
  }, [chatId]);
  const open = useCallback(
    (source: ReferenceSource & RecordingPlace): boolean => {
      if (!source.recordingId) return false;
      openRecording(chatId, source.recordingId, { startMs: source.startMs ?? 0, endMs: source.endMs ?? source.startMs ?? 0 });
      show();
      return true;
    },
    [chatId, show],
  );
  const addFiles = useCallback(
    (files: File[]): File[] => {
      const media = files.filter((file) => mediaKindOf(file) !== null);
      if (media.length) {
        const ids = addRecordingFiles(chatId, media);
        if (ids.length === 1) openRecording(chatId, ids[0]);
        show();
      }
      return files.filter((file) => mediaKindOf(file) === null);
    },
    [chatId, show],
  );
  return { open, addFiles };
}
