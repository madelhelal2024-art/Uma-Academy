// Stripe Checkout (docs.stripe.com/payments/checkout): the server creates a
// Checkout Session, the buyer pays on Stripe's page, and a signed webhook
// confirms the payment. The redirect back is never taken as proof of
// payment. Keys come from the Integrations page (sealed) or the environment.
import { secret } from "./secrets.ts";
import { verifySignature, minor } from "./xpay.ts";

const API = "https://api.stripe.com/v1";

export function stripeReady() {
  return /^(sk|rk)_(test|live)_/.test(secret("STRIPE_SECRET_KEY") || "") && /^whsec_/.test(secret("STRIPE_WEBHOOK_SECRET") || "");
}
// Stripe's form encoding of a Checkout Session.
export function sessionForm(o: { order: string; amount: number; currency: string; name: string; successUrl: string; cancelUrl: string; email?: string }) {
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("client_reference_id", o.order);
  f.set("metadata[order]", o.order);
  f.set("payment_intent_data[metadata][order]", o.order);
  f.set("line_items[0][quantity]", "1");
  f.set("line_items[0][price_data][currency]", o.currency.toLowerCase());
  f.set("line_items[0][price_data][unit_amount]", String(minor(o.amount)));
  f.set("line_items[0][price_data][product_data][name]", o.name.slice(0, 250));
  f.set("success_url", o.successUrl);
  f.set("cancel_url", o.cancelUrl);
  if (o.email) f.set("customer_email", o.email);
  return f;
}
export async function createStripeCheckout(o: Parameters<typeof sessionForm>[0]) {
  const res = await fetch(API + "/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + secret("STRIPE_SECRET_KEY"),
      "Content-Type": "application/x-www-form-urlencoded",
      // The same order never makes two sessions.
      "Idempotency-Key": "ala-order-" + o.order,
    },
    body: sessionForm(o),
    signal: AbortSignal.timeout(20000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || typeof data?.url !== "string" || !data?.id) throw new Error("Stripe checkout failed: " + res.status);
  return { id: String(data.id), url: String(data.url) };
}
// Stripe-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "t.rawBody">
// (the same scheme as XPay's).
export const verifyStripe = (raw: string, header: string | null, now = Date.now()) =>
  verifySignature(raw, header, secret("STRIPE_WEBHOOK_SECRET") || "", now);
// Is a webhook's session paid in full for this order?
export function paidInFull(session: any, order: { amount?: number; currency?: string }) {
  return (
    session?.payment_status === "paid" &&
    Number(session.amount_total) === minor(order.amount || 0) &&
    String(session.currency || "").toUpperCase() === String(order.currency || "").toUpperCase()
  );
}
