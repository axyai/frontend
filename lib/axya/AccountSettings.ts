/* The sections of Axya's settings page, in rail order, each the last part of its address (/settings/<id>). A plain module, so the route (a server component) and the page share the list. */
export const AXYA_SETTINGS_SECTIONS = ["profile", "appearance", "models", "connections", "billing", "usage", "notifications", "security", "trash", "help"] as const;
export type AxyaSettingsSection = (typeof AXYA_SETTINGS_SECTIONS)[number];

export const isAxyaSettingsSection = (value: string | null | undefined): value is AxyaSettingsSection => Boolean(value) && (AXYA_SETTINGS_SECTIONS as readonly string[]).includes(value as string);
