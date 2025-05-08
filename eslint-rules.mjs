/* A literal color written into a class (`bg-[#0b0b0b]`, `text-[rgb(0_0_0)]`, `border-[oklch(0.5_0_0)]`): colors come from the theme's tokens (`bg-surface`, `text-(--muted-foreground)`, `bg-[color-mix(in_oklch,var(--surface)_70%,transparent)]`). */
const literalColor = /\[[^\]]*(?:#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\()[^\]]*\]/;
const visualProperties = new Set([
  "color",
  "background",
  "backgroundColor",
  "borderColor",
  "borderRadius",
  "boxShadow",
  "textShadow",
  "outlineColor",
  "fill",
  "stroke",
  "opacity",
  "animation",
  "transition",
]);

const rules = {
  rules: {
    "css-visuals": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          color:
            "'{{value}}' writes a literal color; use the theme's tokens (bg-surface, text-muted-foreground, var(--token)) so every palette applies.",
          property:
            "Put '{{value}}' in the element's Tailwind classes (or a shared class in app/globals.css), never an inline style.",
        },
      },
      create(context) {
        function check(node, text) {
          for (const token of text.split(/\s+/)) {
            if (literalColor.test(token) && !token.includes("var("))
              context.report({
                node,
                messageId: "color",
                data: { value: token },
              });
          }
        }
        /* Values of properties that name data, never classes: `{ id: "outline" }` is a section id, not the outline utility. */
        const dataKeys = new Set(["id", "key", "value"]);
        const isDataValue = (node) =>
          node.parent?.type === "Property" &&
          node.parent.value === node &&
          dataKeys.has(node.parent.key.name ?? node.parent.key.value);
        return {
          Literal(node) {
            // A module specifier ("border-beam") names a package, not a class.
            if (node.parent?.type === "ImportDeclaration" || node.parent?.type === "ExportNamedDeclaration" || node.parent?.type === "ExportAllDeclaration") return;
            if (typeof node.value === "string" && !isDataValue(node)) check(node, node.value);
          },
          TemplateElement(node) {
            check(node, node.value.raw);
          },
          Property(node) {
            // Destructuring binds component props; it does not define inline styles.
            if (node.parent.type !== "ObjectExpression") return;
            const key = node.key.name ?? node.key.value;
            if (visualProperties.has(key))
              context.report({
                node,
                messageId: "property",
                data: { value: key },
              });
          },
        };
      },
    },
  },
};

export default rules;
