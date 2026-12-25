// Builds the board's mushaf pages (public/board/quran/) from the verbatim
// Tanzil text: one JSON file per Madani page, and an index of surahs.
// The verse text is copied character for character; nothing is changed.
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

const root = fileURLToPath(new URL("..", import.meta.url));
const raw = readFileSync(root + "board/data/tanzil-quran-uthmani.txt", "utf8");
const meta = readFileSync(root + "board/data/tanzil-quran-data.js", "utf8");
const sha = createHash("sha256").update(raw).digest("hex");
const QuranData = new Function(meta + "; return QuranData;")();

// Tanzil's terms: the notice goes into every file derived from the text.
const notice = raw
  .split("\n")
  .filter((l) => l.startsWith("#"))
  .join("\n");
const verses = new Map();
for (const line of raw.split("\n")) {
  const m = /^(\d+)\|(\d+)\|(.*)$/.exec(line.replace(/\r$/, ""));
  if (m) verses.set(m[1] + ":" + m[2], m[3]);
}
if (verses.size !== 6236) throw new Error("Expected 6236 verses, found " + verses.size);

const suras = QuranData.Sura.slice(1, 115).map(([, ayas, , , name, tname, ename, type], i) => ({
  n: i + 1, ayas, name, tname, ename, type,
}));
const pages = QuranData.Page.slice(1, 605); // [sura, aya] where each page starts
const order = [];
for (const s of suras) for (let a = 1; a <= s.ayas; a++) order.push([s.n, a]);
const indexOf = (s, a) => order.findIndex(([x, y]) => x === s && y === a);

const out = root + "public/board/quran/";
mkdirSync(out, { recursive: true });
const firstPage = {};
pages.forEach(([s, a], i) => {
  const from = indexOf(s, a),
    to = i + 1 < pages.length ? indexOf(...pages[i + 1]) : order.length;
  const list = order.slice(from, to).map(([s, a]) => {
    firstPage[s] ??= i + 1;
    return { s, a, t: verses.get(s + ":" + a) };
  });
  writeFileSync(
    out + String(i + 1).padStart(3, "0") + ".json",
    JSON.stringify({ page: i + 1, source: "tanzil.net", sha256: sha, notice, verses: list }),
  );
});
writeFileSync(
  out + "index.json",
  JSON.stringify({
    source: "tanzil.net", sha256: sha, notice,
    // The basmala as Tanzil writes it (verse 1:1), for surah headings.
    basmala: verses.get("1:1"),
    suras: suras.map((s) => ({ ...s, page: firstPage[s.n] })),
    // Page of every verse start: [sura, aya] per page, from Tanzil's metadata.
    pages,
  }),
);
console.log("board quran written: 604 pages, " + verses.size + " verses");
