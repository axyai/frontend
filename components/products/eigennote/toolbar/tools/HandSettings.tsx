"use client";

import { QuickHint } from "@/components/products/eigennote/toolbar/SettingControls";

/* The Hand has no settings popover in Eigennote; its quick row says how the tool is used. */
export function HandQuickSettings() {
  return <QuickHint>Drag to pan canvas</QuickHint>;
}
