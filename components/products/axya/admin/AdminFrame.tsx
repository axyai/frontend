"use client";

import Cookies from "js-cookie";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Activity, ArrowUpRight, CreditCard, LayoutDashboard, Lock, Mail, ScrollText, ShieldCheck, Sparkles, UserPlus, Users, Workflow } from "@thry/ui/icons";
import { ProfileMenu } from "@/components/account/ProfileMenu";
import { TwoFactorCodeDialog } from "@/components/account/TwoFactorDialog";
import { Button } from "@thry/ui/buttons/Button";
import { Badge } from "@thry/ui/feedback/Badge";
import { Toaster, toast } from "@thry/ui/feedback/Toast";
import { HeaderNavList } from "@thry/ui/navigation/HeaderNav";
import { RailNav, SidebarNav, type SidebarNavItem } from "@thry/ui/navigation/SidebarNav";
import { Dialog } from "@thry/ui/overlays/Modal";
import { Tooltip } from "@thry/ui/overlays/Tooltip";
import { ProductLogo, ProductMark } from "@thry/ui/brand/ProductLogo";
import { AxyaNotFound } from "@/components/products/axya/site/SitePages";
import { useLanguageMenuItem } from "@thry/ui/theme/Language";
import { useThemeMenuItem } from "@/components/theme/ThemeModeSwitch";
import { PageShell } from "@thry/ui/workspace/PageShell";
import { ErrorPage } from "@thry/ui/special/ErrorPage";
import { adminApi, stepUpNeeded, type AdminMe } from "@/lib/api/admin";
import { ApiError } from "@/lib/api/http";
import { entryHref } from "@/lib/navigation";
import { SITE_URL } from "@/lib/site-urls";
import { useShellStyle } from "@/lib/axya/ShellStyle";
import { AdminContext, type AdminContextValue } from "@/components/products/axya/admin/AdminContext";

/* The pages of the panel, in the rail's order. */
const PAGES = [
  { id: "overview", path: "/", label: "Overview", Icon: LayoutDashboard },
  { id: "people", path: "/people", label: "People", Icon: Users },
  { id: "billing", path: "/billing", label: "Billing", Icon: CreditCard },
  { id: "access", path: "/access", label: "Access", Icon: ShieldCheck },
  { id: "assistant", path: "/assistant", label: "Assistant", Icon: Sparkles },
  { id: "invitations", path: "/invitations", label: "Invitations", Icon: UserPlus },
  { id: "mail", path: "/mail", label: "Mail", Icon: Mail },
  { id: "audit", path: "/audit", label: "Audit log", Icon: ScrollText },
  { id: "operations", path: "/operations", label: "Operations", Icon: Workflow },
  { id: "system", path: "/system", label: "System", Icon: Activity },
] as const;

const SECTIONS: { id: string; label: string; pages: readonly string[] }[] = [
  { id: "watch", label: "Watch", pages: ["overview", "people", "billing", "assistant"] },
  { id: "run", label: "Run", pages: ["access", "invitations", "mail"] },
  { id: "record", label: "Record", pages: ["audit", "operations", "system"] },
];

type Gate = { state: "checking" } | { state: "denied" } | { state: "unreachable"; reason: unknown } | { state: "ready"; me: AdminMe };

const noSubscription = () => () => {};
/* No token at all means nobody is signed in: read from the cookies in the browser, and taken as "maybe signed in" while rendering on the server, so the first paint matches. */
const hasNoToken = () => !Cookies.get("accessToken") && !Cookies.get("refreshToken");

/* Asks the API who this is, without showing anything until it answers. Without a token nothing is asked at all. */
function useGate() {
  const [gate, setGate] = useState<Gate>({ state: "checking" });
  const [tick, setTick] = useState(0);
  const signedOut = useSyncExternalStore(noSubscription, hasNoToken, () => false);
  useEffect(() => {
    if (signedOut) return;
    const controller = new AbortController();
    adminApi
      .me(controller.signal)
      .then((me) => setGate({ state: "ready", me }))
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        if (reason instanceof ApiError && (reason.unreachable || reason.status >= 500)) setGate({ state: "unreachable", reason });
        else setGate({ state: "denied" });
      });
    return () => controller.abort();
  }, [tick, signedOut]);
  return { gate: signedOut ? ({ state: "denied" } as const) : gate, setGate, retry: () => setTick((value) => value + 1) };
}

/**
 * The operators' panel's frame: it shows nothing at all until the API confirms the signed-in person is the root administrator, and the site's own "page not found" to anyone else, so the panel does not announce itself. For the administrator it is the app's shell (PageShell) with the panel's rail, a header that says whether this session may make sensitive changes, and the one code prompt every sensitive change goes through.
 */
