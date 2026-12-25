import { after } from "next/server";
import { load, save } from "../../../../lib/server";
import { fulfil, fail } from "../../../../lib/store";
import { verifyStripe, paidInFull } from "../../../../lib/stripe";
import { sendMail, storeReceipt } from "../../../../lib/mail";
export const dynamic = "force-dynamic";

// Stripe calls this for checkout events. Only a valid signature counts;
// fulfilment is idempotent, so retries and replays are harmless. A non-2xx
// answer makes Stripe retry, so a failed save is reported as an error.
export async function POST(req: Request) {
  const raw = await req.text();
  // Loading the state first applies the webhook secret saved on the
  // Integrations page (the environment's is the fallback).
  const snapshot = await load(),
    s = snapshot.state;
  if (!verifyStripe(raw, req.headers.get("stripe-signature"))) return new Response("invalid signature", { status: 400 });
  let event: any;
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("invalid body", { status: 400 });
  }
  const session = event?.data?.object;
  const type = String(event?.type || "");
  if (!type.startsWith("checkout.session.") || !session?.id) return new Response("ignored", { status: 200 });
  const order = s.rows.find((r) => r.kind === "order" && r.id === session.metadata?.order && r.session === session.id);
  if (!order) return new Response("unknown order", { status: 200 });
  let changed = false;
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    if (session.payment_status !== "paid") return new Response("not paid yet", { status: 200 });
    if (!paidInFull(session, order)) {
      console.error("[store] amount mismatch", order.id);
      return new Response("amount mismatch", { status: 200 });
    }
    changed = fulfil(s, order, "Stripe");
  } else if (type === "checkout.session.async_payment_failed") changed = fail(order);
  if (!changed) return new Response("ok", { status: 200 });
  try {
    await save(snapshot);
  } catch {
    return new Response("busy, retry", { status: 503 });
  }
  if (order.status === "Approved") {
    const buyer = s.users.find((x) => x.id === order.student);
    const site = (process.env.ACADEMY_SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
    if (buyer)
      after(() =>
        sendMail(
          storeReceipt(
            buyer.email,
            buyer.name,
            {
              id: order.id,
              titles: (order.items || [order.ref!]).map((id) => s.rows.find((r) => r.id === id)?.title || ""),
              amount: order.amount!,
              currency: order.currency!,
              discount: order.discount,
              via: "Stripe",
            },
            site + "/lms",
          ),
        ),
      );
  }
  return new Response("ok", { status: 200 });
}
