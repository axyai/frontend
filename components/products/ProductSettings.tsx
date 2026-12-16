"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CreditCard, Palette, Save, ShieldCheck, User } from "@razzui/ui/icons";
import { DeleteAccountCard, FormError } from "@/components/account/AccountForm";
import { Field } from "@razzui/ui/inputs/Field";
import { siteConfig } from "@/config/site";
import { Avatar } from "@razzui/ui/people/Avatar";
import { AvatarPickerDialog, avatarFromChoice } from "@razzui/ui/people/AvatarPicker";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { Input } from "@razzui/ui/inputs/Input";
import { InputGroup } from "@razzui/ui/inputs/InputGroup";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Skeleton } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { RelativeTime } from "@razzui/ui/data-display/RelativeTime";
import { SelectSetting, SettingGroup, SettingRow, SliderSetting, settingGroup, settingRow, type SettingsSection } from "@razzui/ui/account/Settings";
import { SecuritySection, SettingsDialog, SoundsSetting, type SessionInfo } from "@/components/account/SettingsDialog";
import { ThemeModeSwitch } from "@/components/theme/ThemeModeSwitch";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { MAX_PADDING, MAX_RADIUS } from "@razzui/ui/lib/themes";
import { normalizeMotion } from "@razzui/ui/lib/motion";
import { normalizeShellVariant, shellVariants } from "@razzui/ui/lib/workspace";
import { setShellStyle, useShellStyle } from "@/lib/axya/ShellStyle";
import type { TwoFactorServer } from "@/components/account/TwoFactorDialog";
import { toast } from "@razzui/ui/feedback/Toast";
import { AxyaBillingSection } from "@/components/products/BillingDialog";
import { faceOf, saveAccountFace, useAccountFace } from "@/lib/account/AccountFaces";
import { checkUsername } from "@/lib/api/auth";
import { setAccountUser, useAccount } from "@/lib/account/useAccount";
import {
  beginTwoFactor,
  confirmTwoFactor,
  deleteMe,
  disableTwoFactor,
  endOtherSessions,
  endSession,
  listSessions,
  readSecurity,
  regenerateBackupCodes,
  updateMe,
  type AccountUser,
  type ProfilePatch,
  type SessionRow,
} from "@/lib/api/account";
import { ApiError, errorMessage } from "@/lib/api/http";
import { clearTokens } from "@/lib/auth";
import { cn } from "@razzui/ui/lib/utils";

/* Axya's account settings on the backend, shared by the settings page and the profile menu's dialog: Profile (name, username, bio, and the face, PATCH /users/me), Appearance (this device's theme, motion, and radius), Billing (BillingDialog's section), and Security (two-factor through /users/me/2fa/*, the sessions through /users/me/sessions, and deleting the account). Each section reads what it shows when it opens; writes are shown at once and put back, with the server's own sentence in a toast, when refused. */

export type SettingsProduct = "thry" | "axya" | "texer" | "eigennote";
export type SettingsAccount = { name: string; email: string };

/* A section's placeholder: rows of bars in the setting-group frame, shaped like what loads. */
export function SectionSkeleton({ rows = 3, label }: { rows?: number; label: string }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label={label} aria-busy="true">
      <Skeleton className="h-3 w-24" />
      <div className={cn("flex flex-col", settingGroup)}>
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className={cn("flex items-center gap-3 px-3 py-3", settingRow)}>
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-2.5 w-56" />
            </span>
            <Skeleton className="h-7 w-20 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

const failed = (title: string, reason: unknown) => toast({ title, description: errorMessage(reason), tone: "failure" });

function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading your profile" aria-busy="true">
      <div className="flex items-center gap-5">
        <Skeleton className="size-20 shrink-0 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-28" />
          <Skeleton className="mt-1 h-8 w-28" />
        </div>
      </div>
      <div className="grid gap-5 @min-[560px]/section:grid-cols-2">
        {[0, 1].map((index) => (
          <div key={index} className="flex flex-col gap-2">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3.5 w-12" />
        <Skeleton className="h-20 w-full" />
      </div>
    </div>
  );
}

/* The signed-in person's profile, from the shared account (lib/account/useAccount.ts), so a saved name shows in the profile menu at once. */
function ProfileSection() {
  const { user, loading, error, refresh } = useAccount();
  if (!user && loading) return <ProfileSkeleton />;
  if (!user) return <LoadFailure size="panel" what="your profile" reason={error} onRetry={() => void refresh()} />;
  return <ProfileForm user={user} />;
}

const HANDLE = /^[a-z0-9_-]{3,50}$/;
const memberSince = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });

