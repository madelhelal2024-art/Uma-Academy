// Sections built from rows, columns and elements: checked when saved, drawn
// the same on the site and in the editor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTree, cleanTree, layoutHtml, lookCss } from "../lib/layout.ts";
import { richText } from "../lib/domain.ts";
import { cleanRich } from "../lib/richtext.ts";
// The server installs this cleaner; the test does the same.
richText.clean = cleanRich;

const tree = (extra = {}) => ({
  id: "s1", kind: "section", span: "wide", look: { bg: "#f1f5e5", p: [40, 0, 40, 0] },
  children: [{
    id: "r1", kind: "row", look: {},
    children: [
      { id: "c1", kind: "col", look: {}, children: [
        { id: "e1", kind: "el", el: "heading", level: 1, ar: "مرحبًا <b>", en: "Hello", look: { color: "#104f3b", align: "center", anim: "fade-up" } },
        { id: "e2", kind: "el", el: "button", ar: "ابدأ", en: "Start", href: "/placement", look: { hide: ["mobile"] } },
        { ...extra },
      ].filter((x) => x.id) },
      { id: "c2", kind: "col", look: {}, children: [{ id: "e3", kind: "el", el: "image", src: "/v18/1.webp", alt: "pic", look: { radius: 16 } }] },
    ],
  }],
});

test("a tree draws with each part's look, escaped text and RTL links", () => {
  checkTree(tree());
  const ar = layoutHtml(tree(), "ar");
  assert.match(ar, /<h1 class="lx-h">مرحبًا &lt;b&gt;<\/h1>/);
  assert.match(ar, /class="lx-row lx-c2"/);
  assert.match(ar, /href="\/ar\/placement"/);
  assert.match(ar, /\[data-lx="e1"\]\{color:#104f3b;text-align:center\}/);
  assert.match(ar, /@media \(max-width:600px\)\{\[data-lx="e2"\]\{display:none!important\}\}/);
  assert.match(ar, /lx-anim lx-fade-up/);
  assert.match(layoutHtml(tree(), "en"), /href="\/placement"/);
  // Start and end spacing follow the page's direction.
  assert.equal(lookCss({ p: [1, 2, 3, 4] }, true), "padding:1px 4px 3px 2px");
  assert.equal(lookCss({ p: [1, 2, 3, 4] }, false), "padding:1px 2px 3px 4px");
});

test("unsafe values are refused when saved and dropped when drawn", () => {
  const bad = (patch) => assert.throws(() => checkTree(patch(tree())));
  bad((t) => ((t.look.bg = "red;}body{display:none"), t));
  bad((t) => ((t.children[0].children[0].children[1].href = "javascript:alert(1)"), t));
  bad((t) => ((t.children[0].children[0].children[0].look.cls = 'x" onclick="y'), t));
  bad((t) => ((t.children[0].kind = "col"), t));
  bad((t) => ((t.children[0].children = Array.from({ length: 7 }, (_, i) => ({ id: "c" + i, kind: "col", look: {}, children: [] }))), t));
  bad((t) => ((t.children[0].children[1].children[0].src = "javascript:x"), t));
  assert.equal(lookCss({ bg: "red;}body{x" }), "");
});

test("rich text keeps only safe formatting", () => {
  const t = tree({ id: "e9", kind: "el", el: "rich", ar: '<p onclick="x">نص <script>alert(1)</script><strong>قوي</strong></p>', en: "", look: {} });
  checkTree(t);
  const clean = JSON.stringify(cleanTree(t));
  assert.ok(!clean.includes("script"));
  assert.ok(!clean.includes("onclick"));
  assert.ok(clean.includes("<strong>قوي</strong>"));
});

test("phase two elements: content blocks draw escaped, and their values are checked", async () => {
  const el = (n) => ({ id: "s", kind: "section", look: {}, children: [{ id: "r", kind: "row", look: {}, children: [{ id: "c", kind: "col", look: {}, children: [{ id: "e", kind: "el", look: {}, ...n }] }] }] });
  const html = (n, lang = "ar") => { checkTree(el(n)); return layoutHtml(el(n), lang); };
  assert.match(html({ el: "faq", ar: "سؤال <b>؟ | جواب" }), /<details><summary>سؤال &lt;b&gt;؟<\/summary><p>جواب<\/p><\/details>/);
  assert.match(html({ el: "pricing", ar: "الأساسية\n40$\nميزة", href: "/pricing" }), /<h3>الأساسية<\/h3><p class="lx-amount">40\$<\/p><ul><li>ميزة<\/li><\/ul><a class="btn" href="\/ar\/pricing">اشترك الآن/);
  assert.match(html({ el: "progress", ar: "تقدّم", value: 140 }), /<b>100%<\/b>/);
  assert.match(html({ el: "testimonial", ar: "رائع", alt: "سارة", value: 4 }), /★★★★☆/);
  assert.match(html({ el: "gallery", items: ["/api/files/a1", "https://x.test/b.jpg"] }), /lx-gallery.*\/api\/files\/a1.*x\.test\/b\.jpg/);
  assert.match(html({ el: "map", ar: "القاهرة" }), /google\.com\/maps\?q=%D8%A7/);
  const future = new Date(Date.now() + 2 * 864e5 + 3600e3).toISOString();
  assert.match(html({ el: "countdown", date: future }), /data-until="[^"]+".*<b data-u="d">2<\/b>/);
  assert.match(html({ el: "posts", value: 4 }), /<div class="lx-dyn" data-dyn="posts" data-n="4" data-v="brand"><\/div>/);
  for (const bad of [{ el: "gallery", items: ["javascript:alert(1)"] }, { el: "countdown", date: "soon" }, { el: "social", variant: "red" }, { el: "counter", value: -1 }])
    assert.throws(() => checkTree(el(bad)));
});


test("phase three elements: styles, icons and QR codes are drawn from known values only", () => {
  const el = (n) => ({ id: "s", kind: "section", look: {}, children: [{ id: "r", kind: "row", look: {}, children: [{ id: "c", kind: "col", look: {}, children: [{ id: "e", kind: "el", look: {}, ...n }] }] }] });
  const html = (n) => { checkTree(el(n)); return layoutHtml(el(n), "en"); };
  assert.match(html({ el: "button", en: "Go", href: "/x", variant: "outline" }), /class="btn lx-btn lx-btn-outline"/);
  assert.match(html({ el: "image", src: "/v18/1.webp", variant: "circle" }), /class="lx-img lx-img-circle"/);
  assert.match(html({ el: "icon", variant: "heart", value: 64 }), /<svg[^>]+width="64"[^>]*>.*<path d="/);
  const qr = html({ el: "qr", en: "https://www.uma-academy.example", value: 200 });
  assert.match(qr, /<div class="lx-qr"><svg[^>]+width="200".*<path fill="#111" d="M/);
  for (const bad of [{ el: "button", variant: "brand" }, { el: "icon", variant: 'skull" onload="x' }, { el: "image", variant: "circle;}" }, { el: "qr", en: "x".repeat(700) }])
    assert.throws(() => checkTree(el(bad)));
});
