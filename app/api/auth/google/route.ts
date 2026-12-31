import { clientIp } from "../../../../lib/client-ip";
import { siteOrigin } from "../../../../lib/seo";
import type { NextRequest } from "next/server";
import { Failure } from "../../../../lib/domain";
import {
  googleStart,
  googleFinish,
  load,
  limit,
} from "../../../../lib/server";

// Sign in with Google: without a code it sends the visitor to Google; with
// the code Google returns, it signs them in and opens their dashboard (or the
// store page they came from). Failures return to the login page with a note.
const safeNext = (v: string | null) =>
  v && /^\/(ar\/)?(bookstore|library)(\/[a-z0-9-]*)*$/.test(v) ? v : "";
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  // Google returns to the address the sign-in started from (its cookie is there).
  // Behind another web server the request names its inner address instead.
  const origin = process.env.VERCEL ? url.origin : siteOrigin(req.url);
  const back = (message: string) =>
    Response.redirect(
      origin + "/login?error=" + encodeURIComponent(message),
      302,
    );
  try {
    const code = url.searchParams.get("code");
    if (url.searchParams.get("error"))
      return back(url.searchParams.get("error_description") || "Google sign-in was cancelled.");
    if (!code) {
      await limit(clientIp(req.headers) + "google", 20);
      return Response.redirect(await googleStart(origin, safeNext(url.searchParams.get("next"))), 302);
    }
    const done = await googleFinish(await load(), code);
    return Response.redirect(origin + (safeNext(done.next) || "/lms/" + done.role), 302);
  } catch (e) {
    return back(e instanceof Failure ? e.message : "Google sign-in failed. Try again.");
  }
}
