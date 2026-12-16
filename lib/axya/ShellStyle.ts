import { useSyncExternalStore } from "react";
import { readServerWorkspace, readWorkspace, subscribeWorkspace, updateWorkspace, type ShellVariant } from "@razzui/ui/lib/workspace";

const subscribeNothing = () => () => {};

/* Axya's shell style until the person picks another: the page lifted as a card over the sidebar. The kit's own default is docked, so app/layout.tsx writes this into the saved workspace once, before the kit's pre-paint script reads it, and the pages that draw a shell without a person (the site's previews, the signed-out pages) pass it themselves. */
export const DEFAULT_SHELL_VARIANT: ShellVariant = "floating";

/* The shell style the person picked in Settings, Appearance: the workspace store's variant (@razzui/ui/lib/workspace), which the pre-paint script in app/layout.tsx also writes onto <html>. Until hydration `ready` is false and the variant is the docked markup, so the html-level attributes draw the stored style on the first frame (the shell's not-ready rules in app/globals.css), and hydration changes nothing on screen. */
export function useShellStyle(): { variant: ShellVariant; ready: boolean } {
  const ready = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const workspace = useSyncExternalStore(subscribeWorkspace, readWorkspace, readServerWorkspace);
  return { variant: ready ? workspace.variant : "docked", ready };
}

export const setShellStyle = (variant: ShellVariant) => updateWorkspace({ variant });
