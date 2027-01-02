import { bringPicture, findPictures } from "../../../lib/boardImages";
import { identify, limit, load } from "../../../lib/server";

// Pictures for the whiteboard: ?q= finds them, ?src= brings one. Teachers and
// administrators only, as for the board itself.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  try {
    const { state } = await load(),
      me = await identify(state, false);
    if (!me || (me.role !== "teacher" && me.role !== "admin")) return Response.json({ error: "Access denied" }, { status: 403 });
    await limit("board-images:" + me.id, 60);
    const src = q.get("src");
    if (src) {
      const { data, type } = await bringPicture(src);
      return new Response(data, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
    }
    return Response.json({ pictures: await findPictures(q.get("q") || "") }, { headers: { "Cache-Control": "private, max-age=600" } });
  } catch (e: any) {
    const status = [400, 413, 429].includes(e?.status) ? e.status : 503;
    return Response.json({ error: status === 503 ? "Source unavailable" : e.message }, { status });
  }
}
