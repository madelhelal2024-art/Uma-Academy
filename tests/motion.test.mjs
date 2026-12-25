import test from "node:test";
import assert from "node:assert/strict";
import { points } from "../lib/points.ts";
import { wordSpans, wordTime } from "../lib/reading.ts";
import { cleanRich } from "../lib/richtext.ts";

test("points: finished lessons, and each exam by its best result", () => {
  const rows = [
    { kind: "quiz", id: "q" }, { kind: "assignment", id: "a" },
    { kind: "lessondone", student: "s", ref: "l1", course: "c" }, { kind: "lessondone", student: "s", ref: "l2", course: "d" }, { kind: "lessondone", student: "other", ref: "l1" },
    { kind: "submission", student: "s", ref: "q", score: 90, course: "c" }, { kind: "submission", student: "s", ref: "q", score: 40, course: "c" },
    { kind: "submission", student: "s", ref: "a", score: 100, course: "c" },
  ];
  assert.equal(points(rows, "s"), 38);
  assert.equal(points(rows, "s", "c"), 28);
  assert.equal(points([], "s"), 0);
});

test("reading along: words only, and never a verse", () => {
  const words = (t) => wordSpans(t).map((w) => t.slice(w.from, w.to));
  assert.deepEqual(words("ذهبت لين ، إلى المكتبة."), ["ذهبت", "لين", "إلى", "المكتبة."]);
  assert.deepEqual(words("قال تعالى ﴿ نص الآية هنا ﴾ ثم شرح"), ["قال", "تعالى", "ثم", "شرح"]);
  assert.equal(wordTime("كَتَبَ"), wordTime("كتب"));
  assert.ok(wordTime("المكتبة.") > wordTime("المكتبة"));
});

test("a correction survives cleaning, and its mistake is not in the plain text", () => {
  const r = cleanRich('<p onclick="x()"><del class="a">هذا مدرسة</del> <ins>هذه مدرسة</ins></p>');
  assert.equal(r.html, "<p><del>هذا مدرسة</del> <ins>هذه مدرسة</ins></p>");
  assert.equal(r.text, "هذه مدرسة");
});
