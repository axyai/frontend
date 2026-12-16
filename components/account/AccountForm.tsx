"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AtSign, CircleAlert, Mail, Save, User } from "@razzui/ui/icons";
import { OtpInput } from "@razzui/ui/auth/OtpInput";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Avatar } from "@razzui/ui/people/Avatar";
import { AvatarPickerDialog, avatarFromChoice, type AvatarChoice } from "@razzui/ui/people/AvatarPicker";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Clamp } from "@razzui/ui/foundations/Clamp";
import { DeleteForeverDialog } from "@razzui/ui/overlays/Confirm";
import { Field, fieldErrorSlot, fieldError } from "@razzui/ui/inputs/Field";
import { Input } from "@razzui/ui/inputs/Input";
import { InputGroup } from "@razzui/ui/inputs/InputGroup";
import { Textarea } from "@razzui/ui/inputs/Textarea";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { cn } from "@razzui/ui/lib/utils";

/* The danger zone's card and its text, which the project page has too. */
export const dangerCard = "border border-[color-mix(in_oklch,var(--danger)_40%,var(--line))] rounded-(--radius-surface) bg-[color-mix(in_oklch,var(--danger)_8%,var(--card))]";
export const dangerText = "text-danger";

/* Changing the sign-in address is the sign-in flow pointed at a new address: type it, receive a six-digit code there, enter it. Nothing changes until the code is accepted. `verify` defaults to accepting any six digits, like the sample auth; the host supplies the real check and receives the new address. */
export function ChangeEmailDialog({
  open,
  onClose,
  current,
  onChanged,
  send,
  verify = async (_email: string, code: string) => {
    if (!/^\d{6}$/.test(code)) throw new Error("That code is not six digits.");
  },
}: {
  open: boolean;
  onClose: () => void;
  current: string;
  /* May return a promise: the dialog stays at the code step until it settles, and a rejection shows its message there (an address that belongs to another account). */
  onChanged: (email: string) => void | Promise<void>;
  verify?: (email: string, code: string) => Promise<void>;
  /* Sends the code to the new address; the dialog moves to the code step once it settles, and a rejection shows its message on the address (taken by another account, too many codes). Without it the dialog moves on at once, like the sample auth. */
  send?: (email: string) => Promise<void>;
}) {
  const [step, setStep] = useState<"address" | "code" | "done">("address");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.trim().toLowerCase() !== current.toLowerCase();
  const close = () => {
    setStep("address");
    setEmail("");
    setCode("");
    setError("");
    setSendError("");
    onClose();
  };
  /* One check at a time: the code completing and a press of Confirm never verify twice. */
  const check = async (value: string) => {
    if (checking) return;
    setChecking(true);
    try {
      await verify(email.trim(), value);
      await onChanged(email.trim());
      setStep("done");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That code did not match.");
    } finally {
      setChecking(false);
    }
  };
  const formId = useId();
  const description =
    step === "address" ? (
      current ? (
        <>
          You sign in with <strong className="font-medium">{current}</strong>. We will send a code to the new address to confirm it is yours.
        </>
      ) : (
        <>Add an address to sign in with. We will send a code to it to confirm it is yours.</>
      )
    ) : step === "code" ? (
      <>
        Enter the six-digit code sent to <strong className="font-medium">{email.trim()}</strong>.
      </>
    ) : (
      <>
        You now sign in with <strong className="font-medium">{email.trim()}</strong>.
      </>
    );
  const footer =
    step === "address" ? (
      <>
        <Button variant="quiet" onClick={close}>
          Cancel
        </Button>
        <BusyButton type="submit" form={formId} state={sending ? "busy" : "idle"} busyLabel="Sending" disabled={!valid && !sending}>
          Send code
        </BusyButton>
      </>
    ) : step === "code" ? (
      <>
        <Button variant="quiet" onClick={() => setStep("address")}>
          Use another address
        </Button>
        <BusyButton state={checking ? "busy" : "idle"} busyLabel="Checking" disabled={code.length !== 6 && !checking} onClick={() => check(code)}>
          Confirm
        </BusyButton>
      </>
    ) : (
      <Button onClick={close}>Done</Button>
    );
  return (
    <Dialog open={open} onClose={close} title={step === "done" ? (current ? "Email changed" : "Email added") : current ? "Change email" : "Add email"} description={description} size="sm" dismissible={step === "done"} footer={footer}>
      {step === "address" && (
        <form
          id={formId}
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!valid || sending) return;
            if (!send) return setStep("code");
            setSending(true);
            setSendError("");
            send(email.trim())
              .then(() => setStep("code"))
              .catch((reason: unknown) => setSendError(reason instanceof Error ? reason.message : "The code could not be sent."))
              .finally(() => setSending(false));
          }}
        >
          <Field label="New email" error={sendError || undefined}>
            {(control) => (
              <Input
                {...control}
                type="email"
                autoFocus
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setSendError("");
                }}
              />
            )}
          </Field>
        </form>
      )}
      {step === "code" && (
        <div className="flex flex-col gap-3" aria-busy={checking || undefined}>
          {/* As the sign-in flow says it: a wrong code is the field's error, announced the moment it is known, and typing clears it. */}
          <Field label="Six-digit code" error={error || undefined}>
            {(control, state) => (
              <OtpInput
                id={control.id}
                aria-describedby={control["aria-describedby"]}
                value={code}
                autoFocus
                label="Six-digit code"
                invalid={state.invalid}
                onChange={(value) => {
                  setCode(value);
                  setError("");
                }}
                onComplete={check}
              />
            )}
          </Field>
        </div>
      )}
    </Dialog>
  );
}

