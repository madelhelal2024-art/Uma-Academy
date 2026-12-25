"use client";
// The class schedule as a week calendar: days across, hours down, each class
// in its hour with its teacher, so the free hours show at a glance.
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import type { Row } from "../lib/domain";
import { activeLocale, tx } from "./i18n";
import { roomText } from "./Rooms";

type Person = { id: string; name: string; role: string };
const DAY = 864e5;
const COLORS = ["#104f3b", "#1f7a3d", "#2563eb", "#7c3aed", "#c48a1c", "#0f766e", "#be185d", "#475569"];

// Saturday starts the week (Egypt and most learners' week).
function weekStart(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 1) % 7));
  return x;
}

export default function WeekCalendar({ rows, users, open, showTeacherFilter = true }: { rows: Row[]; users: Person[]; open?: (r: Row) => void; showTeacherFilter?: boolean }) {
  const [start, setStart] = useState(() => weekStart(new Date()));
  const [teacher, setTeacher] = useState("");
  const [from, setFrom] = useState(8);
  const [to, setTo] = useState(23);
  const locale = activeLocale().startsWith("ar") ? "ar-EG" : "en-GB";
  const course = (id?: string) => rows.find((r) => r.id === id);
  const teacherOf = (s: Row) => s.teacher || course(s.course)?.teacher || "";
  const name = (id: string) => users.find((u) => u.id === id)?.name || tx("No teacher assigned");
  const sessions = useMemo(() => rows.filter((r) => r.kind === "session" && !r.archived && r.start && r.end), [rows]);
  const teachers = useMemo(() => [...new Set(sessions.map(teacherOf))].sort((a, b) => name(a).localeCompare(name(b))), [sessions]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = (t: string) => COLORS[Math.max(0, teachers.indexOf(t)) % COLORS.length];
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * DAY));
  const end = new Date(start.getTime() + 7 * DAY);
  const week = sessions.filter((s) => {
    const t = Date.parse(s.start!);
    return t >= start.getTime() && t < end.getTime() && (!teacher || teacherOf(s) === teacher);
  });
  const hours = Array.from({ length: Math.max(1, to - from) }, (_, i) => from + i);
  const HOUR = 84;
  const today = new Date().toDateString();
  const fmtHour = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(locale, { hour: "numeric" });
  const busyHours = week.reduce((n, s) => n + (Date.parse(s.end!) - Date.parse(s.start!)) / 36e5, 0);
  return (
    <section className="panel stack wk">
      <div className="row between wk-head">
        <h2 className="row">
          <CalendarDays /> {tx("Week calendar")}
        </h2>
        <div className="row wk-nav">
          <button type="button" aria-label={tx("Previous week")} onClick={() => setStart(new Date(start.getTime() - 7 * DAY))}>
            <ChevronRight className="flip-ltr" />
          </button>
          <button type="button" onClick={() => setStart(weekStart(new Date()))}>{tx("This week")}</button>
          <button type="button" aria-label={tx("Next week")} onClick={() => setStart(new Date(start.getTime() + 7 * DAY))}>
            <ChevronLeft className="flip-ltr" />
          </button>
          <b>
            {days[0].toLocaleDateString(locale, { day: "numeric", month: "short" })} – {days[6].toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}
          </b>
        </div>
        <div className="row">
          {showTeacherFilter && <label className="row">
            {tx("Teacher")}
            <select value={teacher} onChange={(e) => setTeacher(e.target.value)}>
              <option value="">{tx("All teachers")}</option>
              {teachers.map((t) => (
                <option key={t} value={t}>{name(t)}</option>
              ))}
            </select>
          </label>}
          <label className="row">
            {tx("Hours")}
            <select value={from} onChange={(e) => setFrom(+e.target.value)} aria-label={tx("From")}>
              {Array.from({ length: 24 }, (_, h) => h).filter((h) => h < to).map((h) => <option key={h} value={h}>{fmtHour(h)}</option>)}
            </select>
            <select value={to} onChange={(e) => setTo(+e.target.value)} aria-label={tx("To")}>
              {Array.from({ length: 24 }, (_, h) => h + 1).filter((h) => h > from).map((h) => <option key={h} value={h}>{h === 24 ? "24:00" : fmtHour(h)}</option>)}
            </select>
          </label>
        </div>
      </div>
      <p className="muted">
        {week.length} {tx("classes this week")} · {Math.round(busyHours * 10) / 10} {tx("hours")} · {tx("empty squares are free time")}
      </p>
      <div className="wk-scroll" tabIndex={0} role="region" aria-label={tx("Class schedule")}>
        <div className="wk-grid" style={{ gridTemplateColumns: "64px repeat(7, minmax(128px, 1fr))" }}>
          <div className="wk-corner" />
          {days.map((d) => (
            <div key={d.toISOString()} className={"wk-day" + (d.toDateString() === today ? " today" : "")}>
              <b>{d.toLocaleDateString(locale, { weekday: "long" })}</b>
              <small>{d.toLocaleDateString(locale, { day: "numeric", month: "short" })}</small>
            </div>
          ))}
          <div className="wk-hours">
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR }}>{fmtHour(h)}</div>
            ))}
          </div>
          {days.map((d) => {
            const dayStart = d.getTime();
            const mine = week.filter((s) => new Date(s.start!).toDateString() === d.toDateString());
            return (
              <div key={dayStart} className={"wk-col" + (d.toDateString() === today ? " today" : "")} style={{ height: hours.length * HOUR }}>
                {hours.map((h) => (
                  <div key={h} className="wk-slot" style={{ height: HOUR }} />
                ))}
                {mine.map((s) => {
                  const a = new Date(s.start!), b = new Date(s.end!);
                  const top = ((a.getTime() - dayStart) / 36e5 - from) * HOUR;
                  const h = Math.max(44, ((b.getTime() - a.getTime()) / 36e5) * HOUR - 3);
                  if (top + h <= 0 || top >= hours.length * HOUR) return null;
                  // Classes at the same time share the hour side by side.
                  const same = mine.filter((x) => Date.parse(x.start!) < b.getTime() && Date.parse(x.end!) > a.getTime());
                  const i = same.indexOf(s);
                  const t = teacherOf(s);
                  const time = a.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) + " – " + b.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
                  return (
                    <button
                      type="button"
                      key={s.id}
                      className={"wk-ev" + (Date.parse(s.start!) <= Date.now() && Date.parse(s.end!) > Date.now() ? " live" : "")}
                      onClick={() => open?.(s)}
                      title={(course(s.course)?.title || s.title) + "\n" + name(t) + "\n" + time}
                      style={{ top: Math.max(0, top), height: h, insetInlineStart: (i * 100) / same.length + "%", width: 100 / same.length + "%", ["--c" as any]: color(t) }}
                    >
                      <b dir="auto">{name(t)}</b>
                      <span dir="auto">{s.title || course(s.course)?.title}</span>
                      <small>{time}</small>
                      {s.room && <em>{roomText(rows, s.room)}</em>}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      {teachers.length > 1 && (
        <div className="row wk-legend">
          {teachers.map((t) => (
            <span key={t} className="row"><i style={{ background: color(t) }} /> {name(t)}</span>
          ))}
        </div>
      )}
    </section>
  );
}
