import "./portal.css";
import "./dark.css";
import { OPENING_BOOT, THEME_BOOT } from "../lib/theme";
import Vitals from "../ui/Vitals";
import { cookies, headers } from "next/headers";
export const metadata = {
  title: "UMA Academy · Learning portal",
  robots: { index: false, follow: false },
  icons: { icon: "/v18/logo.png" },
};
// Pages render per request, so Next.js can put this request's CSP nonce on
// its scripts (see proxy.ts).
export default async function Layout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") || undefined;
  // The page's language: the dashboard's choice, else the website's.
  const jar = await cookies(),
    ar = (jar.get("ala-lang")?.value || jar.get("ala-site-lang")?.value) === "ar";
  return (
    // The theme script sets data-theme before React loads, hence the warning off.
    <html lang={ar ? "ar" : "en"} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: THEME_BOOT + ";" + OPENING_BOOT }} />
      </head>
      <body>
        <Vitals />
        {children}
      </body>
    </html>
  );
}
