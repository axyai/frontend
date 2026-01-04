"use client";

import { QuickHint } from "@/components/products/eigennote/toolbar/SettingControls";

/* Images has no settings popover in Eigennote; its quick row says how the tool is used. */
export function ImageQuickSettings() {
  return <QuickHint>Click canvas to place image</QuickHint>;
}
