import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { operate, record, view } from "../lib/domain.ts";
import { addMonths, cairoDay, payrollFigures } from "../lib/accounts.ts";
import { clockFigures, dateReader, dayFigures, guessColumns, isWorkday, monthDays, readPrints, timeOf } from "../lib/clock.ts";
import { readSheets } from "../lib/sheets.ts";

const parse = async (bytes) => {
  const rows = (await readSheets(bytes)).at(-1).rows;
  const { head, columns } = guessColumns(rows);
  return readPrints(rows, head, columns);
};
const text = (t) => new TextEncoder().encode(t);

test("fingerprint files: the academy's Excel sheet", async () => {
  const { prints, unread } = await parse(new Uint8Array(await readFile(new URL("./fixtures/fingerprint.xlsx", import.meta.url))));
  assert.equal(unread, 0);
  assert.deepEqual(prints.map((p) => [p.who, p.date, p.in, p.out, p.status]), [
    ["7", "2026-11-02", "08:05", "14:00", "Present"],
    ["7", "2026-11-03", "08:40", "13:30", "Present"],
    ["7", "2026-11-04", undefined, undefined, "Permission"],
  ]);
});

test("fingerprint files: a device's list of prints, as text, HTML and with the month first", async () => {
  // Many prints a day become the first and the last; a repeated print is one.
  const log = await parse(text("AC-No.\tName\tDate/Time\n3\tMona\t02/11/2026 08:01:10\n3\tMona\t02/11/2026 08:01:40\n3\tMona\t02/11/2026 14:02\n3\tMona\t15/11/2026 08:03\n\t\tbroken\n"));
  assert.deepEqual(log.prints.map((p) => [p.name, p.date, p.in, p.out]), [["Mona", "2026-11-02", "08:01", "14:02"], ["Mona", "2026-11-15", "08:03", undefined]]);
  assert.equal(log.unread, 1);
  const html = await parse(text("<html><table><tr><th>رقم الموظف</th><th>التاريخ</th><th>حضور</th><th>انصراف</th></tr><tr><td>٥</td><td>11/20/2026</td><td>4:05 م</td><td>&nbsp;</td></tr><tr><td>5</td><td>11/02/2026</td><td></td><td>8:00 PM</td></tr></table>"));
  assert.deepEqual(html.prints.map((p) => [p.who, p.date, p.in, p.out]), [["5", "2026-11-02", undefined, "20:00"], ["5", "2026-11-20", "16:05", undefined]]);
  assert.equal(timeOf("25:00"), undefined);
  assert.equal(dateReader([])("31/02/2026"), undefined);
  await assert.rejects(readSheets(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])), /old Excel/);
  await assert.rejects(readSheets(text("PK broken")), /could not be read/);
});

const terms = { arrive: "08:00", leave: "14:00", week: [0, 1, 2, 3, 4, 6], grace: 10 };
test("a day against the contract's hours", () => {
  const day = (d) => dayFigures({ status: "Present", ...d }, terms);
  assert.deepEqual(day({ in: "08:10", out: "14:00" }), { late: 0, early: 0, missed: 0 });
  assert.deepEqual(day({ in: "08:30", out: "13:00" }), { late: 30, early: 60, missed: 90 });
  assert.deepEqual(day({ in: "07:00" }), { late: 0, early: 0, missed: 0 });
  assert.equal(dayFigures({ status: "Absent" }, terms).missed, 360);
  assert.equal(dayFigures({ status: "Holiday" }, terms).missed, 0);
  const f = clockFigures({ "2026-11-02": { status: "Present", in: "08:30" } }, terms, "2026-11", "2026-11-03");
  assert.deepEqual([f.days, f.present, f.late, f.unrecorded], [26, 1, 30, 2]); // Fridays are off
});

