import { secret } from "./secrets.ts";
// PayPal Checkout (Orders API v2): the server creates a PayPal order, the
// buyer approves it on PayPal's page, and on return the server captures the
// payment itself. Only a completed capture of the right amount, currency and
// order opens the purchase; the return link alone proves nothing.
//
// Set in the hosting environment: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET and,
// for real payments, PAYPAL_ENV=live (anything else uses PayPal's sandbox).

const api = () =>
  secret("PAYPAL_ENV") === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";

export function paypalReady() {
  return !!secret("PAYPAL_CLIENT_ID") && !!secret("PAYPAL_CLIENT_SECRET");
}

async function token() {
  const basic = Buffer.from(
    secret("PAYPAL_CLIENT_ID") + ":" + secret("PAYPAL_CLIENT_SECRET"),
  ).toString("base64");
  const res = await fetch(api() + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + basic,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(15000),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok || typeof data?.access_token !== "string")
    throw new Error("PayPal sign-in failed: " + res.status);
  return data.access_token as string;
}

const value = (n: number) => n.toFixed(2);

export async function createPaypalOrder(o: {
  order: string;
  amount: number;
  currency: string;
  name: string;
  returnUrl: string;
  cancelUrl: string;
}) {
  const res = await fetch(api() + "/v2/checkout/orders", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + (await token()),
      "Content-Type": "application/json",
      // The academy's order id makes a retried request create no second order.
      "PayPal-Request-Id": "ala-" + o.order,
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: o.order,
          custom_id: o.order,
          description: o.name.slice(0, 127),
          amount: { currency_code: o.currency, value: value(o.amount) },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "UMA Academy",
            user_action: "PAY_NOW",
            shipping_preference: "NO_SHIPPING",
            return_url: o.returnUrl,
            cancel_url: o.cancelUrl,
          },
        },
      },
    }),
    signal: AbortSignal.timeout(20000),
  });
  const data: any = await res.json().catch(() => ({}));
  const approve = (data?.links || []).find(
    (l: any) => l.rel === "payer-action" || l.rel === "approve",
  )?.href;
  if (!res.ok || !data?.id || typeof approve !== "string")
    throw new Error("PayPal checkout failed: " + res.status);
  return { id: String(data.id), url: approve };
}

// Captures an approved PayPal order and says whether it paid this academy
// order in full.
export async function capturePaypalOrder(
  paypalOrder: string,
  expect: { order: string; amount: number; currency: string },
) {
  check(/^[A-Z0-9]{8,32}$/.test(paypalOrder));
  const res = await fetch(
    api() + "/v2/checkout/orders/" + paypalOrder + "/capture",
    {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (await token()),
        "Content-Type": "application/json",
        "PayPal-Request-Id": "ala-capture-" + expect.order,
      },
      signal: AbortSignal.timeout(20000),
    },
  );
  const data: any = await res.json().catch(() => ({}));
  return paidInFull(data, expect, res.ok);
}

// Separate so the rules can be tested without PayPal.
export function paidInFull(
  data: any,
  expect: { order: string; amount: number; currency: string },
  ok = true,
) {
  const unit = data?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];
  return (
    ok &&
    data?.status === "COMPLETED" &&
    capture?.status === "COMPLETED" &&
    (unit?.custom_id === expect.order || unit?.reference_id === expect.order || capture?.custom_id === expect.order) &&
    capture?.amount?.currency_code === expect.currency &&
    capture?.amount?.value === value(expect.amount)
  );
}

function check(ok: boolean) {
  if (!ok) throw new Error("Unknown PayPal order");
}
