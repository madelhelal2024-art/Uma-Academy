import { NextResponse, type NextRequest } from "next/server";
import { strictCsp, cspHeaderName } from "./lib/csp";

// A fresh nonce for every page, put in the strict Content-Security-Policy
// (see lib/csp.ts). Next.js adds it to its own scripts; the website's route
// adds it to the site's script tags.
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = strictCsp(nonce);
  const name = cspHeaderName();
  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set(name, policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set(name, policy);
  response.headers.set("Reporting-Endpoints", 'csp="/api/csp-report"');
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not the API, files, scripts, styles or pictures.
      source:
        "/((?!api/|_next/static|_next/image|pdfjs/|v18/|fonts/|samples/|.*\\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|pdf|txt|xml|json|webmanifest)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
