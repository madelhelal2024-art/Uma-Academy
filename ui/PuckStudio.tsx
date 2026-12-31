"use client";
// The visual page editor, built on Puck. It edits the same sections the site
// already renders (the approved design's sections and the basic ones), so a
// page made by hand or by the assistant stays editable here, and the canvas
// draws each section with the site's own renderer, header, footer and
// identity. Text is edited per language; pictures, links and the section's
// look are shared.
import "@puckeditor/core/puck.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Puck, type Config, type Data, type Fields } from "@puckeditor/core";
import { ArrowLeft, Save, ExternalLink, Upload, Send } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { api } from "./api";
import { LAYOUT_TYPES, ROW_TYPES, PRESET_TYPES, type Saved, itemToNode, layoutComponents, newId, nodeToItem } from "./PuckLayout";
import { blockHtml, block as newBlock, brandCss, dict, esc, extras, templates, type Block, type Locale, type Page } from "../lib/site";
import type { Brand } from "../lib/domain";

type Props = Record<string, any>;
const SITE_CSS = ["/v18/site.css", "/website.css"];

// Page groups for the component list, named as the dashboard names them.
const groups: Record<string, [string, string]> = {
  basic: ["Basic sections", "أقسام أساسية"],
  uma: ["UMA design", "تصميم أمة"],
  home: ["Home", "الرئيسية"],
  about: ["About", "من نحن"],
  programs: ["Programs", "البرامج"],
  arabic: ["Arabic", "العربية"],
  quran: ["Qur'an", "القرآن"],
  tajweed: ["Tajweed", "التجويد"],
  islamic: ["Islamic studies", "الدراسات الإسلامية"],
  pricing: ["Pricing", "الأسعار"],
  contact: ["Contact", "التواصل"],
  methodology: ["Methodology", "المنهجية"],
  layout: ["Header and footer", "الرأس والتذييل"],
  other: ["More sections", "أقسام أخرى"],
};
const basic = ["text", "split", "hero", "cta", "video", "faq", "picture", "cards", "article", "rich"];
const groupOf = (type: string) => {
  if (basic.includes(type)) return "basic";
  if (type === "header" || type === "footer") return "layout";
  const p = type.replace(/-\d+$/, "");
  return groups[p] ? p : "other";
};

// A section as Puck props: one key per text, picture, link and look setting.
function toProps(b: Block): Props {
  const p: Props = { id: b.key };
  b.ar.forEach((v, i) => (p["ar_" + i] = v));
  b.en.forEach((v, i) => (p["en_" + i] = v));
  b.images.forEach((v, i) => (p["img_" + i] = v));
  b.alts.forEach((v, i) => (p["alt_" + i] = v));
  b.links.forEach((v, i) => (p["link_" + i] = v));
  p.texts = Math.max(b.ar.length, b.en.length);
  p.imgs = b.images.length;
  p.lnks = b.links.length;
  const s = b.style || {};
  p.bg = s.bg || "";
  p.pad = s.pad ?? "";
  p.align = s.align || "";
  p.audience = s.audience || "";
  p.hide = s.hide || [];
  p.rest = { ...s, bg: undefined, pad: undefined, align: undefined, audience: undefined, hide: undefined };
  return p;
}
function toBlock(type: string, p: Props): Block {
  const n = (k: string) => Number(p[k]) || 0;
  const list = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => String(p[prefix + i] ?? ""));
  const style = { ...(p.rest || {}) } as Block["style"];
  for (const k of Object.keys(style)) if ((style as any)[k] === undefined) delete (style as any)[k];
  if (p.bg) style.bg = p.bg;
  if (p.pad !== "" && p.pad != null && Number.isFinite(Number(p.pad))) style.pad = Number(p.pad);
  if (p.align) style.align = p.align;
  if (p.audience) style.audience = p.audience;
  if (Array.isArray(p.hide) && p.hide.length) style.hide = p.hide;
  return {
    key: String(p.id || crypto.randomUUID()),
    type,
    ar: list("ar_", n("texts")),
    en: list("en_", n("texts")),
    images: list("img_", n("imgs")),
    alts: list("alt_", n("imgs")),
    links: list("link_", n("lnks")),
    style,
  };
}
export function toData(page: Page): Data {
  return {
    root: { props: {} },
    content: page.blocks.map((b) =>
      b.type === "layout" && b.tree ? nodeToItem(b.tree) : { type: b.type, props: toProps(b) as any },
    ),
  };
}
// Parts dropped straight on the page (a row, a column or an element) are
// kept inside a section of their own.
export function fromData(page: Page, data: Data): Page {
  const blocks: Block[] = [];
  let loose: any[] = [];
  const flush = () => {
    if (!loose.length) return;
    const rows = loose.map((c) =>
      ROW_TYPES.includes(c.type)
        ? c
        : { type: "Row1", props: { id: newId(), look: {}, count: 1, columns: [c.type === "Column" ? c : { type: "Column", props: { id: newId(), look: {}, items: [c] } }] } },
    );
    const tree = itemToNode({ type: "Section", props: { id: newId(), span: "wide", look: { p: [32, 0, 32, 0] }, content: rows } });
    blocks.push({ key: tree.id, type: "layout", en: [], ar: [], images: [], alts: [], links: [], style: {}, tree });
    loose = [];
  };
  for (const c of (data.content || []) as any[]) {
    if (c.type === "Section" || PRESET_TYPES.includes(c.type) || String(c.type).startsWith("Saved_")) {
      flush();
      const tree = itemToNode(c);
      blocks.push({ key: tree.id, type: "layout", en: [], ar: [], images: [], alts: [], links: [], style: {}, tree });
    } else if (LAYOUT_TYPES.includes(c.type)) loose.push(c);
    else {
      flush();
      blocks.push(toBlock(c.type, c.props));
    }
  }
  flush();
  return { ...page, blocks };
}

