import type { ErrorEvent } from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routePattern, scrubEvent, scrubText } from "./scrub";
import { sentryOptions, tracesSampleRate } from "./sentry";

/* An event as the browser SDK could hand it over: the page's address with a token, the user, cookies, headers, breadcrumbs of what was typed, and a message quoting someone's text. */
function browserEvent(): ErrorEvent {
  return {
    type: undefined,
    event_id: "e1",
    level: "error",
    platform: "javascript",
    environment: "production",
    message: 'Could not send "a long private message someone typed into the chat"',
    exception: {
      values: [
        {
          type: "TypeError",
          value: "Cannot read properties of undefined (reading 'title') at https://axya.org/chat/1?invite=abc for jane@example.org",
          stacktrace: { frames: [{ filename: "https://axya.org/_next/static/chunks/app.js?v=3", function: "send", lineno: 3, colno: 9, in_app: true, vars: { text: "private" }, context_line: "send(text)" }] },
        },
      ],
    },
    request: { url: "https://axya.org/chat/6f1c2d3e-1111-4222-8333-944455556666?invite=abc", headers: { "User-Agent": "Mozilla", Referer: "https://axya.org/papers?q=secret" }, cookies: { accessToken: "eyJ" } },
    user: { id: "u1", email: "jane@example.org", ip_address: "{{auto}}" },
    breadcrumbs: [{ category: "ui.input", message: "typed: my password" }],
    extra: { draft: "private" },
    tags: { request_id: "r1", route: "/chat/6f1c2d3e-1111-4222-8333-944455556666" },
    contexts: { runtime: { name: "browser" }, browser: { name: "Firefox" }, os: { name: "Linux" } },
  };
}

describe("what the site's error reports may carry", () => {
  it("drops the page's address, the user, cookies, headers, breadcrumbs, and what someone wrote", () => {
    const text = JSON.stringify(scrubEvent(browserEvent(), "/chat/6f1c2d3e-1111-4222-8333-944455556666"));
    for (const fragment of ["jane@example.org", "invite=", "?q=", "eyJ", "accessToken", "Mozilla", "Referer", "my password", "a long private message", "private", "{{auto}}", "Firefox", "Linux", "vars", "context_line", "?v=3"]) expect(text).not.toContain(fragment);
  });

  it("keeps the error, its stack, the route pattern, the environment, and the request id", () => {
    expect(scrubEvent(browserEvent(), "/chat/6f1c2d3e-1111-4222-8333-944455556666")).toMatchObject({
      environment: "production",
      transaction: "/chat/:id",
      tags: { request_id: "r1", route: "/chat/:id" },
      exception: { values: [{ type: "TypeError", stacktrace: { frames: [{ filename: "_next/static/chunks/app.js", function: "send", lineno: 3 }] } }] },
    });
    expect(scrubText("x at https://axya.org/p?token=1 by a@b.co")).toBe("x at https://axya.org/p by [email]");
    expect(routePattern("/papers/123")).toBe("/papers/:id");
  });
});

describe("how the site starts Sentry", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stays off without a DSN and in tests", () => {
    expect(sentryOptions("browser", "")).toBeNull();
    expect(sentryOptions("browser", "https://k@o.ingest/1")).toBeNull();
  });

  it("collects nothing personal, keeps no replay or breadcrumbs, and traces nothing by default", () => {
    vi.stubEnv("NODE_ENV", "production");
    const options = sentryOptions("browser", "https://k@o.ingest/1", "")!;
    expect(options.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, stackFrameVariables: false, frameContextLines: 0 });
    expect(options).not.toHaveProperty("tracesSampleRate");
    expect(options).not.toHaveProperty("replaysSessionSampleRate");
    const kept = (options.integrations as (all: { name: string }[]) => { name: string }[])(["Breadcrumbs", "HttpContext", "BrowserSession", "Replay", "BrowserTracing", "GlobalHandlers", "LinkedErrors", "Dedupe"].map((name) => ({ name }))).map((integration) => integration.name);
    expect(kept).toEqual(["GlobalHandlers", "LinkedErrors", "Dedupe"]);
    expect(sentryOptions("server", "https://k@o.ingest/1", "0.2")).toMatchObject({ serverName: "site", tracesSampleRate: 0.2 });
    expect(tracesSampleRate("nope")).toBe(0);
  });
});
