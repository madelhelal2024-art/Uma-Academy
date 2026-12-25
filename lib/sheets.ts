// Reads a table from a file exported by another program: Excel (.xlsx), CSV
// or tab-separated text, or an HTML table saved as .xls (what many devices
// export). Only the cells' text is read; formulas and macros never run.
const MAX_ROWS = 20000,
  MAX_COLS = 80,
  MAX_BYTES = 60_000_000;
export class SheetError extends Error {}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (t: string) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, x: string) => {
    if (x[0] !== "#") return entities[x.toLowerCase()] ?? all;
    const n = x[1].toLowerCase() === "x" ? parseInt(x.slice(2), 16) : Number(x.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
const attr = (tag: string, name: string) => plain(new RegExp("(?:^|\\s)" + name + '="([^"]*)"').exec(tag)?.[1] || "");

async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) throw new SheetError("This file is too large");
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
// The files inside a zip, by name, read when asked for.
function unzip(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new SheetError("This file could not be read");
  const files = new Map<string, () => Promise<string>>();
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(at, true) === 0x02014b50; n--) {
    const method = v.getUint16(at + 10, true),
      size = v.getUint32(at + 20, true),
      name = v.getUint16(at + 28, true),
      local = v.getUint32(at + 42, true);
    files.set(new TextDecoder().decode(b.subarray(at + 46, at + 46 + name)), async () => {
      const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = b.subarray(from, from + size);
      return new TextDecoder().decode(method === 0 ? data : await inflate(data));
    });
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return files;
}
const two = (n: number) => String(n).padStart(2, "0");
// Excel keeps a date as days since 1900 and a time as a part of a day.
function serial(n: number, old: boolean) {
  const seconds = Math.round(n * 86400) + (old ? 1462 * 86400 : 0);
  const d = new Date(Date.UTC(1899, 11, 30) + seconds * 1000);
  const time = two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + ":" + two(d.getUTCSeconds());
  return n < 1 ? time : d.toISOString().slice(0, 10) + (seconds % 86400 ? " " + time : "");
}
const column = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function excel(bytes: Uint8Array): Promise<{ name: string; rows: string[][] }[]> {
  const files = unzip(bytes);
  const read = async (name: string) => (await files.get(name)?.()) || "";
  const book = await read("xl/workbook.xml");
  if (!book) throw new SheetError("This file could not be read");
  const old = /<workbookPr[^>]*date1904="(1|true)"/.test(book);
  const links = new Map([...(await read("xl/_rels/workbook.xml.rels")).matchAll(/<Relationship\s[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target")]));
  const text = (xml: string) => plain([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));
  const shared = [...(await read("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => text(m[1] || ""));
  // Which cell styles show a date or a time.
  const styles = await read("xl/styles.xml");
  const custom = new Map([...styles.matchAll(/<numFmt\s[^>]*>/g)].map((m) => [Number(attr(m[0], "numFmtId")), attr(m[0], "formatCode")]));
  const dates = [...(/<cellXfs[\s\S]*?<\/cellXfs>/.exec(styles)?.[0] || "").matchAll(/<xf\s[^>]*>/g)].map((m) => {
    const id = Number(attr(m[0], "numFmtId"));
    return (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dyhs]/i.test((custom.get(id) || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));
  });
  const out: { name: string; rows: string[][] }[] = [];
  for (const m of book.matchAll(/<sheet\s[^>]*>/g)) {
    const target = links.get(attr(m[0], "r:id")) || "";
    const xml = await read(target.startsWith("/") ? target.slice(1) : "xl/" + target);
    const rows: string[][] = [];
    for (const r of xml.matchAll(/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const row: string[] = [];
      for (const c of (r[2] || "").matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const i = column(attr(" " + c[1], "r")),
          type = attr(" " + c[1], "t"),
          value = /<v>([\s\S]*?)<\/v>/.exec(c[2] || "")?.[1];
        if (i < 0 || i >= MAX_COLS) continue;
        row[i] =
          type === "s" ? shared[Number(value)] || ""
          : type === "inlineStr" ? text(c[2] || "")
          : value === undefined || type === "e" ? ""
          : !type || type === "n" ? (dates[Number(attr(" " + c[1], "s"))] ? serial(Number(value), old) : String(Number(value)))
          : plain(value);
      }
      rows.push(Array.from(row, (x) => (x || "").trim()));
      if (rows.length > MAX_ROWS) throw new SheetError("This file is too large");
    }
    out.push({ name: attr(m[0], "name"), rows: rows.filter((x) => x.some(Boolean)) });
  }
  return out;
}
function lines(t: string): string[][] {
  const head = t.slice(0, 5000);
  const cut = ["\t", ";", ","].map((c) => [c, head.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [[]];
  let cell = "",
    quoted = false;
  const end = () => {
    if (rows.at(-1)!.length < MAX_COLS) rows.at(-1)!.push(cell.trim());
    cell = "";
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (t[i + 1] === '"') cell += t[++i];
      else quoted = false;
    } else if (c === '"' && !cell.trim()) {
      quoted = true;
      cell = "";
    } else if (c === cut) end();
    else if (c === "\n") {
      end();
      rows.push([]);
      if (rows.length > MAX_ROWS) throw new SheetError("This file is too large");
    } else if (c !== "\r") cell += c;
  }
  end();
  return rows.filter((r) => r.some(Boolean));
}
const markup = (t: string) =>
  [...t.matchAll(/<tr[\s>][\s\S]*?<\/tr>/gi)].slice(0, MAX_ROWS).map((r) =>
    [...r[0].matchAll(/<t[dh](?:\s[^>]*)?>([\s\S]*?)<\/t[dh]>/gi)].slice(0, MAX_COLS).map((c) => plain(c[1].replace(/<[^>]*>/g, "")).trim()),
  );
function decode(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1256").decode(b); // older Arabic exports
  }
}
export async function readSheets(b: Uint8Array): Promise<{ name: string; rows: string[][] }[]> {
  if (b[0] === 0x50 && b[1] === 0x4b) return excel(b);
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new SheetError("This is an old Excel file. Open it in Excel and save it as .xlsx");
  const t = decode(b).replace(/^\ufeff/, "");
  return [{ name: "", rows: /<table[\s>]/i.test(t) ? markup(t) : lines(t) }];
}
