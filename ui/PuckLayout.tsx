"use client";
// The visual editor's building parts: a section, rows of one to six columns,
// and elements. Each part draws with the same functions as the website
// (lib/layout.ts), and its look is edited in one panel: background, text,
// spacing, border, corners, shadow, visibility, class and animation.
import { useState, type CSSProperties } from "react";
import { usePuck } from "@puckeditor/core";
import { Upload } from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import { elementHtml, lookCss, ANIMATIONS, ICON_NAMES, iconSvg, defaultVariant, type ElementKind, type Look, type Node } from "../lib/layout";

type Locale = "ar" | "en";
export const newId = () => "n" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
export const ROW_TYPES = ["Row1", "Row2", "Row3", "Row4", "Row5", "Row6"];
const EL_TYPE: Record<ElementKind, string> = {
  heading: "Headline",
  subheading: "SubHeadline",
  paragraph: "Paragraph",
  rich: "RichTextEl",
  list: "BulletList",
  button: "ButtonEl",
  image: "ImageEl",
  video: "VideoEl",
  divider: "Divider",
  spacer: "Spacer",
  faq: "FaqEl",
  testimonial: "Testimonial",
  gallery: "Gallery",
  slider: "ImageSlider",
  pricing: "PricingCard",
  countdown: "Countdown",
  progress: "ProgressBar",
  counter: "NumberCounter",
  map: "MapEl",
  social: "SocialIcons",
  posts: "LatestPosts",
  courses: "CourseCards",
  books: "BookCards",
  qr: "QrCode",
  icon: "IconEl",
};
// Which fields each element keeps.
const HAS = {
  text: ["heading", "subheading", "paragraph", "rich", "list", "button", "faq", "testimonial", "pricing", "countdown", "progress", "counter", "map", "qr", "icon"],
  href: ["button", "image", "pricing"],
  src: ["image", "video", "testimonial"],
  alt: ["image", "video", "testimonial", "slider", "gallery", "pricing", "counter"],
  items: ["gallery", "slider"],
  date: ["countdown"],
  value: ["testimonial", "progress", "counter", "posts", "courses", "books", "qr", "icon"],
  variant: ["social", "button", "image", "icon"],
} as Record<string, ElementKind[]>;
export const ELEMENT_TYPES = Object.values(EL_TYPE);
const KIND_OF: Record<string, ElementKind> = Object.fromEntries(Object.entries(EL_TYPE).map(([k, v]) => [v, k as ElementKind]));
// Ready-made sections: a section with its rows, columns and elements filled
// in. Each preset is rows → columns → elements.
type E = { el: ElementKind; ar?: string; en?: string; href?: string; alt?: string; value?: number; date?: string; items?: string[]; variant?: string; look?: Look };
const center = { align: "center" } as Look;
const title = (ar: string, en: string): E[][] => [[{ el: "heading", ar, en, look: center }]];
export const PRESETS: Record<string, { ar: string; en: string; look?: Look; rows: () => E[][][] }> = {
  PresetStats: {
    ar: "أرقام وإحصاءات", en: "Numbers and stats",
    rows: () => [
      title("أكاديمية تثق بها الأسر", "An academy families trust"),
      [
        [{ el: "counter", value: 1200, alt: "+", ar: "طالب حول العالم", en: "learners worldwide" }],
        [{ el: "counter", value: 35, ar: "معلّمًا متخصصًا", en: "specialist teachers" }],
        [{ el: "counter", value: 18, ar: "دولة", en: "countries" }],
      ],
    ],
  },
  PresetPricing: {
    ar: "باقات الأسعار", en: "Pricing plans", look: { bg: "#f5f8ed" },
    rows: () => [
      title("اختر الباقة المناسبة", "Choose your plan"),
      [
        [{ el: "pricing", ar: "الأساسية\n40$ شهريًا\n8 حصص في الشهر\nمعلّم متخصص", en: "Basic\n$40 / month\n8 classes a month\nSpecialist teacher", href: "/pricing" }],
        [{ el: "pricing", ar: "المتقدمة\n70$ شهريًا\n16 حصة في الشهر\nمتابعة أسبوعية", en: "Advanced\n$70 / month\n16 classes a month\nWeekly follow-up", href: "/pricing" }],
        [{ el: "pricing", ar: "المكثّفة\n120$ شهريًا\n24 حصة في الشهر\nخطة فردية", en: "Intensive\n$120 / month\n24 classes a month\nPersonal plan", href: "/pricing" }],
      ],
    ],
  },
  PresetTestimonials: {
    ar: "آراء الطلاب وأولياء الأمور", en: "Testimonials",
    rows: () => [
      title("ماذا يقولون عنا", "What families say"),
      [
        [{ el: "testimonial", value: 5, ar: "تحسّن ابني كثيرًا في القراءة.", en: "My son's reading improved a lot.", alt: "Sara — parent" }],
        [{ el: "testimonial", value: 5, ar: "معلّمون صبورون ومنهج واضح.", en: "Patient teachers and a clear curriculum.", alt: "Omar — learner" }],
        [{ el: "testimonial", value: 5, ar: "أفضل تجربة لتعلّم العربية عن بُعد.", en: "The best way to learn Arabic online.", alt: "Lina — parent" }],
      ],
    ],
  },
  PresetFaq: {
    ar: "أسئلة شائعة", en: "FAQ",
    rows: () => [
      title("الأسئلة الشائعة", "Frequently asked questions"),
      [[{ el: "faq", ar: "كيف أبدأ؟ | احجز اختبار تحديد المستوى المجاني.\nهل الحصص مباشرة؟ | نعم، مع معلّم متخصص.", en: "How do I start? | Book the free placement test.\nAre classes live? | Yes, with a specialist teacher." }]],
    ],
  },
  PresetOffer: {
    ar: "عرض بعدّاد تنازلي", en: "Offer with countdown", look: { bg: "#f1f5e5" },
    rows: () => [[[
      { el: "heading", ar: "خصم 20% على الفصل الجديد", en: "20% off the new term", look: center },
      { el: "countdown", date: new Date(Date.now() + 7 * 864e5).toISOString(), ar: "ينتهي العرض قريبًا", en: "The offer ends soon" },
      { el: "button", ar: "احجز مكانك", en: "Book your place", href: "/placement", look: center },
    ]]],
  },
  PresetPosts: { ar: "أحدث المقالات", en: "Latest articles", rows: () => [title("من المدونة", "From the blog"), [[{ el: "posts", value: 3 }]]] },
  PresetCourses: { ar: "الدورات", en: "Courses", rows: () => [title("دوراتنا", "Our courses"), [[{ el: "courses", value: 3 }]]] },
  PresetGallery: {
    ar: "معرض صور", en: "Photo gallery",
    rows: () => [title("من فصولنا", "From our classes"), [[{ el: "gallery", items: ["/v18/1.webp", "/v18/2.webp", "/v18/3.webp", "/v18/4.webp"] }]]],
  },
  PresetContact: {
    ar: "تواصل وخريطة", en: "Contact and map",
    rows: () => [[
      [
        { el: "heading", ar: "تواصل معنا", en: "Get in touch" },
        { el: "paragraph", ar: "فريقنا يرد على رسائلك خلال يوم عمل.", en: "Our team replies within one working day." },
        { el: "button", ar: "أرسل رسالة", en: "Send a message", href: "/contact" },
        { el: "social", variant: "brand" },
      ],
      [{ el: "map", ar: "القاهرة، مصر", en: "Cairo, Egypt" }],
    ]],
  },
};
// A preset as fresh parts, each with its own id.
export function presetContent(key: string) {
  return PRESETS[key].rows().map((cols) => ({
    type: "Row" + cols.length,
    props: {
      id: newId(),
      look: {},
      count: cols.length,
      columns: cols.map((els) => ({
        type: "Column",
        props: {
          id: newId(),
          look: {},
          items: els.map((e) => ({
            type: EL_TYPE[e.el],
            props: { id: newId(), look: e.look || {}, ar: e.ar || "", en: e.en || "", href: e.href || "", src: "", alt: e.alt || "", level: 2, items: e.items || [], date: e.date || "", value: e.value ?? "", variant: e.variant || defaultVariant(e.el) },
          })),
        },
      })),
    },
  }));
}
export const PRESET_TYPES = Object.keys(PRESETS);
export const LAYOUT_TYPES = ["Section", ...PRESET_TYPES, ...ROW_TYPES, "Column", ...ELEMENT_TYPES];

