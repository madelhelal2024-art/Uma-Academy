// The administration's reports: money per currency, learners, teachers and
// courses for a period.
import { test } from "node:test";
import assert from "node:assert/strict";
import { reports } from "../lib/reports.ts";

const iso = (daysAgo, h = 10) => new Date(Date.now() - daysAgo * 864e5 + h * 36e5 - 10 * 36e5).toISOString();
function world() {
  const mk = (role, name) => ({ id: crypto.randomUUID(), role, name, email: name + "@x.test", enabled: true, epoch: 0 });
  const admin = mk("admin", "A"), t = mk("teacher", "Teacher One"), s1 = mk("student", "Sara"), s2 = mk("student", "Omar");
  const row = (kind, extra) => ({ id: crypto.randomUUID(), kind, title: kind, status: "Active", author: admin.id, created: iso(5), updated: iso(5), ...extra });
  const course = row("course", { title: "Arabic 1", status: "Published", teacher: t.id });
  const ses1 = row("session", { course: course.id, teacher: t.id, start: iso(3), end: new Date(Date.parse(iso(3)) + 90 * 6e4).toISOString(), status: "Scheduled" });
  const ses2 = row("session", { course: course.id, teacher: t.id, start: iso(2), end: new Date(Date.parse(iso(2)) + 60 * 6e4).toISOString(), status: "Scheduled" });
  const rows = [
    course, ses1, ses2,
    row("enrollment", { course: course.id, student: s1.id }),
    row("enrollment", { course: course.id, student: s2.id }),
    row("payment", { student: s1.id, amount: 100, currency: "USD", status: "Confirmed", method: "Bank transfer" }),
    row("payment", { student: s2.id, amount: 1500, currency: "EGP", status: "Confirmed", method: "Vodafone Cash" }),
    row("payment", { student: s2.id, amount: 40, currency: "USD", status: "Pending" }),
    row("payment", { student: s1.id, amount: 999, currency: "USD", status: "Confirmed", updated: iso(400), created: iso(400) }),
    row("attendance", { ref: ses1.id, student: s1.id, status: "Present", course: course.id }),
    row("attendance", { ref: ses2.id, student: s1.id, status: "Present", course: course.id }),
    row("attendance", { ref: ses1.id, student: s2.id, status: "Absent", course: course.id }),
    row("attendance", { ref: ses2.id, student: s2.id, status: "Absent", course: course.id }),
    row("attendance", { ref: ses2.id, student: s2.id, status: "Absent", course: course.id }),
    row("submission", { student: s1.id, course: course.id, score: 90 }),
    row("submission", { student: s2.id, course: course.id, score: 30 }),
    row("profile", { ref: s1.id, country: "Egypt" }),
    row("presence", { ref: s1.id, visits: [new Date().toISOString().slice(0, 10)] }),
  ];
  return { s: { version: 0, rows, users: [admin, t, s1, s2] }, admin, t, s1, s2 };
}

test("money stays in its own currency and follows the period", () => {
  const { s, admin } = world();
  const r = reports(s, admin, {});
  assert.deepEqual(r.overview.revenue, { USD: 100, EGP: 1500 });
  assert.deepEqual(r.overview.pending, { USD: 40 });
  assert.deepEqual(r.financial.byMethod["Bank transfer"], { USD: 100 });
  assert.deepEqual(r.financial.byCountry.Egypt, { USD: 100 });
  // A wider period takes the older payment in too.
  const year = reports(s, admin, { from: new Date(Date.now() - 500 * 864e5).toISOString().slice(0, 10) });
  assert.equal(year.overview.revenue.USD, 1099);
});

test("teachers' hours, attendance and learners needing attention", () => {
  const { s, admin, s1, s2 } = world();
  const r = reports(s, admin, {});
  const t = r.teachers[0];
  assert.equal(t.classes, 2);
  assert.equal(t.hours, 2.5);
  assert.equal(t.attendance, 40);
  assert.equal(t.learners, 2);
  const omar = r.learners.rows.find((x) => x.id === s2.id), sara = r.learners.rows.find((x) => x.id === s1.id);
  assert.equal(omar.risk, true);
  assert.equal(sara.risk, false);
  assert.equal(r.overview.atRisk, 1);
  assert.equal(r.courses[0].type, "In person");
  assert.equal(r.courses[0].learners, 2);
});

test("only administrators read reports, and the period is bounded", () => {
  const { s, t, admin } = world();
  assert.throws(() => reports(s, t, {}));
  assert.throws(() => reports(s, admin, { from: "2000-01-01" }));
});
