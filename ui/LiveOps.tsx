"use client";
// Teaching for the administration: groups by teacher with their state, the
// classrooms of coming classes, a class's own page (who was
// expected, present, absent), attendance per course, and enrolments.
import { classLink, personLink } from "./links";
import { Fragment, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import {
  ChevronDown,
  ExternalLink,
  Folder,
  DoorOpen,
  Users,
  CalendarClock,
  CheckCircle,
  XCircle,
  Clock3,
} from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { came, type Row, type User } from "../lib/domain";
import { RoomTag } from "./Rooms";

type Person = { id: string; name: string; role: string; email?: string; enabled?: boolean };
const when = (v?: string) =>
  v
    ? new Date(v).toLocaleString(activeLocale(), {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
const day = (v?: string) =>
  v ? new Date(v).toLocaleDateString(activeLocale(), { day: "numeric", month: "short", year: "numeric" }) : "—";
const fileOf = personLink;
const classOf = classLink;

// A group's state from its classes.
export type CourseState = "Running" | "Starting soon" | "Not started" | "Finished" | "No classes";
export function courseState(classes: Row[], now = Date.now()): CourseState {
  const valid = classes.filter((s) => s.status !== "Cancelled");
  if (!valid.length) return "No classes";
  const past = valid.filter((s) => Date.parse(s.end || s.start!) <= now).length;
  const future = valid.filter((s) => Date.parse(s.end || s.start!) > now);
  if (!future.length) return "Finished";
  if (past) return "Running";
  const first = Math.min(...future.map((s) => Date.parse(s.start!)));
  return first - now <= 7 * 864e5 ? "Starting soon" : "Not started";
}
const stateTone: Record<CourseState, string> = {
  Running: "ok",
  "Starting soon": "Pending",
  "Not started": "",
  Finished: "off",
  "No classes": "",
};

// Groups, a folder per teacher, with a summary of their states.
export function LiveBoard({
  rows,
  users,
  busy = false,
  send,
}: {
  rows: Row[];
  users: Person[];
  busy?: boolean;
  send?: (p: any) => Promise<boolean | unknown>;
}) {
  const [filter, setFilter] = useState<CourseState | "">("");
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [opened, setOpened] = useState("");
  // Grades, teachers' evaluations and attendance are not part of the
  // administrator's loaded data; they come with the page.
  const [record, setRecord] = useState<Row[]>([]);
  const stamp = rows.length;
  useEffect(() => {
    let live = true;
    api({ action: "list", kinds: ["submission", "evaluation", "attendance"], export: true, limit: 5000 })
      .then((d) => live && setRecord(d.rows || []))
      .catch(() => live && setRecord([]));
    return () => {
      live = false;
    };
  }, [stamp]);
  const now = Date.now();
  const sessions = rows.filter((r) => r.kind === "session" && !r.archived);
  const courses = rows.filter(
    (r) => r.kind === "course" && !r.archived && (r.mode === "In person" || r.mode === "Hybrid" || sessions.some((s) => s.course === r.id)),
  );
  const items = courses.map((c) => {
    const own = sessions.filter((s) => s.course === c.id).sort((a, b) => a.start!.localeCompare(b.start!));
    const next = own.find((s) => s.status === "Scheduled" && Date.parse(s.end || s.start!) > now);
    return {
      c,
      own,
      next,
      state: courseState(own, now),
      learners: rows.filter((e) => e.kind === "enrollment" && e.course === c.id && e.status === "Active").length,
      done: own.filter((s) => s.status === "Completed" || (s.status !== "Cancelled" && Date.parse(s.end || s.start!) <= now)).length,
    };
  });
  const count = (st: CourseState) => items.filter((x) => x.state === st).length;
  const name = (id?: string) => users.find((u) => u.id === id)?.name || tx("No teacher assigned");
  const teachers = [...new Set(items.map((x) => x.c.teacher || ""))].sort((a, b) => name(a).localeCompare(name(b)));
  const shown = items.filter((x) => !filter || x.state === filter);
  return (
    <div className="stack live-board">
      <div className="figures">
        {(["Running", "Starting soon", "Not started", "Finished"] as CourseState[]).map((st) => (
          <button key={st} className={"figure-btn" + (filter === st ? " on" : "")} onClick={() => setFilter(filter === st ? "" : st)}>
            <small>{tx(st)}</small>
            <strong>{count(st)}</strong>
            <span>{st === "Starting soon" ? tx("First class within 7 days") : st === "Not started" ? tx("First class later") : st === "Running" ? tx("Classes given and more to come") : tx("No classes left")}</span>
          </button>
        ))}
      </div>
      {filter && (
        <button className="plain" onClick={() => setFilter("")}>
          {tx("Show all courses")}
        </button>
      )}
      {teachers.map((t) => {
        const mine = shown.filter((x) => (x.c.teacher || "") === t);
        if (!mine.length) return null;
        const open = !closed.has(t);
        const classes = mine.reduce((n, x) => n + x.own.length, 0);
        return (
          <section className="panel teacher-folder" key={t || "none"}>
            {/* The teacher's file opens beside the folder's button, not inside it. */}
            <div className="folder-bar">
            <button
              className="folder-head"
              aria-expanded={open}
              onClick={() => {
                const next = new Set(closed);
                if (open) next.add(t);
                else next.delete(t);
                setClosed(next);
              }}
            >
              <Folder />
              <b dir="auto">{name(t)}</b>
              <span className="tag">
                {mine.length} {tx("courses")}
              </span>
              <span className="tag">
                {classes} {tx("classes")}
              </span>
              <ChevronDown className={open ? "turn" : ""} />
            </button>
              {t && (
                <a href={fileOf(t)} target="_blank" rel="noreferrer" className="folder-link">
                  {tx("Open file")} <ExternalLink />
                </a>
              )}
            </div>
            {open && (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{tx("Course")}</th>
                      <th>{tx("Status")}</th>
                      <th>{tx("Learners")}</th>
                      <th>{tx("Classes done")}</th>
                      <th>{tx("Next class")}</th>
                      <th>{tx("Classroom")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mine.map((x) => (
                      <Fragment key={x.c.id}>
                      <tr>
                        <td dir="auto">
                          <b>{x.c.title}</b>
                          <button
                            className="plain learners-toggle"
                            aria-expanded={opened === x.c.id}
                            onClick={() => setOpened(opened === x.c.id ? "" : x.c.id)}
                          >
                            <Users /> {tx("Learners")} ({x.learners})
                          </button>
                        </td>
                        <td>
                          <span className={"tag " + stateTone[x.state]}>{tx(x.state)}</span>
                        </td>
                        <td>{x.learners}</td>
                        <td>
                          {x.done} / {x.own.length}
                        </td>
                        <td>{x.next ? <a href={classOf(x.next.id)} target="_blank" rel="noreferrer">{when(x.next.start)}</a> : "—"}</td>
                        <td>
                          {x.next ? <RoomTag rows={rows} id={x.next.room} /> : "—"}
                        </td>
                      </tr>
                      {opened === x.c.id && (
                        <tr className="learners-row">
                          <td colSpan={6}>
                            <CourseLearners course={x.c} rows={rows} record={record} users={users} busy={busy} send={send} />
                          </td>
                        </tr>
                      )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

// Each teacher's classes in the next seven days: with or without a classroom.
export function RoomCheck({ rows, users }: { rows: Row[]; users: Person[] }) {
  const now = Date.now();
  const course = (id?: string) => rows.find((r) => r.kind === "course" && r.id === id);
  const upcoming = rows.filter(
    (r) =>
      r.kind === "session" &&
      !r.archived &&
      r.status === "Scheduled" &&
      Date.parse(r.end || r.start!) > now &&
      Date.parse(r.start!) < now + 7 * 864e5,
  );
  const teacherOf = (s: Row) => s.teacher || course(s.course)?.teacher || "";
  const list = users
    .filter((u) => u.role === "teacher" && u.enabled)
    .map((t) => {
      const mine = upcoming.filter((s) => teacherOf(s) === t.id);
      const missing = mine.filter((s) => !s.room);
      return { t, total: mine.length, missing };
    })
    .filter((x) => x.total)
    .sort((a, b) => b.missing.length - a.missing.length);
  return (
    <section className="panel stack">
      <h3>
        <DoorOpen /> {tx("Classrooms · next 7 days")}
      </h3>
      {!list.length ? (
        <p className="empty">{tx("No classes in the next 7 days")}</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{tx("Teacher")}</th>
                <th>{tx("Classes")}</th>
                <th>{tx("With a classroom")}</th>
                <th>{tx("Without a classroom")}</th>
                <th>{tx("First class without a classroom")}</th>
              </tr>
            </thead>
            <tbody>
              {list.map(({ t, total, missing }) => (
                <tr key={t.id}>
                  <td>
                    <a href={fileOf(t.id)} target="_blank" rel="noreferrer" dir="auto">
                      {t.name}
                    </a>
                  </td>
                  <td>{total}</td>
                  <td>{total - missing.length}</td>
                  <td>
                    <span className={"tag " + (missing.length ? "off" : "ok")}>
                      {missing.length ? missing.length : tx("All set")}
                    </span>
                  </td>
                  <td>
                    {missing[0] ? (
                      <a href={classOf(missing[0].id)} target="_blank" rel="noreferrer">
                        {when(missing[0].start)} · <span dir="auto">{course(missing[0].course)?.title}</span>
                      </a>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// One class's page: course, teacher, time, classroom, and each learner's mark.
export function ClassFile({
  id,
  rows,
  attendance,
  users,
}: {
  id: string;
  rows: Row[];
  attendance: Row[];
  users: Person[];
}) {
  const s = rows.find((r) => r.kind === "session" && r.id === id);
  if (!s) return <p className="empty">{tx("Class not found")}</p>;
  const course = rows.find((r) => r.kind === "course" && r.id === s.course);
  const teacherId = s.teacher || course?.teacher;
  const teacher = users.find((u) => u.id === teacherId);
  const learners = rows
    .filter((e) => e.kind === "enrollment" && e.course === s.course && e.status === "Active")
    .map((e) => users.find((u) => u.id === e.student))
    .filter(Boolean) as Person[];
  const marks = attendance.filter((a) => a.ref === s.id);
  const mark = (uid: string) => marks.find((a) => a.student === uid);
  // Learners marked who are no longer enrolled still count.
  const extra = marks
    .filter((a) => !learners.some((l) => l.id === a.student))
    .map((a) => users.find((u) => u.id === a.student))
    .filter(Boolean) as Person[];
  const all = [...learners, ...extra];
  const present = marks.filter((a) => a.status === "Present").length;
  const late = marks.filter((a) => a.status === "Late").length;
  const absent = marks.filter((a) => a.status === "Absent").length;
  const excused = marks.filter((a) => a.status === "Excused").length;
  const notMarked = all.length - marks.length;
  const minutes = s.end ? Math.round((Date.parse(s.end) - Date.parse(s.start!)) / 6e4) : 0;
  const past = Date.parse(s.end || s.start!) < Date.now();
  return (
    <div className="stack class-file">
      <section className="panel class-head">
        <div>
          <small className="section-label">{tx("Class")}</small>
          <h2 dir="auto">{s.title}</h2>
          <p dir="auto">{course?.title}</p>
          <ul className="person-contact">
            <li>
              <CalendarClock /> {when(s.start)} · {minutes} {tx("min")}
            </li>
            <li>
              <Users /> {tx("Teacher")}:{" "}
              {teacher ? (
                <a href={fileOf(teacher.id)} target="_blank" rel="noreferrer" dir="auto">
                  {teacher.name}
                </a>
              ) : (
                tx("No teacher assigned")
              )}
            </li>
            <li>
              <RoomTag rows={rows} id={s.room} />
            </li>
          </ul>
        </div>
        <span className={"tag " + s.status}>{tx(s.status)}</span>
      </section>
      <div className="person-tiles">
        {(
          [
            ["Expected learners", all.length, Users],
            ["Present", present, CheckCircle],
            ["Late", late, Clock3],
            ["Absent", absent, XCircle],
            ["Excused", excused, Clock3],
            ["Not marked", notMarked, Clock3],
          ] as [string, number, any][]
        ).map(([k, v, Icon]) => (
          <div key={k}>
            <i>
              <Icon />
            </i>
            <span>
              <strong>{v}</strong>
              <small>{tx(k)}</small>
            </span>
          </div>
        ))}
      </div>
      {past && !marks.length && (
        <p className="error">{tx("This class has ended and no attendance was recorded.")}</p>
      )}
      <section className="panel">
        <h3>{tx("Attendance")}</h3>
        {!all.length ? (
          <p className="empty">{tx("No learners in this course yet")}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>{tx("Learner")}</th>
                  <th>{tx("Status")}</th>
                  <th>{tx("Note")}</th>
                  <th>{tx("Recorded")}</th>
                </tr>
              </thead>
              <tbody>
                {all.map((l) => {
                  const m = mark(l.id);
                  return (
                    <tr key={l.id}>
                      <td>
                        <a href={fileOf(l.id)} target="_blank" rel="noreferrer" dir="auto">
                          {l.name}
                        </a>
                      </td>
                      <td>
                        {m ? (
                          <span className={"tag " + (m.status === "Present" ? "ok" : m.status === "Absent" ? "off" : "Pending")}>{tx(m.status)}</span>
                        ) : (
                          <span className="tag">{tx("Not marked")}</span>
                        )}
                      </td>
                      <td dir="auto">{m?.body || ""}</td>
                      <td>{m ? when(m.updated) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// Attendance for one course: its learners against its classes, with each
// class's teacher.
export function CourseAttendance({ rows, attendance, users }: { rows: Row[]; attendance: Row[]; users: Person[] }) {
  const sessions = rows.filter((r) => r.kind === "session" && !r.archived);
  const courses = rows
    .filter((r) => r.kind === "course" && sessions.some((s) => s.course === r.id))
    .sort((a, b) => a.title.localeCompare(b.title));
  const [course, setCourse] = useState(courses[0]?.id || "");
  const c = courses.find((x) => x.id === course);
  const classes = sessions
    .filter((s) => s.course === course && s.status !== "Cancelled" && Date.parse(s.start!) <= Date.now())
    .sort((a, b) => a.start!.localeCompare(b.start!));
  const learners = useMemo(() => {
    const ids = new Set(
      rows.filter((e) => e.kind === "enrollment" && e.course === course && e.status === "Active").map((e) => e.student!),
    );
    for (const a of attendance) if (a.course === course) ids.add(a.student!);
    return [...ids].map((id) => users.find((u) => u.id === id)).filter(Boolean) as Person[];
  }, [rows, attendance, users, course]);
  const mark = (sid: string, uid: string) => attendance.find((a) => a.ref === sid && a.student === uid)?.status;
  const teacherName = (s: Row) => users.find((u) => u.id === (s.teacher || c?.teacher))?.name || "—";
  const letter: Record<string, string> = { Present: "✓", Late: "L", Absent: "✗", Excused: "E" };
  if (!courses.length) return null;
  return (
    <section className="panel stack course-attendance">
      <div className="row between">
        <h2>{tx("Attendance by course")}</h2>
        <select value={course} onChange={(e) => setCourse(e.target.value)} aria-label={tx("Course")}>
          {courses.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
      </div>
      {!classes.length ? (
        <p className="empty">{tx("No classes have taken place in this course yet.")}</p>
      ) : (
        <div className="scroll">
          <table className="attendance-grid">
            <thead>
              <tr>
                <th>{tx("Learner")}</th>
                {classes.map((s) => (
                  <th key={s.id}>
                    <a href={classOf(s.id)} target="_blank" rel="noreferrer" title={s.title}>
                      {new Date(s.start!).toLocaleDateString(activeLocale(), { day: "numeric", month: "short" })}
                    </a>
                    <small dir="auto">{teacherName(s)}</small>
                  </th>
                ))}
                <th>{tx("Rate")}</th>
              </tr>
            </thead>
            <tbody>
              {learners.map((l) => {
                const got = classes.map((s) => mark(s.id, l.id));
                const marked = got.filter(Boolean).length;
                const present = got.filter((g) => g === "Present" || g === "Late").length;
                return (
                  <tr key={l.id}>
                    <td>
                      <a href={fileOf(l.id)} target="_blank" rel="noreferrer" dir="auto">
                        {l.name}
                      </a>
                    </td>
                    {got.map((g, i) => (
                      <td key={i} className={"cell " + (g || "none")} title={g ? tx(g) : tx("Not marked")}>
                        {g ? letter[g] : "·"}
                      </td>
                    ))}
                    <td>{marked ? Math.round((present * 100) / marked) + "%" : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <small className="hint">{tx("✓ present · L late · ✗ absent · E excused · · not marked. Click a date to open the class.")}</small>
    </section>
  );
}

// Enrolments: who is in which course, of which kind, with which teacher,
// since when, how far along and how they joined.
export function EnrollmentsBoard({ rows, users }: { rows: Row[]; users: Person[] }) {
  const [kind, setKind] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("Active");
  const sessions = new Set(rows.filter((r) => r.kind === "session").map((r) => r.course));
  const courseById = new Map(rows.filter((r) => r.kind === "course").map((r) => [r.id, r]));
  const name = (id?: string) => users.find((u) => u.id === id)?.name || "—";
  const lessons = (cid: string) => rows.filter((r) => r.kind === "lesson" && r.course === cid && r.status !== "Draft").length;
  const done = (cid: string, uid: string) => rows.filter((r) => r.kind === "lessondone" && r.course === cid && r.student === uid).length;
  const typeOf = (c?: Row) => (!c ? "—" : c.mode === "In person" || (c.mode !== "Self-paced" && sessions.has(c.id)) ? (c.mode === "Hybrid" ? "Hybrid" : "In person") : "Recorded");
  const sourceOf = (e: Row) => {
    if (rows.some((o) => o.kind === "order" && o.student === e.student && o.status === "Approved" && (o.ref === e.course || o.items?.includes(e.course!))))
      return "Purchase";
    if (e.author === e.student) return "Self (free)";
    return "Administration";
  };
  const list = rows
    .filter((r) => r.kind === "enrollment")
    .filter((e) => !status || e.status === status)
    .filter((e) => !kind || typeOf(courseById.get(e.course!)) === kind)
    .filter((e) => !query || (name(e.student) + " " + (courseById.get(e.course!)?.title || "")).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.created.localeCompare(a.created));
  const counts = ["In person", "Recorded", "Hybrid"].map((k) => [
    k,
    rows.filter((e) => e.kind === "enrollment" && e.status === "Active" && typeOf(courseById.get(e.course!)) === k).length,
  ]);
  return (
    <div className="stack enrollments-board">
      <div className="figures">
        {counts.map(([k, n]) => (
          <button key={k} className={"figure-btn" + (kind === k ? " on" : "")} onClick={() => setKind(kind === k ? "" : String(k))}>
            <small>{tx(k + " courses")}</small>
            <strong>{n}</strong>
            <span>{tx("Active enrolments")}</span>
          </button>
        ))}
      </div>
      <div className="panel row">
        <input placeholder={tx("Search by learner or course…")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label={tx("Type")}>
          <option value="">{tx("All types")}</option>
          {["In person", "Recorded", "Hybrid"].map((k) => (
            <option key={k} value={k}>
              {tx(k)}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={tx("Status")}>
          <option value="">{tx("All statuses")}</option>
          <option value="Active">{tx("Active")}</option>
          <option value="Withdrawn">{tx("Withdrawn")}</option>
        </select>
      </div>
      <section className="panel">
        {!list.length ? (
          <p className="empty">{tx("Nothing to show yet")}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>{tx("Learner")}</th>
                  <th>{tx("Course")}</th>
                  <th>{tx("Type")}</th>
                  <th>{tx("Teacher")}</th>
                  <th>{tx("Enrolled on")}</th>
                  <th>{tx("Progress")}</th>
                  <th>{tx("How they joined")}</th>
                  <th>{tx("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {list.map((e) => {
                  const c = courseById.get(e.course!);
                  const total = c ? lessons(c.id) : 0;
                  const got = c ? done(c.id, e.student!) : 0;
                  const pct = total ? Math.round((got * 100) / total) : 0;
                  return (
                    <tr key={e.id}>
                      <td>
                        <a href={fileOf(e.student)} target="_blank" rel="noreferrer" dir="auto">
                          {name(e.student)}
                        </a>
                      </td>
                      <td dir="auto">{c?.title || "—"}</td>
                      <td>
                        <span className="tag">{tx(typeOf(c))}</span>
                      </td>
                      <td>{c?.teacher ? <a href={fileOf(c.teacher)} target="_blank" rel="noreferrer" dir="auto">{name(c.teacher)}</a> : "—"}</td>
                      <td>{day(e.created)}</td>
                      <td>
                        {total ? (
                          <span className="progress-cell">
                            <span className="bar">
                              <i style={{ width: pct + "%" }} />
                            </span>
                            {pct}% · {got}/{total}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{tx(sourceOf(e))}</td>
                      <td>
                        <span className={"tag " + e.status}>{tx(e.status)}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

// A course's learners for the administration: attendance in the course,
// grades, and the teacher's evaluations, which can be corrected here.
function CourseLearners({
  course,
  rows,
  record,
  users,
  busy,
  send,
}: {
  course: Row;
  rows: Row[];
  record: Row[];
  users: Person[];
  busy: boolean;
  send?: (p: any) => Promise<boolean | unknown>;
}) {
  const [editing, setEditing] = useState("");
  const [draft, setDraft] = useState({ score: "", body: "" });
  const learners = rows
    .filter((e) => e.kind === "enrollment" && e.course === course.id && e.status === "Active")
    .map((e) => users.find((u) => u.id === e.student))
    .filter(Boolean) as Person[];
  if (!learners.length) return <p className="empty">{tx("No learners in this course yet")}</p>;
  return (
    <div className="course-learners">
      {learners.map((l) => {
        const mine = record.filter((r) => r.student === l.id && r.course === course.id);
        const marks = mine.filter((r) => r.kind === "attendance");
        const present = marks.filter(came).length;
        const graded = mine.filter((r) => r.kind === "submission" && r.score != null).sort((a, b) => b.updated.localeCompare(a.updated));
        const mean = graded.length ? Math.round(graded.reduce((n, r) => n + r.score!, 0) / graded.length) : null;
        const evals = mine.filter((r) => r.kind === "evaluation").sort((a, b) => b.created.localeCompare(a.created));
        const last = evals[0];
        return (
          <article key={l.id} className="learner-card">
            <header>
              <a href={fileOf(l.id)} target="_blank" rel="noreferrer" dir="auto">
                <b>{l.name}</b> <ExternalLink />
              </a>
            </header>
            <div className="learner-nums">
              <span>
                <small>{tx("Attendance")}</small>
                <b>{marks.length ? Math.round((present * 100) / marks.length) + "% · " + present + "/" + marks.length : "—"}</b>
              </span>
              <span>
                <small>{tx("Mean grade")}</small>
                <b>{mean != null ? mean + "%" : "—"}</b>
              </span>
              <span>
                <small>{tx("Last test")}</small>
                <b dir="auto">{graded[0] ? graded[0].title + " · " + graded[0].score + "/100" : "—"}</b>
              </span>
            </div>
            <div className="teacher-note">
              <small>
                {tx("Teacher's evaluation")} {evals.length > 1 ? "(" + evals.length + ")" : ""}
              </small>
              {!last ? (
                <p className="empty">{tx("No evaluation yet")}</p>
              ) : editing === last.id ? (
                <form
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!send) return;
                    const ok = await send({ action: "editEvaluation", id: last.id, score: Number(draft.score), body: draft.body });
                    if (ok) setEditing("");
                  }}
                >
                  <label>
                    {tx("Score")}
                    <input type="number" min={0} max={100} required value={draft.score} onChange={(e) => setDraft({ ...draft, score: e.target.value })} />
                  </label>
                  <label>
                    {tx("Comment")}
                    <textarea dir="auto" rows={3} maxLength={8000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
                  </label>
                  <div className="row">
                    <button className="primary" disabled={busy}>
                      {tx("Save")}
                    </button>
                    <button type="button" onClick={() => setEditing("")}>
                      {tx("Cancel")}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p dir="auto">
                    <b>{last.score}/100</b> · {last.title}
                  </p>
                  {last.body && <p dir="auto">{last.body}</p>}
                  <small>
                    {day(last.updated)} · {users.find((u) => u.id === last.author)?.name || ""}
                  </small>
                  {send && (
                    <button
                      className="plain"
                      onClick={() => {
                        setDraft({ score: String(last.score ?? ""), body: last.body || "" });
                        setEditing(last.id);
                      }}
                    >
                      {tx("Edit")}
                    </button>
                  )}
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
