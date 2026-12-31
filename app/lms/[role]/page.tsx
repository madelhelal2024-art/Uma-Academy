import { mailConfigured } from "../../../lib/mail";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { load, identify, personal } from "../../../lib/server";
import { compactView, heavyKinds } from "../../../lib/domain";
import Portal from "../../../ui/Portal";
export default async function Dashboard({
  params,
  searchParams,
}: {
  params: Promise<{ role: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const snapshot = await load(),
    { state } = snapshot,
    me = await identify(state, false);
  if (!me) redirect("/login");
  await personal(snapshot, me);
  if ((await params).role !== me.role) redirect("/lms/" + me.role);
  // The dashboard's language is known before it is drawn, so it never opens
  // in English and flips to Arabic (a layout shift): the language chosen in
  // the dashboard, else the website's, else the browser's, Arabic for staff.
  const jar = await cookies();
  const pick = (v?: string) => (v === "ar" || v === "en" ? v : undefined);
  const lang =
    pick(jar.get("ala-lang")?.value) ||
    pick(jar.get("ala-site-lang")?.value) ||
    (/^ar\b/i.test((await headers()).get("accept-language") || "") ||
    ["admin", "teacher", "secretary", "head", "accountant"].includes(me.role)
      ? "ar"
      : "en");
  // One person's or class's page, opened in its own tab (ui/links.ts).
  const asked = String((await searchParams).open || "");
  const open = /^(person|class)\/[\w-]{1,64}$/.test(asked) ? asked : "";
  return (
    <Portal
      open={open}
      lang={lang}
      initial={{ ...compactView(state, me, Object.keys(heavyKinds)), mail: mailConfigured() }}
      preview={process.env.ACADEMY_LIVE !== "1"}
    />
  );
}
