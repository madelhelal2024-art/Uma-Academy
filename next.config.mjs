import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// One version for the website's styles and scripts, from their content.
const assets = ["v18/site.css", "website.css", "dark-site.css", "website.js", "assistant.js", "store.js", "web-vitals.js", "v18/motion.js", "site-motion.js"];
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

export default {
  env: { ASSET_V: version.digest("hex").slice(0, 10) },
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 2 },
  serverExternalPackages: ["@supabase/supabase-js"],
  // Only production may be indexed. Preview and local builds stay hidden.
  async headers() {
    return process.env.VERCEL_ENV === "production"
      ? cached
      : [
          ...cached,
          {
            source: "/(.*)",
            headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
          },
        ];
  },
};
