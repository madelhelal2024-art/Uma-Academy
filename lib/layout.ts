// Pages built from parts: a section holds rows, a row holds one to six
// columns, a column holds elements (headings, text, buttons, pictures,
// video, lists, dividers, spaces). The same functions check a tree when it
// is saved and draw it, on the website and in the visual editor, so both
// always match.
import { check, choice, safeUrl, str, richText as richCleaner } from "./domain.ts";
import { embedUrl } from "./embed.ts";
import QRCode from "qrcode";
import {
  Star, Heart, Check, CircleCheck, Award, BookOpen, GraduationCap, Users, User, Clock, Calendar, Video, Mic, Headphones,
  Globe, Mail, Phone, MessageCircle, MapPin, Shield, ShieldCheck, Sparkles, Lightbulb, Target, Trophy, Gift, Rocket,
  Smile, ThumbsUp, Zap, Laptop, Smartphone, Pencil, NotebookPen, Library, Languages, Moon, Sun, Leaf, Home, Play,
  Download, ArrowRight, ArrowLeft, Infinity as InfinityIcon, ChartLine, Puzzle, Brain, HandHeart,
} from "lucide";

// The icon library: a curated set (lucide, ISC licence), drawn as SVG.
export const ICONS: Record<string, any> = {
  star: Star, heart: Heart, check: Check, "circle-check": CircleCheck, award: Award, book: BookOpen, graduation: GraduationCap,
  users: Users, user: User, clock: Clock, calendar: Calendar, video: Video, mic: Mic, headphones: Headphones, globe: Globe,
  mail: Mail, phone: Phone, chat: MessageCircle, pin: MapPin, shield: Shield, "shield-check": ShieldCheck, sparkles: Sparkles,
  idea: Lightbulb, target: Target, trophy: Trophy, gift: Gift, rocket: Rocket, smile: Smile, "thumbs-up": ThumbsUp, zap: Zap,
  laptop: Laptop, phone2: Smartphone, pencil: Pencil, notebook: NotebookPen, library: Library, languages: Languages, moon: Moon,
  sun: Sun, leaf: Leaf, home: Home, play: Play, download: Download, "arrow-right": ArrowRight, "arrow-left": ArrowLeft,
  infinity: InfinityIcon, chart: ChartLine, puzzle: Puzzle, brain: Brain, care: HandHeart,
};
export const ICON_NAMES = Object.keys(ICONS);
export const BUTTON_STYLES = ["primary", "secondary", "outline", "dark", "green", "red", "pill", "link"];
export const IMAGE_STYLES = ["plain", "rounded", "circle", "shadow", "framed"];
export const variantsOf = (el?: string) =>
  el === "button" ? BUTTON_STYLES : el === "image" ? IMAGE_STYLES : el === "icon" ? ICON_NAMES : el === "social" ? ["brand", "dark", "light"] : [];
export const defaultVariant = (el?: string) => variantsOf(el)[0] || "";
const attr = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function iconSvg(name: string, size = 40): string {
  const node = ICONS[name] || ICONS.star;
  const body = (node as [string, Record<string, string>][])
    .map(([tag, a]) => "<" + tag + Object.entries(a).map(([k, v]) => " " + k + '="' + attr(v) + '"').join("") + "/>")
    .join("");
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + "</svg>";
}
// A QR code as SVG (dark squares on white), for a link or any text.
export function qrSvg(text: string, size = 160): string {
  const q = QRCode.create(text || " ", { errorCorrectionLevel: "M" });
  const n = q.modules.size;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.modules.get(x, y)) d += "M" + (x + 4) + " " + (y + 4) + "h1v1h-1z";
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + (n + 8) + " " + (n + 8) + '" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="100%" height="100%" fill="#fff"/><path fill="#111" d="' + d + '"/></svg>';
}

export type Look = {
  bg?: string;
  grad?: string; // a second colour: the background becomes a gradient
  bgImage?: string;
  color?: string;
  align?: string;
  size?: number;
  weight?: string;
  width?: number; // a picture's or a button's width, in %
  m?: number[]; // margin: top, end, bottom, start
  p?: number[]; // padding: top, end, bottom, start
  radius?: number;
  borderStyle?: string;
  borderWidth?: number;
  borderColor?: string;
  shadow?: string;
  hide?: string[];
  cls?: string;
  anim?: string;
};
export type ElementKind =
  | "heading" | "subheading" | "paragraph" | "rich" | "list" | "button" | "image" | "video" | "divider" | "spacer"
  // Phase two: content blocks, and parts filled from the academy's own data.
  | "faq" | "testimonial" | "gallery" | "slider" | "pricing" | "countdown" | "progress" | "counter" | "map"
  | "social" | "posts" | "courses" | "books" | "qr" | "icon";
