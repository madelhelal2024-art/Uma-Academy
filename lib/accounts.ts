// The accountant's work: learners' fees (catalogue, plans, scholarships,
// charges, invoices, payments) and teachers' pay by contract (extras,
// deductions, advances, monthly payroll). Every rule is checked here; the
// screens use the same functions to show the figures. Money is in EGP.
import {
  ARCHIVE_DAYS,
  Failure,
  PAY_CURRENCY,
  PAYMENT_METHODS,
  cairoMonth,
  check,
  choice,
  noSecrets,
  operate,
  programs,
  record,
  str,
  teacherClasses,
  type PayClass,
  type Row,
  type State,
  type User,
} from "./domain.ts";

import { DAY_STATES, clockFigures, isWorkday, minutes, type ClockDay, type ClockTerms } from "./clock.ts";

export const FEE_TYPES = ["Tuition", "Registration", "Books", "Placement test", "Certificate", "Penalty", "Other"];
export const PAY_BASES = ["Per class", "Per hour", "Monthly salary"];
// What a missed class costs the teacher, chosen by the administration in the
// contract. The share is the class's part of the month's scheduled time.
export const ABSENT_RULES = ["No deduction", "Fixed amount per class", "Fixed amount per hour", "Share of the salary"];
// How a monthly salary's attendance is known: the fingerprint device, by the
// contract's hours, or the secretariat's record of each class.
export const MEASURES = ["Fingerprint", "Class follow-up"];
export const ALLOWANCES = ["Transport allowance", "Housing allowance", "Other allowance"];
export const monthPrints = (rows: Row[], teacher: string, month: string) =>
  rows.find((r) => r.kind === "clock" && r.teacher === teacher && r.month === month)?.prints || {};
export const absentRule = (c: Row) => c.absentMode || (c.absentFine ? ABSENT_RULES[1] : ABSENT_RULES[0]);
export const EXTRA_REASONS = ["Performance", "Overtime", "Substitute classes", "Seasonal", "Other"];
export const CUT_REASONS = ["Penalty", "Insurance", "Tax", "Other"];
// Statements the administration has approved: their figures no longer change.
export const SETTLED = ["Approved", "Deferred", "PartiallyPaid", "Paid"];
export type PayLine = { type: "bonus" | "cut" | "advance"; title: string; amount: number };
export type SkippedClass = PayClass & { reason: string };
export type PaidPart = { at: string; amount: number; method: string; reference: string; author: string };

export const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const cairoDay = (v: string | number = Date.now()) =>
  new Date(v).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
