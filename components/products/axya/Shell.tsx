"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Archive, Bell, Ellipsis, FileText, Home, MessageSquare, Network, Pencil, RotateCw, Search, Settings, SlashSquare, Smile, Star, Trash2 } from "@thry/ui/icons";
import { BellOff, BookOpenText, Flashcards } from "@/components/AxyaIcons";
import { SignInDialog } from "@/components/auth/SignInDialog";
import { Alert } from "@thry/ui/feedback/Alert";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { failureSentence } from "@thry/ui/lib/failure";
import { AnimatedIcon } from "@thry/ui/buttons/AnimatedIcon";
import { StarButton } from "@thry/ui/buttons/ActionButtons";
import { Button } from "@thry/ui/buttons/Button";
import { Clamp } from "@thry/ui/foundations/Clamp";
import { MathText, plainMath } from "@thry/ui/content/Math";
import { ConfirmDialog } from "@thry/ui/overlays/Confirm";
import { ContextMenu } from "@thry/ui/overlays/ContextMenu";
import { EmojiPickerDialog, ItemIcon } from "@thry/ui/pickers/EmojiPicker";
import { Skeleton } from "@/components/feedback/EmptyState";
import { Menu, type MenuItem, type MenuSection } from "@thry/ui/overlays/Menu";
import {
  CommandPalette,
  type CommandItem,
  type CommandKind,
} from "@thry/ui/navigation/CommandPalette";
import { Dialog } from "@thry/ui/overlays/Modal";
import { NotificationBell } from "@/components/feedback/Notifications";
import { ProfileMenu } from "@/components/account/ProfileMenu";
import { ScrollFade } from "@thry/ui/foundations/ScrollFade";
import { Toaster } from "@thry/ui/feedback/Toast";
import { RailNav, SidebarNav, sidebarNavSectionTitle, sidebarNavList } from "@thry/ui/navigation/SidebarNav";
import { Badge } from "@thry/ui/feedback/Badge";
import { useCardsDue } from "@/lib/axya/CardsDue";
import { Kbd } from "@thry/ui/foundations/Kbd";
import { ProductLogo, ProductMark } from "@thry/ui/brand/ProductLogo";
import { useLanguageMenuItem } from "@thry/ui/theme/Language";
import { useThemeMenuItem } from "@/components/theme/ThemeModeSwitch";
import { HeaderNavList } from "@thry/ui/navigation/HeaderNav";
import {
  PageShell,
  type PageShellProps,
} from "@thry/ui/workspace/PageShell";
import { SidebarDock } from "@thry/ui/workspace/Pane";
import { useShellActions } from "@thry/ui/workspace/Shell";
import {
  AxyaUsageCard,
  useAxyaMonthUsage,
} from "@/components/products/axya/UsageCard";
import { slashCommands } from "@/components/products/axya/SlashCommands";
import { RecordingDock } from "@/components/products/axya/media/RecordingDock";
import { BillingDialog } from "@/components/products/BillingDialog";
import { ProductSettingsDialog } from "@/components/products/ProductSettings";
import { axyaSettingsSections, axyaTrailingSections } from "@/components/products/axya/AxyaSettings";
import { useAxyaSettingsRequests } from "@/lib/axya/SettingsRequest";
import { cn } from "@thry/ui/lib/utils";
import { ChatSettingsDialog } from "@/components/products/axya/ChatSettings";
import { ProjectIcon } from "@/components/products/axya/ProjectGlyph";
import { RenameField } from "@/components/products/axya/RenameField";
import { axyaPapers } from "@/lib/axya/GraphData";
import { AxyaNotificationBell } from "@/components/products/axya/NotificationsBell";
import { toggleMute, useMutes } from "@/lib/axya/Notifications";
import { signOutOfAxya, useAxyaMe } from "@/lib/axya/Me";
import { entryHref, openEntry } from "@/lib/navigation";
import { axyaPricing } from "@/lib/axya/Plans";
import {
  rememberAxyaLeftWidth,
  rememberAxyaRightWidth,
  useAxyaPaneLayout,
} from "@/lib/axya/PaneLayout";
import {
  canDeleteAxyaChat,
  canDeleteAxyaProject,
  navigateAxya,
  renameAxyaChat,
  resetAxyaSidebar,
  retryAxyaSidebar,
  selectAxyaChat,
  selectAxyaProject,
  setAxyaChatStarred,
  setAxyaProjectStarred,
  setAxyaSignedIn,
  syncAxyaAuthControl,
  trashAxyaChat,
  trashAxyaProject,
  updateAxyaChat,
  updateAxyaProject,
  useAxyaSidebarState,
  type AxyaChat,
  type AxyaDestination,
  type AxyaProject,
  type AxyaSidebarStatus,
} from "@/lib/axya/SidebarState";
import { useTrashCount } from "@/lib/axya/Trash";
import { DEFAULT_SHELL_VARIANT, useShellStyle } from "@/lib/axya/ShellStyle";

export type AxyaShellSession = {
  signedIn: boolean;
  /** Returns false and opens the local sign-in dialog when an action needs an account. */
  requireSignIn: (reason?: string) => boolean;
  openPlan: () => void;
};
type SessionSlot = ReactNode | ((session: AxyaShellSession) => ReactNode);
export type AxyaShellProps = Pick<
  PageShellProps,
  | "variant"
  | "title"
  | "navigation"
  | "mobileNavigation"
  | "right"
  | "footer"
  | "balanceRight"
  | "autoRightWidth"
  | "navigationFit"