export type Node = {
  id: string;
  kind: "section" | "row" | "col" | "el";
  el?: ElementKind;
  look: Look;
  ar?: string;
  en?: string;
  href?: string;
  src?: string;
  alt?: string;
  level?: number; // a heading's level, 1 to 3
  span?: string; // a section's width: full, wide, medium, small
  items?: string[]; // pictures of a gallery or a slider
  date?: string; // a countdown's end (ISO)
  value?: number; // a percentage, a number, a star rating, or how many cards
  variant?: string; // a style choice (social icons)
  children?: Node[];
};
export const ELEMENTS: ElementKind[] = [
  "heading", "subheading", "paragraph", "rich", "list", "button", "image", "video", "divider", "spacer",
  "faq", "testimonial", "gallery", "slider", "pricing", "countdown", "progress", "counter", "map",
  "social", "posts", "courses", "books", "qr", "icon",
];
// Parts the server fills from the academy's data when the page is served.
export const DYNAMIC: ElementKind[] = ["social", "posts", "courses", "books"];
export const SOCIAL_STYLES = ["brand", "dark", "light"];
export const ANIMATIONS = ["fade-up", "fade-in", "zoom-in", "slide-start", "slide-end"];
type Locale = "ar" | "en";

const hex = /^#[0-9a-f]{6}$/i;
const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Checks a section's tree as it is saved: kinds in their places, known
// values only, safe links, and a size limit.
export function checkTree(root: Node) {
  let count = 0;
  const walk = (n: Node, depth: number) => {
    check(n && typeof n === "object" && ++count <= 600, "This section is too large", 400);
    check(typeof n.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(n.id), "Invalid part", 400);
    const want = ["section", "row", "col", "el"][depth];
    check(n.kind === want, "Parts go section, row, column, element", 400);
    checkLook(n.look || {});
    if (n.kind === "section") n.span = choice(n.span || "wide", ["full", "wide", "medium", "small"]);
    if (n.kind === "row") check(Array.isArray(n.children) && n.children.length >= 1 && n.children.length <= 6, "A row has one to six columns", 400);
    if (n.kind === "el") {
      choice(n.el, ELEMENTS);
      str(n.ar, n.el === "rich" ? 30000 : 4000);
      str(n.en, n.el === "rich" ? 30000 : 4000);
      str(n.alt, 300);
      if (n.href) safeUrl(n.href);
      if (n.src) {
        if (n.el === "video") check(!!embedUrl(n.src) || /^(\/api\/files\/|https:\/\/)/.test(n.src), "Use a YouTube or Vimeo link, or an uploaded video", 400);
        else safeUrl(n.src);
      }
      if (n.level != null) check([1, 2, 3].includes(n.level), "Invalid heading level", 400);
      if (n.items != null) {
        check(Array.isArray(n.items) && n.items.length <= 24, "Up to 24 pictures", 400);
        n.items.forEach((u) => safeUrl(u));
      }
      if (n.date != null) check(typeof n.date === "string" && n.date.length <= 40 && !isNaN(Date.parse(n.date)), "Invalid date", 400);
      if (n.value != null) check(Number.isFinite(n.value) && n.value >= 0 && n.value <= 10000000, "Invalid number", 400);
      if (n.variant != null) choice(n.variant, variantsOf(n.el));
      if (n.el === "qr") check(String(n.ar || n.en || "").length <= 600, "The QR text is too long", 400);
      check(!n.children?.length, "Elements hold no parts", 400);
      return;
    }
    check(Array.isArray(n.children) && n.children.length <= 40, "Too many parts", 400);
    for (const c of n.children!) walk(c, depth + 1);
  };
  walk(root, 0);
}
function checkLook(z: Look) {
  for (const c of [z.bg, z.grad, z.color, z.borderColor]) if (c) check(hex.test(c), "Invalid colour", 400);
  if (z.bgImage) safeUrl(z.bgImage);
  if (z.align) choice(z.align, ["start", "center", "end", "justify"]);
  if (z.weight) choice(z.weight, ["400", "600", "700", "800"]);
  if (z.borderStyle) choice(z.borderStyle, ["none", "solid", "dashed", "dotted"]);
  if (z.shadow) choice(z.shadow, ["none", "soft", "raised"]);
  if (z.anim) choice(z.anim, ANIMATIONS);
  for (const n of [z.size, z.radius, z.borderWidth, z.width])
    if (n != null) check(Number.isFinite(n) && n >= 0 && n <= 400, "Invalid size", 400);
  for (const box of [z.m, z.p])
    if (box != null) check(Array.isArray(box) && box.length === 4 && box.every((n) => Number.isFinite(n) && n >= -200 && n <= 400), "Invalid spacing", 400);
  if (z.hide) for (const t of z.hide) choice(t, ["desktop", "tablet", "mobile"]);
  if (z.cls) check(/^[A-Za-z][\w -]{0,80}$/.test(z.cls), "Use letters, digits and dashes in class names", 400);
}
// Rich text keeps only safe formatting; done when saved and again when shown.
export function cleanTree(n: Node): Node {
  if (n.kind === "el" && n.el === "rich")
    return { ...n, ar: richCleaner.clean(n.ar || "", 30000).html, en: richCleaner.clean(n.en || "", 30000).html };
  return n.children ? { ...n, children: n.children.map(cleanTree) } : n;
}

