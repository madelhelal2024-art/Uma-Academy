// Parts of a built section filled from the academy's own data when a page is
// served: the latest articles, published courses, books, and the social
// links from Site settings. A part is saved as a marker; the marker becomes
// cards here, so pages never hold a stale copy.
import { live, pageLangs, socialRow, type Page } from "./site.ts";
import { siteSettings, type State, type User } from "./domain.ts";
import { courseCatalogue } from "./courses.ts";
import { catalogue } from "./storefront.ts";

type Lang = "ar" | "en";
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Published articles in a language, pinned first.
export function postList(state: State, lang: Lang) {
  return state.rows
    .filter((r) => r.kind === "publication" && r.page?.post && live(r.page) && pageLangs(r.page).includes(lang))
    .sort((a, b) => Number(!!b.page.pinned) - Number(!!a.page.pinned));
}
export const postCategory = (p: Page | undefined, ar: boolean) => (ar ? p?.arCategory || p?.category : p?.category);
// One article's card, as the blog lists it.
export function postCard({ page, slug: key, created }: { page?: Page; slug?: string; created: string }, lang: Lang) {
  const p = page!;
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const author = p.byline || "UMA Academy";
  const heading = (ar && p.arTitle) || p.title;
  return (
    '<article class="card blog-card' +
    (p.featured ? " featured" : "") +
    '" data-category="' +
    esc(postCategory(p, ar)) +
    '"><a href="' +
    base +
    "/" +
    esc(key) +
    '">' +
    ((ar && p.arShare) || p.share ? '<img alt="" loading="lazy" src="' + esc((ar && p.arShare) || p.share) + '"/>' : "") +
    "<small>" +
    (p.featured ? '<b class="badge">' + (ar ? "مقال مميز" : "Featured") + "</b> " : "") +
    esc(postCategory(p, ar)) +
    "</small><h2>" +
    esc(heading) +
    "</h2><p>" +
    esc(ar ? p.arDescription : p.description) +
    "</p><small>" +
    esc(author) +
    ' · <time dir="ltr" datetime="' +
    esc(created.slice(0, 10)) +
    '">' +
    esc(created.slice(0, 10)) +
    "</time></small></a></article>"
  );
}
// The first cards of a catalogue's grid (the catalogue's own card design).
const firstCards = (html: string, n: number) => (html.match(/<article class="book-card[\s\S]*?<\/article>/g) || []).slice(0, n).join("");

export function fillDynamic(html: string, state: State, lang: Lang, user?: User) {
  if (!html.includes('class="lx-dyn"')) return html;
  const ar = lang === "ar";
  const empty = (what: string) => '<p class="lx-none">' + what + "</p>";
  return html.replace(
    /<div class="lx-dyn" data-dyn="(social|posts|courses|books)" data-n="(\d{1,2})" data-v="(brand|dark|light)"><\/div>/g,
    (_, kind: string, count: string, variant: string) => {
      const n = Math.max(1, Math.min(12, Number(count)));
      if (kind === "social") {
        const row = socialRow(siteSettings(state), lang);
        return row ? '<div class="lx-social lx-social-' + variant + '">' + row + "</div>" : "";
      }
      if (kind === "posts") {
        const posts = postList(state, lang).slice(0, n);
        return posts.length
          ? '<div class="grid lx-cards">' + posts.map((p) => postCard(p, lang)).join("") + "</div>"
          : empty(ar ? "لا توجد مقالات منشورة بعد." : "No articles yet.");
      }
      const cards = firstCards(kind === "courses" ? courseCatalogue(state, lang, user) : catalogue(state, lang, new Set()), n);
      return cards
        ? '<div class="store-grid lx-cards">' + cards + "</div>"
        : empty(kind === "courses" ? (ar ? "لا توجد دورات منشورة بعد." : "No published courses yet.") : ar ? "لا توجد كتب بعد." : "No books yet.");
    },
  );
}