// A picture: preview, link and upload to the academy's storage.
function PictureField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="pk-picture">
      <b>{label}</b>
      {value ? <img src={value} alt="" /> : null}
      <input dir="ltr" value={value || ""} placeholder="https://… /api/files/…" onChange={(e) => onChange(e.target.value)} />
      <label className="pk-upload">
        <Upload /> {busy ? tx("Uploading…") : tx("Upload a picture")}
        <input
          type="file"
          hidden
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            setErr("");
            try {
              const form = new FormData();
              form.append("file", f);
              const { fileId } = await api(form);
              onChange("/api/files/" + fileId);
            } catch (x: any) {
              setErr(tx(x.message));
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {err && <small role="alert">{err}</small>}
    </div>
  );
}

function ColourField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="pk-colour">
      <b>{label}</b>
      <div>
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff"} onChange={(e) => onChange(e.target.value)} />
        <input dir="ltr" value={value || ""} placeholder={tx("Design default")} onChange={(e) => onChange(e.target.value.trim())} />
        {value && (
          <button type="button" onClick={() => onChange("")}>
            ×
          </button>
        )}
      </div>
    </div>
  );
}

function HideField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const opts: [string, string][] = [
    ["ar", "Arabic pages"],
    ["en", "English pages"],
    ["mobile", "Phones"],
    ["tablet", "Tablets"],
    ["desktop", "Computers"],
  ];
  const v = value || [];
  return (
    <div className="pk-hide">
      <b>{tx("Hide on")}</b>
      {opts.map(([k, l]) => (
        <label key={k}>
          <input type="checkbox" checked={v.includes(k)} onChange={(e) => onChange(e.target.checked ? [...v, k] : v.filter((x) => x !== k))} /> {tx(l)}
        </label>
      ))}
    </div>
  );
}

