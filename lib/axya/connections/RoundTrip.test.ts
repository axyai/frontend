import { describe, expect, it, vi } from "vitest";

/* The finishing page's part of a round trip: what it sends the server for an OAuth 2.0 provider and for Zotero's OAuth 1.0a, and what a cancelled one says. The client is stood in for. */
const finishConnection = vi.fn((provider: string, body: Record<string, unknown>) => Promise.resolve({ provider, name: provider, account: "euler", return_to: null, source: null, body }));
vi.mock("@/lib/api/connections", () => ({ finishConnection, readConnections: vi.fn(() => new Promise(() => {})), startConnection: vi.fn() }));
vi.mock("@razzui/ui/lib/failure", () => ({ failureSentence: () => "failed" }));

const { finishRoundTrip } = await import("./Connections");

describe("finishing a round trip", () => {
  it("sends an OAuth 2.0 provider's code and state", async () => {
    const message = await finishRoundTrip("onedrive", new URLSearchParams({ code: "c0de", state: "s".repeat(43) }));
    expect(message.ok).toBe(true);
    expect(finishConnection).toHaveBeenLastCalledWith("onedrive", { code: "c0de", state: "s".repeat(43) });
  });

  it("sends Zotero's verifier as the code and its request token as the state", async () => {
    await finishRoundTrip("zotero", new URLSearchParams({ oauth_token: "reqtoken123", oauth_verifier: "v3rifier" }));
    expect(finishConnection).toHaveBeenLastCalledWith("zotero", { code: "v3rifier", state: "reqtoken123" });
  });

  it("takes a refusal or a missing verifier as cancelled, and asks the server nothing", async () => {
    finishConnection.mockClear();
    expect(await finishRoundTrip("onedrive", new URLSearchParams({ error: "access_denied", state: "x" }))).toMatchObject({ ok: false, cancelled: true });
    expect(await finishRoundTrip("zotero", new URLSearchParams({ oauth_token: "reqtoken123" }))).toMatchObject({ ok: false, cancelled: true });
    expect(finishConnection).not.toHaveBeenCalled();
  });
});
