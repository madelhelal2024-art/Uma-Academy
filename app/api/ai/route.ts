import { NextRequest } from "next/server";
import { load, identify, limit, errorResponse } from "../../../lib/server";
import { check } from "../../../lib/domain";
import { courseAI } from "../../../lib/ai";
import { writeArticle } from "../../../lib/article";
import { generateQuestions } from "../../../lib/questionsAI";
import { pdfCourse } from "../../../lib/pdfCourse";
export const dynamic = "force-dynamic";
// A full course outline or a two-language article can take a few minutes.
export const maxDuration = 300;
export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    check(
      origin &&
        new URL(origin).host === req.headers.get("host") &&
        req.headers.get("x-academy") === "1",
      "Origin denied",
    );
    const type = req.headers.get("content-type") || "";
    const size = Number(req.headers.get("content-length"));
    // A PDF for the course builder comes as a form with the file and a brief.
    const withFile = type.startsWith("multipart/form-data");
    check(
      withFile || type.startsWith("application/json"),
      "JSON required",
      415,
    );
    check(
      size < (withFile ? 4400000 : 20000),
      withFile
        ? "The PDF is larger than 4 MB. Choose fewer pages."
        : "Request too large",
      413,
    );
    const { state } = await load(),
      u = await identify(state);
    check(u, "Sign in again", 401);
    check(u.role === "admin");
    // Per person: 6 a minute and 40 an hour.
    await limit("ai:" + u.id, 6);
    await limit("ai-hour:" + u.id, 40, 3600000);
    let p: any, pdf: Buffer | undefined;
    if (withFile) {
      const form = await req.formData();
      const file = form.get("file");
      check(file instanceof Blob, "Choose a PDF file.", 400);
      pdf = Buffer.from(await (file as Blob).arrayBuffer());
      try {
        p = JSON.parse(String(form.get("brief") || "{}"));
      } catch {
        p = {};
      }
      p.task = "pdfcourse";
    } else p = await req.json();
    return Response.json(
      await (p.task === "pdfcourse"
        ? pdfCourse(u, p, pdf)
        : p.task === "article"
          ? writeArticle(u, p)
          : p.task === "questions"
            ? generateQuestions(u, p)
            : courseAI(u, p)),
      {
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