function setup(props = {}) {
  const users = ["admin", "teacher", "teacher", "accountant", "secretary"].map((role, i) => ({ id: "00000000-0000-4000-8000-00000000000" + (i + 1), role, name: role + i, email: i + "@example.test", enabled: true, epoch: 1 }));
  const s = { version: 1, users, rows: [] };
  const [admin, t1, t2, acc, secretary] = users;
  const month = addMonths(cairoDay().slice(0, 7) + "-01", -1).slice(0, 7);
  const run = (u, p) => operate(s, u, p);
  const contract = (teacher, more) => run(admin, { action: "contractSave", teacher: teacher.id, mode: "Monthly salary", amount: 6000, start: month, measure: "Fingerprint", ...terms, ...more });
  contract(t1, props);
  const work = monthDays(month).filter((d) => isWorkday(d, terms.week));
  const slip = (t = t1) => s.rows.find((r) => r.kind === "payslip" && r.teacher === t.id);
  return { s, admin, t1, t2, acc, secretary, month, run, contract, work, slip };
}
test("a monthly salary by the fingerprint: import, decide, calculate and approve", () => {
  const x = setup({ allowance0: 300, lateFine: 50 });
  x.contract(x.t2, { mode: "Monthly salary" });
  const n = x.work.length;
  const day = (teacher, date, more) => ({ teacher: teacher.id, date, status: "Present", in: "08:00", out: "14:00", ...more });
  const badges = [{ code: "1", teacher: x.t1.id }, { code: "2", teacher: x.t2.id }];
  assert.throws(() => x.run(x.secretary, { action: "clockImport", days: [day(x.t1, x.work[0])], badges }));
  x.run(x.acc, { action: "payrollPrepare", month: x.month });
  // t1: 36 minutes late once, and no print on the last day; t2 always came.
  // The third day nobody printed.
  const days = x.work.flatMap((d, i) => (i === 2 ? [] : [day(x.t2, d), ...(i === n - 1 ? [] : [day(x.t1, d, i === 0 ? { in: "08:36" } : {})])]));
  x.run(x.acc, { action: "clockImport", days, badges });
  const f = payrollFigures(x.s, x.t1.id, x.month);
  const minute = 6000 / (n * 360), cents = (v) => Math.round(v * 100) / 100;
  assert.equal(f.unrecorded, 1);
  assert.deepEqual(f.pay.map((l) => [l.type, l.title, l.amount]), [
    ["bonus", "Transport allowance", 300],
    ["cut", "Absent days × 1", cents(minute * 360)],
    ["cut", "Late minutes × 36", cents(minute * 36)],
  ]);
  assert.equal(x.slip().amount, f.amount, "the draft follows the file");
  assert.throws(() => x.run(x.acc, { action: "payrollSubmit", month: x.month }), /no fingerprint record/);
  // The day nobody printed was a holiday; the absence was a permission.
  x.run(x.admin, { action: "clockHoliday", date: x.work[2], note: "Official holiday" });
  x.run(x.admin, { action: "clockSet", teacher: x.t1.id, date: x.work[n - 1], status: "Permission", note: "Doctor" });
  // Uploading the same file again keeps what was decided by hand.
  x.run(x.acc, { action: "clockImport", days, badges });
  assert.equal(payrollFigures(x.s, x.t1.id, x.month).amount, cents(6300 - minute * 36));
  assert.equal(payrollFigures(x.s, x.t2.id, x.month).amount, 6000);
  x.run(x.acc, { action: "payrollSubmit", month: x.month });
  x.run(x.admin, { action: "payrollApprove", id: x.slip().id });
  assert.throws(() => x.run(x.acc, { action: "clockSet", teacher: x.t1.id, date: x.work[0], status: "Absent", note: "x" }));
  // Only the administration and the accountant see the prints.
  assert.equal(view(x.s, x.acc).rows.filter((r) => r.kind === "clock").length, 2);
  for (const u of [x.t2, x.secretary]) assert.ok(!view(x.s, u).rows.some((r) => ["clock", "badge"].includes(r.kind)));
});

test("pay per class keeps deducting the class, not the fingerprint", () => {
  const x = setup();
  x.contract(x.t2, { mode: "Per class", amount: 100 });
  assert.equal(x.s.rows.find((r) => r.kind === "contract" && r.ref === x.t2.id).clock, undefined);
  const course = record("course", "Arabic", "Published", x.admin.id, { teacher: x.t2.id });
  x.s.rows.push(course);
  for (const [d, came] of [["02"], ["03", "Absent"]]) {
    const start = x.month + "-" + d + "T10:00:00.000Z";
    const c = record("session", "Class", "Scheduled", x.admin.id, { course: course.id, teacher: x.t2.id, start, end: x.month + "-" + d + "T11:00:00.000Z" });
    x.s.rows.push(c, record("attendance", "Class", "Present", x.t2.id, { course: course.id, ref: c.id }));
    if (came) x.s.rows.push(record("classcheck", "Class", came, x.secretary.id, { ref: c.id, teacher: x.t2.id }));
  }
  x.run(x.acc, { action: "clockImport", days: [{ teacher: x.t2.id, date: x.work[0], status: "Absent" }], badges: [{ code: "2", teacher: x.t2.id }] });
  assert.equal(payrollFigures(x.s, x.t2.id, x.month).amount, 100);
});

test("contract hours and file days are checked", () => {
  const x = setup();
  const edit = (more) => () => x.contract(x.t2, more);
  assert.throws(edit({ leave: "07:00" }), /Leaving comes after/);
  assert.throws(edit({ week: [] }), /working days/);
  assert.throws(edit({ arrive: "8" }), /Enter the time/);
  const send = (day) => () => x.run(x.acc, { action: "clockImport", badges: [], days: [{ teacher: x.t1.id, status: "Present", date: x.work[0], ...day }] });
  assert.throws(send({ in: "99:00" }), /Enter the time/);
  assert.throws(send({ date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10) }), /earlier date/);
  assert.throws(send({ teacher: x.acc.id }));
});
