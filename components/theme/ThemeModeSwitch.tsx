"use client";

import { useRef } from "react";
import { AnimatedIcon } from "@razzui/ui/buttons/AnimatedIcon";
import { Segmented } from "@razzui/ui/inputs/Segmented";
import type { MenuItem } from "@razzui/ui/overlays/Menu";
import { elementCenter, useThemeReveal } from "@razzui/ui/theme/ThemeToggle";
import { useAppearance } from "@razzui/ui/theme/ThemeProvider";

/* Axya has two palettes, Dark and Light (its own values, in app/globals.css), so its theme controls offer only those two, each with the sun and moon glyph that turns between them, where the kit's controls list all six of its palettes. Both switch through the kit's circular reveal (useThemeReveal). */
const AXYA_THEMES = ["dark", "light"];

/* The sun on the light palette, the moon on the dark one, as the kit's ThemeToggle draws them. */
function ThemeIcon({ theme, size = 16 }: { theme: string; size?: number }) {
  return <AnimatedIcon name="sun-moon" active={theme !== "light"} size={size} />;
}

/* Light or dark, as one segmented switch with the sun and the moon, for a settings page: choosing switches through the same circular reveal as ThemeToggle, grown from the switch. Disabled until the stored theme is known. */
export function ThemeModeSwitch({ label = "Theme" }: { label?: string }) {
  const { reveal, ready } = useThemeReveal();
  const { theme } = useAppearance();
  const frame = useRef<HTMLDivElement>(null);
  return (
    <div ref={frame} className="inline-flex">
      <Segmented
        label={label}
        value={theme === "light" ? "light" : "dark"}
        onChange={(next) => frame.current && ready && void reveal(elementCenter(frame.current), next)}
        options={[
          { value: "light", label: <span className="inline-flex items-center gap-1.5"><ThemeIcon theme="light" size={14} />Light</span>, name: "Light" },
          { value: "dark", label: <span className="inline-flex items-center gap-1.5"><ThemeIcon theme="dark" size={14} />Dark</span>, name: "Dark" },
        ]}
      />
    </div>
  );
}

/* The theme row of a profile menu: "Theme: <name>" with the moon or the sun, opening a flyout of the two themes, each with its glyph and the current one checked. The reveal grows from the row that was picked, once the menu has closed, so the snapshot does not contain the menu. */
export function useThemeMenuItem(): MenuItem {
  const { reveal, ready } = useThemeReveal();
  const { theme, themes } = useAppearance();
  const offered = themes.filter((item) => AXYA_THEMES.includes(item.id));
  const current = offered.find((item) => item.id === theme) ?? offered[0];
  return {
    id: "theme",
    label: ready ? `Theme: ${current.name}` : "Theme",
    icon: <ThemeIcon theme={current.id} />,
    disabled: !ready,
    submenu: {
      sections: [
        {
          id: "themes",
          items: offered.map((item) => ({
            id: `theme-${item.id}`,
            label: item.name,
            icon: <ThemeIcon theme={item.id} />,
            checked: item.id === theme,
            onSelect: (event?: Event) => {
              const target = event?.target as Element | null;
              const row = target?.closest("[role='menuitem']") ?? target;
              const origin = row ? elementCenter(row) : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
              window.setTimeout(() => void reveal(origin, item.id), 180);
            },
          })),
        },
      ],
    },
  };
}
