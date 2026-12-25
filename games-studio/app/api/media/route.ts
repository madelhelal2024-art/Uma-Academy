import { handle, problem } from "../../../lib/backend";
export async function GET(req: Request) {
  try {
    const blob = await handle(req, {
      op: "file",
      id: new URL(req.url).searchParams.get("id"),
    });
    return new Response(blob, {
      headers: {
        "Content-Type": blob.type,
        "Cache-Control": "private,no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (e) {
    return problem(e);
  }
}
