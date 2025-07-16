import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { op: "set" | "remove"; name: string; value?: string; attributes?: Record<string, unknown> }[] = [];
vi.mock("js-cookie", () => ({
  default: {
    set: (name: string, value: string, attributes?: Record<string, unknown>) => calls.push({ op: "set", name, value, attributes }),
    remove: (name: string, attributes?: Record<string, unknown>) => calls.push({ op: "remove", name, attributes }),
    get: (name: string) => (name === "refreshToken" ? "refresh-old" : undefined),
  },
}));
vi.mock("axios", () => ({
  default: {
    post: async () => ({ data: { access_token: "access-new", refresh_token: "refresh-new" } }),
    create: () => ({ interceptors: { request: { use: () => 0 }, response: { use: () => 0 } } }),
    isAxiosError: () => false,
  },
}));

const cookies = await import("./session-cookies");

describe("the session cookie's domain", () => {
  it("reads NEXT_PUBLIC_SESSION_COOKIE_DOMAIN as a domain with its leading dot, or nothing", () => {
    expect(cookies.configuredCookieDomain(".axya.org")).toBe(".axya.org");
    expect(cookies.configuredCookieDomain("axya.org")).toBe(".axya.org");
    expect(cookies.configuredCookieDomain("https://Axya.org/")).toBe(".axya.org");
    expect(cookies.configuredCookieDomain("axya.org:443")).toBe(".axya.org");
    expect(cookies.configuredCookieDomain("")).toBe("");
    expect(cookies.configuredCookieDomain(undefined)).toBe("");
    expect(cookies.configuredCookieDomain("localhost")).toBe("");
  });

  it("is used on the domain and its subdomains, and never on a host outside it", () => {
    expect(cookies.cookieDomainFor("axya.org", ".axya.org")).toBe(".axya.org");
    expect(cookies.cookieDomainFor("admin.axya.org", ".axya.org")).toBe(".axya.org");
    expect(cookies.cookieDomainFor("www.axya.org", ".axya.org")).toBe(".axya.org");
    expect(cookies.cookieDomainFor("localhost", ".axya.org")).toBe("");
    expect(cookies.cookieDomainFor("preview-axya.org.example.net", ".axya.org")).toBe("");
    expect(cookies.cookieDomainFor("notaxya.org", ".axya.org")).toBe("");
    expect(cookies.cookieDomainFor("admin.axya.org", "")).toBe("");
  });
});

describe("signing in, refreshing, and signing out", () => {
  beforeEach(() => {
    calls.length = 0;
    vi.unstubAllEnvs();
  });

  it("writes host-only cookies when no shared domain is set, as before", () => {
    vi.stubEnv("NEXT_PUBLIC_SESSION_COOKIE_DOMAIN", "");
    cookies.setSessionCookies("access-1", "refresh-1", "admin.axya.org");
    expect(calls).toEqual([
      { op: "set", name: "accessToken", value: "access-1", attributes: { expires: 1, secure: false, sameSite: "lax" } },
      { op: "set", name: "refreshToken", value: "refresh-1", attributes: { expires: 7, secure: false, sameSite: "lax" } },
    ]);
  });

  it("with a shared domain, removes any host-only copies, then writes both for the domain (sign-in and refresh alike)", () => {
    vi.stubEnv("NEXT_PUBLIC_SESSION_COOKIE_DOMAIN", ".axya.org");
    cookies.setSessionCookies("access-2", "refresh-2", "axya.org");
    expect(calls).toEqual([
      { op: "remove", name: "accessToken", attributes: undefined },
      { op: "remove", name: "refreshToken", attributes: undefined },
      { op: "set", name: "accessToken", value: "access-2", attributes: { expires: 1, secure: false, sameSite: "lax", domain: ".axya.org" } },
      { op: "set", name: "refreshToken", value: "refresh-2", attributes: { expires: 7, secure: false, sameSite: "lax", domain: ".axya.org" } },
    ]);
  });

  it("keeps Secure in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SESSION_COOKIE_DOMAIN", ".axya.org");
    expect(cookies.sessionCookieOptions("access", "admin.axya.org")).toEqual({ expires: 1, secure: true, sameSite: "lax", domain: ".axya.org" });
    expect(cookies.sessionCookieOptions("refresh", "localhost")).toEqual({ expires: 7, secure: true, sameSite: "lax" });
  });

  it("signs out on both the host and the shared domain", () => {
    vi.stubEnv("NEXT_PUBLIC_SESSION_COOKIE_DOMAIN", ".axya.org");
    cookies.clearSessionCookies("admin.axya.org");
    expect(calls).toEqual([
      { op: "remove", name: "accessToken", attributes: undefined },
      { op: "remove", name: "accessToken", attributes: { domain: ".axya.org" } },
      { op: "remove", name: "refreshToken", attributes: undefined },
      { op: "remove", name: "refreshToken", attributes: { domain: ".axya.org" } },
    ]);
    calls.length = 0;
    cookies.clearAccessCookie("axya.org");
    expect(calls).toEqual([
      { op: "remove", name: "accessToken", attributes: undefined },
      { op: "remove", name: "accessToken", attributes: { domain: ".axya.org" } },
    ]);
  });

  it("signs out on the host alone when no shared domain is set, or the host is outside it", () => {
    vi.stubEnv("NEXT_PUBLIC_SESSION_COOKIE_DOMAIN", ".axya.org");
    cookies.clearSessionCookies("localhost");
    vi.stubEnv("NEXT_PUBLIC_SESSION_COOKIE_DOMAIN", "");
    cookies.clearSessionCookies("admin.axya.org");
    expect(calls.every((call) => call.op === "remove" && call.attributes === undefined)).toBe(true);
    expect(calls).toHaveLength(4);
  });
});

describe("the clients that sign in, refresh, and sign out use these cookies", () => {
  beforeEach(() => {
    calls.length = 0;
    vi.stubEnv("NEXT_PUBLIC_SESSION_COOKIE_DOMAIN", ".axya.org");
    vi.stubGlobal("window", { location: { hostname: "admin.axya.org", href: "" } });
  });

  it("a refresh writes the new pair for the shared domain", async () => {
    const { refreshAccessToken } = await import("./api-client");
    expect(await refreshAccessToken()).toBe("access-new");
    expect(calls.filter((call) => call.op === "set")).toEqual([
      { op: "set", name: "accessToken", value: "access-new", attributes: { expires: 1, secure: false, sameSite: "lax", domain: ".axya.org" } },
      { op: "set", name: "refreshToken", value: "refresh-new", attributes: { expires: 7, secure: false, sameSite: "lax", domain: ".axya.org" } },
    ]);
  });

  it("signing in stores the pair for the shared domain, and signing out clears host and domain", async () => {
    const { storeTokens, clearTokens } = await import("./auth");
    storeTokens("access-3", "refresh-3");
    expect(calls.filter((call) => call.op === "set").map((call) => call.attributes?.domain)).toEqual([".axya.org", ".axya.org"]);
    calls.length = 0;
    clearTokens();
    expect(calls.map((call) => `${call.name}${call.attributes?.domain ? ` ${call.attributes.domain}` : ""}`)).toEqual(["accessToken", "accessToken .axya.org", "refreshToken", "refreshToken .axya.org"]);
  });
});
