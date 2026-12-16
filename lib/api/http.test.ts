import { describe, expect, it, vi } from "vitest";

vi.mock("js-cookie", () => ({ default: { get: () => undefined, remove: () => undefined } }));
vi.mock("@/lib/api-client", () => ({ refreshAccessToken: async () => null }));
vi.mock("@razzui/ui/lib/failure", () => ({ answeredWithError: (status: number) => `The server answered ${status}.`, unreachable: () => "Axya could not be reached." }));
vi.mock("@/lib/site-urls", () => ({ API_URL: "http://api.test" }));

const { ApiError, apiFetch, retryAfterOf } = await import("./http");

describe("the wait a refusal asks for", () => {
  it("reads Retry-After as seconds or as a date, else the body's retry_after", () => {
    const now = Date.parse("2026-11-12T10:00:00Z");
    expect(retryAfterOf("17", null, now)).toBe(17);
    expect(retryAfterOf("Thu, 12 Nov 2026 10:00:42 GMT", null, now)).toBe(42);
    expect(retryAfterOf(null, { retry_after: 8.2 }, now)).toBe(9);
    expect(retryAfterOf("soon", null, now)).toBeNull();
    expect(retryAfterOf(null, null, now)).toBeNull();
  });

  it("puts the server's Retry-After on the ApiError of a 429", async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ statusCode: 429, message: "ThrottlerException: Too Many Requests" }), { status: 429, headers: { "Retry-After": "23", "Content-Type": "application/json" } })) as typeof fetch;
    const refused = await apiFetch("/papers/search").catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ApiError);
    expect((refused as InstanceType<typeof ApiError>).status).toBe(429);
    expect((refused as InstanceType<typeof ApiError>).retryAfter).toBe(23);
  });
});