const total = (list: Row[], of: (r: Row) => number) => cents(list.reduce((n, r) => n + of(r), 0));
const money = (v: unknown, min = 0.01) => {
  const n = Number(v);
  check(v !== "" && v != null && Number.isFinite(n) && n >= min && n <= 9_999_999, "Enter a valid amount", 400);
  return cents(n);
};
export const whole = (v: unknown, min: number, max: number) => {
  const n = Number(v);
  check(Number.isInteger(n) && n >= min && n <= max, "Enter a valid number", 400);
  return n;
};
const monthOf = (v: unknown) => {
  const m = str(v, 7, true);
  check(/^20\d{2}-(0[1-9]|1[0-2])$/.test(m), "Choose a month", 400);
  return m;
};
export const dayValue = (v: unknown) => {
  const d = str(v, 10, true);
  check(/^20\d{2}-\d{2}-\d{2}$/.test(d) && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d, "Choose a date", 400);
  return d;
};
// The same day of a later month, or that month's last day.
export function addMonths(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

// ── Fees ──────────────────────────────────────────────────────────────────
export const net = (charge: Row) => cents((charge.amount || 0) - (charge.discount || 0));
export function invoiceState(rows: Row[], invoice: Row, today = cairoDay()) {
  const charges = rows.filter((r) => r.kind === "charge" && r.invoice === invoice.id && r.status === "Active");
  const due = total(charges, net);
  const paid = total(
    rows.filter((r) => r.kind === "payment" && r.invoice === invoice.id && r.status === "Confirmed"),
    (r) => r.amount || 0,
  );
  const cancelled = invoice.status === "Cancelled";
  const left = cancelled ? 0 : cents(due - paid);
  const late = left > 0 && !!invoice.due && invoice.due < today;
  return {
    charges,
    total: due,
    paid,
    left,
    late,
    days: late ? Math.round((Date.parse(today) - Date.parse(invoice.due!)) / 864e5) : 0,
    status: cancelled ? "Cancelled" : left <= 0 ? "Paid" : late ? "Overdue" : paid > 0 ? "PartiallyPaid" : "Issued",
  };
}
// Everything a learner owes and paid. A charge not invoiced yet counts too.
export function statement(rows: Row[], student: string, today = cairoDay()) {
  const charges = rows.filter((r) => r.kind === "charge" && r.student === student && r.status === "Active");
  const invoices = rows
    .filter((r) => r.kind === "invoice" && r.student === student)
    .map((r) => ({ r, ...invoiceState(rows, r, today) }));
  const loose = charges.filter((c) => !c.invoice);
  const owed = [
    ...invoices.filter((x) => x.left > 0).map((x) => ({ due: x.r.due!, left: x.left })),
    ...loose.filter((c) => net(c) > 0).map((c) => ({ due: c.due!, left: net(c) })),
  ];
  const ages = [0, 0, 0, 0, 0]; // not due, 1–30, 31–60, 61–90, over 90 days
  for (const o of owed) {
    const days = Math.round((Date.parse(today) - Date.parse(o.due)) / 864e5);
    const i = days <= 0 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : days <= 90 ? 3 : 4;
    ages[i] = cents(ages[i] + o.left);
  }
  return {
    charges,
    invoices,
    loose,
    ages,
    gross: total(charges, (c) => c.amount || 0),
    discount: total(charges, (c) => c.discount || 0),
    net: total(charges, net),
    paid: cents(invoices.filter((x) => x.r.status !== "Cancelled").reduce((n, x) => n + x.paid, 0)),
    left: cents(owed.reduce((n, o) => n + o.left, 0)),
    late: cents(ages[1] + ages[2] + ages[3] + ages[4]),
  };
}
// Gives fees one invoice, numbered in the year's order.
export function issueInvoice(s: State, author: string, who: string, charges: Row[], due: string) {
  const prefix = "INV-" + cairoDay().slice(0, 4) + "-";
  const last = s.rows
    .filter((r) => r.kind === "invoice" && r.title.startsWith(prefix))
    .reduce((n, r) => Math.max(n, Number(r.title.slice(prefix.length)) || 0), 0);
  const r = record("invoice", prefix + String(last + 1).padStart(5, "0"), "Issued", author, { student: who, due });
  s.rows.unshift(r);
  for (const c of charges) Object.assign(c, { invoice: r.id, updated: new Date().toISOString() });
  return r;
}
export function cancelInvoice(s: State, r: Row, why: string) {
  check(r.status === "Issued", "The invoice is already cancelled", 409);
  check(invoiceState(s.rows, r).paid === 0, "Refund the invoice's payments first", 409);
  const updated = new Date().toISOString();
  for (const c of s.rows) if (c.kind === "charge" && c.invoice === r.id) Object.assign(c, { invoice: undefined, updated });
  Object.assign(r, { status: "Cancelled", response: why, updated });
}
// Monthly subscriptions (kind "subscription"): "month" is the next month to
// bill. Each month's invoice is issued when the month begins, due on the
// chosen day, the first time anyone opens the platform in it; months missed
// that way are billed too. A stopped account is not billed.
export function billSubscriptions(s: State, today = cairoDay()): boolean {
  const now = today.slice(0, 7);
  let changed = false;
  for (const sub of s.rows.filter((r) => r.kind === "subscription" && r.status === "Active" && r.month! <= now)) {
    changed = true;
    const live = s.users.some((x) => x.id === sub.student && x.enabled);
    for (; sub.month! <= now && (!sub.end || sub.month! <= sub.end); sub.month = addMonths(sub.month + "-01", 1).slice(0, 7)) {
      if (!live) continue;
      const due = sub.month + "-" + String(sub.days).padStart(2, "0");
      const charge = record("charge", sub.title + " · " + sub.month, "Active", sub.author, {
        student: sub.student, category: "Tuition", amount: sub.amount, due, plan: sub.id,
      });
      s.rows.unshift(charge);
      const invoice = issueInvoice(s, sub.author, sub.student!, [charge], due);
      const family = [sub.student!, ...s.rows.filter((r) => r.kind === "guardian" && r.student === sub.student && r.status === "Active").map((r) => r.ref!)];
      for (const id of family) s.rows.unshift(record("notice", "Invoice issued · " + invoice.title, "Unread", sub.author, { ref: id, body: charge.title }));
    }
    if (sub.end && sub.month! > sub.end) sub.status = "Ended";
    sub.updated = new Date().toISOString();
  }
  return changed;
}
// How a plan divides: other fees fall on the first date; tuition is split
// equally, the last part taking the remaining piastres.
export function planCharges(rows: Row[], plan: Row, start: string) {
  const out: { title: string; category: string; amount: number; due: string }[] = [];
  const parts = plan.parts || 1;
  for (const line of plan.lines || []) {
    const fee = rows.find((r) => r.kind === "fee" && r.id === line.id);
    if (!fee) continue;
    const count = fee.category === "Tuition" ? parts : 1;
    const each = Math.floor((line.amount * 100) / count) / 100;
    for (let i = 0; i < count; i++)
      out.push({
        title: fee.title + (count > 1 ? " " + (i + 1) + "/" + count : ""),
        category: fee.category!,
        amount: i === count - 1 ? cents(line.amount - each * (count - 1)) : each,
        due: addMonths(start, i),
      });
  }
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
export const seatsUsed = (rows: Row[], scholarship: string) =>
  new Set(rows.filter((r) => r.kind === "charge" && r.grant === scholarship && r.status === "Active").map((r) => r.student)).size;

// ── Pay by contract ───────────────────────────────────────────────────────
export const contractFor = (rows: Row[], teacher: string, month: string) =>
  rows.find(
    (r) => r.kind === "contract" && r.ref === teacher && r.status === "Active" && r.start! <= month && (!r.end || r.end >= month),
  );
export const advanceLeft = (rows: Row[], advance: Row) =>
  cents(
    (advance.amount || 0) -
      total(
        rows.filter((r) => r.kind === "payslip" && r.advance?.id === advance.id && SETTLED.includes(r.status)),
        (r) => r.advance!.amount,
      ),
  );
export const slipPaid = (slip: Row) => cents((slip.paidParts || []).reduce((n, x) => n + x.amount, 0));
// A month's pay for one teacher. A class counts when its attendance was
// taken and the teacher was not recorded absent; the rest are listed with
// the reason, so nothing is left out silently.
export function payrollFigures(s: State, teacher: string, month: string) {
  const c = contractFor(s.rows, teacher, month);
  check(c, "This teacher has no contract in this month", 409);
  const checks = new Map(s.rows.filter((r) => r.kind === "classcheck").map((r) => [r.ref!, r.status]));
  const classes: PayClass[] = [],
    skipped: SkippedClass[] = [];
  let late = 0,
    absent = 0,
    missed = 0; // minutes
  for (const x of teacherClasses(s, teacher, month)) {
    const seen = checks.get(x.id);
    if (seen === "Absent") {
      absent++;
      missed += x.minutes;
      skipped.push({ ...x, reason: "The teacher did not come" });
    } else {
      if (seen === "Late") late++;
      if (x.marked) classes.push(x);
      else skipped.push({ ...x, reason: "Attendance not taken" });
    }
  }
  const hours = cents(classes.reduce((n, x) => n + x.minutes, 0) / 60);
  const rate = c.amount || 0;
  const gross = cents(c.mode === "Per class" ? classes.length * rate : c.mode === "Per hour" ? hours * rate : rate);
  const pay: PayLine[] = [];
  for (const r of s.rows)
    if (r.kind === "adjustment" && r.teacher === teacher && r.month === month && r.status === "Active")
      pay.push({ type: r.mode === "Bonus" ? "bonus" : "cut", title: r.category!, amount: r.amount! });
  for (const a of c.allowances || []) pay.push({ type: "bonus", title: a.title, amount: a.amount });
  // By the fingerprint: missed days and minutes cost their share of the
  // month's working time; the record of classes then deducts nothing more.
  const clock = c.clock && c.mode === "Monthly salary" ? clockFigures(monthPrints(s.rows, teacher, month), c.clock, month, cairoDay()) : undefined;
  if (clock) {
    const cost = (n: number) => cents((rate * n) / Math.max(1, clock.total));
    for (const [title, n, missed] of [["Absent days", clock.absent, clock.absentMinutes], ["Late minutes", clock.late, clock.late], ["Early leaving minutes", clock.early, clock.early]] as const)
      if (missed) pay.push({ type: "cut", title: title + " × " + n, amount: cost(missed) });
    late = absent = 0;
  }
  if (late && c.lateFine) pay.push({ type: "cut", title: "Late classes × " + late, amount: cents(late * c.lateFine) });
  if (absent) {
    const rule = absentRule(c), fine = c.absentFine || 0;
    // The whole month's classes, those still to come included.
    const planned = () =>
      s.rows.reduce(
        (n, r) =>
          r.kind === "session" && r.teacher === teacher && r.status !== "Cancelled" && r.start && cairoMonth(r.start) === month
            ? n + (r.end ? Date.parse(r.end) - Date.parse(r.start) : 36e5) / 6e4
            : n,
        0,
      );
    const amount = cents(
      rule === "Fixed amount per class" ? absent * fine
      : rule === "Fixed amount per hour" ? (missed / 60) * fine
      : rule === "Share of the salary" ? rate * Math.min(1, missed / Math.max(1, planned()))
      : 0,
    );
    if (amount) pay.push({ type: "cut", title: "Absences × " + absent, amount });
  }
  const before = cents(pay.reduce((n, l) => n + (l.type === "bonus" ? l.amount : -l.amount), gross));
  // An advance takes its installment, never more than is left of it or of
  // the pay.
  let advance: { id: string; amount: number } | undefined;
  const open = s.rows.find((r) => r.kind === "advance" && r.teacher === teacher && r.status === "Disbursed" && r.month! <= month);
  if (open && before > 0) {
    const part = Math.min(cents(open.amount! / open.parts!) + 0.01, advanceLeft(s.rows, open), before);
    const amount = cents(Math.min(part, Math.ceil((open.amount! * 100) / open.parts!) / 100));
    if (amount > 0) {
      advance = { id: open.id, amount };
      pay.push({ type: "advance", title: "Advance installment", amount });
    }
  }
  return {
    contract: c.id,
    mode: c.mode,
    rate,
    classes,
    skipped,
    hours,
    gross,
    pay,
    advance,
    amount: Math.max(0, cents(before - (advance?.amount || 0))),
    // Deductions beyond the month's pay: shown, never carried silently.
    short: before < 0 ? -before : 0,
    unrecorded: clock?.unrecorded || undefined,
  };
}
// Money in and out per month, newest first (EGP only).
export function monthlySummary(rows: Row[], months = 12) {
  const now = cairoDay().slice(0, 7);
  const totals = new Map<string, number>();
  for (const c of rows)
    if (c.kind === "charge" && c.status === "Active" && c.invoice) totals.set(c.invoice, (totals.get(c.invoice) || 0) + net(c));
  return Array.from({ length: months }, (_, i) => {
    const month = addMonths(now + "-01", -i).slice(0, 7);
    const billed = cents(
      rows
        .filter((r) => r.kind === "invoice" && r.status !== "Cancelled" && cairoMonth(r.created) === month)
        .reduce((n, r) => n + (totals.get(r.id) || 0), 0),
    );
    const collected = total(
      rows.filter(
        (r) => r.kind === "payment" && r.status === "Confirmed" && r.currency === PAY_CURRENCY && cairoMonth(r.paidAt || r.updated) === month,
      ),
      (r) => r.amount || 0,
    );
    const salaries = cents(
      rows
        .filter((r) => r.kind === "payslip" && r.paidParts)
        .flatMap((r) => r.paidParts!)
        .filter((x) => cairoMonth(x.at) === month)
        .reduce((n, x) => n + x.amount, 0),
    );
    const advances = total(
      rows.filter((r) => r.kind === "advance" && r.paidAt && cairoMonth(r.paidAt) === month),
      (r) => r.amount || 0,
    );
    return { month, billed, collected, salaries, advances, net: cents(collected - salaries - advances) };
  });
}

// What a learner, and their parents, read of the learner's fees: issued
// invoices and the fees in them. Fees not invoiced yet stay with the office,
// as do its own notes (who recorded a fee, a scholarship's or plan's record).
export function learnerFees(rows: Row[], student: string): Row[] {
  const issued = new Set(rows.filter((r) => r.kind === "invoice" && r.student === student && r.status === "Issued").map((r) => r.id));
  return rows
    .filter((r) => r.student === student && ((r.kind === "invoice" && issued.has(r.id)) || (r.kind === "charge" && r.status === "Active" && issued.has(r.invoice!))))
    .map(({ id, kind, title, status, created, updated, student, category, amount, discount, due, invoice }) => ({
      id, kind, title, status, created, updated, author: "", student, category, amount, discount, due, invoice,
    }));
}
// ── What the accountant reads ─────────────────────────────────────────────
const ACCOUNT_KINDS = ["fee", "feeplan", "scholarship", "charge", "invoice", "payment", "contract", "adjustment", "advance", "subscription", "bookorder", "clock", "badge"];
export function accountantView(s: State, u: User) {
  const rows: Row[] = [];
  for (const r of s.rows) {
    if (
      ACCOUNT_KINDS.includes(r.kind) ||
      (r.kind === "payslip" && !!r.contract) ||
      (r.kind === "guardian" && r.status === "Active") ||
      (r.kind === "notice" && r.ref === u.id) ||
      (r.kind === "announcement" && !r.course && r.audience === "all") ||
      (r.kind === "profile" && r.ref === u.id)
    )
      rows.push(r);
    else if (r.kind === "course" && r.status !== "Draft") {
      const { id, kind, title, status, created, updated, author, program, level, teacher } = r;
      rows.push({ id, kind, title, status, created, updated, author, program, level, teacher });
    } else if (r.kind === "enrollment" && r.status === "Active") {
      const { id, kind, title, status, created, updated, author, course, student } = r;
      rows.push({ id, kind, title, status, created, updated, author, course, student });
    } else if (r.kind === "profile") {
      // How to reach people and, for teachers, the account to pay into.
      const { id, kind, title, status, created, updated, author, ref, phone } = r;
      const pays = s.users.some((x) => x.id === ref && x.role === "teacher");
      rows.push({
        id, kind, title, status, created, updated, author, ref, phone,
        ...(pays ? { method: r.method, details: r.details, payTo: (r as any).payTo } : {}),
      } as Row);
    }
  }
  return {
    users: s.users
      .filter((x) => x.id === u.id || x.role !== "secretary")
      .map((x) => ({ ...noSecrets(x), email: x.id === u.id || ["student", "parent"].includes(x.role) ? x.email : "" })),
    rows,
    me: noSecrets(u),
    blocked: [] as string[],
    version: s.version,
  };
}

// ── What the accountant may change ────────────────────────────────────────
// The administration may do all of it, and alone sets contracts, approves
// advances and approves the payroll before anything is paid.
export const accountActions = [
  "feeSave", "planSave", "scholarshipSave", "chargeAdd", "chargeCancel", "planAssign", "scholarshipApply",
  "invoiceIssue", "invoiceCancel", "feePay", "contractSave", "contractEnd", "adjustAdd", "adjustCancel",
  "advanceAdd", "advanceStatus", "payrollPrepare", "payrollSubmit", "payrollApprove", "payrollReturn",
  "payrollPay", "payrollDefer", "subscriptionSave", "subscriptionStatus",
  "clockImport", "clockSet", "clockHoliday",
];
export function accountsOperate(s: State, u: User, p: any): void {
  check(u.enabled && (u.role === "accountant" || u.role === "admin"), "Access denied", 403);
  const admin = u.role === "admin";
  const now = () => new Date().toISOString();
  const find = (id: unknown, kind: string) => {
    const r = s.rows.find((x) => x.id === id && x.kind === kind);
    check(r, "Record not found", 404);
    return r;
  };
  const person = (id: unknown, role: string) => {
    const x = s.users.find((x) => x.id === id && x.role === role);
    check(x, "Account unavailable", 400);
    return x;
  };
  const add = (kind: string, title: string, status: string, props: Partial<Row>) => {
    const r = record(kind, title, status, u.id, props);
    s.rows.unshift(r);
    return r;
  };
  const patch = (r: Row, props: Partial<Row>) => Object.assign(r, props, { updated: now() });
  const notify = (id: string, title: string, body = "") => add("notice", title, "Unread", { ref: id, body });
  const tellAdmins = (title: string, body = "") => {
    for (const a of s.users) if (a.role === "admin" && a.enabled) notify(a.id, title, body);
  };
  const save = (kind: string, props: Partial<Row> & { title: string; status: string }) => {
    if (p.id) return patch(find(p.id, kind), props);
    return add(kind, props.title, props.status, props);
  };
  const openStatus = () => choice(p.status || "Active", ["Active", "Closed"]);
  const student = () => person(p.student, "student");
  const picked = (max = 60) => {
    check(Array.isArray(p.charges) && p.charges.length > 0 && p.charges.length <= max, "Choose at least one fee", 400);
    const list = [...new Set(p.charges as unknown[])].map((id) => find(id, "charge"));
    const who = student().id;
    check(list.every((c) => c.student === who && c.status === "Active" && !c.invoice), "Choose fees that are not invoiced yet", 409);
    return list;
  };
  const issue = (who: string, charges: Row[], due: string) => issueInvoice(s, u.id, who, charges, due);
  const grant = (who: string, g: Row, charges: Row[]) => {
    check(g.status === "Active", "This scholarship is closed", 409);
    const mine = s.rows.some((r) => r.kind === "charge" && r.grant === g.id && r.student === who && r.status === "Active");
    check(mine || !g.capacity || seatsUsed(s.rows, g.id) < g.capacity, "No places are left in this scholarship", 409);
    check(charges.every((c) => !c.discount), "These fees already have a discount", 409);
    if (g.percent) for (const c of charges) patch(c, { discount: cents((c.amount! * g.percent) / 100), grant: g.id });
    else {
      check(!mine, "The learner already has this scholarship", 409);
      let left = g.amount || 0;
      for (const c of [...charges].sort((a, b) => a.due!.localeCompare(b.due!))) {
        const cut = Math.min(left, c.amount!);
        if (cut <= 0) break;
        left = cents(left - cut);
        patch(c, { discount: cents(cut), grant: g.id });
      }
    }
  };
  const slipOf = (teacher: string, month: string) =>
    s.rows.find((r) => r.kind === "payslip" && r.teacher === teacher && r.month === month);
  // Recalculates a statement the administration has not approved.
  // Classes of older months leave for the archive, so they are not counted anew.
  const countable = (month: string) => Date.parse(month + "-01T00:00:00Z") > Date.now() - ARCHIVE_DAYS * 864e5;
  const prepare = (teacher: User, month: string) => {
    check(countable(month), "This month is too old to calculate: its classes are in the archive", 409);
    const figures = payrollFigures(s, teacher.id, month);
    const old = slipOf(teacher.id, month);
    check(!old || !SETTLED.includes(old.status), "This month's statement was already approved", 409);
    if (old) return patch(old, { ...figures, submitted: undefined, status: "Draft", response: "" });
    return add("payslip", teacher.name + " · " + month, "Draft", { teacher: teacher.id, month, ...figures });
  };
  const openMonth = (teacher: string, month: string) =>
    check(!SETTLED.includes(slipOf(teacher, month)?.status || ""), "This month's statement was already approved", 409);
  const refresh = (teacher: string, month: string) => {
    const old = slipOf(teacher, month);
    if (old?.contract) prepare(person(teacher, "teacher"), month);
  };

  // A day decided by hand keeps its decision when the file is read again.
  const keepDays = (teacher: string, month: string, days: Record<string, ClockDay>) => {
    openMonth(teacher, month);
    const row = s.rows.find((r) => r.kind === "clock" && r.teacher === teacher && r.month === month);
    const old = row?.prints || {};
    const next = { ...old };
    for (const [date, d] of Object.entries(days))
      next[date] = old[date]?.by && !d.by ? { ...old[date], in: d.in || old[date].in, out: d.out || old[date].out } : d;
    if (row) patch(row, { prints: next });
    else add("clock", month, "Active", { teacher, month, prints: next });
    if (countable(month) && contractFor(s.rows, teacher, month)) refresh(teacher, month);
  };
  switch (p.action) {
    case "read": {
      const r = s.rows.find((x) => x.kind === "notice" && x.id === p.id && x.ref === u.id);
      check(r, "Record not found", 404);
      patch(r, { status: "Read" });
      return;
    }
    // Setup.
    case "feeSave":
      save("fee", { title: str(p.title, 120, true), category: choice(p.category, FEE_TYPES), amount: money(p.amount), status: openStatus() });
      return;
    case "planSave": {
      check(Array.isArray(p.lines) && p.lines.length > 0 && p.lines.length <= 20, "Choose at least one fee", 400);
      const lines = p.lines.map((l: any) => ({ id: find(l?.id, "fee").id, amount: money(l.amount) }));
      check(new Set(lines.map((l: any) => l.id)).size === lines.length, "Each fee once in a plan", 400);
      save("feeplan", {
        title: str(p.title, 120, true),
        program: p.program ? choice(p.program, programs) : "",
        level: str(p.level, 60),
        lines,
        amount: cents(lines.reduce((n: number, l: any) => n + l.amount, 0)),
        parts: whole(p.parts || 1, 1, 12),
        status: openStatus(),
      });
      return;
    }
    case "scholarshipSave": {
      const percent = p.percent ? Number(p.percent) : 0;
      check(!!p.percent !== !!p.amount, "Enter a percentage or a fixed amount, not both", 400);
      check(!p.percent || (percent > 0 && percent <= 100), "Enter a percentage up to 100", 400);
      // Fees already discounted keep their discount.
      save("scholarship", {
        title: str(p.title, 120, true),
        percent: percent || undefined,
        amount: p.amount ? money(p.amount) : undefined,
        capacity: p.capacity ? whole(p.capacity, 1, 100000) : undefined,
        body: str(p.body, 1000),
        status: openStatus(),
      });
      return;
    }
    // A monthly subscription, for one learner or everyone in a group.
    case "subscriptionSave": {
      const now = cairoDay().slice(0, 7);
      const end = p.end ? monthOf(p.end) : undefined;
      const fields = { amount: money(p.amount), days: whole(p.days, 1, 28), end };
      if (p.id) {
        const old = find(p.id, "subscription");
        check(old.status !== "Ended", "This subscription has ended", 409);
        check(!end || end >= addMonths(old.month + "-01", -1).slice(0, 7), "The end comes before a month already invoiced", 400);
        patch(old, { ...fields, status: end && old.month! > end ? "Ended" : old.status });
        return;
      }
      const title = str(p.title, 100, true),
        month = monthOf(p.start);
      check(month >= now, "Start with this month or a later one", 400);
      check(!end || end >= month, "The end comes after the start", 400);
      const course = p.course ? find(p.course, "course") : undefined;
      const learners = course
        ? s.users.filter((x) => x.role === "student" && x.enabled && s.rows.some((r) => r.kind === "enrollment" && r.course === course.id && r.student === x.id && r.status === "Active"))
        : [student()];
      const has = (id: string) => s.rows.some((r) => r.kind === "subscription" && r.student === id && r.title === title && r.status !== "Ended");
      const fresh = learners.filter((x) => !has(x.id));
      check(learners.length, "This group has no learners", 409);
      check(fresh.length, "The learner already has this subscription", 409);
      for (const x of fresh) add("subscription", title, "Active", { student: x.id, start: month, month, course: course?.id, ...fields });
      billSubscriptions(s);
      return;
    }
    case "subscriptionStatus": {
      const r = find(p.id, "subscription");
      check(r.status !== "Ended", "This subscription has ended", 409);
      const status = choice(p.status, ["Active", "Paused", "Ended"]);
      const now = cairoDay().slice(0, 7);
      // The months of a pause are not billed.
      patch(r, { status, ...(status === "Active" && r.status === "Paused" && r.month! < now ? { month: now } : {}) });
      billSubscriptions(s);
      return;
    }
    // A learner's fees.
    case "chargeAdd":
      add("charge", str(p.title, 160, true), "Active", {
        student: student().id,
        category: choice(p.category, FEE_TYPES),
        amount: money(p.amount),
        due: dayValue(p.due),
      });
      return;
    case "chargeCancel": {
      const c = find(p.id, "charge");
      check(c.status === "Active" && !c.invoice, "Cancel the invoice first", 409);
      patch(c, { status: "Cancelled", response: str(p.body, 300, true) });
      return;
    }
    case "planAssign": {
      const who = student().id;
      const plan = find(p.plan, "feeplan");
      check(plan.status === "Active", "This plan is closed", 409);
      const start = dayValue(p.due);
      check(
        !s.rows.some((r) => r.kind === "charge" && r.student === who && r.plan === plan.id && r.status === "Active" && r.due === start),
        "The learner already has this plan from this date",
        409,
      );
      const made = planCharges(s.rows, plan, start).map((c) => {
        const { title, ...rest } = c;
        return add("charge", title, "Active", { student: who, plan: plan.id, ...rest });
      });
      if (p.scholarship) grant(who, find(p.scholarship, "scholarship"), made.filter((c) => c.category === "Tuition"));
      if (p.invoice)
        for (const due of [...new Set(made.map((c) => c.due!))]) {
          const list = made.filter((c) => c.due === due);
          if (total(list, net) > 0) issue(who, list, due);
        }
      return;
    }
    case "scholarshipApply": {
      const list = picked();
      check(list.every((c) => c.category === "Tuition"), "A scholarship applies to tuition fees", 400);
      grant(student().id, find(p.scholarship, "scholarship"), list);
      return;
    }
    case "invoiceIssue": {
      const list = picked();
      check(total(list, net) > 0, "Nothing is left to pay in these fees", 400);
      issue(student().id, list, p.due ? dayValue(p.due) : list.map((c) => c.due!).sort()[0]);
      return;
    }
    case "invoiceCancel": {
      const r = find(p.id, "invoice");
      cancelInvoice(s, r, str(p.body, 300, true));
      return;
    }
    case "feePay": {
      const r = find(p.id, "invoice");
      const state = invoiceState(s.rows, r);
      check(r.status === "Issued" && state.left > 0, "This invoice is already settled", 409);
      const amount = money(p.amount);
      check(amount <= state.left, "The amount is more than what is left on the invoice", 400);
      const paid = p.paidAt ? dayValue(p.paidAt) : cairoDay();
      check(paid <= cairoDay(), "The payment date is in the future", 400);
      // The administration's own payment record, with its receipt number.
      operate(s, { ...u, role: "admin" }, {
        action: "recordPayment",
        student: r.student,
        title: r.title,
        amount,
        currency: PAY_CURRENCY,
        method: choice(p.method || "Cash", [...PAYMENT_METHODS]),
        reference: p.reference,
        paidAt: paid === cairoDay() ? now() : paid + "T12:00:00.000Z",
        body: p.body,
        status: "Confirmed",
      });
      s.rows.find((x) => x.kind === "payment")!.invoice = r.id;
      return;
    }
    // Contracts: the administration's.
    case "contractSave": {
      check(admin, "Access denied", 403);
      const t = person(p.teacher, "teacher");
      const start = monthOf(p.start),
        end = p.end ? monthOf(p.end) : undefined;
      check(!end || end >= start, "The end comes after the start", 400);
      const old = p.id ? find(p.id, "contract") : undefined;
      check(
        !old || !s.rows.some((r) => r.kind === "payslip" && r.contract === old.id && SETTLED.includes(r.status)),
        "This contract was already paid from: end it and add a new one",
        409,
      );
      check(
        !s.rows.some(
          (r) =>
            r.kind === "contract" && r.status === "Active" && r.ref === t.id && r.id !== old?.id &&
            r.start! <= (end || "9999-99") && (r.end || "9999-99") >= start,
        ),
        "The teacher already has a contract in these months",
        409,
      );
      const mode = choice(p.mode, PAY_BASES);
      let clock: ClockTerms | undefined;
      if (mode === "Monthly salary" && p.measure === MEASURES[0]) {
        const at = (v: unknown) => {
          const t = str(v, 5, true);
          check(/^([01]\d|2[0-3]):[0-5]\d$/.test(t), "Enter the time", 400);
          return t;
        };
        const week = [...new Set((Array.isArray(p.week) ? p.week : []).map((d: unknown) => whole(d, 0, 6)))] as number[];
        check(week.length, "Choose the working days", 400);
        clock = { arrive: at(p.arrive), leave: at(p.leave), week: week.sort(), grace: whole(p.grace || 0, 0, 120) };
        check(minutes(clock.leave) > minutes(clock.arrive), "Leaving comes after arriving", 400);
      }
      const absentMode = p.absentMode ? choice(p.absentMode, ABSENT_RULES) : ABSENT_RULES[p.absentFine ? 1 : 0];
      check(absentMode !== "Share of the salary" || mode === "Monthly salary", "The share of the salary is for monthly salaries only", 400);
      save("contract", {
        title: t.name,
        ref: t.id,
        teacher: t.id,
        mode,
        amount: money(p.amount),
        lateFine: p.lateFine ? money(p.lateFine, 0) : 0,
        absentMode,
        absentFine: absentMode.startsWith("Fixed amount") ? money(p.absentFine) : 0,
        clock,
        allowances: ALLOWANCES.flatMap((title, i) => (p["allowance" + i] ? [{ title, amount: money(p["allowance" + i], 0) }] : [])).filter((a) => a.amount),
        start,
        end,
        body: str(p.body, 1000),
        status: "Active",
      });
      for (const slip of s.rows.filter((r) => r.kind === "payslip" && r.teacher === t.id && r.contract && !SETTLED.includes(r.status)))
        if (contractFor(s.rows, t.id, slip.month!)) refresh(t.id, slip.month!);
      return;
    }
    case "contractEnd": {
      check(admin, "Access denied", 403);
      const c = find(p.id, "contract");
      const end = monthOf(p.end);
      check(end >= c.start!, "The end comes after the start", 400);
      check(
        !s.rows.some((r) => r.kind === "payslip" && r.contract === c.id && r.month! > end),
        "A later month was already calculated from this contract",
        409,
      );
      patch(c, { end });
      return;
    }
    // Extras, deductions and advances.
    case "adjustAdd": {
      const t = person(p.teacher, "teacher"),
        month = monthOf(p.month),
        mode = choice(p.mode, ["Bonus", "Deduction"]);
      openMonth(t.id, month);
      add("adjustment", t.name + " · " + month, "Active", {
        teacher: t.id,
        month,
        mode,
        category: choice(p.category, mode === "Bonus" ? EXTRA_REASONS : CUT_REASONS),
        amount: money(p.amount),
        body: str(p.body, 500, true),
      });
      refresh(t.id, month);
      return;
    }
    case "adjustCancel": {
      const r = find(p.id, "adjustment");
      check(r.status === "Active", "This record is already cancelled", 409);
      openMonth(r.teacher!, r.month!);
      patch(r, { status: "Cancelled" });
      refresh(r.teacher!, r.month!);
      return;
    }
    case "advanceAdd": {
      const t = person(p.teacher, "teacher");
      check(
        !s.rows.some((r) => r.kind === "advance" && r.teacher === t.id && ["Requested", "Approved", "Disbursed"].includes(r.status)),
        "The teacher already has an open advance",
        409,
      );
      const amount = money(p.amount);
      add("advance", t.name, "Requested", {
        teacher: t.id,
        amount,
        parts: whole(p.parts || 1, 1, 24),
        month: monthOf(p.month),
        body: str(p.body, 500, true),
      });
      tellAdmins("Advance to approve · " + t.name, amount + " " + PAY_CURRENCY);
      return;
    }
    case "advanceStatus": {
      const r = find(p.id, "advance");
      const status = choice(p.status, ["Approved", "Rejected", "Disbursed", "Cancelled"]);
      const allowed: Record<string, string[]> = { Requested: ["Approved", "Rejected", "Cancelled"], Approved: ["Disbursed", "Cancelled"] };
      check(allowed[r.status]?.includes(status), "This change is not allowed for the advance's status", 409);
      check(admin || !["Approved", "Rejected"].includes(status), "Access denied", 403);
      patch(r, {
        status,
        ...(status === "Disbursed"
          ? { paidAt: now(), method: choice(p.method || "Cash", [...PAYMENT_METHODS]), reference: str(p.reference, 80) }
          : {}),
      });
      if (status === "Approved" || status === "Rejected") notify(r.author, "Advance · " + status, r.title);
      if (status === "Disbursed") {
        notify(r.teacher!, "Advance paid", r.amount + " " + PAY_CURRENCY);
        for (const slip of s.rows.filter((x) => x.kind === "payslip" && x.teacher === r.teacher && x.contract && !SETTLED.includes(x.status)))
          refresh(r.teacher!, slip.month!);
      }
      return;
    }
    // The fingerprint device's days.
    case "clockImport": {
      check(Array.isArray(p.days) && p.days.length > 0 && p.days.length <= 4000, "This file has no days to save", 400);
      check(Array.isArray(p.badges) && p.badges.length <= 500, "Choose from the list", 400);
      const today = cairoDay();
      const hour = (v: unknown) => {
        if (!v) return;
        check(/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)), "Enter the time", 400);
        return String(v);
      };
      // A device number belongs to one teacher.
      for (const b of p.badges) {
        const t = person(b?.teacher, "teacher"),
          code = str(b.code, 90, true);
        for (const r of s.rows.filter((r) => r.kind === "badge" && r.code === code && r.ref !== t.id)) patch(r, { ref: t.id, title: t.name });
        if (!s.rows.some((r) => r.kind === "badge" && r.code === code)) add("badge", t.name, "Active", { ref: t.id, code });
      }
      const got = new Map<string, Record<string, ClockDay>>(), dates = new Set<string>();
      for (const d of p.days) {
        const t = person(d?.teacher, "teacher"), date = dayValue(d.date);
        check(date <= today && date >= addMonths(today, -12), "Choose today or an earlier date", 400);
        dates.add(date);
        const key = t.id + date.slice(0, 7);
        got.set(key, { ...got.get(key), [date]: { in: hour(d.in), out: hour(d.out), status: choice(d.status, DAY_STATES) } });
      }
      // Someone who did not print on a day others did was absent, if it is
      // one of their working days. A day nobody printed is left to decide.
      const known = new Set(s.rows.filter((r) => r.kind === "badge").map((r) => r.ref!));
      for (const t of known)
        for (const date of dates) {
          const month = date.slice(0, 7), c = contractFor(s.rows, t, month);
          if (date === today || !c?.clock || !isWorkday(date, c.clock.week) || SETTLED.includes(slipOf(t, month)?.status || "")) continue;
          const days = got.get(t + month) || {};
          if (!days[date] && !monthPrints(s.rows, t, month)[date]) got.set(t + month, { ...days, [date]: { status: "Absent" } });
        }
      for (const [key, days] of got) keepDays(key.slice(0, -7), key.slice(-7), days);
      return;
    }
    case "clockSet": {
      const t = person(p.teacher, "teacher"), date = dayValue(p.date);
      check(date <= cairoDay() || p.status !== "Present", "Choose today or an earlier date", 400);
      const old = monthPrints(s.rows, t.id, date.slice(0, 7))[date];
      const hour = (v: unknown) => {
        check(!v || /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)), "Enter the time", 400);
        return v ? String(v) : undefined;
      };
      const status = choice(p.status, DAY_STATES);
      keepDays(t.id, date.slice(0, 7), { [date]: { in: "in" in p ? hour(p.in) : old?.in, out: "out" in p ? hour(p.out) : old?.out, status, note: str(p.note, 300, true), by: u.id } });
      return;
    }
    case "clockHoliday": {
      const date = dayValue(p.date), month = date.slice(0, 7), note = str(p.note, 300, true);
      const staff = s.users.filter((t) => t.role === "teacher" && contractFor(s.rows, t.id, month)?.clock);
      check(staff.length, "No contract follows the fingerprint in this month", 409);
      for (const t of staff) {
        const old = monthPrints(s.rows, t.id, month)[date];
        keepDays(t.id, month, { [date]: { in: old?.in, out: old?.out, status: "Holiday", note, by: u.id } });
      }
      return;
    }
    // The month's payroll: calculate, send, approve, pay.
    case "payrollPrepare": {
      const month = monthOf(p.month);
      check(month <= cairoMonth(Date.now()), "Choose a month that has started", 400);
      const due = s.users.filter((t) => t.role === "teacher" && contractFor(s.rows, t.id, month));
      check(due.length, "No teacher has a contract in this month", 409);
      let made = 0;
      for (const t of due) {
        const old = slipOf(t.id, month);
        // A statement the teacher sent before having a contract is replaced.
        if (old && SETTLED.includes(old.status)) continue;
        prepare(t, month);
        made++;
      }
      check(made, "This month's payroll was already approved", 409);
      return;
    }
    case "payrollSubmit": {
      const month = monthOf(p.month);
      const list = s.rows.filter((r) => r.kind === "payslip" && r.contract && r.month === month && r.status === "Draft");
      check(list.length, "Calculate the month's payroll first", 409);
      for (const r of list) {
        const t = person(r.teacher, "teacher");
        check(
          !s.rows.some(
            (x) =>
              x.kind === "session" && x.teacher === t.id && x.status !== "Cancelled" &&
              Date.parse(x.end || x.start!) > Date.now() && cairoMonth(x.start!) === month,
          ),
          "Some teachers still have classes this month: send the payroll after the last one",
          409,
        );
        const terms = contractFor(s.rows, t.id, month);
        if (terms?.clock) {
          const f = clockFigures(monthPrints(s.rows, t.id, month), terms.clock, month, cairoDay());
          check(!f.ahead, "The month's working days are not over yet", 409);
          check(!f.unrecorded, "Some working days have no fingerprint record: upload the file or decide them first", 409);
        }
        if (countable(month)) prepare(t, month);
        patch(r, { status: "Submitted", response: "" });
      }
      tellAdmins("Payroll to approve · " + month, list.length + " · " + total(list, (r) => r.amount || 0) + " " + PAY_CURRENCY);
      return;
    }
    case "payrollApprove": {
      check(admin, "Access denied", 403);
      const r = find(p.id, "payslip");
      check(r.contract && r.status === "Submitted", "This statement is not waiting for approval", 409);
      // What is approved is what was shown.
      const fresh = countable(r.month!) ? payrollFigures(s, r.teacher!, r.month!) : r;
      check(
        fresh.amount === r.amount && fresh.gross === r.gross && fresh.short === r.short,
        "The figures changed since they were sent: return the statement to be calculated again",
        409,
      );
      patch(r, { status: r.amount ? "Approved" : "Paid", respondedAt: now(), response: "" });
      const advance = r.advance && s.rows.find((x) => x.id === r.advance!.id);
      if (advance && advanceLeft(s.rows, advance) <= 0) patch(advance, { status: "Repaid" });
      notify(r.teacher!, "Pay statement · " + r.month, r.amount + " " + PAY_CURRENCY);
      return;
    }
    case "payrollReturn": {
      check(admin, "Access denied", 403);
      const r = find(p.id, "payslip");
      check(r.contract && r.status === "Submitted", "This statement is not waiting for approval", 409);
      patch(r, { status: "Draft", response: str(p.body, 500, true) });
      for (const a of s.users) if (a.role === "accountant" && a.enabled) notify(a.id, "Pay statement returned · " + r.title, r.response);
      return;
    }
    case "payrollPay": {
      const r = find(p.id, "payslip");
      check(r.contract && ["Approved", "PartiallyPaid", "Deferred"].includes(r.status), "The administration approves the statement first", 409);
      const left = cents(r.amount! - slipPaid(r)),
        amount = money(p.amount);
      check(amount <= left, "The amount is more than what is left to pay", 400);
      const part: PaidPart = {
        at: now(),
        amount,
        method: choice(p.method || "Cash", [...PAYMENT_METHODS]),
        reference: str(p.reference, 80),
        author: u.id,
      };
      const done = amount === left;
      patch(r, { paidParts: [...(r.paidParts || []), part], status: done ? "Paid" : "PartiallyPaid", ...(done ? { paidAt: part.at } : {}) });
      notify(r.teacher!, "Pay statement · " + (done ? "Paid" : "PartiallyPaid"), r.month + " · " + amount + " " + PAY_CURRENCY);
      return;
    }
    case "payrollDefer": {
      const r = find(p.id, "payslip");
      check(r.contract && r.status === "Approved", "Only an approved statement can be deferred", 409);
      patch(r, { status: "Deferred", response: str(p.body, 300, true) });
      return;
    }
  }
  throw new Failure("Access denied", 403);
}
