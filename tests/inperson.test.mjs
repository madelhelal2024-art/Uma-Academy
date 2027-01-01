import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// UMA teaches in person only: the website never offers online classes.
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
test("The website presents classes in person, never online", () => {
  for (const f of ["lib/v18.json", "lib/ar.json", "lib/site.ts", "lib/forms.ts", "lib/alts.ts", "public/manifest.webmanifest"]) {
    // "Online payment" is about paying; the FAQ asks about online classes to
    // answer that all classes are in person.
    const s = ["Online payment", "Online classes?", "هل توجد حصص عن بُعد؟"].reduce((t, x) => t.replaceAll(x, ""), read(f));
    assert.doesNotMatch(s, /\bonline\b|video call|\blive (class|lesson)|أونلاين|عبر الإنترنت|عن بُ?عد/i, f);
  }
});
test("Pictures of video calls are not used in the design", () => {
  assert.doesNotMatch(read("lib/v18.json"), /"\/v18\/(1|9|15|81)\.webp"/);
});
test("Every design text that had an Arabic translation still has one", () => {
  const ar = JSON.parse(read("lib/ar.json"));
  for (const k of ["Interactive in-person classes with qualified male and female teachers for learners of all ages.", "In-Person Classes", "Yes. All classes are in person."])
    assert.ok(ar[k], k);
});
test("The FAQ still answers that classes are in person", () => {
  const all = Object.values(JSON.parse(read("lib/v18.json")).templates);
  const t = all.find((x) => x.texts.includes("Online classes?"));
  assert.equal(t.texts[t.texts.indexOf("Online classes?") + 1], "All classes are in person.");
  assert.equal(t.ar[t.texts.indexOf("Online classes?") + 1], "كل الحصص حضورية.");
});
test("Every section of the approved design has its Arabic, links and picture descriptions", () => {
  const { templates } = JSON.parse(read("lib/v18.json")), ar = JSON.parse(read("lib/ar.json"));
  for (const [k, t] of Object.entries(templates).filter(([k]) => k.startsWith("uma-"))) {
    assert.equal(t.ar.length, t.texts.length, k);
    assert.ok(t.ar.every((x) => /[؀-ۿ]/.test(x)), k);
    assert.equal(t.alts.length, t.images.length, k);
    for (const a of t.alts) assert.ok(ar[a], k + ": " + a);
  }
});
test("Every Learn more link says what it is about", () => {
  for (const [k, t] of Object.entries(JSON.parse(read("lib/v18.json")).templates).filter(([k]) => k.startsWith("uma-")))
    for (const m of t.html.matchAll(/class="um-more"[^>]*>__T(\d+)__(.*?)<\/a>/gs))
      if (t.texts[m[1]] === "Learn more") assert.match(m[2], /class="um-about">: __T\d+__/, k);
});
test("Privacy and policies are real pages, with no preview wording or prices from elsewhere", () => {
  const { pages, templates } = JSON.parse(read("lib/v18.json"));
  const words = (p) => pages[p].layers.flatMap((k) => [...templates[k].texts, ...(templates[k].ar || [])]).join(" ");
  assert.match(words("privacy"), /Children.*سياسة الخصوصية|سياسة الخصوصية.*Children/s);
  assert.match(words("policies"), /retake it once/);
  for (const p of Object.keys(pages).filter((p) => p !== "layout"))
    assert.doesNotMatch(words(p), /placeholder|fictional|in preview|Hours\/month/i, p);
});
