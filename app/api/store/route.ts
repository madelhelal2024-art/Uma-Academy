import { clientIp } from "../../../lib/client-ip";
import { NextRequest, after } from "next/server";
import { randomBytes } from "node:crypto";
import {
  load,
  save,
  identify,
  createUser,
  login,
  limit,
  errorResponse,
  passwordToken,
} from "../../../lib/server";
import { check, str, type User } from "../../../lib/domain";
import { quote, placeOrder, fulfil } from "../../../lib/store";
import { xpayReady, createCheckout } from "../../../lib/xpay";
import { paypalReady, createPaypalOrder } from "../../../lib/paypal";
import { stripeReady, createStripeCheckout } from "../../../lib/stripe";
import { sendMail, welcomeMail, storeReceipt } from "../../../lib/mail";
export const dynamic = "force-dynamic";

const summary = (q: ReturnType<typeof quote>) => ({
  lines: q.lines.map((l) => ({
    id: l.book.id,
    kind: l.book.kind,
    title: l.book.title,
    amount: l.amount,
  })),
  currency: q.currency,
  subtotal: q.subtotal,
  discount: q.discount,
  total: q.total,
  code: q.coupon?.code || "",
  missing: q.missing || [],
});

export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    check(
      origin &&
        new URL(origin).host === req.headers.get("host") &&
        req.headers.get("x-academy") === "1",
      "Origin denied",
    );
    check(
      (req.headers.get("content-type") || "").startsWith("application/json"),
      "JSON required",
      415,
    );
    check(
      Number(req.headers.get("content-length")) < 20000,
      "Request too large",
      413,
    );
    const ip = clientIp(req.headers);
    const p = await req.json();
    const site = (
      process.env.ACADEMY_SITE_URL || new URL(req.url).origin
    ).replace(/\/$/, "");
    const snapshot = await load(),
      s = snapshot.state;
    let u = (await identify(s)) as User | undefined;
    if (p.action === "quote") {
      await limit("quote:" + ip, 60);
      return Response.json(summary(quote(s, u, p.items, p.code)));
    }
    if (p.action === "status") {
      check(u, "Sign in again", 401);
      const o = s.rows.find((r) => r.kind === "order" && r.id === p.order);
      check(o && (o.student === u.id || o.author === u.id), "Order not found", 404);
      return Response.json(
        { status: o.status, amount: o.amount, currency: o.currency },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    check(p.action === "checkout", "Unknown action", 400);
    await limit("checkout:" + ip, 10);
    // Price first, so a refused cart never leaves a new account behind.
    let q = quote(s, u, p.items, p.code);
    let created = "";
    if (!u) {
      // A new buyer makes an account here: the session starts now, and a link
      // by email lets them choose a password.
      await limit("signup:" + ip, 3, 3600000);
      const email = String(p.email || "")
        .trim()
        .toLowerCase();
      check(
        !s.users.some((x) => x.email === email),
        "This email already has an account. Sign in to continue.",
        409,
      );
      const password = randomBytes(24).toString("base64url");
      await createUser(s, {
        role: "student",
        name: str(p.name, 90, true),
        email,
        password,
      });
      u = s.users.at(-1)!;
      created = password;
      q = quote(s, u, p.items, p.code);
    }
    check(u.enabled, "Sign in again", 401);
    // A visitor who came through a referral link keeps its code for 30 days.
    const order = placeOrder(s, u, q, req.cookies.get("ala_ref")?.value, typeof p.child === "string" ? p.child : undefined);
    let url = "";
    if (q.total === 0) fulfil(s, order, "Free");
    else if (p.method === "paypal" && paypalReady()) {
      // PayPal: approve on PayPal's page; the return route captures.
      const pp = await createPaypalOrder({
        order: order.id,
        amount: q.total,
        currency: q.currency,
        name: "UMA Academy · " + order.title,
        returnUrl: site + "/api/store/paypal?order=" + order.id,
        cancelUrl: site + "/library/order/" + order.id + "?cancelled=1",
      });
      order.session = pp.id;
      order.paidVia = "PayPal";
      url = pp.url;
    } else if (p.method === "stripe" && stripeReady()) {
      // Stripe: pay on Stripe's page; the signed webhook confirms.
      const st = await createStripeCheckout({
        order: order.id,
        amount: q.total,
        currency: q.currency,
        name: "UMA Academy · " + order.title,
        successUrl: site + "/bookstore/order/" + order.id,
        cancelUrl: site + "/bookstore/order/" + order.id + "?cancelled=1",
        email: u.email,
      });
      order.session = st.id;
      order.paidVia = "Stripe";
      url = st.url;
    } else if (xpayReady()) {
      const session = await createCheckout({
        order: order.id,
        amount: q.total,
        currency: q.currency,
        name: "UMA Academy · " + order.title,
        returnUrl: site + "/bookstore/order/" + order.id,
      });
      order.session = session.id;
      url = session.url;
    }
    await save(snapshot);
    if (created) {
      await login(s, { email: u.email, password: created });
      const link = site + "/reset?token=" + passwordToken(u, 7 * 24 * 60);
      after(() => sendMail(welcomeMail(u!.email, u!.name, link, 7)));
    }
    if (order.status === "Approved")
      after(() =>
        sendMail(
          storeReceipt(
            u!.email,
            u!.name,
            {
              id: order.id,
              titles: q.lines.map((l) => l.book.title),
              amount: order.amount!,
              currency: order.currency!,
              discount: order.discount,
              via: "Free",
            },
            site + "/lms",
          ),
        ),
      );
    return Response.json({
      order: order.id,
      status: order.status,
      url,
      manual: !url && order.status === "Pending",
      ...summary(q),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
