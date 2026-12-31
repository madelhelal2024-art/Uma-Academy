import { check, view, canRead } from "../../../../lib/domain";
import {
  load,
  identify,
  errorResponse,
  fetchFile,
  signedDownload,
  local,
  own,
} from "../../../../lib/server";
import { putFile, streamFile } from "../../../../lib/files";
import { writeFile, access } from "node:fs/promises";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params,
      { state } = await load(),
      u = await identify(state),
      file = state.rows.find((r) => r.id === id && r.kind === "file");
    check(file, "No such file", 404);
    // Pictures on published pages, and covers and preview pages of books on
    // sale, are public. The books themselves are not.
    const isPublished =
      file.mode?.startsWith("image/") &&
      state.rows.some(
        (r) =>
          (r.kind === "publication" &&
            JSON.stringify(r.page).includes("/api/files/" + id)) ||
          (r.kind === "book" &&
            (r.status === "Published" || r.status === "Coming soon") &&
            (r.cover === id || r.previews?.includes(id))) ||
          // The picture of a lesson in a series volume's list.
          (r.kind === "readlesson" && r.status !== "Draft" && r.cover === id) ||
          // Covers of published courses, bundles and learning paths show
          // in the public catalogue.
          (r.kind === "course" && r.status === "Published" && r.file === id) ||
          (r.kind === "bundle" &&
            r.status === "Published" &&
            (r.cover === id || r.banner === id)),
      );
    // A lesson of a series volume: free lessons are public, the others open
    // for the volume's owners.
    const lessonOpen = state.rows.some(
      (r) =>
        r.kind === "readlesson" &&
        (r.file === id || r.pdf === id) &&
        canRead(state, u || undefined, r),
    );
    check(
      isPublished ||
        lessonOpen ||
        (u &&
          (u.role === "admin" ||
            file.author === u.id ||
            view(state, u).rows.some((r) => r.file === id))),
    );
    // A large file is read straight from storage through a short-lived link.
    if (file.direct) {
      const link = await signedDownload(
        id,
        file.mode!.startsWith("application/vnd.") ? file.title : undefined,
      );
      if (link)
        return new Response(null, {
          status: 302,
          headers: { Location: link, "Cache-Control": "private, no-store" },
        });
    }
    const part = own ? await streamFile(id, req.headers.get("range")) : null;
    return new Response(part ? part.body : await fetchFile(id), {
      status: part?.status || 200,
      headers: {
        ...part?.headers,
        "Content-Type": file.mode!,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        // Office documents download; everything else opens in the browser.
        "Content-Disposition": file.mode!.startsWith("application/vnd.")
          ? "attachment; filename*=UTF-8''" + encodeURIComponent(file.title)
          : "inline",
        "Content-Security-Policy":
          file.mode === "text/html"
            ? // Lessons run scripts and may load libraries, fonts and media
              // over HTTPS, but as an opaque origin: no cookies, storage or
              // access to the academy, and no navigation of the portal.
              "sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads; default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval'; base-uri 'none'; frame-ancestors 'self'"
            : "default-src 'none'; frame-ancestors 'self'",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}

// The upload Supabase would take itself: for a site with its own disk, and
// for local runs (tests).
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    check(own || local, "Not found", 404);
    const { id } = await params,
      { state } = await load(),
      u = await identify(state),
      file = state.rows.find((r) => r.id === id && r.kind === "file");
    check(u?.role === "admin" && file?.direct, "Not allowed", 403);
    check(Number(req.headers.get("content-length") || 0) <= 50000000, "Files must be under 50 MB", 413);
    if (own) {
      const bytes = new Uint8Array(await req.arrayBuffer());
      check(bytes.length > 0 && bytes.length <= 50000000, "Files must be under 50 MB", 413);
      await putFile(id, bytes);
      return Response.json({ ok: true });
    }
    const there = await access(".test-state-" + id).then(
      () => true,
      () => false,
    );
    check(!there, "Already uploaded", 409);
    const bytes = Buffer.from(await req.arrayBuffer());
    check(bytes.length <= 50000000, "Files must be under 50 MB", 413);
    await writeFile(".test-state-" + id, bytes);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
