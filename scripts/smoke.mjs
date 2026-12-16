// `npm run smoke`: opens every page of the running site in headless Chrome and reports what a person would hit: an exception or console error, a request the server refused, a page wider than the window, a sign-in redirect where none belongs, a failure sentence on the page, or the wrong status. Public pages always; with AXYA_TOKEN (backend/scripts/dev-token.mjs), the signed-in app too, including every chat and project of that account. Nothing is installed: it drives the system's Chrome over the DevTools protocol with Node's own WebSocket.
//
//   npm run smoke                                                   public pages, dark and light, desktop and phone
//   AXYA_TOKEN=$(node ../backend/scripts/dev-token.mjs) npm run smoke   and the signed-in app
//
// Options (environment): ONLY (a comma-separated list of routes to check instead, signed in when AXYA_TOKEN is set), SITE (default http://localhost:2340), API (default http://localhost:2341), CHROME (the browser), THEMES ("dark,light"), SIZES ("1440x900,390x844"), SHOTS (a folder: a screenshot of every page goes there). The exit code is 1 when anything was found.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SITE = process.env.SITE ?? "http://localhost:2340";
const API = process.env.API ?? "http://localhost:2341";
const TOKEN = process.env.AXYA_TOKEN?.trim() || null;
const THEMES = (process.env.THEMES ?? "dark,light").split(",");
const SIZES = (process.env.SIZES ?? "1440x900,390x844").split(",").map((size) => size.split("x").map(Number));
const SHOTS = process.env.SHOTS ?? null;
const CHROME = process.env.CHROME ?? ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((file) => fs.existsSync(file));
/* Failure sentences the pages use; their presence on a loaded page is worth a look. */
const FAILURE_WORDS = ["Something went wrong", "not available", "could not be read", "Could not load"];

const PUBLIC = ["/", "/about", "/careers", "/changelog", "/contact", "/features", "/pricing", "/students", "/privacy", "/terms", "/login", "/signup", "/docs", "/llms.txt"];
const APP = ["/new", "/chats", "/projects", "/papers", "/cards", "/papers?view=library", "/graph", "/notifications", "/trash", "/profile", "/settings", "/settings/usage", "/settings/notifications", "/settings/models", "/settings/connections", "/settings/help"];

/* ---------- A small DevTools protocol client ---------- */

async function launch() {
  if (!CHROME) throw new Error("No Chrome found; set CHROME to the browser's path.");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "axya-smoke-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-gpu", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((resolve, reject) => {
    let seen = "";
    chrome.stderr.on("data", (chunk) => {
      seen += chunk;
      const match = /DevTools listening on (ws:\/\/\S+)/.exec(seen);
      if (match) resolve(match[1]);
    });
    chrome.on("exit", () => reject(new Error(`Chrome exited before it listened.\n${seen.slice(0, 500)}`)));
  });
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let next = 0;
  const waiting = new Map();
  const listeners = new Set();
  socket.onmessage = (message) => {
    const data = JSON.parse(String(message.data));
    if (data.id !== undefined && waiting.has(data.id)) {
      const { resolve, reject } = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) reject(new Error(data.error.message));
      else resolve(data.result);
    } else for (const listener of listeners) listener(data);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      waiting.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const close = () => {
    socket.close();
    chrome.kill();
    setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 500);
  };
  return { send, listeners, close };
}