// The fields of one section, from what it holds now, in the language edited.
function fieldsFor(type: string, p: Props, lang: Locale, uiAr = false): Fields {
  const t = templates[type];
  const f: Fields = {};
  const texts = Number(p.texts) || 0;
  for (let i = 0; i < texts; i++) {
    const hint = (t?.texts?.[i] || "").replace(/\s+/g, " ").trim();
    const name = (lang === "ar" ? dict[hint] || t?.ar?.[i] : hint) || "";
    const long = String(p[lang + "_" + i] || "").length > 70 || ["rich", "article"].includes(type) || (!t && i === 1);
    f[lang + "_" + i] = {
      type: long ? "textarea" : "text",
      label: (uiAr ? "نص " : "Text ") + (i + 1) + (name ? " · " + name.slice(0, 34) : ""),
    } as any;
  }
  for (let i = 0; i < (Number(p.imgs) || 0); i++) {
    f["img_" + i] = {
      type: "custom",
      label: tx("Picture") + " " + (i + 1),
      render: ({ value, onChange }: any) => <PictureField value={value} onChange={onChange} label={tx("Picture") + " " + (i + 1)} />,
    } as any;
    f["alt_" + i] = { type: "text", label: tx("Picture description") + " " + (i + 1) } as any;
  }
  for (let i = 0; i < (Number(p.lnks) || 0); i++) f["link_" + i] = { type: "text", label: tx("Link") + " " + (i + 1) } as any;
  f.bg = { type: "custom", label: tx("Background"), render: ({ value, onChange }: any) => <ColourField value={value} onChange={onChange} label={tx("Background")} /> } as any;
  f.pad = { type: "number", label: tx("Space above and below (px)"), min: 0, max: 200 } as any;
  f.align = {
    type: "select",
    label: tx("Text alignment"),
    options: [
      { label: tx("Design default"), value: "" },
      { label: tx("Start"), value: "start" },
      { label: tx("Centre"), value: "center" },
      { label: tx("End"), value: "end" },
    ],
  } as any;
  f.audience = {
    type: "select",
    label: tx("Who sees it"),
    options: [
      { label: tx("Everyone"), value: "" },
      { label: tx("Signed-in members"), value: "Members" },
      { label: tx("Visitors"), value: "Visitors" },
    ],
  } as any;
  f.hide = { type: "custom", label: tx("Hide on"), render: ({ value, onChange }: any) => <HideField value={value} onChange={onChange} /> } as any;
  return f;
}

// The canvas document: the site's own style sheets, direction and identity.
function SiteFrame({ children, document: doc, lang, brand }: { children: ReactNode; document?: Document; lang: Locale; brand?: Brand }) {
  useEffect(() => {
    if (!doc) return;
    doc.documentElement.setAttribute("dir", lang === "ar" ? "rtl" : "ltr");
    doc.documentElement.setAttribute("lang", lang);
    doc.documentElement.setAttribute("data-theme", "light");
    for (const href of SITE_CSS)
      if (!doc.head.querySelector('link[href="' + href + '"]')) {
        const l = doc.createElement("link");
        l.rel = "stylesheet";
        l.href = href;
        doc.head.appendChild(l);
      }
    doc.getElementById("brand")?.remove();
    if (brand) doc.head.insertAdjacentHTML("beforeend", brandCss(brand, lang));
  }, [doc, lang, brand]);
  return <>{children}</>;
}

