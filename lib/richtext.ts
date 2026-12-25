// Rich text from the editor is cleaned on the server before it is stored:
// formatting survives, anything that could run code does not.
import sanitizeHtml from "sanitize-html";

const fonts =
  /^(?:\s*(?:arial|tahoma|times new roman|traditional arabic|simplified arabic|courier new|georgia|verdana|"[^"]{1,40}"|'[^']{1,40}'|sans-serif|serif|monospace)\s*,?)+$/i;
const colour =
  /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\))$/i;

const options: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "h2",
    "h3",
    "h4",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "strike",
    "del",
    "ins",
    "blockquote",
    "ul",
    "ol",
    "li",
    "a",
    "img",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "span",
    "div",
    "hr",
    "sub",
    "sup",
    "code",
    "pre",
    "font",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    img: ["src", "alt", "width"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan"],
    font: ["face", "color", "size"],
    "*": ["dir", "style"],
  },
  allowedStyles: {
    "*": {
      color: [colour],
      "background-color": [colour],
      "text-align": [/^(left|right|center|justify|start|end)$/],
      "font-family": [fonts],
      "font-size": [
        /^\d{1,3}(\.\d+)?(px|pt|em|rem|%)$/,
        /^(x-small|small|medium|large|x-large|xx-large)$/,
      ],
      "font-weight": [/^(bold|normal|[1-9]00)$/],
      "font-style": [/^(italic|normal)$/],
      "text-decoration": [/^(underline|line-through|none)$/],
      direction: [/^(rtl|ltr)$/],
      "margin-inline-start": [/^\d{1,3}px$/],
      "padding-inline-start": [/^\d{1,3}px$/],
    },
  },
  allowedSchemes: ["https", "mailto"],
  allowedSchemesByTag: { img: ["https"] },
  allowProtocolRelative: false,
  // Pictures come from the academy's files or HTTPS sources only.
  exclusiveFilter: (frame) =>
    frame.tag === "img" &&
    !/^(\/api\/files\/[0-9a-f-]{36}|https:\/\/)/i.test(frame.attribs.src || ""),
  transformTags: {
    a: (tag, attribs) => ({
      tagName: "a",
      attribs: {
        href: attribs.href || "",
        target: "_blank",
        rel: "noopener noreferrer",
      },
    }),
  },
};

// Cleaned HTML plus its plain text, for search, previews and old screens.
export function cleanRich(html: unknown, max = 60000) {
  const raw = String(html ?? "");
  if (raw.length > max * 2) throw new Error("Text is too long");
  // Let internal file pictures through the scheme filter.
  const safe = sanitizeHtml(raw, {
    ...options,
    allowedSchemesAppliedToAttributes: ["href", "cite"],
  }).trim();
  const text = sanitizeHtml(
    // A correction's mistake is not part of the text.
    safe.replace(/<del\b[^>]*>[\s\S]*?<\/del>\s*(?=<ins\b)/gi, "").replace(/<\/(p|div|h[2-4]|li|tr|blockquote)>|<br\s*\/?>/gi, "\n"),
    { allowedTags: [], allowedAttributes: {} },
  )
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (safe.length > max) throw new Error("Text is too long");
  const visible = !!text || /<(img|table|hr)\b/i.test(safe);
  return { html: visible ? safe : "", text };
}
