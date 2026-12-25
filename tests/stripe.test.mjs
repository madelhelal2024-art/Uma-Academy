// Stripe checkout: what is sent for an order, and which webhook calls count.
import { test } from "node:test";
import assert from "node:assert/strict";
process.env.STRIPE_SECRET_KEY = "sk_test_" + "x".repeat(24);
process.env.STRIPE_WEBHOOK_SECRET = "whsec_testsecret";
const { sessionForm, verifyStripe, paidInFull, stripeReady } = await import("../lib/stripe.ts");
const { sign } = await import("../lib/xpay.ts");

test("a Checkout Session for one order, in minor units, tied to the order", () => {
  const f = sessionForm({ order: "o-1", amount: 149.9, currency: "USD", name: "UMA Academy · Book", successUrl: "https://x.test/ok", cancelUrl: "https://x.test/no", email: "a@b.test" });
  assert.equal(f.get("mode"), "payment");
  assert.equal(f.get("line_items[0][price_data][unit_amount]"), "14990");
  assert.equal(f.get("line_items[0][price_data][currency]"), "usd");
  assert.equal(f.get("metadata[order]"), "o-1");
  assert.equal(f.get("client_reference_id"), "o-1");
  assert.equal(f.get("customer_email"), "a@b.test");
  assert.ok(stripeReady());
});

test("only a fresh, correctly signed webhook counts", () => {
  const body = JSON.stringify({ type: "checkout.session.completed" });
  const now = Date.now();
  const t = Math.floor(now / 1000);
  assert.ok(verifyStripe(body, sign(body, "whsec_testsecret", t), now));
  assert.ok(!verifyStripe(body + " ", sign(body, "whsec_testsecret", t), now));
  assert.ok(!verifyStripe(body, sign(body, "whsec_other", t), now));
  assert.ok(!verifyStripe(body, sign(body, "whsec_testsecret", t - 3600), now));
  assert.ok(!verifyStripe(body, null, now));
});

test("a session is paid in full only for the order's amount and currency", () => {
  const order = { amount: 25, currency: "EUR" };
  assert.ok(paidInFull({ payment_status: "paid", amount_total: 2500, currency: "eur" }, order));
  assert.ok(!paidInFull({ payment_status: "paid", amount_total: 100, currency: "eur" }, order));
  assert.ok(!paidInFull({ payment_status: "paid", amount_total: 2500, currency: "usd" }, order));
  assert.ok(!paidInFull({ payment_status: "unpaid", amount_total: 2500, currency: "eur" }, order));
});
