"use client";

import { useEffect, useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Checkbox } from "@razzui/ui/inputs/Checkbox";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import { Switch } from "@razzui/ui/inputs/Switch";
import { TimePicker } from "@razzui/ui/pickers/TimePicker";
import { TimeZoneSelect } from "@razzui/ui/pickers/TimeZoneSelect";
import { Skeleton } from "@/components/feedback/EmptyState";
import { LoadFailure } from "@/components/feedback/LoadFailure";
import { toast } from "@razzui/ui/feedback/Toast";
import { SettingGroup, SettingRow, settingRow } from "@razzui/ui/account/Settings";
import { cn } from "@razzui/ui/lib/utils";
import { SectionSkeleton } from "@/components/products/ProductSettings";
import { errorMessage } from "@/lib/api/http";
import { changeNotificationSettings, readNotificationSettings, setMute, type Channel, type Digest, type NotificationSettings, type SettingsChange } from "@/lib/api/notifications";
import { syncMutes } from "@/lib/axya/Notifications";
import { disablePush, enablePush, pushState, pushSupported, type PushState } from "@/lib/axya/push";
import { entryHref } from "@/lib/navigation";
import type { TimeValue } from "@razzui/ui/lib/date";

/* Settings, Notifications: for each kind of notification, whether it shows in the app, comes by email, and is pushed to devices that allow it; how email arrives (at once, every hour, or once a day); a quiet window in the person's time zone when nothing is pushed and mail waits; push on this device, asked of the browser only when the person presses the control; and the chats and projects they muted. Security notices cannot be turned off, and the page says so. Every change is saved at once and put back with the server's sentence when it is refused. */

const CHANNELS: { id: Channel; label: string; name: string }[] = [
  { id: "in_app", label: "App", name: "in the app" },
  { id: "email", label: "Email", name: "by email" },
  { id: "push", label: "Push", name: "pushed" },
];

/* The three channel columns: one width for the header and every row, so each checkbox sits under its name. */
const column = "flex w-14 shrink-0 justify-center";

const DIGESTS: { value: Digest; label: string }[] = [
  { value: "now", label: "At once" },
  { value: "hourly", label: "Every hour" },
  { value: "daily", label: "Once a day" },
];

const DIGEST_TEXT: Record<Digest, string> = {
  now: "A couple of minutes after it happens unless you read it in the app first; a busy chat mails at most once an hour.",
  hourly: "One mail on the hour with what happened in it.",
  daily: "One mail at eight in the morning, your time.",
};

const toTime = (minutes: number): TimeValue => ({ hour: Math.floor(minutes / 60), minute: minutes % 60 });
const toMinutes = (time: TimeValue) => time.hour * 60 + time.minute;
const deviceZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

const failed = (title: string, reason: unknown) => toast({ title, description: errorMessage(reason), tone: "failure" });

function PushRow({ settings, onDevices }: { settings: NotificationSettings; onDevices: (devices: number) => void }) {
  const [state, setState] = useState<PushState | "checking">("checking");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    pushState().then(
      (next) => live && setState(next),
      () => live && setState("off"),
    );
    return () => {
      live = false;
    };
  }, []);
  const key = settings.push.public_key;
  const press = async () => {
    setBusy(true);
    try {
      const next = state === "on" ? await disablePush() : await enablePush(key!);
      setState(next);
      if (next === "on") toast({ title: "Push is on for this device", tone: "success" });
      if (next === "denied") toast({ title: "The browser blocked notifications", description: "Allow notifications for this site in the browser's site settings, then press Turn on again.", tone: "warning" });
      onDevices(Math.max(0, settings.push.devices + (next === "on" && state !== "on" ? 1 : next !== "on" && state === "on" ? -1 : 0)));
    } catch (reason) {
      failed(state === "on" ? "Could not turn push off" : "Could not turn push on", reason);
    } finally {
      setBusy(false);
    }
  };
  const others = Math.max(0, settings.push.devices - (state === "on" ? 1 : 0));
  const devices = others ? ` ${others} other ${others === 1 ? "device receives" : "devices receive"} them.` : "";
  const description = !settings.push.available
    ? "Push is not set up on this server."
    : !pushSupported() || state === "unsupported"
      ? `This browser cannot receive push messages.${devices}`
      : state === "denied"
        ? `The browser blocks notifications from Axya. Allow them in the browser's site settings to turn push on.${devices}`
        : state === "on"
          ? `On for each kind set to Push above.${devices}`
          : `The browser asks first, when you press Turn on.${devices}`;
  return (
    <SettingRow label="Push on this device" description={description}>
      {state === "checking" ? (
        <Skeleton className="h-8 w-24" />
      ) : (
        <BusyButton variant={state === "on" ? "quiet" : "raised"} state={busy ? "busy" : "idle"} busyLabel={state === "on" ? "Turning off" : "Turning on"} disabled={!settings.push.available || !key || state === "unsupported" || state === "denied"} onClick={() => void press()}>
          {state === "on" ? "Turn off" : "Turn on"}
        </BusyButton>
      )}
    </SettingRow>
  );
}

