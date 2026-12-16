import { answeredWithError, reach } from "@razzui/ui/lib/failure";

/* The browser side every product's database client shares (lib/<product>/<Name>Api.ts): one fetch that rejects with the server's own message, or with @razzui/ui/lib/failure's sentence when the request never reached it, which the pages show as their error state, and a query-string builder that skips empty values. Pages that move onto these follow AGENTS.md's shape: optimistic updates that re-read on failure. Response types are imported from the db/queries file that defines them (type-only, so nothing server-side reaches the browser bundle). */

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await reach(url, { cache: "no-store", ...init, headers: { "content-type": "application/json", ...init?.headers } });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? answeredWithError(response.status));
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

export type QueryValue = string | number | boolean | null | undefined;

export function withQuery(path: string, params: Record<string, QueryValue> = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

export const send = <T>(method: "POST" | "PATCH" | "PUT" | "DELETE", url: string, body?: unknown) => apiRequest<T>(url, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/* The paging, sorting, and search every list endpoint takes. */
export type ListOptions<S extends string> = { limit?: number; offset?: number; sort?: S; order?: "asc" | "desc"; q?: string };
