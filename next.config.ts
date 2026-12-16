import type { NextConfig } from "next";
import createMDX from "@next/mdx";
import { withSentryConfig } from "@sentry/nextjs/config";
import path from "path";

// Sent with every page: no other site may frame Axya, a file is never read as another type, browsers keep to HTTPS, a link elsewhere carries only the origin, and of the browser's devices only the microphone (dictation, recordings) is offered, to Axya alone. Fullscreen is left alone, so an embedded video player can still use it.
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), display-capture=()" },
];

const nextConfig: NextConfig = {
  // Says nothing about what the site is built with.
  poweredByHeader: false,
  // `next dev` and `next build` otherwise write AGENTS.md and CLAUDE.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // @razzui/ui ships its components as TypeScript and Tailwind source, so Next compiles it with the app.
  transpilePackages: ["@razzui/ui"],
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'github.com',
      },
    ],
  },
  // Turbopack configuration for Next.js 16
  turbopack: {
    resolveAlias: {
      // Map canvas to an empty module to ignore it in Turbopack
      canvas: path.resolve('./lib/empty-module.js'),
    },
  },
  // Keep webpack config for production builds
  webpack: (config) => {
    // Ignore canvas for both client and server
    config.resolve.alias.canvas = false;

    return config;
  },
  // A docs page with .md appended (/docs/chats.md) is that page as plain Markdown, for AI assistants and other readers of text; app/md builds the copies. Before the filesystem routes, so the docs' own [...slug] page never sees the address.
  async rewrites() {
    return {
      beforeFiles: [{ source: "/docs/:path+.md", destination: "/md/docs/:path+" }],
      afterFiles: [],
      fallback: [],
    };
  },
};

// The docs pages (content/docs, copied from the docs repository by scripts/sync-content.mjs) are MDX. Plugins are named by string, or by a file's absolute path, so they also load under Turbopack, which cannot take a function here: GFM for tables, remark-math and rehype-katex for mathematics, and lib/docs/anchors.mjs for the headings' ids, which must run before KaTeX. mdx-components.tsx draws the result.
const withMDX = createMDX({
  options: {
    remarkPlugins: [["remark-gfm"], ["remark-math"]],
    rehypePlugins: [[path.resolve("./lib/docs/anchors.mjs")], ["rehype-katex"]],
  },
});

// Sentry's build step (error reporting itself starts in instrumentation.ts and instrumentation-client.ts, and only when NEXT_PUBLIC_SENTRY_DSN is set). It uploads source maps, for readable stacks, only when SENTRY_AUTH_TOKEN (with SENTRY_ORG and SENTRY_PROJECT, which it reads itself) is set at build time, and otherwise leaves the build as it was. It sends no telemetry of its own.
export default withSentryConfig(withMDX(nextConfig), {
  silent: true,
  telemetry: false,
});
