// Builds the dark theme from the light stylesheets, so every colour in them
// (backgrounds, text, borders, gradients) gets a dark counterpart:
//   app/portal.css                       -> app/dark.css        (platform)
//   public/v18/site.css + public/website.css -> public/dark-site.css (website)
// Rules apply under html[data-theme="dark"]. Light backgrounds turn into dark
// surfaces of the same hue, dark text turns light, light borders darken, and
// brand colours keep their hue but are lightened enough to read on dark.
// Runs before every build (npm run build); run it by hand with
// `node scripts/dark-css.mjs`.
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(ROOT + p, "utf8");

// ---- colours -------------------------------------------------------------
const named = { white: "#ffffff", black: "#000000" };
function parse(c) {
  c = c.trim().toLowerCase();
  if (named[c]) c = named[c];
  let m = /^#([0-9a-f]{3,8})$/.exec(c);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
  }
  m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (p.length >= 3 && p.slice(0, 3).every((x) => x >= 0 && x <= 255))
      return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  }
  return null;
}
function toHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return { h, s, l };
}
function fromHsl({ h, s, l }, a) {
  const f = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) r = g = b = l;
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3);
  }
  const x = (v) => Math.round(v * 255).toString(16).padStart(2, "0");
  return "#" + x(r) + x(g) + x(b) + (a < 1 ? x(a) : "");
}
// Light surfaces become dark ones. Pure white (cards, panels) becomes the
// raised surface; off-white page backgrounds sit a step darker, so cards still
// stand out. Neutral greys get a faint blue-grey cast; tints keep their hue.
function bg(c) {
  const hsl = toHsl(c);
  if (hsl.l <= 0.72) return null;
  const l = hsl.l >= 0.985 ? 0.135 : 0.085 + (1 - hsl.l) * 0.55;
  const neutral = hsl.s < 0.12 || hsl.l >= 0.985;
  return fromHsl(neutral ? { h: 0.61, s: 0.12, l } : { h: hsl.h, s: Math.min(hsl.s, 0.35), l }, c.a);
}
// Dark text becomes light; coloured text is lightened to stay readable.
function fg(c) {
  const hsl = toHsl(c);
  if (hsl.l >= 0.62) return null;
  if (hsl.s < 0.45) return fromHsl({ h: hsl.h, s: Math.min(hsl.s, 0.12), l: 0.93 - hsl.l * 0.45 }, c.a);
  return fromHsl({ h: hsl.h, s: Math.min(1, hsl.s * 0.9), l: Math.max(0.64, hsl.l + 0.25) }, c.a);
}
// Light lines become dark lines.
function line(c) {
  const hsl = toHsl(c);
  if (hsl.l <= 0.66) return null;
  return fromHsl({ h: hsl.h, s: Math.min(hsl.s, 0.3), l: 0.2 + (1 - hsl.l) * 0.35 }, c.a);
}
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;
function mapValue(value, fn) {
  let changed = false;
  const out = value.replace(COLOR, (m) => {
    const c = parse(m);
    if (!c) return m;
    const n = fn(c);
    if (!n) return m;
    changed = true;
    return n;
  });
  return changed ? out : null;
}
function darkDecl(prop, value) {
  const p = prop.toLowerCase();
  if (/^(background|background-color|background-image)$/.test(p)) return mapValue(value, bg);
  if (/^(color|caret-color|text-decoration-color|fill|stroke|-webkit-text-fill-color)$/.test(p)) return mapValue(value, fg);
  if (/^(border|border-(top|right|bottom|left|block|inline)(-(start|end))?|border(-(top|right|bottom|left))?-color|outline|outline-color|column-rule|column-rule-color)$/.test(p))
    return mapValue(value, line);
  if (p.startsWith("--")) {
    // Custom properties: decide by what the colour looks like.
    const c = parse(value);
    if (!c) return /gradient\(/.test(value) ? mapValue(value, bg) : null;
    const l = toHsl(c).l;
    if (/border|line/.test(p)) return mapValue(value, line);
    if (/ink|text|muted|fg|color/.test(p) && l < 0.62) return mapValue(value, fg);
    return l > 0.72 ? mapValue(value, bg) : l < 0.45 ? mapValue(value, fg) : null;
  }
  return null;
}

// ---- css -----------------------------------------------------------------
// A small block parser: rules, nested @media/@supports, other at-rules skipped.
function parseBlocks(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  function block() {
    const items = [];
    let buf = "";
    while (i < css.length) {
      const ch = css[i];
      if (ch === '"' || ch === "'") {
        const j = css.indexOf(ch, i + 1);
        buf += css.slice(i, j + 1);
        i = j + 1;
        continue;
      }
      if (ch === "{") {
        i++;
        const head = buf.trim();
        buf = "";
        if (/^@(media|supports|layer|container)/.test(head)) items.push({ at: head, items: block() });
        else if (head.startsWith("@")) skip();
        else items.push({ sel: head, body: body() });
        continue;
      }
      if (ch === "}") {
        i++;
        return items;
      }
      if (ch === ";" && buf.trim().startsWith("@")) {
        buf = "";
        i++;
        continue;
      }
      buf += ch;
      i++;
    }
    return items;
  }
  function body() {
    const start = i;
    let depth = 0;
    while (i < css.length) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") {
        if (!depth) break;
        depth--;
      }
      i++;
    }
    const text = css.slice(start, i);
    i++;
    return text;
  }
  function skip() {
    let depth = 1;
    while (i < css.length && depth) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
      i++;
    }
  }
  return block();
}
// The theme prefix adds no specificity (:where), so each dark rule replaces
// its own light rule and never outranks a more specific light rule that kept
// its colour (e.g. a copper primary button over a white generic button).
const DARK = ':where(html[data-theme="dark"])';
function scope(sel) {
  return sel
    .split(/,(?![^()]*\))/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      if (/^:root\b/.test(s)) return s.replace(/^:root/, ':root:where([data-theme="dark"])');
      if (/^html\b/.test(s)) return s.replace(/^html/, 'html:where([data-theme="dark"])');
      // [dir=…] and [lang=…] sit on <html> itself.
      const m = /^(\[(?:dir|lang)[^\]]*\])(.*)$/.exec(s);
      if (m) return DARK + m[1] + m[2];
      return DARK + " " + s;
    })
    .join(",");
}
function convert(items) {
  let out = "";
  for (const it of items) {
    if (it.at) {
      const inner = convert(it.items);
      if (inner) out += it.at + "{" + inner + "}\n";
      continue;
    }
    const decls = [];
    for (const d of it.body.split(/;(?![^()]*\))/)) {
      const k = d.indexOf(":");
      if (k < 0) continue;
      const prop = d.slice(0, k).trim();
      let value = d.slice(k + 1).trim();
      const imp = /!important\s*$/.test(value);
      if (imp) value = value.replace(/\s*!important\s*$/, "");
      const n = darkDecl(prop, value);
      if (n) decls.push(prop + ":" + n + (imp ? " !important" : ""));
    }
    if (decls.length) out += scope(it.sel) + "{" + decls.join(";") + "}\n";
  }
  return out;
}

const banner = "/* Generated by scripts/dark-css.mjs from the light stylesheets. Do not edit. */\n";
// Base of both themes: dark form controls and scrollbars.
const base = 'html[data-theme="dark"]{color-scheme:dark}\n';
writeFileSync(ROOT + "app/dark.css", banner + base + convert(parseBlocks(read("app/portal.css"))) + read("scripts/dark-extra-portal.css"));
writeFileSync(
  ROOT + "public/dark-site.css",
  banner + base + convert(parseBlocks(read("public/v18/site.css"))) + convert(parseBlocks(read("public/website.css"))) + read("scripts/dark-extra-site.css"),
);
console.log("dark theme written: app/dark.css, public/dark-site.css");
