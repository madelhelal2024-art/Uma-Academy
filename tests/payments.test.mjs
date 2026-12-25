import { test } from "node:test";
import assert from "node:assert/strict";
import { quote, placeOrder, fulfil, planRates } from "../lib/store.ts";
import { paidInFull } from "../lib/paypal.ts";

function world() {
  const users = ["admin", "student"].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Pay " + i,
    email: "p" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  return { s: { version: 0, users, rows: [] }, admin: users[0], learner: users[1] };
}

test("a live-class plan is priced by its hours and opens a subscription once paid", () => {
  const { s, learner } = world();
  assert.deepEqual(planRates(s), [12, 11, 10]);
  const q = quote(s, learner, ["plan-1-10"]);
  assert.equal(q.total, 110);
  assert.equal(q.currency, "USD");
  const order = placeOrder(s, learner, q);
  assert.equal(order.status, "Pending");
  fulfil(s, order, "Manual");
  assert.equal(order.status, "Approved");
  const sub = s.rows.find((r) => r.kind === "subscription" && r.student === learner.id);
  assert.ok(sub, "subscription created");
  assert.equal(sub.hours, 10);
  // Hours outside the plan's range are refused.
  assert.throws(() => quote(s, learner, ["plan-0-20"]));
});

test("an item that is gone is left out of the quote, not the whole cart", () => {
  const { s, learner } = world();
  const q = quote(s, learner, ["plan-0-5", "book-that-was-deleted"]);
  assert.equal(q.total, 60);
  assert.deepEqual(q.missing, ["book-that-was-deleted"]);
  assert.throws(() => quote(s, learner, ["book-that-was-deleted"]));
});

test("PayPal opens an order only for a completed capture of the right amount", () => {
  const expect = { order: "o-1", amount: 110, currency: "USD" };
  const good = {
    status: "COMPLETED",
    purchase_units: [
      {
        custom_id: "o-1",
        payments: {
          captures: [{ status: "COMPLETED", amount: { currency_code: "USD", value: "110.00" } }],
        },
      },
    ],
  };
  assert.equal(paidInFull(good, expect), true);
  assert.equal(paidInFull(good, expect, false), false);
  const less = structuredClone(good);
  less.purchase_units[0].payments.captures[0].amount.value = "1.00";
  assert.equal(paidInFull(less, expect), false);
  const other = structuredClone(good);
  other.purchase_units[0].custom_id = "o-2";
  assert.equal(paidInFull(other, expect), false);
  const pending = structuredClone(good);
  pending.purchase_units[0].payments.captures[0].status = "PENDING";
  assert.equal(paidInFull(pending, expect), false);
  const eur = structuredClone(good);
  eur.purchase_units[0].payments.captures[0].amount.currency_code = "EUR";
  assert.equal(paidInFull(eur, expect), false);
});
