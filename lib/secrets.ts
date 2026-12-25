// The keys the administration sets on the Integrations page. Secret keys are
// stored encrypted (AES-256-GCM) with a key only the server holds, and never
// sent back to the browser; the browser sees only whether a key is set and
// its last four characters. A key set here wins over the environment
// variable of the same name, so the environment keeps working as before.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { State } from "./domain.ts";

export const SECRET_NAMES = ["RESEND_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "XPAY_SECRET_KEY", "XPAY_WEBHOOK_SECRET", "PAYPAL_CLIENT_SECRET", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"] as const;
export const PUBLIC_NAMES = ["EMAIL_FROM", "EMAIL_REPLY_TO", "AI_PROVIDER", "GA_ID", "PIXEL_ID", "ADSENSE_ID", "PAYPAL_CLIENT_ID", "PAYPAL_ENV"] as const;

function masterKey(): Buffer | null {
  const own = process.env.INTEGRATIONS_KEY;
  if (own && /^[0-9a-f]{64}$/i.test(own)) return Buffer.from(own, "hex");
  const base = process.env.ACADEMY_SESSION_SECRET;
  if (!base || base.length < 32) return null;
  return Buffer.from(hkdfSync("sha256", base, "uma-academy", "integrations-v1", 32));
}
export const canStoreSecrets = () => !!masterKey();

export function seal(plain: string) {
  const key = masterKey();
  if (!key) throw new Error("No encryption key");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return "v1." + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
export function open(blob: string): string | null {
  const key = masterKey();
  if (!key || !blob.startsWith("v1.")) return null;
  try {
    const raw = Buffer.from(blob.slice(3), "base64url");
    const d = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// The values in use, refreshed when the stored record changes.
let cache: { stamp: string; values: Record<string, string> } = { stamp: "", values: {} };
export function applyIntegrations(s: State) {
  const row = s.rows.find((r) => r.kind === "integrations");
  const stamp = row ? row.id + (row.updated || row.created) : "";
  if (stamp === cache.stamp) return;
  const values: Record<string, string> = {};
  const data = row?.integrations;
  for (const [k, v] of Object.entries(data?.public || {})) if (typeof v === "string" && v) values[k] = v;
  for (const [k, v] of Object.entries(data?.secrets || {})) {
    const plain = v?.blob ? open(v.blob) : null;
    if (plain) values[k] = plain;
  }
  cache = { stamp, values };
}
export function secret(name: string): string | undefined {
  return cache.values[name] || process.env[name] || undefined;
}
export const fromPage = (name: string) => !!cache.values[name];
