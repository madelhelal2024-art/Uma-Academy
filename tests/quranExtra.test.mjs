// The board's tajweed text and tafsirs: only the tajweed colour tags reach
// the page; everything else is plain text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTajweed, plainText, explain } from "../lib/quranExtra.ts";

test("tajweed text keeps only its colour tags, balanced", () => {
  assert.equal(
    cleanTajweed('ٱلْ<tajweed class=ham_wasl>ٱ</tajweed><img src=x onerror=alert(1)><span class=end>٢</span>'),
    'ٱلْ<span class="tj tj-ham_wasl">ٱ</span><span class="tj-end">٢</span>',
  );
  assert.equal(cleanTajweed('<tajweed class=x" onclick="y>a</tajweed>'), "a");
  assert.equal(cleanTajweed("<script>alert(1)</script>"), "alert(1)");
  assert.equal(cleanTajweed("<tajweed class=ghunnah>نّ"), '<span class="tj tj-ghunnah">نّ</span>');
  assert.equal(cleanTajweed("a &lt;b&gt; <"), "a &lt;b&gt; &lt;");
});

test("tafsir and translation text is plain, footnotes removed", () => {
  assert.equal(plainText('Praise<sup foot_note=1>1</sup> is <b>due</b> &amp; more<p>next</p>'), "Praise is due & more\nnext");
});

test("only listed sources and real verses are asked for", async () => {
  await assert.rejects(explain("2:2", "some-other-tafsir"), /Unknown source/);
  await assert.rejects(explain("2:2", "", "999"), /Unknown source/);
  await assert.rejects(explain("115:1", "ar-tafsir-muyassar"), /Invalid verse/);
  await assert.rejects(explain("../x", "ar-tafsir-muyassar"), /Invalid verse/);
});
