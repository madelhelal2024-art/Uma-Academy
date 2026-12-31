// Changing the timetable: another teacher, classroom or time for one class,
// or for it and every later class at the same weekly time; or cancelling.
// The administration changes any class, a head those of their department.
// Nothing changes unless every class fits, and everyone concerned is told.
import { cairoDay, check, choice, conflicts, headPrograms, record, roomLabel, str, type Row, type State, type User } from "./domain.ts";
import { familyOf } from "./results.ts";

export const SCOPES = ["This class only", "This class and the later ones"];
const clock = (t: string) => new Date(t).toLocaleString("en-GB", { timeZone: "Africa/Cairo", weekday: "short", hour: "2-digit", minute: "2-digit" });
// The later classes of the same group at the same weekly time.
export const laterOnes = (rows: Row[], r: Row) =>
  rows.filter((x) => x.kind === "session" && !x.archived && x.status === "Scheduled" && x.course === r.course && x.start! >= r.start! && clock(x.start!) === clock(r.start!));

export function classChange(s: State, u: User, p: any): void {
  const first = s.rows.find((x) => x.kind === "session" && x.id === p.id);
  check(first && first.status === "Scheduled", "Record not found", 404);
  const c = s.rows.find((x) => x.kind === "course" && x.id === first.course);
  check(u.role === "admin" || (u.role === "head" && c && headPrograms(s, u.id).has(c.program!)), "Access denied", 403);
  check(Date.parse(first.end!) > Date.now() - 12 * 3600000, "This class is over", 409);
  const rest = choice(p.scope, SCOPES) === SCOPES[1],
    reason = str(p.reason, 300);
  const list = rest ? laterOnes(s.rows, first) : [first];
  const now = new Date().toISOString();
  const usual = new Set(list.map((x) => x.teacher));
  const tell = (title: string, body: string, teachers: (string | undefined)[]) => {
    const learners = s.rows.filter((x) => x.kind === "enrollment" && x.course === first.course && x.status === "Active").map((x) => x.student!);
    for (const id of new Set([...learners, ...learners.flatMap((x) => familyOf(s, x)), ...teachers]))
      if (id && id !== u.id) s.rows.unshift(record("notice", title, "Unread", u.id, { ref: id, body }));
  };
  if (p.cancel === true) {
    check(reason, "Write the reason", 400);
    check(first.start! > now, "This class has already started", 409);
    for (const x of list) Object.assign(x, { status: "Cancelled", updated: now });
    tell("Cancelled · " + first.title, [first.start, list.length > 1 ? list.length + " classes" : "", reason].filter(Boolean).join(" · "), [...usual]);
    return;
  }
  const teacher = p.teacher ? s.users.find((x) => x.id === p.teacher && x.role === "teacher" && x.enabled) : undefined;
  check(!p.teacher || teacher, "Account unavailable", 400);
  const room = p.room ? s.rows.find((x) => x.kind === "room" && x.id === p.room && x.status === "Active") : undefined;
  check(!p.room || room, "Choose a classroom", 400);
  const time = (v: unknown) => {
    const t = Date.parse(String(v));
    check(!Number.isNaN(t), "Choose a date", 400);
    return t;
  };
  const start = p.start ? time(p.start) : Date.parse(first.start!),
    end = p.end ? time(p.end) : Date.parse(first.end!);
  check(end > start && end - start <= 8 * 3600000, "End must follow start", 400);
  const moved = start - Date.parse(first.start!),
    length = end - start,
    retimed = moved !== 0 || length !== Date.parse(first.end!) - Date.parse(first.start!);
  check(!retimed || start > Date.now(), "Choose a time that has not passed", 400);
  const plan = list.map((x) => {
    const at = Date.parse(x.start!) + moved;
    const next: Row = { ...x, start: new Date(at).toISOString(), end: new Date(at + length).toISOString(), room: room?.id || x.room };
    if (teacher && teacher.id !== x.teacher) {
      const own = x.regular || x.teacher;
      next.teacher = teacher.id;
      // For good, the class is simply theirs; for a day, it stays the usual
      // teacher's and is only covered.
      next.regular = rest || own === teacher.id ? undefined : own;
    }
    return next;
  });
  check(plan.some((x, i) => x.start !== list[i].start || x.end !== list[i].end || x.room !== list[i].room || x.teacher !== list[i].teacher), "Nothing was changed", 400);
  // Checked against every other class, as these ones leave their old times.
  const ids = new Set(list.map((x) => x.id));
  const others: State = { ...s, rows: s.rows.filter((x) => !ids.has(x.id)) };
  for (const x of plan) conflicts(others, x, x.id);
  list.forEach((x, i) => Object.assign(x, plan[i], { updated: now }));
  // Who teaches the group from now on reaches its learners.
  if (teacher && rest && c && c.teacher !== teacher.id && !c.team?.includes(teacher.id)) Object.assign(c, { team: [...(c.team || []), teacher.id], updated: now });
  const place = s.rows.find((x) => x.kind === "room" && x.id === first.room);
  tell(
    (retimed ? "Rescheduled · " : "Class change · ") + first.title,
    [first.start, place && roomLabel(place), teacher?.name, list.length > 1 ? list.length + " classes" : "", reason].filter(Boolean).join(" · "),
    [...usual, first.teacher],
  );
}
// The week's days as Cairo dates, from Saturday.
export const weekOf = (day: string) => {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7));
  return Array.from({ length: 7 }, (_, i) => cairoDay(d.getTime() + i * 864e5));
};
