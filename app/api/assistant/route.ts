import { NextRequest } from "next/server";
import { load, limit, errorResponse } from "../../../lib/server";
import { check } from "../../../lib/domain";
import { assist, turns } from "../../../lib/assistant";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
// The website assistant: open to visitors, limited per address.
export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    check(
      origin && new URL(origin).host === req.headers.get("host"),
      "Origin denied",
    );
    check(
      (req.headers.get("content-type") || "").startsWith("application/json"),
      "JSON required",
      415,
    );
    check(
      Number(req.headers.get("content-length")) < 16000,
      "Request too large",
      413,
    );
    const ip =
      (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
      "unknown";
    await limit("assistant:" + ip, 8);
    await limit("assistant-hour:" + ip, 60, 3600000);
    const p = await req.json();
    const conversation = turns(p?.conversation);
    const { state } = await load();
    return Response.json(
      await assist(state, conversation, p?.lang === "ar" ? "ar" : "en"),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