export default function PuckStudio({
  page,
  layout,
  brand,
  busy,
  message,
  save,
  back,
  classic,
  changed,
  saved: savedStart = [],
}: {
  saved?: Saved[];
  classic: () => void;
  changed: () => void;
  page: Page;
  layout: Page;
  brand?: Brand;
  busy: boolean;
  message: string;
  save: (action: "draft" | "publication", next: Page) => void;
  back: () => void;
}) {
  const [lang, setLang] = useState<Locale>("ar");
  // Saved sections, kept here so a new one shows at once.
  const [saved, setSaved] = useState<Saved[]>(savedStart);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 5000);
    return () => clearTimeout(t);
  }, [note]);
  const keep = useMemo(
    () => ({
      saved,
      onSave: async (title: string, tree: any) => {
        const d = await api({ action: "saveSection", title, tree });
        setSaved((d.rows || []).filter((r: any) => r.kind === "savedsection").map((r: any) => ({ id: r.id, title: r.title, tree: r.tree })));
        setNote(activeLocale().startsWith("ar") ? "حُفظ القسم. تجده في «أقسامي المحفوظة»." : "Section saved. Find it under My saved sections.");
        // The drawer takes new entries when the editor starts again (the page
        // as edited is kept).
        bump((v) => v + 1);
      },
      onDelete: async (id: string) => {
        await api({ action: "deleteSection", id });
        setSaved((l) => l.filter((x) => x.id !== id));
        bump((v) => v + 1);
      },
    }),
    [saved],
  );
  // Searching the drawer: items whose name does not match are hidden (a
  // style rule, so it holds whenever the drawer redraws).
  const [find, setFind] = useState("");
  const current = useRef<Data>(toData(page));
  const [version, bump] = useState(0);
  const isLayout = page.slug === "layout";
  // The editor's own words follow the dashboard's language; the switch
  // changes only the content being edited and the canvas.
  const ar = activeLocale().startsWith("ar");

  const config = useMemo<Config>(() => {
    const types = [...new Set([...basic, ...Object.keys(templates), ...page.blocks.map((b) => b.type)])].filter(
      (t) => (isLayout || (t !== "header" && t !== "footer")) && t !== "layout",
    );
    const components: Record<string, any> = {};
    for (const type of types) {
      const t = templates[type];
      const name = t ? (ar ? dict[t.label] || t.ar?.[0] || t.label : t.label) : tx(extras[type] || type);
      const prefix = groups[groupOf(type)][ar ? 1 : 0];
      const seed = toProps(newBlock(type, "seed"));
      delete seed.id;
      components[type] = {
        label: (groupOf(type) === "basic" ? "" : prefix + " · ") + String(name).replace(/\s+/g, " ").slice(0, 48),
        defaultProps: seed,
        resolveFields: (data: any) => fieldsFor(type, data.props, lang, ar),
        fields: fieldsFor(type, seed, lang, ar),
        render: ({ puck, ...props }: any) => {
          const b = toBlock(type, props);
          const html = blockHtml(b, 0, { lang, layout, slug: page.slug, member: false, editing: true, selectable: false });
          return <div className="pk-section" dangerouslySetInnerHTML={{ __html: html || "<p style='padding:20px'>" + esc(name) + "</p>" }} />;
        },
      };
    }
    // The building parts first: sections and rows, then elements.
    Object.assign(components, layoutComponents(lang, ar, keep));
    const categories: Record<string, any> = {
      build: { title: ar ? "الأقسام والصفوف" : "Sections and rows", components: ["Section", ...ROW_TYPES], defaultExpanded: true },
      presets: { title: ar ? "أقسام جاهزة" : "Prebuilt sections", components: PRESET_TYPES, defaultExpanded: false },
      ...(saved.length
        ? { saved: { title: ar ? "أقسامي المحفوظة" : "My saved sections", components: saved.map((x) => "Saved_" + x.id), defaultExpanded: true } }
        : {}),
      text: { title: ar ? "النصوص" : "Text", components: ["Headline", "SubHeadline", "Paragraph", "RichTextEl", "BulletList", "ButtonEl"], defaultExpanded: true },
      media: { title: ar ? "الوسائط" : "Media", components: ["ImageEl", "VideoEl", "Gallery", "ImageSlider", "MapEl", "IconEl", "QrCode"], defaultExpanded: true },
      blocks: { title: ar ? "عناصر المحتوى" : "Content blocks", components: ["FaqEl", "Testimonial", "PricingCard", "Countdown", "ProgressBar", "NumberCounter", "Divider", "Spacer"], defaultExpanded: true },
      academy: { title: ar ? "من بيانات الأكاديمية" : "From the academy", components: ["LatestPosts", "CourseCards", "BookCards", "SocialIcons"], defaultExpanded: true },
      columns: { title: "", components: ["Column"], visible: false },
    };
    for (const [g, [en, arName]] of Object.entries(groups)) {
      const list = types.filter((t) => groupOf(t) === g);
      if (list.length) categories[g] = { title: ar ? arName : en, components: list, defaultExpanded: false };
    }
    // The site's header and footer around the page (edited on the layout page).
    const chrome = (footer: boolean) =>
      isLayout
        ? ""
        : layout.blocks
            .filter((b) => (b.type === "footer") === footer)
            .map((b, i) => blockHtml(b, i, { lang, layout, slug: page.slug, member: false, editing: false, selectable: false }))
            .join("");
    return {
      categories,
      components,
      root: {
        fields: {},
        render: ({ children }: any) => (
          <div className="pk-page">
            <div className="pk-chrome" dangerouslySetInnerHTML={{ __html: chrome(false) }} />
            <main id="main">
              <section className="page active">{children}</section>
            </main>
            <div className="pk-chrome" dangerouslySetInnerHTML={{ __html: chrome(true) }} />
          </div>
        ),
      },
    } as Config;
  }, [lang, layout, page.slug, isLayout, ar, page.blocks, keep, saved]);

  const dictionary = ar
    ? {
        "header-publish": "نشر",
        "header-undo": "تراجع",
        "header-redo": "إعادة",
        "action-selectparent": "تحديد الأب",
        "action-drag": "اسحب لإعادة الترتيب",
        "action-duplicate": "تكرار",
        "action-delete": "حذف",
        "label-page": "الصفحة",
        "label-component": "القسم",
        "outline-empty": "لا توجد أقسام",
        "outline-header-title": "الطبقات",
        "outline-item-duplicate": "تكرار",
        "outline-item-delete": "حذف",
        "drawer-category-other": "أخرى",
        "plugin-blocks": "الأقسام",
        "plugin-outline": "الطبقات",
        "plugin-fields": "الخصائص",
        "plugin-components": "الأقسام",
        "viewport-switch-default": "تغيير حجم الشاشة",
        "loader-loading": "جارٍ التحميل",
      }
    : undefined;

  const store = (action: "draft" | "publication") => save(action, fromData(page, current.current));
  const switchLang = (l: Locale) => {
    setLang(l);
    bump((v) => v + 1);
  };
  return (
    <div className="pk-studio" dir="ltr" data-content={lang}>
      <Puck
        key={version}
        config={config}
        data={current.current}
        onChange={(d) => {
          if (d !== current.current) changed();
          current.current = d;
        }}
        height="100%"
        onPublish={(d) => {
          current.current = d;
          store("publication");
        }}
        dictionary={dictionary as any}
        headerTitle={(lang === "ar" ? page.arTitle : page.title) || page.title}
        headerPath={(lang === "ar" ? "/ar/" : "/") + (page.slug === "home" ? "" : page.slug)}
        iframe={{ enabled: true, syncHostStyles: false, waitForStyles: true }}
        viewports={[
          { width: 390, height: "auto", label: ar ? "الهاتف" : "Phone", icon: "Smartphone" },
          { width: 820, height: "auto", label: ar ? "التابلت" : "Tablet", icon: "Tablet" },
          { width: 1280, height: "auto", label: ar ? "الكمبيوتر" : "Desktop", icon: "Monitor" },
        ]}
        overrides={{
          drawer: ({ children }) => (
            <div className="pk-drawer">
              {find.trim() && (
                <style>
                  {'.pk-studio [data-testid^="drawer-item:"]{display:none!important}' +
                    Object.entries(config.components)
                      .filter(([k, c]: [string, any]) => (String(c.label || k) + " " + k).toLowerCase().includes(find.trim().toLowerCase()))
                      .map(([k]) => '.pk-studio [data-testid="drawer-item:' + k.replace(/[^\w-]/g, "") + '"]')
                      .join(",") +
                    "{display:block!important}"}
                </style>
              )}
              <input
                type="search"
                className="pk-find"
                aria-label={ar ? "ابحث في العناصر" : "Search elements"}
                placeholder={ar ? "ابحث في العناصر…" : "Search elements…"}
                value={find}
                onChange={(e) => setFind(e.target.value)}
              />
              {children}
            </div>
          ),
          iframe: ({ children, document }) => (
            <SiteFrame document={document} lang={lang} brand={brand}>
              {children}
            </SiteFrame>
          ),
          headerActions: () => (
            <div className="pk-actions" dir={ar ? "rtl" : "ltr"}>
              <button type="button" onClick={back}>
                <ArrowLeft /> {tx("Back")}
              </button>
              <div className="pk-lang" role="group" aria-label={tx("Language")}>
                {(["ar", "en"] as Locale[]).map((l) => (
                  <button key={l} type="button" className={lang === l ? "on" : ""} aria-pressed={lang === l} onClick={() => switchLang(l)}>
                    {l === "ar" ? "العربية" : "English"}
                  </button>
                ))}
              </div>
              <a className="button" href={(lang === "ar" ? "/ar/" : "/") + (page.slug === "home" ? "" : page.slug)} target="_blank" rel="noreferrer">
                <ExternalLink /> {tx("View")}
              </a>
              <button type="button" onClick={classic}>
                {tx("Classic editor")}
              </button>
              <button type="button" disabled={busy} onClick={() => store("draft")}>
                <Save /> {tx("Save draft")}
              </button>
              <button type="button" className="primary" disabled={busy} onClick={() => store("publication")}>
                <Send /> {tx("Publish")}
              </button>
              {(note || message) && <span className="pk-msg" role="status">{note || message}</span>}
            </div>
          ),
        }}
      />
    </div>
  );
}
