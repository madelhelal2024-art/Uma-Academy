// The visitor's address, for request limits only. Vercel writes x-real-ip
// itself. Elsewhere (IIS) the web server adds the address it saw at the end
// of x-forwarded-for; whatever comes before it was sent by the visitor, and
// so was any x-real-ip, so neither is believed.
export function clientIp(headers: Headers, vercel = !!process.env.VERCEL) {
  if (vercel) return headers.get("x-real-ip") || "local";
  const last = (headers.get("x-forwarded-for") || "").split(",").pop()!.trim();
  // 1.2.3.4:5678 and [2001:db8::1]:5678 carry a port that changes every time.
  return /^\[([^\]]+)\]/.exec(last)?.[1] || last.replace(/^(\d+(?:\.\d+){3}):\d+$/, "$1") || "local";
}
