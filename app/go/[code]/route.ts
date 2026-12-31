import { clientIp } from "../../../lib/client-ip";
import { siteOrigin } from "../../../lib/seo";
// A referral link: counts the click, remembers the code for 30 days, and
// opens the linked course, or the course catalogue.
import { NextRequest } from "next/server";
import { load, save, limit } from "../../../lib/server";
export const dynamic = "force-dynamic";
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const code = (await params).code.toUpperCase().slice(0, 40);
  let target = "/courses";
  try {
    const snapshot = await load();
    const link = snapshot.state.rows.find(
      (r) =>
        r.kind === "affiliate" && r.code === code && r.status === "Enabled",
    );
    if (link) {
      if (link.course) target = "/courses/" + encodeURIComponent(link.course);
      // One click per visitor and link a minute; repeats still redirect.
      const ip = clientIp(req.headers);
      let counted = true;
      try {
        await limit("ref:" + ip + code, 1);
      } catch {
        counted = false;
      }
      if (counted) {
        link.clicks = (link.clicks || 0) + 1;
        link.updated = new Date().toISOString();
        // A count lost at a busy moment must not stop the visitor.
        await save(snapshot).catch(() => {});
      }
      // A relative address keeps the visitor on the host they used.
      const out = new Response(null, {
        status: 302,
        headers: { Location: target },
      });
      out.headers.append(
        "Set-Cookie",
        "ala_ref=" +
          encodeURIComponent(code) +
          "; Path=/; Max-Age=" +
          30 * 86400 +
          "; SameSite=Lax; HttpOnly" +
          (siteOrigin(req.url).startsWith("https:") ? "; Secure" : ""),
      );
      return out;
    }
  } catch {
    // The redirect still works when the data service is down.
  }
  return new Response(null, { status: 302, headers: { Location: target } });
}
