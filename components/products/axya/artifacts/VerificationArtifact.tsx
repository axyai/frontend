"use client";

import { useMemo } from "react";
import { CheckCircle2, CircleDashed, XCircle } from "@razzui/ui/icons";
import { ArtifactCode, ArtifactFailure, ArtifactFrame, Provenance } from "@/components/products/axya/artifacts/Frame";
import { parseVerification, type Obligation } from "@/lib/axya/artifacts/Verification";
import { cn } from "@razzui/ui/lib/utils";

/* A Hoare triple or an annotated loop: the program when the block gives one, its precondition, invariants, variant, and postcondition as a verifier reads them, and the proof obligations, each with its statement, what the answer says of it (discharged, open, or failing), and Axya's own test of it on small values. An obligation the answer calls discharged that fails a test is flagged in the failure hue with the counterexample. */

const statusText = { discharged: "Discharged in the answer", open: "Left open in the answer", failed: "Fails, as the answer says" } as const;

function SpotLine({ obligation }: { obligation: Obligation }) {
  const spot = obligation.spot;
  if (spot.kind === "unchecked") return <span className="text-muted-foreground">Not tested here: {spot.reason.charAt(0).toLowerCase() + spot.reason.slice(1)}</span>;
  if (spot.kind === "holds") return <span className="text-muted-foreground">{spot.ranges.length ? `No counterexample in ${spot.cases.toLocaleString("en")} ${spot.cases === 1 ? "case" : "cases"}, trying ${spot.ranges.join(" and ")}.` : "True as written."}</span>;
  const values = Object.entries(spot.values)
    .map(([name, value]) => `${name} = ${String(value).replace("-", "−")}`)
    .join(", ");
  return <span className={obligation.status === "discharged" ? "font-medium text-hue-red" : "text-muted-foreground"}>Counterexample: {values}.</span>;
}

export function VerificationArtifact({ content }: { content: string }) {
  const parsed = useMemo(() => parseVerification(content), [content]);
  if (!parsed.ok) return <ArtifactFailure title="Verification" message={parsed.message} source={content} />;
  const spec = parsed.value;
  const clauses: [string, string][] = [
    ...(spec.pre ? [["Requires", spec.pre] as [string, string]] : []),
    ...spec.invariants.map((entry) => ["Invariant", entry] as [string, string]),
    ...(spec.variant ? [["Decreases", spec.variant] as [string, string]] : []),
    ...(spec.post ? [["Ensures", spec.post] as [string, string]] : []),
  ];
  const contradicted = spec.obligations.filter((entry) => entry.status === "discharged" && entry.spot.kind === "counterexample").length;
  const discharged = spec.obligations.filter((entry) => entry.status === "discharged").length;
  return (
    <ArtifactFrame title={spec.title ?? "Verification"} detail={spec.obligations.length ? `${discharged} of ${spec.obligations.length} obligations discharged` : undefined} source={content} copyLabel="Copy specification">
      {spec.program && <ArtifactCode code={spec.program} language={spec.language ?? "dafny"} numbers className="border-b border-b-line" />}
      {clauses.length > 0 && (
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 bg-background px-3 py-3">
          {clauses.map(([label, expression], index) => (
            <div key={index} className="contents">
              <dt className="type-tiny font-medium leading-[1.9] text-muted-foreground">{label}</dt>
              <dd className="m-0 min-w-0 whitespace-pre-wrap wrap-break-word [font-family:ui-monospace,monospace] text-[12.5px] leading-[1.9]">{expression}</dd>
            </div>
          ))}
        </dl>
      )}
      {spec.obligations.length > 0 && (
        <ol className="m-0 flex list-none flex-col gap-2 border-t border-t-line p-3" aria-label="Proof obligations">
          {spec.obligations.map((obligation, index) => {
            const flagged = obligation.status === "discharged" && obligation.spot.kind === "counterexample";
            return (
              <li key={index} className={cn("flex items-start gap-2.5 rounded-(--radius-inset) border border-line bg-panel px-3 py-2.5", flagged && "border-[color-mix(in_oklch,var(--hue-red)_45%,var(--line))]")}>
                {obligation.status === "discharged" ? flagged ? <XCircle className="mt-0.5 size-4 shrink-0 text-hue-red" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-hue-green" aria-hidden="true" /> : obligation.status === "open" ? <CircleDashed className="mt-0.5 size-4 shrink-0 text-hue-amber" aria-hidden="true" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-hue-red" aria-hidden="true" />}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <span className="type-small font-medium">{obligation.name}</span>
                    <span className="type-tiny text-muted-foreground">
                      {statusText[obligation.status]}
                      {obligation.by ? `, by ${obligation.by}` : ""}
                    </span>
                  </div>
                  <code className="block min-w-0 whitespace-pre-wrap wrap-break-word [font-family:ui-monospace,monospace] text-[12.5px] leading-[1.6]">{obligation.statement}</code>
                  <span className="type-tiny">
                    <SpotLine obligation={obligation} />
                  </span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {contradicted > 0 && (
        <p className="m-0 border-t border-t-line px-3 py-2 type-small text-hue-red">
          {contradicted === 1 ? "One obligation the answer calls discharged fails on small values." : `${contradicted} obligations the answer calls discharged fail on small values.`}
        </p>
      )}
      <Provenance>Axya shows the argument as the answer gives it and does not run a verifier. It tested each obligation written in integer arithmetic on small values, which can find a counterexample but never proves one true.</Provenance>
    </ArtifactFrame>
  );
}
