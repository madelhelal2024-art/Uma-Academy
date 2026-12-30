import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// UMA teaches in person only: the website never offers online classes.
const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
test("The website presents classes in person, never online", () => {
  for (const f of ["lib/v18.json", "lib/ar.json", "lib/site.ts", "lib/forms.ts", "lib/alts.ts", "public/manifest.webmanifest"]) {
    const s = read(f).replaceAll("Online payment", "");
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
