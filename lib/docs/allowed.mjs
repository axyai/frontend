// The components a docs page may use, with the attributes each takes. scripts/sync-content.mjs refuses a page that uses anything else, and components/products/axya/site/DocsMdx.tsx draws them. The docs repository's own checker (docs/scripts/check.mjs) keeps a copy of this list; change both together.

/** For each component: its attributes (`true` for any text, a list for one of those values), the ones it must have, and the component it must sit inside. */
export const allowedComponents = {
  Callout: { attributes: { kind: ["note", "tip", "warning"], title: true }, required: [] },
  Steps: { attributes: {}, required: [] },
  Step: { attributes: { title: true }, required: ["title"], parent: "Steps" },
  Shortcuts: { attributes: {}, required: [] },
  Shortcut: { attributes: { keys: true, where: true }, required: ["keys"], parent: "Shortcuts" },
};
