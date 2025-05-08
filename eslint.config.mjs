import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import workspaceRules from "./eslint-rules.mjs";

// Next 16 ships its rules as flat config and no longer has `next lint`, so they are spread in directly.
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-empty-object-type": "off",
    },
  },
  {
    // Visual styles come from the theme's tokens: no inline style objects with colors, radii, or shadows, and no literal colors in classes. The folders left out are the old pages, which are being replaced and deleted.
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    ignores: ["components/essentials/**", "components/libraries/**", "components/ui/**"],
    plugins: { workspace: workspaceRules },
    rules: { "workspace/css-visuals": "error" },
  },
  globalIgnores([".next/**", "out/**", "public/**", "next-env.d.ts"]),
]);
