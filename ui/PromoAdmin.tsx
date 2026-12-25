"use client";
// The website's offer popup: a large window for offers and discounts, with
// a picture, a coupon code, a countdown, dates, pages, people and frequency.
import { useState } from "react";
import { BadgePercent, ExternalLink, Save, Upload } from "lucide-react";
import type { PromoPopup, Row } from "../lib/domain";
import { tx } from "./i18n";
import { api } from "./api";

const tones: [PromoPopup["tone"], string][] = [
  ["copper", "#104f3b"],
  ["dark", "#2f3140"],
  ["gold", "#c48a1c"],
  ["green", "#1f7a3d"],
];
const blank: PromoPopup = {
  titleAr: "", titleEn: "", textAr: "", textEn: "", image: "", ctaAr: "", ctaEn: "", href: "/pricing", code: "",
  start: "", until: "", size: "large", layout: "side", tone: "copper", delay: 3, often: "once", pages: "all", audience: "everyone",
};
// An ISO time for a datetime-local field, and back.
const local = (iso?: string) => (iso ? new Date(new Date(iso).getTime() - new Date(iso).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const iso = (v: string) => (v ? new Date(v).toISOString() : "");

export default function PromoAdmin({ rows, busy, send }: { rows: Row[]; busy: boolean; send: (p: any) => Promise<boolean> }) {
  const row = rows.find((r) => r.kind === "sitepopup");
  const [q, setQ] = useState<PromoPopup>({ ...blank, ...(row?.popup || {}) });
  const [enabled, setEnabled] = useState(row ? row.status === "Published" : false);
  const [saved, setSaved] = useState("");
  const [uploading, setUploading] = useState(false);
  const put = (patch: Partial<PromoPopup>) => {
    setSaved("");
    setQ((v) => ({ ...v, ...patch }));
  };
  const text = (k: keyof PromoPopup, label: string, opts: { area?: boolean; dir?: "rtl" | "ltr"; max?: number; placeholder?: string } = {}) => (
    <label>
      {tx(label)}
      {opts.area ? (
        <textarea rows={3} dir={opts.dir || "auto"} maxLength={opts.max} value={String(q[k] ?? "")} onChange={(e) => put({ [k]: e.target.value } as any)} />
      ) : (
        <input dir={opts.dir || "auto"} maxLength={opts.max} placeholder={opts.placeholder} value={String(q[k] ?? "")} onChange={(e) => put({ [k]: e.target.value } as any)} />
      )}
    </label>
  );
  const pick = (k: keyof PromoPopup, label: string, options: [string, string][]) => (
    <label>
      {tx(label)}
      <select value={String(q[k])} onChange={(e) => put({ [k]: k === "delay" ? Number(e.target.value) : e.target.value } as any)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {tx(l)}
          </option>
        ))}
      </select>
    </label>
  );
  const save = async () => {
    const ok = await send({ action: "savePopup", enabled, popup: { ...q, start: q.start || "", until: q.until || "" } });
    if (ok) setSaved(tx("Saved"));
  };
  return (
    <div className="stack promo-admin">
      <section className="panel stack">
        <div className="row between">
          <h2 className="row">
            <BadgePercent /> {tx("Offer popup")}
          </h2>
          <label className="row switch-row">
            <input type="checkbox" checked={enabled} onChange={(e) => { setEnabled(e.target.checked); setSaved(""); }} />
            {tx(enabled ? "On" : "Off")}
          </label>
        </div>
        <p className="muted">{tx("A large window that opens on the website for an offer or a discount. Visitors close it once; it returns according to how often you choose.")}</p>
        <div className="grid2">
          {text("titleAr", "Title (Arabic)", { dir: "rtl", max: 120, placeholder: "خصم 30% على كل الباقات" })}
          {text("titleEn", "Title (English)", { dir: "ltr", max: 120, placeholder: "30% off every plan" })}
          {text("textAr", "Text (Arabic)", { area: true, dir: "rtl", max: 600 })}
          {text("textEn", "Text (English)", { area: true, dir: "ltr", max: 600 })}
          {text("ctaAr", "Button (Arabic)", { dir: "rtl", max: 40, placeholder: "استفد من العرض" })}
          {text("ctaEn", "Button (English)", { dir: "ltr", max: 40, placeholder: "Get the offer" })}
          {text("href", "Button link", { dir: "ltr", max: 300, placeholder: "/pricing" })}
          {text("code", "Discount code (optional)", { dir: "ltr", max: 40, placeholder: "RAMADAN30" })}
        </div>
        <div className="row promo-pic">
          {q.image && <img src={q.image} alt="" />}
          <label className="button">
            <Upload /> {uploading ? tx("Uploading…") : tx(q.image ? "Change the picture" : "Upload a picture")}
            <input
              type="file"
              hidden
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setUploading(true);
                try {
                  const form = new FormData();
                  form.append("file", f);
                  form.append("level", "Website");
                  put({ image: "/api/files/" + (await api(form)).fileId });
                } catch (x: any) {
                  alert(tx(x.message));
                } finally {
                  setUploading(false);
                }
              }}
            />
          </label>
          {q.image && (
            <button type="button" className="plain" onClick={() => put({ image: "" })}>
              {tx("Remove")}
            </button>
          )}
        </div>
      </section>

      <section className="panel stack">
        <h3>{tx("When and where")}</h3>
        <div className="grid2">
          <label>
            {tx("Show from (optional)")}
            <input type="datetime-local" value={local(q.start)} onChange={(e) => put({ start: iso(e.target.value) })} />
          </label>
          <label>
            {tx("Until (optional, with a countdown)")}
            <input type="datetime-local" value={local(q.until)} onChange={(e) => put({ until: iso(e.target.value) })} />
          </label>
          {pick("often", "How often", [
            ["once", "Once per visitor"],
            ["daily", "Once a day"],
            ["visit", "Once per visit"],
            ["always", "On every page"],
          ])}
          {pick("delay", "Opens after", [
            ["0", "At once"],
            ["3", "3 seconds"],
            ["5", "5 seconds"],
            ["10", "10 seconds"],
            ["20", "20 seconds"],
          ])}
          {pick("pages", "On which pages", [
            ["all", "Every page"],
            ["home", "Home page only"],
            ["store", "Library, courses and prices"],
          ])}
          {pick("audience", "For whom", [
            ["everyone", "Everyone"],
            ["visitors", "Visitors not signed in"],
            ["members", "Signed-in members"],
          ])}
        </div>
      </section>

      <section className="panel stack">
        <h3>{tx("Look")}</h3>
        <div className="grid2">
          {pick("size", "Size", [
            ["large", "Large window"],
            ["full", "Almost the whole screen"],
          ])}
          {pick("layout", "Layout", [
            ["side", "Picture beside the text"],
            ["top", "Picture above the text"],
            ["cover", "Picture behind the text"],
          ])}
        </div>
        <div className="row promo-tones" role="radiogroup" aria-label={tx("Colour")}>
          {tones.map(([k, c]) => (
            <button key={k} type="button" role="radio" aria-checked={q.tone === k} aria-label={k} className={q.tone === k ? "on" : ""} style={{ background: c }} onClick={() => put({ tone: k })} />
          ))}
        </div>
      </section>

      <div className="row">
        <button type="button" className="primary" disabled={busy} onClick={save}>
          <Save /> {tx("Save")}
        </button>
        <a className="button" href="/ar?promo=1" target="_blank" rel="noreferrer">
          <ExternalLink /> {tx("See it on the website")}
        </a>
        {saved && <span role="status" className="muted">{saved}</span>}
      </div>
      <small className="muted">{tx("The preview shows the last saved version, even while it is off. Save first.")}</small>
    </div>
  );
}
