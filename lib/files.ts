// Uploaded files on the server's own disk, for a site with its own database.
// They sit outside `public`, so only the file route, which checks who may
// read them, ever sends them.
import { createReadStream } from "node:fs";
import { link, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { check } from "./domain.ts";

const folder = () => process.env.ACADEMY_FILES_DIR || join(/* turbopackIgnore: true */ process.cwd(), "data", "files");
const place = (id: string) => {
  check(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id), "No such file", 404);
  return join(/* turbopackIgnore: true */ folder(), id.toLowerCase());
};
// Written under another name and then given its own: never half a file, and
// never over one already there.
export async function putFile(id: string, bytes: Uint8Array) {
  const path = place(id),
    temp = path + "." + crypto.randomUUID() + ".tmp";
  await mkdir(folder(), { recursive: true });
  try {
    await writeFile(temp, bytes, { mode: 0o600, flag: "wx" });
    await link(temp, path);
  } catch (e: any) {
    check(e?.code !== "EEXIST", "Already uploaded", 409);
    throw e;
  } finally {
    await rm(temp, { force: true });
  }
}
export async function getFile(id: string) {
  return new Uint8Array(await readFile(place(id)));
}
// A file, or the part a video player asks for, without holding it in memory.
export async function streamFile(id: string, range: string | null) {
  const path = place(id);
  const size = await stat(path).then((x) => x.size, () => -1);
  check(size >= 0, "No such file", 404);
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || "");
  let start = 0,
    end = size - 1;
  const part = !!m && (m[1] !== "" || m[2] !== "");
  if (part) {
    if (m![1] === "") start = Math.max(0, size - Number(m![2]));
    else {
      start = Number(m![1]);
      if (m![2] !== "") end = Math.min(end, Number(m![2]));
    }
    if (start > end) return { status: 416, body: null, headers: { "Content-Range": "bytes */" + size } as Record<string, string> };
  }
  const headers: Record<string, string> = { "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1) };
  if (part) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  const body = size ? (Readable.toWeb(createReadStream(path, { start, end })) as unknown as ReadableStream) : null;
  return { status: part ? 206 : 200, body, headers };
}
