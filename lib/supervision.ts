// How a head of department, or the administration, follows the teachers: for
// each class, whether the teacher came, took the attendance and wrote the
// learners' reports; and which learners need support.
import { cairoDay, came, check, headPrograms, record, type Row, type State, type User } from "./domain.ts";

export type ClassWork = {
  s: Row;
  learners: string[];
  marked: number;
  present: string[];
  reported: string[];
  missing: string[];
  over: boolean;
  check?: Row;
};
// Every class that started in a period, with its work. Reports are expected
// for the learners who came, or for all of them until attendance is taken.
export function classWork(rows: Row[], attendance: Row[], from: string, to: string, now = Date.now()): ClassWork[] {
  const group = <T,>(list: T[], key: (x: T) => string | undefined) => {
    const m = new Map<string, T[]>();
    for (const x of list) {
      const k = key(x);
      if (k) m.get(k)?.push(x) || m.set(k, [x]);
    }
    return m;
  };
  const learners = group(rows.filter((r) => r.kind === "enrollment" && r.status === "Active"), (r) => r.course);
  const marks = group(attendance, (r) => r.ref);
  const checks = new Map(rows.filter((r) => r.kind === "classcheck").map((r) => [r.ref, r]));
  const reports = new Set(rows.filter((r) => r.kind === "progress").map((r) => r.course + "|" + r.student + "|" + r.start));
  return rows
    .filter((r) => r.kind === "session" && !r.archived && r.status !== "Cancelled" && !!r.start && cairoDay(r.start) >= from && cairoDay(r.start) <= to)
    .sort((a, b) => a.start!.localeCompare(b.start!))
    .map((s) => {
      const all = [...new Set((learners.get(s.course!) || []).map((r) => r.student!))],
        taken = marks.get(s.id) || [],
        present = taken.filter(came).map((a) => a.student!),
        due = taken.length ? all.filter((x) => present.includes(x)) : all;
      const has = (x: string) => reports.has(s.course + "|" + x + "|" + cairoDay(s.start!));
      return { s, learners: all, marked: taken.length, present, reported: due.filter(has), missing: due.filter((x) => !has(x)), over: Date.parse(s.end || s.start!) <= now, check: checks.get(s.id) };
    });
}
// One line for each teacher, over the classes that ended.
export function teacherWork(list: ClassWork[]) {
  const by = new Map<string, { teacher: string; classes: number; attendance: number; expected: number; reports: number; late: number; absent: number }>();
  for (const x of list) {
    if (!x.over || !x.s.teacher) continue;
    const t = by.get(x.s.teacher) || { teacher: x.s.teacher, classes: 0, attendance: 0, expected: 0, reports: 0, late: 0, absent: 0 };
    t.classes++;
    if (x.marked || !x.learners.length) t.attendance++;
    t.expected += x.reported.length + x.missing.length;
    t.reports += x.reported.length;
    if (x.check?.status === "Late") t.late++;
    if (x.check?.status === "Absent") t.absent++;
    by.set(x.s.teacher, t);
  }
  return [...by.values()];
}
export const SUPPORT_MARK = 60;
export type Support = { student: string; course: string; average?: number; reasons: string[]; last: string };
// Learners whose last three marks average under 60, whose behaviour in class
// needs improvement, or who have an open behaviour case.
export function needSupport(rows: Row[]): Support[] {
  const people = new Map<string, Row[]>();
  for (const r of rows)
    if (r.kind === "progress" || (r.kind === "behavior" && r.status !== "Closed")) {
      const k = r.course + "|" + r.student;
      people.get(k)?.push(r) || people.set(k, [r]);
    }
  return [...people.values()]
    .map((list) => {
      const notes = list.filter((r) => r.kind === "progress").sort((a, b) => b.start!.localeCompare(a.start!) || b.created.localeCompare(a.created));
      const marks = notes.filter((r) => r.score != null).slice(0, 3).map((r) => r.score!);
      const average = marks.length ? Math.round((marks.reduce((n, x) => n + x, 0) * 10) / marks.length) / 10 : undefined;
      const reasons = [
        ...(average !== undefined && average < SUPPORT_MARK ? ["Low marks"] : []),
        ...(notes[0]?.manner === "Needs improvement" ? ["Behaviour in class"] : []),
        ...(list.some((r) => r.kind === "behavior") ? ["Open behaviour case"] : []),
      ];
      return { student: list[0].student!, course: list[0].course!, average, reasons, last: list.map((r) => r.start!).sort().at(-1)! };
    })
    .filter((x) => x.reasons.length)
    .sort((a, b) => b.reasons.length - a.reasons.length || (a.average ?? 100) - (b.average ?? 100));
}

export const supervisionActions = ["remindReports"];
export function supervisionOperate(s: State, u: User, p: any): void {
  const r = s.rows.find((x) => x.kind === "session" && x.id === p.id && x.status !== "Cancelled");
  check(r, "Record not found", 404);
  const c = s.rows.find((x) => x.kind === "course" && x.id === r.course);
  check(u.role === "admin" || (u.role === "head" && c && headPrograms(s, u.id).has(c.program!)), "Access denied", 403);
  check(r.teacher, "No teacher assigned", 409);
  const day = cairoDay(r.start!),
    [work] = classWork(s.rows.filter((x) => x.kind !== "session" || x.id === r.id), s.rows.filter((x) => x.kind === "attendance" && x.ref === r.id), day, day);
  check(work.over, "The class has not ended yet", 409);
  check(work.missing.length, "All the reports are written", 409);
  const title = "Reports missing · " + r.title;
  check(
    !s.rows.some((x) => x.kind === "notice" && x.ref === r.teacher && x.title === title && x.body === r.start && Date.parse(x.created) > Date.now() - 10 * 60000),
    "A reminder was sent less than ten minutes ago",
    409,
  );
  s.rows.unshift(record("notice", title, "Unread", u.id, { ref: r.teacher, body: r.start }));
}
