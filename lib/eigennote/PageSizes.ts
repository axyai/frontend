/* Page geometry and templates for Eigennote's Note settings dialog: the paper sizes at 96 DPI, the background patterns a page can carry, the preset background colors, and the template gallery. */

export type PageSizeId = "a3" | "a4" | "a5" | "letter" | "legal" | "tabloid";
export type PageOrientation = "portrait" | "landscape";
export type PageBackground = "plain" | "grid" | "lined" | "dots" | "graph";

export type PageSize = {
  id: PageSizeId;
  label: string;
  /* Portrait pixels at 96 DPI. */
  width: number;
  height: number;
};

export const pageSizes: PageSize[] = [
  { id: "a3", label: "A3 (297 × 420 mm)", width: 1123, height: 1587 },
  { id: "a4", label: "A4 (210 × 297 mm)", width: 794, height: 1123 },
  { id: "a5", label: "A5 (148 × 210 mm)", width: 559, height: 794 },
  { id: "letter", label: "Letter (8.5 × 11 in)", width: 816, height: 1056 },
  { id: "legal", label: "Legal (8.5 × 14 in)", width: 816, height: 1344 },
  { id: "tabloid", label: "Tabloid (11 × 17 in)", width: 1056, height: 1632 },
];

export function pageDimensions(
  size: PageSizeId,
  orientation: PageOrientation,
): { width: number; height: number } {
  const entry = pageSizes.find((candidate) => candidate.id === size) ?? pageSizes[1];
  return orientation === "landscape"
    ? { width: entry.height, height: entry.width }
    : { width: entry.width, height: entry.height };
}

/* A page's width over its height as a CSS aspect ratio, for a frame that shows the whole page (`aspect-(--note-page-aspect)`). */
export function pageAspect(size: PageSizeId = "a4", orientation: PageOrientation = "portrait"): string {
  const { width, height } = pageDimensions(size, orientation);
  return `${width} / ${height}`;
}

/* The new-note default as the product's settings name it (SettingsPanel's six sizes, capitalized), and the conversions to and from the ids pages and the database use. An unknown value is A4. */
export type PageDefaultSize = "A3" | "A4" | "A5" | "Letter" | "Legal" | "Tabloid";
const defaultNames: Record<PageSizeId, PageDefaultSize> = { a3: "A3", a4: "A4", a5: "A5", letter: "Letter", legal: "Legal", tabloid: "Tabloid" };

export function pageSizeIdOf(value: string): PageSizeId {
  const id = value.toLowerCase();
  return pageSizes.find((entry) => entry.id === id)?.id ?? "a4";
}

export const pageDefaultOf = (size: string): PageDefaultSize => defaultNames[pageSizeIdOf(size)];

export const pageBackgrounds: { id: PageBackground; label: string }[] = [
  { id: "plain", label: "Plain" },
  { id: "grid", label: "Grid" },
  { id: "lined", label: "Lined" },
  { id: "dots", label: "Dots" },
  { id: "graph", label: "Graph" },
];

/* Preset page colors. The id is what a ColorRow reports; the value is what the page paints. */
export const pageBackgroundColors = [
  { id: "white", name: "White", value: "#ffffff" },
  { id: "cream", name: "Cream", value: "#fdf6e3" },
  { id: "light-gray", name: "Light Gray", value: "#f3f4f6" },
  { id: "dark", name: "Dark", value: "#1e1e1e" },
  { id: "light-blue", name: "Light Blue", value: "#f0f9ff" },
  { id: "warm-yellow", name: "Warm Yellow", value: "#fef3c7" },
] as const;

/* A preset id or a custom hex resolves to the CSS color the page paints. */
export function pageColorValue(id: string): string {
  return pageBackgroundColors.find((color) => color.id === id)?.value ?? id;
}

/* The reverse: a hex that matches a preset reports the preset's id so the color row can show it checked. */
export function pageColorId(hex: string): string {
  const lower = hex.toLowerCase();
  return pageBackgroundColors.find((color) => color.value === lower)?.id ?? lower;
}

/* Patterns are drawn in a dark ink on light paper and a light ink on dark paper. */
export function isDarkPaper(color: string): boolean {
  const hex = pageColorValue(color).replace("#", "");
  if (hex.length < 6) return false;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 128;
}

export type PageTemplateCategory = "basic" | "education";

export type PageTemplate = {
  id: string;
  name: string;
  category: PageTemplateCategory;
  background: PageBackground;
  color: string;
};

export const pageTemplateCategories: {
  id: PageTemplateCategory | "all";
  label: string;
}[] = [
  { id: "all", label: "All" },
  { id: "basic", label: "Basic" },
  { id: "education", label: "Education" },
];

export const pageTemplates: PageTemplate[] = [
  { id: "blank", name: "Blank", category: "basic", background: "plain", color: "#ffffff" },
  { id: "grid", name: "Grid", category: "basic", background: "grid", color: "#ffffff" },
  { id: "lined", name: "Lined", category: "basic", background: "lined", color: "#ffffff" },
  { id: "dots", name: "Dots", category: "basic", background: "dots", color: "#ffffff" },
  { id: "graph", name: "Graph Paper", category: "basic", background: "graph", color: "#ffffff" },
  { id: "dark-grid", name: "Dark Grid", category: "basic", background: "grid", color: "#1a1a1a" },
  { id: "dark-dots", name: "Dark Dots", category: "basic", background: "dots", color: "#1a1a1a" },
  { id: "cornell-a", name: "Cornell Notes A", category: "education", background: "lined", color: "#ffffff" },
  { id: "engineering", name: "Engineering Grid", category: "education", background: "graph", color: "#fffff0" },
  { id: "cream-lined", name: "Cream Lined", category: "basic", background: "lined", color: "#fdf6e3" },
];

export type NotePageSettings = {
  background: PageBackground;
  /* A preset id from pageBackgroundColors or a custom hex. */
  color: string;
  size: PageSizeId;
  orientation: PageOrientation;
};

export const defaultNotePageSettings: NotePageSettings = {
  background: "grid",
  color: "white",
  size: "a4",
  orientation: "portrait",
};

/* Field setters the dialog calls so a page's paint keys never appear as object properties in TSX, where the css-visuals rule would read them as inline styles. */
export function withPageBackground(
  settings: NotePageSettings,
  background: PageBackground,
): NotePageSettings {
  return { ...settings, background };
}

export function withPageColor(
  settings: NotePageSettings,
  color: string,
): NotePageSettings {
  return { ...settings, color };
}

/* A template sets pattern and color together; size and orientation stay as they are. */
export function withPageTemplate(
  settings: NotePageSettings,
  template: PageTemplate,
): NotePageSettings {
  return {
    ...settings,
    background: template.background,
    color: pageColorId(template.color),
  };
}