> & {
  /* The page the reader is on; Settings and Notifications mark nothing in the rail. */
  active: ShellDestination | "settings" | "notifications";
  /* The website's demo only: whether the sample session is signed in. The signed-in app always is. */
  signedIn?: boolean;
  selectedChatId?: string;
  selectedProjectId?: string;
  onChatSelect?: (chat: AxyaChat) => void;
  /** Also runs when New chat is selected while already on the New chat route. */
  onNewChat?: () => void;
  actions?: SessionSlot;
  children: SessionSlot;
  defaultRightOpen?: boolean;
  defaultRightWidth?: number;
  /* The notification bell in the header; a still picture of a page (the website's hero) leaves it out. */
  bell?: boolean;
  /* The page's one Toaster, which shows what every Axya page and the sidebar store raise (a refused write's failure, a copy). A card that sits beside other Axya pages passes false, so each toast shows once. */
  toasts?: boolean;
};

/* The rail's destinations: the sidebar store's, and Papers and Cards, which have no store of their own. */
type ShellDestination = AxyaDestination | "papers" | "cards";

const destinations = [
  { id: "home", label: "Home", destination: "new", Icon: Home },
  { id: "chats", label: "Chats", destination: "chats", Icon: MessageSquare },
  { id: "projects", label: "Projects", destination: "projects", Icon: ProjectIcon },
  { id: "papers", label: "Papers", destination: "papers", Icon: BookOpenText },
  { id: "cards", label: "Cards", destination: "cards", Icon: Flashcards },
  { id: "graph", label: "Graph", destination: "graph", Icon: Network },
  { id: "trash", label: "Trash", destination: "trash", Icon: Trash2 },
] as const;
const searchKinds: Record<string, CommandKind> = {
  chat: {
    label: "Chat",
    plural: "Chats",
    tone: "accent",
    icon: <MessageSquare />,
  },
  project: { label: "Project", plural: "Projects", icon: <ProjectIcon /> },
  paper: {
    label: "Paper",
    plural: "Papers",
    tone: "success",
    icon: <FileText />,
  },
  command: {
    label: "Command",
    plural: "Commands",
    tone: "warning",
    icon: <SlashSquare />,
  },
};
const papers: CommandItem<string>[] = axyaPapers.map((paper) => ({
  id: `paper-${paper.id}`,
  label: paper.title,
  description: `arXiv ${paper.arxiv}`,
  kind: "paper",
  keywords: ["arxiv", "pdf", paper.arxiv],
  data: paper.id,
}));

/* Something in the rail asked to be renamed or deleted, with what the dialog names. */
type RailDelete = { kind: "chat" | "project"; id: string; title: string };

