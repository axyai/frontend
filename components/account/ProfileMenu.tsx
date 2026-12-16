"use client";

import { ChevronDown, CreditCard, HelpCircle, LayoutDashboard, LogIn, LogOut, Settings, User, UserPlus } from "@razzui/ui/icons";
import { Avatar, AvatarPlaceholder } from "@razzui/ui/people/Avatar";
import type { AvatarChoice } from "@razzui/ui/people/AvatarPicker";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Tooltip } from "@razzui/ui/overlays/Tooltip";
import {
  Menu,
  type MenuItem,
  type MenuSection,
} from "@razzui/ui/overlays/Menu";
import { faceOf, faceProps, useAccountFace } from "@/lib/account/AccountFaces";
import { useAccount } from "@/lib/account/useAccount";
import { entryHref } from "@/lib/navigation";
import { cn } from "@razzui/ui/lib/utils";
import { fillKitCopy, useKitCopy } from "@razzui/ui/theme/Language";

export type ProfileDestination =
  | "dashboard"
  | "projects"
  | "profile"
  | "settings"
  | "billing"
  | "help"
  | "account";

export type ProfileMenuProps = {
  /* Hosts supply real routes/actions. Unimplemented destinations stay disabled instead of changing the catalog to an unknown fragment. */
  destinations?: Partial<Record<ProfileDestination, string | (() => void)>>;
  /* Signed-out renders the Account trigger with Sign in / Sign up, as Thry does. Without `avatar`, the face is the account's saved one, found by the address (lib/account/AccountFaces.ts), else the generated gradient. Left out (undefined), the menu shows the signed-in account (lib/account/useAccount.ts, GET /users/me), and Axya's destinations and Log out default to Settings and the real sign-out. */
  user?: { name: string; email: string; initials?: string; avatar?: AvatarChoice } | null;
  /* Thry: Dashboard, Profile, Settings. Axya: Profile, Settings, Billing, Help. TeXeR: Projects, Profile, Settings, and Billing when a billing destination is given. Eigennote: Account, Settings. Docs is the platform's documentation: Profile, Settings. */
  product?: "thry" | "axya" | "texer" | "eigennote" | "docs";
  /* Extra utilities (search, theme, language) shown between the links and Log out. */
  tools?: MenuItem[];
  /* Avatar only, for headers and phones; the popover then takes its own width. */
  compact?: boolean;
  className?: string;
  onSignOut?: () => void;
  /* Signed out: given these, Sign in and Sign up open dialogs instead of following links. */
  onSignIn?: () => void;
  onSignUp?: () => void;
  /* Shorthands for the Profile and Settings destinations, for hosts that open them locally (a settings dialog, a profile view). Eigennote's Account line becomes Profile when one is given. */
  onOpenProfile?: () => void;
  onOpenSettings?: () => void;
};

