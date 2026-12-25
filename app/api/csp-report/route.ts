// Browsers report Content-Security-Policy violations here (report-uri and
// the Reporting API). One short line per report goes to the server log;
// nothing is stored. At most 200 lines a minute per server instance.
let windowStart = 0,
  count = 0;
export async function POST(req: Request) {
  const now = Date.now();
  if (now - windowStart > 60000) {
    windowStart = now;
    count = 0;
  }
  if (++count > 200) return new Response(null, { status: 204 });
  try {
    const raw = (await req.text()).slice(0, 20000);
    const body = JSON.parse(raw);
    const reports = Array.isArray(body) ? body.map((r) => r?.body || {}) : [body?.["csp-report"] || {}];
    for (const r of reports.slice(0, 10)) {
      const page = String(r.documentURL || r["document-uri"] || "").replace(/[?#].*$/, "");
      const blocked = String(r.blockedURL || r["blocked-uri"] || "").replace(/[?#].*$/, "");
      const directive = String(r.effectiveDirective || r["effective-directive"] || r["violated-directive"] || "");
      const sample = String(r.sample || r["script-sample"] || "").slice(0, 80);
      console.warn("[csp]", JSON.stringify({ page: page.slice(0, 200), directive, blocked: blocked.slice(0, 200), sample }));
    }
  } catch {}
  return new Response(null, { status: 204 });
}
