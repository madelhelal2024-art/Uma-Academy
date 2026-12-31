import { test } from "node:test";
import assert from "node:assert/strict";
import { autoDir } from "../lib/direction.ts";

test("a list puts its markers on the side of its own language", () => {
  assert.equal(autoDir("<ul><li>استمع</li></ul>"), '<ul dir="rtl"><li dir="auto">استمع</li></ul>');
  assert.equal(autoDir('<ol class="x"><li><b>1. Listen</b></li></ol>'), '<ol dir="ltr" class="x"><li dir="auto"><b>1. Listen</b></li></ol>');
  assert.equal(autoDir('<ul dir="ltr"><li dir="rtl">أ</li></ul>'), '<ul dir="ltr"><li dir="rtl">أ</li></ul>');
  assert.equal(autoDir("<ul></ul><p>Hi</p>"), '<ul dir="ltr"></ul><p dir="auto">Hi</p>');
});