/** The full Axya application rail. Pages supply only the centre, header, and right pane. Inside the signed-in app (lib/axya/SidebarState.ts's live store) the rail lists the reader's real projects and chats, the profile menu is the signed-in person with Settings and Billing as pages, and the bell has nothing to show yet; on the website's demo it keeps the sample session and its dialogs. */
export function AxyaShell({
  active,
  signedIn = true,
  selectedChatId,
  selectedProjectId: selectedProjectProp,
  onChatSelect,
  onNewChat,
  actions,
  children,
  defaultRightOpen = false,
  defaultRightWidth = 360,
  mobileNavigation,
  toasts = true,
  bell = true,
  ...page
}: AxyaShellProps) {
  const sidebar = useAxyaSidebarState();
  const { chats, projects, auth, live, status, error } = sidebar;
  const selectedProjectId = selectedProjectProp ?? (live ? undefined : sidebar.selectedProjectId);
  const { manualRightWidth, manualLeftWidth } = useAxyaPaneLayout();
  /* In the app the shell's style is the person's (Settings, Appearance), applied before paint; the website's demo keeps the style its page asks for. */
  const shellStyle = useShellStyle();
  /* In the overlay style the rail is a slide-over: it starts closed on every page, so arriving never covers the page, and opens from the header's toggle. */
  const [overlayOpen, setOverlayOpen] = useState(false);
  const overlay = live && shellStyle.variant === "overlay";
  const authed = live ? true : auth?.control === signedIn ? auth.signedIn : signedIn;
  /* How many things are in the signed-in person's trash, beside the rail's Trash entry when there are any. */
  const trashInUse = useTrashCount(live);
  const cardsDue = useCardsDue(live);
  useEffect(() => {
    if (!live) syncAxyaAuthControl(signedIn);
  }, [signedIn, live]);
  const [signInReason, setSignInReason] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [settings, setSettings] = useState<{ open: boolean; section?: string }>({ open: false });
  /* The month of messages for the demo's Billing dialog, read from the signed-in account (GET /usage/me); nothing is shown in its place when there is none. */
  const month = useAxyaMonthUsage(!live && authed && planOpen);
  /* Settings asked for from inside the shell (the model picker's Manage models): the settings pages in the app, the dialog in the demo. */
  useAxyaSettingsRequests((section) => {
    if (live) openEntry("axya-settings", section ?? null);
    else if (authed) setSettings({ open: true, section });
    else setSignInReason("to change your settings");
  });
  const [searchDetail, setSearchDetail] = useState<CommandItem<string> | null>(
    null,
  );
  const themeTool = useThemeMenuItem();
  const languageTool = useLanguageMenuItem();
  const signIn = () => setSignInReason("to keep your chats");
  const session: AxyaShellSession = {
    signedIn: authed,
    requireSignIn: (reason = "to keep your chats") => {
      if (authed) return true;
      setSignInReason(reason);
      return false;
    },
    openPlan: () => {
      if (live) openEntry("axya-settings", "billing");
      else if (authed) setPlanOpen(true);
      else signIn();
    },
  };
  const newChat = () => {
    onNewChat?.();
    navigateAxya("new");
  };
  const chooseChat = (id: string) => {
    const chat = chats.find((entry) => entry.id === id);
    if (!chat) return;
    selectAxyaChat(id);
    onChatSelect?.(chat);
    if (live) navigateAxya("chat", id);
    else navigateAxya("chat");
  };
  const chooseProject = (id: string) => {
    selectAxyaProject(id);
    if (live) navigateAxya("project", id);
    else navigateAxya("project");
  };
  const navigate = (destination: ShellDestination) => {
    if (destination === "new") newChat();
    else if (destination === "papers") openEntry("axya-papers");
    else if (destination === "cards") openEntry("axya-cards");
    else navigateAxya(destination);
  };
  const searchItems: CommandItem<string>[] = [
    ...chats.map((chat) => ({
      id: `chat-${chat.id}`,
      label: chat.label,
      kind: "chat",
      keywords: ["chat"],
      data: chat.id,
    })),
    ...projects.map((project) => ({
      id: `project-${project.id}`,
      label: project.title,
      description: live ? (project.description ?? undefined) : `${project.chats} chats, ${project.papers} papers`,
      kind: "project",
      keywords: ["project"],
      data: project.id,
    })),
    ...(live ? [] : papers),
    ...(live
      ? []
      : slashCommands.map((command) => ({
          id: `command-${command.id}`,
          label: command.label,
          description: `/${command.id}: ${command.description}`,
          kind: "command",
          keywords: ["slash", "command", command.id, ...(command.aliases ?? [])],
          data: command.id,
        }))),
  ];
  const detailCommand =
    searchDetail?.kind === "command"
      ? slashCommands.find((command) => command.id === searchDetail.data)
      : undefined;

  /* The notifications bell, in the left sidebar beside Search (and under the rail's icons when the sidebar is a rail): the signed-in person's notifications, live (components/products/axya/NotificationsBell.tsx); the website's demo has no account behind it, so its bell opens on its own empty state. */
  const bellNode =
    authed && bell ? (
      live ? (
        <AxyaNotificationBell align="start" />
      ) : (
        <NotificationBell align="start" items={[]} grouped onSettings={() => setSettings({ open: true, section: "notifications" })} />
      )
    ) : null;

  return (
    <div
      /* In the app the shell is the whole window; in a demo it fills its frame. */
      className={cn("min-h-0 w-full min-w-0", live ? "h-dvh overflow-hidden bg-background" : "h-full")}
      data-axya-shell=""
      /* Before hydration the grid's columns come from these (the shell's not-ready rules read them), so the first frame has this shell's own pane widths rather than the workspace store's. */
      style={live && !shellStyle.ready ? ({ "--workspace-left-width": "264px", "--workspace-left-size": "264px", "--workspace-right-width": page.right && defaultRightOpen ? `${defaultRightWidth}px` : "0px", "--workspace-right-size": `${defaultRightWidth}px` } as CSSProperties) : undefined}
      onKeyDownCapture={(event) => {
        // Scope the shortcut to this product, before any window listener.
        if (
          (event.metaKey || event.ctrlKey) &&
          event.key.toLowerCase() === "k"
        ) {
          event.preventDefault();
          event.stopPropagation();
          if (!signInReason && !planOpen && !settings.open && !searchDetail) setSearchOpen(true);
        }
      }}
    >
      <PageShell
        {...page}
        variant={live ? shellStyle.variant : (page.variant ?? DEFAULT_SHELL_VARIANT)}
        ready={live ? shellStyle.ready : true}
        leftOpen={overlay ? overlayOpen : undefined}
        onLeftOpenChange={overlay ? setOverlayOpen : undefined}
        /* The person's own pane width is the app's; a demo keeps the width its page asks for. */
        manualRightWidth={live ? manualRightWidth : undefined}
        onManualRightResize={rememberAxyaRightWidth}
        manualLeftWidth={live ? manualLeftWidth : undefined}
        onManualLeftResize={rememberAxyaLeftWidth}
        logo={
          /* The logo is the way Home, as a real link (a new tab opens Home); a plain press goes there the way the rail's Home does. The shell's logo slot does not take the pointer, so the link takes it back. */
          <a
            href={entryHref("axya-new")}
            aria-label="Axya home"
            className="pointer-events-auto flex items-center rounded-(--radius)"
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              navigate("new");
            }}
          >
            <ProductLogo product="axya" />
          </a>
        }
        logoMark={<ProductMark product="axya" />}
        headerLayout="leading"
        leftToggle="pane"
        defaultLayout={{
          leftWidth: 264,
          rightWidth: defaultRightWidth,
          rightOpen: defaultRightOpen,
        }}
        actions={typeof actions === "function" ? actions(session) : actions}
        pinnedActions={
          /* A lecture being recorded stays in sight on every page (media/RecordingDock.tsx); the notifications bell lives in the left sidebar, beside Search. */
          authed && bell && live ? <RecordingDock /> : undefined
        }
        mobileNavigation={
          mobileNavigation ?? (
            <HeaderNavList
              label="Axya navigation"
              menus={[
                {
                  id: "navigate",
                  label: "Navigate",
                  items: destinations.map(
                    ({ id, label, destination, Icon }) => ({
                      id,
                      label,
                      ...(id === "cards" && cardsDue ? { description: `${cardsDue} to review` } : {}),
                      icon: <Icon />,
                      onSelect: () => navigate(destination),
                    }),
                  ),
                },
              ]}
            />
          )
        }
        left={{
          title: "Chats",
          collapseButton: true,
          rail: (
            <div className="flex flex-col items-center">
            <RailNav
              label="Navigation"
              selectedId={active === "new" ? "home" : active === "chat" || active === "project" ? undefined : active}
              onSelect={(id) => {
                if (id === "search") {
                  setSearchOpen(true);
                  return;
                }
                const destination = destinations.find((item) => item.id === id);
                if (destination) navigate(destination.destination);
              }}
              items={[
                { id: "search", label: "Search", leading: <Search /> },
                {
                  id: "destinations",
                  label: "Navigation",
                  kind: "section",
                  children: destinations.map(({ id, label, Icon }) => ({
                    id,
                    label,
                    leading: <Icon aria-hidden="true" />,
                    trailing: !live && id === "trash" && sidebar.trash.length > 0 ? <Badge tone="accent">{sidebar.trash.length}</Badge> : id === "cards" && cardsDue ? <Badge tone="accent">{cardsDue}</Badge> : undefined,
                  })),
                },
              ]}
            />
            {bellNode && <div className="pb-3">{bellNode}</div>}
            </div>
          ),
          body: (
            <AxyaSidebar
              active={active}
              live={live}
              status={status}
              error={error}
              chats={chats}
              projects={projects}
              trashCount={live ? trashInUse : sidebar.trash.length}
              cardsDue={cardsDue}
              selectedChatId={selectedChatId}
              selectedProjectId={selectedProjectId}
              signedIn={authed}
              onSearch={() => setSearchOpen(true)}
              bell={bellNode}
              onNavigate={navigate}
              onChatSelect={chooseChat}
              onProjectSelect={chooseProject}
              onSignIn={signIn}
              onManage={session.openPlan}
            />
          ),
          footer: live ? (
            <LiveProfileMenu tools={[themeTool, languageTool]} />
          ) : (
            <ProfileMenu
              product="axya"
              destinations={{ billing: session.openPlan }}
              onOpenSettings={() => setSettings({ open: true })}
              user={authed ? { name: "Maryam Mirzakhani", email: "mirzakhani@example.org" } : null}
              onSignIn={signIn}
              onSignUp={signIn}
              onSignOut={() => {
                setPlanOpen(false);
                setSettings({ open: false });
                setSignInReason(null);
                setAxyaSignedIn(signedIn, false);
              }}
              tools={[themeTool, languageTool]}
              className="w-full"
            />
          ),
        }}
      >
        {typeof children === "function" ? children(session) : children}
      </PageShell>
      {toasts && <Toaster />}
      {!live && (
        <>
          <SignInDialog
            open={signInReason !== null}
            onClose={() => setSignInReason(null)}
            product="axya"
            reason={signInReason ?? undefined}
            onSignedIn={() => setAxyaSignedIn(signedIn, true)}
          />
          <BillingDialog
            open={authed && planOpen}
            onClose={() => setPlanOpen(false)}
            product="Axya"
            pricing={axyaPricing}
            usage={month.status === "ready" && month.limit !== null ? [{ label: "Messages", used: month.used, limit: month.limit }] : []}
            resetsIn={month.status === "ready" ? month.resetsIn : undefined}
          />
          <ProductSettingsDialog
            product="axya"
            open={authed && settings.open}
            initial={settings.section}
            onClose={() => setSettings((current) => ({ ...current, open: false }))}
            account={{ name: "Maryam Mirzakhani", email: "mirzakhani@example.org" }}
            onDeleteAccount={() => setAxyaSignedIn(signedIn, false)}
            productSections={axyaSettingsSections}
            trailingSections={axyaTrailingSections}
          />
        </>
      )}
      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search"
        placeholder={live ? "Search your chats and projects" : "Search chats, projects, papers, or type / for commands"}
        hint={live ? "Chats and projects" : "Chats, projects, papers, and slash commands"}
        storageKey="axya-search-recent"
        kinds={live ? { chat: searchKinds.chat, project: searchKinds.project } : searchKinds}
        items={searchItems}
        onSelect={(item) => {
          if (item.kind === "chat") chooseChat(item.data);
          else if (item.kind === "project") chooseProject(item.data);
          else setSearchDetail(item);
        }}
      />
      {/* Short and simple, so the plain Dialog: what the result is, and for a command how to use it and what it takes. */}
      <Dialog
        open={searchDetail !== null}
        onClose={() => setSearchDetail(null)}
        title={searchDetail?.label ?? "Search result"}
        description={searchDetail?.description}
        size="sm"
        footer={<Button onClick={() => setSearchDetail(null)}>Close</Button>}
      >
        {detailCommand ? (
          <div className="flex flex-col gap-3">
            <p className="muted type-small">
              Type /{detailCommand.id} in the chat composer to add this command.
            </p>
            {detailCommand.parameters.length > 0 && (
              <dl className="flex flex-col gap-3 type-small">
                {detailCommand.parameters.map((parameter) => (
                  <div key={parameter.name}>
                    <dt>
                      {parameter.name}
                      {parameter.required ? " (required)" : " (optional)"}
                    </dt>
                    <dd className="muted">
                      {parameter.description ?? parameter.type}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ) : (
          <p className="muted type-small">
            A sample paper reference; its full text is not in this local preview.
          </p>
        )}
      </Dialog>
    </div>
  );
}

/* The signed-in person's menu at the foot of the rail: ProfileMenu reads the account itself (lib/account/useAccount.ts) and links Profile, Settings, and Billing to the settings pages; Log out also forgets the rail's rows. The person is read here too, so the rail knows which chats and projects are the reader's own. */
function LiveProfileMenu({ tools }: { tools: MenuItem[] }) {
  useAxyaMe();
  return (
    <ProfileMenu
      product="axya"
      onSignOut={() => {
        resetAxyaSidebar();
        void signOutOfAxya();
      }}
      tools={tools}
      className="w-full"
    />
  );
}

function AxyaRailItem({
  label,
  icon,
  selected,
  sections,
  renaming,
  onSelect,
  onRename,
  star,
}: {
  label: string;
  /* A chat's emoji; a project passes none and shows its name alone. */
  icon?: ReactNode;
  selected?: boolean;
  sections: MenuSection[];
  renaming: boolean;
  onSelect: () => void;
  /* The new name, or null when it stays as it was. */
  onRename: (next: string | null) => void;
  /* The reader's own star: the design system's animated star, shown while hovered or focused, and always once pressed. Under the Starred heading the star would say what the heading says, so `quiet` keeps it for hover and focus there. */
  star?: { pressed: boolean; quiet?: boolean; onChange: (next: boolean) => void };
}) {
  const name = plainMath(label);
  const actions = `${name} actions`;
  /* The star and the menu lie over the row's end and show on hover or focus, so a title has the whole row until then; it gives them room only while they show. */
  const room = star
    ? star.pressed && !star.quiet
      ? "pe-15"
      : "group-hover/sidebar-nav-row:pe-15 group-focus-within/sidebar-nav-row:pe-15 group-[:has([data-state=open])]/sidebar-nav-row:pe-15"
    : "group-hover/sidebar-nav-row:pe-8 group-focus-within/sidebar-nav-row:pe-8 group-[:has([data-state=open])]/sidebar-nav-row:pe-8";
  return (
    <li>
      <ContextMenu asChild label={actions} sections={sections}>
        <div className="relative flex min-h-8 items-stretch group/sidebar-nav-row rounded-(--radius) hover:bg-[color-mix(in_oklch,var(--surface-hover)_60%,transparent)] focus-within:bg-[color-mix(in_oklch,var(--surface-hover)_60%,transparent)] [&_.sidebar-nav-item]:bg-transparent! [&_.sidebar-nav-item:hover:not(:disabled)]:bg-transparent! [&_.sidebar-nav-item:focus-visible]:bg-transparent!">
          {renaming ? (
            <RenameField
              value={label}
              label={`Rename ${name}`}
              className="mx-1 my-0.5 h-7 flex-1 px-1"
              onDone={onRename}
            />
          ) : (
            <button
              type="button"
              className="sidebar-nav-item flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 bg-transparent text-foreground border-0 rounded-(--radius) align-left type-small transition-[background-color,color] duration-(--motion-control-duration) ease-[ease] hover:not-disabled:bg-surface-hover focus-visible:bg-surface-hover data-[selected=true]:bg-surface-hover data-[selected=true]:font-semibold disabled:opacity-45! disabled:cursor-not-allowed"
              data-selected={selected || undefined}
              aria-current={selected ? "page" : undefined}
              onClick={onSelect}
            >
              {icon}
              <Clamp className={cn("min-w-0 flex-1", room)}>
                <MathText text={label} />
              </Clamp>
            </button>
          )}
          <span className={cn("flex items-center", !renaming && "absolute inset-y-0 end-0")}>
          {star && !renaming && (
            <span className={cn("my-auto flex shrink-0 transition-[opacity] duration-(--motion-control-duration) ease-[ease]", star.pressed && !star.quiet ? "opacity-100" : "opacity-0 group-hover/sidebar-nav-row:opacity-100 group-focus-within/sidebar-nav-row:opacity-100")}>
              <StarButton size="xs" pressed={star.pressed} onPressedChange={star.onChange} label={star.pressed ? `Unstar ${name}` : `Star ${name}`} />
            </span>
          )}
          <Menu
            label={actions}
            sections={sections}
            trigger={
              <Button
                icon
                variant="quiet"
                className="my-auto me-0.5 size-7 min-h-7 opacity-0 transition-[opacity]! duration-(--motion-control-duration)! ease-[ease]! group-hover/sidebar-nav-row:opacity-100 group-focus-within/sidebar-nav-row:opacity-100 group-[:has([data-state=open])]/sidebar-nav-row:opacity-100"
                aria-label={actions}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <Ellipsis />
              </Button>
            }
          />
          </span>
        </div>
      </ContextMenu>
    </li>
  );
}

/* Placeholder rows for a rail section's first read, at the rail row's height. */
function RailSkeleton({ rows, label }: { rows: number; label: string }) {
  return (
    <div className="flex flex-col gap-1 px-2 py-1" role="status" aria-label={label} aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-8 items-center">
          <Skeleton className={cn("h-3", index % 3 === 0 ? "w-3/5" : index % 3 === 1 ? "w-4/5" : "w-2/5")} />
        </div>
      ))}
    </div>
  );
}

