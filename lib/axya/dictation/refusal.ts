import { ApiError } from "../../api/http";
import { DictationRefusal } from "./controller";
import { DICTATION_LIMIT_MS } from "./machine";

/* What a failed transcription request means for the reader: which failure it is, and the server's own sentence when the route wrote one (the speech route's refusals carry a `code`, or are a 4xx about the clip). Anything else gets the failure's own line. */
export function transcriptionRefusal(reason: unknown, online: boolean): DictationRefusal {
  if (!(reason instanceof ApiError)) return new DictationRefusal("refused");
  const { status, body, message } = reason;
  if (status === 0) return new DictationRefusal(online ? "unreachable" : "offline");
  if (status === 429) return new DictationRefusal("paused", body?.code === "rate_limited" ? message : undefined);
  if (status === 413) return new DictationRefusal("refused", `Dictation stops at ${DICTATION_LIMIT_MS / 60_000} minutes`);
  if (status === 401) return new DictationRefusal("refused", "Sign in again to dictate");
  if (status >= 500) return new DictationRefusal("unavailable", body?.code === "speech_unavailable" ? message : undefined);
  if (status === 400 || status === 415) return new DictationRefusal("refused", message);
  return new DictationRefusal("refused");
}
