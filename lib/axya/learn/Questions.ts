"use client";

/* Where a learning chat's questions and problems stand (lib/api/learn.ts), for the cards in its replies (components/products/axya/learn/QuestionCard.tsx): read when the chat opens, read again when a card is not known yet (a question just posed) or a problem may have been concluded, and replaced by the server's answer when one is answered. */
import { useCallback, useEffect, useRef, useState } from "react";
import { answerQuestion, listQuestions, openHint, type LearnerAnswer, type QuestionState } from "@/lib/api/learn";

export function useLearnQuestions(chatId: string | null) {
  const [byId, setById] = useState<Record<string, QuestionState>>({});
  const asked = useRef(new Set<string>());
  const load = useCallback(() => {
    if (!chatId) return;
    listQuestions(chatId)
      .then((rows) => setById(Object.fromEntries(rows.map((row) => [row.call_id, row]))))
      .catch(() => undefined);
  }, [chatId]);
  useEffect(load, [load]);
  /* A card the list does not know yet asks once for the list again, so a question posed in this reply finds its row. */
  const state = useCallback(
    (callId: string): QuestionState | undefined => {
      const known = byId[callId];
      if (!known && !asked.current.has(callId)) {
        asked.current.add(callId);
        queueMicrotask(load);
      }
      return known;
    },
    [byId, load],
  );
  /* An answer: the card takes the server's state at once; the learner's next message comes back when every question of the reply is answered. */
  const answer = useCallback(
    async (callId: string, given: LearnerAnswer): Promise<string | null> => {
      if (!chatId) return null;
      const result = await answerQuestion(chatId, callId, given);
      setById((current) => ({ ...current, [callId]: result.state }));
      return result.message;
    },
    [chatId],
  );
  /* A problem's next hint, opened on the server: the card shows every hint opened so far. */
  const hint = useCallback(
    async (callId: string) => {
      if (!chatId) return;
      const next = await openHint(chatId, callId);
      setById((current) => ({ ...current, [callId]: next }));
    },
    [chatId],
  );
  /* Every question and problem the chat's replies posed, for the plan's learned nodes. */
  const all = Object.values(byId);
  return { state, answer, hint, all, refresh: load };
}
