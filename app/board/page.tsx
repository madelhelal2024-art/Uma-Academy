import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { load, identify } from "../../lib/server";
import { preload } from "react-dom";
import BoardClient from "./BoardClient";

export const metadata: Metadata = {
  title: "السبورة | Board",
  robots: { index: false, follow: false },
};

// The lesson board is for teachers and the academy's administrators.
export default async function BoardPage() {
  const { state } = await load(),
    me = await identify(state, false);
  if (!me) redirect("/login?next=/board");
  if (me.role !== "teacher" && me.role !== "admin") redirect("/lms/" + me.role);
  // Fetched while the board's code loads.
  preload("/board/fonts/amiri-quran.woff2", { as: "font", type: "font/woff2", crossOrigin: "" });
  preload("/board/quran/index.json", { as: "fetch", crossOrigin: "" });
  preload("/board/quran/001.json", { as: "fetch", crossOrigin: "" });
  const lang = (await cookies()).get("ala-lang")?.value === "en" ? "en" : "ar";
  return <BoardClient lang={lang} user={me.id} />;
}
