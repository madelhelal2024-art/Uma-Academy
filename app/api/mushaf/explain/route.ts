import { clientIp } from "../../../../lib/client-ip";
import { explain } from "../../../../lib/quranExtra";
import { limit } from "../../../../lib/server";

// A verse's tafsir and translation for the lesson board (listed sources only).
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  try {
    await limit("mushaf:" + clientIp(req.headers), 300);
    return Response.json(await explain(q.get("ref") || "", q.get("tafsir") || "", q.get("tr") || ""), {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch (e: any) {
    const status = e?.status === 400 ? 400 : e?.status === 429 ? 429 : 503;
    return Response.json({ error: status === 503 ? "Source unavailable" : e.message }, { status });
  }
}
