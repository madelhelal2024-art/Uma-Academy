import test from "node:test";
import assert from "node:assert/strict";
import { cairoDay, operate, record, shiftOf, teacherClasses, view } from "../lib/domain.ts";

function setup() {
  const roles = ["admin", "teacher", "teacher", "student", "student", "parent", "parent", "secretary", "head", "head", "accountant"];
  const users = roles.map((role, i) => ({ id: "00000000-0000-4000-8000-0000000000" + (10 + i), role, name: role + i, email: role + i + "@example.test", enabled: true, epoch: 1 }));
  const [admin, teacher, teacher2, kid, other, mum, stranger, secretary, head, head2, accountant] = users;
  const s = { version: 1, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  const course = record("course", "Quran 1", "Published", admin.id, { program: "Islamic Studies", teacher: teacher.id, units: [] });
  s.rows.push(course);
  run(admin, { action: "saveDepartment", title: "A", ref: head.id, items: ["Islamic Studies"] });
  run(admin, { action: "saveDepartment", title: "B", ref: head2.id, items: ["English Language"] });
  run(admin, { action: "create", kind: "enrollment", course: course.id, student: kid.id });
  run(admin, { action: "create", kind: "guardian", ref: mum.id, student: kid.id });
  const today = cairoDay(Date.now());
  const last = (kind) => s.rows.find((r) => r.kind === kind);
  const notices = (u) => s.rows.filter((r) => r.kind === "notice" && r.ref === u.id).map((r) => r.title);
  const sees = (u, kind) => view(s, u).rows.some((r) => r.kind === kind);
  const progress = (u, p = {}) => run(u, { action: "progressSave", course: course.id, student: kid.id, title: "Al-Fatiha", start: today, category: "1–7", score: 90, body: "Clear", notes: "Madd", goals: "Repeat", mode: "Complete", ...p });
  const behavior = (u, p = {}) => run(u, { action: "behaviorSave", course: course.id, student: kid.id, mode: "Needs follow-up", start: today, body: "Left the class twice", ...p });
  return { s, run, admin, teacher, teacher2, kid, other, mum, stranger, secretary, head, head2, accountant, course, today, last, notices, sees, progress, behavior };
}
const denied = (e) => e.status === 403;

test("progress notes: the learner's teacher writes, the family reads and a parent answers once", () => {
  const x = setup();
  for (const u of [x.teacher2, x.secretary, x.head, x.kid, x.mum, x.accountant]) assert.throws(() => x.progress(u), denied, u.role);
  assert.throws(() => x.progress(x.teacher, { student: x.other.id }), /not in this course/);
  assert.throws(() => x.progress(x.teacher, { score: 101 }), /0 to 100/);
  assert.throws(() => x.progress(x.teacher, { start: "2099-01-01" }), /earlier date/);
  assert.throws(() => x.progress(x.teacher, { score: "", category: "", body: "", notes: "", goals: "" }), /mark or a note/);
  x.progress(x.teacher);
  for (const u of [x.admin, x.teacher, x.head, x.kid, x.mum]) assert.ok(x.sees(u, "progress"), u.role);
  for (const u of [x.teacher2, x.head2, x.other, x.stranger, x.secretary, x.accountant]) assert.ok(!x.sees(u, "progress"), u.role);
  for (const u of [x.kid, x.mum]) assert.ok(x.notices(u).some((t) => t.startsWith("Progress note")));
  const id = x.last("progress").id;
  assert.throws(() => x.progress(x.teacher2, { id }), denied);
  x.progress(x.teacher, { id, score: "", title: "Al-Fatiha again" });
  assert.deepEqual([x.last("progress").title, x.last("progress").score, x.s.rows.filter((r) => r.kind === "progress").length], ["Al-Fatiha again", undefined, 1]);
  for (const u of [x.stranger, x.kid, x.teacher]) assert.throws(() => x.run(u, { action: "followReply", id, body: "x" }), denied);
  x.run(x.mum, { action: "followReply", id, body: "Thank you" });
  assert.equal(x.last("progress").response, "Thank you");
  assert.throws(() => x.run(x.mum, { action: "followReply", id, body: "Again" }), /already answered/);
  assert.ok(x.notices(x.teacher).some((t) => t.startsWith("Parent's answer")));
});

test("behaviour notes stay with the staff until they are shared, and never reach the learner", () => {
  const x = setup();
  for (const u of [x.teacher2, x.secretary, x.head, x.kid, x.mum]) assert.throws(() => x.behavior(u), denied, u.role);
  x.behavior(x.teacher);
  const id = x.last("behavior").id;
  assert.equal(x.last("behavior").status, "Open");
  for (const u of [x.admin, x.teacher, x.secretary, x.head]) assert.ok(x.sees(u, "behavior"), u.role);
  for (const u of [x.teacher2, x.head2, x.kid, x.mum, x.stranger, x.other, x.accountant]) assert.ok(!x.sees(u, "behavior"), u.role);
  assert.throws(() => x.run(x.mum, { action: "followReply", id, body: "x" }), denied);
  assert.ok(x.notices(x.secretary).some((t) => t.startsWith("Behaviour to follow")));
  for (const u of [x.teacher2, x.head2, x.mum, x.kid]) assert.throws(() => x.run(u, { action: "behaviorFollow", id, status: "Closed" }), denied, u.role);
  x.run(x.secretary, { action: "behaviorFollow", id, status: "Being followed", notes: "Called the family", due: x.today, share: true });
  assert.deepEqual([x.sees(x.mum, "behavior"), x.sees(x.kid, "behavior"), x.sees(x.stranger, "behavior")], [true, false, false]);
  assert.ok(x.notices(x.mum).some((t) => t.startsWith("Behaviour note")));
  assert.ok(!x.notices(x.kid).some((t) => t.startsWith("Behaviour")));
  x.run(x.mum, { action: "followReply", id, body: "We spoke" });
  x.run(x.head, { action: "behaviorFollow", id, status: "Closed", notes: "Better now" });
  assert.deepEqual([x.last("behavior").status, x.last("behavior").due, x.last("behavior").audience], ["Closed", undefined, "parents"]);
  x.run(x.admin, { action: "create", kind: "enrollment", course: x.course.id, student: x.other.id });
  assert.throws(() => x.behavior(x.teacher, { student: x.other.id, share: true }), /No parent/);
});

test("a learner who came late came, and a class belongs to a shift by Cairo's clock", () => {
  const x = setup();
  const start = new Date(Date.now() - 36e5).toISOString();
  const c = record("session", "Class", "Scheduled", x.admin.id, { course: x.course.id, teacher: x.teacher.id, start, end: new Date().toISOString() });
  x.s.rows.push(c);
  x.run(x.teacher, { action: "create", kind: "attendance", course: x.course.id, student: x.kid.id, ref: c.id, status: "Late" });
  const [k] = teacherClasses(x.s, x.teacher.id, cairoDay(start).slice(0, 7));
  assert.deepEqual([k.marked, k.present], [1, 1]);
  assert.throws(() => x.run(x.teacher, { action: "create", kind: "attendance", course: x.course.id, student: x.kid.id, ref: c.id, status: "Slept" }));
  assert.deepEqual(["2026-01-05T07:00:00Z", "2026-01-05T12:59:00Z", "2026-01-05T13:00:00Z", "2026-01-05T22:30:00Z"].map(shiftOf), ["Morning", "Morning", "Evening", "Morning"]);
});
