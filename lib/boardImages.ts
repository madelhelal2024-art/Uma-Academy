// Pictures for the classroom whiteboard, from Wikipedia and Wikimedia
// Commons: found by name, then brought to the academy's own files. Only these
// two are asked, and only Wikimedia's picture servers are read.
import { Failure } from "./domain";

export type Found = { title: string; src: string; w: number; h: number };
const HEADERS = { "User-Agent": "AcademyBoard/1.0", Accept: "application/json" };
const pictureHost = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && !url.port && !url.username && /^(upload|thumb)\.wikimedia\.org$/.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
};

async function ask(host: string, params: Record<string, string>): Promise<any[]> {
  const r = await fetch("https://" + host + "/w/api.php?" + new URLSearchParams({ action: "query", format: "json", ...params }), {
    headers: HEADERS,
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error("source " + r.status);
  return Object.values<any>((await r.json()).query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
}
export async function findPictures(q: string): Promise<Found[]> {
  q = q.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!q) return [];
  const wiki = /[\u0600-\u06FF]/.test(q) ? "ar" : "en";
  const asked = await Promise.allSettled([
    ask(wiki + ".wikipedia.org", { generator: "search", gsrsearch: q, gsrlimit: "14", prop: "pageimages", piprop: "thumbnail", pithumbsize: "640" }),
    ask("commons.wikimedia.org", { generator: "search", gsrsearch: q + " filetype:bitmap", gsrnamespace: "6", gsrlimit: "24", prop: "imageinfo", iiprop: "url|size", iiurlwidth: "640" }),
  ]);
  if (asked.every((a) => a.status === "rejected")) throw new Failure("The picture search is not answering. Try again.", 503);
  const seen = new Set<string>(),
    out: Found[] = [];
  const add = (title: string, src?: string, w?: number, h?: number) => {
    const url = src && pictureHost(src);
    if (!url || !w || !h) return;
    url.search = "";
    if (seen.has(url.pathname)) return;
    seen.add(url.pathname);
    out.push({ title: title.replace(/^[^:]+:|\.\w{3,4}$/g, "").slice(0, 120), src: url.href, w, h });
  };
  if (asked[0].status === "fulfilled") for (const p of asked[0].value) add(p.title, p.thumbnail?.source, p.thumbnail?.width, p.thumbnail?.height);
  if (asked[1].status === "fulfilled")
    for (const p of asked[1].value) add(p.title, p.imageinfo?.[0]?.thumburl, p.imageinfo?.[0]?.thumbwidth, p.imageinfo?.[0]?.thumbheight);
  return out.slice(0, 36);
}
const MAX = 8_000_000;
export async function bringPicture(src: string) {
  const url = pictureHost(src);
  if (!url) throw new Failure("Invalid picture", 400);
  const r = await fetch(url, { headers: { "User-Agent": HEADERS["User-Agent"] }, redirect: "error", signal: AbortSignal.timeout(15000) });
  const type = (r.headers.get("content-type") || "").split(";")[0];
  if (!r.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) throw new Failure("The picture could not be loaded", 503);
  if (Number(r.headers.get("content-length") || 0) > MAX) throw new Failure("The picture is too large", 413);
  const data = await r.arrayBuffer();
  if (data.byteLength > MAX) throw new Failure("The picture is too large", 413);
  return { data, type };
}
