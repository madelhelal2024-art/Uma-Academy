export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { load, identify } from "../../lib/server";
export default async function LMS() {
  const me = await identify((await load()).state, false);
  redirect(me ? "/lms/" + me.role : "/login");
}
