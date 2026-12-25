// Book lessons: a learner's exercise results, kept once per exercise, seen
// by the learner, their teacher and their parent, and by no one else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { operate, view } from "../lib/domain.ts";

test("exercise results in book lessons", () => {
  const users = ["admin", "teacher", "student", "student"].map((role, i) => ({
    id: crypto.randomUUID(), role, name: "R " + i, email: "r" + i + "@academy.test", enabled: true, epoch: 1,
  }));
  const [admin, teacher, learner, stranger] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  run(admin, { action: "create", kind: "course", program: "Arabic Language", teacher: teacher.id, title: "L1" });
  const course = s.rows.find((r) => r.kind === "course");
  course.status = "Published";
  run(admin, { action: "create", kind: "enrollment", course: course.id, student: learner.id });
  const vol = { id: crypto.randomUUID(), kind: "book", title: "Vol", status: "Published", format: "series", mode: "Included", created: "", updated: "", shelves: [{ en: "S", ar: "S" }] };
  const lesson = { id: crypto.randomUUID(), kind: "readlesson", title: "An-Nas", status: "Published", ref: vol.id, unitIndex: 0, preview: true, created: "", updated: "" };
  s.rows.push(vol, lesson);
  run(learner, { action: "readScore", id: lesson.id, part: "quiz0", got: 3, of: 5 });
  run(learner, { action: "readScore", id: lesson.id, part: "quiz0", got: 9, of: 5 });
  const mine = s.rows.filter((r) => r.kind === "readscore");
  assert.equal(mine.length, 1, "one result per exercise: the latest try");
  assert.deepEqual([mine[0].got, mine[0].of, mine[0].score], [5, 5, 100], "marks never above the total");
  assert.throws(() => run(teacher, { action: "readScore", id: lesson.id, part: "x", got: 1, of: 1 }), /denied/i);
  const seen = (u) => view(s, u).rows.some((r) => r.kind === "readscore");
  assert.ok(seen(learner) && seen(teacher) && seen(admin));
  assert.ok(!seen(stranger), "another learner does not see it");
});
