import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  outputFileTracingRoot: process.cwd(),
  // Keep build-time checking on the compiler API supported by TypeScript 5.
  experimental: { useTypeScriptCli: false },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        // Everything is private by default. Build files are already immutable
        // and published photographs set their own rule.
        source:
          "/((?!_next/static/|photographs/|activities/|brand/|api/publicaciones/).*)",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/:folder(photographs|activities|brand)/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};
export default config;
