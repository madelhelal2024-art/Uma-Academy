"use client";
// The website's main menu: each link's Arabic and English names and where it
// goes (one of the site's pages or any address), in order. Published with
// the header and footer. "Programs" opens the list of programs by itself.
import { useEffect, useState } from "react";
import { ArrowUp, ArrowDown, Plus, Trash2, Send, RotateCcw, Info } from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import { builtins, initialPage, publicPath, siteMenu, validatePage, type MenuItem, type Page } from "../lib/site";
import type { Row } from "../lib/domain";

const special: [string, string, string][] = [
  ["/", "Home", "الرئيسية"],
  ["/library", "Library", "المكتبة"],
  ["/library/courses", "Courses", "الدورات"],
  ["/blog", "Blog", "المدونة"],
  ["/placement", "Placement test", "اختبار تحديد المستوى"],
  ["/book-class", "Book a live class", "احجز حصة مباشرة"],
  ["/contact", "Contact", "تواصل معنا"],
  ["/signup", "Sign up", "إنشاء حساب"],
  ["/login", "Sign in", "تسجيل الدخول"],
];

export default function MenuEditor({ rows, update }: { rows: Row[]; update: (d: any) => void }) {
  const docs = rows.filter((r) => r.page);
  const latest = docs.find((r) => r.slug === "layout");
  const published = docs.find((r) => r.slug === "layout" && r.kind === "publication")?.page || initialPage("layout");
  const layout: Page = latest && latest.kind !== "removed" ? latest.page : published;
  const draftWaiting = !!latest && latest.kind === "draft";
  const start = () => siteMenu(layout).map((m) => ({ ...m }));
  const [items, setItems] = useState<MenuItem[]>(start);
  const [touched, touch] = useState(false);
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const key = JSON.stringify(siteMenu(layout));
  useEffect(() => {
    if (!touched) setItems(start());
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when the saved menu changes, never over edits here
  }, [key]);
  const set = (list: MenuItem[]) => {
    touch(true);
    setItems(list);
  };
  // The site's pages to link to: its own pages, then the fixed ones.
  const pages = [
    ...special.map(([href, en, ar]) => ({ href, en, ar })),
    ...[...new Set([...Object.keys(builtins), ...docs.filter((d) => !d.page.post).map((d) => d.slug!)])]
      .filter((s) => !["layout", "home", "bookstore", "blog", "courses"].includes(s))
      .map((s) => {
        const d = docs.find((x) => x.slug === s)?.page || (Object.hasOwn(builtins, s) ? initialPage(s) : null);
        return { href: "/" + publicPath(s), en: d?.title || s, ar: d?.arTitle || d?.title || s };
      }),
  ];
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const list = [...items];
    [list[i], list[j]] = [list[j], list[i]];
    set(list);
  };
  const edit = (i: number, patch: Partial<MenuItem>) => set(items.map((m, k) => (k === i ? { ...m, ...patch } : m)));
  async function publish() {
    setBusy(true);
    setMsg("");
    try {
      const page = { ...layout, menu: items.map((m) => ({ en: m.en.trim(), ar: m.ar.trim(), href: m.href.trim() })) };
      validatePage(page);
      update(await api({ action: "publication", page, base: latest?.id || "" }));
      touch(false);
      setMsg(tx("The menu is published on the website."));
    } catch (e: any) {
      setMsg(tx(e.message));
    } finally {
      setBusy(false);
    }
  }
  const changed = JSON.stringify(items) !== JSON.stringify(siteMenu(layout));
  return (
    <div className="stack menu-editor">
      <div className="banner">
        <div>
          <span>{tx("WEBSITE PLATFORM")}</span>
          <h2>{tx("Menus & navigation")}</h2>
          <p>{tx("The links at the top of every page, in Arabic and English.")}</p>
        </div>
      </div>
      {draftWaiting && (
        <p className="notice">
          <Info /> {tx("The header and footer have an unpublished draft: publishing the menu publishes that draft too.")}
        </p>
      )}
      <section className="panel stack">
        <div className="row between">
          <h3>{tx("Preview")}</h3>
          <div className="row">
            {(["ar", "en"] as const).map((l) => (
              <button key={l} type="button" className={"chip" + (lang === l ? " on" : "")} onClick={() => setLang(l)}>
                {l === "ar" ? "العربية" : "English"}
              </button>
            ))}
          </div>
        </div>
        <nav className="menu-preview" dir={lang === "ar" ? "rtl" : "ltr"} aria-label={tx("Preview")}>
          <img src="/v18/logo.png" alt="" />
          <div>
            {items.map((m, i) => (
              <span key={i} className={i === 0 ? "on" : ""}>
                {(lang === "ar" ? m.ar : m.en) || "—"}
                {m.href === "/programs" ? " ▾" : ""}
              </span>
            ))}
          </div>
        </nav>
      </section>
      <section className="panel stack">
        <h3>{tx("Main menu")}</h3>
        <ol className="menu-items">
          {items.map((m, i) => {
            const known = pages.some((p) => p.href === m.href);
            return (
              <li key={i}>
                <b className="num">{i + 1}</b>
                <label>
                  {tx("Name in Arabic")}
                  <input dir="rtl" maxLength={45} value={m.ar} onChange={(e) => edit(i, { ar: e.target.value })} />
                </label>
                <label>
                  {tx("Name in English")}
                  <input dir="ltr" maxLength={45} value={m.en} onChange={(e) => edit(i, { en: e.target.value })} />
                </label>
                <label>
                  {tx("Goes to")}
                  <select
                    value={known ? m.href : "custom"}
                    onChange={(e) => {
                      if (e.target.value === "custom") return edit(i, { href: m.href || "https://" });
                      const p = pages.find((x) => x.href === e.target.value)!;
                      edit(i, { href: p.href, en: m.en || p.en, ar: m.ar || p.ar });
                    }}
                  >
                    {pages.map((p) => (
                      <option key={p.href} value={p.href}>
                        {lang === "ar" ? p.ar : p.en} ({p.href})
                      </option>
                    ))}
                    <option value="custom">{tx("Another address…")}</option>
                  </select>
                  {!known && <input dir="ltr" value={m.href} onChange={(e) => edit(i, { href: e.target.value })} aria-label={tx("Address")} />}
                </label>
                <div className="row tight">
                  <button type="button" className="icon" title={tx("Move up")} disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </button>
                  <button type="button" className="icon" title={tx("Move down")} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDown />
                  </button>
                  <button type="button" className="icon" title={tx("Remove")} onClick={() => set(items.filter((_, k) => k !== i))}>
                    <Trash2 />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
        <button type="button" disabled={items.length >= 17} onClick={() => set([...items, { en: "", ar: "", href: "/contact" }])}>
          <Plus /> {tx("Add a link")}
        </button>
        <small>{tx("The Programs link opens the list of programs by itself. Footer links are edited in the header and footer page.")}</small>
      </section>
      <div className="save-bar row between">
        <span className={"tag " + (changed ? "" : "ok")}>{changed ? tx("Unsaved changes") : tx("All changes saved")}</span>
        {msg && <span role="status">{msg}</span>}
        <div className="row">
          <button type="button" disabled={!changed || busy} onClick={() => (setItems(start()), touch(false))}>
            <RotateCcw /> {tx("Cancel")}
          </button>
          <button type="button" className="primary" disabled={!changed || busy || !items.length} onClick={publish}>
            <Send /> {tx("Publish the menu")}
          </button>
        </div>
      </div>
    </div>
  );
}
