"use client";
// The website's one identity: five colours with their shades and contrast
// checks, the Arabic and English fonts, and the corners. A live preview shows
// the real home page before the identity is applied to every page.
import { useEffect, useMemo, useState } from "react";
import { Palette, Type, Square, RotateCcw, Check, ExternalLink, Eye } from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import { BRAND_DEFAULT, BRAND_FONTS, type Brand, type Row } from "../lib/domain";
import { brandCss } from "../lib/site";

// Contrast ratio between two colours (WCAG 2).
function lum(hex: string) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
// A shade: mixed with white (t > 0) or black (t < 0).
function mix(hex: string, t: number) {
  const to = t > 0 ? 255 : 0;
  const k = Math.abs(t);
  return "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, "0")).join("");
}
const valid = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

const colours: [keyof Brand, string, string, string][] = [
  ["primary", "Main colour", "Buttons, links and highlights", "#ffffff"],
  ["secondary", "Second colour", "Lines, icons and gradients", "#ffffff"],
  ["text", "Text colour", "Headings and paragraphs", "#ffffff"],
  ["soft", "Soft background", "Tags and gentle panels", ""],
  ["dark", "Footer colour", "The footer and dark bands", "#ffffff"],
];

export default function BrandStudio({ rows, update }: { rows: Row[]; update: (d: any) => void }) {
  const saved = rows.find((r) => r.kind === "sitebrand" && r.status === "Published")?.brand;
  const [b, setB] = useState<Brand>(saved || BRAND_DEFAULT);
  const [touched, touch] = useState(false);
  const set = (x: Brand) => {
    touch(true);
    setB(x);
  };
  // Fresh data from the server shows until the identity is edited here.
  const savedKey = JSON.stringify(saved || null);
  useEffect(() => {
    if (!touched) setB(saved || BRAND_DEFAULT);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when the saved identity changes, never over edits here
  }, [savedKey]);
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [page, setPage] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const put = (patch: Partial<Brand>) => set({ ...b, ...patch });
  const changed = JSON.stringify(b) !== JSON.stringify(saved || BRAND_DEFAULT);
  const ok = colours.every(([k]) => valid(String(b[k])));

  // The real home page, fetched once per language, for the preview.
  useEffect(() => {
    let live = true;
    fetch(lang === "ar" ? "/ar" : "/")
      .then((r) => r.text())
      .then((h) => live && setPage(h.replace(/<style id="brand">[\s\S]*?<\/style>/, "").replace(/<script[\s\S]*?<\/script>/g, "")))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [lang]);
  const preview = useMemo(() => (page && ok ? page.replace("</head>", brandCss(b, lang) + "</head>") : ""), [page, b, lang, ok]);

  async function save(reset = false) {
    setBusy(true);
    setMsg("");
    try {
      const data = await api({ action: "saveBrand", brand: b, reset });
      update(data);
      if (reset) setB(BRAND_DEFAULT);
      touch(false);
      setMsg(tx(reset ? "The approved identity is back on every page." : "The identity is applied to every page."));
    } catch (e: any) {
      setMsg(tx(e.message));
    } finally {
      setBusy(false);
    }
  }

  const checks: [string, number][] = valid(b.primary) && valid(b.text) && valid(b.dark)
    ? [
        ["White text on the main colour", contrast("#ffffff", b.primary)],
        ["Text on a white page", contrast(b.text, "#ffffff")],
        ["White text on the footer", contrast("#ffffff", b.dark)],
        ["Main colour on the soft background", valid(b.soft) ? contrast(b.primary, b.soft) : 0],
      ]
    : [];
  return (
    <div className="stack brand-studio">
      <div className="banner">
        <div>
          <span>{tx("WEBSITE PLATFORM")}</span>
          <h2>{tx("Design & appearance")}</h2>
          <p>{tx("One identity for the whole site: change a colour or a font here and every page follows.")}</p>
        </div>
        <div className="row">
          <a className="button brand-view" href={lang === "ar" ? "/ar" : "/"} target="_blank" rel="noopener noreferrer">
            <ExternalLink /> {tx("View the site")}
          </a>
        </div>
      </div>
      {msg && <p role="status" className="notice">{msg}</p>}
      <div className="brand-grid">
        <div className="stack">
          <section className="panel stack">
            <h3>
              <Palette /> {tx("Colours")}
            </h3>
            {colours.map(([k, label, note]) => {
              const v = String(b[k]);
              return (
                <div className="brand-colour" key={k}>
                  <input type="color" aria-label={tx(label)} value={valid(v) ? v : "#000000"} onChange={(e) => put({ [k]: e.target.value } as Partial<Brand>)} />
                  <div>
                    <b>{tx(label)}</b>
                    <small>{tx(note)}</small>
                  </div>
                  <input className="hex" dir="ltr" aria-label={tx(label) + " (HEX)"} value={v} maxLength={7} onChange={(e) => put({ [k]: e.target.value.trim() } as Partial<Brand>)} />
                  {valid(v) && (
                    <div className="shades" aria-hidden="true">
                      {[0.9, 0.7, 0.5, 0.3, 0.15, 0, -0.15, -0.3, -0.5].map((t) => (
                        <span key={t} style={{ background: mix(v, t) }} title={mix(v, t)} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          <section className="panel stack">
            <h3>{tx("Readability (WCAG)")}</h3>
            <ul className="contrast">
              {checks.map(([label, r]) => (
                <li key={label} className={r >= 4.5 ? "ok" : r >= 3 ? "fair" : "bad"}>
                  <span>{tx(label)}</span>
                  <b dir="ltr">{r.toFixed(1)}:1</b>
                  <small>{r >= 4.5 ? "AA" : r >= 3 ? tx("Large text only") : tx("Too weak")}</small>
                </li>
              ))}
            </ul>
            <small>{tx("4.5:1 or more reads well for everyone.")}</small>
          </section>
          <section className="panel stack">
            <h3>
              <Type /> {tx("Fonts")}
            </h3>
            <label>
              {tx("Arabic pages")}
              <select value={b.arFont} onChange={(e) => put({ arFont: e.target.value })}>
                {BRAND_FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <span className="font-sample" dir="rtl" style={{ fontFamily: '"' + b.arFont + '"' }}>
                تعلّم العربية والقرآن بثقة
              </span>
            </label>
            <label>
              {tx("English pages")}
              <select value={b.enFont} onChange={(e) => put({ enFont: e.target.value })}>
                {BRAND_FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
              <span className="font-sample" dir="ltr" style={{ fontFamily: '"' + b.enFont + '"' }}>
                Learn Arabic and the Qur'an with confidence
              </span>
            </label>
            <small>{tx("These fonts are on every device, so pages stay fast.")}</small>
          </section>
          <section className="panel stack">
            <h3>
              <Square /> {tx("Corners")}
            </h3>
            <div className="row corner-pick">
              {(["sharp", "soft", "round"] as const).map((r) => (
                <button key={r} type="button" className={"corner " + r + (b.radius === r ? " on" : "")} aria-pressed={b.radius === r} onClick={() => put({ radius: r })}>
                  <i />
                  {tx({ sharp: "Sharp", soft: "Soft", round: "Round" }[r])}
                </button>
              ))}
            </div>
          </section>
          <div className="row brand-actions">
            <button type="button" className="primary" disabled={busy || !ok || !changed} onClick={() => save(false)}>
              <Check /> {tx("Apply to the whole site")}
            </button>
            <button type="button" disabled={busy || (!saved && !changed)} onClick={() => (saved ? save(true) : set(BRAND_DEFAULT))}>
              <RotateCcw /> {tx("Restore the approved identity")}
            </button>
          </div>
        </div>
        <section className="panel stack brand-preview">
          <div className="row between">
            <h3>
              <Eye /> {tx("Live preview")}
            </h3>
            <div className="row">
              {(["ar", "en"] as const).map((l) => (
                <button key={l} type="button" className={"chip" + (lang === l ? " on" : "")} onClick={() => setLang(l)}>
                  {l === "ar" ? "العربية" : "English"}
                </button>
              ))}
            </div>
          </div>
          {preview ? <iframe title={tx("Live preview")} sandbox="" srcDoc={preview} /> : <p className="empty">{tx("Loading…")}</p>}
          {changed && <small>{tx("Not applied yet: only you see this preview.")}</small>}
        </section>
      </div>
    </div>
  );
}
