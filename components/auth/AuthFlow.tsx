"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { ArrowLeft, KeyRound, Mail, RotateCw, ShieldCheck } from "@thry/ui/icons";
import { Alert } from "@thry/ui/feedback/Alert";
import { Loader } from "@thry/ui/feedback/Loader";
import { BusyButton } from "@thry/ui/buttons/BusyButton";
import { Field } from "@thry/ui/inputs/Field";
import { Input } from "@thry/ui/inputs/Input";
import { InputGroup } from "@thry/ui/inputs/InputGroup";
import { OtpInput } from "@thry/ui/auth/OtpInput";
import { type Product } from "@thry/ui/brand/ProductLogo";
import { AuthRefusal, axyaAuth, type AuthDetails, type AuthHandlers, type AuthMode } from "@/lib/account/SignIn";
import { cn } from "@thry/ui/lib/utils";

/* The sign-in flow's headline, lead line, and back link. */
export const authHeadline = "auth-headline text-[28px] font-semibold tracking-[-0.02em] leading-[1.15] text-balance";
export const authLead = "muted text-[15px] leading-[1.55] text-pretty [&_strong]:text-foreground [&_strong]:font-medium";
export const authBack = "auth-back border-0 bg-transparent text-muted-foreground transition-[color] duration-(--motion-control-duration) ease-[ease] hover:text-foreground";

/* Passwordless sign-in and sign-up, an emailed six-digit code for both. Sign in is the address, then the code. Sign up is the address, then a full name and a username (checked as it is typed, after a pause), then the code. The handlers send and check the codes (lib/account/SignIn.ts's, against the backend, unless the host passes its own) and reject with an AuthRefusal that says which field the server's sentence belongs to, so each one lands in its place: an address with no account offers sign-up with the address carried over, a taken address offers sign-in, a taken username marks the username, a wrong code shakes the slots and clears them, an expired one says so, and a server that cannot be reached shows Try again rather than a dead form. Resend counts down from 20 seconds, or from the seconds the server reports. An account with two-factor on gets one more step after the emailed code: the six-digit code from its authenticator app, or a backup code typed into a plain field; a challenge that ran out sends the person back to the address with the server's sentence. */

export type AuthStep = "start" | "details" | "verify" | "two-factor" | "done";
export type { AuthDetails, AuthMode };

export type AuthFlowProps = Partial<AuthHandlers> & {
  product?: Product;
  mode?: AuthMode;
  /* Which step to open on: sign-up opens at details when the address is already known. */
  initialStep?: AuthStep;
  initialEmail?: string;
  /* Called whenever the flow moves to another step. */
  onStepChange?: (step: AuthStep) => void;
  /* The code was accepted and the session is stored. */
  onComplete?: (session: { email: string; details?: AuthDetails }) => void;
  /* The other way in, with the typed address carried over: the sign-up page's address from sign-in, and back. */
  switchHref?: (mode: AuthMode, email: string) => string;
  /* The terms and privacy pages, linked from the consent line. */
  legal?: { terms: string; privacy: string };
  /* Why the reader was asked, when a dialog interrupts them: "to star this page". */
  reason?: string;
  headline?: boolean;
  autoFocus?: boolean;
  /* The headline's id, for a page that names its region by it (AuthPage's aria-labelledby). */
  titleId?: string;
  /* center sets the heading, the other way in, and the consent line on the form's axis, for a page whose column is centered. */
  align?: "start" | "center";
  className?: string;
};

const productName: Record<Product, string> = { thry: "Thry", axya: "Axya", texer: "TeXeR", eigennote: "Eigennote" };
const RESEND_SECONDS = 20;
/* Codes stop working ten minutes after they are sent (the backend's OTP lifetime). */
const CODE_LIFETIME_MS = 10 * 60 * 1000;
const USERNAME = /^[a-z0-9_-]{3,30}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function suggestUsername(fullName: string) {
  return fullName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 20);
}

type UsernameCheck = "idle" | "checking" | "free" | "taken" | "unknown";
type Problem = { message: string; suggest?: AuthMode; retry?: () => void } | null;

