// The breadcrumb of a public page. What visitors see and what search engines
// read (BreadcrumbList) are one list: the page's own visible trail where its
// design has one, completed with Home and the page itself; other pages get
// the same trail above their heading.
export type Crumb = { name: string; path: string };

const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const text = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/[›‹⌂]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
// Short names of the pages whose title is not the name in the menu.
const names: Record<string, [string, string]> = {
  "/faq": ["FAQs", "الأسئلة الشائعة"],
  "/library": ["Library", "المكتبة"],
  "/library/courses": ["Courses", "الدورات"],
  "/signup": ["Sign up", "إنشاء حساب"],
  "/placement": ["Placement Test", "تحديد المستوى"],
};

export function breadcrumb(
  html: string,
  o: { lang: "en" | "ar"; self: string; name: string; parents?: Crumb[] },
): { html: string; trail: Crumb[] } {
  const ar = o.lang === "ar",
    base = ar ? "/ar" : "",
    home = { name: ar ? "الرئيسية" : "Home", path: base || "/" };
  if (o.self === home.path) return { html, trail: [] };
  const short = names[o.self.slice(base.length)];
  const self = { name: short ? short[ar ? 1 : 0] : o.name, path: o.self };
  const start = html.indexOf("<main");
  if (start < 0) return { html, trail: [] };
  const before = html.slice(0, start),
    body = html.slice(start);
  const landmark = ' role="navigation" aria-label="' + (ar ? "مسار التنقل" : "Breadcrumb") + '"';
  const link = (c: Crumb) => '<a href="' + esc(c.path) + '">' + esc(c.name) + "</a>";
  const here = '<span aria-current="page" dir="auto">' + esc(self.name) + "</span>";

  const shown = /<(div|p) class="(crumbs?(?: [^"]*)?)">([\s\S]*?)<\/\1>/.exec(body);
  if (shown) {
    // The cart link shares the line but is not a step.
    const cart = /\s*<a class="cart-link"[\s\S]*$/.exec(shown[3])?.[0] || "";
    let steps = cart ? shown[3].slice(0, -cart.length) : shown[3];
    const trail = [...steps.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
      name: text(m[2]),
      path: m[1].replace(/&amp;/g, "&"),
    }));
    const last = text(steps.slice(steps.lastIndexOf("</a>") + (steps.includes("</a>") ? 4 : 1)));
    if (trail[0]?.path !== home.path) {
      trail.unshift(home);
      steps = link(home) + " › " + steps;
    }
    if (last) trail.push({ name: last, path: o.self });
    else if (trail[trail.length - 1].path !== o.self) {
      trail.push(self);
      steps += " › " + here;
    }
    const line = "<" + shown[1] + ' class="' + shown[2] + '"' + landmark + ">" + steps + cart + "</" + shown[1] + ">";
    return { html: before + body.slice(0, shown.index) + line + body.slice(shown.index + shown[0].length), trail };
  }
  const trail = [home, ...(o.parents || []).filter((c) => c.path !== o.self), self];
  // Above the heading, before the small line that introduces it if any.
  const heading = /(?:<(span|p|small)\b[^>]*class="[^"]*(?:eyebrow|kicker)[^"]*"[^>]*>(?:(?!<\/\1>)[\s\S])*<\/\1>\s*)?<h1\b/.exec(body);
  if (!heading) return { html, trail: [] };
  const line =
    '<div class="crumb"' + landmark + ">" + trail.slice(0, -1).map(link).join(" › ") + " › " + here + "</div>";
  return { html: before + body.slice(0, heading.index) + line + body.slice(heading.index), trail };
}
