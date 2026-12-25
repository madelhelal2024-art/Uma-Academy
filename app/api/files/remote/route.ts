import { check, view } from "../../../../lib/domain";
import { load, identify, errorResponse } from "../../../../lib/server";
import { remotePdf } from "../../../../lib/embed";
export const dynamic = "force-dynamic";

// PDFs that lessons imported from the original site still link to. They are
// read here and shown inside the lesson, so learners never leave the page.
// Only those addresses, and only for someone who can see a lesson using one.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url).searchParams.get("u") || "";
    check(remotePdf(url), "Not found", 404);
    const { state } = await load(),
      u = await identify(state);
    check(u, "Sign in again", 401);
    check(
      u!.role === "admin" ||
        view(state, u!).rows.some(
          (r) =>
            (r.kind === "lesson" && r.url === url) ||
            (r.kind === "course" && JSON.stringify(r.units || []).includes(JSON.stringify(url))),
        ),
      "Not found",
      404,
    );
    // A redirect is followed only while it stays among those addresses.
    let at = url,
      res = await fetch(at, { signal: AbortSignal.timeout(25000), redirect: "manual" });
    for (let hop = 0; hop < 3 && res.status >= 300 && res.status < 400; hop++) {
      at = new URL(res.headers.get("location") || "", at).href;
      check(remotePdf(at), "The file is not available", 502);
      res = await fetch(at, { signal: AbortSignal.timeout(25000), redirect: "manual" });
    }
    check(res.ok, "The file is not available", 502);
    const size = +(res.headers.get("content-length") || 0);
    check(size <= 60 * 1024 * 1024, "The file is too large", 413);
    return new Response(res.body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": "inline",
        "Cache-Control": "private, max-age=600",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'self'",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
