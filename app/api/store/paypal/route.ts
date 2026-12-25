import type { NextRequest } from "next/server";
import { after } from "next/server";
import { load, save } from "../../../../lib/server";
import { fulfil } from "../../../../lib/store";
import { capturePaypalOrder } from "../../../../lib/paypal";
import { sendMail, storeReceipt } from "../../../../lib/mail";
export const dynamic = "force-dynamic";

// The buyer returns from PayPal with the PayPal order in "token". The server
// captures it; only a full payment of this order approves it. Any other
// outcome returns to the order page, which shows its real status.
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const site = (process.env.ACADEMY_SITE_URL || url.origin).replace(/\/$/, "");
  const id = url.searchParams.get("order") || "";
  const token = url.searchParams.get("token") || "";
  const page = site + "/library/order/" + encodeURIComponent(id);
  try {
    const snapshot = await load(),
      s = snapshot.state;
    const order = s.rows.find((r) => r.kind === "order" && r.id === id);
    if (!order || order.session !== token || order.status !== "Pending")
      return Response.redirect(page, 302);
    const paid = await capturePaypalOrder(token, {
      order: order.id,
      amount: order.amount || 0,
      currency: order.currency || "USD",
    });
    if (!paid) return Response.redirect(page + "?failed=1", 302);
    if (fulfil(s, order, "PayPal")) {
      await save(snapshot);
      const buyer = s.users.find((u) => u.id === order.student);
      if (buyer)
        after(() =>
          sendMail(
            storeReceipt(
              buyer.email,
              buyer.name,
              {
                id: order.id,
                titles: [order.title],
                amount: order.amount!,
                currency: order.currency!,
                discount: order.discount,
                via: "PayPal",
              },
              site + "/lms",
            ),
          ),
        );
    }
    return Response.redirect(page, 302);
  } catch {
    return Response.redirect(page + "?failed=1", 302);
  }
}
