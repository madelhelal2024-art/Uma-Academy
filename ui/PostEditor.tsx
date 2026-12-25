"use client";
// The blog article editor: one place for each language (title, summary,
// category, picture, the article itself and its questions), written with the
// rich text editor. The article text is kept as one "rich" block per post;
// older posts made of sections are turned into it the first time their text
// is edited.
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Eye,
  ExternalLink,
  ImagePlus,
  LayoutTemplate,
  Plus,
  Save,
  Trash2,
  CircleCheck,
  CircleX,
  PenLine,
  Image as ImageIcon,
  Search,
  Globe,
  Send,
  Video,
  ChevronDown,
} from "lucide-react";
import RichText, { textOf, words } from "./RichText";
import { Modal } from "./LessonStudio";
import { tx } from "./i18n";
import { api } from "./api";
import { formatArticle } from "../lib/rich";
import { esc, render, type Block, type Locale, type Page } from "../lib/site";

const bodyTypes = ["article", "text", "rich"];
const names: Record<Locale, string> = { ar: "العربية", en: "English" };

// One section's HTML in a language.
function sectionHtml(b: Block, l: Locale) {
  const head = String(b[l]?.[0] ?? "").trim();
  const body = String(b[l]?.[1] ?? "");
  return (
    (head ? "<h2>" + esc(head) + "</h2>" : "") +
    (b.type === "rich" ? body : formatArticle(body, (p) => p, esc))
  );
}
export function postBody(p: Page, l: Locale) {
  return p.blocks
    .filter((b) => bodyTypes.includes(b.type))
    .map((b) => sectionHtml(b, l))
    .join("");
}
// The page with its article text replaced by one block holding both languages.
export function withBody(p: Page, body: Record<Locale, string>): Page {
  const first = p.blocks.findIndex((b) => bodyTypes.includes(b.type));
  const rich: Block = {
    key: "body",
    type: "rich",
    en: ["", body.en],
    ar: ["", body.ar],
    images: [],
    alts: [],
    links: [],
    style: {},
  };
  const rest = p.blocks.filter((b) => !bodyTypes.includes(b.type));
  const at =
    first < 0
      ? 0
      : p.blocks.slice(0, first).filter((b) => !bodyTypes.includes(b.type))
          .length;
  return { ...p, blocks: [...rest.slice(0, at), rich, ...rest.slice(at)] };
}

