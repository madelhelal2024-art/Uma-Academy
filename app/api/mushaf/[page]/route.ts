import { clientIp } from "../../../../lib/client-ip";
import { madaniPage } from "../../../../lib/mushaf";
import { limit } from "../../../../lib/server";

// One page of the printed Madani mushaf layout for the lesson board.
export async function GET(req: Request, { params }: { params: Promise<{ page: string }> }) {
  const page = Number((await params).page);
  if (!Number.isInteger(page) || page < 1 || page > 604)
    return Response.json({ error: "Invalid page" }, { status: 400 });
  try {
    await limit("mushaf:" + clientIp(req.headers), 300);
    return Response.json(await madaniPage(page, new URL(req.url).searchParams.get("tajweed") === "1"), {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch (e: any) {
    const status = e?.status === 429 ? 429 : 503;
    return Response.json({ error: status === 429 ? "Too many requests" : "Mushaf layout unavailable" }, { status });
  }
}
