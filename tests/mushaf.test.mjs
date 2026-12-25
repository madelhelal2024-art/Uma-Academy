// The printed mushaf layout is tied to the board's (Tanzil) word numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { toPage, ALIGN } from "../lib/mushaf.ts";

const w = (position, line, type, glyph, text) => ({ position, line_number: line, char_type_name: type, code_v1: glyph, text_uthmani: text });

test("words take the board's keys, lines keep their order, verse ends are marked", () => {
  const page = toPage(42, [
    { verse_key: "2:255", words: [w(1, 8, "word", "A", "ٱللَّهُ"), w(2, 8, "word", "B", "لَآ"), w(3, 9, "end", "C", "٢٥٥")] },
  ]);
  assert.deepEqual(page.lines.map((l) => l.n), [8, 9]);
  assert.deepEqual(page.lines[0].words.map((x) => x.k), [["2:255:1"], ["2:255:2"]]);
  assert.equal(page.lines[1].words[0].end, "2:255");
});

test("بعد ما and إل ياسين cover two of Tanzil's words; 2:181's number is its verse end", () => {
  const v8 = { verse_key: "8:6", words: ALIGN["8:6"].map((_, i) => w(i + 1, 1, "word", "g" + i, "x")) };
  const p = toPage(177, [v8]);
  assert.deepEqual(p.lines[0].words[3].k, ["8:6:4", "8:6:5"]);
  assert.deepEqual(p.lines[0].words[4].k, ["8:6:6"]);
  const v181 = { verse_key: "2:181", words: ALIGN["2:181"].map((_, i) => w(i + 1, 15, "word", "g" + i, "x")) };
  const q = toPage(27, [v181]).lines[0].words;
  assert.equal(q.at(-1).end, "2:181");
  assert.deepEqual(q.at(-2).k, ["2:181:14"]);
  assert.deepEqual(toPage(451, [{ verse_key: "37:130", words: [w(1, 3, "word", "a", ""), w(2, 3, "word", "b", ""), w(3, 3, "word", "c", "")] }]).lines[0].words[2].k, ["37:130:3", "37:130:4"]);
});