export function AdminFrame({ base, children }: { base: string; children: ReactNode }) {
  const { gate, setGate, retry } = useGate();
  if (gate.state === "checking") return <div className="h-dvh bg-background" aria-busy="true" />;
  if (gate.state === "denied") return <AxyaNotFound />;
  if (gate.state === "unreachable")
    return <ErrorPage status={503} product="axya" title="The server did not answer" description="Axya's API could not be reached. Check your connection, then try again." className="h-dvh overflow-y-auto" onRetry={retry} />;
  return (
    <AdminShell base={base} me={gate.me} onMe={(me) => setGate({ state: "ready", me })}>
      {children}
    </AdminShell>
  );
}

function AdminShell({ base, me, onMe, children }: { base: string; me: AdminMe; onMe: (me: AdminMe) => void; children: ReactNode }) {
  /* The person's shell style from Settings, Appearance, as on every page of the app. */
  const shellStyle = useShellStyle();
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const themeTool = useThemeMenuItem();
  const languageTool = useLanguageMenuItem();
  const [now, setNow] = useState(() => Date.now());
  const [prompt, setPrompt] = useState<{ why: string } | null>(null);
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);
  const waiter = useRef<((ok: boolean) => void) | null>(null);

  const href = useCallback((path: string) => {
    const clean = path.startsWith("/") ? path : `/${path}`;
    if (!base) return clean;
    return clean === "/" ? base : `${base}${clean}`;
  }, [base]);
  const go = useCallback((path: string) => router.push(href(path)), [router, href]);
  const appHref = useCallback((path: string) => (base ? path : `${SITE_URL}${path}`), [base]);

  const confirmedUntil = useMemo(() => (me.confirmed_until ? new Date(me.confirmed_until) : null), [me.confirmed_until]);
  const confirmed = !!confirmedUntil && confirmedUntil.getTime() > now;
  /* The header's countdown moves once a second while a confirmation lasts, and the chip goes when it runs out. */
  useEffect(() => {
    if (!confirmedUntil) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [confirmedUntil]);

  const settle = (ok: boolean) => {
    waiter.current?.(ok);
    waiter.current = null;
  };
  const ensureConfirmed = useCallback(
    (why: string) => {
      if (!me.two_factor_enabled) {
        setNeedsTwoFactor(true);
        return Promise.resolve(false);
      }
      if (me.confirmed_until && new Date(me.confirmed_until).getTime() > Date.now() + 5_000) return Promise.resolve(true);
      return new Promise<boolean>((resolve) => {
        waiter.current = resolve;
        setPrompt({ why });
      });
    },
    [me.two_factor_enabled, me.confirmed_until],
  );
  const sensitive = useCallback(
    async <T,>(why: string, run: () => Promise<T>): Promise<T | null> => {
      if (!(await ensureConfirmed(why))) return null;
      try {
        return await run();
      } catch (reason) {
        const needed = stepUpNeeded(reason);
        if (needed === "two_factor_required") {
          onMe({ ...me, two_factor_enabled: false, confirmed_until: null });
          setNeedsTwoFactor(true);
          return null;
        }
        if (needed === "confirm_required") {
          onMe({ ...me, confirmed_until: null });
          const again = await new Promise<boolean>((resolve) => {
            waiter.current = resolve;
            setPrompt({ why });
          });
          return again ? run() : null;
        }
        throw reason;
      }
    },
    [ensureConfirmed, me, onMe],
  );

  const lock = async () => {
    try {
      await adminApi.unconfirm();
      onMe({ ...me, confirmed_until: null });
      toast({ title: "Locked", description: "Sensitive changes ask for a code again." });
    } catch (reason) {
      toast({ title: "Could not lock", description: reason instanceof Error ? reason.message : undefined, tone: "failure" });
    }
  };

  const context: AdminContextValue = useMemo(
    () => ({ me, base, href, go, appHref, confirmedUntil: confirmed ? confirmedUntil : null, ensureConfirmed, sensitive }),
    [me, base, href, go, appHref, confirmed, confirmedUntil, ensureConfirmed, sensitive],
  );

  /* The page within the panel, whichever form the address takes (/admin/people here, /people on the admin host). */
  const relative = pathname.replace(/^\/admin(?=\/|$)/, "") || "/";
  const active = [...PAGES].reverse().find((page) => (page.path === "/" ? relative === "/" : relative === page.path || relative.startsWith(`${page.path}/`)))?.id ?? "overview";
  const select = (id: string) => {
    const page = PAGES.find((entry) => entry.id === id);
    if (page) go(page.path);
  };
  const items: SidebarNavItem[] = SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    kind: "section",
    children: section.pages.map((pageId) => {
      const page = PAGES.find((entry) => entry.id === pageId)!;
      return { id: page.id, label: page.label, leading: <page.Icon aria-hidden="true" /> };
    }),
  }));
  const pageLabel = PAGES.find((page) => page.id === active)?.label ?? "Overview";
  /* The tab says which page this is only now that the administrator is known; the server's title is the not-found page's. */
  useEffect(() => {
    const wanted = `${pageLabel} | Operators | Axya`;
    const apply = () => {
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    /* The router writes the server's title back after a navigation; this puts the page's own back. */
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [pageLabel]);
  const secondsLeft = confirmedUntil ? Math.max(0, Math.round((confirmedUntil.getTime() - now) / 1000)) : 0;

  return (
    <AdminContext.Provider value={context}>
      <div className="h-dvh min-h-0 w-full min-w-0 overflow-hidden bg-background" data-admin-shell="">
        <PageShell
          logo={<ProductLogo product="axya" />}
          logoMark={<ProductMark product="axya" />}
          headerLayout="leading"
          leftToggle="pane"
          defaultLayout={{ leftWidth: 248, rightOpen: false }}
          variant={shellStyle.variant}
          ready={shellStyle.ready}
          actions={
            <>
              <Badge tone="neutral">Operators</Badge>
              {confirmed ? (
                <Tooltip content="End the confirmation now">
                  <Button variant="quiet" onClick={() => void lock()} aria-label={`Sensitive changes allowed for ${Math.ceil(secondsLeft / 60)} more minutes. Lock now.`}>
                    <Lock />
                    <span className="tabular-nums">
                      Confirmed, {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                    </span>
                  </Button>
                </Tooltip>
              ) : null}
              <Button variant="quiet" onClick={() => window.location.assign(appHref(entryHref("axya-new")))}>
                Open Axya
                <ArrowUpRight />
              </Button>
            </>
          }
          mobileNavigation={
            <HeaderNavList
              label="Operators' panel"
              menus={SECTIONS.map((section) => ({
                id: section.id,
                label: section.label,
                items: section.pages.map((pageId) => {
                  const page = PAGES.find((entry) => entry.id === pageId)!;
                  return { id: page.id, label: page.label, icon: <page.Icon />, onSelect: () => go(page.path) };
                }),
              }))}
            />
          }
          left={{
            title: "Operators' panel",
            hideHeading: true,
            collapseButton: true,
            rail: <RailNav label="Operators' panel" items={items} selectedId={active} onSelect={select} />,
            body: (
              <div className="px-2">
                <SidebarNav label="Operators' panel" items={items} selectedId={active} onSelect={select} />
              </div>
            ),
            footer: (
              <ProfileMenu
                product="axya"
                tools={[themeTool, languageTool]}
                destinations={{ profile: appHref(entryHref("axya-settings", "profile")), settings: appHref(entryHref("axya-settings")), billing: appHref(entryHref("axya-settings", "billing")), help: appHref(entryHref("axya-settings", "help")) }}
                className="w-full"
              />
            ),
          }}
        >
          {children}
        </PageShell>
        <Toaster />
        <TwoFactorCodeDialog
          open={prompt !== null}
          onClose={() => {
            setPrompt(null);
            settle(false);
          }}
          title="Confirm it is you"
          description={`${prompt?.why ?? "This change"} needs a code from your authenticator app. One code lets this session make sensitive changes for five minutes.`}
          confirmLabel="Confirm"
          busyLabel="Checking"
          action={async (code) => {
            const answer = await adminApi.confirm(code);
            onMe({ ...me, confirmed_until: answer.confirmed_until });
            setNow(Date.now());
            setPrompt(null);
            settle(true);
          }}
        />
        <Dialog
          open={needsTwoFactor}
          onClose={() => setNeedsTwoFactor(false)}
          title="Turn on two-factor sign-in first"
          description="Sensitive changes in this panel are confirmed with a code from your authenticator app, and this account has no authenticator yet. Turn on two-factor sign-in in Settings, then come back."
          size="sm"
          footer={
            <>
              <Button variant="quiet" onClick={() => setNeedsTwoFactor(false)}>
                Not now
              </Button>
              <Button variant="primary" onClick={() => window.location.assign(appHref(entryHref("axya-settings", "security")))}>
                Open security settings
              </Button>
            </>
          }
        />
      </div>
    </AdminContext.Provider>
  );
}
