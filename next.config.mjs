import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// One version for the website's styles and scripts, from their content.
const assets = ["v18/site.css", "website.css", "dark-site.css", "website.js", "assistant.js", "store.js", "web-vitals.js", "v18/motion.js", "site-motion.js", "install.js", "install.css"];
const version = createHash("sha256");
for (const f of assets) version.update(readFileSync(new URL("./public/" + f, import.meta.url)));
const cached = [
  // Styles and scripts asked for with their version never change.
  ...assets.map((f) => ({
    source: "/" + f,
    has: [{ type: "query", key: "v" }],
    headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
  })),
  // Pictures and fonts keep their names, so they are checked again monthly.
  ...["/v18/:file(.+\\.webp)", "/brand/:file*", "/fonts/:file*", "/board/fonts/:file*"].map((source) => ({
    source,
    headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }],
  })),
];

// The real site, open to search engines: Vercel's production, or a package
// made with --live (scripts/monsterasp/package.mjs). Fixed when building.
const live = process.env.VERCEL_ENV === "production" || process.env.ACADEMY_LIVE === "1";
// A package for our own server. Vercel adds the security headers of
// vercel.json itself; there, Next.js sends the same ones.
const server = process.env.ACADEMY_BUILD === "server";
const security = server
  ? JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8").replaceAll(" https://vercel.live", "")).headers
  : [];

export default {
  ...(server ? { output: "standalone" } : {}),
  env: { ASSET_V: version.digest("hex").slice(0, 10), ACADEMY_LIVE: live ? "1" : "" },
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 2 },
  serverExternalPackages: ["@supabase/supabase-js", "pg"],
  // Only production may be indexed. Preview and local builds stay hidden.
  async headers() {
    return live
      ? [...security, ...cached]
      : [
          ...security,
          ...cached,
          {
            source: "/(.*)",
            headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
          },
        ];
  },
};