/* A fresh tab with its own cookies and storage, in one theme and size. */
async function openTab(browser, { width, height, theme, token }) {
  const { browserContextId } = await browser.send("Target.createBrowserContext");
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  for (const domain of ["Page", "Runtime", "Network", "Log"]) await send(`${domain}.enable`);
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `try { localStorage.setItem("thry-ui-theme", ${JSON.stringify(theme)}); localStorage.setItem("axya_onboarding_completed", "true"); } catch {}` });
  if (token) await send("Network.setCookie", { name: "accessToken", value: token, url: SITE });
  let problems = [];
  let loaded = () => {};
  let status = 0;
  browser.listeners.add((event) => {
    if (event.sessionId !== sessionId) return;
    const p = event.params;
    if (event.method === "Runtime.exceptionThrown") problems.push(`exception: ${(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).split("\n")[0].slice(0, 200)}`);
    if (event.method === "Runtime.consoleAPICalled" && p.type === "error") problems.push(`console: ${p.args.map((arg) => arg.value ?? arg.description ?? "").join(" ").slice(0, 200)}`);
    if (event.method === "Network.responseReceived") {
      if (p.type === "Document") status = p.response.status;
      else if (p.response.status >= 400) problems.push(`${p.response.status} ${p.response.url.replace(/^https?:\/\/[^/]+/, "").slice(0, 120)}`);
    }
    if (event.method === "Page.loadEventFired") loaded();
  });
  return {
    async visit(route) {
      problems = [];
      status = 0;
      const load = new Promise((resolve) => (loaded = resolve));
      await send("Page.navigate", { url: SITE + route });
      await Promise.race([load, new Promise((resolve) => setTimeout(resolve, 45_000))]);
      /* Pages keep a live connection open, so "idle" never comes: give them a moment to read and draw. */
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      const { result } = await send("Runtime.evaluate", { expression: `JSON.stringify({ path: location.pathname, overflow: document.documentElement.scrollWidth - innerWidth, text: document.body ? document.body.innerText : "" })`, returnByValue: true });
      const page = JSON.parse(result.value);
      const found = [...problems];
      if (status && status >= 400 && route !== "/no-such-page") found.push(`status ${status}`);
      if (route === "/no-such-page" && status !== 404) found.push(`status ${status}, not 404`);
      if (page.overflow > 1) found.push(`${page.overflow}px wider than the window`);
      if (token && page.path.startsWith("/login")) found.push("sent to sign in");
      for (const words of FAILURE_WORDS) if (page.text.includes(words)) found.push(`says "${words}"`);
      if (SHOTS) {
        const { data } = await send("Page.captureScreenshot", { format: "png" });
        fs.mkdirSync(SHOTS, { recursive: true });
        fs.writeFileSync(path.join(SHOTS, `${width}-${theme}${route.replace(/[^a-z0-9]+/gi, "_")}.png`), Buffer.from(data, "base64"));
      }
      /* The 404 page's own request for itself is the point of that page. */
      return [...new Set(found)].filter((problem) => !(route === "/no-such-page" && /404/.test(problem)));
    },
    close: () => browser.send("Target.disposeBrowserContext", { browserContextId }),
  };
}

/* ---------- The routes of the signed-in account ---------- */

async function accountRoutes() {
  const get = async (route) => {
    const response = await fetch(API + route, { headers: { Authorization: `Bearer ${TOKEN}` } });
    if (!response.ok) throw new Error(`The API answered ${response.status} for ${route}; is the token from this database, and is the API running?`);
    return response.json();
  };
  const [chats, projects] = await Promise.all([get("/chats"), get("/projects")]);
  const list = (value) => (Array.isArray(value) ? value : (value.items ?? value.data ?? []));
  return [...list(chats).map((chat) => `/chat/${chat.id}`), ...list(projects).filter((project) => !project.is_archived).map((project) => `/project/${project.id}`)];
}

/* ---------- Run ---------- */

const ONLY = process.env.ONLY ? process.env.ONLY.split(",").map((route) => route.trim()).filter(Boolean) : null;
const routes = ONLY ? ONLY.map((route) => ({ route, token: TOKEN })) : [
  ...PUBLIC.map((route) => ({ route, token: null })),
  { route: "/no-such-page", token: null },
  ...(TOKEN ? [...APP, ...(await accountRoutes())].map((route) => ({ route, token: TOKEN })) : []),
];
console.log(`${routes.length} pages, ${THEMES.length} themes, ${SIZES.length} sizes${TOKEN ? ", signed in" : ", public only (set AXYA_TOKEN for the app)"}.`);
const browser = await launch();
let failures = 0;
try {
  for (const [width, height] of SIZES)
    for (const theme of THEMES)
      for (const token of TOKEN ? [null, TOKEN] : [null]) {
        const tab = await openTab(browser, { width, height, theme, token });
        for (const { route } of routes.filter((entry) => entry.token === token)) {
          const found = await tab.visit(route);
          if (found.length) {
            failures += 1;
            console.log(`${width} ${theme} ${route}\n  ${found.join("\n  ")}`);
          }
        }
        await tab.close();
      }
} finally {
  browser.close();
}
console.log(failures ? `${failures} pages need a look.` : "Every page is clean.");
process.exit(failures ? 1 : 0);
