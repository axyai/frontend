"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { ConfirmDialog } from "@razzui/ui/overlays/Confirm";
import { Modal } from "@razzui/ui/overlays/Modal";
import { TwoFactorCodeDialog, TwoFactorDialog, type TwoFactorServer, type TwoFactorSetup } from "@/components/account/TwoFactorDialog";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { SelectSetting, SettingGroup, SettingRow, SettingsLayout, SliderSetting, SwitchSetting, settingRow, type SettingsSection } from "@razzui/ui/account/Settings";
import { cn } from "@razzui/ui/lib/utils";
import { Switch } from "@razzui/ui/inputs/Switch";
import { Badge } from "@razzui/ui/feedback/Badge";
import { ThemePicker } from "@razzui/ui/theme/ThemePicker";
import { ThemeToggle } from "@razzui/ui/theme/ThemeToggle";
import { MAX_PADDING, MAX_RADIUS } from "@razzui/ui/lib/themes";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";
import { normalizeMotion } from "@razzui/ui/lib/motion";
import { useSoundsSetting } from "@razzui/ui/lib/sound/useSound";

/* The settings dialog every product opens from its profile menu: Modal around SettingsLayout, so a product supplies only its sections. The sections below are shared because every product has them and they mean the same thing everywhere: Appearance writes the shared appearance store, Notifications chooses where each kind of event reaches you, Privacy is a group of switches, Security lists two-factor and the places the account is signed in, Connections lists linked accounts. Account details, email changes, and deletion are AccountForm, placed in a section by the host. Anything a product owns (Eigennote's canvas, Thry's reading appearance) stays in that product. */

export function SettingsDialog({
  open,
  onClose,
  sections,
  title = "Settings",
  initial,
}: {
  open: boolean;
  onClose: () => void;
  sections: SettingsSection[];
  title?: string;
  initial?: string;
}) {
  const [current, setCurrent] = useState(initial ?? sections[0]?.id ?? "");
  return (
    <Modal open={open} onClose={onClose} title={title} size="lg" className="h-[min(34rem,85svh)]">
      <SettingsLayout sections={sections} current={current} onChange={setCurrent} />
    </Modal>
  );
}

