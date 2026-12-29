import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Lets a test build sit next to the running one.
  distDir: process.env.KIT_DIST || ".next",
  experimental: { optimizePackageImports: ["lucide-react"] },
  webpack: (config) => {
    // Browser-only build of the AI runtime: never bundle the Node versions.
    config.resolve.alias = { ...config.resolve.alias, sharp$: false, "onnxruntime-node$": false };
    return config;
  },
  // Addresses from before every tool had its own page.
  async redirects() {
    const old = (source: string, key: string, to: string) => ({ source, has: [{ type: "query" as const, key, value: "(?<x>[a-z0-9-]+)" }], missing: [{ type: "query" as const, key: "embed" }], destination: to, permanent: true });
    return [old("/tool", "id", "/:x"), old("/tools", "c", "/:x-tools")];
  },
  outputFileTracingIncludes: { "/share": ["./public/*.jpg", "./node_modules/@fontsource/fraunces/files/fraunces-latin-700-normal.woff", "./node_modules/@fontsource/inter/files/inter-latin-500-normal.woff"] },
  // The big offline engines are for the browser; the picture maker does not need them.
  outputFileTracingExcludes: { "/share": ["./public/vendor/**"] },
  async headers() {
    return [
      // Cross-origin isolation unlocks multi-core WebAssembly, so on-device AI runs several times faster.
      { source: "/:path*", headers: [{ key: "Cross-Origin-Opener-Policy", value: "same-origin" }, { key: "Cross-Origin-Embedder-Policy", value: "require-corp" }, { key: "Cross-Origin-Resource-Policy", value: "same-origin" }] },
      { source: "/vendor/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Pages that only make sense for the person using them stay out of search results.
      { source: "/:page(tool|open|ask|history|settings|workspace)", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/share", headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};

export default nextConfig;
