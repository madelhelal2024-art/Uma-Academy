// How fast the pages were for real visitors (Core Web Vitals). One short
// line per measure goes to the server log: the measure, its value and the
// page's path. Nothing about the visitor is read or stored. At most 300
// lines a minute per server instance.
const names = ["LCP", "INP", "CLS", "FCP", "TTFB"],
  ratings = ["good", "needs-improvement", "poor"];
let windowStart = 0,
  count = 0;
export async function POST(req: Request) {
  const now = Date.now();
  if (now - windowStart > 60000) {
    windowStart = now;
    count = 0;
  }
  if (++count <= 300)
    try {
      const { name, value, rating, page } = JSON.parse((await req.text()).slice(0, 1000));
      if (names.includes(name) && ratings.includes(rating) && Number.isFinite(value) && value >= 0 && /^\/[^?#\s]{0,200}$/.test(page))
        console.info("[vitals]", JSON.stringify({ name, value: Math.round(value * 1000) / 1000, rating, page }));
    } catch {}
  return new Response(null, { status: 204 });
}