type Status = "Draft" | "In review" | "Published" | "Scheduled" | "Archived";
type Props = {
  page: Page;
  layout: Page;
  busy: boolean;
  message: string;
  published: boolean;
  status: string;
  categories: string[];
  edit: (p: Page) => void;
  save: (action: "draft" | "publication" | "remove", next?: Page) => void;
  back: () => void;
  classic: () => void;
};
const statuses: Status[] = ["Draft", "In review", "Published", "Scheduled", "Archived"];
// A date-time field's value in the reader's own time zone.
const localInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function PostEditor({
  page: p,
  layout,
  busy,
  message,
  published,
  status: current,
  categories,
  edit,
  save,
  back,
  classic,
}: Props) {
  const [preview, show] = useState<Locale | null>(null);
  const [english, openEnglish] = useState(() => !!(p.title && p.title !== p.arTitle) || !!postBody(p, "en"));
  const [status, setStatus] = useState<Status>((statuses as string[]).includes(current) ? (current as Status) : "Draft");
  const [when, setWhen] = useState(localInput(p.publishAt));
  const [tag, setTag] = useState("");
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState("");
  const body = useMemo(() => ({ en: postBody(p, "en"), ar: postBody(p, "ar") }), [p]);
  const faq = p.blocks.filter((b) => b.type === "faq");
  const put = (patch: Partial<Page>) => edit({ ...p, ...patch });
  const setFaq = (list: Block[]) => edit({ ...p, blocks: [...p.blocks.filter((b) => b.type !== "faq"), ...list] });

  // Checks that make an article ready for readers, search and ads review.
  const check = (l: Locale) => {
    const html = body[l];
    const text = textOf(html);
    const t = l === "ar" ? p.arTitle : p.title;
    const d = l === "ar" ? p.arDescription : p.description;
    const seo = (l === "ar" ? p.arMetaTitle : p.metaTitle) || t;
    const key = (p.keyword || "").trim().toLowerCase();
    const picture = l === "ar" ? p.arShare || p.share : p.share;
    const alt = (l === "ar" ? p.arShareAlt : p.shareAlt) || p.shareAlt;
    return [
      ["A title", !!t.trim(), ""],
      ["Search title under 60 characters", seo.length > 0 && seo.length <= 60, String(seo.length)],
      ["Summary of 70 to 155 characters", d.length >= 70 && d.length <= 155, String(d.length)],
      ["A picture with a description", !!picture && !!alt, ""],
      ["At least 600 words", words(text) >= 600, String(words(text))],
      ["At least two headings", (html.match(/<h[23][\s>]/gi) || []).length >= 2, String((html.match(/<h[23][\s>]/gi) || []).length)],
      ["A link to an academy page", /href="\/(?!\/)/.test(html), ""],
      ...(key
        ? ([["The focus keyword in the title and the text", seo.toLowerCase().includes(key) && text.toLowerCase().includes(key), ""]] as [string, boolean, string][])
        : []),
    ] as [string, boolean, string][];
  };

  async function upload(file: File) {
    setUploading(true);
    setProblem("");
    try {
      const form = new FormData();
      form.append("file", file);
      const { fileId } = await api(form);
      put({ share: "/api/files/" + fileId, arShare: undefined });
    } catch (e: any) {
      setProblem(tx(e.message));
    } finally {
      setUploading(false);
    }
  }
  function store() {
    setProblem("");
    if (!p.arTitle.trim() && !p.title.trim()) return setProblem(tx("Write the title first."));
    // The page needs an English title too; the Arabic one stands in.
    const base: Page = { ...p, title: p.title.trim() || p.arTitle };
    if (status === "Archived") {
      if (confirm(tx("Archive this article? It leaves the site but is kept.")))
        save("remove");
      return;
    }
    if (status === "Scheduled") {
      const at = when ? new Date(when) : null;
      if (!at || at.getTime() <= Date.now()) return setProblem(tx("Choose a future date and time to publish."));
      return save("publication", { ...base, review: false, publishAt: at.toISOString() });
    }
    if (status === "Published") return save("publication", { ...base, review: false, publishAt: undefined });
    save("draft", { ...base, review: status === "In review", publishAt: undefined });
  }
  const addTag = () => {
    const t = tag.trim().replace(/^#/, "");
    if (!t) return;
    const list = [...new Set([...(p.tags || []), t])].slice(0, 15);
    put({ tags: list });
    setTag("");
  };
  const metaAr = p.arMetaTitle || p.arTitle;
  return (
    <div className="post-editor stack" dir="rtl">
      <section className="post-hero">
        <i>
          <PenLine />
        </i>
        <div>
          <small>{tx("New content for the blog")}</small>
          <h2>{published ? tx("Edit the article") : tx("Create a new article")}</h2>
          <div className="row chips">
            <span>
              <PenLine /> {tx("Rich content")}
            </span>
            <span>
              <ImageIcon /> {tx("Media")}
            </span>
            <span>
              <Search /> {tx("Search-ready")}
            </span>
          </div>
        </div>
        <button type="button" onClick={back}>
          <ArrowLeft /> {tx("Back to the list")}
        </button>
      </section>
      {message && <p role="status" className="notice">{message}</p>}

      <div className="post-grid">
        <div className="stack post-main">
          <section className="panel stack">
            <h3>
              <PenLine /> {tx("Main content")}
            </h3>
            <label>
              {tx("Title")} <b className="req">*</b>
              <input
                className="post-title"
                dir="rtl"
                maxLength={120}
                placeholder={tx("Write the article title…")}
                value={p.arTitle}
                onChange={(e) => put({ arTitle: e.target.value })}
              />
            </label>
            <label>
              {tx("Short link")}
              <span className="slug-field" dir="ltr">
                <b>/</b>
                <input value={p.slug} readOnly aria-label={tx("Short link")} />
              </span>
              <small>{tx("Used in the article's address; set when the article was created.")}</small>
            </label>
            <label>
              {tx("Short description")}
              <textarea
                dir="rtl"
                rows={3}
                maxLength={500}
                placeholder={tx("A short description shown in the article lists…")}
                value={p.arDescription}
                onChange={(e) => put({ arDescription: e.target.value })}
              />
              <small className="counter">{p.arDescription.length}/500 · {tx("Best between 70 and 155 for search")}</small>
            </label>
            <div className="post-body rtl" dir="rtl">
              <RichText
                label={tx("Content") + " *"}
                rows={20}
                placeholder={tx("Start writing here…")}
                value={body.ar}
                onChange={(html) => edit(withBody(p, { ...body, ar: html }))}
              />
            </div>
          </section>

          <section className="panel stack">
            <button type="button" className="fold" aria-expanded={english} onClick={() => openEnglish(!english)}>
              <Globe /> <b>{tx("English content")}</b> <span className="tag">{tx("Optional")}</span>
              <ChevronDown className={english ? "turn" : ""} />
            </button>
            {english && (
              <div className="stack" dir="ltr">
                <label>
                  English title
                  <input dir="ltr" maxLength={120} placeholder="Enter English title..." value={p.title === p.arTitle ? "" : p.title} onChange={(e) => put({ title: e.target.value })} />
                </label>
                <label>
                  English excerpt
                  <textarea dir="ltr" rows={3} maxLength={500} value={p.description} onChange={(e) => put({ description: e.target.value })} />
                  <small className="counter">{p.description.length}/500</small>
                </label>
                <div className="post-body ltr" dir="ltr">
                  <RichText label="English content" rows={16} placeholder="Start writing here…" value={body.en} onChange={(html) => edit(withBody(p, { ...body, en: html }))} />
                </div>
                <small>{tx("A language left empty is not shown: readers of that language are sent to the other one.")}</small>
              </div>
            )}
          </section>

          <section className="panel stack">
            <h3>{tx("Frequently asked questions")}</h3>
            {faq.map((q, i) => (
              <div className="box stack" key={q.key}>
                <div className="row">
                  <input
                    dir="rtl"
                    aria-label={tx("Question")}
                    placeholder={tx("Question")}
                    value={q.ar[0] || ""}
                    onChange={(e) => setFaq(faq.map((x, k) => (k === i ? { ...x, ar: [e.target.value, x.ar[1] || ""] } : x)))}
                  />
                  <button type="button" className="icon" title={tx("Remove")} onClick={() => setFaq(faq.filter((_, k) => k !== i))}>
                    <Trash2 />
                  </button>
                </div>
                <textarea
                  dir="rtl"
                  rows={2}
                  aria-label={tx("Answer")}
                  placeholder={tx("Answer")}
                  value={q.ar[1] || ""}
                  onChange={(e) => setFaq(faq.map((x, k) => (k === i ? { ...x, ar: [x.ar[0] || "", e.target.value] } : x)))}
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setFaq([
                  ...faq,
                  { key: "q" + Date.now().toString(36), type: "faq", en: ["", ""], ar: ["", ""], images: [], alts: [], links: [], style: {} },
                ])
              }
            >
              <Plus /> {tx("Add a question")}
            </button>
          </section>
        </div>

        <aside className="stack post-side">
          <section className="panel stack">
            <h3>
              <Send /> {tx("Publish and save")}
            </h3>
            <label>
              {tx("Status")}
              <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                {statuses.map((x) => (
                  <option key={x} value={x}>
                    {tx(x)}
                  </option>
                ))}
              </select>
            </label>
            {status === "Scheduled" && (
              <label>
                {tx("Publish on")}
                <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
                <small>{tx("The article goes live by itself at this time.")}</small>
              </label>
            )}
            <label>
              {tx("Category")}
              <input
                dir="rtl"
                list="post-categories"
                maxLength={60}
                placeholder={tx("No category")}
                value={p.arCategory || ""}
                onChange={(e) => put({ arCategory: e.target.value })}
              />
              <datalist id="post-categories">
                {categories.map((c) => (
                  <option key={c} value={c} label={c} />
                ))}
              </datalist>
            </label>
            <label>
              {tx("Category in English")}
              <input dir="ltr" maxLength={60} value={p.category || ""} onChange={(e) => put({ category: e.target.value })} />
            </label>
            <label>
              {tx("Tags")}
              <input
                dir="auto"
                maxLength={40}
                placeholder={tx("Add tags…")}
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag();
                  }
                }}
              />
              <small>{tx("Press Enter to add a tag")}</small>
            </label>
            {!!p.tags?.length && (
              <div className="tag-list">
                {p.tags.map((t) => (
                  <span key={t} className="tag">
                    #{t}
                    <button type="button" className="plain" aria-label={tx("Remove")} onClick={() => put({ tags: p.tags!.filter((x) => x !== t) })}>
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <label>
              {tx("Author")}
              <input maxLength={90} value={p.byline || ""} onChange={(e) => put({ byline: e.target.value })} />
            </label>
            <div className="toggles">
              {(
                [
                  ["featured", "Featured article", "Shown in the featured section"],
                  ["pinned", "Pin to the top", "Shown first in the list"],
                  ["comments", "Allow comments", "Readers can comment"],
                ] as const
              ).map(([k, label, note]) => (
                <label className="toggle" key={k}>
                  <span>
                    <b>{tx(label)}</b>
                    <small>{tx(note)}</small>
                  </span>
                  <input type="checkbox" role="switch" checked={!!p[k]} onChange={(e) => put({ [k]: e.target.checked } as Partial<Page>)} />
                </label>
              ))}
            </div>
            {problem && <p role="alert">{problem}</p>}
            <button type="button" className="primary save-post" disabled={busy} onClick={store}>
              <Save /> {tx("Save the article")}
            </button>
            <div className="row">
              <button type="button" onClick={() => show("ar")}>
                <Eye /> {tx("Preview")}
              </button>
              {published && (
                <a className="button" href={"/ar/" + p.slug} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> {tx("View on the site")}
                </a>
              )}
            </div>
          </section>

          <section className="panel stack">
            <h3>
              <ImageIcon /> {tx("Featured image")}
            </h3>
            {p.arShare || p.share ? <img className="post-picture" src={p.arShare || p.share} alt={p.arShareAlt || p.shareAlt || ""} /> : <p className="empty">{tx("No picture yet")}</p>}
            <label className="button">
              <ImagePlus /> {uploading ? tx("Uploading…") : tx("Upload a picture")}
              <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label={tx("Upload a picture")} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            <label>
              {tx("Or the picture's link")}
              <input dir="ltr" placeholder="https://..." value={p.share.startsWith("/api/files/") ? "" : p.share} onChange={(e) => put({ share: e.target.value.trim(), arShare: undefined })} />
            </label>
            <label>
              {tx("Alternative text")}
              <input dir="rtl" maxLength={200} placeholder={tx("Describe the picture for search engines")} value={p.arShareAlt || ""} onChange={(e) => put({ arShareAlt: e.target.value })} />
            </label>
            <label>
              {tx("Alternative text in English")}
              <input dir="ltr" maxLength={200} value={p.shareAlt || ""} onChange={(e) => put({ shareAlt: e.target.value })} />
              <small>{tx("Helps the site appear in search results")}</small>
            </label>
            {p.share && (
              <button type="button" onClick={() => put({ share: "", arShare: undefined })}>
                <Trash2 /> {tx("Remove the picture")}
              </button>
            )}
          </section>

          <section className="panel stack">
            <h3>
              <Video /> {tx("Featured video")} <span className="tag">{tx("Optional")}</span>
            </h3>
            <label>
              {tx("Video link")}
              <input dir="ltr" placeholder={tx("A YouTube or Vimeo link…")} value={p.video || ""} onChange={(e) => put({ video: e.target.value.trim() || undefined })} />
              <small>{tx("Shown at the top of the article when added")}</small>
            </label>
          </section>

          <section className="panel stack seo-panel">
            <h3>
              <Search /> {tx("Search (SEO)")}
            </h3>
            <label>
              {tx("Search title")}
              <input dir="rtl" maxLength={70} placeholder={p.arTitle} value={p.arMetaTitle || ""} onChange={(e) => put({ arMetaTitle: e.target.value })} />
              <small className="counter">{metaAr.length}/60</small>
            </label>
            <label>
              {tx("Search title in English")}
              <input dir="ltr" maxLength={70} placeholder={p.title} value={p.metaTitle || ""} onChange={(e) => put({ metaTitle: e.target.value })} />
            </label>
            <label>
              {tx("Focus keyword")}
              <input dir="auto" maxLength={60} value={p.keyword || ""} onChange={(e) => put({ keyword: e.target.value })} />
            </label>
            <div className="serp" dir="rtl" aria-label={tx("How it looks in Google")}>
              <small dir="ltr">uma-academy.example › ar › {p.slug}</small>
              <b>{metaAr || tx("Article title")}</b>
              <p>{p.arDescription || tx("The short description appears here.")}</p>
            </div>
            {(["ar", "en"] as Locale[]).map((l) => (
              <div key={l} className="readiness">
                <h4>
                  {tx("Article checks")} · {names[l]}
                </h4>
                <ul>
                  {check(l).map(([label, ok, note]) => (
                    <li key={label} className={ok ? "ok" : ""}>
                      {ok ? <CircleCheck /> : <CircleX />} <span>{tx(label)}</span> {note && <small>{note}</small>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <small>{tx("Articles that pass these checks are better placed in search and in ads review.")}</small>
          </section>
          <button type="button" className="plain" onClick={classic}>
            <LayoutTemplate /> {tx("Open in the page designer")}
          </button>
        </aside>
      </div>

      {preview && (
        <Modal title={tx("Preview") + " · " + names[preview]} onClose={() => show(null)}>
          <div className="row">
            {(["ar", "en"] as Locale[]).map((l) => (
              <button key={l} type="button" className={"chip" + (preview === l ? " on" : "")} onClick={() => show(l)}>
                {names[l]}
              </button>
            ))}
          </div>
          <iframe className="post-preview" title={tx("Preview")} sandbox="" srcDoc={render(p, layout, preview, false, false)} />
        </Modal>
      )}
    </div>
  );
}