/* A rail section with nothing in it: one muted line and, where it helps, the way to add the first one. */
function RailEmpty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-1 px-2 py-1.5">
      <p className="muted type-tiny">{children}</p>
      {action}
    </div>
  );
}

function AxyaSidebar({
  active,
  live,
  status,
  error,
  chats,
  projects,
  trashCount,
  cardsDue,
  selectedProjectId,
  selectedChatId,
  signedIn,
  onSearch,
  bell,
  onNavigate,
  onChatSelect,
  onProjectSelect,
  onSignIn,
  onManage,
}: {
  active: ShellDestination | "settings" | "notifications";
  live: boolean;
  status: AxyaSidebarStatus;
  error: string | null;
  chats: AxyaChat[];
  projects: AxyaProject[];
  trashCount: number;
  /* Flashcards due now, beside Cards; null before it is known or on the website's demo. */
  cardsDue: number | null;
  selectedChatId?: string;
  selectedProjectId?: string;
  signedIn: boolean;
  onSearch: () => void;
  /* The notifications bell, beside Search. */
  bell?: ReactNode;
  onNavigate: (destination: ShellDestination) => void;
  onChatSelect: (id: string) => void;
  onProjectSelect: (id: string) => void;
  onSignIn: () => void;
  onManage: () => void;
}) {
  const { closeNavigation } = useShellActions();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  /* The demo asks before moving to the trash; the signed-in app moves at once and offers Undo in the toast (lib/axya/Trash.ts). */
  const [deleting, setDeleting] = useState<RailDelete | null>(null);
  /* The chat whose emoji is being chosen (the demo only: icons are not stored). */
  const [iconFor, setIconFor] = useState<string | null>(null);
  /* Which chats and projects the person muted, for the menus' Mute and Unmute (lib/axya/Notifications.ts). */
  const muting = useMutes(live && signedIn);
  const muteItem = (type: "chat" | "project", id: string, title: string) => {
    const muted = muting.isMuted(type, id);
    return { id: "mute", label: muted ? "Unmute notifications" : "Mute notifications", icon: muted ? <Bell /> : <BellOff />, disabled: !muting.loaded, onSelect: () => toggleMute(type, id, !muted, title) };
  };
  const navigate = (destination: ShellDestination) => {
    closeNavigation();
    onNavigate(destination);
  };
  const guard = (action: () => void) => {
    if (!signedIn) {
      onSignIn();
      return;
    }
    action();
  };
  const recent = chats.filter((chat) => !chat.archived);
  /* Starred things sit in their own group at the top and leave the groups below, so each shows once. */
  const starredProjects = live ? projects.filter((project) => project.starred) : [];
  const starredChats = live ? recent.filter((chat) => chat.starred) : [];
  const listedProjects = live ? projects.filter((project) => !project.starred) : projects;
  const listedChats = live ? recent.filter((chat) => !chat.starred) : recent;
  const loading = live && status === "loading";
  const failed = live && status === "error";
  const projectMenu = (project: AxyaProject): MenuSection[] => [
    {
      id: "edit",
      items: [
        {
          id: "star",
          label: project.starred ? "Unstar" : "Star",
          icon: <Star />,
          onSelect: () => guard(() => (live ? setAxyaProjectStarred(project.id, !project.starred) : updateAxyaProject(project.id, { starred: !project.starred }))),
        },
        {
          id: "rename",
          label: "Rename",
          icon: <Pencil />,
          onSelect: () => guard(() => setRenaming(project.id)),
        },
        ...(live ? [muteItem("project", project.id, project.title)] : []),
      ],
    },
    ...(canDeleteAxyaProject(project)
      ? [
          {
            id: "danger",
            items: [
              {
                id: "delete",
                label: "Move to trash",
                icon: <Trash2 />,
                destructive: true,
                onSelect: () => guard(() => (live ? moveToTrash({ kind: "project", id: project.id, title: project.title }) : setDeleting({ kind: "project", id: project.id, title: project.title }))),
              },
            ],
          },
        ]
      : []),
  ];
  const chatMenu = (chat: AxyaChat): MenuSection[] => [
    {
      id: "edit",
      items: [
        ...(live
          ? [
              {
                id: "star",
                label: chat.starred ? "Unstar" : "Star",
                icon: <Star />,
                onSelect: () => setAxyaChatStarred(chat.id, !chat.starred),
              },
            ]
          : []),
        {
          id: "rename",
          label: "Rename",
          icon: <Pencil />,
          onSelect: () => guard(() => setRenaming(chat.id)),
        },
        ...(live
          ? [
              {
                id: "archive",
                label: "Archive",
                icon: <Archive />,
                onSelect: () => {
                  updateAxyaChat(chat.id, { archived: true });
                  if (selectedChatId === chat.id) navigate("chats");
                },
              },
              muteItem("chat", chat.id, chat.label),
            ]
          : [
              {
                id: "icon",
                label: chat.icon ? "Change icon" : "Add icon",
                icon: <Smile />,
                onSelect: () => guard(() => setIconFor(chat.id)),
              },
              {
                id: "settings",
                label: "Chat settings",
                icon: <Settings />,
                onSelect: () => guard(() => setSettingsFor(chat.id)),
              },
            ]),
      ],
    },
    ...(canDeleteAxyaChat(chat)
      ? [
          {
            id: "danger",
            items: [
              {
                id: "delete",
                label: "Move to trash",
                icon: <Trash2 />,
                destructive: true,
                onSelect: () => guard(() => (live ? moveToTrash({ kind: "chat", id: chat.id, title: chat.label }) : setDeleting({ kind: "chat", id: chat.id, title: chat.label }))),
              },
            ],
          },
        ]
      : []),
  ];
  const moveToTrash = (item: RailDelete) => {
    if (item.kind === "project") {
      trashAxyaProject(item.id);
      if (active === "project" && selectedProjectId === item.id) navigate("projects");
      return;
    }
    /* Leaving the open chat lands on the next active one, or Home when none is left. */
    const next = recent.find((entry) => entry.id !== item.id);
    trashAxyaChat(item.id, item.title);
    if (selectedChatId === item.id) {
      if (next) onChatSelect(next.id);
      else navigate("new");
    }
  };
  const confirmDelete = () => {
    if (deleting) moveToTrash(deleting);
  };
  const projectRow = (project: AxyaProject, grouped = false) => (
    <AxyaRailItem
      key={project.id}
      label={project.title}
      selected={active === "project" && selectedProjectId === project.id}
      renaming={renaming === project.id}
      onSelect={() => {
        closeNavigation();
        onProjectSelect(project.id);
      }}
      onRename={(title) => {
        if (title && title !== project.title) guard(() => updateAxyaProject(project.id, { title }));
        setRenaming(null);
      }}
      sections={projectMenu(project)}
      star={live ? { pressed: !!project.starred, quiet: grouped, onChange: (next) => setAxyaProjectStarred(project.id, next) } : undefined}
    />
  );
  const chatRow = (chat: AxyaChat, grouped = false) => (
    <AxyaRailItem
      key={chat.id}
      label={chat.label}
      icon={live ? undefined : <ItemIcon emoji={chat.icon} />}
      selected={selectedChatId === chat.id}
      renaming={renaming === chat.id}
      onSelect={() => {
        closeNavigation();
        onChatSelect(chat.id);
      }}
      onRename={(label) => {
        if (label && label !== chat.label) guard(() => renameAxyaChat(chat.id, label));
        setRenaming(null);
      }}
      sections={chatMenu(chat)}
      star={live ? { pressed: !!chat.starred, quiet: grouped, onChange: (next) => setAxyaChatStarred(chat.id, next) } : undefined}
    />
  );
  return (
    <div
      className="flex h-full min-h-0 flex-col overflow-hidden"
      data-axya-sidebar=""
    >
      {/* Search stays put above the list: only what is under it scrolls, so the list's scrollbar starts below it. */}
      <div className="flex shrink-0 items-center gap-1 px-2 pt-2">
        <Button
          className="search-trigger min-w-0 flex-1"
          aria-label="Search"
          onClick={() => {
            closeNavigation();
            onSearch();
          }}
        >
          <Search />
          Search
          <span className="flex-1" />
          <Kbd shortcut="Mod+K" />
        </Button>
        {bell}
      </div>
      <ScrollFade className="min-h-0 flex-1">
        <div className="flex flex-col px-2 pb-2">
          <SidebarNav
            label="Navigation"
            items={destinations.map(({ id, label, Icon }) => ({
              id,
              label,
              leading: <Icon className="size-4" aria-hidden="true" />,
              trailing:
                id === "trash" && trashCount > 0 ? (
                  <span className="muted type-tiny">{trashCount}</span>
                ) : id === "cards" && cardsDue ? (
                  <Badge tone="accent">{cardsDue}</Badge>
                ) : undefined,
            }))}
            /* An open conversation is marked by its row under Recent, not by the Chats entry, which is the history page. */
            selectedId={
              active === "new"
                ? "home"
                : active === "chat" || active === "project"
                  ? undefined
                  : active
            }
            onSelect={(id) => {
              const destination = destinations.find((item) => item.id === id);
              if (destination) navigate(destination.destination);
            }}
          />

          {failed ? (
            <div className="px-1 pt-4">
              <LoadFailure size="row" brief title="Could not load your chats" reason={error ?? undefined} onRetry={() => void retryAxyaSidebar()} />
            </div>
          ) : (
            <>
              {starredProjects.length + starredChats.length > 0 && (
                <nav aria-label="Starred" className="pt-4">
                  <h3 className={cn("px-2 py-2", sidebarNavSectionTitle)}>Starred</h3>
                  <ul className={sidebarNavList}>
                    {starredProjects.map((project) => projectRow(project, true))}
                    {starredChats.map((chat) => chatRow(chat, true))}
                  </ul>
                </nav>
              )}
              <nav aria-label="Projects" className="pt-4">
                <h3 className={cn("px-2 py-2", sidebarNavSectionTitle)}>Projects</h3>
                {loading ? (
                  <RailSkeleton rows={2} label="Loading projects" />
                ) : live && listedProjects.length === 0 && starredProjects.length > 0 ? (
                  <RailEmpty>Every project you are in is starred.</RailEmpty>
                ) : live && projects.length === 0 ? (
                  <RailEmpty
                    action={
                      <Button variant="quiet" className="-ms-2 h-7 min-h-7 px-2 type-tiny" onClick={() => navigate("projects")}>
                        New project
                      </Button>
                    }
                  >
                    No projects yet.
                  </RailEmpty>
                ) : (
                  <ul className={sidebarNavList}>{listedProjects.map((project) => projectRow(project))}</ul>
                )}
              </nav>
              <nav aria-label="Recent chats" className="pt-4">
                <h3 className={cn("px-2 py-2", sidebarNavSectionTitle)}>Recent</h3>
                {loading ? (
                  <RailSkeleton rows={5} label="Loading chats" />
                ) : live && recent.length === 0 ? (
                  <RailEmpty>No chats yet.</RailEmpty>
                ) : live && listedChats.length === 0 ? (
                  <RailEmpty>Every recent chat is starred.</RailEmpty>
                ) : (
                  <ul className={sidebarNavList}>{listedChats.map((chat) => chatRow(chat))}</ul>
                )}
              </nav>
            </>
          )}
        </div>
      </ScrollFade>
      {!live && (
        <>
          <EmojiPickerDialog
            open={iconFor !== null}
            onClose={() => setIconFor(null)}
            value={chats.find((entry) => entry.id === iconFor)?.icon}
            onChange={(icon) => {
              if (iconFor) updateAxyaChat(iconFor, { icon });
            }}
          />
          <ChatSettingsDialog
            open={settingsFor !== null}
            onClose={() => setSettingsFor(null)}
            chat={chats.find((chat) => chat.id === settingsFor)}
          />
          <ConfirmDialog
            open={deleting !== null}
            onClose={() => setDeleting(null)}
            onConfirm={confirmDelete}
            title={`Move ${deleting?.title ?? "this item"} to trash?`}
            description={
              deleting?.kind === "project"
                ? "Its chats and knowledge come with it and can be restored for thirty days."
                : "It can be restored from the trash for thirty days."
            }
            confirmLabel="Move to trash"
            destructive
            icon={<AnimatedIcon name="trash" />}
          />
          <SidebarDock>
            <AxyaUsageCard
              signedIn={signedIn}
              onSignIn={onSignIn}
              onManage={onManage}
              sample
            />
          </SidebarDock>
        </>
      )}
      {live && (
        <SidebarDock>
          {/* The plan and this month's messages, from GET /usage/me; it opens the Usage settings. */}
          <AxyaUsageCard signedIn onManage={() => openEntry("axya-settings", "usage")} />
        </SidebarDock>
      )}
    </div>
  );
}

