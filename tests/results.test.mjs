import test from "node:test";
import assert from "node:assert/strict";
import { cairoDay, cairoMonth, operate, record, view } from "../lib/domain.ts";
import { gradeOf, readLevel, readPasted } from "../lib/results.ts";
import { classWork, needSupport, teacherWork } from "../lib/supervision.ts";
import { reportClosed } from "../lib/followup.ts";
import { SCOPES, weekOf } from "../lib/timetable.ts";

const H = 3600000, at = (h) => new Date(Date.now() + h * H).toISOString();
function setup() {
  const roles = ["admin", "teacher", "teacher", "student", "student", "parent", "secretary", "head", "head", "teacher"];
  const users = roles.map((role, i) => ({ id: "00000000-0000-4000-8000-0000000000" + (10 + i), role, name: role + i, email: role + i + "@example.test", enabled: true, epoch: 1 }));
  const [admin, teacher, teacher2, kid, other, mum, secretary, head, head2, teacher3] = users;
  const s = { version: 1, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  const course = record("course", "Quran 1", "Published", admin.id, { program: "Holy Qur’an", teacher: teacher.id, units: [] });
  s.rows.push(course);
  run(admin, { action: "saveDepartment", title: "A", ref: head.id, items: ["Holy Qur’an"] });
  run(admin, { action: "saveDepartment", title: "B", ref: head2.id, items: ["English Language"] });
  for (const x of [kid, other]) run(admin, { action: "create", kind: "enrollment", course: course.id, student: x.id });
  run(admin, { action: "create", kind: "guardian", ref: mum.id, student: kid.id });
  const session = (h, more = {}) => { const r = record("session", "Class", "Scheduled", admin.id, { course: course.id, teacher: teacher.id, start: at(h), end: at(h + 1), ...more }); s.rows.push(r); return r; };
  const list = (kind) => s.rows.filter((r) => r.kind === kind);
  const sees = (u, kind) => view(s, u).rows.filter((r) => r.kind === kind);
  const notices = (u) => list("notice").filter((r) => r.ref === u.id).map((r) => r.title);
  const month = cairoMonth(Date.now());
  const marks = (u, a, b) => run(u, { action: "resultsSave", course: course.id, month, marks: [{ student: kid.id, level: "Level 1", score: a }, { student: other.id, level: "Level 1", score: b }] });
  return { s, run, admin, teacher, teacher2, teacher3, kid, other, mum, secretary, head, head2, course, session, list, sees, notices, marks, month };
}
const denied = (e) => e.status === 403;

test("results: marks, approval, certificates and who sees them", () => {
  const x = setup();
  for (const u of [x.teacher2, x.head2, x.secretary, x.kid, x.mum]) assert.throws(() => x.marks(u, 90, 50), denied, u.role);
  assert.throws(() => x.marks(x.teacher, 101, 50), /0 to 100/);
  assert.equal(x.list("result").length, 0);
  x.marks(x.teacher, 91, 50);
  const [a, b] = [x.kid, x.other].map((k) => x.list("result").find((r) => r.student === k.id));
  assert.equal(x.sees(x.kid, "result").length + x.sees(x.mum, "result").length, 0);
  for (const u of [x.teacher, x.head, x.admin]) assert.equal(x.sees(u, "result").length, 2);
  for (const u of [x.teacher2, x.head2, x.secretary]) assert.equal(x.sees(u, "result").length, 0);
  for (const u of [x.teacher, x.head2, x.mum]) assert.throws(() => x.run(u, { action: "resultsApprove", ids: [a.id] }), denied);
  x.run(x.head, { action: "resultsApprove", ids: [a.id, b.id] });
  assert.equal(x.list("certificate").length, 1);
  const c = x.list("certificate")[0];
  assert.match(c.number, /^UMA-20\d{6}-[0-9A-F]{12}$/);
  assert.deepEqual([c.student, c.category, c.level], [x.kid.id, "Excellent", "Level 1"]);
  for (const u of [x.kid, x.mum]) {
    assert.equal(x.sees(u, "certificate").length, 1, u.role);
    assert.equal(x.sees(u, "result").length, 1);
    assert.ok(x.notices(u).some((t) => t.startsWith("Certificate")));
  }
  assert.equal(x.sees(x.other, "certificate").length, 0);
  assert.ok(x.notices(x.other).some((t) => t.startsWith("Monthly result")));
  for (const u of [x.teacher, x.head]) assert.equal(x.sees(u, "certificate").length, 1);
  assert.throws(() => x.run(x.head, { action: "resultsApprove", ids: [a.id] }), /already approved/);
  assert.throws(() => x.marks(x.teacher, 70, 50), /administration only/);
  assert.throws(() => x.run(x.head, { action: "resultReopen", id: a.id, reason: "x" }), denied);
  assert.throws(() => x.run(x.admin, { action: "resultReopen", id: a.id }), (e) => e.status === 400);
  x.run(x.admin, { action: "resultReopen", id: a.id, reason: "Wrong mark" });
  assert.equal(c.status, "Cancelled");
  assert.equal(x.sees(x.kid, "result").length, 0);
});

test("the grade scale and the old sheet's rows", () => {
  const x = setup();
  assert.deepEqual([100, 90, 89.9, 70, 60, 59.9].map((n) => gradeOf(n)), ["Excellent", "Excellent", "Very good", "Good", "Pass", "Did not pass"]);
  assert.throws(() => x.run(x.head, { action: "gradeScale", marks: [90, 80, 70, 50] }), denied);
  for (const marks of [[90, 80, 70], [90, 90, 70, 60], [101, 80, 70, 60]]) assert.throws(() => x.run(x.admin, { action: "gradeScale", marks }), (e) => e.status === 400);
  x.run(x.admin, { action: "gradeScale", marks: [95, 85, 75, 50] });
  x.marks(x.teacher, 91, 50);
  x.run(x.admin, { action: "resultsApprove", ids: x.list("result").map((r) => r.id) });
  assert.deepEqual(x.list("certificate").map((c) => c.category).sort(), ["Pass", "Very good"]);
  assert.deepEqual(["التمهيدي", "الأول", "الرابع", "المستوى الثاني عشر", "3", "اسم"].map(readLevel), ["Preparatory level", "Level 1", "Level 4", "Level 12", "Level 3", undefined]);
  assert.deepEqual(readPasted("التسلسل\tاسم الطالب\tالمستوى\tالبرنامج\tالدرجة\n1\tطالب تجربة\tالرابع\tبرنامج اللغة العربية\t٨٧٫٥\t100\n2\tطالب آخر\tالأول\tبرنامج القرآن الكريم\t\t"), [{ name: "طالب تجربة", level: "Level 4", program: "Arabic Language", score: 87.5 }]);
});

test("class reports: skills make the mark, reports close, and opening leaves a trace the family does not see", () => {
  const x = setup();
  const report = (u, p = {}) => x.run(u, { action: "progressSave", course: x.course.id, student: x.kid.id, title: "Lesson", start: cairoDay(Date.now()), mode: "Complete", ...p });
  assert.throws(() => report(x.teacher, { skills: { Reading: 120 } }), /0 to 100/);
  report(x.teacher, { skills: { Reading: 50, Writing: 60, Hacking: 5 }, manner: "Needs improvement", tasks: { Page: "12", Other: "x" }, score: 99 });
  const r = x.list("progress")[0];
  assert.deepEqual([r.score, r.skills, r.tasks], [55, { Reading: 50, Writing: 60 }, { Page: "12" }]);
  assert.throws(() => report(x.teacher, { id: r.id, file: "00000000-0000-4000-8000-000000000000" }), /picture/);
  assert.equal(reportClosed(r), false);
  assert.throws(() => x.run(x.head, { action: "progressUnlock", id: r.id, reason: "x" }), /still open/);
  r.created = new Date(Date.now() - 30 * H).toISOString();
  assert.equal(reportClosed(r), true);
  assert.throws(() => report(x.teacher, { id: r.id, skills: { Reading: 80 } }), /closed/);
  assert.throws(() => report(x.admin, { id: r.id, skills: { Reading: 80 } }), /reason/);
  for (const u of [x.teacher, x.head2, x.mum]) assert.throws(() => x.run(u, { action: "progressUnlock", id: r.id, reason: "x" }), denied);
  x.run(x.head, { action: "progressUnlock", id: r.id, reason: "Typing mistake" });
  report(x.teacher, { id: r.id, skills: { Reading: 40 } });
  assert.equal(r.score, 40);
  for (const u of [x.kid, x.mum]) assert.equal(x.sees(u, "progress")[0].edits, undefined);
  assert.equal(x.sees(x.head, "progress")[0].edits.length, 1);
  assert.deepEqual(needSupport(x.s.rows).map((n) => [n.student, n.average]), [[x.kid.id, 40]]);
});

test("following the teachers: classes, attendance, reports missing and a reminder", () => {
  const x = setup();
  const c = x.session(-3), day = cairoDay(c.start), later = x.session(20);
  const attendance = [record("attendance", "Class", "Present", x.teacher.id, { ref: c.id, course: x.course.id, student: x.kid.id }), record("attendance", "Class", "Absent", x.teacher.id, { ref: c.id, course: x.course.id, student: x.other.id })];
  const work = (a) => classWork(x.s.rows, a, day, day).find((w) => w.s === c);
  assert.equal(work([]).missing.length, 2);
  assert.deepEqual(work(attendance).missing, [x.kid.id]);
  x.s.rows.push(...attendance);
  for (const u of [x.head2, x.teacher, x.secretary, x.mum]) assert.throws(() => x.run(u, { action: "remindReports", id: c.id }), denied);
  assert.throws(() => x.run(x.head, { action: "remindReports", id: later.id }), /not ended/);
  x.run(x.head, { action: "remindReports", id: c.id });
  assert.ok(x.notices(x.teacher).some((t) => t.startsWith("Reports missing")));
  assert.throws(() => x.run(x.head, { action: "remindReports", id: c.id }), /ten minutes/);
  x.run(x.teacher, { action: "progressSave", course: x.course.id, student: x.kid.id, title: "L", start: day, score: 80, mode: "Not given" });
  assert.throws(() => x.run(x.head, { action: "remindReports", id: c.id }), /All the reports/);
  assert.deepEqual(teacherWork([work(attendance)])[0], { teacher: x.teacher.id, classes: 1, attendance: 1, expected: 1, reports: 1, late: 0, absent: 0 });
});

test("timetable changes: a substitute, a new time for all later classes, conflicts and cancelling", () => {
  const x = setup();
  const week = 7 * 24, [a, b, c] = [30, 30 + week, 30 + 2 * week].map((h) => x.session(h));
  const change = (u, p) => x.run(u, { action: "classChange", id: a.id, scope: SCOPES[0], ...p });
  for (const u of [x.head2, x.teacher, x.secretary, x.mum, x.kid]) assert.throws(() => change(u, { teacher: x.teacher2.id }), denied, u.role);
  assert.throws(() => change(x.admin, {}), /Nothing was changed/);
  change(x.head, { teacher: x.teacher2.id, reason: "Ill" });
  assert.deepEqual([a.teacher, a.regular, b.teacher], [x.teacher2.id, x.teacher.id, x.teacher.id]);
  // The substitute reaches the course for that class; nobody else does.
  assert.ok(x.sees(x.teacher2, "course").length);
  assert.equal(x.sees(x.teacher3, "course").length, 0);
  for (const u of [x.kid, x.mum, x.teacher, x.teacher2]) assert.ok(x.notices(u).some((t) => t.startsWith("Class change")), u.role);
  change(x.head, { teacher: x.teacher.id });
  assert.equal(a.regular, undefined);
  assert.equal(x.sees(x.teacher2, "course").length, 0);
  // Another class of the teacher's stands in the way of one week: nothing moves.
  const other = record("course", "Other", "Published", x.admin.id, { program: "Speaking", teacher: x.teacher.id, units: [] });
  x.s.rows.push(other);
  const block = x.session(33 + week, { course: other.id });
  const move = { scope: SCOPES[1], start: new Date(Date.parse(a.start) + 3 * H).toISOString(), end: new Date(Date.parse(a.end) + 3 * H).toISOString() };
  const before = [a, b, c].map((r) => r.start);
  assert.throws(() => change(x.admin, move), /already has a session/);
  assert.deepEqual([a, b, c].map((r) => r.start), before);
  block.status = "Cancelled";
  change(x.admin, move);
  assert.ok([a, b, c].every((r, i) => Date.parse(r.start) - Date.parse(before[i]) === 3 * H));
  change(x.admin, { scope: SCOPES[1], teacher: x.teacher3.id });
  assert.ok([a, b, c].every((r) => r.teacher === x.teacher3.id && !r.regular) && x.course.team.includes(x.teacher3.id));
  assert.throws(() => change(x.admin, { cancel: true }), (e) => e.status === 400);
  change(x.admin, { cancel: true, reason: "Holiday" });
  assert.deepEqual([a.status, b.status], ["Cancelled", "Scheduled"]);
  assert.deepEqual([weekOf("2026-12-31")[0], weekOf("2026-12-26")[0], weekOf("2027-01-01")[6]], ["2026-12-26", "2026-12-26", "2027-01-01"]);
});
