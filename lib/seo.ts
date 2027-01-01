// Search and sharing tags added to every public page after it is drawn:
// the page's own address (canonical), its language versions (hreflang),
// sharing cards, the main picture to load first, picture sizes, and one
// JSON-LD graph describing the academy, the site, this page and its trail.
import sizes from "./imagesizes.json";
import { WHATSAPP } from "./assistant";

import type { Crumb } from "./crumbs";
export type SeoInput = {
  origin: string; // https://example.com, no trailing slash
  lang: "en" | "ar";
  // The page's path in each language it exists in, e.g. { en: "/about", ar: "/ar/about" }.
  paths: Partial<Record<"en" | "ar", string>>;
  title: string;
  description: string;
  image?: string; // absolute or site-relative
  type: "website" | "article";
  trail: Crumb[]; // the breadcrumb visitors see (lib/crumbs.ts)
  canonical?: string; // an address set by the editor, which wins
  extra?: object[]; // more schema.org nodes, e.g. a Course
  indexable: boolean;
  // From the website's settings.
  site?: { phone?: string; whatsapp?: string; email?: string; sameAs?: string[]; google?: string; bing?: string; image?: string };
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function siteOrigin(requestUrl: string) {
  const set = (process.env.ACADEMY_SITE_URL || "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^/]+$/.test(set) ? set : new URL(requestUrl).origin;
}

const abs = (origin: string, u?: string) =>
  !u ? "" : /^https?:\/\//.test(u) ? u : origin + (u.startsWith("/") ? u : "/" + u);

export function seoHead(p: SeoInput, html: string) {
  const self = p.paths[p.lang] || "/";
  const url = p.canonical ? abs(p.origin, p.canonical) : p.origin + self;
  const image = abs(p.origin, p.image) || abs(p.origin, p.site?.image) || p.origin + "/og-default.png";
  const org = p.origin + "/#organization";
  const site = p.origin + "/#website";
  const pageId = url + "#webpage";
  const trail = p.trail;
  // Social profiles: only those the page itself links to.
  const sameAs = [
    ...new Set(
      [...(p.site?.sameAs || []), ...(html.match(/https:\/\/(?:www\.)?(?:facebook|instagram|youtube|tiktok|linkedin|x|twitter)\.com\/[^"'\s<>]+/g) || []).map(
        (u) => u.replace(/&amp;/g, "&"),
      )],
    ),
  ];
  const graph: object[] = [
    {
      "@type": "EducationalOrganization",
      "@id": org,
      name: "UMA Academy",
      alternateName: "أكاديمية أمة",
      url: p.origin + "/",
      logo: { "@type": "ImageObject", url: p.origin + "/brand/logo-color.png", width: 812, height: 971 },
      ...(sameAs.length ? { sameAs } : {}),
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer service",
        ...(p.site?.phone || p.site?.whatsapp || WHATSAPP
          ? { telephone: p.site?.phone || "+" + (p.site?.whatsapp || WHATSAPP) }
          : {}),
        ...(p.site?.email ? { email: p.site.email } : {}),
        availableLanguage: ["Arabic", "English"],
      },
    },
    {
      "@type": "WebSite",
      "@id": site,
      url: p.origin + "/",
      name: "UMA Academy",
      inLanguage: ["en", "ar"],
      publisher: { "@id": org },
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: p.origin + (p.lang === "ar" ? "/ar" : "") + "/library?q={search_term_string}" },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "WebPage",
      "@id": pageId,
      url,
      name: p.title,
      ...(p.description ? { description: p.description } : {}),
      inLanguage: p.lang,
      isPartOf: { "@id": site },
      about: { "@id": org },
      primaryImageOfPage: { "@type": "ImageObject", url: image },
      ...(trail.length > 1 ? { breadcrumb: { "@id": url + "#breadcrumb" } } : {}),
    },
    ...(trail.length > 1
      ? [
          {
            "@type": "BreadcrumbList",
            "@id": url + "#breadcrumb",
            itemListElement: trail.map((c, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: c.name,
              item: abs(p.origin, c.path),
            })),
          },
        ]
      : []),
    ...faq(html, url, p.lang),
    ...(p.extra || []).map((n) => ({ ...n, mainEntityOfPage: { "@id": pageId } })),
  ];
  const alt = (["en", "ar"] as const).filter((l) => p.paths[l]);
  const tags = [
    '<link rel="canonical" href="' + esc(url) + '">',
    ...(p.indexable && alt.length > 1
      ? [
          ...alt.map((l) => '<link rel="alternate" hreflang="' + l + '" href="' + esc(p.origin + p.paths[l]) + '">'),
          '<link rel="alternate" hreflang="x-default" href="' + esc(p.origin + (p.paths.en || p.paths.ar)) + '">',
        ]
      : []),
    '<meta property="og:url" content="' + esc(url) + '">',
    '<meta property="og:site_name" content="UMA Academy">',
    '<meta property="og:locale" content="' + (p.lang === "ar" ? "ar_EG" : "en_US") + '">',
    ...(alt.length > 1 ? ['<meta property="og:locale:alternate" content="' + (p.lang === "ar" ? "en_US" : "ar_EG") + '">'] : []),
    '<meta property="og:image" content="' + esc(image) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + esc(p.title) + '">',
    ...(p.description ? ['<meta name="twitter:description" content="' + esc(p.description) + '">'] : []),
    '<meta name="twitter:image" content="' + esc(image) + '">',
    '<meta name="theme-color" content="#104f3b">',
    // Ownership checks for Google Search Console and Bing Webmaster Tools,
    // set as environment variables (the code from each tool's "HTML tag").
    ...verification(p.site),
    '<link rel="icon" href="/favicon.ico?v=2" sizes="48x48">',
    '<link rel="icon" href="/favicon-192.png" type="image/png" sizes="192x192">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    // With credentials, so a protected preview serves it too.
    '<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">',
    '<script type="application/ld+json">' +
      JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") +
      "</script>",
  ];
  // The main picture of the page is fetched first.
  const lcp = /<img\b[^>]*\bfetchpriority="high"[^>]*>/.exec(html)?.[0];
  const lcpSrc = lcp && /\bsrc="([^"]+)"/.exec(lcp)?.[1];
  if (lcpSrc) tags.push('<link rel="preload" as="image" href="' + lcpSrc + '" fetchpriority="high">');
  return tags.join("");
}