export type AxyaReadState = "ready" | "loading" | "error";

/* A backend-backed Axya page's read state: what the request says, unless a preview control forces loading or error. The control wins whenever it changes, and Retry hands control back to the real request. */
export function useAxyaReadState(
  forced: AxyaReadState | undefined,
  actual: AxyaReadState,
  retry: () => void,
) {
  const initial = forced && forced !== "ready" ? forced : null;
  const [override, setOverride] = useState<"loading" | "error" | null>(initial);
  const [seen, setSeen] = useState(forced);
  if (seen !== forced) {
    setSeen(forced);
    setOverride(forced && forced !== "ready" ? forced : null);
  }
  return {
    state: override ?? actual,
    forced: override !== null,
    retry: () => {
      setOverride(null);
      retry();
    },
  };
}

/* Placeholder rows for a list's first load, at the height of the rows they stand for. */
export function AxyaRowsSkeleton({
  rows = 5,
  label = "Loading",
  className,
}: {
  rows?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("flex flex-col gap-2", className)}
      role="status"
      aria-label={label}
      aria-busy="true"
    >
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 px-3 py-3 border border-line rounded-(--radius) bg-panel"
        >
          <Skeleton className="size-5 shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-2.5 w-1/4" />
          </span>
        </div>
      ))}
    </div>
  );
}

/* A read that failed, with the server's message and Retry. `fill` is for a page or a list with nothing else to show, which takes the kit's load failure; without it the failure is an Alert over content that is still there. */
export function AxyaReadFailure({
  title,
  message,
  onRetry,
  fill = false,
  className,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  fill?: boolean;
  className?: string;
}) {
  if (fill) return <LoadFailure title={title} reason={message} onRetry={onRetry} className={className} />;
  return (
    <Alert
      tone="failure"
      title={title}
      className={className}
      actions={
        <Button onClick={onRetry}>
          <RotateCw />
          Retry
        </Button>
      }
    >
      {failureSentence(message)}
    </Alert>
  );
}
