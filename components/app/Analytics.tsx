import Script from "next/script";
import { RECORDER_SCRIPT_ID } from "@/components/app/ReplayFree";

/* Umami, Axya's own analytics, set entirely by environment: NEXT_PUBLIC_UMAMI_SCRIPT_URL (the tracker), NEXT_PUBLIC_UMAMI_WEBSITE_ID, and NEXT_PUBLIC_UMAMI_RECORDER_URL (session replays). Without the tracker's address or the website's id nothing loads. The tracker never sends a page's query string or fragment, where sign-in, invitation, unsubscribe, and connection links carry their tokens. The recorder captures the page's text, so only the public site passes `recorder`; the signed-in app, sign-in, and the operators' panel are kept out of every replay by ReplayFree. */
export function Analytics({ recorder = false }: { recorder?: boolean }) {
  const site = process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID;
  const tracker = process.env.NEXT_PUBLIC_UMAMI_SCRIPT_URL;
  const replays = process.env.NEXT_PUBLIC_UMAMI_RECORDER_URL;
  if (!site || !tracker) return null;
  return (
    <>
      <Script id="umami-tracker" src={tracker} data-website-id={site} data-exclude-search="true" data-exclude-hash="true" strategy="afterInteractive" />
      {recorder && replays && <Script id={RECORDER_SCRIPT_ID} src={replays} data-website-id={site} strategy="afterInteractive" />}
    </>
  );
}
