import Cookies from "js-cookie";
import { refreshAccessToken } from "@/lib/api-client";
import { ApiError, retryAfterOf } from "@/lib/api/http";
import { answeredWithError, unreachable } from "@razzui/ui/lib/failure";
import { API_URL } from "@/lib/site-urls";

/* Dictation, POST /speech/transcribe (backend/src/speech/speech.controller.ts): one recorded clip in `audio` with its length in `duration_ms`, and its words back. Free on every plan and limited by rate only (429 with `retry_after`); 503 with `code: "speech_unavailable"` when nothing can transcribe. The clip is multipart, which lib/api/http.ts does not send, so this makes its own request with the same token and the same single refresh. Outside production the server may answer from its test transcriber, and says so in `transcriber`. */

export type Dictated = { text: string; language: string | null; duration_ms: number | null; transcriber: "speech" | "test" };

const extensionOf = (type: string) => (type.includes("webm") ? "webm" : type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : type.includes("wav") ? "wav" : "bin");

export async function transcribeSpeech(clip: Blob, durationMs: number, signal?: AbortSignal): Promise<Dictated> {
  const post = async (token: string | undefined) => {
    const form = new FormData();
    form.append("audio", clip, `dictation.${extensionOf(clip.type)}`);
    form.append("duration_ms", String(Math.round(durationMs)));
    const headers: Record<string, string> = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetch(`${API_URL}/speech/transcribe`, { method: "POST", headers, body: form, signal, cache: "no-store" });
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
      throw new ApiError(0, unreachable());
    }
  };
  let response = await post(Cookies.get("accessToken"));
  if (response.status === 401 && Cookies.get("refreshToken")) {
    const fresh = await refreshAccessToken().catch(() => null);
    if (fresh) response = await post(fresh);
  }
  const text = await response.text().catch(() => "");
  let body: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = text ? JSON.parse(text) : null;
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const message = typeof body?.message === "string" && body.message.trim() ? body.message : answeredWithError(response.status);
    throw new ApiError(response.status, message, body, retryAfterOf(response.headers.get("Retry-After"), body));
  }
  return { text: typeof body?.text === "string" ? body.text : "", language: typeof body?.language === "string" ? body.language : null, duration_ms: typeof body?.duration_ms === "number" ? body.duration_ms : null, transcriber: body?.transcriber === "test" ? "test" : "speech" };
}
