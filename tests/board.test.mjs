// Lesson board records: recitation errors and the last place. A teacher
// records and reads only for learners in their own courses.
import { test } from "node:test";
import assert from "node:assert/strict";
import { operate, view, boardRecord, boardLearners } from "../lib/domain.ts";

function world() {
  const users = ["admin", "teacher", "teacher", "student", "student", "parent"].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Board " + i,
    email: "b" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  const [admin, teacher, other, learner, outsider, parent] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  run(admin, { action: "create", kind: "course", program: "Arabic Language", teacher: teacher.id, title: "Quran class" });
  const course = s.rows.find((r) => r.kind === "course");
  course.status = "Published";
  run(admin, { action: "create", kind: "enrollment", course: course.id, student: learner.id });
  return { s, run, admin, teacher, other, learner, outsider, parent };
}

test("a teacher's board learners are those in their published courses", () => {
  const { s, admin, teacher, other, learner, outsider } = world();
  assert.deepEqual(boardLearners(s, teacher).map((x) => x.id), [learner.id]);
  assert.deepEqual(boardLearners(s, other), []);
  assert.deepEqual(
    boardLearners(s, admin).map((x) => x.id).sort(),
    [learner.id, outsider.id].sort(),
  );
});

test("errors: recorded for own learners, with verse, word, type and date", () => {
  const { s, run, teacher, other, learner, outsider } = world();
  run(teacher, { action: "recite", student: learner.id, ref: "2:255:3", category: "Tajweed", page: 42, body: "مد" });
  const row = s.rows.find((r) => r.kind === "recitation");
  assert.equal(row.ref, "2:255:3");
  assert.equal(row.title, "Tajweed");
  assert.equal(row.position, 42);
  assert.equal(row.student, learner.id);
  assert.ok(Date.parse(row.created));
  // Not for someone else's learner, not by another teacher, not by a learner.
  assert.throws(() => run(teacher, { action: "recite", student: outsider.id, ref: "1:1:1", category: "Vowels" }), /Access denied/);
  assert.throws(() => run(other, { action: "recite", student: learner.id, ref: "1:1:1", category: "Vowels" }), /Access denied/);
  assert.throws(() => run(learner, { action: "recite", student: learner.id, ref: "1:1:1", category: "Vowels" }), /Access denied/);
  // Only the five types and real places.
  assert.throws(() => run(teacher, { action: "recite", student: learner.id, ref: "1:1:1", category: "Other" }), /valid option/);
  assert.throws(() => run(teacher, { action: "recite", student: learner.id, ref: "115:1:1", category: "Vowels" }), /Invalid word/);
  assert.throws(() => run(teacher, { action: "recite", student: learner.id, ref: "1:1", category: "Vowels" }), /Invalid word/);
});

test("errors: the teacher's record shows only their own; removal by the author", () => {
  const { s, run, admin, teacher, other, learner } = world();
  run(teacher, { action: "recite", student: learner.id, ref: "1:2:1", category: "Memorization" });
  // Another teacher who also teaches the learner records separately.
  const course2 = { ...s.rows.find((r) => r.kind === "course"), id: crypto.randomUUID(), teacher: other.id };
  s.rows.push(course2);
  run(admin, { action: "create", kind: "enrollment", course: course2.id, student: learner.id });
  run(other, { action: "recite", student: learner.id, ref: "1:3:1", category: "Stopping" });
  assert.deepEqual(boardRecord(s, teacher, learner.id).errors.map((e) => e.ref), ["1:2:1"]);
  assert.deepEqual(boardRecord(s, other, learner.id).errors.map((e) => e.ref), ["1:3:1"]);
  assert.equal(boardRecord(s, admin, learner.id).errors.length, 2);
  const mine = s.rows.find((r) => r.kind === "recitation" && r.author === teacher.id);
  assert.throws(() => run(other, { action: "unrecite", id: mine.id }), /Access denied/);
  run(teacher, { action: "unrecite", id: mine.id });
  assert.equal(boardRecord(s, teacher, learner.id).errors.length, 0);
});

test("last place: one per teacher and learner, updated in place", () => {
  const { s, run, teacher, learner, outsider } = world();
  run(teacher, { action: "recitePlace", student: learner.id, ref: "2:1", page: 2 });
  run(teacher, { action: "recitePlace", student: learner.id, ref: "2:6", page: 3 });
  assert.equal(s.rows.filter((r) => r.kind === "reciteplace").length, 1);
  assert.deepEqual(
    { ref: boardRecord(s, teacher, learner.id).place.ref, page: boardRecord(s, teacher, learner.id).place.page },
    { ref: "2:6", page: 3 },
  );
  assert.throws(() => run(teacher, { action: "recitePlace", student: outsider.id, ref: "1:1", page: 1 }), /Access denied/);
  assert.throws(() => boardRecord(s, teacher, outsider.id), /Access denied/);
});

test("who sees the rows: author, the learner, admins; not other teachers or learners", () => {
  const { s, run, admin, teacher, other, learner, outsider } = world();
  run(teacher, { action: "recite", student: learner.id, ref: "1:1:1", category: "Vowels" });
  const seen = (u) => view(s, u).rows.some((r) => r.kind === "recitation");
  assert.equal(seen(teacher), true);
  assert.equal(seen(learner), true);
  assert.equal(seen(admin), true);
  assert.equal(seen(other), false);
  assert.equal(seen(outsider), false);
  assert.throws(() => boardRecord(s, learner, learner.id), /Access denied/);
});