export function ProfileMenu({
  user: suppliedUser,
  product = "thry",
  tools = [],
  compact = false,
  className,
  onSignOut,
  onSignIn,
  onSignUp,
  onOpenProfile,
  onOpenSettings,
  destinations: supplied = {},
}: ProfileMenuProps) {
  const account = useAccount();
  const own = suppliedUser === undefined;
  const user = own ? (account.user ? { name: account.user.full_name || account.user.username, email: account.user.email, avatar: faceOf(account.user) } : null) : suppliedUser;
  /* While the account is read, the trigger keeps the avatar's place without saying anyone is signed out. */
  const reading = own && account.loading && !account.user;
  const signOut = onSignOut ?? (own ? () => void account.signOut() : undefined);
  /* The saved face of the account behind the address, unless the host gives one. */
  const savedFace = useAccountFace(user && !user.avatar ? user.email : null);
  const k = useKitCopy();
  const axyaDefaults: Partial<Record<ProfileDestination, string>> =
    product === "axya" && own ? { profile: entryHref("axya-settings", "profile"), settings: entryHref("axya-settings"), billing: entryHref("axya-settings", "billing"), help: entryHref("axya-settings", "help") } : {};
  const destinations: Partial<
    Record<ProfileDestination, string | (() => void)>
  > = {
    ...axyaDefaults,
    ...supplied,
    ...(onOpenProfile ? { profile: onOpenProfile } : {}),
    ...(onOpenSettings ? { settings: onOpenSettings } : {}),
  };
  const profile: MenuItem = {
    id: "profile",
    label: k("Profile"),
    icon: <User />,
    disabled: true,
  };
  const settings: MenuItem = {
    id: "settings",
    label: k("Settings"),
    icon: <Settings />,
    disabled: true,
  };
  const links: MenuItem[] =
    product === "axya"
      ? [
          /* Axya's Profile is the first page of its Settings, so the menu lists Settings once. */
          settings,
          {
            id: "billing",
            label: k("Billing"),
            icon: <CreditCard />,
            disabled: true,
          },
          { id: "help", label: k("Help"), icon: <HelpCircle />, disabled: true },
        ]
      : product === "eigennote"
        ? [
            destinations.profile
              ? profile
              : {
                  id: "account",
                  label: k("Account"),
                  icon: <User />,
                  disabled: true,
                },
            settings,
          ]
        : product === "texer"
          ? [
              {
                id: "projects",
                label: k("Projects"),
                icon: <LayoutDashboard />,
                href: "#texer-projects",
              },
              profile,
              settings,
              /* Billing shows only where the host has a billing page to send it to (TeXeR's account shell). */
              ...(destinations.billing ? [{ id: "billing", label: k("Billing"), icon: <CreditCard /> }] : []),
            ]
          : product === "docs"
            ? [profile, settings]
            : [
                {
                  id: "dashboard",
                  label: k("Dashboard"),
                  icon: <LayoutDashboard />,
                  disabled: true,
                },
                profile,
                settings,
              ];
  const productName = {
    thry: "Thry",
    axya: "Axya",
    texer: "TeXeR",
    eigennote: "Eigennote",
    docs: "Thry",
  }[product];
  const sections: MenuSection[] = user
    ? [
        /* The full trigger already carries the name and the address; only the avatar-alone trigger needs them repeated in the menu. */
        ...(compact
          ? [
              {
                id: "account",
                label: (
                  <span className="flex flex-col gap-1">
                    <span className="text-foreground type-base font-medium">{user.name}</span>
                    <span className="text-muted-foreground type-tiny">{user.email}</span>
                  </span>
                ),
                items: [],
              },
            ]
          : []),
        {
          id: "links",
          items: links.map((item) => {
            const target = destinations[item.id as ProfileDestination];
            return target
              ? {
                  ...item,
                  disabled: false,
                  href: undefined,
                  ...(typeof target === "string"
                    ? { href: target }
                    : { onSelect: target }),
                }
              : item;
          }),
        },
        ...(tools.length ? [{ id: "tools", items: tools }] : []),
        {
          id: "session",
          items: [
            {
              id: "logout",
              label: k("Log out"),
              icon: <LogOut />,
              destructive: true,
              onSelect: signOut,
              disabled: !signOut,
            },
          ],
        },
      ]
    : [
        {
          id: "welcome",
          label: (
            <span className="flex flex-col gap-1">
              <span className="text-foreground type-base font-medium">{fillKitCopy(k("Welcome to {name}"), { name: productName })}</span>
              <span className="text-muted-foreground type-tiny">
                {k("Sign in to access your dashboard")}
              </span>
            </span>
          ),
          items: [],
        },
        {
          id: "auth",
          items: [
            {
              id: "login",
              label: k("Sign in"),
              icon: <LogIn />,
              ...(onSignIn ? { onSelect: onSignIn } : { href: product === "axya" ? entryHref("sign-in") : "#sign-in" }),
            },
            {
              id: "signup",
              label: k("Sign up"),
              icon: <UserPlus />,
              ...(onSignUp ? { onSelect: onSignUp } : { href: product === "axya" ? entryHref("sign-up") : "#sign-in" }),
            },
          ],
        },
        ...(tools.length ? [{ id: "tools", items: tools }] : []),
      ];

  const avatar = user ? (
    <Avatar name={user.name} initials={user.initials} {...faceProps(user.avatar ?? savedFace)} aria-hidden="true" role={undefined} />
  ) : (
    <AvatarPlaceholder aria-busy={reading || undefined} />
  );
  if (compact)
    return (
      /* The avatar alone is the trigger: its name stays Account menu, and the Tooltip says whose account it is. */
      <Tooltip content={user ? user.name : k("Account")}>
      <Menu
        label={k("Account")}
        side="bottom"
        align="end"
        className="menu-content flex flex-col gap-0.5 z-100 w-64 p-(--pad-popover)"
        sections={sections}
        trigger={
          <Button icon variant="quiet" data-part="profile-trigger-compact" className={cn("size-9 rounded-full! p-0!", className)} aria-label={k("Account menu")}>
            {avatar}
          </Button>
        }
      />
      </Tooltip>
    );
  /* The popover is exactly as wide as the trigger, so it reads as the button unfolding. */
  return (
    <Menu
      label={k("Account")}
      side="top"
      align="start"
      className="menu-content flex flex-col gap-0.5 z-100 w-(--radix-dropdown-menu-trigger-width) min-w-50 p-(--pad-popover)"
      sections={sections}
      trigger={
        <Button
          className={cn(
            "h-12! min-h-12! min-w-40 justify-start gap-3 rounded-(--radius-popover)! ps-2 pe-3 font-medium!",
            className,
          )}
          aria-label={k("Account menu")}
        >
          {avatar}
          {/* Lines sit at the logical start, so a right-to-left page reads them from the right. */}
          <span className="flex min-w-0 flex-1 flex-col items-start leading-tight">
            <Clamp className="max-w-full">{user ? user.name : k("Account")}</Clamp>
            {user && <Clamp className="max-w-full text-muted-foreground type-micro font-normal">{user.email}</Clamp>}
          </span>
          <ChevronDown className="shrink-0 opacity-50" />
        </Button>
      }
    />
  );
}
