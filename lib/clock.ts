// The fingerprint device. Its exported file becomes days: who, which day,
// the first and the last print. A month of one teacher is one record (kind
// "clock"), with its days; a teacher on a monthly salary with set hours is
// paid by it (see clockFigures).
export const DAY_STATES = ["Present", "Absent", "Permission", "On leave", "Holiday"];
export type ClockDay = { in?: string; out?: string; status: string; note?: string; by?: string };
export type ClockTerms = { arrive: string; leave: string; week: number[]; grace: number };
export type Print = { who: string; name: string; date: string; in?: string; out?: string; status: string };

const digits = (t: string) => t.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0));
// ── Which column is which ─────────────────────────────────────────────────
export const COLUMNS = ["who", "name", "date", "time", "in", "out", "status"] as const;
export type Columns = Partial<Record<(typeof COLUMNS)[number], number>>;
const NAMES: Record<(typeof COLUMNS)[number], RegExp> = {
  who: /^(teacher_id|(ac|en|emp|user|person|employee|staff|badge|enroll)[\s_.-]*(no|id|number|code|#)?\.?|no\.?|id|code|رقم|كود|معر[ّ]?ف المعلم|رقم (الموظف|المستخدم|البصمة|المعلم)|كود الموظف)$/i,
  name: /^((full|first|user|employee|teacher|person)[\s_]*name|name|الاسم|اسم (الموظف|المعلم|المستخدم))$/i,
  date: /^(attendance_date|date|day|date[\s/_-]*time|(check|punch|att)[\s_-]*time|timestamp|التاريخ|اليوم|التاريخ والوقت|وقت البصمة)$/i,
  time: /^(time|الوقت|الساعة)$/i,
  in: /^(fingerprint_in|(clock|check|time|on|sign|punch|first)[\s_-]*(in|duty)|in|arrival|(بصمة |وقت )?(الحضور|الدخول)|حضور|دخول)$/i,
  out: /^(fingerprint_out|(clock|check|time|off|sign|punch|last)[\s_-]*(out|duty)|out|departure|(بصمة |وقت )?(ال[إا]نصراف|الخروج)|[إا]نصراف|خروج)$/i,
  status: /^(attendance_status|الحالة)$/i,
};
export function guessColumns(rows: string[][]): { head: number; columns: Columns } {
  let best = { head: 0, columns: {} as Columns };
  rows.slice(0, 15).forEach((r, i) => {
    const columns: Columns = {};
    for (const k of COLUMNS) {
      const at = r.findIndex((c, n) => NAMES[k].test((c || "").trim()) && !Object.values(columns).includes(n));
      if (at >= 0) columns[k] = at;
    }
    if (Object.keys(columns).length > Object.keys(best.columns).length) best = { head: i, columns };
  });
  return best;
}
// ── Dates and times as devices write them ─────────────────────────────────
const two = (n: number | string) => String(n).padStart(2, "0");
export function timeOf(v: string): string | undefined {
  const m = /(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|ص|م)?/i.exec(digits(v));
  if (!m) return;
  let h = Number(m[1]);
  const half = m[3]?.toLowerCase();
  if ((half === "pm" || half === "م") && h < 12) h += 12;
  if ((half === "am" || half === "ص") && h === 12) h = 0;
  return h < 24 && Number(m[2]) < 60 ? two(h) + ":" + m[2] : undefined;
}
// Day and month swap places between devices: a number over 12 in any of the
// file's dates tells which is which; without one, the day comes first.
export function dateReader(values: string[]) {
  const parts = (v: string) => /(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})/.exec(digits(v))?.slice(1).map(Number);
  const monthFirst = values.some((v) => { const p = parts(v); return p && p[0] <= 12 && p[1] > 12 && p[0] < 100; });
  return (v: string): string | undefined => {
    const p = parts(v);
    if (!p) return;
    let [y, m, d] = p[0] > 31 ? p : monthFirst ? [p[2], p[0], p[1]] : [p[2], p[1], p[0]];
    if (y < 100) y += 2000;
    const day = y + "-" + two(m) + "-" + two(d);
    return y >= 2020 && y < 2100 && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day ? day : undefined;
  };
}
const STATES: Record<string, string> = { "حاضر": "Present", "متأخر": "Present", "غائب": "Absent", "بإذن": "Permission", "مأذون": "Permission", "إجازة": "On leave", present: "Present", late: "Present", absent: "Absent", leave: "On leave" };
// The file's days: many prints in a day become the first and the last.
export function readPrints(rows: string[][], head: number, c: Columns): { prints: Print[]; unread: number } {
  const body = rows.slice(head + 1);
  const at = (r: string[], k: keyof Columns) => (c[k] === undefined ? "" : r[c[k]!] || "");
  const date = dateReader(body.map((r) => at(r, "date")));
  const days = new Map<string, { who: string; name: string; date: string; times: string[]; status?: string }>();
  let unread = 0;
  for (const r of body) {
    const who = digits(at(r, "who")).trim() || at(r, "name").trim(),
      day = date(at(r, "date"));
    if (!who || !day) {
      unread++;
      continue;
    }
    const x = days.get(who + day) || { who, name: at(r, "name").trim(), date: day, times: [] };
    // A date column may hold the time too ("2026-12-01 08:02").
    const lone = c.time !== undefined ? at(r, "time") : c.in === undefined && c.out === undefined ? at(r, "date").replace(/^\S+/, "") : "";
    for (const v of [lone, at(r, "in"), at(r, "out")]) {
      const t = timeOf(v);
      if (t) x.times.push(t);
    }
    // A single print in the "out" column is a departure, not an arrival.
    if (c.out !== undefined && !timeOf(at(r, "in")) && timeOf(at(r, "out"))) x.times.push("out");
    x.status = STATES[at(r, "status").trim().toLowerCase()] || x.status;
    days.set(who + day, x);
  }
  const prints = [...days.values()].map(({ times, status, ...x }) => {
    const t = times.filter((v) => v !== "out").sort();
    const onlyOut = times.includes("out") && t.length === 1;
    // Two prints within ten minutes are one, repeated.
    const last = t.length > 1 && minutes(t.at(-1)!) - minutes(t[0]) > 10 ? t.at(-1) : undefined;
    return { ...x, in: onlyOut ? undefined : t[0], out: onlyOut ? t[0] : last, status: t.length ? (status === "Permission" || status === "On leave" ? status : "Present") : status || "Absent" };
  });
  return { prints: prints.sort((a, b) => a.date.localeCompare(b.date)), unread };
}
// ── A month against the contract's hours ──────────────────────────────────
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export function monthDays(month: string) {
  const n = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => month + "-" + two(i + 1));
}
export const isWorkday = (day: string, week: number[]) => week.includes(new Date(day + "T12:00:00Z").getUTCDay());
export function dayFigures(d: ClockDay | undefined, t: ClockTerms) {
  const length = minutes(t.leave) - minutes(t.arrive);
  if (d?.status !== "Present") return { late: 0, early: 0, missed: d?.status === "Absent" ? length : 0 };
  const over = (n: number) => (n > t.grace ? Math.min(n, length) : 0);
  const late = d.in ? over(minutes(d.in) - minutes(t.arrive)) : 0,
    early = d.out ? over(minutes(t.leave) - minutes(d.out)) : 0;
  return { late, early, missed: Math.min(length, late + early) };
}
export function clockFigures(days: Record<string, ClockDay>, t: ClockTerms, month: string, today: string) {
  const work = monthDays(month).filter((d) => isWorkday(d, t.week));
  const f = { days: work.length, total: work.length * (minutes(t.leave) - minutes(t.arrive)), present: 0, absent: 0, excused: 0, late: 0, early: 0, unrecorded: 0, ahead: 0, absentMinutes: 0 };
  for (const day of work) {
    const d = days[day];
    if (!d) {
      if (day <= today) f.unrecorded++;
      else f.ahead++;
      continue;
    }
    const x = dayFigures(d, t);
    if (d.status === "Present") f.present++;
    else if (d.status === "Absent") {
      f.absent++;
      f.absentMinutes += x.missed;
    } else f.excused++;
    f.late += x.late;
    f.early += x.early;
  }
  return f;
}
