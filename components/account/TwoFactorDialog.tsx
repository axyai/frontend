"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { RotateCw } from "@razzui/ui/icons";
import { OtpInput } from "@razzui/ui/auth/OtpInput";
import { CopyButton } from "@razzui/ui/content/CopyButton";
import { Alert } from "@razzui/ui/feedback/Alert";
import { BusyButton } from "@razzui/ui/buttons/BusyButton";
import { Button } from "@razzui/ui/buttons/Button";
import { Field } from "@razzui/ui/inputs/Field";
import { Dialog } from "@razzui/ui/overlays/Modal";
import { QrCode } from "@razzui/ui/data-display/QrCode";
import { formatSecret, generateSecret, otpauthUri, recoveryCodes, verifyTotp } from "@razzui/ui/lib/totp";

/* Turning two-factor authentication on, end to end: a secret, a QR code (the shared data-display/QrCode) and the key for typing it by hand, a six-digit code from the authenticator that must verify against the secret before anything turns on, and then the one-use recovery codes. With `server`, the secret comes from the server's setup, the code is checked there, and the recovery codes are the ones it returns (Axya's /users/me/2fa routes); without it the secret is made and checked here (RFC 6238, @razzui/ui/lib/totp) and the host stores what it is handed. TwoFactorCodeDialog below asks for a code before a step that needs one (turning two-factor off, making new recovery codes). */

/* What a finished setup hands the host to keep: the secret and the recovery codes, which the host must store (the codes only as hashes). */
export type TwoFactorSetup = { secret: string; recoveryCodes: string[] };

/* A server that owns the secret: `begin` starts a setup and answers the secret; `confirm` checks a code, turns two-factor on, and answers the recovery codes. Each rejects with the sentence to show. */
export type TwoFactorServer = { begin: () => Promise<{ secret: string }>; confirm: (code: string) => Promise<string[]> };

const messageOf = (reason: unknown, fallback: string) => (reason instanceof Error && reason.message ? reason.message : fallback);

