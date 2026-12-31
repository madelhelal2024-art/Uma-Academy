import { clientIp } from "../../../../../lib/client-ip";
import { tajweedPage } from "../../../../../lib/quranExtra";
import { limit } from "../../../../../lib/server";

// One mushaf page in the colour-coded tajweed script, for the lesson board.
export async function GET(req: Request, { params }: { params: Promise<{ page: string }> }) {
  const page = Number((await params).page);
  if (!Number.isInteger(page) || page < 1 || page > 604)
    return Response.json({ error: "Invalid page" }, { status: 400 });
  try {
    await limit("mushaf:" + clientIp(req.headers), 300);
    return Response.json(await tajweedPage(page), {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch (e: any) {
    const status = e?.status === 429 ? 429 : 503;
    return Response.json({ error: status === 429 ? "Too many requests" : "Tajweed text unavailable" }, { status });
  }
}
