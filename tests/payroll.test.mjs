// Teacher pay statements, presence and the administrator's figures.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  operate,
  view,
  adminStats,
  payDraft,
  teacherClasses,
  touchPresence,
  cairoMonth,
} from "../lib/domain.ts";

function world() {
  const users = ["admin", "teacher", "teacher", "student", "parent"].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Pay " + i,
    email: "p" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  const [admin, teacher, other, learner, parent] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  run(admin, { action: "create", kind: "course", program: "Arabic Language", teacher: teacher.id, title: "Level 1" });
  const course = s.rows.find((r) => r.kind === "course");
  course.status = "Published";
  run(admin, { action: "create", kind: "enrollment", course: course.id, student: learner.id });
  // Three past classes this month: 60, 60 and 45 minutes; attendance on two.
  const now = Date.now();
  const month = cairoMonth(now);
  const sessions = [60, 60, 45].map((min, i) => {
    // Within this Cairo month and in the past: the start of the month plus
    // a few hours, or an hour ago when the month has only just begun.
    // At most four weeks ago, so the 30-day figures count them on the 31st too.
    const first = Math.max(Date.parse(month + "-01T00:00:00+02:00"), now - 28 * 864e5);
    const start = Math.min(now - 3 * 36e5, first + (i + 1) * 36e5);
    const r = {
      id: crypto.randomUUID(),
      kind: "session",
      title: "Class " + i,
      status: "Completed",
      author: admin.id,
      created: new Date(start).toISOString(),
      updated: new Date(start).toISOString(),
      course: course.id,
      teacher: teacher.id,
      start: new Date(start).toISOString(),
      end: new Date(start + min * 6e4).toISOString(),
    };
    s.rows.push(r);
    return r;
  });
  for (const r of sessions.slice(0, 2))
    run(teacher, { action: "create", kind: "attendance", course: course.id, ref: r.id, student: learner.id, status: "Present", title: "x" });
  return { s, run, admin, teacher, other, learner, parent, month, sessions };
}

test("a teacher's classes in a month carry their length and attendance", () => {
  const { s, teacher, month } = world();
  const list = teacherClasses(s, teacher.id, month);
  assert.equal(list.length, 3);
  assert.deepEqual(list.map((c) => c.minutes).sort(), [45, 60, 60]);
  assert.equal(list.filter((c) => c.marked > 0).length, 2);
});

test("only administrators set rates and prepare, approve or read drafts", () => {
  const { s, run, admin, teacher, month, sessions } = world();
  assert.throws(() => run(teacher, { action: "payRate", teacher: teacher.id, amount: 500 }));
  assert.throws(() => payDraft(s, teacher, teacher.id, month));
  // No statement without a rate.
  assert.throws(
    () => run(admin, { action: "payPrepare", teacher: teacher.id, month, classes: [sessions[0].id] }),
    /hourly rate/,
  );
  run(admin, { action: "payRate", teacher: teacher.id, amount: 150 });
  assert.equal(payDraft(s, admin, teacher.id, month).rate, 150);
  // The administrator counts two classes of 60 and 45 minutes.
  run(admin, { action: "payPrepare", teacher: teacher.id, month, classes: [sessions[0].id, sessions[2].id, "not-a-class"] });
  const slip = s.rows.find((r) => r.kind === "payslip");
  assert.equal(slip.status, "Draft");
  assert.equal(slip.classes.length, 2);
  assert.equal(slip.hours, 1.75);
  assert.equal(slip.amount, 262.5);
  // A draft is not shown to the teacher.
  assert.ok(!view(s, teacher).rows.some((r) => r.kind === "payslip"));
  assert.throws(() => run(teacher, { action: "payApprove", id: slip.id }));
  run(admin, { action: "payApprove", id: slip.id });
  assert.equal(slip.status, "Approved");
  assert.ok(view(s, teacher).rows.some((r) => r.id === slip.id));
  assert.ok(s.rows.some((r) => r.kind === "notice" && r.ref === teacher.id && r.title.startsWith("Pay statement")));
  // Approved statements are final.
  assert.throws(() => run(admin, { action: "payPrepare", teacher: teacher.id, month, classes: [sessions[1].id] }), /already approved/);
  assert.throws(() => run(admin, { action: "payDiscard", id: slip.id }));
});