// CSS declarations as a React style object.
export function styleOf(css: string): CSSProperties {
  const out: Record<string, string> = {};
  for (const part of css.split(";")) {
    const i = part.indexOf(":");
    if (i < 1) continue;
    const key = part.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    out[key] = part.slice(i + 1).trim();
  }
  return out as CSSProperties;
}

// Puck data ↔ a section's tree.
export function nodeToItem(n: Node): any {
  if (n.kind === "section")
    return { type: "Section", props: { id: n.id, span: n.span || "wide", look: n.look || {}, content: (n.children || []).map(nodeToItem) } };
  if (n.kind === "row") {
    const cols = Math.min(6, Math.max(1, n.children?.length || 1));
    return { type: "Row" + cols, props: { id: n.id, look: n.look || {}, count: cols, columns: (n.children || []).map(nodeToItem) } };
  }
  if (n.kind === "col") return { type: "Column", props: { id: n.id, look: n.look || {}, items: (n.children || []).map(nodeToItem) } };
  return {
    type: EL_TYPE[n.el!],
    props: {
      id: n.id, look: n.look || {}, ar: n.ar || "", en: n.en || "", href: n.href || "", src: n.src || "", alt: n.alt || "", level: n.level || 2,
      items: n.items || [], date: n.date || "", value: n.value ?? "", variant: n.variant || defaultVariant(n.el),
    },
  };
}
export function itemToNode(item: any): Node {
  const p = item.props || {};
  const id = typeof p.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(p.id) ? p.id : newId();
  if (item.type === "Section" || item.type in PRESETS || String(item.type).startsWith("Saved_")) return { id, kind: "section", span: p.span || "wide", look: p.look || {}, children: (p.content || []).map(itemToNode) };
  if (ROW_TYPES.includes(item.type)) return { id, kind: "row", look: p.look || {}, children: (p.columns || []).map(itemToNode) };
  if (item.type === "Column") return { id, kind: "col", look: p.look || {}, children: (p.items || []).map(itemToNode) };
  const el = KIND_OF[item.type];
  const n: Node = { id, kind: "el", el, look: p.look || {} };
  if (HAS.text.includes(el)) {
    n.ar = p.ar || "";
    n.en = p.en || "";
  }
  if (HAS.href.includes(el) && p.href) n.href = p.href;
  if (HAS.src.includes(el) && p.src) n.src = p.src;
  if (HAS.alt.includes(el) && p.alt) n.alt = p.alt;
  if (HAS.items.includes(el) && Array.isArray(p.items) && p.items.length) n.items = p.items.slice(0, 24);
  if (HAS.date.includes(el) && p.date && !isNaN(Date.parse(p.date))) n.date = new Date(p.date).toISOString();
  if (HAS.value.includes(el) && p.value !== "" && p.value != null && Number.isFinite(Number(p.value))) n.value = Number(p.value);
  if (HAS.variant.includes(el) && p.variant) n.variant = p.variant;
  if (el === "heading") n.level = Number(p.level) || 2;
  return n;
}
const column = () => ({ type: "Column", props: { id: newId(), look: {}, items: [] } });
const row = (n: number) => ({ type: "Row" + n, props: { id: newId(), look: {}, count: n, columns: Array.from({ length: n }, column) } });

