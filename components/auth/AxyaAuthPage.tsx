"use client";

import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "@thry/ui/icons";
import { AuthFlow, authBack, type AuthStep } from "@/components/auth/AuthFlow";
import { SignUpSteps } from "@/components/auth/SignUpSteps";
import { ShaderLayer } from "@thry/ui/backgrounds/ShaderBackground";
import { ProductMark } from "@thry/ui/brand/ProductLogo";
import { refreshAccount } from "@/lib/account/useAccount";
import { AFTER_SIGN_IN, safeNext } from "@/lib/account/redirect";
import type { AuthMode } from "@/lib/account/SignIn";
import { entryHref } from "@/lib/navigation";
import { cn } from "@thry/ui/lib/utils";

/* A shader look's five colors from one hue, set on the layer itself (each look sets its own there, from the ink, which is gray in this palette): the ground stays the page's, the three tones and the highlight are the hue at rising strengths. */
const tinted = {
  teal: "[--shader-c1:color-mix(in_oklab,var(--hue-teal)_38%,var(--shader-base))]! [--shader-c2:color-mix(in_oklab,var(--hue-teal)_80%,var(--foreground))]! [--shader-c3:color-mix(in_oklab,var(--hue-teal)_50%,var(--shader-base))]! [--shader-light:color-mix(in_oklab,var(--hue-teal)_55%,var(--shader-base))]!",
};
/* Sign-in's ground is the page's own color across the middle, where the form is, thinning out only toward the far edges, where a faint, slow, smooth look shows through. */
const clearMiddle = "bg-[radial-gradient(ellipse_78%_78%_at_50%_50%,var(--background)_0%,var(--background)_46%,color-mix(in_oklch,var(--background)_30%,transparent)_100%)]";

function HomeMark({ large = false }: { large?: boolean }) {
  return (
    <Link href={entryHref("axya-home")} aria-label="Axya home" className="inline-flex rounded-(--radius)">
      <ProductMark product="axya" className={large ? "size-10" : "size-7"} />
    </Link>
  );
}

/* `onShader` sets it on a small plate of the page's ground, so it stays legible where the shader shows behind it. */
function BackLink({ onShader = false }: { onShader?: boolean }) {
  return (
    <Link
      href={entryHref("axya-home")}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-(--radius) type-small",
        authBack,
        onShader && "-ms-2.5 h-8 rounded-full border border-line bg-[color-mix(in_oklch,var(--background)_88%,transparent)] px-3 [backdrop-filter:blur(8px)]",
      )}
    >
      <ArrowLeft className="size-3.5" aria-hidden="true" />
      Back to the site
    </Link>
  );
}

/* Axya's /login and /signup, one flow (AuthFlow) in two pages that are related and clearly different. Sign in is for someone who has been here: the form alone, centered on the page under the mark, in the clear middle of a halftone field that shows only toward the edges. Sign up is for someone deciding: the same centered layout with the three steps it walks through, over a field of teal contour lines instead. `next` is where the visitor was headed (the proxy remembers it); it is checked again here and carried across the link to the other page, and after the code is accepted the session is read once and the visitor goes there, or to a new chat. */
export function AxyaAuthPage({ mode, next: requested, email = "" }: { mode: AuthMode; next?: string; email?: string }) {
  const router = useRouter();
  const next = safeNext(requested);
  const titleId = `${useId()}-title`;
  const known = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const initialStep: AuthStep = mode === "sign-up" && known ? "details" : "start";
  const [step, setStep] = useState<AuthStep>(initialStep);
  /* Each step starts from the top of the page, where the form is: on a phone a longer step can leave the page scrolled past the next one's heading. */
  useEffect(() => {
    if (step !== initialStep) window.scrollTo({ top: 0 });
  }, [step, initialStep]);
  const otherPage = (target: AuthMode, address: string) => {
    const params = new URLSearchParams();
    if (address) params.set("email", address);
    if (next) params.set("next", next);
    const query = params.toString();
    return `${entryHref(target === "sign-up" ? "sign-up" : "sign-in")}${query ? `?${query}` : ""}`;
  };
  const flow = (
    <AuthFlow
      product="axya"
      mode={mode}
      initialEmail={email.trim()}
      initialStep={initialStep}
      autoFocus
      titleId={titleId}
      align="center"
      onStepChange={setStep}
      switchHref={otherPage}
      legal={{ terms: entryHref("axya-terms"), privacy: entryHref("axya-privacy") }}
      onComplete={() => {
        void refreshAccount();
        router.replace(next ?? AFTER_SIGN_IN);
      }}
      className="w-full"
    />
  );
  /* The layouts size from this frame's width; a container cannot query its own. */
  return <div className="@container/auth min-h-svh w-full min-w-0">{mode === "sign-in" ? <SignInLayout titleId={titleId} flow={flow} /> : <SignUpLayout titleId={titleId} flow={flow} step={step} />}</div>;
}

/* Sign in: the form alone, centered both ways between the header row and a spacer of the same height (so the middle of the page is the middle of the screen), under the mark, over the halftone look in the secondary color, clear where the form is and coming up toward the edges. */
function SignInLayout({ titleId, flow }: { titleId: string; flow: ReactNode }) {
  return (
    <section aria-labelledby={titleId} className="relative isolate flex min-h-svh w-full flex-col overflow-hidden">
      <ShaderLayer look="silk" intensity={0.5} grain={0} speed={0.3} className="-z-20" />
      {/* The clear middle, drawn as the page's own ground fading out toward the edges. It is a plain gradient over the look, not a mask, so it holds in every browser: the form always sits on a quiet ground. */}
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-10", clearMiddle)} />
      <header className="flex h-16 shrink-0 items-center px-6">
        <BackLink onShader />
      </header>
      <div className="flex flex-1 items-center justify-center px-6 py-8">
        <div data-auth-block="" className="flex w-full max-w-[380px] flex-col items-center gap-8">
          <HomeMark large />
          {flow}
        </div>
      </div>
      <div className="h-16 shrink-0" aria-hidden="true" />
    </section>
  );
}

/* Sign up: laid out as sign in is, so the two read as one family: Back to the site at the top left, then the mark, the three steps, and the form centered both ways, over its own look (contour lines in the teal hue) that shows only toward the edges, clear where the form is. */
function SignUpLayout({ titleId, flow, step }: { titleId: string; flow: ReactNode; step: AuthStep }) {
  return (
    <section aria-labelledby={titleId} className="relative isolate flex min-h-svh w-full flex-col overflow-hidden">
      <ShaderLayer look="contours" intensity={0.5} speed={0.3} className={cn("-z-20", tinted.teal)} />
      <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 -z-10", clearMiddle)} />
      <header className="flex h-16 shrink-0 items-center px-6">
        <BackLink onShader />
      </header>
      <div className="flex flex-1 items-center justify-center px-6 py-8">
        <div data-auth-block="" className="flex w-full max-w-[380px] flex-col items-center gap-8">
          <HomeMark large />
          {step !== "done" && <SignUpSteps step={step} orientation="horizontal" />}
          {flow}
        </div>
      </div>
      <div className="h-16 shrink-0" aria-hidden="true" />
    </section>
  );
}
