"use client";
// The Integrations page: email, AI providers, analytics and ads, payments,
// and what is planned. Secret keys are write-only: they are sealed by the
// server, and this page only learns whether each is set and its last four
// characters.
import { useEffect, useState } from "react";
import { Mail, Bot, BarChart3, CreditCard, LogIn, HardDrive, Video, KeyRound, CheckCircle2, AlertCircle, Save, Trash2, PlugZap, ShieldCheck } from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import type { Row } from "../lib/domain";

type Status = {
  canStore: boolean;
  inUse: Record<string, "page" | "env" | "">;
  payments: { xpay: boolean; xpayLive: boolean; paypal: boolean; paypalLive: boolean; stripe?: boolean; stripeLive?: boolean };
};

export default function Integrations({ rows, update }: { rows: Row[]; update: (d: any) => void }) {
  const rec = rows.find((r) => r.kind === "integrations")?.integrations;
  const [pub, setPub] = useState<Record<string, string>>({ ...(rec?.public || {}) });
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [checks, setChecks] = useState<Record<string, { ok: boolean; detail: string } | "…">>({});
  const recKey = JSON.stringify(rec?.public || {});
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- recKey stands for the saved values
  useEffect(() => setPub({ ...(rec?.public || {}) }), [recKey]);
  const refresh = () =>
    api({ action: "integrationStatus" })
      .then(setStatus)
      .catch(() => {});
  useEffect(() => {
    refresh();
  }, []);

  async function save(secrets: Record<string, string | null> = keys) {
    setBusy(true);
    setMsg("");
    try {
      update(await api({ action: "saveIntegrations", public: pub, secrets }));
      setKeys({});
      setMsg(tx("Saved. Keys are stored encrypted and never shown again."));
      refresh();
    } catch (e: any) {
      setMsg(tx(e.message));
    } finally {
      setBusy(false);
    }
  }
  async function test(what: string) {
    setChecks((c) => ({ ...c, [what]: "…" }));
    try {
      const name = ({ claude: "ANTHROPIC_API_KEY", gemini: "GEMINI_API_KEY", openai: "OPENAI_API_KEY" } as Record<string, string>)[what];
      if (what === "email" && (keys.RESEND_API_KEY || pubChanged)) {
        setChecks((c) => ({ ...c, [what]: { ok: false, detail: tx("Save the changes first, then test the email.") } }));
        return;
      }
      const r = await api({ action: "testIntegration", what, key: name ? keys[name] || undefined : undefined });
      setChecks((c) => ({ ...c, [what]: { ok: r.ok, detail: tx(r.detail) } }));
    } catch (e: any) {
      setChecks((c) => ({ ...c, [what]: { ok: false, detail: tx(e.message) } }));
    }
  }
  const where = (k: string) => status?.inUse?.[k] || "";
  const pubChanged = JSON.stringify(pub) !== JSON.stringify({ ...(rec?.public || {}) });
  const unsaved = Object.values(keys).some((v) => v.trim()) || pubChanged;
  const badge = (k: string) => {
    const w = where(k);
    return (
      <span className={"tag " + (w ? "ok" : "")}>
        {w === "page" ? tx("Set here") : w === "env" ? tx("Set in Vercel") : tx("Not set")}
      </span>
    );
  };
  // A write-only key field: shows whether a key is set, takes a new one.
  const keyField = (k: string, label: string) => {
    const saved = rec?.secrets?.[k];
    return (
      <div className="key-field">
        <label>
          <span className="row between">
            <span>
              <KeyRound /> {tx(label)}
            </span>
            {badge(k)}
          </span>
          <input
            type="password"
            dir="ltr"
            autoComplete="off"
            spellCheck={false}
            placeholder={saved?.set ? "•••• •••• " + (saved.hint || "") + "  ·  " + tx("type to replace") : tx("Paste the key")}
            value={keys[k] || ""}
            onChange={(e) => setKeys({ ...keys, [k]: e.target.value })}
          />
        </label>
        {!!keys[k]?.trim() && <small className="unsaved">{tx("Not saved yet")}</small>}
        {saved?.set && (
          <button type="button" className="icon" title={tx("Remove the key")} disabled={busy} onClick={() => confirm(tx("Remove this key?")) && save({ [k]: null })}>
            <Trash2 />
          </button>
        )}
      </div>
    );
  };
  const checkLine = (what: string) => {
    const c = checks[what];
    return (
      <span className="check-line">
        <button type="button" onClick={() => test(what)} disabled={c === "…"}>
          <PlugZap /> {tx("Test")}
        </button>
        {c && c !== "…" && (
          <small className={c.ok ? "ok" : "bad"}>
            {c.ok ? <CheckCircle2 /> : <AlertCircle />} {c.detail}
          </small>
        )}
      </span>
    );
  };
  const field = (k: string, label: string, ph: string, note = "") => (
    <label>
      <span className="row between">
        <span>{tx(label)}</span>
        {badge(k)}
      </span>
      <input dir="ltr" placeholder={ph} value={pub[k] || ""} onChange={(e) => setPub({ ...pub, [k]: e.target.value.trim() })} />
      {note && <small>{tx(note)}</small>}
    </label>
  );
  return (
    <div className="stack integrations">
      <div className="banner">
        <div>
          <span>{tx("PLATFORM SETTINGS")}</span>
          <h2>{tx("Integrations")}</h2>
          <p>{tx("Connect email, AI, analytics and payments. Keys are stored encrypted on the server and never shown again.")}</p>
        </div>
      </div>
      {status && !status.canStore && (
        <p className="notice">
          <AlertCircle /> {tx("The server has no encryption key yet, so keys cannot be saved here. Public IDs still can.")}
        </p>
      )}
      <p className="notice soft">
        <ShieldCheck /> {tx("A key saved here is used instead of the one in Vercel. Remove it here to go back to Vercel's.")}
      </p>

      <section className="panel stack">
        <h3>
          <Mail /> {tx("Email (Resend)")}
        </h3>
        <div className="grid2">
          {keyField("RESEND_API_KEY", "Resend API key")}
          {field("EMAIL_FROM", "Sender", "UMA Academy <info@uma-academy.example>", "The domain must be verified in Resend.")}
          {field("EMAIL_REPLY_TO", "Reply-to address", "info@uma-academy.example")}
        </div>
        {checkLine("email")}
        <small>{tx("Used for account emails, receipts, pay statements, placement replies and notices.")}</small>
      </section>

      <section className="panel stack">
        <h3>
          <Bot /> {tx("AI providers")}
        </h3>
        <div className="grid2">
          <div className="stack">
            {keyField("ANTHROPIC_API_KEY", "Claude (Anthropic) key")}
            {checkLine("claude")}
          </div>
          <div className="stack">
            {keyField("GEMINI_API_KEY", "Gemini (Google) key")}
            {checkLine("gemini")}
          </div>
          <div className="stack">
            {keyField("OPENAI_API_KEY", "OpenAI key")}
            {checkLine("openai")}
          </div>
          <label>
            <span className="row between">
              <span>{tx("Used first")}</span>
              {badge("AI_PROVIDER")}
            </span>
            <select value={pub.AI_PROVIDER || ""} onChange={(e) => setPub({ ...pub, AI_PROVIDER: e.target.value })}>
              <option value="">{tx("The first one set")}</option>
              <option value="claude">Claude</option>
              <option value="gemini">Gemini</option>
              <option value="openai">OpenAI</option>
            </select>
            <small>{tx("Course, exam and article writing, and the website assistant. If the first fails, the next is tried.")}</small>
          </label>
        </div>
      </section>

      <section className="panel stack">
        <h3>
          <BarChart3 /> {tx("Analytics and ads")}
        </h3>
        <div className="grid2">
          {field("GA_ID", "Google Analytics 4 ID", "G-XXXXXXXXXX")}
          {field("PIXEL_ID", "Meta Pixel ID", "123456789012345")}
          {field("ADSENSE_ID", "AdSense publisher ID", "ca-pub-0000000000000000", "Adds the AdSense account tag and script to the website's pages.")}
        </div>
        <small>{tx("Added to the website's pages only, never to the platform. Visitors from the EU may need a cookie notice before analytics and ads.")}</small>
      </section>

      <div className="save-bar row between">
        {msg ? <span role="status">{msg}</span> : unsaved ? <span className="tag">{tx("Unsaved changes: press Save")}</span> : <span />}
        <button type="button" className="primary" disabled={busy} onClick={() => save()}>
          <Save /> {tx("Save integrations")}
        </button>
      </div>

      <section className="panel stack">
        <h3>
          <CreditCard /> {tx("Payments")}
        </h3>
        <div className="grid2">
          <div className="stack pay-box">
            <div className="row between">
              <b>XPay</b>
              <span className={"tag " + (status?.payments.xpay ? "ok" : "")}>
                {status?.payments.xpay ? (status.payments.xpayLive ? tx("Connected · live") : tx("Connected · test")) : tx("Not set")}
              </span>
            </div>
            {keyField("XPAY_SECRET_KEY", "XPay secret key (sk_…)")}
            {keyField("XPAY_WEBHOOK_SECRET", "XPay webhook secret")}
            <small dir="ltr">{tx("Webhook address in XPay:")} {typeof location !== "undefined" ? location.origin : ""}/api/store/xpay</small>
          </div>
          <div className="stack pay-box">
            <div className="row between">
              <b>Stripe</b>
              <span className={"tag " + (status?.payments.stripe ? "ok" : "")}>
                {status?.payments.stripe ? (status.payments.stripeLive ? tx("Connected · live") : tx("Connected · test")) : tx("Not set")}
              </span>
            </div>
            {keyField("STRIPE_SECRET_KEY", "Stripe secret key (sk_… or rk_…)")}
            {keyField("STRIPE_WEBHOOK_SECRET", "Stripe webhook signing secret (whsec_…)")}
            <small dir="ltr">
              {tx("Webhook address in Stripe:")} {typeof location !== "undefined" ? location.origin : ""}/api/store/stripe · checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed
            </small>
          </div>
          <div className="stack pay-box">
            <div className="row between">
              <b>PayPal</b>
              <span className={"tag " + (status?.payments.paypal ? "ok" : "")}>
                {status?.payments.paypal ? (status.payments.paypalLive ? tx("Connected · live") : tx("Connected · sandbox")) : tx("Not set")}
              </span>
            </div>
            {field("PAYPAL_CLIENT_ID", "PayPal client ID", "A…")}
            {keyField("PAYPAL_CLIENT_SECRET", "PayPal secret")}
            <label>
              <span className="row between">
                <span>{tx("PayPal mode")}</span>
                {badge("PAYPAL_ENV")}
              </span>
              <select value={pub.PAYPAL_ENV || ""} onChange={(e) => setPub({ ...pub, PAYPAL_ENV: e.target.value })}>
                <option value="">{tx("As in the server settings")}</option>
                <option value="sandbox">{tx("Sandbox (test payments)")}</option>
                <option value="live">{tx("Live (real payments)")}</option>
              </select>
            </label>
          </div>
        </div>
        <small>{tx("Save, then try a small payment in test mode before switching to live.")}</small>
        <small>
          {tx("Sign in with Google is turned on in Supabase: Authentication → Sign In / Providers → Google, with a client ID and secret from Google Cloud. Its redirect address there is the one Supabase shows.")}
        </small>
        <div className="row">
          <button type="button" className="primary" disabled={busy} onClick={() => save()}>
            <Save /> {tx("Save integrations")}
          </button>
        </div>
      </section>

      <section className="panel stack">
        <h3>{tx("Next to connect")}</h3>
        <ul className="int-status">
          <li>
            <LogIn /> <b>{tx("Sign in with Google, Facebook, X or GitHub")}</b>
            <span className="tag">{tx("Planned")}</span>
          </li>
          <li>
            <HardDrive /> <b>{tx("Outside file storage (Amazon S3, DigitalOcean Spaces)")}</b>
            <span className="tag">{tx("Planned")}</span>
          </li>
          <li>
            <Video /> <b>{tx("GoToFunnel videos")}</b>
            <span className="tag">{tx("Planned")}</span>
          </li>
        </ul>
        <small>{tx("Each needs its own sign-in or upload flow built and tested before it is switched on.")}</small>
      </section>
    </div>
  );
}
