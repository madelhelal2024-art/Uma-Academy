// The book studio's files: data travels inside, and nothing an author writes
// can end the data block or run as code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ebookHtml, readBook, cleanBook } from "../lib/ebook.ts";

const book = {
  v: 1, title: "سورة الناس <b>", dir: "rtl", color: "#0f766e",
  pages: [
    { id: "a", type: "content", title: "مقدمة", text: "نص</script><script>alert(1)</script>", image: "data:image/png;base64,iVBORw0KGgo=" },
    { id: "b", type: "choice", title: "س", text: "كم آية؟", options: ["5", "6"], answer: 1 },
    { id: "c", type: "match", title: "صل", pairs: [["الناس", "People"], ["", "x"]] },
    { id: "d", type: "blank", title: "أكمل", text: "قل أعوذ برب [الناس]" },
    { id: "e", type: "content", title: "bad", image: "javascript:alert(1)", audio: "data:text/html;base64,PHNjcmlwdD4=" },
  ],
};

test("a book's file holds its data, read back as it was", () => {
  const html = ebookHtml(book);
  const back = readBook(html);
  assert.equal(back.title, "سورة الناس <b>");
  assert.equal(back.pages.length, 5);
  assert.deepEqual(back.pages[1].options, ["5", "6"]);
  assert.equal(back.pages[1].answer, 1);
  // Empty pairs are dropped.
  assert.deepEqual(back.pages[2].pairs, [["الناس", "People"]]);
  assert.match(html, /<title>سورة الناس &lt;b&gt;<\/title>/);
});

test("author text cannot leave the data block; only picture and sound data are kept", () => {
  const html = ebookHtml(book);
  // The only </script> after the data is the data block's own and the player's.
  assert.equal((html.match(/<\/script>/g) || []).length, 2);
  assert.ok(!html.includes("<script>alert(1)"));
  const back = readBook(html);
  assert.equal(back.pages[4].image, undefined);
  assert.equal(back.pages[4].audio, undefined);
  assert.equal(cleanBook({ color: "red;}body{x", pages: [{ type: "unknown" }] }).color, "#104f3b");
  assert.equal(cleanBook({ pages: [{ type: "unknown" }] }).pages[0].type, "content");
  assert.equal(readBook("<html>not a book</html>"), null);
});

test("table pages: rows kept square and to size; blanks in the player", async () => {
  const { cleanBook, ebookHtml } = await import("../lib/ebook.ts");
  const b = cleanBook({ pages: [{ type: "table", rows: [["الكلمة", "معناها"], ["الناس", "[البشر]", "extra"], ["x"]] }] });
  assert.deepEqual(b.pages[0].rows, [["الكلمة", "معناها", ""], ["الناس", "[البشر]", "extra"], ["x", "", ""]]);
  const html = ebookHtml(b);
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new Function(js), "the player's script parses");
  assert.match(js, /p\.type==="table"/);
});
