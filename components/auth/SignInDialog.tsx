"use client";

import { useState } from "react";
import { X } from "@thry/ui/icons";
import { Button } from "@thry/ui/buttons/Button";
import { Modal } from "@thry/ui/overlays/Modal";
import { AuthFlow, type AuthMode, type AuthStep } from "@/components/auth/AuthFlow";
import { AuthShader } from "@thry/ui/auth/AuthShader";
import { ProductMark, type Product } from "@thry/ui/brand/ProductLogo";
import { entryHref } from "@/lib/navigation";
import { cn } from "@thry/ui/lib/utils";

/* The sign-in shader in Axya's secondary violet: its mid, tone, and light tokens, and the still gradient drawn before the shader starts, from --secondary, where the kit's draws from the accent, which on Axya's palettes is the ink. */
const axyaShaderTint = "[--auth-shader-mid:color-mix(in_oklch,var(--panel)_74%,var(--secondary)_26%)] [--auth-shader-tone:color-mix(in_oklch,var(--secondary)_62%,var(--background))] [--auth-shader-light:color-mix(in_oklch,var(--foreground)_40%,var(--secondary))] [background:radial-gradient(_ellipse_at_30%_20%,color-mix(in_oklch,var(--secondary)_35%,transparent),transparent_60%_),radial-gradient(_ellipse_at_70%_80%,color-mix(in_oklch,var(--secondary)_18%,transparent),transparent_55%_),var(--panel)]";

/* Asked for when a signed-out reader tries something that needs an account: editing, starring, commenting, saving progress. Names the reason, runs the same email-then-code flow as the sign-in page against the backend (lib/account/SignIn.ts), and hands control back once the code is accepted and the session stored. */
export function SignInDialog({
  open,
  onClose,
  product = "thry",
  reason,
  step = "start",
  mode = "sign-in",
  email,
  onSignedIn,
}: {
  open: boolean;
  onClose: () => void;
  product?: Product;
  /* "to edit this page", "to star this page", "to join the discussion". */
  reason?: string;
  step?: AuthStep;
  mode?: AuthMode;
  email?: string;
  onSignedIn?: () => void;
}) {
  const name = {
    thry: "Thry",
    axya: "Axya",
    texer: "TeXeR",
    eigennote: "Eigennote",
  }[product];
  /* The step the flow is on, as it reports it; each opening starts again at `step`. */
  const [reported, setReported] = useState<AuthStep | null>(null);
  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    setReported(null);
  }
  const current = reported ?? step;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Sign in to ${name}`}
      size="sm"
      hideHeader
      /* While a code is being entered a stray press outside nudges instead of closing; the close button and Escape still close it. */
      dismissible={current !== "verify"}
      className="mt-auto [&_.auth-headline]:text-[22px]!"
    >
      <Button
        icon
        variant="quiet"
        className="absolute inset-e-3 top-3 z-10 size-8 min-h-8 text-foreground bg-[color-mix(in_srgb,var(--panel)_max(10%,calc(100%_-_40%_*_var(--glass-scale))),transparent)] [-webkit-backdrop-filter:blur(calc(6px_*_var(--glass-scale)))] [backdrop-filter:blur(calc(6px_*_var(--glass-scale)))]"
        aria-label="Close"
        onClick={onClose}
      >
        <X />
      </Button>
      <div className="relative flex h-24 items-end overflow-hidden px-6 pb-4 border-b border-b-line [--auth-band-radius:max(0px,calc(var(--radius-card)_-_1px))] [border-start-start-radius:var(--auth-band-radius)] [border-start-end-radius:var(--auth-band-radius)] [clip-path:inset(0_round_var(--auth-band-radius)_var(--auth-band-radius)_0_0)] isolate">
        <AuthShader className={cn(axyaShaderTint, "absolute inset-0")} seed={2} />
        <ProductMark
          product={product}
          className="relative size-7 bg-foreground [filter:drop-shadow(var(--light-x)_var(--light-y)_8px_var(--control-shadow))]"
        />
      </div>
      <div className="flex flex-col gap-5 px-6 pb-6 pt-5">
        <AuthFlow
          key={open ? "open" : "closed"}
          product={product}
          reason={reason}
          mode={mode}
          initialStep={step}
          initialEmail={email}
          switchHref={(target, address) => `${entryHref(target === "sign-up" ? "sign-up" : "sign-in")}${address ? `?email=${encodeURIComponent(address)}` : ""}`}
          legal={{ terms: entryHref("axya-terms"), privacy: entryHref("axya-privacy") }}
          autoFocus
          onStepChange={setReported}
          onComplete={() => {
            onSignedIn?.();
            onClose();
          }}
        />
      </div>
    </Modal>
  );
}
