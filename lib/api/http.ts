import Cookies from "js-cookie";
import { refreshAccessToken } from "@/lib/api-client";
import { answeredWithError, unreachable } from "@razzui/ui/lib/failure";
import { clearSessionCookies } from "@/lib/session-cookies";
import { API_URL } from "@/lib/site-urls";

/* The one fetch every typed client under lib/api/ goes through: it sends the access token from the `accessToken` cookie as a bearer token, trades the refresh token for a new pair once when the server answers 401 (sharing the refresh with the axios client in lib/api-client.ts, so two clients never refresh at once), and rejects with an ApiError carrying the status and the server's own sentence. A request that never reached the server rejects with status 0 and @razzui/ui/lib/failure's sentence. */

export class ApiError extends Error {
  readonly status: number;
  /* The parsed body of the refusal, for fields beside `message` (secondsRemaining, code). */
  readonly body: Record<string, unknown> | null;
  /* How long the server asked to wait before trying again, in seconds (its Retry-After, or a `retry_after` in the body); null when it did not say. */
  readonly retryAfter: number | null;
  constructor(status: number, message: string, body: Record<string, unknown> | null = null, retryAfter: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.retryAfter = retryAfter;
  }
  /* The request never reached the server. */
  get unreachable() {
    return this.status === 0;
  }
}

export type Query = Record<string, string | number | boolean | null | undefined>;

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  /* Public routes (sign-in) send no token and never refresh. */
  auth?: boolean;
};

/* The server's sentence: a string, or a validation list joined into one paragraph. */
function messageOf(body: Record<string, unknown> | null, status: number): string {
  const message = body?.message;
  if (Array.isArray(message)) return message.filter((line) => typeof line === "string").join(" ") || answeredWithError(status);
  if (typeof message === "string" && message.trim()) return message;
  if (status === 429) return "Too many requests. Wait a minute, then try again.";
  return answeredWithError(status);
}

/* Retry-After as seconds: a number of seconds, or an HTTP date turned into the seconds until it; else a `retry_after` the body carries. Null when neither says, or what they say is not a wait. */
export function retryAfterOf(header: string | null, body: Record<string, unknown> | null = null, now = Date.now()): number | null {
  const value = header?.trim();
  if (value) {
    if (/^\d+$/.test(value)) return Number(value);
    const at = Date.parse(value);
    if (Number.isFinite(at)) return Math.max(0, Math.ceil((at - now) / 1000));
  }
  const fromBody = body?.retry_after;
  return typeof fromBody === "number" && Number.isFinite(fromBody) && fromBody >= 0 ? Math.ceil(fromBody) : null;
}

function address(path: string, query?: Query) {
  const url = new URL(path.replace(/^\/+/, ""), `${API_URL}/`);
  for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  return url.toString();
}

async function send(path: string, options: RequestOptions, token: string | undefined): Promise<Response> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(address(path, options.query), {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
      cache: "no-store",
    });
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === "AbortError") throw reason;
    throw new ApiError(0, unreachable());
  }
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const auth = options.auth ?? true;
  const token = auth ? Cookies.get("accessToken") : undefined;
  let response = await send(path, options, token);
  if (response.status === 401 && auth && Cookies.get("refreshToken")) {
    let fresh: string | null = null;
    try {
      fresh = await refreshAccessToken();
    } catch {
      clearSessionCookies();
    }
    if (fresh) response = await send(path, options, fresh);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!response.ok) {
    const record = body && typeof body === "object" ? (body as Record<string, unknown>) : null;
    throw new ApiError(response.status, messageOf(record, response.status), record, retryAfterOf(response.headers.get("Retry-After"), record));
  }
  return body as T;
}

/* The sentence to show for anything a request rejected with. */
export function errorMessage(reason: unknown, fallback = "Something went wrong. Try again.") {
  if (reason instanceof Error && reason.message) return reason.message;
  return fallback;
}
