"use client";
// The website's settings, in tabs: general contact details, social links,
// search, header and footer, maintenance and extra style. Each setting is
// applied to the live pages when saved.
import { useEffect, useState } from "react";
import { Settings, Share2, Search, PanelsTopLeft, Wrench, Code, Save, X, ImagePlus, Palette, Plug } from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import { SOCIAL_NETWORKS, type Row, type SiteSettings as Settings_ } from "../lib/domain";

const empty: Settings_ = {
  whatsapp: "",
  phone: "",
  email: "",
  address: "",
  arAddress: "",
  social: {},
  google: "",
  bing: "",
  shareImage: "",
  sticky: true,
  footer: "standard",
  mode: "device",
  maintenance: false,
  maintenanceText: "",
  arMaintenanceText: "",
  css: "",
};
const tabs = [
  ["general", "General", Settings],
  ["social", "Social media", Share2],
  ["seo", "SEO", Search],
  ["layout", "Header and footer", PanelsTopLeft],
  ["maintenance", "Maintenance", Wrench],
  ["advanced", "Advanced", Code],
] as const;
const networkNames: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  x: "X (Twitter)",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  telegram: "Telegram",
};

export default function SiteSettings({ rows, update, go }: { rows: Row[]; update: (d: any) => void; go: (page: string) => void }) {
  const saved = rows.find((r) => r.kind === "sitesettings" && r.status === "Published")?.settings;
  const [v, setV] = useState<Settings_>({ ...empty, ...saved });
  const [touched, touch] = useState(false);
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("general");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [uploading, setUploading] = useState(false);
  const key = JSON.stringify(saved || null);
  useEffect(() => {
    if (!touched) setV({ ...empty, ...saved });
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only when the saved settings change, never over edits here
  }, [key]);
  const put = (patch: Partial<Settings_>) => {
    touch(true);
    setV({ ...v, ...patch });
  };
  const changed = JSON.stringify({ ...empty, ...saved }) !== JSON.stringify(v);
  async function save() {
    setBusy(true);
    setMsg("");
    try {
      update(await api({ action: "saveSiteSettings", settings: v }));
      touch(false);
      setMsg(tx("Settings saved and applied to the website."));
    } catch (e: any) {
      setMsg(tx(e.message));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const { fileId } = await api(form);
      put({ shareImage: "/api/files/" + fileId });
    } catch (e: any) {
      setMsg(tx(e.message));
    } finally {
      setUploading(false);
    }
  }
  const field = (label: string, k: keyof Settings_, props: Record<string, any> = {}, note = "") => (
    <label>
      {tx(label)}
      <input value={String(v[k] ?? "")} onChange={(e) => put({ [k]: e.target.value } as Partial<Settings_>)} {...props} />
      {note && <small>{tx(note)}</small>}
    </label>
  );
  return (
    <div className="stack site-settings">
      <div className="banner">
        <div>
          <span>{tx("WEBSITE PLATFORM")}</span>
          <h2>{tx("Site settings")}</h2>
          <p>{tx("Contact details, social links, search, header and footer, and maintenance, for the whole website.")}</p>
          <div className="row chips">
            <span className={"tag " + (v.maintenance ? "" : "ok")}>{v.maintenance ? tx("Under maintenance") : tx("Website live")}</span>
          </div>
        </div>
      </div>
      <div className="settings-tabs" role="tablist">
        {tabs.map(([k, label, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            <Icon /> {tx(label)}
          </button>
        ))}
      </div>
      <section className="panel stack">
        {tab === "general" && (
          <>
            <h3>{tx("Contact details")}</h3>
            <div className="grid2">
              {field("WhatsApp number", "whatsapp", { dir: "ltr", placeholder: "201xxxxxxxxx", inputMode: "numeric" }, "With the country code, digits only. Used by the website's WhatsApp button.")}
              {field("Phone", "phone", { dir: "ltr", placeholder: "+20 …" })}
              {field("Email", "email", { dir: "ltr", type: "email", placeholder: "info@…" })}
              {field("Address (Arabic)", "arAddress", { dir: "rtl" })}
              {field("Address (English)", "address", { dir: "ltr" })}
            </div>
            <small>{tx("Search engines read these details from every page.")}</small>
          </>
        )}
        {tab === "social" && (
          <>
            <h3>{tx("Social media links")}</h3>
            <div className="grid2">
              {SOCIAL_NETWORKS.map((n) => (
                <label key={n}>
                  {networkNames[n]}
                  <input
                    dir="ltr"
                    placeholder="https://"
                    value={v.social?.[n] || ""}
                    onChange={(e) => put({ social: { ...v.social, [n]: e.target.value.trim() } })}
                  />
                </label>
              ))}
            </div>
            <small>{tx("Filled links appear in the website footer and tell search engines these accounts are yours.")}</small>
          </>
        )}
        {tab === "seo" && (
          <>
            <h3>{tx("Search engines")}</h3>
            <div className="grid2">
              {field("Google Search Console code", "google", { dir: "ltr" }, "The content of Google's HTML tag only.")}
              {field("Bing Webmaster code", "bing", { dir: "ltr" }, "The content of Bing's HTML tag only.")}
            </div>
            <h3>{tx("Default share image")}</h3>
            <div className="row share-image">
              {v.shareImage ? <img src={v.shareImage} alt="" /> : <span className="empty">{tx("The academy's default image is used.")}</span>}
              <div className="stack">
                <label className="button">
                  <ImagePlus /> {uploading ? tx("Uploading…") : tx("Upload a picture")}
                  <input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
                </label>
                {v.shareImage && (
                  <button type="button" onClick={() => put({ shareImage: "" })}>
                    <X /> {tx("Remove")}
                  </button>
                )}
                <small>{tx("Shown when a page without its own picture is shared. Best 1200 × 630.")}</small>
              </div>
            </div>
          </>
        )}
        {tab === "layout" && (
          <>
            <h3>{tx("Header")}</h3>
            <label className="toggle-row">
              <input type="checkbox" checked={v.sticky} onChange={(e) => put({ sticky: e.target.checked })} />
              <span>
                <b>{tx("Keep the header at the top while scrolling")}</b>
              </span>
            </label>
            <h3>{tx("Footer style")}</h3>
            <div className="footer-pick">
              {(["standard", "simple"] as const).map((f) => (
                <button key={f} type="button" className={v.footer === f ? "on" : ""} aria-pressed={v.footer === f} onClick={() => put({ footer: f })}>
                  <i className={"fp " + f}>
                    <span />
                    <span />
                    <span />
                    <span />
                  </i>
                  {tx(f === "standard" ? "Standard: logo and link columns" : "Simple: logo and copyright")}
                </button>
              ))}
            </div>
            <h3>{tx("Visitors' default mode")}</h3>
            <select value={v.mode} onChange={(e) => put({ mode: e.target.value })}>
              <option value="device">{tx("Follow the visitor's device")}</option>
              <option value="light">{tx("Light")}</option>
              <option value="dark">{tx("Dark")}</option>
            </select>
            <small>{tx("Visitors can still switch with the moon button.")}</small>
            <div className="row">
              <button type="button" onClick={() => go("Design & appearance")}>
                <Palette /> {tx("Colours, fonts and corners")}
              </button>
              <button type="button" onClick={() => go("Menus & navigation")}>
                <PanelsTopLeft /> {tx("Menus & navigation")}
              </button>
            </div>
            <small>{tx("Arabic pages are right-to-left and English pages left-to-right, by themselves.")}</small>
          </>
        )}
        {tab === "maintenance" && (
          <>
            <h3>{tx("Maintenance mode")}</h3>
            <label className="toggle-row danger">
              <input type="checkbox" checked={v.maintenance} onChange={(e) => put({ maintenance: e.target.checked })} />
              <span>
                <b>{tx("Show visitors a maintenance notice")}</b>
                <small>{tx("Visitors and learners see the notice; administrators still see the whole site. The platform and sign-in keep working.")}</small>
              </span>
            </label>
            <div className="grid2">
              <label>
                {tx("Message (Arabic)")}
                <textarea dir="rtl" rows={3} maxLength={400} value={v.arMaintenanceText} onChange={(e) => put({ arMaintenanceText: e.target.value })} />
              </label>
              <label>
                {tx("Message (English)")}
                <textarea dir="ltr" rows={3} maxLength={400} value={v.maintenanceText} onChange={(e) => put({ maintenanceText: e.target.value })} />
              </label>
            </div>
          </>
        )}
        {tab === "advanced" && (
          <>
            <h3>{tx("Extra CSS")}</h3>
            <textarea dir="ltr" className="code" rows={12} maxLength={20000} value={v.css} onChange={(e) => put({ css: e.target.value })} placeholder=".hero h1 { letter-spacing: 0; }" />
            <small>{tx("Added after the website's own style on every page. Leave empty if unsure.")}</small>
            <h3>
              <Plug /> {tx("Analytics and ads")}
            </h3>
            <p className="empty">{tx("Google Analytics, Meta Pixel and AdSense are set in Integrations, with the site's security rules updated for them.")}</p>
          </>
        )}
      </section>
      <div className="save-bar row between">
        <span className={"tag " + (changed ? "" : "ok")}>{changed ? tx("Unsaved changes") : tx("All changes saved")}</span>
        {msg && <span role="status">{msg}</span>}
        <div className="row">
          <button type="button" disabled={!changed || busy} onClick={() => (setV({ ...empty, ...saved }), touch(false))}>
            <X /> {tx("Cancel")}
          </button>
          <button type="button" className="primary" disabled={!changed || busy} onClick={save}>
            <Save /> {tx("Save settings")}
          </button>
        </div>
      </div>
    </div>
  );
}