// A part's look as CSS declarations (values were checked when saved; they
// are checked again here, so a bad value is dropped, never written).
export function lookCss(z: Look = {}, rtl = false): string {
  const out: string[] = [];
  const col = (c?: string) => (c && hex.test(c) ? c : "");
  const num = (n?: number) => (n != null && Number.isFinite(n) ? n : null);
  if (col(z.bg) && col(z.grad)) out.push("background:linear-gradient(135deg," + z.bg + "," + z.grad + ")");
  else if (col(z.bg)) out.push("background-color:" + z.bg);
  if (z.bgImage && /^(\/|https:\/\/)[^"'()\s]+$/.test(z.bgImage))
    out.push("background-image:url(" + z.bgImage + ");background-size:cover;background-position:center");
  if (col(z.color)) out.push("color:" + z.color);
  if (z.align && ["start", "center", "end", "justify"].includes(z.align)) out.push("text-align:" + z.align);
  if (num(z.size)) out.push("font-size:" + z.size + "px");
  if (z.weight && /^[4-8]00$/.test(z.weight)) out.push("font-weight:" + z.weight);
  if (num(z.width)) out.push("width:" + Math.min(100, z.width!) + "%");
  const box = (name: string, b?: number[]) => {
    if (!Array.isArray(b) || b.length !== 4 || !b.every((n) => Number.isFinite(n))) return;
    // Start and end follow the page's direction.
    const [t, e, bt, s] = b;
    out.push(name + ":" + t + "px " + (rtl ? s : e) + "px " + bt + "px " + (rtl ? e : s) + "px");
  };
  box("margin", z.m);
  box("padding", z.p);
  if (num(z.radius) != null) out.push("border-radius:" + z.radius + "px");
  if (z.borderStyle && z.borderStyle !== "none" && ["solid", "dashed", "dotted"].includes(z.borderStyle))
    out.push("border:" + (num(z.borderWidth) ?? 1) + "px " + z.borderStyle + " " + (col(z.borderColor) || "#d9d5dc"));
  if (z.shadow === "soft") out.push("box-shadow:0 6px 20px #20263c18");
  if (z.shadow === "raised") out.push("box-shadow:0 14px 40px #20263c2e");
  return out.join(";");
}
const hideCss = (sel: string, hide: string[] = []) =>
  [
    ["desktop", "(min-width:1001px)"],
    ["tablet", "(min-width:601px) and (max-width:1000px)"],
    ["mobile", "(max-width:600px)"],
  ]
    .filter(([k]) => hide.includes(k))
    .map(([, m]) => "@media " + m + "{" + sel + "{display:none!important}}")
    .join("");

// One element's HTML.
export function elementHtml(n: Node, lang: Locale): string {
  const text = (lang === "ar" ? n.ar : n.en) || n.ar || n.en || "";
  const t = esc(text);
  const href = n.href && /^(\/|https:\/\/|mailto:|tel:|#)/.test(n.href) ? esc(lang === "ar" && n.href.startsWith("/") && !/^\/(ar|lms|login|api)(\/|$)/.test(n.href) ? "/ar" + (n.href === "/" ? "" : n.href) : n.href) : "";
  const src = n.src && /^(\/|https:\/\/)/.test(n.src) ? esc(n.src) : "";
  switch (n.el) {
    case "heading": {
      const h = "h" + (n.level || 2);
      return "<" + h + ' class="lx-h">' + t + "</" + h + ">";
    }
    case "subheading":
      return '<p class="lx-sub">' + t + "</p>";
    case "paragraph":
      return '<p class="lx-p">' + t.replace(/\n/g, "<br>") + "</p>";
    case "rich":
      return '<div class="lx-rich">' + (typeof window === "undefined" ? richCleaner.clean(text, 30000).html : text) + "</div>";
    case "list":
      return '<ul class="lx-list">' + text.split("\n").filter((x) => x.trim()).map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul>";
    case "button":
      return '<a class="btn lx-btn' + (n.variant && BUTTON_STYLES.includes(n.variant) && n.variant !== "primary" ? " lx-btn-" + n.variant : "") + '" href="' + (href || "#") + '">' + t + "</a>";
    case "image": {
      const look = n.variant && IMAGE_STYLES.includes(n.variant) && n.variant !== "plain" ? " lx-img-" + n.variant : "";
      const img = src ? '<img class="lx-img' + look + '" loading="lazy" src="' + src + '" alt="' + esc(n.alt) + '"/>' : '<div class="lx-empty">🖼</div>';
      return href ? '<a href="' + href + '">' + img + "</a>" : img;
    }
    case "video": {
      const e = embedUrl(n.src);
      if (e) return '<div class="lx-video"><iframe src="' + esc(e) + '" title="' + esc(n.alt || "Video") + '" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>';
      return src ? '<video class="lx-video-file" controls preload="metadata" src="' + src + '"></video>' : '<div class="lx-empty">▶</div>';
    }
    case "divider":
      return '<hr class="lx-hr"/>';
    case "spacer":
      return '<div class="lx-space" aria-hidden="true"></div>';
    case "faq":
      // One question per line: "Question | Answer".
      return (
        '<div class="lx-faq">' +
        lines(text)
          .map((l) => {
            const [q, ...a] = l.split("|");
            return "<details><summary>" + esc(q.trim()) + "</summary><p>" + esc(a.join("|").trim()) + "</p></details>";
          })
          .join("") +
        "</div>"
      );
    case "testimonial": {
      const stars = Math.min(5, Math.round(n.value || 0));
      return (
        '<figure class="lx-quote">' +
        (stars ? '<p class="lx-stars" aria-label="' + stars + '/5">' + "★".repeat(stars) + "☆".repeat(5 - stars) + "</p>" : "") +
        "<blockquote>" + t.replace(/\n/g, "<br>") + "</blockquote><figcaption>" +
        (src ? '<img src="' + src + '" alt="" loading="lazy"/>' : "") +
        "<span>" + esc(n.alt) + "</span></figcaption></figure>"
      );
    }
    case "gallery":
    case "slider": {
      const pics = (n.items || []).filter((u) => /^(\/|https:\/\/)/.test(u));
      if (!pics.length) return '<div class="lx-empty">🖼 🖼 🖼</div>';
      const imgs = pics.map((u, i) =>
        n.el === "gallery"
          ? '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="" loading="lazy"/></a>'
          : '<img src="' + esc(u) + '" alt="' + esc((n.alt || "") + " " + (i + 1)) + '" loading="lazy"/>',
      );
      return n.el === "gallery"
        ? '<div class="lx-gallery">' + imgs.join("") + "</div>"
        : '<div class="lx-slider" tabindex="0" role="region" aria-label="' + esc(n.alt || "Slider") + '">' + imgs.join("") + "</div>";
    }
    case "pricing": {
      // Lines: plan name, price, then one feature per line.
      const [name = "", price = "", ...features] = lines(text);
      const cta = n.alt || (lang === "ar" ? "اشترك الآن" : "Get started");
      return (
        '<div class="lx-price"><h3>' + esc(name) + '</h3><p class="lx-amount">' + esc(price) + "</p><ul>" +
        features.map((f) => "<li>" + esc(f) + "</li>").join("") +
        '</ul><a class="btn" href="' + (href || "#") + '">' + esc(cta) + "</a></div>"
      );
    }
    case "countdown": {
      const until = n.date && !isNaN(Date.parse(n.date)) ? new Date(n.date).toISOString() : "";
      // The time left when the page is made; the website's script keeps it running.
      let left = Math.max(0, Math.floor(((until ? Date.parse(until) : 0) - Date.now()) / 1000));
      const parts: Record<string, number> = { d: Math.floor(left / 86400), h: Math.floor((left % 86400) / 3600), m: Math.floor((left % 3600) / 60), s: left % 60 };
      left = 0;
      const unit = (k: string, ar: string, en: string) => '<span><b data-u="' + k + '">' + parts[k] + "</b><small>" + (lang === "ar" ? ar : en) + "</small></span>";
      return (
        '<div class="lx-countdown" data-until="' + until + '">' +
        unit("d", "يوم", "days") + unit("h", "ساعة", "hours") + unit("m", "دقيقة", "minutes") + unit("s", "ثانية", "seconds") +
        "</div>" + (t ? '<p class="lx-cd-note">' + t + "</p>" : "")
      );
    }
    case "progress": {
      const v = Math.max(0, Math.min(100, Math.round(n.value || 0)));
      return '<div class="lx-progress"><p><span>' + t + "</span><b>" + v + '%</b></p><i role="progressbar" aria-valuenow="' + v + '" aria-valuemin="0" aria-valuemax="100" aria-label="' + t + '"><em style="width:' + v + '%"></em></i></div>';
    }
    case "counter": {
      const v = Math.round(n.value || 0);
      return '<div class="lx-counter"><b data-count="' + v + '">' + v.toLocaleString("en") + "</b><span>" + esc(n.alt) + "</span><p>" + t + "</p></div>";
    }
    case "map": {
      const q = (text || "").trim();
      return q
        ? '<div class="lx-map"><iframe src="https://www.google.com/maps?q=' + encodeURIComponent(q) + '&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="' + esc(q) + '"></iframe></div>'
        : '<div class="lx-empty">📍</div>';
    }
    case "qr": {
      const v = Math.max(80, Math.min(400, Math.round(n.value || 160)));
      return (text || "").trim() ? '<div class="lx-qr">' + qrSvg(text.trim(), v) + "</div>" : '<div class="lx-empty">▦</div>';
    }
    case "icon": {
      const v = Math.max(16, Math.min(160, Math.round(n.value || 48)));
      return '<div class="lx-icon">' + iconSvg(n.variant && ICONS[n.variant] ? n.variant : "star", v) + (t ? "<span>" + t + "</span>" : "") + "</div>";
    }
    case "social":
    case "posts":
    case "courses":
    case "books":
      // Filled by the server from the academy's data when the page is served.
      return (
        '<div class="lx-dyn" data-dyn="' + n.el + '" data-n="' + Math.max(1, Math.min(12, Math.round(n.value || 3))) + '" data-v="' +
        esc(n.variant && SOCIAL_STYLES.includes(n.variant) ? n.variant : "brand") + '"></div>'
      );
  }
  return "";
}
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

// A whole section's HTML, with each part's look in one style sheet.
export function layoutHtml(root: Node, lang: Locale): string {
  const rtl = lang === "ar";
  const css: string[] = [];
  const draw = (n: Node): string => {
    const sel = '[data-lx="' + n.id + '"]';
    const look = lookCss(n.look, rtl);
    if (look) css.push(sel + "{" + look + "}");
    css.push(hideCss(sel, n.look?.hide));
    const cls = (n.look?.cls ? " " + esc(n.look.cls) : "") + (n.look?.anim ? " lx-anim lx-" + esc(n.look.anim) : "");
    const kids = (n.children || []).map(draw).join("");
    if (n.kind === "section")
      return '<section class="lx-sec' + cls + '" data-lx="' + n.id + '"><div class="lx-in lx-' + esc(n.span || "wide") + '">' + kids + "</div></section>";
    if (n.kind === "row") return '<div class="lx-row lx-c' + (n.children?.length || 1) + cls + '" data-lx="' + n.id + '">' + kids + "</div>";
    if (n.kind === "col") return '<div class="lx-col' + cls + '" data-lx="' + n.id + '">' + kids + "</div>";
    return '<div class="lx-el lx-e-' + n.el + cls + '" data-lx="' + n.id + '">' + elementHtml(n, lang) + "</div>";
  };
  const html = draw(root);
  return "<style>" + css.filter(Boolean).join("") + "</style>" + html;
}
