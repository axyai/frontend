import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import proxy from "./proxy";

/* What the proxy does with a request for a host and a path: the redirect's address, the rewritten path, or "next". */
function route(host: string, path: string, cookie?: string) {
  const request = new NextRequest(new URL(path, `https://${host}`), { headers: { host, "x-forwarded-proto": "https", ...(cookie ? { cookie } : {}) } });
  const response = proxy(request);
  const location = response.headers.get("location");
  if (location) return { redirect: location, status: response.status };
  const rewrite = response.headers.get("x-middleware-rewrite");
  if (rewrite) return { rewrite: new URL(rewrite).pathname };
  return { next: true };
}

describe("the docs host", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("serves the docs at short addresses, and each page's Markdown copy with .md", () => {
    vi.stubEnv("DOMAIN_NAME", "axya.org");
    expect(route("docs.axya.org", "/")).toEqual({ rewrite: "/docs" });
    expect(route("docs.axya.org", "/chats")).toEqual({ rewrite: "/docs/chats" });
    expect(route("docs.axya.org", "/answer-artifacts")).toEqual({ rewrite: "/docs/answer-artifacts" });
    expect(route("docs.axya.org", "/chats.md")).toEqual({ rewrite: "/md/docs/chats" });
    expect(route("docs.axya.org", "/robots.txt")).toEqual({ next: true });
    expect(route("docs.axya.org", "/llms.txt")).toEqual({ next: true });
  });

  it("gives each page one address: /docs/... on either host goes to the short one on the docs host", () => {
    vi.stubEnv("DOMAIN_NAME", "axya.org");
    expect(route("docs.axya.org", "/docs/chats?x=1")).toEqual({ redirect: "https://docs.axya.org/chats?x=1", status: 308 });
    expect(route("docs.axya.org", "/docs")).toEqual({ redirect: "https://docs.axya.org/", status: 308 });
    expect(route("axya.org", "/docs/chats")).toEqual({ redirect: "https://docs.axya.org/chats", status: 308 });
    expect(route("www.axya.org", "/docs")).toEqual({ redirect: "https://docs.axya.org/", status: 308 });
    expect(route("axya.org", "/docs/chats.md")).toEqual({ redirect: "https://docs.axya.org/chats.md", status: 308 });
  });

  it("sends the site's own pages back to the site, while a guide that shares an app page's name stays a guide", () => {
    vi.stubEnv("DOMAIN_NAME", "axya.org");
    expect(route("docs.axya.org", "/pricing")).toEqual({ redirect: "https://axya.org/pricing", status: 308 });
    expect(route("docs.axya.org", "/login?next=%2Fnew")).toEqual({ redirect: "https://axya.org/login?next=%2Fnew", status: 308 });
    expect(route("docs.axya.org", "/new")).toEqual({ redirect: "https://axya.org/new", status: 308 });
    expect(route("docs.axya.org", "/projects")).toEqual({ rewrite: "/docs/projects" });
    expect(route("docs.axya.org", "/notifications")).toEqual({ rewrite: "/docs/notifications" });
  });

  it("leaves /docs alone where there is no domain (development, a preview)", () => {
    vi.stubEnv("DOMAIN_NAME", "");
    vi.stubEnv("NEXT_PUBLIC_DOMAIN_NAME", "");
    expect(route("localhost:2340", "/docs/chats")).toEqual({ next: true });
  });

  it("keeps the admin host and sign-in as they were", () => {
    vi.stubEnv("DOMAIN_NAME", "axya.org");
    expect(route("admin.axya.org", "/people")).toEqual({ rewrite: "/admin/people" });
    expect(route("axya.org", "/cards")).toEqual({ redirect: "https://axya.org/login?next=%2Fcards", status: 307 });
  });
});
