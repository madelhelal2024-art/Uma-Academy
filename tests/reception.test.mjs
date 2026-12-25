import test from "node:test";
import assert from "node:assert/strict";
import { finishRegistration, operate, publicRequest, record, view } from "../lib/domain.ts";
import { addMonths, billSubscriptions, cairoDay, invoiceState, learnerFees } from "../lib/accounts.ts";
import { bookPayment } from "../lib/reception.ts";

function setup() {
  const roles = ["admin", "teacher", "student", "student", "parent", "secretary", "secretary", "head", "accountant"];
  const users = roles.map((role, i) => ({ id: "00000000-0000-4000-8000-0000000000" + (10 + i), role, name: role + i, email: role + i + "@example.test", enabled: true, epoch: 1 }));
  const [admin, teacher, kid, other, mum, secretary, desk2, head, accountant] = users;
  const s = { version: 1, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  const course = record("course", "Arabic 1", "Published", admin.id, { program: "Arabic Language", teacher: teacher.id, units: [] });
  s.rows.push(course);
  for (const x of [kid, other]) run(admin, { action: "create", kind: "enrollment", course: course.id, student: x.id });
  run(admin, { action: "create", kind: "guardian", ref: mum.id, student: kid.id });
  const last = (kind) => s.rows.find((r) => r.kind === kind);
  const all = (kind) => s.rows.filter((r) => r.kind === kind);
  const notices = (u) => s.rows.filter((r) => r.kind === "notice" && r.ref === u.id).map((r) => r.title);
  const sees = (u, kind) => view(s, u).rows.some((r) => r.kind === kind);
  const lead = (u, p = {}) => run(u, { action: "leadSave", title: "Omar", guardian: "Sara", phone: "+20 100 000 0001", age: 9, program: "Arabic Language", source: "Phone call", due: cairoDay(), ...p });
  return { s, run, admin, teacher, kid, other, mum, secretary, desk2, head, accountant, course, last, all, notices, sees, lead };
}
const denied = (e) => e.status === 403;

test("inquiries: only the reception and the administration, followed until they close", () => {
  const x = setup();
  for (const u of [x.teacher, x.kid, x.mum, x.head, x.accountant]) assert.throws(() => x.lead(u), denied, u.role);
  assert.throws(() => x.lead(x.secretary, { phone: "" }), /phone number or an email/);
  assert.throws(() => x.lead(x.secretary, { ref: x.teacher.id }), /unavailable/);
  x.lead(x.secretary, { ref: x.desk2.id });
  assert.throws(() => x.lead(x.admin, { phone: "+201000000001" }), /already in the list/);
  assert.ok(x.notices(x.desk2).includes("Inquiry to follow · Omar"));
  for (const u of [x.admin, x.secretary, x.desk2]) assert.ok(x.sees(u, "lead"), u.role);
  for (const u of [x.teacher, x.kid, x.mum, x.head, x.accountant]) assert.ok(!x.sees(u, "lead"), u.role);
  const id = x.last("lead").id;
  assert.throws(() => x.run(x.secretary, { action: "leadFollow", id, status: "Contacted", body: "Called" }), /next follow-up/);
  assert.throws(() => x.run(x.secretary, { action: "leadFollow", id, status: "Registered", body: "x" }));
  x.run(x.secretary, { action: "leadFollow", id, status: "Test appointment", body: "Comes on Sunday", due: "2027-01-03" });
  assert.deepEqual([x.last("lead").status, x.last("lead").due, x.last("lead").replies.length], ["Test appointment", "2027-01-03", 1]);
  // Registering the learner closes it.
  finishRegistration(x.s, x.secretary, { student: { name: "Omar", phone: "" }, about: { program: "Arabic Language", country: "" }, lead: id }, { student: x.other.id });
  assert.deepEqual([x.last("lead").status, x.last("lead").student, x.last("lead").due], ["Registered", x.other.id, undefined]);
  assert.throws(() => x.run(x.secretary, { action: "leadFollow", id, status: "Contacted", body: "x", due: cairoDay() }), /already registered/);
});

test("a placement request from the website arrives as an inquiry, once; a message does not", () => {
  const x = setup();
  const ask = { kind: "placement", name: "Lina", email: "lina@example.test", program: "Arabic Language", zone: "Africa/Cairo", country: "Malaysia", period: "Morning" };
  publicRequest(x.s, ask);
  assert.deepEqual([x.last("lead").title, x.last("lead").source, x.last("lead").period], ["Lina", "Website", "Morning"]);
  x.last("placement").created = "2026-01-01T00:00:00.000Z";
  publicRequest(x.s, ask);
  publicRequest(x.s, { kind: "contact", name: "Ali", email: "ali@example.test", program: "Arabic Language", body: "Hello" });
  assert.equal(x.all("lead").length, 1);
});

test("book reservations: confirming invoices, handing over ends, cancelling undoes an unpaid invoice", () => {
  const x = setup();
  x.run(x.accountant, { action: "feeSave", title: "Student Book 1", category: "Books", amount: 150 });
  const fee = x.last("fee").id;
  x.run(x.accountant, { action: "feeSave", title: "Tuition", category: "Tuition", amount: 900 });
  assert.throws(() => x.run(x.secretary, { action: "bookOrderAdd", student: x.kid.id, fee: x.last("fee").id, quantity: 1 }), /not on sale/);
  const order = (u = x.secretary) => { x.run(u, { action: "bookOrderAdd", student: x.kid.id, fee, quantity: 2 }); return x.last("bookorder"); };
  for (const u of [x.teacher, x.kid, x.mum, x.head]) assert.throws(() => order(u), denied, u.role);
  const a = order();
  const move = (r, status, u = x.secretary) => x.run(u, { action: "bookOrderMove", id: r.id, status });
  assert.throws(() => move(a, "Handed over"), /moved on/);
  move(a, "Order confirmed");
  assert.throws(() => move(a, "Order confirmed"), /moved on/);
  const invoice = x.last("invoice");
  assert.equal(invoiceState(x.s.rows, invoice).total, 300);
  assert.ok(learnerFees(x.s.rows, x.kid.id).some((r) => r.id === invoice.id));
  // The secretariat reads the books and whether they are paid, not the money.
  const seen = view(x.s, x.secretary).rows;
  assert.deepEqual(seen.filter((r) => r.kind === "fee").map((r) => r.title), ["Student Book 1"]);
  assert.equal(seen.find((r) => r.kind === "bookorder").settled, "Issued");
  assert.ok(!seen.some((r) => ["invoice", "charge", "payment"].includes(r.kind)));
  x.run(x.accountant, { action: "feePay", id: invoice.id, amount: 300, method: "Cash" });
  assert.equal(bookPayment(x.s.rows, a), "Paid");
  assert.throws(() => move(a, "Cancelled"), /Refund/);
  move(a, "Handed over");
  assert.throws(() => move(a, "Cancelled"), /moved on/);
  const b = order();
  move(b, "Order confirmed");
  const second = x.last("invoice");
  move(b, "Cancelled");
  assert.deepEqual([second.status, b.status, x.all("charge").find((c) => c.ref === b.id).status], ["Cancelled", "Cancelled", "Cancelled"]);
});

test("monthly subscriptions: one invoice a month, missed months caught up, pauses and ends kept", () => {
  const x = setup();
  const now = cairoDay().slice(0, 7), later = (n) => addMonths(now + "-01", n).slice(0, 7);
  const add = (u, p = {}) => x.run(u, { action: "subscriptionSave", student: x.kid.id, title: "Monthly", amount: 500, days: 5, start: now, ...p });
  for (const u of [x.teacher, x.secretary, x.kid, x.mum, x.head]) assert.throws(() => add(u), Error, u.role);
  assert.equal(x.all("subscription").length, 0);
  assert.throws(() => add(x.accountant, { days: 31 }), /valid number/);
  assert.throws(() => add(x.accountant, { start: later(-1) }), /this month/);
  add(x.accountant);
  const sub = x.last("subscription");
  assert.deepEqual([x.all("invoice").length, x.last("invoice").due, sub.month], [1, now + "-05", later(1)]);
  for (const u of [x.kid, x.mum]) assert.ok(x.notices(u).some((t) => t.startsWith("Invoice issued")));
  assert.equal(billSubscriptions(x.s), false); // nothing twice
  assert.throws(() => add(x.accountant), /already has/);
  // Nobody opened the platform for a month: both months are billed.
  assert.equal(billSubscriptions(x.s, later(2) + "-03"), true);
  assert.deepEqual(x.all("invoice").map((r) => r.due).sort(), [now + "-05", later(1) + "-05", later(2) + "-05"]);
  assert.equal(new Set(x.all("invoice").map((r) => r.title)).size, 3);
  // A paused one is not billed, nor a stopped account; the last month ends it.
  x.run(x.accountant, { action: "subscriptionStatus", id: sub.id, status: "Paused" });
  assert.equal(billSubscriptions(x.s, later(4) + "-01"), false);
  x.run(x.accountant, { action: "subscriptionStatus", id: sub.id, status: "Active" });
  assert.throws(() => add(x.accountant, { id: sub.id, end: later(1) }), /already invoiced/);
  add(x.accountant, { id: sub.id, end: later(3), amount: 600 });
  billSubscriptions(x.s, later(6) + "-01");
  assert.deepEqual([sub.status, x.all("invoice").length, x.last("charge").amount], ["Ended", 4, 600]);
  // A whole group at once: those who have it already are left out.
  add(x.accountant, { student: undefined, course: x.course.id, title: "Monthly" });
  assert.equal(x.all("subscription").length, 3);
  assert.throws(() => add(x.accountant, { student: undefined, course: x.course.id }), /already has/);
  x.other.enabled = false;
  const count = x.all("invoice").length;
  billSubscriptions(x.s, later(1) + "-01");
  assert.equal(x.all("invoice").length, count + 1);
});
