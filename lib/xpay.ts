// XPay hosted checkout (docs.xpay.app): the server creates a Checkout
// Session, the buyer pays on XPay's page, and a signed webhook confirms the
// payment. The redirect back is never taken as proof of payment.
import crypto from "node:crypto";
import { secret } from "./secrets.ts";

const API = "https://api.xpay.app";
const TOLERANCE_SECONDS = 300;

export function xpayReady() {
  return (
    /^sk_(test|live)_/.test(secret("XPAY_SECRET_KEY") || "") &&
    !!secret("XPAY_WEBHOOK_SECRET")
  );
}
// Amounts go to XPay in minor units: 149900 is 1,499.00.
export const minor = (amount: number) => Math.round(amount * 100);

export async function createCheckout(o: {
  order: string;
  amount: number;
  currency: string;
  name: string;
  returnUrl: string;
}) {
  const res = await fetch(API + "/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + secret("XPAY_SECRET_KEY"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      afterCompletion: { type: "redirect", redirect: { url: o.returnUrl } },
      lineItems: [
        {
          priceData: {
            currency: o.currency,
            unitAmount: minor(o.amount),
            productData: { name: o.name.slice(0, 250) },
          },
          quantity: 1,
        },
      ],
      metadata: { order: o.order },
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || typeof data?.url !== "string" || !data?.id)
    throw new Error("XPay checkout failed: " + res.status);
  return { id: String(data.id), url: String(data.url) };
}

// XPay-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.rawBody">.
export function verifySignature(
  rawBody: string,
  header: string | null,
  secret: string,
  now = Date.now(),
) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const [k, ...rest] = p.trim().split("=");
      return [k, rest.join("=")];
    }),
  );
  const t = Number.parseInt(parts.t ?? "", 10);
  const received = parts.v1;
  if (!Number.isFinite(t) || !received || !/^[0-9a-f]+$/i.test(received))
    return false;
  if (Math.abs(Math.floor(now / 1000) - t) > TOLERANCE_SECONDS) return false;
  const computed = crypto
    .createHmac("sha256", secret)
    .update(t + "." + rawBody)
    .digest("hex");
  const a = Buffer.from(computed),
    b = Buffer.from(received.toLowerCase());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export function sign(rawBody: string, secret: string, t: number) {
  return (
    "t=" +
    t +
    ",v1=" +
    crypto
      .createHmac("sha256", secret)
      .update(t + "." + rawBody)
      .digest("hex")
  );
}
