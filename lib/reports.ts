// The administration's reports for a period: an overview, money, learners,
// teachers and courses, all from the platform's own records. Amounts stay in
// their own currency (never added across currencies).
import { check, cairoMonth, type Row, type State, type User } from "./domain.ts";

export type Money = Record<string, number>;
const add = (m: Money, c: string, n: number) => ((m[c] = Math.round(((m[c] || 0) + n) * 100) / 100), m);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const avg = (list: number[]) => (list.length ? Math.round(list.reduce((n, x) => n + x, 0) / list.length) : null);

export function reports(s: State, u: User, p: { from?: string; to?: string }) {
  check(u?.enabled && u.role === "admin", "Access denied", 403);
  const now = Date.now();
  const to = p.to && Number.isFinite(Date.parse(p.to)) ? Date.parse(p.to) + 864e5 - 1 : now;
  const from = p.from && Number.isFinite(Date.parse(p.from)) ? Date.parse(p.from) : to - 30 * 864e5;
  check(from <= to && to - from <= 3 * 366 * 864e5, "Choose a period of up to three years", 400);
  const inside = (iso?: string) => !!iso && Date.parse(iso) >= from && Date.parse(iso) <= to;
  const byKind = (k: string) => s.rows.filter((r) => r.kind === k);
  const users = new Map(s.users.map((x) => [x.id, x]));
  const profiles = new Map(byKind("profile").map((r) => [r.ref!, r]));
  const courses = byKind("course");
  const courseOf = new Map(courses.map((c) => [c.id, c]));
  const sessions = byKind("session").filter((r) => r.status !== "Cancelled");
  const attendance = byKind("attendance");
  const submissions = byKind("submission");
  const enrollments = byKind("enrollment");
  const students = s.users.filter((x) => x.role === "student");
  const teachers = s.users.filter((x) => x.role === "teacher");

  // Money received: confirmed payments and approved store orders.
  const paid = s.rows.filter(
    (r) => ((r.kind === "payment" && r.status === "Confirmed") || (r.kind === "order" && r.status === "Approved")) && (r.amount || 0) > 0,
  );
  const paidIn = paid.filter((r) => inside(r.updated || r.created));
  const revenue: Money = {},
    byMethod: Record<string, Money> = {},
    bySource: Record<string, Money> = {},
    byCountry: Record<string, Money> = {};
  for (const r of paidIn) {
    const c = r.currency || "USD";
    add(revenue, c, r.amount!);
    add((byMethod[r.method || (r.kind === "order" ? "Online checkout" : "Other")] ||= {}), c, r.amount!);
    add((bySource[r.kind === "order" ? "Store" : "Recorded payments"] ||= {}), c, r.amount!);
    const country = profiles.get(r.student!)?.country || "Not set";
    add((byCountry[country] ||= {}), c, r.amount!);
  }
  const refunds: Money = {};
  for (const r of s.rows)
    if (r.kind === "payment" && r.status === "Refunded" && inside(r.updated)) add(refunds, r.currency || "USD", r.amount || 0);
  const pending: Money = {};
  for (const r of s.rows) if (r.kind === "payment" && r.status === "Pending") add(pending, r.currency || "USD", r.amount || 0);
  // Twelve months of income, by currency.
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(to);
    d.setUTCDate(15);
    d.setUTCMonth(d.getUTCMonth() - i);
    months.push(cairoMonth(d.toISOString()));
  }
  const monthly = months.map((m) => {
    const money: Money = {};
    for (const r of paid) if (cairoMonth(r.updated || r.created) === m) add(money, r.currency || "USD", r.amount!);
    const joined = new Set(enrollments.filter((e) => cairoMonth(e.created) === m).map((e) => e.student)).size;
    return { month: m, money, joined };
  });
  const teacherPay: Money = {};
  for (const r of byKind("payslip")) if (r.status !== "Draft" && inside(r.updated || r.created)) add(teacherPay, "EGP", r.amount || 0);

  // Learners.
  const studying = new Set<string>();
  for (const r of s.rows)
    if (
      (r.kind === "enrollment" && r.status === "Active") ||
      (r.kind === "subscription" && r.status === "Active" && (!r.end || Date.parse(r.end) > now))
    )
      studying.add(r.student!);
  const firstEnrol = new Map<string, number>();
  for (const e of enrollments) {
    const t = Date.parse(e.created);
    if (!firstEnrol.has(e.student!) || t < firstEnrol.get(e.student!)!) firstEnrol.set(e.student!, t);
  }
  const newLearners = students.filter((x) => {
    const t = firstEnrol.get(x.id);
    return t != null && t >= from && t <= to;
  }).length;
  const presentOf = (student: string) => {
    const a = attendance.filter((x) => x.student === student && inside(x.created));
    return { marked: a.length, present: a.filter((x) => x.status === "Present").length };
  };
  const scoreOf = (student: string) =>
    avg(submissions.filter((x) => x.student === student && x.score != null && inside(x.created)).map((x) => x.score!));
  const lastSeen = (id: string) => byKind("presence").find((r) => r.ref === id)?.visits?.[0] || "";
  const countries: Record<string, number> = {};
  for (const x of students) {
    const c = profiles.get(x.id)?.country || "Not set";
    countries[c] = (countries[c] || 0) + 1;
  }
  const learnerRows = students.map((x) => {
    const a = presentOf(x.id);
    const score = scoreOf(x.id);
    const seen = lastSeen(x.id);
    const quiet = !seen || Date.parse(seen) < now - 14 * 864e5;
    return {
      id: x.id,
      name: x.name,
      country: profiles.get(x.id)?.country || "",
      active: x.enabled && studying.has(x.id),
      courses: enrollments.filter((e) => e.student === x.id && e.status === "Active").length,
      attendance: a.marked ? pct(a.present, a.marked) : null,
      score,
      lastSeen: seen,
      // Needs attention: studying, but absent often, low marks, or not seen for two weeks.
      risk:
        studying.has(x.id) &&
        ((a.marked >= 3 && pct(a.present, a.marked) < 60) || (score != null && score < 50) || quiet),
    };
  });

  // Teachers.
  const teacherRows = teachers.map((t) => {
    const own = courses.filter((c) => c.teacher === t.id || c.team?.includes(t.id));
    const ids = new Set(own.map((c) => c.id));
    const classes = sessions.filter((x) => x.teacher === t.id && inside(x.start) && Date.parse(x.start!) < now);
    const minutes = classes.reduce((n, x) => {
      const st = Date.parse(x.start!),
        en = x.end ? Date.parse(x.end) : st + 36e5;
      return n + Math.max(0, (en - st) / 6e4);
    }, 0);
    const marks = attendance.filter((a) => classes.some((c) => c.id === a.ref));
    const learners = new Set(enrollments.filter((e) => e.status === "Active" && ids.has(e.course!)).map((e) => e.student));
    const reviews = byKind("review").filter((r) => ids.has(r.course!) && r.rating && r.status !== "Rejected");
    const pay = byKind("payslip").filter((r) => r.teacher === t.id && r.status !== "Draft" && inside(r.updated || r.created));
    return {
      id: t.id,
      name: t.name,
      courses: own.length,
      learners: learners.size,
      classes: classes.length,
      hours: Math.round((minutes / 60) * 10) / 10,
      attendance: marks.length ? pct(marks.filter((a) => a.status === "Present").length, marks.length) : null,
      score: avg(submissions.filter((x) => ids.has(x.course!) && x.score != null && inside(x.created)).map((x) => x.score!)),
      rating: reviews.length ? Math.round((reviews.reduce((n, r) => n + (r.rating || 0), 0) / reviews.length) * 10) / 10 : null,
      pay: pay.reduce((n, r) => n + (r.amount || 0), 0),
    };
  });

  // Courses.
  const lessons = byKind("lesson");
  const done = byKind("lessondone");
  const courseRows = courses.map((c) => {
    const learners = enrollments.filter((e) => e.course === c.id && e.status === "Active").map((e) => e.student!);
    const own = lessons.filter((l) => l.course === c.id && l.status !== "Draft").map((l) => l.id);
    const progress = own.length
      ? avg(learners.map((st) => pct(done.filter((d) => d.student === st && own.includes(d.ref!)).length, own.length)))
      : null;
    const finished = own.length ? learners.filter((st) => done.filter((d) => d.student === st && own.includes(d.ref!)).length >= own.length).length : 0;
    const reviews = byKind("review").filter((r) => r.course === c.id && r.rating && r.status !== "Rejected");
    const money: Money = {};
    for (const r of paidIn) if (r.course === c.id || r.items?.includes(c.id)) add(money, r.currency || "USD", r.amount!);
    return {
      id: c.id,
      title: c.title,
      status: c.status,
      type: sessions.some((x) => x.course === c.id) ? "In person" : "Recorded",
      teacher: users.get(c.teacher || "")?.name || "",
      learners: learners.length,
      newLearners: enrollments.filter((e) => e.course === c.id && inside(e.created)).length,
      progress,
      completed: finished,
      score: avg(submissions.filter((x) => x.course === c.id && x.score != null).map((x) => x.score!)),
      rating: reviews.length ? Math.round((reviews.reduce((n, r) => n + (r.rating || 0), 0) / reviews.length) * 10) / 10 : null,
      revenue: money,
    };
  });

  const held = sessions.filter((x) => inside(x.start) && Date.parse(x.start!) < now);
  const marksIn = attendance.filter((a) => inside(a.created));
  return {
    from: new Date(from).toISOString().slice(0, 10),
    to: new Date(to).toISOString().slice(0, 10),
    overview: {
      revenue,
      refunds,
      pending,
      learners: students.length,
      active: learnerRows.filter((x) => x.active).length,
      newLearners,
      atRisk: learnerRows.filter((x) => x.risk).length,
      teachers: teachers.filter((t) => t.enabled).length,
      courses: courses.filter((c) => c.status === "Published").length,
      classes: held.length,
      attendance: marksIn.length ? pct(marksIn.filter((a) => a.status === "Present").length, marksIn.length) : null,
      attempts: submissions.filter((x) => inside(x.created)).length,
      score: avg(submissions.filter((x) => x.score != null && inside(x.created)).map((x) => x.score!)),
    },
    financial: { revenue, refunds, pending, byMethod, bySource, byCountry, monthly, teacherPay },
    learners: { countries, rows: learnerRows },
    teachers: teacherRows,
    courses: courseRows,
  };
}
export type Reports = ReturnType<typeof reports>;
