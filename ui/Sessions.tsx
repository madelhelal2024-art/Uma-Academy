"use client";
// Classes: counts, a six-month chart, attendance and each class's classroom.
import { useState } from "react";
import {
  Presentation,
  Radio,
  CalendarClock,
  CheckCircle2,
  Users,
  UserRound,
} from "lucide-react";
import { tx } from "./i18n";
import type { Row } from "../lib/domain";
import { RoomTag } from "./Rooms";

type Person = { id: string; name: string; role: string };
const when = (v?: string) =>
  v
    ? new Date(v).toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
const minutes = (r: Row) =>
  Math.round((Date.parse(r.end!) - Date.parse(r.start!)) / 60000);

export function LiveSessions({
  rows,
  attendance,
  users = [],
  me,
}: {
  rows: Row[];
  attendance: Row[];
  users?: Person[];
  me: Person;
}) {
  const courses = rows.filter((r) => r.kind === "course");
  const sessions = rows
    .filter((r) => r.kind === "session" && !r.archived)
    .sort((a, b) => b.start!.localeCompare(a.start!));
  const [course, setCourse] = useState("");
  const [status, setStatus] = useState("");
  const now = Date.now();
  const live = (r: Row) =>
    r.status === "Scheduled" &&
    Date.parse(r.start!) <= now &&
    Date.parse(r.end!) > now;
  const list = sessions.filter(
    (r) =>
      (!course || r.course === course) &&
      (!status || (status === "Running" ? live(r) : r.status === status)),
  );
  const present = attendance.filter((a) => a.status === "Present").length;
  const rate = attendance.length
    ? Math.round((present * 100) / attendance.length)
    : 0;
  // Classes in each of the last six months.
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - 5 + i);
    return d.toISOString().slice(0, 7);
  });
  const counts = months.map(
    (m) => sessions.filter((r) => r.start!.startsWith(m)).length,
  );
  const top = Math.max(1, ...counts);
  return (
    <div className="stack course-admin live-sessions">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("In-person teaching")}</small>
          <h2>{tx("Class management")}</h2>
          <p>{tx("Classes, classrooms and attendance in one place.")}</p>
        </div>
      </section>
      <div className="kpi-row">
        {(
          [
            ["Total sessions", sessions.length, Presentation, ""],
            ["Running now", sessions.filter(live).length, Radio, "red"],
            [
              "Next 7 days",
              sessions.filter(
                (r) =>
                  r.status === "Scheduled" &&
                  Date.parse(r.start!) > now &&
                  Date.parse(r.start!) < now + 7 * 864e5,
              ).length,
              CalendarClock,
              "amber",
            ],
            [
              "Completed",
              sessions.filter((r) => r.status === "Completed").length,
              CheckCircle2,
              "green",
            ],
            [
              "Attendance rate",
              attendance.length ? rate + "%" : "—",
              CheckCircle2,
              "teal",
            ],
          ] as [string, string | number, any, string][]
        ).map(([label, value, Icon, tone]) => (
          <div className={"kpi " + tone} key={label}>
            <small>
              <Icon /> {tx(label)}
            </small>
            <b>{value}</b>
          </div>
        ))}
      </div>
      {me.role === "admin" && (
        <ByTeacher
          rows={rows}
          sessions={sessions}
          attendance={attendance}
          users={users}
        />
      )}
      <section className="panel stack">
        <h3>{tx("Sessions over the last six months")}</h3>
        <div
          className="month-bars"
          role="img"
          aria-label={tx("Sessions per month")}
        >
          {months.map((m, i) => (
            <div key={m}>
              <span style={{ height: (counts[i] * 100) / top + "%" }} />
              <b>{counts[i]}</b>
              <small>{m}</small>
            </div>
          ))}
        </div>
      </section>
      <div className="panel row toolbar-filters">
        <select
          aria-label={tx("Course")}
          value={course}
          onChange={(e) => setCourse(e.target.value)}
        >
          <option value="">{tx("All courses")}</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          aria-label={tx("Status")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{tx("All statuses")}</option>
          {["Running", "Scheduled", "Completed", "Cancelled"].map((x) => (
            <option key={x} value={x}>
              {tx(x === "Running" ? "Running now" : x)}
            </option>
          ))}
        </select>
      </div>
      <section className="panel stack">
        {!list.length ? (
          <p className="empty">{tx("No sessions match these filters.")}</p>
        ) : (
          <div className="table-scroll">
            <table className="attempts sessions-table">
              <thead>
                <tr>
                  <th>{tx("Title")}</th>
                  <th>{tx("Course")}</th>
                  <th>{tx("Classroom")}</th>
                  <th>{tx("Date and time")}</th>
                  <th>{tx("Duration")}</th>
                  <th>{tx("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {list.slice(0, 200).map((r) => (
                  <tr key={r.id}>
                    <td dir="auto">{r.title}</td>
                    <td dir="auto">
                      {courses.find((c) => c.id === r.course)?.title}
                    </td>
                    <td><RoomTag rows={rows} id={r.room} /></td>
                    <td>{when(r.start)}</td>
                    <td>
                      {minutes(r)} {tx("min")}
                    </td>
                    <td>
                      <span className={"tag " + (live(r) ? "Live" : r.status)}>
                        {tx(live(r) ? "Running now" : r.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// For the administration: each teacher, then their groups with the number
// of learners and classes in each.
function ByTeacher({
  rows,
  sessions,
  attendance,
  users,
}: {
  rows: Row[];
  sessions: Row[];
  attendance: Row[];
  users: Person[];
}) {
  const now = Date.now();
  const course = (id?: string) => rows.find((r) => r.id === id);
  const teacherOf = (s: Row) => s.teacher || course(s.course)?.teacher || "";
  const groups = new Map<string, Map<string, Row[]>>();
  for (const s of sessions) {
    const t = teacherOf(s);
    if (!groups.has(t)) groups.set(t, new Map());
    const g = groups.get(t)!;
    g.set(s.course!, [...(g.get(s.course!) || []), s]);
  }
  const name = (id: string) =>
    users.find((u) => u.id === id)?.name || tx("No teacher assigned");
  const learners = (c: string) =>
    rows.filter(
      (e) => e.kind === "enrollment" && e.course === c && e.status === "Active",
    ).length;
  const teachers = [...groups.keys()].sort((a, b) =>
    name(a).localeCompare(name(b)),
  );
  if (!teachers.length) return null;
  return (
    <section className="panel stack by-teacher">
      <h3>
        <UserRound /> {tx("By teacher")}
      </h3>
      {teachers.map((t) => {
        const own = groups.get(t)!;
        const list = [...own.values()].flat();
        const ids = new Set(list.map((s) => s.id));
        const marks = attendance.filter((a) => ids.has(a.ref!));
        const present = marks.filter((a) => a.status === "Present").length;
        const done = list.filter(
          (s) => s.status === "Completed" || (s.status !== "Cancelled" && Date.parse(s.end!) <= now),
        ).length;
        // Each learner once, even when they are in several of the groups.
        const people = new Set(
          rows
            .filter(
              (e) =>
                e.kind === "enrollment" &&
                own.has(e.course!) &&
                e.status === "Active",
            )
            .map((e) => e.student),
        ).size;
        return (
          <div className="teacher-block stack" key={t || "none"}>
            <div className="row between">
              <h4 dir="auto">{name(t)}</h4>
              <div className="row">
                <span className="tag">
                  {own.size} {tx("groups")}
                </span>
                <span className="tag">
                  <Users /> {people}
                </span>
                <span className="tag">
                  {done} / {list.length} {tx("classes done")}
                </span>
                <span className="tag">
                  {tx("Attendance rate")}:{" "}
                  {marks.length
                    ? Math.round((present * 100) / marks.length) + "%"
                    : "—"}
                </span>
              </div>
            </div>
            <div className="table-scroll">
              <table className="attempts">
                <thead>
                  <tr>
                    <th>{tx("Group")}</th>
                    <th>{tx("Learners")}</th>
                    <th>{tx("Classes")}</th>
                    <th>{tx("Next class")}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...own.entries()].map(([c, ss]) => {
                    const next = ss
                      .filter(
                        (s) => s.status !== "Cancelled" && Date.parse(s.end!) > now,
                      )
                      .sort((a, b) => a.start!.localeCompare(b.start!))[0];
                    return (
                      <tr key={c}>
                        <td dir="auto">{course(c)?.title || "—"}</td>
                        <td>{learners(c)}</td>
                        <td>{ss.length}</td>
                        <td>{next ? when(next.start) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </section>
  );
}
