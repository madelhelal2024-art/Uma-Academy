import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { operate, record, view, cairoMonth, ARCHIVE_DAYS } from "../lib/domain.ts";
import { addMonths, advanceLeft, cairoDay, contractFor, monthlySummary, payrollFigures, slipPaid, statement } from "../lib/accounts.ts";

function setup() {
  const roles = ["admin", "teacher", "teacher", "student", "student", "accountant", "secretary", "parent"];
  const users = roles.map((role, i) => ({
    id: "00000000-0000-4000-8000-00000000000" + (i + 1), role, name: role + i, email: role + i + "@example.test", enabled: true, epoch: 1,
  }));
  const [admin, t1, t2, ann, ben, acc, secretary, parent] = users;
  const s = { version: 1, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  const last = (kind) => s.rows.find((r) => r.kind === kind);
  const all = (kind) => s.rows.filter((r) => r.kind === kind);
  // Last month: every class in it is over.
  const month = addMonths(cairoDay().slice(0, 7) + "-01", -1).slice(0, 7);
  const course = record("course", "Arabic 1", "Published", admin.id, { program: "Arabic Language", teacher: t1.id, amount: 500, body: "x" });
  s.rows.push(course);
  // A class on a day of the month: its length, attendance and arrival.
  const lesson = (teacher, day, { minutes = 60, taken = true, came } = {}) => {
    const start = month + "-" + String(day).padStart(2, "0") + "T10:00:00.000Z";
    const x = record("session", "Class", "Scheduled", admin.id, { course: course.id, teacher: teacher.id, start, end: new Date(Date.parse(start) + minutes * 6e4).toISOString() });
    s.rows.push(x);
    if (taken) s.rows.push(record("attendance", "Class", "Present", teacher.id, { course: course.id, student: ann.id, ref: x.id }));
    if (came) s.rows.push(record("classcheck", "Class", came, secretary.id, { ref: x.id, teacher: teacher.id }));
    return x;
  };
  const contract = (teacher, props) => run(admin, { action: "contractSave", teacher: teacher.id, mode: "Per class", amount: 100, start: month, ...props });
  return { s, admin, t1, t2, ann, ben, acc, secretary, parent, run, last, all, month, lesson, contract, course };
}
const fees = ({ run, acc, last }) => {
  run(acc, { action: "feeSave", title: "Tuition", category: "Tuition", amount: 1000 });
  const tuition = last("fee");
  run(acc, { action: "feeSave", title: "Books", category: "Books", amount: 150 });
  const books = last("fee");
  run(acc, { action: "planSave", title: "Term", lines: [{ id: tuition.id, amount: 1000 }, { id: books.id, amount: 150 }], parts: 3 });
  return { plan: last("feeplan") };
};

test("pay by contract: per class, per hour and monthly, with the secretariat's record", () => {
  const x = setup();
  x.contract(x.t1, { lateFine: 20, absentFine: 50 });
  x.lesson(x.t1, 2);
  x.lesson(x.t1, 3, { came: "Late" });
  x.lesson(x.t1, 4, { taken: false, came: "Absent" });
  x.lesson(x.t1, 5, { taken: false });
  const f = payrollFigures(x.s, x.t1.id, x.month);
  assert.equal(f.classes.length, 2);
  assert.deepEqual(f.skipped.map((c) => c.reason), ["The teacher did not come", "Attendance not taken"]);
  assert.equal(f.gross, 200);
  assert.equal(f.amount, 130); // 200 − 20 late − 50 absent
  // An absence stands even if someone took the attendance.
  x.contract(x.t2, { mode: "Per hour", amount: 80 });
  x.lesson(x.t2, 2, { minutes: 90 });
  x.lesson(x.t2, 3, { minutes: 45 });
  x.lesson(x.t2, 4, { came: "Absent" });
  const h = payrollFigures(x.s, x.t2.id, x.month);
  assert.equal(h.hours, 2.25);
  assert.equal(h.amount, 180);
  x.s.rows.find((r) => r.kind === "contract" && r.ref === x.t2.id).mode = "Monthly salary";
  assert.equal(payrollFigures(x.s, x.t2.id, x.month).gross, 80);
});

test("contracts: only the administration, one at a time, unchanged once paid from", () => {
  const x = setup();
  assert.throws(() => x.run(x.acc, { action: "contractSave", teacher: x.t1.id, mode: "Per class", amount: 1, start: x.month }), /Access denied/);
  x.contract(x.t1, {});
  assert.throws(() => x.contract(x.t1, { start: addMonths(x.month + "-01", 1).slice(0, 7) }), /already has a contract/);
  const c = x.last("contract");
  x.run(x.admin, { action: "contractEnd", id: c.id, end: x.month });
  const next = addMonths(x.month + "-01", 1).slice(0, 7);
  x.contract(x.t1, { start: next, amount: 150 });
  assert.equal(contractFor(x.s.rows, x.t1.id, x.month).amount, 100);
  assert.equal(contractFor(x.s.rows, x.t1.id, next).amount, 150);
  // Someone paid by contract sends no hourly invoice.
  x.lesson(x.t1, 2);
  x.s.rows.push(record("payrate", "r", "Active", x.admin.id, { ref: x.t1.id, amount: 10 }));
  assert.throws(() => x.run(x.t1, { action: "payInvoice", month: x.month }), /by contract/);
});

test("payroll: calculated, sent, approved by the administration, then paid in parts", () => {
  const x = setup();
  x.contract(x.t1, {});
  for (const d of [2, 3, 4, 5]) x.lesson(x.t1, d);
  x.run(x.acc, { action: "payrollPrepare", month: x.month });
  assert.equal(x.last("payslip").amount, 400);
  x.run(x.acc, { action: "adjustAdd", teacher: x.t1.id, month: x.month, mode: "Bonus", category: "Performance", amount: 75.5, body: "Good work" });
  x.run(x.acc, { action: "adjustAdd", teacher: x.t1.id, month: x.month, mode: "Deduction", category: "Tax", amount: 25.5, body: "Tax" });
  const slip = x.last("payslip");
  assert.equal(slip.amount, 450);
  assert.ok(!view(x.s, x.t1).rows.some((r) => r.kind === "payslip"));
  assert.throws(() => x.run(x.acc, { action: "payrollPay", id: slip.id, amount: 450 }), /approves/);
  x.run(x.acc, { action: "payrollSubmit", month: x.month });
  assert.ok(!view(x.s, x.t1).rows.some((r) => r.kind === "payslip"));
  assert.throws(() => x.run(x.acc, { action: "payrollApprove", id: slip.id }), /Access denied/);
  // The older hourly actions do not reach it.
  for (const action of ["payApprove", "payDiscard"]) assert.throws(() => x.run(x.admin, { action, id: slip.id }), /by contract/);
  // A class recorded after sending: what is approved must be what was shown.
  const extra = x.lesson(x.t1, 6);
  assert.throws(() => x.run(x.admin, { action: "payrollApprove", id: slip.id }), /figures changed/);
  x.run(x.admin, { action: "payrollReturn", id: slip.id, body: "One more class" });
  assert.ok(x.s.rows.some((r) => r.kind === "notice" && r.ref === x.acc.id && r.title.startsWith("Pay statement returned")));
  x.run(x.acc, { action: "payrollSubmit", month: x.month });
  assert.equal(slip.amount, 550);
  x.run(x.admin, { action: "payrollApprove", id: slip.id });
  // Approved: the figures no longer change.
  extra.status = "Cancelled";
  assert.throws(() => x.run(x.acc, { action: "payrollPrepare", month: x.month }), /already approved/);
  assert.throws(() => x.run(x.acc, { action: "adjustAdd", teacher: x.t1.id, month: x.month, mode: "Bonus", category: "Other", amount: 5, body: "x" }), /already approved/);
  assert.throws(() => x.run(x.acc, { action: "adjustCancel", id: x.last("adjustment").id }), /already approved/);
  assert.throws(() => x.run(x.admin, { action: "contractSave", id: x.last("contract").id, teacher: x.t1.id, mode: "Per class", amount: 1, start: x.month }), /already paid from/);
  assert.throws(() => x.run(x.acc, { action: "payrollPay", id: slip.id, amount: 551 }), /more than/);
  x.run(x.acc, { action: "payrollPay", id: slip.id, amount: 200, method: "Cash" });
  assert.equal(slip.status, "PartiallyPaid");
  x.run(x.acc, { action: "payrollPay", id: slip.id, amount: 350, method: "InstaPay" });
  assert.equal(slip.status, "Paid");
  assert.equal(slipPaid(slip), 550);
  assert.throws(() => x.run(x.acc, { action: "payrollPay", id: slip.id, amount: 1 }), /approves/);
  assert.equal(view(x.s, x.t1).rows.filter((r) => r.kind === "payslip").length, 1);
  assert.equal(monthlySummary(x.s.rows, 1)[0].salaries, 550);
});

test("payroll: a month with classes to come is not sent", () => {
  const x = setup();
  const now = cairoMonth(Date.now());
  x.contract(x.t1, { start: now });
  const soon = new Date(Date.now() + 6e4).toISOString();
  x.s.rows.push(record("session", "Soon", "Scheduled", x.admin.id, { course: x.course.id, teacher: x.t1.id, start: soon, end: new Date(Date.now() + 36e5).toISOString() }));
  x.run(x.acc, { action: "payrollPrepare", month: now });
  if (cairoMonth(soon) === now) assert.throws(() => x.run(x.acc, { action: "payrollSubmit", month: now }), /still have classes/);
});

test("advances: approved, paid, then taken in installments to the last pound", () => {
  const x = setup();
  x.contract(x.t1, { mode: "Monthly salary", amount: 3000, });
  const months = [0, 1].map((n) => addMonths(x.month + "-01", n).slice(0, 7));
  x.run(x.acc, { action: "advanceAdd", teacher: x.t1.id, amount: 1000.01, parts: 2, month: months[0], body: "Rent" });
  const a = x.last("advance");
  assert.throws(() => x.run(x.acc, { action: "advanceAdd", teacher: x.t1.id, amount: 1, parts: 1, month: months[0], body: "x" }), /open advance/);
  assert.throws(() => x.run(x.acc, { action: "advanceStatus", id: a.id, status: "Approved" }), /Access denied/);
  assert.throws(() => x.run(x.acc, { action: "advanceStatus", id: a.id, status: "Disbursed" }), /not allowed/);
  x.run(x.admin, { action: "advanceStatus", id: a.id, status: "Approved" });
  x.run(x.acc, { action: "advanceStatus", id: a.id, status: "Disbursed", method: "Cash" });
  const taken = [];
  for (const month of months) {
    x.run(x.acc, { action: "payrollPrepare", month });
    const slip = x.last("payslip");
    taken.push(slip.advance.amount);
    assert.equal(slip.amount, Math.round((3000 - slip.advance.amount) * 100) / 100);
    slip.status = "Submitted";
    x.run(x.admin, { action: "payrollApprove", id: slip.id });
  }
  assert.deepEqual(taken, [500.01, 500]);
  assert.equal(advanceLeft(x.s.rows, a), 0);
  assert.equal(a.status, "Repaid");
});

test("deductions beyond the pay: nothing negative is paid, and the difference shows", () => {
  const x = setup();
  x.contract(x.t1, {});
  x.lesson(x.t1, 2);
  x.run(x.acc, { action: "adjustAdd", teacher: x.t1.id, month: x.month, mode: "Deduction", category: "Penalty", amount: 130, body: "x" });
  const f = payrollFigures(x.s, x.t1.id, x.month);
  assert.equal(f.amount, 0);
  assert.equal(f.short, 30);
});

test("fees: a plan splits tuition, a scholarship discounts it, invoices follow the dates", () => {
  const x = setup();
  const { plan } = fees(x);
  x.run(x.acc, { action: "scholarshipSave", title: "Siblings", percent: 10, capacity: 1 });
  const g = x.last("scholarship");
  x.run(x.acc, { action: "planAssign", student: x.ann.id, plan: plan.id, due: "2026-01-31", scholarship: g.id, invoice: true });
  const st = statement(x.s.rows, x.ann.id, "2026-03-15");
  assert.deepEqual(st.charges.filter((c) => c.category === "Tuition").map((c) => [c.amount, c.due]).sort((a, b) => a[1].localeCompare(b[1])), [[333.33, "2026-01-31"], [333.33, "2026-02-28"], [333.34, "2026-03-31"]]);
  assert.equal(st.gross, 1150);
  assert.equal(st.discount, 99.99);
  assert.equal(st.invoices.length, 3);
  // 43 days late: tuition and books; 15 days late; not due.
  assert.deepEqual(st.ages, [300.01, 300, 450, 0, 0]);
  assert.throws(() => x.run(x.acc, { action: "planAssign", student: x.ann.id, plan: plan.id, due: "2026-01-31" }), /already has this plan/);
  assert.throws(() => x.run(x.acc, { action: "planAssign", student: x.ben.id, plan: plan.id, due: "2026-01-31", scholarship: g.id }), /No places/);
  assert.throws(() => x.run(x.acc, { action: "scholarshipSave", title: "Both", percent: 10, amount: 5 }), /not both/);
});

test("payments: against an invoice, in parts, with receipts; cancelling needs a refund first", () => {
  const x = setup();
  x.run(x.acc, { action: "chargeAdd", student: x.ann.id, title: "Books", category: "Books", amount: 300, due: cairoDay() });
  const c = x.last("charge");
  assert.throws(() => x.run(x.acc, { action: "invoiceIssue", student: x.ben.id, charges: [c.id] }), /not invoiced/);
  x.run(x.acc, { action: "invoiceIssue", student: x.ann.id, charges: [c.id] });
  const inv = x.last("invoice");
  assert.match(inv.title, /^INV-\d{4}-00001$/);
  assert.throws(() => x.run(x.acc, { action: "chargeCancel", id: c.id, body: "x" }), /invoice first/);
  assert.throws(() => x.run(x.acc, { action: "feePay", id: inv.id, amount: 301 }), /more than/);
  for (const bad of [0, -5, "abc", "", NaN]) assert.throws(() => x.run(x.acc, { action: "feePay", id: inv.id, amount: bad }), /valid amount/);
  x.run(x.acc, { action: "feePay", id: inv.id, amount: 100, method: "Cash" });
  const pay = x.last("payment");
  assert.match(pay.receipt, /^UMA-\d{4}-00001$/);
  assert.equal(pay.currency, "EGP");
  assert.equal(pay.author, x.acc.id);
  assert.equal(statement(x.s.rows, x.ann.id).left, 200);
  assert.throws(() => x.run(x.acc, { action: "invoiceCancel", id: inv.id, body: "x" }), /Refund/);
  // A refund by the administration puts the amount back.
  x.run(x.admin, { action: "paymentStatus", id: pay.id, status: "Refunded" });
  assert.equal(statement(x.s.rows, x.ann.id).left, 300);
  x.run(x.acc, { action: "invoiceCancel", id: inv.id, body: "Wrong fee" });
  assert.equal(statement(x.s.rows, x.ann.id).loose.length, 1);
  x.run(x.acc, { action: "invoiceIssue", student: x.ann.id, charges: [c.id] });
  assert.match(x.last("invoice").title, /-00002$/);
});

test("the accountant reads money only, and does nothing else; others do not read or change it", () => {
  const x = setup();
  x.s.rows.push(
    record("submission", "Exam", "Graded", x.ann.id, { student: x.ann.id, course: x.course.id, score: 90 }),
    record("evaluation", "Good", "Active", x.t1.id, { student: x.ann.id, course: x.course.id }),
    record("attendance", "x", "Present", x.t1.id, { student: x.ann.id, course: x.course.id }),
    record("message", "Hi", "Unread", x.ann.id, { ref: x.t1.id }),
    record("profile", "x", "Active", x.ann.id, { ref: x.ann.id, phone: "010", summary: "private", details: "private" }),
  );
  x.contract(x.t1, {});
  x.run(x.acc, { action: "chargeAdd", student: x.ann.id, title: "Books", category: "Books", amount: 300, due: cairoDay() });
  const seen = view(x.s, x.acc);
  assert.ok(!seen.rows.some((r) => ["submission", "evaluation", "attendance", "message", "audit"].includes(r.kind)));
  assert.ok(!JSON.stringify(seen).includes("private"));
  assert.ok(seen.rows.some((r) => r.kind === "contract") && seen.rows.some((r) => r.kind === "charge"));
  for (const p of [
    { action: "create", kind: "message", ref: x.t1.id, title: "x", body: "x" },
    { action: "rename", id: x.ann.id, name: "x" },
    { action: "recordPayment", student: x.ann.id, amount: 5 },
    { action: "paymentStatus", id: "x", status: "Refunded" },
    { action: "classCheck", id: "x", status: "Late" },
  ]) assert.throws(() => x.run(x.acc, p), /Access denied/, p.action);
  for (const u of [x.t1, x.t2, x.ann, x.parent, x.secretary]) {
    assert.throws(() => x.run(u, { action: "chargeAdd", student: x.ann.id, title: "x", category: "Other", amount: 1, due: cairoDay() }));
    const rows = view(x.s, u).rows;
    assert.ok(!rows.some((r) => ["charge", "invoice", "adjustment", "advance", "fee", "scholarship"].includes(r.kind)));
    assert.equal(rows.filter((r) => r.kind === "contract").length, u === x.t1 ? 1 : 0);
  }
  assert.ok(view(x.s, x.admin).rows.some((r) => r.kind === "charge"));
});

test("invoices: the learner and their own parent read them, without the office's notes; nobody else does", () => {
  const x = setup();
  const own = (u) => view(x.s, u).rows.filter((r) => ["invoice", "charge"].includes(r.kind));
  x.s.rows.push(record("guardian", "x", "Active", x.admin.id, { ref: x.parent.id, student: x.ann.id }));
  for (const who of [x.ann, x.ben]) {
    x.run(x.acc, { action: "chargeAdd", student: who.id, title: "Books", category: "Books", amount: 300, due: cairoDay() });
    assert.equal(own(who).length, 0); // not invoiced yet
    x.run(x.acc, { action: "invoiceIssue", student: who.id, charges: [x.last("charge").id] });
  }
  for (const u of [x.ann, x.parent]) {
    assert.equal(own(u).length, 2);
    assert.ok(own(u).every((r) => r.student === x.ann.id && !r.author));
    assert.equal(statement(view(x.s, u).rows, x.ann.id).left, 300);
    assert.throws(() => x.run(u, { action: "feePay", id: own(u).find((r) => r.kind === "invoice").id, amount: 300 }));
  }
  for (const u of [x.t1, x.secretary]) assert.equal(own(u).length, 0);
  const inv = x.all("invoice").find((r) => r.student === x.ann.id);
  x.run(x.acc, { action: "invoiceCancel", id: inv.id, body: "private reason" });
  assert.equal(own(x.ann).length, 0);
  assert.ok(!JSON.stringify(view(x.s, x.parent)).includes("private reason"));
});

test("a missed class costs what the administration chose in the contract", () => {
  const cut = (props) => {
    const x = setup();
    x.contract(x.t1, props);
    x.lesson(x.t1, 2, { minutes: 90 });
    x.lesson(x.t1, 3, { minutes: 60 });
    x.lesson(x.t1, 4, { minutes: 90, came: "Absent" });
    return payrollFigures(x.s, x.t1.id, x.month).pay.find((l) => l.title.startsWith("Absences"))?.amount;
  };
  const monthly = { mode: "Monthly salary", amount: 4000 };
  assert.equal(cut({ ...monthly, absentMode: "No deduction", absentFine: 50 }), undefined);
  assert.equal(cut({ ...monthly, absentMode: "Fixed amount per class", absentFine: 50 }), 50);
  assert.equal(cut({ ...monthly, absentMode: "Fixed amount per hour", absentFine: 50 }), 75);
  assert.equal(cut({ ...monthly, absentMode: "Share of the salary" }), 1500); // 90 of 240 minutes
  assert.throws(() => cut({ absentMode: "Share of the salary" }), /monthly salaries only/);
  assert.throws(() => cut({ ...monthly, absentMode: "Fixed amount per class" }), /valid amount/);
});

test("last month can still be calculated on the last day of every month", (c) => {
  for (const day of ["2026-03-31", "2026-08-31", "2026-12-31", "2027-01-31"]) {
    c.mock.timers.enable({ apis: ["Date"], now: Date.parse(day + "T20:00:00Z") });
    const x = setup();
    x.contract(x.t1, {});
    x.lesson(x.t1, 1);
    x.run(x.acc, { action: "payrollPrepare", month: x.month });
    assert.equal(x.last("payslip").amount, 100, day);
    c.mock.timers.reset();
  }
});
test("the nightly archive keeps classes as long as the payroll needs them", () => {
  const days = Number(/academy_archive_old\((\d+)\)/.exec(readFileSync(new URL("../supabase/cron.sql", import.meta.url), "utf8"))[1]);
  assert.equal(days, ARCHIVE_DAYS);
});