/* A save that did not go through, in Field's error line (glyph, danger tone), announced once as it appears. */
export function FormError({ message }: { message: string }) {
  return (
    <div className={fieldErrorSlot} aria-live="polite">
      {message ? (
        <p key={message} className={cn("flex items-start gap-1.5 type-tiny", fieldError)}>
          <CircleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          <span className="min-w-0">{message}</span>
        </p>
      ) : null}
    </div>
  );
}

/* Eigennote's profile page as a generic account form: a large avatar (generated from the name, or the face chosen through Change avatar, which opens AvatarPickerDialog) with the name and address, a Name field, an Email field (with a code-confirmed Change when the host allows it), Save changes, and the danger zone as a tinted card whose Delete account goes through DeleteForeverDialog like every permanent deletion. No helper lines restate the labels. Saving is announced to assistive technology; the host owns the account record. */
/* The fields beyond the name that a host may let the person edit: a username and a bio. */
export type AccountExtras = { username?: string; bio?: string };

export function AccountForm({
  name,
  email,
  username,
  bio,
  onSave,
  onDelete,
  savedMessage = "Profile updated successfully",
  dangerDescription = "Permanently delete your account and all associated data. This action cannot be undone.",
  deletion,
  onChangeEmail,
  avatar: suppliedAvatar,
  onAvatarChange,
  children,
}: {
  name: string;
  email: string;
  /* The account's face. When given, the host owns it and receives each saved choice; otherwise the form keeps the choice itself (local, gone when the form unmounts) and frees a photo it replaces. `onAvatarChange` may return a promise, and a rejection says the avatar was not saved. */
  avatar?: AvatarChoice;
  onAvatarChange?: (choice: AvatarChoice) => void | Promise<void>;
  /* Given, the form shows a Username field (with its handle) and a Bio field, and hands both to `onSave`. */
  username?: string;
  bio?: string | null;
  /* May return a promise: the saved notice waits for it, and a rejection shows its message under Save. */
  onSave: (name: string, extras: AccountExtras) => void | Promise<void>;
  /* Given, the form ends with the danger zone; a host that keeps deletion elsewhere (Axya's Security) leaves it out. */
  onDelete?: () => void;
  savedMessage?: string;
  dangerDescription?: string;
  /* Copy for the confirmation: what the dialog is titled, what it warns, and the red button's label. */
  deletion?: { title: string; detail: string; confirmLabel: string };
  /* When supplied, the email field gets a Change button that runs ChangeEmailDialog and hands the confirmed address back; a returned promise that rejects keeps the dialog at its code step with the message. */
  onChangeEmail?: (email: string) => void | Promise<void>;
  /* Extra fields between Email and Save. */
  children?: ReactNode;
}) {
  const id = useId();
  const [draft, setDraft] = useState(name);
  const [handle, setHandle] = useState(username ?? "");
  const [about, setAbout] = useState(bio ?? "");
  /* New values from the host (the account read from the server) replace the drafts. */
  const [seen, setSeen] = useState({ name, username, bio });
  if (seen.name !== name || seen.username !== username || seen.bio !== bio) {
    setSeen({ name, username, bio });
    setDraft(name);
    setHandle(username ?? "");
    setAbout(bio ?? "");
  }
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [avatarError, setAvatarError] = useState("");
  /* The saved notice clears itself; a second save restarts the wait, and nothing is left running once the form is gone. */
  const noticeTimer = useRef<number | undefined>(undefined);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      window.clearTimeout(noticeTimer.current);
    };
  }, []);
  const showSaved = () => {
    if (gone.current) return;
    setNotice(savedMessage);
    setSaved(true);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => {
      setNotice("");
      setSaved(false);
    }, 2000);
  };
  const save = async () => {
    if (saving) return;
    setSaveError("");
    window.clearTimeout(noticeTimer.current);
    setNotice("");
    setSaved(false);
    const extras: AccountExtras = {};
    if (username !== undefined) extras.username = handle.trim();
    if (bio !== undefined) extras.bio = about.trim();
    const result: unknown = onSave(draft.trim(), extras);
    if (!(result instanceof Promise)) {
      showSaved();
      return;
    }
    setSaving(true);
    try {
      await result;
      showSaved();
    } catch (reason) {
      if (!gone.current) setSaveError(reason instanceof Error && reason.message ? reason.message : "Could not save. Try again.");
    } finally {
      if (!gone.current) setSaving(false);
    }
  };
  const [changingEmail, setChangingEmail] = useState(false);
  const [choosingAvatar, setChoosingAvatar] = useState(false);
  const [ownAvatar, setOwnAvatar] = useState<AvatarChoice>({ style: "gradient" });
  const avatar = suppliedAvatar ?? ownAvatar;
  /* A photo the form keeps for itself is freed when the form goes away; a host-owned one is the host's to free. */
  const ownPhoto = useRef<string | undefined>(undefined);
  useEffect(() => () => {
    if (ownPhoto.current) URL.revokeObjectURL(ownPhoto.current);
  }, []);
  const saveAvatar = (choice: AvatarChoice) => {
    if (!suppliedAvatar) {
      if (ownAvatar.src && ownAvatar.src !== choice.src) URL.revokeObjectURL(ownAvatar.src);
      ownPhoto.current = choice.src;
      setOwnAvatar(choice);
    }
    setAvatarError("");
    const result: unknown = onAvatarChange?.(choice);
    if (result instanceof Promise)
      result.catch(() => {
        if (!gone.current) setAvatarError("Could not save the avatar. Try again.");
      });
  };
  const displayName = name.trim() || "No name set";
  const faceName = name.trim() || email;
  return (
    <>
      <form
        className="flex flex-col gap-6"
        aria-busy={saving || undefined}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="flex items-center gap-5">
          <Avatar
            name={faceName}
            {...avatarFromChoice(avatar)}
            size="lg"
            className="size-20 type-lead"
          />
          <div className="flex min-w-0 flex-col gap-1">
            <Clamp className="type-large font-semibold">{displayName}</Clamp>
            <Clamp className="muted type-small">{email}</Clamp>
            <Button variant="quiet" className="mt-1 h-8 self-start" onClick={() => setChoosingAvatar(true)}>
              Change avatar
            </Button>
            <FormError message={avatarError} />
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <Field
            label={
              <span className="inline-flex items-center gap-2">
                <User className="muted size-4" aria-hidden="true" />
                {username !== undefined ? "Full name" : "Name"}
              </span>
            }
          >
            {(control) => <Input {...control} autoComplete="name" placeholder="Your display name" maxLength={100} value={draft} onChange={(event) => setDraft(event.target.value)} />}
          </Field>
          {username !== undefined && (
            <Field
              label={
                <span className="inline-flex items-center gap-2">
                  <AtSign className="muted size-4" aria-hidden="true" />
                  Username
                </span>
              }
              description="Letters, numbers, underscores, and hyphens."
            >
              {(control) => (
                <InputGroup
                  {...control}
                  start={<span className="text-muted-foreground">@</span>}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={50}
                  value={handle}
                  onChange={(event) => setHandle(event.target.value.replace(/[^A-Za-z0-9_-]/g, ""))}
                />
              )}
            </Field>
          )}
          <Field
            label={
              <span className="inline-flex items-center gap-2">
                <Mail className="muted size-4" aria-hidden="true" />
                Email
              </span>
            }
          >
            {(control) => (
              <div className="flex items-center gap-2">
                <Input {...control} value={email} readOnly disabled className="min-w-0 flex-1" />
                {onChangeEmail && (
                  <Button type="button" onClick={() => setChangingEmail(true)}>
                    Change
                  </Button>
                )}
              </div>
            )}
          </Field>
          {bio !== undefined && (
            <Field label="Bio" optional description="A line or two about your research, shown to the people you work with.">
              {(control) => <Textarea {...control} minRows={3} maxRows={8} maxLength={1000} showCount value={about} onChange={(event) => setAbout(event.target.value)} />}
            </Field>
          )}
          {children}
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-3">
            <BusyButton type="submit" state={saving ? "busy" : saved ? "success" : "idle"} busyLabel="Saving" successLabel="Saved" className="self-start">
              <Save />
              Save changes
            </BusyButton>
            <output role="status" className="sr-only">
              {notice}
            </output>
          </div>
          <FormError message={saveError} />
        </div>
        {onDelete && deletion && <DeleteAccountCard description={dangerDescription} deletion={deletion} onDelete={onDelete} />}
      </form>
      <AvatarPickerDialog open={choosingAvatar} onClose={() => setChoosingAvatar(false)} name={faceName} value={avatar} onSave={saveAvatar} />
      {onChangeEmail && (
        <ChangeEmailDialog open={changingEmail} onClose={() => setChangingEmail(false)} current={email} onChanged={onChangeEmail} />
      )}
    </>
  );
}

