// The board's Quran text must be Tanzil's, verbatim (see board/data/SOURCES.md).
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

const root = fileURLToPath(new URL("..", import.meta.url));
const hash = (f) => createHash("sha256").update(readFileSync(root + f)).digest("hex");

test("the Tanzil files are the reviewed versions", () => {
  assert.equal(
    hash("board/data/tanzil-quran-uthmani.txt"),
    "4b91f9e6e8ac645d039e4ed85b3be492e795232a31cd22d668ac58238722e26f",
  );
  assert.equal(
    hash("board/data/tanzil-quran-data.js"),
    "9e9930c592aaa34b5c7a79ff4e99ffdc782263a266090bfe2c49e4ed4bac4ca4",
  );
});

test("the 604 pages hold every verse once, in order, character for character", () => {
  execFileSync("node", [root + "scripts/board-data.mjs"]);
  const source = [];
  for (const line of readFileSync(root + "board/data/tanzil-quran-uthmani.txt", "utf8").split("\n")) {
    const m = /^(\d+)\|(\d+)\|(.*)$/.exec(line.replace(/\r$/, ""));
    if (m) source.push([+m[1], +m[2], m[3]]);
  }
  assert.equal(source.length, 6236);
  const files = readdirSync(root + "public/board/quran").filter((f) => /^\d{3}\.json$/.test(f)).sort();
  assert.equal(files.length, 604);
  const seen = [];
  for (const f of files) {
    const page = JSON.parse(readFileSync(root + "public/board/quran/" + f, "utf8"));
    assert.match(page.notice, /Tanzil Quran Text \(Uthmani, Version 1\.1\)/);
    for (const v of page.verses) seen.push([v.s, v.a, v.t]);
  }
  assert.deepEqual(seen, source);
  // Spot checks against the printed Madani mushaf.
  const first = (n) => JSON.parse(readFileSync(root + "public/board/quran/" + n + ".json", "utf8")).verses[0];
  assert.deepEqual([first("002").s, first("002").a], [2, 1]);
  assert.deepEqual([first("050").s, first("050").a], [3, 1]);
  assert.deepEqual([first("062").s, first("062").a], [3, 92]);
  assert.deepEqual([first("604").s, first("604").a], [112, 1]);
});
