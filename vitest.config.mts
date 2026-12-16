import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/* The tests resolve the app's `@/` imports the way tsconfig.json does, so a module that imports another through `@/` can be tested without rewriting its imports. */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  /* @razzui/ui ships TypeScript and JSX source, compiled with the app's own; outside the app's tsconfig, esbuild would read its JSX as the classic runtime and ask for a React in scope, so the automatic runtime is set for every file. */
  esbuild: { jsx: "automatic" },
});