function RecoveryCodes({ codes }: { codes: string[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-2 p-4 border border-line rounded-(--radius-surface) bg-(--field-top) shadow-(--lit-well)" aria-label="Recovery codes">
      {codes.map((entry) => (
        <li key={entry} className="type-small tabular-nums">
          {entry}
        </li>
      ))}
    </ul>
  );
}

function Setup({ open, onClose, onEnabled, account, issuer, server }: { open: boolean; onClose: () => void; onEnabled: (setup: TwoFactorSetup) => void; account: string; issuer: string; server?: TwoFactorServer }) {
  const [local] = useState(generateSecret);
  const [localCodes] = useState(() => recoveryCodes());
  /* The server's secret: null while it is asked for, an error when it could not be had. */
  const [remote, setRemote] = useState<{ secret: string | null; error: string }>({ secret: null, error: "" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!server || !open) return;
    let live = true;
    server.begin().then(
      ({ secret }) => live && setRemote({ secret, error: "" }),
      (reason: unknown) => live && setRemote({ secret: null, error: messageOf(reason, "Could not start the setup. Try again.") }),
    );
    return () => {
      live = false;
    };
  }, [server, open, attempt]);
  const secret = server ? remote.secret : local;
  const [codes, setCodes] = useState<string[]>(server ? [] : localCodes);
  const [step, setStep] = useState<"scan" | "recovery">("scan");
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState("");
  const [checking, setChecking] = useState(false);
  const codeId = useId();
  const uri = useMemo(() => (secret ? otpauthUri({ secret, account, issuer }) : ""), [secret, account, issuer]);

  /* The code field is disabled until the secret arrives, so autofocus cannot take it; it is focused once there is something to scan. */
  useEffect(() => {
    if (!open || step !== "scan" || !secret) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(codeId)?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, step, secret, codeId]);

  const refocus = () =>
    window.requestAnimationFrame(() => {
      if (document.activeElement === document.body || document.activeElement === null) document.getElementById(codeId)?.focus();
    });
  const verify = async (value: string) => {
    if (checking || !secret) return;
    setChecking(true);
    try {
      if (server) {
        const made = await server.confirm(value);
        setCodes(made);
        setWrong("");
        setStep("recovery");
        onEnabled({ secret, recoveryCodes: made });
      } else if (await verifyTotp(secret, value, Date.now())) {
        setWrong("");
        setStep("recovery");
        onEnabled({ secret, recoveryCodes: codes });
      } else throw new Error("That code did not match. Check the time on your device and try again.");
    } catch (reason) {
      setWrong(messageOf(reason, "That code did not match. Check the time on your device and try again."));
      setCode("");
      /* A code completed in the field disabled it while it was checked, which dropped the focus; hand it back once the field is enabled again. */
      refocus();
    } finally {
      setChecking(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={step === "recovery"}
      title={step === "scan" ? "Set up two-factor authentication" : "Save your recovery codes"}
      description={step === "scan" ? "Scan the code with an authenticator app, then enter the six-digit code it shows." : "Each code works once if you lose your authenticator. They are not shown again."}
      size="md"
      footer={
        step === "scan" ? (
          <>
            <Button variant="quiet" onClick={onClose}>
              Cancel
            </Button>
            {/* BusyButton keeps its width and its focus while the code is checked. */}
            <BusyButton variant="primary" state={checking ? "busy" : "idle"} busyLabel="Checking" disabled={(code.length !== 6 || !secret) && !checking} onClick={() => void verify(code)}>
              Verify and turn on
            </BusyButton>
          </>
        ) : (
          <>
            <CopyButton text={codes.join("\n")} label="Copy codes" word="Copy codes" copiedMessage="Recovery codes copied" showLabel size="md" />
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </>
        )
      }
    >
      {step === "scan" ? (
        remote.error && server ? (
          <Alert
            tone="failure"
            title="Could not start the setup"
            actions={
              <Button
                onClick={() => {
                  setRemote({ secret: null, error: "" });
                  setAttempt((count) => count + 1);
                }}
              >
                <RotateCw />
                Retry
              </Button>
            }
          >
            {remote.error}
          </Alert>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-5">
              <QrCode value={uri} loading={!secret} label="QR code for your authenticator app" />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <span className="type-small font-medium">Setup key</span>
                <code className="type-small tabular-nums break-all">{secret ? formatSecret(secret) : "Preparing"}</code>
                <div>{secret && <CopyButton text={secret} label="Copy key" word="Copy key" copiedMessage="Setup key copied" showLabel size="md" />}</div>
              </div>
            </div>
            <Field id={codeId} label="Authenticator code" error={wrong || undefined}>
              {(control, state) => (
                <OtpInput
                  id={control.id}
                  aria-describedby={control["aria-describedby"]}
                  value={code}
                  onChange={(next) => {
                    setCode(next);
                    setWrong("");
                  }}
                  onComplete={(value) => void verify(value)}
                  invalid={state.invalid}
                  disabled={checking || !secret}
                  autoFocus
                  label="Authenticator code"
                />
              )}
            </Field>
          </div>
        )
      ) : (
        <RecoveryCodes codes={codes} />
      )}
    </Dialog>
  );
}

export function TwoFactorDialog({ open, onClose, onEnabled, account, issuer, server }: { open: boolean; onClose: () => void; onEnabled: (setup: TwoFactorSetup) => void; account: string; issuer: string; server?: TwoFactorServer }) {
  /* Every opening is a new setup with a new secret. */
  const [attempt, setAttempt] = useState(0);
  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    if (open) setAttempt((current) => current + 1);
  }
  return <Setup key={attempt} open={open} onClose={onClose} onEnabled={onEnabled} account={account} issuer={issuer} server={server} />;
}

/* A step that needs a fresh authenticator code first (turning two-factor off, making new recovery codes): the code, then the step, whose refusal (a wrong code) is shown on the field. A step that answers new recovery codes shows them before closing. */
export function TwoFactorCodeDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  busyLabel,
  destructive = false,
  action,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  busyLabel: string;
  destructive?: boolean;
  action: (code: string) => Promise<string[] | void>;
}) {
  const [attempt, setAttempt] = useState(0);
  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    if (open) setAttempt((current) => current + 1);
  }
  return <CodeStep key={attempt} open={open} onClose={onClose} title={title} description={description} confirmLabel={confirmLabel} busyLabel={busyLabel} destructive={destructive} action={action} />;
}

function CodeStep({ open, onClose, title, description, confirmLabel, busyLabel, destructive, action }: Parameters<typeof TwoFactorCodeDialog>[0]) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const codeId = useId();
  const run = async (value: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const made = await action(value);
      if (made && made.length) setCodes(made);
      else onClose();
    } catch (reason) {
      setError(messageOf(reason, "That code did not match. Check the time on your device and try again."));
      setCode("");
      window.requestAnimationFrame(() => document.getElementById(codeId)?.focus());
    } finally {
      setBusy(false);
    }
  };
  if (codes)
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="Save your new recovery codes"
        description="The old codes no longer work. Each new code works once, and they are not shown again."
        size="md"
        footer={
          <>
            <CopyButton text={codes.join("\n")} label="Copy codes" word="Copy codes" copiedMessage="Recovery codes copied" showLabel size="md" />
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </>
        }
      >
        <RecoveryCodes codes={codes} />
      </Dialog>
    );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={false}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <BusyButton variant="primary" tone={destructive ? "failure" : undefined} state={busy ? "busy" : "idle"} busyLabel={busyLabel} disabled={code.length !== 6 && !busy} onClick={() => void run(code)}>
            {confirmLabel}
          </BusyButton>
        </>
      }
    >
      <Field id={codeId} label="Authenticator code" error={error || undefined}>
        {(control, state) => (
          <OtpInput
            id={control.id}
            aria-describedby={control["aria-describedby"]}
            value={code}
            onChange={(next) => {
              setCode(next);
              setError("");
            }}
            onComplete={(value) => void run(value)}
            invalid={state.invalid}
            disabled={busy}
            autoFocus
            label="Authenticator code"
          />
        )}
      </Field>
    </Dialog>
  );
}