/* The public profile as one form, laid out as the account form is: the face (Change avatar opens the picker) with the name and username beside it, then the fields with their labels above them: the name and the username side by side (the username checked with the server as it is typed, after a pause), the bio, and the account's facts, read only: the sign-in address with how to change it, and when the account began. Save changes sends the name, username, and bio together with PATCH /users/me; it is offered once something changed, Discard puts the saved values back, and a refusal stays under it in the server's own words. */
function ProfileForm({ user }: { user: AccountUser }) {
  const face = useAccountFace(user.id) ?? faceOf(user);
  const [name, setName] = useState(user.full_name);
  const [username, setUsername] = useState(user.username);
  const [bio, setBio] = useState(user.bio ?? "");
  /* New values from the server (another tab, a save) replace the drafts. */
  const [seen, setSeen] = useState(user);
  if (seen !== user && (seen.full_name !== user.full_name || seen.username !== user.username || seen.bio !== user.bio)) {
    setSeen(user);
    setName(user.full_name);
    setUsername(user.username);
    setBio(user.bio ?? "");
  }
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [choosing, setChoosing] = useState(false);
  /* The button shows Saved for a moment after a save, as the account form's does. */
  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 2000);
    return () => window.clearTimeout(timer);
  }, [saved]);
  const patch: ProfilePatch = {};
  if (name.trim() !== user.full_name) patch.full_name = name.trim();
  if (username !== user.username) patch.username = username;
  if (bio.trim() !== (user.bio ?? "")) patch.bio = bio.trim();
  const dirty = Object.keys(patch).length > 0;
  const usernameChanged = username !== user.username;
  const shape = HANDLE.test(username);
  const [check, setCheck] = useState<{ value: string; free: boolean | null }>({ value: "", free: null });
  useEffect(() => {
    if (!usernameChanged || !shape) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      /* A check that could not be made leaves the decision to the save, which the server checks again. */
      checkUsername(username, controller.signal).then(
        (answer) => setCheck({ value: username, free: answer.available }),
        () => {
          if (!controller.signal.aborted) setCheck({ value: username, free: null });
        },
      );
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [username, usernameChanged, shape]);
  const usernameState = !usernameChanged ? "same" : !shape ? "bad" : check.value !== username ? "checking" : check.free === false ? "taken" : check.free === null ? "unknown" : "free";
  const usernameError = usernameState === "bad" ? (username.length < 3 ? "A username is at least 3 characters." : "Use lowercase letters, numbers, underscores, or hyphens.") : usernameState === "taken" ? "That username is taken. Try another." : "";
  const usernameNote = usernameState === "free" ? "Available." : usernameState === "checking" ? "Checking." : usernameState === "unknown" ? "Could not check it now. Saving checks it again." : "Lowercase letters, numbers, underscores, or hyphens.";
  const nameError = name.trim() ? "" : "Enter your name.";
  const save = async () => {
    if (!dirty || saving || nameError || usernameError) return;
    setSaving(true);
    setError("");
    setSaved(false);
    /* The form already shows the new values; the shared account (the profile menu, the rail) takes the server's answer, so a refusal never resets what was typed. */
    try {
      setAccountUser(await updateMe(patch));
      setSaved(true);
    } catch (reason) {
      const message = errorMessage(reason);
      if (patch.username && reason instanceof ApiError && reason.status === 409 && /username/i.test(message)) setCheck({ value: patch.username, free: false });
      setError(message);
    } finally {
      setSaving(false);
    }
  };
  const discard = () => {
    setName(user.full_name);
    setUsername(user.username);
    setBio(user.bio ?? "");
    setError("");
  };
  const support = siteConfig.contact.email;
  return (
    <>
      <form
        noValidate
        className="flex flex-col gap-6"
        aria-busy={saving || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center gap-5">
          <Avatar name={name.trim() || user.email} {...avatarFromChoice(face)} size="lg" className="size-20 shrink-0 type-lead" />
          <div className="flex min-w-0 flex-col gap-1">
            <Clamp className="type-large font-semibold">{name.trim() || "No name yet"}</Clamp>
            <Clamp className="muted type-small">@{username || user.username}</Clamp>
            <Button variant="quiet" className="mt-1 h-8 self-start" onClick={() => setChoosing(true)}>
              Change avatar
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <div className="grid items-start gap-5 @min-[560px]/section:grid-cols-2">
            <Field label="Full name" error={nameError || undefined}>
              {(control) => (
                <Input
                  {...control}
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  readOnly={saving}
                  onChange={(event) => {
                    setName(event.target.value);
                    setSaved(false);
                  }}
                />
              )}
            </Field>
            <Field label="Username" error={usernameError || undefined} description={usernameError ? undefined : <span className={cn(usernameState === "free" && "text-success")}>{usernameNote}</span>}>
              {(control) => (
                <InputGroup
                  {...control}
                  start={<span className="text-muted-foreground">@</span>}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={50}
                  value={username}
                  readOnly={saving}
                  onChange={(event) => {
                    setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                    setSaved(false);
                  }}
                />
              )}
            </Field>
          </div>
          <Field label="Bio" optional>
            {(control) => (
              <Textarea
                {...control}
                minRows={3}
                maxRows={8}
                maxLength={1000}
                showCount
                value={bio}
                readOnly={saving}
                placeholder="Invariant theory, and the symmetries behind conservation laws."
                onChange={(event) => {
                  setBio(event.target.value);
                  setSaved(false);
                }}
              />
            )}
          </Field>
          <div className="grid items-start gap-5 @min-[560px]/section:grid-cols-2">
            <Field
              label="Email"
              description={
                <>
                  To change it, write to{" "}
                  <a className="link" href={`mailto:${support}`}>
                    {support}
                  </a>
                  .
                </>
              }
            >
              {(control) => <Input {...control} value={user.email} readOnly disabled />}
            </Field>
            {user.created_at && <Field label="Member since">{(control) => <Input {...control} value={memberSince.format(new Date(user.created_at!))} readOnly disabled />}</Field>}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <BusyButton type="submit" state={saving ? "busy" : saved && !dirty ? "success" : "idle"} busyLabel="Saving" successLabel="Saved" disabled={!saving && !(saved && !dirty) && (!dirty || Boolean(nameError) || Boolean(usernameError) || usernameState === "checking")}>
              <Save />
              Save changes
            </BusyButton>
            {dirty && (
              <Button variant="quiet" disabled={saving} onClick={discard}>
                Discard
              </Button>
            )}
            <output className="muted type-small">{saved && !dirty ? <span className="sr-only">Your profile is saved.</span> : dirty && !saving ? "Unsaved changes" : null}</output>
          </div>
          <FormError message={error} />
        </div>
      </form>
      <AvatarPickerDialog
        open={choosing}
        onClose={() => setChoosing(false)}
        name={name.trim() || user.email}
        value={face}
        onSave={(choice) => {
          void saveAccountFace(user, choice).catch((reason: unknown) => failed("Your avatar was not saved", reason));
        }}
      />
    </>
  );
}

/* The 2FA routes as TwoFactorDialog's server: one module constant, so the dialog's setup runs once per opening. */
const twoFactorServer: TwoFactorServer = {
  begin: () => beginTwoFactor(),
  confirm: (code) => confirmTwoFactor(code).then((answer) => answer.backupCodes),
};

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
function sessionInfo(row: SessionRow): SessionInfo {
  const device = row.browser && row.os ? `${row.browser} on ${row.os}` : (row.device_name ?? row.browser ?? row.os ?? "Unknown device");
  return {
    id: row.id,
    device,
    place: row.location ?? undefined,
    ip: row.ip_address ?? undefined,
    signedIn: shortDate.format(new Date(row.created_at)),
    method: "an email code",
    when: row.is_current ? "active now" : (
      <>
        active <RelativeTime value={row.last_active} />
      </>
    ),
    current: row.is_current,
  };
}

type SecurityData = { twoFactor: boolean; codesLeft: number; sessions: SessionRow[] };

function SecurityPanel({ email }: { email: string }) {
  const [data, setData] = useState<SecurityData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [revoking, setRevoking] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const load = useCallback(() => {
    setError(null);
    return Promise.all([readSecurity(), listSessions()]).then(
      ([security, sessions]) => setData({ twoFactor: security.two_factor_enabled, codesLeft: security.backup_codes_remaining, sessions }),
      (reason: unknown) => setError(reason),
    );
  }, []);
  useEffect(() => {
    let live = true;
    Promise.all([readSecurity(), listSessions()]).then(
      ([security, sessions]) => live && setData({ twoFactor: security.two_factor_enabled, codesLeft: security.backup_codes_remaining, sessions }),
      (reason: unknown) => live && setError(reason),
    );
    return () => {
      live = false;
    };
  }, []);
  if (!data && error) return <LoadFailure size="panel" what="your security settings" reason={error} onRetry={() => void load()} />;
  if (!data)
    return (
      <div className="flex flex-col gap-6">
        <SectionSkeleton rows={1} label="Loading two-factor authentication" />
        <SectionSkeleton rows={3} label="Loading where you are signed in" />
      </div>
    );

  /* Ends sessions one by one, shown gone at once; any the server refuses come back, with its sentence. */
  const end = async (ids: string[]) => {
    const before = data.sessions;
    setRevoking((current) => [...current, ...ids]);
    const results = await Promise.allSettled(ids.map((id) => endSession(id)));
    const refused = ids.filter((_, index) => results[index].status === "rejected");
    setRevoking((current) => current.filter((id) => !ids.includes(id)));
    setData((current) => (current ? { ...current, sessions: before.filter((row) => !ids.includes(row.id) || refused.includes(row.id)) } : current));
    const first = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (first) failed(refused.length === 1 ? "That session was not ended" : `${refused.length} sessions were not ended`, first.reason);
    else toast({ title: ids.length === 1 ? "Session ended" : `${ids.length} sessions ended`, tone: "success" });
  };
  /* One request ends every other session, including one opened since this list was read; the list is then read again. */
  const endOthers = async () => {
    const others = data.sessions.filter((row) => !row.is_current).map((row) => row.id);
    setRevoking((current) => [...current, ...others]);
    try {
      await endOtherSessions();
      const sessions = await listSessions().catch(() => data.sessions.filter((row) => row.is_current));
      setData((current) => (current ? { ...current, sessions } : current));
      toast({ title: "Every other session was ended", tone: "success" });
    } catch (reason) {
      failed("The other sessions were not ended", reason);
    } finally {
      setRevoking((current) => current.filter((id) => !others.includes(id)));
    }
  };
  const removeAccount = async () => {
    setDeleting(true);
    try {
      await deleteMe();
      clearTokens();
      window.location.assign("/");
    } catch (reason) {
      setDeleting(false);
      failed("Your account was not deleted", reason);
    }
  };
  return (
    <div className="flex flex-col gap-8">
      <SecuritySection
        twoFactor={data.twoFactor}
        onTwoFactorChange={(enabled) => setData((current) => (current ? { ...current, twoFactor: enabled, codesLeft: enabled ? Math.max(current.codesLeft, 8) : 0 } : current))}
        twoFactorDescription="Sign-in also asks for a code from your authenticator app."
        account={email}
        issuer="Axya"
        server={twoFactorServer}
        backupCodesRemaining={data.codesLeft}
        onDisableTwoFactor={async (code) => {
          await disableTwoFactor(code);
          toast({ title: "Two-factor authentication is off", tone: "success" });
        }}
        onRegenerateCodes={async (code) => {
          const { backupCodes } = await regenerateBackupCodes(code);
          setData((current) => (current ? { ...current, codesLeft: backupCodes.length } : current));
          return backupCodes;
        }}
        sessions={data.sessions.map(sessionInfo)}
        revoking={revoking}
        onRevoke={(id) => void end([id])}
        onRevokeOthers={() => void endOthers()}
      />
      <DeleteAccountCard
        pending={deleting}
        description="Deletes your account with its chats, projects, and files, for good."
        deletion={{ title: "Delete your Axya account?", detail: "Your chats, projects, and uploaded files go with it, and you are signed out everywhere.", confirmLabel: "Delete account" }}
        onDelete={() => void removeAccount()}
      />
    </div>
  );
}

function SecuritySectionContent() {
  const { user, loading, error, refresh } = useAccount();
  if (!user && loading) return <SectionSkeleton rows={3} label="Loading your security settings" />;
  if (!user) return <LoadFailure size="panel" what="your security settings" reason={error} onRetry={() => void refresh()} />;
  return <SecurityPanel email={user.email} />;
}

/* Appearance, kept on this device, as one plain group the way the account's Appearance section is: light or dark, the shell's style (lib/axya/ShellStyle.ts, applied before paint on every page), then the controls' corners, motion, and sounds. */
function AxyaAppearance() {
  const { motionPreference, setMotionPreference, radius, setRadius, padding, setPadding, glass, setGlass } = useAppearance();
  const shell = useShellStyle();
  return (
    <SettingGroup plain>
      <SettingRow label="Theme">
        <ThemeModeSwitch label="Theme" />
      </SettingRow>
      <SelectSetting label="Shell" value={shell.variant} onChange={(value) => setShellStyle(normalizeShellVariant(value))} options={shellVariants.map((entry) => ({ value: entry.value, label: entry.label, description: entry.description }))} />
      <SliderSetting label="Corner radius" value={radius} onChange={setRadius} min={0} max={MAX_RADIUS} readout={(value) => `${Math.round(value)}px`} />
      <SliderSetting label="Padding" value={padding} onChange={setPadding} min={0} max={MAX_PADDING} readout={(value) => `${Math.round(value)}px`} />
      <SliderSetting label="Glass" value={glass} onChange={setGlass} min={0} max={100} step={5} readout={(value) => `${Math.round(value)}%`} />
      <SelectSetting
        label="Animations"
        description="System follows this device's reduced motion setting."
        value={motionPreference}
        onChange={(value) => setMotionPreference(normalizeMotion(value))}
        options={[
          { value: "system", label: "System" },
          { value: "full", label: "Full" },
          { value: "reduced", label: "Reduced" },
          { value: "off", label: "Off" },
        ]}
      />
      <SoundsSetting />
    </SettingGroup>
  );
}

/* The account's sections around the product's own: Profile, Appearance, the product's sections, Billing, Security, then the trailing ones. */
export function useProductSettingsSections({ productSections = [], trailingSections = [] }: { productSections?: SettingsSection[]; trailingSections?: SettingsSection[] } = {}): SettingsSection[] {
  return accountSections(productSections, trailingSections);
}

export function accountSections(productSections: SettingsSection[] = [], trailingSections: SettingsSection[] = []): SettingsSection[] {
  return [
    { id: "profile", label: "Profile", icon: <User />, description: "How you appear to the people you work with.", content: <ProfileSection /> },
    { id: "appearance", label: "Appearance", icon: <Palette />, description: "These settings apply to this device only.", content: <AxyaAppearance /> },
    ...productSections,
    { id: "billing", label: "Billing", icon: <CreditCard />, description: "Payments are handled by Stripe.", content: <AxyaBillingSection /> },
    { id: "security", label: "Security", icon: <ShieldCheck />, description: "Sign-in codes are sent to your email.", content: <SecuritySectionContent /> },
    ...trailingSections,
  ];
}

/* The same sections in the profile menu's dialog. `account` and `onAccountChange` are no longer read: the account is the signed-in one. */
export function ProductSettingsDialog({
  open,
  onClose,
  initial,
  productSections = [],
  trailingSections = [],
}: {
  product?: SettingsProduct;
  open: boolean;
  onClose: () => void;
  /* The section to open on; changing it while closed reopens there. */
  initial?: string;
  account?: SettingsAccount;
  onAccountChange?: (patch: Partial<SettingsAccount>) => void;
  onDeleteAccount?: () => void;
  productSections?: SettingsSection[];
  trailingSections?: SettingsSection[];
  children?: ReactNode;
}) {
  const sections = accountSections(productSections, trailingSections);
  const start = initial === "account" ? "profile" : initial;
  return <SettingsDialog key={start ?? "profile"} open={open} onClose={onClose} sections={sections} initial={start} />;
}