export function NotificationSettingsSection() {
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    readNotificationSettings().then(
      (next) => {
        if (!live) return;
        setError(null);
        setSettings(next);
        syncMutes(next.mutes);
      },
      (reason) => live && setError(errorMessage(reason, "Notification settings could not be read.")),
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  const load = () => {
    setError(null);
    setAttempt((count) => count + 1);
  };

  /* Shows the change at once and sends it; the server's answer replaces the page's copy, or the old copy comes back with its sentence. */
  const save = (change: SettingsChange, local: (current: NotificationSettings) => NotificationSettings, title: string) => {
    if (!settings) return;
    const before = settings;
    setSettings(local(settings));
    changeNotificationSettings(change).then(setSettings, (reason) => {
      setSettings(before);
      failed(title, reason);
    });
  };

  /* The same failure panel as every other settings section, with the server's sentence and Retry. */
  if (error) return <LoadFailure size="panel" what="your notification settings" reason={new Error(error)} onRetry={load} />;
  if (!settings)
    return (
      <div className="flex flex-col gap-8" aria-busy="true">
        <SectionSkeleton rows={6} label="Loading where each kind goes" />
        <SectionSkeleton rows={2} label="Loading email and quiet hours" />
      </div>
    );

  const setChannel = (category: NotificationSettings["categories"][number], channel: Channel, on: boolean) =>
    save(
      { channels: { [category.id]: { [channel]: on } } },
      (current) => ({ ...current, categories: current.categories.map((entry) => (entry.id === category.id ? { ...entry, channels: { ...entry.channels, [channel]: on } } : entry)) }),
      `Could not change ${category.label.toLowerCase()}`,
    );
  const quietOn = settings.quiet !== null;
  const unmute = (mute: NotificationSettings["mutes"][number]) => {
    const before = settings;
    setSettings({ ...settings, mutes: settings.mutes.filter((entry) => entry !== mute) });
    syncMutes(settings.mutes.filter((entry) => entry !== mute));
    setMute(mute.type, mute.id, false).catch((reason) => {
      setSettings(before);
      syncMutes(before.mutes);
      failed("Could not unmute it", reason);
    });
  };

  return (
    <div className="flex flex-col gap-8">
      <SettingGroup title="Where each kind goes">
        <div className={cn("flex items-center justify-between gap-3 px-3 py-2", settingRow)} aria-hidden="true">
          <span className="muted type-tiny font-medium">Kind</span>
          <span className="flex items-center">
            {CHANNELS.map((channel) => (
              <span key={channel.id} className={cn(column, "muted type-tiny font-medium")}>
                {channel.label}
              </span>
            ))}
          </span>
        </div>
        {settings.categories.map((category) => (
          <SettingRow
            key={category.id}
            label={category.label}
            description={category.locked ? `${category.description} Always on.` : category.description}
          >
            <div className="flex items-center" role="group" aria-label={`Where ${category.label.toLowerCase()} go`}>
              {CHANNELS.map((channel) => (
                <span key={channel.id} className={column}>
                  <Checkbox
                    aria-label={`${category.label} ${channel.name}`}
                    checked={category.channels[channel.id]}
                    disabled={category.locked || (channel.id === "email" && !settings.email_allowed)}
                    onCheckedChange={(on) => setChannel(category, channel.id, on === true)}
                  />
                </span>
              ))}
            </div>
          </SettingRow>
        ))}
      </SettingGroup>

      <SettingGroup title="Email">
        <SettingRow label="How mail arrives" description={settings.email_allowed ? DIGEST_TEXT[settings.digest] : "Mail is turned off for your whole account, so only security notices are mailed."} stacked>
          <Segmented
            label="How mail arrives"
            options={DIGESTS}
            value={settings.digest}
            onChange={(digest) => save({ digest }, (current) => ({ ...current, digest }), "Could not change how mail arrives")}
            className="self-start"
          />
        </SettingRow>
      </SettingGroup>

      <SettingGroup title="Quiet hours" description="Nothing is pushed and mail waits; the app still collects everything.">
        <SettingRow label="Keep quiet every day" description={quietOn ? `From ${String(settings.quiet!.start / 60 | 0).padStart(2, "0")}:${String(settings.quiet!.start % 60).padStart(2, "0")} to ${String(settings.quiet!.end / 60 | 0).padStart(2, "0")}:${String(settings.quiet!.end % 60).padStart(2, "0")}, ${settings.time_zone.replace(/_/g, " ")} time.` : undefined}>
          <Switch
            aria-label="Keep quiet every day"
            checked={quietOn}
            onCheckedChange={(on) => {
              const zone = settings.time_zone === "UTC" ? deviceZone() : settings.time_zone;
              save(
                on ? { quiet_start: 22 * 60, quiet_end: 7 * 60, time_zone: zone } : { quiet_start: null, quiet_end: null },
                (current) => ({ ...current, quiet: on ? { start: 22 * 60, end: 7 * 60 } : null, time_zone: on ? zone : current.time_zone }),
                "Could not change quiet hours",
              );
            }}
          />
        </SettingRow>
        {quietOn && (
          <>
            <SettingRow label="From and until">
              <div className="flex flex-wrap items-center gap-2">
                <TimePicker
                  aria-label="Quiet from"
                  value={toTime(settings.quiet!.start)}
                  minuteStep={15}
                  onChange={(time) => {
                    if (!time || toMinutes(time) === settings.quiet!.end) return;
                    const start = toMinutes(time);
                    save({ quiet_start: start, quiet_end: settings.quiet!.end }, (current) => ({ ...current, quiet: { start, end: current.quiet!.end } }), "Could not change quiet hours");
                  }}
                />
                <span className="muted type-small">until</span>
                <TimePicker
                  aria-label="Quiet until"
                  value={toTime(settings.quiet!.end)}
                  minuteStep={15}
                  onChange={(time) => {
                    if (!time || toMinutes(time) === settings.quiet!.start) return;
                    const end = toMinutes(time);
                    save({ quiet_start: settings.quiet!.start, quiet_end: end }, (current) => ({ ...current, quiet: { start: current.quiet!.start, end } }), "Could not change quiet hours");
                  }}
                />
              </div>
            </SettingRow>
            <SettingRow label="Time zone" description="Quiet hours and the daily mail follow this zone." stacked>
              <TimeZoneSelect
                aria-label="Time zone"
                value={settings.time_zone}
                suggested={[deviceZone()]}
                onChange={(zone) => {
                  if (!zone) return;
                  save({ time_zone: zone }, (current) => ({ ...current, time_zone: zone }), "Could not change the time zone");
                }}
                className="max-w-sm"
              />
            </SettingRow>
          </>
        )}
      </SettingGroup>

      <SettingGroup title="Devices">
        <PushRow settings={settings} onDevices={(devices) => setSettings((current) => (current ? { ...current, push: { ...current.push, devices } } : current))} />
      </SettingGroup>

      <SettingGroup title="Muted" description="Mute a chat or project from its menu.">
        {settings.mutes.length === 0 ? (
          <p className="muted m-0 px-3 py-3 type-small">Nothing is muted.</p>
        ) : (
          settings.mutes.map((mute) => (
            <SettingRow
              key={`${mute.type}:${mute.id}`}
              label={<span className="truncate">{mute.title || (mute.type === "chat" ? "A chat" : "A project")}</span>}
              description={`${mute.type === "chat" ? "Chat" : "Project"}${mute.in_trash ? ", in the trash" : ""}.`}
            >
              <div className="flex items-center gap-2">
                {!mute.in_trash && (
                  <Button variant="quiet" onClick={() => window.location.assign(mute.type === "chat" ? entryHref("axya-chat", mute.id) : entryHref("axya-project", mute.id))}>
                    Open
                  </Button>
                )}
                <Button onClick={() => unmute(mute)}>Unmute</Button>
              </div>
            </SettingRow>
          ))
        )}
      </SettingGroup>
    </div>
  );
}
