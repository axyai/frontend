"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@razzui/ui/buttons/Button";
import { Loader } from "@razzui/ui/feedback/Loader";
import { AxyaGlyph } from "@/components/brand/AxyaLoader";
import { SpecialPage } from "@razzui/ui/special/SpecialPage";
import type { ProviderId } from "@/lib/api/connections";
import { finishRoundTrip } from "@/lib/axya/connections/Connections";
import { entryHref } from "@/lib/navigation";

/* Where GitHub, Google Drive, Dropbox, OneDrive, and Zotero send the browser back after a person approves (/connect/<provider>?code=...&state=..., or for Zotero ?oauth_token=...&oauth_verifier=...). It finishes the connection with the server, tells the page that started it, and gets out of the way: the small window it usually runs in closes, and a full tab goes back to where the person was. Only a failure stays on screen, with the server's own sentence. */

const NAMES: Record<ProviderId, string> = { github: "GitHub", drive: "Google Drive", dropbox: "Dropbox", onedrive: "OneDrive", zotero: "Zotero", test: "the test source" };
const isProvider = (value: unknown): value is ProviderId => typeof value === "string" && value in NAMES;

function Connect() {
  const router = useRouter();
  const params = useSearchParams();
  const provider = useParams<{ provider: string }>().provider;
  const [failure, setFailure] = useState<string | null>(null);
  const started = useRef(false);
  const settings = entryHref("axya-settings", "connections");

  useEffect(() => {
    if (started.current || !isProvider(provider)) return;
    started.current = true;
    const leave = (to: string) => {
      /* A window opened for the round trip closes; a tab a script may not close goes back instead. */
      window.close();
      window.setTimeout(() => router.replace(to), 250);
    };
    void finishRoundTrip(provider, new URLSearchParams(params.toString())).then((message) => {
      if (message.ok) leave(message.finished.return_to ?? settings);
      else if (message.cancelled) leave(settings);
      else setFailure(message.message);
    });
  }, [provider, params, router, settings]);

  const name = isProvider(provider) ? NAMES[provider] : null;
  return (
    <SpecialPage homeHref={entryHref("axya-home")} labelledBy="connect-title" className="h-svh overflow-y-auto">
      {!name || failure ? (
        <div className="flex w-full max-w-md flex-col items-center gap-4 text-center" role="alert">
          <h1 id="connect-title" className="text-[22px] font-semibold tracking-[-0.02em] text-balance">
            {name ? `Could not connect ${name}` : "Nothing to connect here"}
          </h1>
          {failure && <p className="muted type-base text-pretty">{failure}</p>}
          <Button
            variant="primary"
            onClick={() => {
              window.close();
              router.replace(settings);
            }}
          >
            Back to Axya
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 text-center" role="status">
          <Loader glyph={<AxyaGlyph />} size="lg" label={`Connecting ${name}`} />
          <h1 id="connect-title" className="text-[22px] font-semibold tracking-[-0.02em]">
            Connecting {name}
          </h1>
        </div>
      )}
    </SpecialPage>
  );
}

export default function ConnectPage() {
  return (
    <Suspense>
      <Connect />
    </Suspense>
  );
}
