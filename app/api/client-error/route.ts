// A page's script failed in someone's browser. One short line goes to the
// server log so it can be fixed; nothing is stored, and e-mail addresses and
// long numbers are hidden. At most 60 lines a minute per server instance.
let windowStart = 0,
  count = 0;
const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/\S+@\S+/g, "[email]")
    .replace(/\d{6,}/g, "[number]")
    .replace(/[?#]\S*/g, "")
    .replace(/\s+/g, " ")
    .slice(0, max);
export async function POST(req: Request) {
  const now = Date.now();
  if (now - windowStart > 60000) {
    windowStart = now;
    count = 0;
  }
  if (++count <= 60)
    try {
      const { message, source, page, digest } = JSON.parse((await req.text()).slice(0, 4000));
      if (message || digest)
        console.error("[client-error]", JSON.stringify({ message: clean(message, 160), source: clean(source, 160), page: clean(page, 160), digest: clean(digest, 40) }));
    } catch {}
  return new Response(null, { status: 204 });
}