// The look panel.
function NumberBox({ label, value, onChange }: { label: string; value?: number[]; onChange: (v: number[]) => void }) {
  const v = value && value.length === 4 ? value : [0, 0, 0, 0];
  const set = (i: number, n: string) => onChange(v.map((x, k) => (k === i ? Math.max(-200, Math.min(400, Number(n) || 0)) : x)));
  return (
    <fieldset className="lk-box">
      <legend>{label}</legend>
      {(["Top", "End", "Bottom", "Start"] as const).map((side, i) => (
        <label key={side} className={"lk-" + side.toLowerCase()}>
          <span>{tx(side)}</span>
          <input type="number" value={v[i]} onChange={(e) => set(i, e.target.value)} />
        </label>
      ))}
    </fieldset>
  );
}
function Colour({ label, value, onChange }: { label: string; value?: string; onChange: (v?: string) => void }) {
  return (
    <label className="lk-colour">
      <span>{label}</span>
      <span>
        <input type="color" value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff"} onChange={(e) => onChange(e.target.value)} />
        <input dir="ltr" value={value || ""} placeholder="—" onChange={(e) => onChange(e.target.value.trim() || undefined)} />
        {value && (
          <button type="button" onClick={() => onChange(undefined)} aria-label={tx("Remove")}>
            ×
          </button>
        )}
      </span>
    </label>
  );
}
export function LookField({ value, onChange, kind }: { value?: Look; onChange: (v: Look) => void; kind: string }) {
  const z = value || {};
  const put = (patch: Partial<Look>) => {
    const next: any = { ...z, ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined || next[k] === "" || (Array.isArray(next[k]) && !next[k].length)) delete next[k];
    onChange(next);
  };
  const [tab, setTab] = useState<"styles" | "anim">("styles");
  const hide = z.hide || [];
  const isEl = kind === "el";
  return (
    <div className="lk">
      <div className="lk-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "styles"} className={tab === "styles" ? "on" : ""} onClick={() => setTab("styles")}>
          {tx("Styles")}
        </button>
        <button type="button" role="tab" aria-selected={tab === "anim"} className={tab === "anim" ? "on" : ""} onClick={() => setTab("anim")}>
          {tx("Animations")}
        </button>
      </div>
      {tab === "anim" ? (
        <label className="lk-row">
          <span>{tx("Entrance animation")}</span>
          <select value={z.anim || ""} onChange={(e) => put({ anim: e.target.value || undefined })}>
            <option value="">{tx("None")}</option>
            {ANIMATIONS.map((a) => (
              <option key={a} value={a}>
                {tx({ "fade-up": "Fade up", "fade-in": "Fade in", "zoom-in": "Zoom in", "slide-start": "Slide from the start", "slide-end": "Slide from the end" }[a]!)}
              </option>
            ))}
          </select>
          <small>{tx("Plays as the part comes into view; visitors who prefer less motion do not see it.")}</small>
        </label>
      ) : (
        <>
          <details open>
            <summary>{tx("Background")}</summary>
            <Colour label={tx("Colour")} value={z.bg} onChange={(bg) => put({ bg })} />
            <Colour label={tx("Gradient to")} value={z.grad} onChange={(grad) => put({ grad })} />
            <label className="lk-row">
              <span>{tx("Background picture")}</span>
              <input dir="ltr" placeholder="/api/files/… https://…" value={z.bgImage || ""} onChange={(e) => put({ bgImage: e.target.value.trim() || undefined })} />
            </label>
          </details>
          <details open={isEl}>
            <summary>{tx("Text")}</summary>
            <Colour label={tx("Text colour")} value={z.color} onChange={(color) => put({ color })} />
            <label className="lk-row">
              <span>{tx("Alignment")}</span>
              <select value={z.align || ""} onChange={(e) => put({ align: e.target.value || undefined })}>
                <option value="">{tx("Design default")}</option>
                <option value="start">{tx("Start")}</option>
                <option value="center">{tx("Centre")}</option>
                <option value="end">{tx("End")}</option>
                <option value="justify">{tx("Justified")}</option>
              </select>
            </label>
            <div className="lk-two">
              <label className="lk-row">
                <span>{tx("Size (px)")}</span>
                <input type="number" min={8} max={120} value={z.size ?? ""} onChange={(e) => put({ size: e.target.value ? Number(e.target.value) : undefined })} />
              </label>
              <label className="lk-row">
                <span>{tx("Weight")}</span>
                <select value={z.weight || ""} onChange={(e) => put({ weight: e.target.value || undefined })}>
                  <option value="">—</option>
                  <option value="400">{tx("Normal")}</option>
                  <option value="600">{tx("Semi-bold")}</option>
                  <option value="700">{tx("Bold")}</option>
                  <option value="800">{tx("Extra bold")}</option>
                </select>
              </label>
            </div>
            {isEl && (
              <label className="lk-row">
                <span>{tx("Width (%)")}</span>
                <input type="number" min={5} max={100} value={z.width ?? ""} onChange={(e) => put({ width: e.target.value ? Number(e.target.value) : undefined })} />
              </label>
            )}
          </details>
          <details>
            <summary>{tx("Margin & padding")}</summary>
            <NumberBox label={tx("Margin (px)")} value={z.m} onChange={(m) => put({ m })} />
            <NumberBox label={tx("Padding (px)")} value={z.p} onChange={(p) => put({ p })} />
          </details>
          <details>
            <summary>{tx("Border, corners and shadow")}</summary>
            <div className="lk-two">
              <label className="lk-row">
                <span>{tx("Border style")}</span>
                <select value={z.borderStyle || ""} onChange={(e) => put({ borderStyle: e.target.value || undefined })}>
                  <option value="">{tx("None")}</option>
                  <option value="solid">{tx("Solid")}</option>
                  <option value="dashed">{tx("Dashed")}</option>
                  <option value="dotted">{tx("Dotted")}</option>
                </select>
              </label>
              <label className="lk-row">
                <span>{tx("Border width")}</span>
                <input type="number" min={0} max={20} value={z.borderWidth ?? ""} onChange={(e) => put({ borderWidth: e.target.value ? Number(e.target.value) : undefined })} />
              </label>
            </div>
            <Colour label={tx("Border colour")} value={z.borderColor} onChange={(borderColor) => put({ borderColor })} />
            <div className="lk-two">
              <label className="lk-row">
                <span>{tx("Corner radius")}</span>
                <input type="number" min={0} max={200} value={z.radius ?? ""} onChange={(e) => put({ radius: e.target.value ? Number(e.target.value) : undefined })} />
              </label>
              <label className="lk-row">
                <span>{tx("Shadow")}</span>
                <select value={z.shadow || ""} onChange={(e) => put({ shadow: e.target.value || undefined })}>
                  <option value="">{tx("None")}</option>
                  <option value="soft">{tx("Soft")}</option>
                  <option value="raised">{tx("Raised")}</option>
                </select>
              </label>
            </div>
          </details>
          <details>
            <summary>{tx("Visibility")}</summary>
            <div className="lk-devices">
              {(["desktop", "tablet", "mobile"] as const).map((d) => (
                <label key={d} className={hide.includes(d) ? "" : "on"}>
                  <input type="checkbox" checked={!hide.includes(d)} onChange={(e) => put({ hide: e.target.checked ? hide.filter((x) => x !== d) : [...hide, d] })} />
                  {tx({ desktop: "Computers", tablet: "Tablets", mobile: "Phones" }[d])}
                </label>
              ))}
            </div>
            <label className="lk-row">
              <span>{tx("Custom class")}</span>
              <input dir="ltr" value={z.cls || ""} onChange={(e) => put({ cls: e.target.value || undefined })} />
            </label>
          </details>
        </>
      )}
    </div>
  );
}