test("other teachers and learners never see a teacher's rate or statements", () => {
  const { s, run, admin, teacher, other, learner, month, sessions } = world();
  run(admin, { action: "payRate", teacher: teacher.id, amount: 100 });
  run(admin, { action: "payPrepare", teacher: teacher.id, month, classes: [sessions[0].id] });
  run(admin, { action: "payApprove", id: s.rows.find((r) => r.kind === "payslip").id });
  for (const u of [other, learner])
    assert.ok(!view(s, u).rows.some((r) => ["payslip", "payrate", "presence"].includes(r.kind)));
});

test("presence is recorded once a day and kept from others", () => {
  const { s, parent, learner } = world();
  assert.equal(touchPresence(s, parent), true);
  assert.equal(touchPresence(s, parent), false);
  const r = s.rows.find((x) => x.kind === "presence" && x.ref === parent.id);
  assert.equal(r.visits.length, 1);
  assert.ok(!view(s, learner).rows.some((x) => x.kind === "presence"));
});

test("the administrator's figures count learners, messages and classes held", () => {
  const { s, run, admin, teacher, learner } = world();
  assert.throws(() => adminStats(s, teacher));
  run(teacher, { action: "create", kind: "message", ref: learner.id, title: "Hello", body: "Hi" });
  const f = adminStats(s, admin);
  assert.equal(f.students.total, 1);
  assert.equal(f.students.active, 1);
  assert.equal(f.messages.toStudents, 1);
  assert.equal(f.messages.fromTeachers, 1);
  const t = f.teachers.find((x) => x.id === teacher.id);
  assert.equal(t.messages, 1);
  assert.ok(t.due >= 2);
  assert.ok(t.held >= 2);
});

test("a teacher sends the month's invoice; the administration approves, then pays it", () => {
  const { s, run, admin, teacher, other, month } = world();
  // No rate yet: the teacher is told to ask the administration.
  assert.throws(() => run(teacher, { action: "payInvoice", month }), /hourly rate/);
  run(admin, { action: "payRate", teacher: teacher.id, amount: 100 });
  assert.throws(() => run(other, { action: "payInvoice", month }), /No classes/);
  run(teacher, { action: "payInvoice", month, body: "All classes given" });
  const slip = s.rows.find((r) => r.kind === "payslip" && r.teacher === teacher.id);
  assert.equal(slip.status, "Submitted");
  assert.equal(slip.hours, 2.75);
  assert.equal(slip.amount, 275);
  assert.ok(view(s, teacher).rows.some((r) => r.id === slip.id));
  assert.ok(s.rows.some((r) => r.kind === "notice" && r.ref === admin.id && r.title.startsWith("Teacher invoice")));
  // Paid only once approved, and only by the administration.
  assert.throws(() => run(admin, { action: "payPaid", id: slip.id }), /Approve/);
  assert.throws(() => run(teacher, { action: "payApprove", id: slip.id }));
  run(admin, { action: "payApprove", id: slip.id });
  assert.throws(() => run(teacher, { action: "payPaid", id: slip.id }));
  run(admin, { action: "payPaid", id: slip.id, note: "Ref 123" });
  assert.equal(slip.status, "Paid");
  assert.ok(s.rows.some((r) => r.kind === "notice" && r.ref === teacher.id && r.title === "Pay statement · Paid"));
  // A paid month cannot be invoiced again.
  assert.throws(() => run(teacher, { action: "payInvoice", month }), /already approved/);
});

test("a teacher's payment account is kept field by field", () => {
  const { s, run, teacher } = world();
  run(teacher, { action: "saveProfile", name: "Pay 1", method: "InstaPay", payTo: { holder: "Teacher Name", number: "teacher@instapay <b>", bank: "" } });
  const p = s.rows.find((r) => r.kind === "profile" && r.ref === teacher.id);
  assert.equal(p.method, "InstaPay");
  assert.equal(p.payTo.holder, "Teacher Name");
  assert.ok(!/[<>]/.test(p.payTo.number));
});
