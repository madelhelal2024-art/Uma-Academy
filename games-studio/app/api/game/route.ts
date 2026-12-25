import { handle, problem } from "../../../lib/backend";
import { check } from "../../../lib/engine";
export async function POST(req: Request) {
  try {
    check(
      req.headers.get("x-studio") === "1" &&
        (!req.headers.has("origin") ||
          new URL(req.headers.get("origin")!).host === req.headers.get("host")),
    );
    check(
      Number(req.headers.get("content-length")) < 3000000,
      "Payload too large",
      413,
    );
    const file = req.headers
      .get("content-type")
      ?.includes("multipart/form-data")
      ? (await req.formData()).get("media")
      : null;
    const p = file ? { op: "upload" } : await req.json();
    check(
      typeof p?.op === "string" && (file || JSON.stringify(p).length < 100000),
      "Invalid payload",
      400,
    );
    return Response.json(
      await handle(req, p, file instanceof File ? file : undefined),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return problem(e);
  }
}
