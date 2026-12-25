// Teachers' evaluations of learners: the course's teacher and administrators
// may correct them; other teachers and learners may not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { operate } from "../lib/domain.ts";

test("an evaluation is corrected by its teacher or an administrator only", () => {
  const users = ["admin", "teacher", "teacher", "student"].map((role, i) => ({
    id: crypto.randomUUID(), role, name: "E" + i, email: "e" + i + "@academy.test", enabled: true, epoch: 1,
  }));
  const [admin, teacher, other, learner] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  run(admin, { action: "create", kind: "course", program: "Arabic Language", teacher: teacher.id, title: "C" });
  const course = s.rows.find((r) => r.kind === "course");
  course.status = "Published";
  run(admin, { action: "create", kind: "enrollment", course: course.id, student: learner.id });
  run(teacher, { action: "create", kind: "evaluation", course: course.id, student: learner.id, title: "December", score: 70, body: "Good start" });
  const ev = s.rows.find((r) => r.kind === "evaluation");
  run(teacher, { action: "editEvaluation", id: ev.id, score: 80, body: "Reads more fluently" });
  assert.equal(ev.score, 80);
  assert.equal(ev.body, "Reads more fluently");
  assert.throws(() => run(other, { action: "editEvaluation", id: ev.id, score: 10, body: "x" }));
  assert.throws(() => run(learner, { action: "editEvaluation", id: ev.id, score: 100, body: "x" }));
  run(admin, { action: "editEvaluation", id: ev.id, score: 85, body: "Checked by the administration" });
  assert.equal(ev.score, 85);
  assert.throws(() => run(admin, { action: "editEvaluation", id: ev.id, score: 101, body: "x" }));
});
