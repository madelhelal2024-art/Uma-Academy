import { adsenseClient } from "../../lib/site";
// Authorises Google to sell ads on the site once the AdSense publisher ID is
// set. Without it there is no file, as for any site that sells no ads.
export const dynamic = "force-dynamic";
export function GET() {
  const id = adsenseClient().replace(/^ca-/, "");
  if (!id) return new Response("Not found", { status: 404 });
  return new Response("google.com, " + id + ", DIRECT, f08c47fec0942fa0\n", {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