export function AuthFlow({
  product = "axya",
  mode = "sign-in",
  initialStep = "start",
  initialEmail = "",
  requestCode = axyaAuth.requestCode,
  verifyCode = axyaAuth.verifyCode,
  verifyTwoFactor = axyaAuth.verifyTwoFactor,
  checkUsername = axyaAuth.checkUsername,
  onStepChange,
  onComplete,
  switchHref,
  legal,
  reason,
  headline = true,
  autoFocus = false,
  titleId,
  align = "start",
  className,
}: AuthFlowProps) {
  const generatedId = useId();
  const headlineId = titleId ?? `${generatedId}-title`;
  const [step, setStep] = useState<AuthStep>(initialStep);
  const [email, setEmail] = useState(initialEmail);
  const [fullName, setFullName] = useState("");
  const [typedUsername, setTypedUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [code, setCode] = useState("");
  /* The second step of a sign-in with two-factor on: the challenge the email step returned, and whether a backup code is being typed in place of the authenticator's. */
  const [challenge, setChallenge] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [backupCode, setBackupCode] = useState("");
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  /* Errors by place: the address, the username, the code, and the form as a whole (an Alert above it). */
  const [emailError, setEmailError] = useState<Problem>(null);
  /* A refused address hands focus back to its field, so the correction starts where the sentence points. */
  const emailField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (emailError) emailField.current?.focus();
  }, [emailError]);
  const [usernameError, setUsernameError] = useState("");
  const [codeError, setCodeError] = useState("");
  const [formError, setFormError] = useState<Problem>(null);
  const [accepted, setAccepted] = useState(false);
  const [cooldown, setCooldown] = useState(initialStep === "verify" ? RESEND_SECONDS : 0);
  const [resent, setResent] = useState(false);
  const [notice, setNotice] = useState("");
  const sentAt = useRef(initialStep === "verify" ? Date.now() : 0);
  const busy = useRef(false);
  /* A refused code hands focus back to its slots, which were disabled while it was checked. */
  const [refocus, setRefocus] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (refocus === 0) return;
    root.current?.querySelector<HTMLInputElement>("[data-factor] input")?.focus();
  }, [refocus]);

  const go = (next: AuthStep) => {
    setStep(next);
    onStepChange?.(next);
  };
  const clearErrors = () => {
    setEmailError(null);
    setUsernameError("");
    setCodeError("");
    setFormError(null);
  };
  /* Every path into the code step goes through here, so the resend countdown always starts; a server that refused to send again yet reports how long is left. */
  const enterVerify = (seconds = RESEND_SECONDS, sentNow = true) => {
    setCode("");
    setAccepted(false);
    setCooldown(seconds);
    setResent(false);
    if (sentNow) sentAt.current = Date.now();
    go("verify");
  };
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const username = usernameTouched ? typedUsername : suggestUsername(fullName);
  const details: AuthDetails = { fullName: fullName.trim(), username };
  const usernameShape = username.length === 0 ? "empty" : USERNAME.test(username) ? "ok" : "bad";

  /* The username is checked with the server once typing pauses; a slow answer for an older value is dropped. */
  const [check, setCheck] = useState<{ value: string; state: UsernameCheck }>({ value: "", state: "idle" });
  useEffect(() => {
    if (step !== "details" || usernameShape !== "ok") return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setCheck({ value: username, state: "checking" });
      checkUsername(username, controller.signal).then(
        (available) => setCheck({ value: username, state: available ? "free" : "taken" }),
        (reason: unknown) => {
          if (!controller.signal.aborted && !(reason instanceof DOMException)) setCheck({ value: username, state: "unknown" });
        },
      );
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [step, username, usernameShape, checkUsername]);
  const usernameState: UsernameCheck = usernameShape !== "ok" || check.value !== username ? (usernameShape === "ok" ? "checking" : "idle") : check.state;

  /* A refusal goes where it belongs. Returns true when the server only said a code was sent a moment ago, which still leads to the code step. */
  function place(reason: unknown, retry: () => void): boolean {
    const refusal = reason instanceof AuthRefusal ? reason : new AuthRefusal(reason instanceof Error ? reason.message : "Something went wrong. Try again.", "form");
    if (refusal.cooldown !== undefined) return true;
    if (refusal.unreachable) setFormError({ message: refusal.message, retry });
    else if (refusal.field === "email") {
      setEmailError({ message: refusal.message, suggest: refusal.suggest });
      if (step !== "start") go("start");
    } else if (refusal.field === "username") {
      setUsernameError(refusal.message);
      if (/taken/i.test(refusal.message)) setCheck({ value: username, state: "taken" });
    }
    else if (refusal.field === "code") setCodeError(refusal.message);
    else setFormError({ message: refusal.message, suggest: refusal.suggest });
    return false;
  }

  async function send(withDetails?: AuthDetails) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    clearErrors();
    setNotice("");
    try {
      await requestCode(mode, email, withDetails);
      enterVerify();
    } catch (reason) {
      if (place(reason, () => void send(withDetails))) {
        setNotice("A code was sent to this address a moment ago. Enter it, or send a new one when the timer ends.");
        enterVerify(reason instanceof AuthRefusal && reason.cooldown ? reason.cooldown : RESEND_SECONDS, false);
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function submitEmail(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const typed = email.trim();
    if (!typed) {
      setEmailError({ message: "Enter your email address." });
      return;
    }
    if (!EMAIL.test(typed)) {
      setEmailError({ message: "That does not look like an email address. Check it for a missing @ or a typo." });
      return;
    }
    clearErrors();
    if (mode === "sign-up") go("details");
    else void send();
  }

  function submitDetails(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!fullName.trim()) {
      setFormError({ message: "Enter your full name." });
      return;
    }
    if (usernameShape !== "ok") {
      setUsernameError("A username is 3 to 30 lowercase letters, numbers, underscores, or hyphens.");
      return;
    }
    if (usernameState === "taken") {
      setUsernameError("That username is taken. Try another.");
      return;
    }
    void send(details);
  }

  async function submitCode(value: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    clearErrors();
    try {
      const answer = await verifyCode(mode, email, value, mode === "sign-up" ? details : undefined);
      if (answer?.challenge) {
        setChallenge(answer.challenge);
        setCode("");
        setUseBackup(false);
        setBackupCode("");
        go("two-factor");
        return;
      }
      setAccepted(true);
      /* The check draws beside the slots before the page moves on. */
      window.setTimeout(() => {
        go("done");
        onComplete?.({ email: email.trim(), details: mode === "sign-up" ? details : undefined });
      }, 450);
    } catch (reason) {
      const expired = reason instanceof AuthRefusal && reason.field === "code" && sentAt.current > 0 && Date.now() - sentAt.current > CODE_LIFETIME_MS;
      if (expired) {
        setCodeError("That code has expired. Send a new one, then use the code in the newest email.");
        setCooldown(0);
      } else place(reason, () => void submitCode(value));
      setCode("");
      setRefocus((count) => count + 1);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function submitTwoFactor(value: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    clearErrors();
    try {
      await verifyTwoFactor(challenge, value);
      setAccepted(true);
      window.setTimeout(() => {
        go("done");
        onComplete?.({ email: email.trim() });
      }, 450);
    } catch (reason) {
      const refusal = reason instanceof AuthRefusal ? reason : null;
      setCode("");
      if (refusal && refusal.field === "form" && !refusal.unreachable) {
        /* The challenge ran out: back to the address, with the server's sentence, to start again. */
        setChallenge("");
        setBackupCode("");
        setFormError({ message: refusal.message });
        go("start");
      } else {
        place(reason, () => void submitTwoFactor(value));
        setRefocus((count) => count + 1);
      }
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function resend() {
    if (busy.current || resending) return;
    setResending(true);
    clearErrors();
    setNotice("");
    try {
      await requestCode(mode, email, mode === "sign-up" ? details : undefined);
      sentAt.current = Date.now();
      setResent(true);
      setCooldown(RESEND_SECONDS);
      /* The Resend button gives way to the countdown, so focus goes back to the slots for the new code. */
      setRefocus((count) => count + 1);
    } catch (reason) {
      if (reason instanceof AuthRefusal && reason.cooldown !== undefined) setCooldown(reason.cooldown);
      else if (reason instanceof AuthRefusal && reason.field === "email") setCodeError(reason.message);
      else place(reason, () => void resend());
    } finally {
      setResending(false);
    }
  }

  const name = productName[product];
  const firstName = fullName.trim().split(/\s+/)[0] ?? "";
  const copy: Record<AuthStep, { title: string; lead: ReactNode }> = {
    start:
      mode === "sign-up"
        ? { title: reason ? `Create an account ${reason}` : `Create your ${name} account`, lead: "We will send a code to your email." }
        : { title: reason ? `Sign in ${reason}` : `Sign in to ${name}`, lead: "Enter your email and we will send you a six-digit code." },
    details: {
      title: "Nice to meet you",
      lead: (
        <>
          Your name and a username for <strong>{email.trim()}</strong>, and you are in.
        </>
      ),
    },
    verify: {
      title: "Check your email",
      lead: (
        <>
          We sent a six-digit code to <strong>{email.trim()}</strong>. It works for 10 minutes.
        </>
      ),
    },
    "two-factor": useBackup
      ? { title: "Enter a backup code", lead: "Use one of the backup codes you saved when you turned on two-factor sign-in. Each code works once." }
      : { title: "Enter your authenticator code", lead: `Open your authenticator app and enter the six-digit code it shows for ${name}.` },
    done: { title: firstName ? `Welcome, ${firstName}` : "You are in", lead: `Taking you to ${name}.` },
  };

  const other: AuthMode = mode === "sign-in" ? "sign-up" : "sign-in";
  const switchLink = (target: AuthMode, label: string) =>
    switchHref ? (
      <Link href={switchHref(target, email.trim())} className="link font-medium">
        {label}
      </Link>
    ) : null;
  const suggestion = (suggest: AuthMode | undefined) =>
    suggest ? switchLink(suggest, suggest === "sign-up" ? "Create an account with this address" : "Sign in instead") : null;

  const formAlert = formError ? (
    <Alert
      tone="failure"
      title={formError.retry ? `Could not reach ${name}` : "That did not go through"}
      actions={
        formError.retry ? (
          <BusyButton state={pending || resending ? "busy" : "idle"} busyLabel="Trying" onClick={formError.retry}>
            <RotateCw />
            Try again
          </BusyButton>
        ) : (
          suggestion(formError.suggest) ?? undefined
        )
      }
      onDismiss={formError.retry ? undefined : () => setFormError(null)}
    >
      {formError.message}
    </Alert>
  ) : null;

  return (
    <div ref={root} className={cn("@container/auth-flow flex w-full min-w-0 flex-col gap-6 [&_.auth-back:disabled]:opacity-[0.55]! [&_.auth-back:disabled]:cursor-default! [&_.auth-back:disabled:hover]:text-muted-foreground!", className)}>
      <div key={step} className="flex flex-col gap-6 [animation:auth-step-enter_var(--motion-fade-duration)_var(--motion-ease)]">
        {headline && step !== "done" && (
          <header className={cn("flex flex-col gap-2", align === "center" && "items-center text-center")}>
            <h1 id={headlineId} className={authHeadline}>
              {copy[step].title}
            </h1>
            <p className={cn(authLead, align === "center" && "text-balance")}>{copy[step].lead}</p>
          </header>
        )}

        {formAlert}

        {step === "start" && (
          <form onSubmit={submitEmail} noValidate aria-label={mode === "sign-up" ? "Create account" : "Sign in"} aria-busy={pending || undefined} className="flex flex-col gap-5">
            <Field label="Email" required error={emailError?.message || undefined}>
              {(control) => (
                <Input
                  {...control}
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="you@example.com"
                  readOnly={pending}
                  autoFocus={autoFocus}
                  ref={emailField}
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  className="h-11"
                />
              )}
            </Field>
            {emailError?.suggest && <p className="-mt-3 type-small">{suggestion(emailError.suggest)}</p>}
            <BusyButton type="submit" variant="primary" state={pending ? "busy" : "idle"} busyLabel="Sending code" className="h-11 w-full">
              Continue
            </BusyButton>
            {switchHref && (
              <p className={cn("muted type-small", align === "center" && "text-center")}>
                {mode === "sign-in" ? `New to ${name}? ` : "Already have an account? "}
                {switchLink(other, mode === "sign-in" ? "Create an account" : "Sign in")}
              </p>
            )}
          </form>
        )}

        {step === "details" && (
          <form onSubmit={submitDetails} noValidate aria-label="Create account" aria-busy={pending || undefined} className="flex flex-col gap-5">
            <Field label="Full name" required>
              {(control) => (
                <Input
                  {...control}
                  name="fullName"
                  autoComplete="name"
                  autoFocus
                  readOnly={pending}
                  placeholder="Maryam Mirzakhani"
                  value={fullName}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    setFormError(null);
                  }}
                  className="h-11"
                />
              )}
            </Field>
            <Field
              label="Username"
              required
              description="3 to 30 lowercase letters, numbers, underscores, or hyphens."
              invalid={usernameState === "taken" || Boolean(usernameError)}
              error={usernameError || (usernameState === "taken" ? "That username is taken. Try another." : undefined)}
              labelAside={
                !usernameError && (usernameState === "free" || usernameState === "checking" || usernameState === "unknown") ? (
                  <span className="data-[state=free]:text-success text-muted-foreground light:data-[state=free]:text-[color-mix(in_oklch,var(--success)_80%,var(--foreground))]" data-state={usernameState} role="status">
                    {usernameState === "free" ? "Available" : usernameState === "checking" ? "Checking" : "Could not check"}
                  </span>
                ) : undefined
              }
            >
              {(control) => (
                <InputGroup
                  {...control}
                  start={<span className="text-muted-foreground">@</span>}
                  groupClassName="h-11"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={30}
                  readOnly={pending}
                  value={username}
                  onChange={(event) => {
                    setUsernameTouched(true);
                    setUsernameError("");
                    setTypedUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                  }}
                />
              )}
            </Field>
            <BusyButton type="submit" variant="primary" state={pending ? "busy" : "idle"} busyLabel="Sending code" className="h-11 w-full" disabled={usernameState === "taken"}>
              Create account
            </BusyButton>
            <button type="button" className={cn("inline-flex items-center gap-1.5 self-start type-small", authBack)} disabled={pending} onClick={() => go("start")}>
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Use a different email
            </button>
          </form>
        )}

        {step === "verify" && (
          <div className="flex flex-col gap-5" aria-busy={pending || undefined} data-factor="email">
            <Field label="Verification code" error={codeError || undefined}>
              {(control, state) => (
                <OtpInput
                  id={control.id}
                  aria-describedby={control["aria-describedby"]}
                  value={code}
                  onChange={(next) => {
                    setCode(next);
                    if (codeError) setCodeError("");
                  }}
                  onComplete={(full) => void submitCode(full)}
                  disabled={pending || accepted}
                  invalid={state.invalid}
                  success={accepted}
                  autoFocus
                />
              )}
            </Field>
            {notice && (
              <p className="muted -mt-2 type-small" role="status">
                {notice}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 type-small">
              <button
                type="button"
                className={cn("inline-flex items-center gap-1.5", authBack)}
                disabled={pending || accepted}
                onClick={() => {
                  setCode("");
                  clearErrors();
                  setNotice("");
                  go("start");
                }}
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Use a different email
              </button>
              {cooldown > 0 ? (
                <span className="muted tabular-nums" role="status">
                  {resent ? "Sent again. " : ""}Resend in {cooldown}s
                </span>
              ) : (
                <button type="button" className={cn("inline-flex items-center gap-1.5", authBack)} disabled={resending || pending || accepted} aria-busy={resending || undefined} onClick={() => void resend()}>
                  <Mail className="size-3.5" aria-hidden="true" />
                  {resending ? "Sending" : "Resend email"}
                </button>
              )}
            </div>
          </div>
        )}

        {step === "two-factor" && (
          <div className="flex flex-col gap-5" aria-busy={pending || undefined} data-factor="authenticator">
            {useBackup ? (
              <form
                noValidate
                className="flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (backupCode.trim().length < 8) {
                    setCodeError("Enter the whole backup code, 8 letters and digits.");
                    return;
                  }
                  void submitTwoFactor(backupCode);
                }}
              >
                <Field label="Backup code" error={codeError || undefined}>
                  {(control) => (
                    <Input
                      {...control}
                      name="backup-code"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      autoFocus
                      maxLength={16}
                      placeholder="A1B2C3D4"
                      className="font-mono tracking-[0.12em] uppercase placeholder:tracking-[0.12em]"
                      value={backupCode}
                      disabled={accepted}
                      onChange={(event) => {
                        setBackupCode(event.target.value);
                        if (codeError) setCodeError("");
                      }}
                    />
                  )}
                </Field>
                <BusyButton type="submit" variant="primary" state={accepted ? "success" : pending ? "busy" : "idle"} busyLabel="Checking" successLabel="Signed in" className="w-full">
                  Sign in
                </BusyButton>
              </form>
            ) : (
              <Field label="Authenticator code" error={codeError || undefined}>
                {(control, state) => (
                  <OtpInput
                    id={control.id}
                    aria-describedby={control["aria-describedby"]}
                    label="Authenticator code"
                    value={code}
                    onChange={(next) => {
                      setCode(next);
                      if (codeError) setCodeError("");
                    }}
                    onComplete={(full) => void submitTwoFactor(full)}
                    disabled={pending || accepted}
                    invalid={state.invalid}
                    success={accepted}
                    autoFocus
                  />
                )}
              </Field>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 type-small">
              <button
                type="button"
                className={cn("inline-flex items-center gap-1.5", authBack)}
                disabled={pending || accepted}
                onClick={() => {
                  setCode("");
                  setBackupCode("");
                  setChallenge("");
                  clearErrors();
                  go("start");
                }}
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                Start again
              </button>
              <button
                type="button"
                className={cn("inline-flex items-center gap-1.5", authBack)}
                disabled={pending || accepted}
                onClick={() => {
                  setUseBackup((current) => !current);
                  setCode("");
                  setBackupCode("");
                  setCodeError("");
                }}
              >
                {useBackup ? <ShieldCheck className="size-3.5" aria-hidden="true" /> : <KeyRound className="size-3.5" aria-hidden="true" />}
                {useBackup ? "Use the authenticator app" : "Use a backup code"}
              </button>
            </div>
          </div>
        )}

        {/* Once the code is accepted: only "Opening Axya" under the page's mark, centered, while the session is read and the page moves on. */}
        {step === "done" && (
          <div className="flex items-center justify-center gap-2 text-muted-foreground type-small">
            {headline && (
              <h1 id={headlineId} className="sr-only">
                Opening {name}
              </h1>
            )}
            <Loader kind="spinner" size={14} tone="muted" label={`Opening ${name}`} />
            <span aria-hidden="true">Opening {name}</span>
          </div>
        )}
      </div>
      {step !== "done" && (
        <p className={cn("muted type-tiny leading-normal text-pretty", align === "center" && "text-center")}>
          By continuing you agree to the {name}{" "}
          {legal ? (
            <>
              <Link className="link" href={legal.terms}>
                Terms
              </Link>{" "}
              and{" "}
              <Link className="link" href={legal.privacy}>
                Privacy Policy
              </Link>
            </>
          ) : (
            "Terms and Privacy Policy"
          )}
          .
        </p>
      )}
    </div>
  );
}