/* The danger zone: a tinted card whose Delete account goes through DeleteForeverDialog (the phrase must be typed) like every permanent deletion. `onDelete` may return a promise; the button stays busy until it settles. */
export function DeleteAccountCard({
  description = "Permanently delete your account and all associated data. This action cannot be undone.",
  deletion,
  onDelete,
  pending = false,
}: {
  description?: string;
  deletion: { title: string; detail: string; confirmLabel: string };
  onDelete: () => void;
  pending?: boolean;
}) {
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  return (
    <section className={cn("flex flex-wrap items-center justify-between gap-4 p-4", dangerCard)} aria-labelledby={`${id}-danger`}>
      <div className="flex min-w-0 flex-1 basis-60 flex-col gap-1">
        <h2 id={`${id}-danger`} className={cn("type-large font-semibold", dangerText)}>
          Danger zone
        </h2>
        <p className="muted type-small">{description}</p>
      </div>
      <BusyButton type="button" variant="primary" tone="failure" className="shrink-0" state={pending ? "busy" : "idle"} busyLabel="Deleting" onClick={() => setConfirming(true)}>
        <AnimatedIcon name="trash" />
        Delete account
      </BusyButton>
      <DeleteForeverDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={onDelete}
        subject="Your account"
        title={deletion.title}
        detail={deletion.detail}
        confirmLabel={deletion.confirmLabel}
      />
    </section>
  );
}