// Width and height on the site's own pictures, so the page does not jump
// while they load.
export function sizeImages(html: string) {
  // The page's first picture loads at once; the rest wait until they are near.
  const at = html.indexOf("<main");
  let first = !/<img\b[^>]*fetchpriority="high"/.test(html);
  const ready =
    at < 0
      ? html
      : html.slice(0, at) +
        html.slice(at).replace(/<img\b(?![^>]*\b(?:loading|fetchpriority)=)/g, () => {
          if (!first) return '<img loading="lazy"';
          first = false;
          return '<img fetchpriority="high"';
        });
  return ready.replace(/<img\b(?![^>]*\bwidth=)[^>]*>/g, (tag) => {
    const src = /\bsrc="([^"?#]+)/.exec(tag)?.[1];
    const wh = src && (sizes as Record<string, number[]>)[src];
    return wh ? tag.replace(/^<img\b/, '<img width="' + wh[0] + '" height="' + wh[1] + '"') : tag;
  });
}

// The questions and answers the page shows, as an FAQPage.
function faq(html: string, url: string, lang: string) {
  const plain = (v: string) =>
    v
      .replace(/<[^>]*>/g, " ")
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  const main = html.slice(Math.max(0, html.indexOf("<main")));
  // Questions drawn as open cards (the FAQ page) count as well.
  const cards = [...main.matchAll(/<article class="um-card um-answer">[\s\S]*?<h2>([\s\S]*?)<\/h2>\s*<p>([\s\S]*?)<\/p>/g)];
  const items = [...cards, ...main.matchAll(/<details\b[^>]*>\s*<summary\b[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map((m) => [plain(m[1]), plain(m[2])])
    .filter(([q, a]) => /[?؟]$/.test(q) && a);
  return items.length > 1
    ? [
        {
          "@type": "FAQPage",
          "@id": url + "#faq",
          inLanguage: lang,
          mainEntity: items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
        },
      ]
    : [];
}

function verification(site?: SeoInput["site"]) {
  const tag = (name: string, value?: string) =>
    value && /^[\w-]{10,100}$/.test(value.trim())
      ? ['<meta name="' + name + '" content="' + value.trim() + '">']
      : [];
  return [
    ...tag("google-site-verification", site?.google || process.env.GOOGLE_SITE_VERIFICATION),
    ...tag("msvalidate.01", site?.bing || process.env.BING_SITE_VERIFICATION),
  ];
}