/* The theme is chosen by sight from the six palettes (ThemePicker), switching through the circular reveal from the chosen tile. Sounds is the one switch for the app's sound cues (@razzui/ui/lib/sound), off by default and disabled where the browser has no WebAudio. `full` adds the light-or-dark toggle (the animated sun and moon, which moves to the palette last used in the other mode) and the corner radius, for a product's settings page. Everything here is kept on this device. */
export function AppearanceSection({ full = false }: { full?: boolean }) {
  const { motionPreference, setMotionPreference, radius, setRadius, padding, setPadding, glass, setGlass, mode } = useAppearance();
  return (
    <SettingGroup plain>
      <SettingRow label="Theme" stacked>
        <ThemePicker label="Theme" />
      </SettingRow>
      {full && (
        <SettingRow label="Light or dark" description={mode === "dark" ? "Dark now. Switch to the light palette you used last." : "Light now. Switch to the dark palette you used last."}>
          <ThemeToggle />
        </SettingRow>
      )}
      {full && <SliderSetting label="Corner radius" description="How round buttons, fields, and cards are." value={radius} onChange={setRadius} min={0} max={MAX_RADIUS} readout={(value) => `${Math.round(value)}px`} />}
      {full && <SliderSetting label="Padding" description="How much room menus, cards, and panels leave around what they hold." value={padding} onChange={setPadding} min={0} max={MAX_PADDING} readout={(value) => `${Math.round(value)}px`} />}
      {full && <SliderSetting label="Glass" description="How much of what lies behind menus and panels shows through them; above 30%, cards and dialogs too." value={glass} onChange={setGlass} min={0} max={100} step={5} readout={(value) => `${Math.round(value)}%`} />}
      <SelectSetting
        label="Animations"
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

/* The Sounds row: the one switch for the app's sound cues, bound to @razzui/ui/lib/sound's preference, so every place that offers it (Appearance, the Sound cues entry) is the same row. */
export function SoundsSetting() {
  const sounds = useSoundsSetting();
  const id = useId();
  const hint = `${id}-hint`;
  return (
    <SettingRow label="Sounds" description={<span id={hint}>{sounds.supported ? "Short cues when a message arrives, work finishes, or something fails." : "Not supported in this browser."}</span>} htmlFor={id}>
      <Switch id={id} aria-describedby={hint} checked={sounds.supported && sounds.enabled} onCheckedChange={sounds.setEnabled} disabled={!sounds.supported} />
    </SettingRow>
  );
}

/* What a sign-in records and an account can show: the browser and system, the approximate place and the IP address the request came from, when this session started and how, and when it was last active. */
export type SessionInfo = { id: string; device: string; place?: string; ip?: string; signedIn: ReactNode; method?: string; when: ReactNode; current?: boolean };

export type NotificationDelivery = "all" | "app" | "email" | "off";
export type NotificationEvent = { id: string; label: string; description?: string; delivery: NotificationDelivery };
export type NotificationGroup = { id: string; title: string; events: NotificationEvent[] };
const deliveries = [
  { value: "all", label: "App and email" },
  { value: "app", label: "In app" },
  { value: "email", label: "Email" },
  { value: "off", label: "Off" },
];

/* One row per kind of event, each with where it reaches you. A quiet-hours switch pauses everything but security. */
export function NotificationsSection({
  groups,
  onChange,
  paused,
  onPausedChange,
}: {
  groups: NotificationGroup[];
  onChange: (eventId: string, delivery: NotificationDelivery) => void;
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <SettingGroup>
        <SwitchSetting label="Pause notifications" description="Nothing reaches you except security alerts." checked={paused} onChange={onPausedChange} />
      </SettingGroup>
      {groups.map((group) => (
        <SettingGroup key={group.id} title={group.title}>
          {group.events.map((event) => (
            <SelectSetting
              key={event.id}
              label={event.label}
              description={event.description}
              value={event.delivery}
              onChange={(value) => onChange(event.id, value as NotificationDelivery)}
              options={deliveries}
            />
          ))}
        </SettingGroup>
      ))}
    </div>
  );
}

export type PrivacyOption = { id: string; label: string; description?: string; checked: boolean };

export function PrivacySection({ options, onChange }: { options: PrivacyOption[]; onChange: (id: string, checked: boolean) => void }) {
  return (
    <SettingGroup plain>
      {options.map((option) => (
        <SwitchSetting key={option.id} label={option.label} description={option.description} checked={option.checked} onChange={(checked) => onChange(option.id, checked)} />
      ))}
    </SettingGroup>
  );
}

/* Two-factor authentication is real: turning it on runs TwoFactorDialog (a secret, a QR code, a code that has to verify, recovery codes) and only then reports `true`; turning it off asks first. `account` and `issuer` are what the authenticator app labels the entry with. With `server` (Axya), the secret and the check are the server's, turning it off and making new recovery codes each ask for a current code (TwoFactorCodeDialog) and go through `onDisableTwoFactor` and `onRegenerateCodes`, and the recovery codes left are counted. Each other session ends at once through `onRevoke`; ending all of them asks first and goes through `onRevokeOthers`; `revoking` keeps a row's button busy while its session ends. */
export function SecuritySection({
  twoFactor,
  onTwoFactorChange,
  sessions,
  onRevoke,
  onTwoFactorSetup,
  account = "you@example.org",
  issuer = "Account",
  server,
  backupCodesRemaining,
  onDisableTwoFactor,
  onRegenerateCodes,
  onRevokeOthers,
  revoking = [],
  footnote,
  twoFactorDescription,
  signInDescription,
}: {
  twoFactor: boolean;
  onTwoFactorChange: (enabled: boolean) => void;
  sessions: SessionInfo[];
  onRevoke: (id: string) => void;
  /* Called with the secret and recovery codes once a setup is verified, so the host can store them. */
  onTwoFactorSetup?: (setup: TwoFactorSetup) => void;
  account?: string;
  issuer?: string;
  server?: TwoFactorServer;
  backupCodesRemaining?: number;
  onDisableTwoFactor?: (code: string) => Promise<void>;
  onRegenerateCodes?: (code: string) => Promise<string[]>;
  onRevokeOthers?: () => void;
  revoking?: string[];
  /* A line under the two-factor switch, for what the host must say about it. */
  footnote?: ReactNode;
  /* Replaces the switch's description, for a host whose sign-in works differently. */
  twoFactorDescription?: string;
  /* A line under the Sign-in heading: how signing in works for this product. */
  signInDescription?: string;
}) {
  const [setup, setSetup] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [confirmOthers, setConfirmOthers] = useState(false);
  const others = sessions.filter((session) => !session.current);
  const coded = Boolean(server && onDisableTwoFactor);
  return (
    <div className="flex flex-col gap-8">
      <SettingGroup title="Sign-in" description={signInDescription}>
        <SwitchSetting
          label="Two-factor authentication"
          description={twoFactorDescription ?? (twoFactor ? "A code from your authenticator app is asked for when you sign in." : "Ask for a code from an authenticator app when signing in.")}
          checked={twoFactor}
          onChange={(next) => (next ? setSetup(true) : setConfirmOff(true))}
        />
        {twoFactor && onRegenerateCodes && (
          <SettingRow label="Recovery codes" description={backupCodesRemaining === undefined ? "One-use codes for when your authenticator is not at hand." : `${backupCodesRemaining === 0 ? "None" : backupCodesRemaining} left. Each works once.`}>
            <Button variant="quiet" onClick={() => setRegenerating(true)}>
              Make new codes
            </Button>
          </SettingRow>
        )}
      </SettingGroup>
      {footnote && <p className="muted -mt-4 px-3 type-tiny">{footnote}</p>}
      <SettingGroup title="Where you're signed in">
        {sessions.map((session) => {
          const where = [session.place, session.ip].filter(Boolean).join(", ");
          return (
            <SettingRow
              key={session.id}
              label={session.device}
              description={
                <>
                  {where && <span className="block">{where}</span>}
                  <span className="block">
                    Signed in {session.signedIn}
                    {session.method ? ` with ${session.method}` : ""}, {session.when}
                  </span>
                </>
              }
            >
              {session.current ? (
                <Badge tone="success">This device</Badge>
              ) : (
                <BusyButton variant="quiet" state={revoking.includes(session.id) ? "busy" : "idle"} busyLabel="Ending" onClick={() => onRevoke(session.id)}>
                  {server ? "End session" : "Sign out"}
                </BusyButton>
              )}
            </SettingRow>
          );
        })}
        {sessions.length === 0 && <p className={cn("muted px-3 py-2.5 type-small", settingRow)}>No sign-ins recorded.</p>}
        {sessions.length > 0 && others.length === 0 && <p className={cn("muted px-3 py-2.5 type-small", settingRow)}>Only this device is signed in.</p>}
        {others.length > 1 && (
          <SettingRow label="Other devices" description={`${others.length} other sessions are signed in.`}>
            <Button variant="quiet" tone="failure" onClick={() => (onRevokeOthers ? setConfirmOthers(true) : others.forEach((session) => onRevoke(session.id)))}>
              {onRevokeOthers ? "End all others" : "Sign out of all"}
            </Button>
          </SettingRow>
        )}
      </SettingGroup>
      <TwoFactorDialog
        open={setup}
        onClose={() => setSetup(false)}
        onEnabled={(made) => {
          onTwoFactorChange(true);
          onTwoFactorSetup?.(made);
        }}
        account={account}
        issuer={issuer}
        server={server}
      />
      {coded ? (
        <TwoFactorCodeDialog
          open={confirmOff}
          onClose={() => setConfirmOff(false)}
          title="Turn off two-factor authentication?"
          description="Enter a code from your authenticator app to turn it off. Signing in will only need the code sent to your email."
          confirmLabel="Turn off"
          busyLabel="Turning off"
          destructive
          action={async (code) => {
            await onDisableTwoFactor?.(code);
            onTwoFactorChange(false);
          }}
        />
      ) : (
        <ConfirmDialog
          open={confirmOff}
          onClose={() => setConfirmOff(false)}
          onConfirm={() => onTwoFactorChange(false)}
          title="Turn off two-factor authentication?"
          description="Signing in will only need the code sent to your email."
          confirmLabel="Turn off"
          destructive
        />
      )}
      {onRegenerateCodes && (
        <TwoFactorCodeDialog
          open={regenerating}
          onClose={() => setRegenerating(false)}
          title="Make new recovery codes?"
          description="Enter a code from your authenticator app. The codes you have now stop working."
          confirmLabel="Make new codes"
          busyLabel="Making codes"
          action={onRegenerateCodes}
        />
      )}
      {onRevokeOthers && (
        <ConfirmDialog
          open={confirmOthers}
          onClose={() => setConfirmOthers(false)}
          onConfirm={onRevokeOthers}
          title={`End ${others.length} other sessions?`}
          description="Those devices are signed out and need an email code to sign in again. This device stays signed in."
          confirmLabel="End all others"
          destructive
        />
      )}
    </div>
  );
}

export type LinkedAccount = { id: string; name: string; detail?: string; icon?: ReactNode; connected: boolean };

export function ConnectionsSection({ accounts, onConnect, onDisconnect }: { accounts: LinkedAccount[]; onConnect: (id: string) => void; onDisconnect: (id: string) => void }) {
  return (
    <SettingGroup plain>
      {accounts.map((account) => (
        <SettingRow
          key={account.id}
          label={<span className="flex items-center gap-2 [&>svg]:size-4">{account.icon}{account.name}</span>}
          description={account.connected ? account.detail : "Not connected"}
        >
          {account.connected ? (
            <Button variant="quiet" onClick={() => onDisconnect(account.id)}>
              Disconnect
            </Button>
          ) : (
            <Button onClick={() => onConnect(account.id)}>Connect</Button>
          )}
        </SettingRow>
      ))}
    </SettingGroup>
  );
}