function PictureInput({ value, onChange, accept }: { value: string; onChange: (v: string) => void; accept: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="pk-picture">
      {value && accept.startsWith("image") ? <img src={value} alt="" /> : null}
      <input dir="ltr" value={value || ""} placeholder="https://… /api/files/…" onChange={(e) => onChange(e.target.value.trim())} />
      <label className="pk-upload">
        <Upload /> {busy ? tx("Uploading…") : tx("Upload a file")}
        <input
          type="file"
          hidden
          accept={accept}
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

// Several pictures (a gallery or a slider): upload many at once, or paste a link.
function ImagesInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const list = Array.isArray(value) ? value : [];
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  return (
    <div className="pk-images">
      <div className="pk-thumbs">
        {list.map((u, i) => (
          <span key={u + i}>
            <img src={u} alt="" />
            <button type="button" aria-label={tx("Remove")} onClick={() => onChange(list.filter((_, k) => k !== i))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <label className="pk-upload">
        <Upload /> {busy || tx("Upload pictures")}
        <input
          type="file"
          hidden
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const files = [...(e.target.files || [])].slice(0, 24 - list.length);
            e.target.value = "";
            setErr("");
            const added: string[] = [];
            try {
              for (const [i, f] of files.entries()) {
                setBusy(tx("Uploading…") + " " + (i + 1) + "/" + files.length);
                const form = new FormData();
                form.append("file", f);
                const { fileId } = await api(form);
                added.push("/api/files/" + fileId);
              }
            } catch (x: any) {
              setErr(tx(x.message));
            } finally {
              setBusy("");
              if (added.length) onChange([...list, ...added]);
            }
          }}
        />
      </label>
      <span className="pk-link-add">
        <input dir="ltr" value={link} placeholder="https://…" onChange={(e) => setLink(e.target.value.trim())} />
        <button type="button" disabled={!/^(https:\/\/|\/api\/files\/)/.test(link)} onClick={() => { onChange([...list, link]); setLink(""); }}>
          +
        </button>
      </span>
      {err && <small role="alert">{err}</small>}
    </div>
  );
}

// A copy of a part with new ids throughout (adding a saved section twice
// must not give two parts the same id).
export function reId(item: any): any {
  const props = { ...item.props, id: newId() };
  for (const k of ["content", "columns", "items"]) if (Array.isArray(props[k]) && k !== "items") props[k] = props[k].map(reId);
  if (Array.isArray(props.items) && props.items[0]?.type) props.items = props.items.map(reId);
  return { ...item, props };
}
export type Saved = { id: string; title: string; tree: Node };
// The panel of a selected section: save it for later, and the list of
// saved sections to remove.
function SaveSection({ saved, onSave, onDelete, uiAr }: { saved: Saved[]; onSave: (title: string, tree: Node) => Promise<void>; onDelete: (id: string) => Promise<void>; uiAr: boolean }) {
  const { selectedItem } = usePuck();
  const [title, setTitle] = useState("");
  const [msg, setMsg] = useState("");
  const name = (ar: string, en: string) => (uiAr ? ar : en);
  return (
    <div className="pk-save">
      <span className="pk-link-add">
        <input value={title} maxLength={80} placeholder={name("اسم القسم المحفوظ", "Saved section name")} onChange={(e) => setTitle(e.target.value)} />
        <button
          type="button"
          disabled={!title.trim() || !selectedItem}
          onClick={async () => {
            setMsg("");
            try {
              await onSave(title.trim(), itemToNode(selectedItem));
              setTitle("");
            } catch (e: any) {
              setMsg(tx(e.message));
            }
          }}
        >
          {name("حفظ القسم", "Save section")}
        </button>
      </span>
      {msg && <small role="status">{msg}</small>}
      {saved.length > 0 && (
        <ul className="pk-saved">
          {saved.map((x) => (
            <li key={x.id}>
              <span dir="auto">{x.title}</span>
              <button type="button" aria-label={name("حذف", "Delete") + " · " + x.title} onClick={() => confirm(name("حذف هذا القسم المحفوظ؟", "Delete this saved section?")) && onDelete(x.id)}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The parts as Puck components, for the language being edited.
export function layoutComponents(
  lang: Locale,
  uiAr: boolean,
  keep?: { saved: Saved[]; onSave: (title: string, tree: Node) => Promise<void>; onDelete: (id: string) => Promise<void> },
) {
  const rtl = lang === "ar";
  const lookField = (kind: string) => ({
    type: "custom",
    label: uiAr ? "الشكل" : "Look",
    render: ({ value, onChange }: any) => <LookField value={value} onChange={onChange} kind={kind} />,
  });
  const name = (ar: string, en: string) => (uiAr ? ar : en);
  const out: Record<string, any> = {
    Section: {
      label: name("قسم", "Section"),
      fields: {
        span: {
          type: "select",
          label: name("العرض", "Width"),
          options: [
            { label: name("كامل العرض", "Full width"), value: "full" },
            { label: name("عريض", "Wide"), value: "wide" },
            { label: name("متوسط", "Medium"), value: "medium" },
            { label: name("صغير", "Small"), value: "small" },
          ],
        },
        content: { type: "slot", allow: ROW_TYPES },
        look: lookField("section"),
        ...(keep
          ? {
              keep: {
                type: "custom",
                label: uiAr ? "حفظ للاستخدام لاحقًا" : "Save for later",
                render: () => <SaveSection saved={keep.saved} onSave={keep.onSave} onDelete={keep.onDelete} uiAr={uiAr} />,
              },
            }
          : {}),
      },
      defaultProps: { span: "wide", look: { p: [48, 0, 48, 0] }, content: [] },
      resolveData: (data: any, { trigger }: any) =>
        trigger === "insert" && !data.props.content?.length ? { ...data, props: { ...data.props, content: [row(1)] } } : data,
      render: ({ id, span, look, content: Content }: any) => (
        <section className="lx-sec" data-lx={id} style={styleOf(lookCss(look, rtl))}>
          <div className={"lx-in lx-" + (span || "wide")}>
            <Content minEmptyHeight={70} />
          </div>
        </section>
      ),
    },
    Column: {
      label: name("عمود", "Column"),
      fields: { items: { type: "slot", allow: ELEMENT_TYPES }, look: lookField("col") },
      defaultProps: { look: {}, items: [] },
      render: ({ id, look, items: Items }: any) => <Items className="lx-col" data-lx={id} style={styleOf(lookCss(look, rtl))} minEmptyHeight={60} />,
    },
  };
  for (const [k, pr] of Object.entries(PRESETS))
    out[k] = {
      ...out.Section,
      label: name(pr.ar, pr.en),
      defaultProps: { span: "wide", look: { p: [56, 0, 56, 0], ...(pr.look || {}) }, content: [] },
      resolveData: (data: any, { trigger }: any) =>
        trigger === "insert" && !data.props.content?.length ? { ...data, props: { ...data.props, content: presetContent(k) } } : data,
    };
  for (const x of keep?.saved || [])
    out["Saved_" + x.id] = {
      ...out.Section,
      label: x.title,
      defaultProps: { span: x.tree.span || "wide", look: x.tree.look || {}, content: [] },
      resolveData: (data: any, { trigger }: any) =>
        trigger === "insert" && !data.props.content?.length
          ? { ...data, props: { ...data.props, content: (nodeToItem(x.tree).props.content || []).map(reId) } }
          : data,
    };
  for (let n = 1; n <= 6; n++)
    out["Row" + n] = {
      label: n === 1 ? name("صف · عمود واحد", "Row · 1 column") : name("صف · " + n + " أعمدة", "Row · " + n + " columns"),
      fields: { columns: { type: "slot", allow: ["Column"] }, look: lookField("row") },
      defaultProps: { look: {}, count: n, columns: [] },
      resolveData: (data: any, { trigger }: any) => {
        const columns = trigger === "insert" && !data.props.columns?.length ? Array.from({ length: n }, column) : data.props.columns;
        return { ...data, props: { ...data.props, columns, count: Math.min(6, Math.max(1, columns?.length || n)) } };
      },
      render: ({ id, look, count, columns: Columns }: any) => (
        <Columns className={"lx-row lx-c" + (count || n)} data-lx={id} style={styleOf(lookCss(look, rtl))} minEmptyHeight={60} />
      ),
    };
  const textField = (label: string, long = false) => ({ type: long ? "textarea" : "text", label });
  const el = (kind: ElementKind, label: string, fields: Record<string, any>, defaults: Record<string, any>) => {
    out[EL_TYPE[kind]] = {
      label,
      fields: { ...fields, look: lookField("el") },
      defaultProps: { look: {}, ar: "", en: "", href: "", src: "", alt: "", level: 2, ...defaults },
      render: ({ id, puck, ...p }: any) => {
        const node = itemToNode({ type: EL_TYPE[kind], props: { id, ...p } });
        return <div className={"lx-el lx-e-" + kind} data-lx={id} style={styleOf(lookCss(p.look, rtl))} dangerouslySetInnerHTML={{ __html: elementHtml(node, lang) }} />;
      },
    };
  };
  const words = lang === "ar" ? (uiAr ? "النص (عربي)" : "Text (Arabic)") : uiAr ? "النص (إنجليزي)" : "Text (English)";
  el("heading", name("عنوان", "Headline"), {
    [lang]: textField(words),
    level: { type: "select", label: name("المستوى", "Level"), options: [1, 2, 3].map((v) => ({ label: "H" + v, value: v })) },
  }, { ar: "عنوان جديد", en: "New headline", level: 2 });
  el("subheading", name("عنوان فرعي", "Sub-headline"), { [lang]: textField(words) }, { ar: "عنوان فرعي", en: "Sub-headline" });
  el("paragraph", name("فقرة", "Paragraph"), { [lang]: textField(words, true) }, { ar: "اكتب الفقرة هنا.", en: "Write the paragraph here." });
  el("rich", name("نص منسّق", "Rich text"), { [lang]: textField(name("النص المنسّق (HTML بسيط)", "Rich text (simple HTML)"), true) }, { ar: "<p><strong>نص</strong> منسّق</p>", en: "<p><strong>Rich</strong> text</p>" });
  el("list", name("قائمة نقطية", "Bullet list"), { [lang]: textField(name("عنصر في كل سطر", "One item per line"), true) }, { ar: "النقطة الأولى\nالنقطة الثانية", en: "First point\nSecond point" });
  const styleSelect = (opts: [string, string, string][]) => ({
    type: "select",
    label: name("الشكل الجاهز", "Ready-made style"),
    options: opts.map(([value, ar, en]) => ({ value, label: name(ar, en) })),
  });
  el("button", name("زر", "Button"), {
    [lang]: textField(words),
    href: { type: "text", label: name("الرابط", "Link") },
    variant: styleSelect([
      ["primary", "أساسي (لون الهوية)", "Primary (brand)"],
      ["secondary", "ثانوي", "Secondary"],
      ["outline", "بإطار فقط", "Outline"],
      ["dark", "داكن", "Dark"],
      ["green", "أخضر", "Green"],
      ["red", "أحمر", "Red"],
      ["pill", "كبير مستدير", "Large pill"],
      ["link", "رابط نصي", "Text link"],
    ]),
  }, { ar: "ابدأ الآن", en: "Get started", href: "/placement", variant: "primary" });
  el("image", name("صورة", "Image"), {
    src: { type: "custom", label: name("الصورة", "Picture"), render: ({ value, onChange }: any) => <PictureInput value={value} onChange={onChange} accept="image/jpeg,image/png,image/webp" /> },
    alt: { type: "text", label: name("وصف الصورة", "Picture description") },
    href: { type: "text", label: name("رابط عند الضغط", "Link on click") },
    variant: styleSelect([
      ["plain", "عادية", "Plain"],
      ["rounded", "زوايا مستديرة", "Rounded corners"],
      ["circle", "دائرية", "Circle"],
      ["shadow", "بظل", "With shadow"],
      ["framed", "بإطار", "Framed"],
    ]),
  }, { src: "/v18/1.webp", variant: "plain" });
  el("video", name("فيديو", "Video"), {
    src: { type: "text", label: name("رابط يوتيوب أو فيميو أو ملف مرفوع", "YouTube or Vimeo link, or an uploaded file") },
    alt: { type: "text", label: name("عنوان الفيديو", "Video title") },
  }, {});
  el("divider", name("فاصل", "Divider"), {}, {});
  const num = (label: string, min: number, max: number) => ({ type: "number", label, min, max });
  const count = { type: "select", label: name("عدد البطاقات", "How many cards"), options: [1, 2, 3, 4, 6, 8, 12].map((v) => ({ label: String(v), value: v })) };
  el("faq", name("أسئلة شائعة", "FAQ"), { [lang]: textField(name("سؤال | جواب — في كل سطر", "Question | Answer — one per line"), true) }, {
    ar: "كيف أبدأ؟ | احجز اختبار تحديد المستوى المجاني.\nهل الحصص مباشرة؟ | نعم، مع معلّم متخصص.",
    en: "How do I start? | Book the free placement test.\nAre classes live? | Yes, with a specialist teacher.",
  });
  el("testimonial", name("رأي عميل", "Testimonial"), {
    [lang]: textField(name("نص الرأي", "Quote"), true),
    alt: { type: "text", label: name("الاسم والصفة", "Name and role") },
    src: { type: "custom", label: name("الصورة", "Photo"), render: ({ value, onChange }: any) => <PictureInput value={value} onChange={onChange} accept="image/jpeg,image/png,image/webp" /> },
    value: { type: "select", label: name("التقييم", "Rating"), options: [0, 1, 2, 3, 4, 5].map((v) => ({ label: v ? "★".repeat(v) : name("بدون", "None"), value: v })) },
  }, { ar: "تجربة رائعة، تحسّن ابني كثيرًا في القراءة.", en: "A wonderful experience; my son's reading improved a lot.", alt: "Sara — parent", value: 5, src: "" });
  const pics = { type: "custom", label: name("الصور", "Pictures"), render: ({ value, onChange }: any) => <ImagesInput value={value} onChange={onChange} /> };
  el("gallery", name("معرض صور", "Photo gallery"), { items: pics }, { items: [] });
  el("slider", name("شرائح صور", "Image slider"), { items: pics, alt: { type: "text", label: name("وصف الشرائح", "Slider description") } }, { items: [] });
  el("pricing", name("بطاقة سعر", "Pricing card"), {
    [lang]: textField(name("سطر للاسم، ثم السعر، ثم ميزة في كل سطر", "Line 1 name, line 2 price, then one feature per line"), true),
    alt: { type: "text", label: name("نص الزر", "Button text") },
    href: { type: "text", label: name("رابط الزر", "Button link") },
  }, { ar: "الباقة الأساسية\n40$ شهريًا\n8 حصص في الشهر\nمعلّم متخصص\nتقارير شهرية", en: "Basic plan\n$40 / month\n8 classes a month\nSpecialist teacher\nMonthly reports", href: "/pricing", alt: "" });
  el("countdown", name("عدّ تنازلي", "Countdown"), {
    date: { type: "custom", label: name("ينتهي في", "Ends at"), render: ({ value, onChange }: any) => (
      <input type="datetime-local" className="pk-date" value={value ? new Date(new Date(value).getTime() - new Date(value).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""} onChange={(e) => onChange(e.target.value ? new Date(e.target.value).toISOString() : "")} />
    ) },
    [lang]: textField(name("نص تحت العدّاد (اختياري)", "Note under the timer (optional)")),
  }, { date: new Date(Date.now() + 7 * 864e5).toISOString(), ar: "", en: "" });
  el("progress", name("شريط تقدّم", "Progress bar"), { [lang]: textField(name("العنوان", "Label")), value: num(name("النسبة %", "Percent"), 0, 100) }, { ar: "نسبة الإنجاز", en: "Completion", value: 75 });
  el("counter", name("عدّاد أرقام", "Number counter"), {
    value: num(name("الرقم", "Number"), 0, 10000000),
    alt: { type: "text", label: name("لاحقة (مثل +)", "Suffix (such as +)") },
    [lang]: textField(name("الوصف", "Label")),
  }, { value: 1200, alt: "+", ar: "طالب حول العالم", en: "learners worldwide" });
  el("map", name("خريطة", "Map"), { [lang]: textField(name("العنوان أو اسم المكان", "Address or place name")) }, { ar: "", en: "" });
  el("social", name("أيقونات التواصل", "Social icons"), {
    variant: { type: "select", label: name("الشكل", "Style"), options: [
      { label: name("ألوان المنصات", "Brand colours"), value: "brand" },
      { label: name("داكن", "Dark"), value: "dark" },
      { label: name("رمادي فاتح", "Light grey"), value: "light" },
    ] },
  }, { variant: "brand" });
  el("posts", name("أحدث المقالات", "Latest articles"), { value: count }, { value: 3 });
  el("qr", name("رمز QR", "QR code"), {
    [lang]: textField(name("الرابط أو النص", "Link or text")),
    value: num(name("الحجم (بكسل)", "Size (px)"), 80, 400),
  }, { ar: "https://www.uma-academy.example", en: "https://www.uma-academy.example", value: 160 });
  el("icon", name("أيقونة", "Icon"), {
    variant: {
      type: "custom",
      label: name("الأيقونة", "Icon"),
      render: ({ value, onChange }: any) => (
        <div className="pk-icons" role="radiogroup" aria-label={name("الأيقونة", "Icon")}>
          {ICON_NAMES.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={value === k} aria-label={k} title={k} className={value === k ? "on" : ""} onClick={() => onChange(k)} dangerouslySetInnerHTML={{ __html: iconSvg(k, 22) }} />
          ))}
        </div>
      ),
    },
    value: num(name("الحجم (بكسل)", "Size (px)"), 16, 160),
    [lang]: textField(name("نص تحت الأيقونة (اختياري)", "Text under the icon (optional)")),
  }, { variant: "star", value: 48, ar: "", en: "", look: { color: "#104f3b", align: "center" } });
  el("courses", name("بطاقات الدورات", "Course cards"), { value: count }, { value: 3 });
  el("books", name("بطاقات الكتب", "Book cards"), { value: count }, { value: 3 });
  el("spacer", name("مسافة", "Spacer"), {}, { look: { p: [16, 0, 16, 0] } });
  return out;
}
