"use client";
// Classes as each person needs them:
// - a teacher sees their schedule per course with each class's classroom,
//   and can message each learner on WhatsApp;
// - a learner sees the next classes and where to go;
// - an administrator watches the classes running now and those coming up,
//   per teacher, with the classroom each is held in.
import { personLink } from "./links";
import { useEffect, useState } from "react";
import {
  CalendarClock,
  Clock,
  MessageCircle,
  Radio,
  Users,
  Presentation,
} from "lucide-react";
import { tx, activeLocale } from "./i18n";
import type { Row } from "../lib/domain";
import { RoomForm, RoomTag, roomText } from "./Rooms";

type Person = { id: string; name: string; role: string; enabled?: boolean };
// Attendance opens this long before a class starts.
import { EARLY } from "./shared";

function when(v: string) {
  try {
    return new Date(v).toLocaleString(activeLocale(), {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return new Date(v).toLocaleString(activeLocale());
  }
}
const minutes = (r: Row) =>
  Math.max(0, Math.round((Date.parse(r.end!) - Date.parse(r.start!)) / 60000));
const hours = (m: number) =>
  m >= 60
    ? (m / 60).toFixed(m % 60 ? 1 : 0) + " " + tx("h")
    : m + " " + tx("min");
function useNow(every = 30000) {
  const [now, set] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}
// Class number within its course, counting every class in date order.
function numbering(sessions: Row[]) {
  const n = new Map<string, number>();
  const byCourse = new Map<string, Row[]>();
  for (const s of sessions) {
    const list = byCourse.get(s.course!) || [];
    list.push(s);
    byCourse.set(s.course!, list);
  }
  for (const list of byCourse.values())
    list
      .filter((s) => s.status !== "Cancelled")
      .sort((a, b) => a.start!.localeCompare(b.start!))
      .forEach((s, i) => n.set(s.id, i + 1));
  return n;
}
// A WhatsApp link with the class reminder written for the learner.
export function whatsapp(
  phone: string,
  o: {
    name: string;
    course: string;
    number: number;
    time: string;
    room: string;
  },
  ar: boolean,
) {
  const digits = phone.replace(/[^\d]/g, "").replace(/^00/, "");
  const text = ar
    ? `السلام عليكم ${o.name}،\nتذكير بالحصة رقم ${o.number} من «${o.course}»\nالموعد: ${o.time} \nالمكان: ${o.room || "يُحدَّد قريبًا"}\nأكاديمية أمة`
    : `Hello ${o.name},\nA reminder of class ${o.number} of "${o.course}"\nTime: ${o.time} \nPlace: ${o.room || "to be announced"}\nUMA Academy`;
  return "https://wa.me/" + digits + "?text=" + encodeURIComponent(text);
}

export function TeacherClasses({
  rows,
  users,
  me,
  busy,
  send,
}: {
  rows: Row[];
  users: Person[];
  me: Person;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const now = useNow();
  const ar = activeLocale().startsWith("ar");
  const sessions = rows.filter(
    (r) =>
      r.kind === "session" &&
      !r.archived &&
      (me.role === "admin" || !r.teacher || r.teacher === me.id),
  );
  const number = numbering(sessions);
  const courses = rows.filter(
    (c) => c.kind === "course" && sessions.some((s) => s.course === c.id),
  );
  const profile = (id: string) =>
    rows.find((r) => r.kind === "profile" && r.ref === id);
  if (!courses.length)
    return (
      <section className="panel empty-state">
        <CalendarClock />
        <p>
          {tx("No classes yet. The administration adds your classes.")}
        </p>
      </section>
    );
  return (
    <div className="stack my-classes">
      {courses.map((c) => {
        const mine = sessions
          .filter((s) => s.course === c.id && s.status !== "Cancelled")
          .sort((a, b) => a.start!.localeCompare(b.start!));
        const upcoming = mine.filter((s) => Date.parse(s.end!) > now);
        const next = upcoming[0];
        const total = mine.reduce((m, s) => m + minutes(s), 0);
        const done = mine.filter((s) => Date.parse(s.end!) <= now).length;
        const learners = rows
          .filter(
            (e) =>
              e.kind === "enrollment" &&
              e.course === c.id &&
              e.status === "Active",
          )
          .map((e) => users.find((u) => u.id === e.student))
          .filter(Boolean) as Person[];
        return (
          <section className="panel stack class-course" key={c.id}>
            <div className="row between">
              <h2 dir="auto">
                <Presentation /> {c.title}
              </h2>
              <div className="row">
                <span className="tag">
                  {mine.length} {tx("classes")} · {hours(total)}
                </span>
                <span className="tag">
                  {done} / {mine.length} {tx("done")}
                </span>
                <span className="tag">
                  <Users /> {learners.length}
                </span>
              </div>
            </div>
            {me.role === "admin" || !!upcoming.length ? (
              <RoomForm rows={rows} course={c.id} current={next?.room} busy={busy} disabled={!upcoming.length} send={send} />
            ) : null}
            {upcoming.length ? (
              <table className="classes-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{tx("Time")}</th>
                    <th>{tx("Duration")}</th>
                    <th>{tx("Classroom")}</th>
                  </tr>
                </thead>
                <tbody>
                  {upcoming.slice(0, 12).map((s) => {
                    const live =
                      Date.parse(s.start!) - EARLY <= now &&
                      now < Date.parse(s.end!);
                    return (
                      <tr key={s.id} className={live ? "live" : ""}>
                        <td>{number.get(s.id)}</td>
                        <td>
                          {when(s.start!)}{" "}
                          {live && (
                            <span className="tag Published">
                              <Radio /> {tx("Now")}
                            </span>
                          )}
                        </td>
                        <td>
                          {minutes(s)} {tx("min")}
                        </td>
                        <td>
                          <RoomTag rows={rows} id={s.room} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="empty">{tx("No upcoming classes")}</p>
            )}
            {!!learners.length && (
              <div className="stack">
                <h3 className="h4">{tx("Learners")}</h3>
                <ul className="learner-list">
                  {learners.map((l) => {
                    const pr = profile(l.id);
                    const phone = pr?.phone || "";
                    const time = next ? when(next.start!) : "";
                    return (
                      <li key={l.id} className="row between">
                        <span>
                          <b dir="auto">{l.name}</b>
                        </span>
                        {phone && next ? (
                          <a
                            className="button whatsapp"
                            href={whatsapp(
                              phone,
                              {
                                name: l.name,
                                course: c.title,
                                number: number.get(next.id) || 1,
                                time,
                                room: roomText(rows, next.room),
                              },
                              ar,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={
                              tx("Message on WhatsApp") + " · " + l.name
                            }
                          >
                            <MessageCircle /> {tx("WhatsApp")}
                          </a>
                        ) : (
                          <small className="muted-note">
                            {phone
                              ? tx("No upcoming class")
                              : tx("No phone number in the learner's profile")}
                          </small>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function StudentClasses({ rows }: { rows: Row[] }) {
  const now = useNow();
  const sessions = rows
    .filter(
      (r) =>
        r.kind === "session" &&
        !r.archived &&
        r.status === "Scheduled" &&
        Date.parse(r.end!) > now,
    )
    .sort((a, b) => a.start!.localeCompare(b.start!));
  const number = numbering(rows.filter((r) => r.kind === "session"));
  if (!sessions.length) return null;
  const course = (id?: string) =>
    rows.find((r) => r.kind === "course" && r.id === id)?.title || "";
  return (
    <section className="panel stack my-classes">
      <div className="row between">
        <h2>
          <CalendarClock /> {tx("My next classes")}
        </h2>
      </div>
      <ul className="next-classes">
        {sessions.slice(0, 6).map((s) => {
          const start = Date.parse(s.start!);
          const live = start <= now;
          return (
            <li key={s.id} className={"row between" + (live ? " live" : "")}>
              <span>
                <b dir="auto">
                  {course(s.course)} · {tx("Class")} {number.get(s.id)}
                </b>
                <small>
                  {when(s.start!)} · {minutes(s)} {tx("min")}
                </small>
              </span>
              <RoomTag rows={rows} id={s.room} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function TeacherMonitor({
  rows,
  users,
}: {
  rows: Row[];
  users: Person[];
}) {
  const now = useNow(20000);
  const day = 24 * 3600000;
  const sessions = rows
    .filter(
      (r) =>
        r.kind === "session" &&
        !r.archived &&
        r.status === "Scheduled" &&
        Date.parse(r.end!) > now &&
        Date.parse(r.start!) < now + day,
    )
    .sort((a, b) => a.start!.localeCompare(b.start!));
  const course = (id?: string) =>
    rows.find((r) => r.kind === "course" && r.id === id);
  const teacherOf = (s: Row) =>
    users.find((u) => u.id === (s.teacher || course(s.course)?.teacher));
  const live = sessions.filter((s) => Date.parse(s.start!) <= now);
  const soon = sessions.filter((s) => Date.parse(s.start!) > now);
  const learners = (s: Row) =>
    rows.filter(
      (e) =>
        e.kind === "enrollment" &&
        e.course === s.course &&
        e.status === "Active",
    ).length;
  const card = (s: Row, isLive: boolean) => {
    const t = teacherOf(s);
    return (
      <article
        className={"quiz-card monitor-card" + (isLive ? " live" : "")}
        key={s.id}
      >
        <div className="quiz-title">
          <i>{isLive ? <Radio /> : <Clock />}</i>
          <span>
            <b dir="auto">{t?.name || tx("No teacher")}</b>
            <small dir="auto">
              {course(s.course)?.title} · {s.title}
            </small>
          </span>
        </div>
        <small>
          {when(s.start!)} · {minutes(s)} {tx("min")} · <Users /> {learners(s)}
        </small>
        {/* Who is in the class, each opening their file. */}
        <div className="monitor-names">
          {rows
            .filter((e) => e.kind === "enrollment" && e.course === s.course && e.status === "Active")
            .map((e) => users.find((u) => u.id === e.student))
            .filter(Boolean)
            .slice(0, 12)
            .map((u) => (
              <a key={u!.id} href={personLink(u!.id)} target="_blank" rel="noreferrer" dir="auto">
                {u!.name}
              </a>
            ))}
        </div>
        <RoomTag rows={rows} id={s.room} />
      </article>
    );
  };
  return (
    <div className="stack teacher-monitor">
      <section className="panel stack">
        <h2>
          <Radio /> {tx("Running now")} <span className="tag">{live.length}</span>
        </h2>
        {live.length ? (
          <div className="quiz-grid">{live.map((s) => card(s, true))}</div>
        ) : (
          <p className="empty">{tx("No class is running now")}</p>
        )}
      </section>
      <section className="panel stack">
        <h2>
          <Clock /> {tx("Next 24 hours")}{" "}
          <span className="tag">{soon.length}</span>
        </h2>
        {soon.length ? (
          <div className="quiz-grid">{soon.map((s) => card(s, false))}</div>
        ) : (
          <p className="empty">{tx("No classes in the next 24 hours")}</p>
        )}
      </section>
    </div>
  );
}

// Inside a class's details: the course's learners, a WhatsApp message with
// the time and classroom, and attendance for this class.
export function SessionRoster({
  session,
  rows,
  users,
  busy,
  send,
}: {
  session: Row;
  rows: Row[];
  users: Person[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const now = useNow();
  const ar = activeLocale().startsWith("ar");
  const course = rows.find((r) => r.id === session.course);
  const learners = rows
    .filter(
      (e) =>
        e.kind === "enrollment" &&
        e.course === session.course &&
        e.status === "Active",
    )
    .map((e) => users.find((u) => u.id === e.student))
    .filter(Boolean) as Person[];
  const number =
    numbering(
      rows.filter(
        (r) => r.kind === "session" && r.course === session.course && !r.archived,
      ),
    ).get(session.id) || 1;
  const profile = (id: string) =>
    rows.find((r) => r.kind === "profile" && r.ref === id);
  const mark = (id: string) =>
    rows.find(
      (r) => r.kind === "attendance" && r.ref === session.id && r.student === id,
    )?.status;
  const open =
    session.status !== "Cancelled" && now >= Date.parse(session.start!) - EARLY;
  const states = [
    ["Present", "Present"],
    ["Late", "Late"],
    ["Absent", "Absent"],
    ["Excused", "Excused"],
  ];
  return (
    <div className="stack roster">
      <h4>
        <Users /> {tx("Learners")} ({learners.length})
      </h4>
      {!learners.length ? (
        <p className="empty">{tx("No learners in this course yet")}</p>
      ) : (
        <>
          {!open && session.status !== "Cancelled" && (
            <small className="muted-note">
              {tx("Attendance opens 15 minutes before the class")}
            </small>
          )}
          <ul className="learner-list">
            {learners.map((l) => {
              const pr = profile(l.id);
              const phone = pr?.phone || "";
              const time = when(session.start!);
              const current = mark(l.id);
              const care = rows.find((r) => (r.kind === "safety" || r.kind === "registration") && r.student === l.id);
              return (
                <li key={l.id} className="stack roster-row">
                  <div className="row between">
                    <span>
                      <b dir="auto">{l.name}</b>
                    </span>
                    {phone ? (
                      <a
                        className="button whatsapp icon-only"
                        href={whatsapp(
                          phone,
                          {
                            name: l.name,
                            course: course?.title || "",
                            number,
                            time,
                            room: roomText(rows, session.room),
                          },
                          ar,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        title={tx("Message on WhatsApp")}
                        aria-label={tx("Message on WhatsApp") + " · " + l.name}
                      >
                        <MessageCircle />
                      </a>
                    ) : (
                      <small className="muted-note">
                        {tx("No phone number in the learner's profile")}
                      </small>
                    )}
                  </div>
                  {care && (care.health || care.emergency || care.pickup) && (
                    <small className="care" dir="auto">
                      {[["Health alerts", care.health], ["Emergency contact", care.emergency], ["Who may collect the child", care.pickup]].filter(([, v]) => v).map(([k, v]) => (
                        <span className="under-line" key={k}>{tx(k!)}: <b>{v}</b></span>
                      ))}
                    </small>
                  )}
                  <div className="row attendance-choice" role="group" aria-label={tx("Attendance") + " · " + l.name}>
                    {states.map(([v, label]) => (
                      <button
                        key={v}
                        type="button"
                        className={current === v ? "primary" : ""}
                        aria-pressed={current === v}
                        disabled={busy || !open}
                        onClick={() =>
                          send({
                            action: "create",
                            kind: "attendance",
                            course: session.course,
                            student: l.id,
                            ref: session.id,
                            status: v,
                            keepOpen: true,
                          })
                        }
                      >
                        {tx(label)}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
