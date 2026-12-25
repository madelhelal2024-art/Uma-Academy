// The strict Content-Security-Policy: scripts run only with this request's
// nonce (and what those scripts load, through 'strict-dynamic'), so an
// injected <script> or inline handler cannot run. Styles stay open to
// inline use for now: the site builder and React set them per element.
//
// It is sent as Report-Only until CSP_ENFORCE=1, so violations are reported
// to /api/csp-report without blocking anything (the older policy in
// vercel.json keeps applying meanwhile).
import { embedHosts } from "./embed";

const adHosts = {
  connect:
    "https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.facebook.com https://connect.facebook.net https://pagead2.googlesyndication.com https://*.googlesyndication.com https://*.adtrafficquality.google https://*.doubleclick.net",
  frame: "https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.googlesyndication.com https://www.google.com https://*.adtrafficquality.google",
};
export const cspEnforced = () => process.env.CSP_ENFORCE === "1";
export const cspHeaderName = () =>
  cspEnforced() ? "content-security-policy" : "content-security-policy-report-only";

export function strictCsp(nonce: string) {
  const supabase = (() => {
    try {
      return new URL(process.env.SUPABASE_URL || "").origin;
    } catch {
      return "";
    }
  })();
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    "script-src 'self' 'nonce-" + nonce + "' 'strict-dynamic'" + (dev ? " 'unsafe-eval'" : ""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "media-src 'self' https: blob:",
    // The lesson board's mushaf fonts (King Fahd Complex, from Quran.com's
    // host); fetched too when a board page is downloaded as a picture.
    "font-src 'self' data: https://verses.quran.com",
    // Google Analytics, Meta Pixel and AdSense, when set on the Integrations
    // page (their scripts load through 'strict-dynamic').
    "connect-src 'self' https://verses.quran.com" + (supabase ? " " + supabase : "") + " " + adHosts.connect,
    "frame-src 'self' " + embedHosts.join(" ") + " " + adHosts.frame,
    "worker-src 'self' blob:",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    // Only meaningful when enforced (browsers warn about it in Report-Only).
    ...(cspEnforced() ? ["upgrade-insecure-requests"] : []),
    "report-uri /api/csp-report",
    "report-to csp",
  ].join("; ");
}
