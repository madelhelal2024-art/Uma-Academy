"use client";
// Following the teachers: the day's classes with arrival, attendance and
// reports, each teacher's work over a period, and learners to support.
import { useState } from "react";
import { BellRing, CheckCircle2, FileDown } from "lucide-react";
import { tx } from "./i18n";
import { cairoDay, type Row } from "../lib/domain";
import { classWork, needSupport, teacherWork } from "../lib/supervision";
import { DayPicker, RoomTag, hour } from "./Rooms";
import { Table, Tiles, dayText, nameIn, toExcel, type Person, type Send } from "./Parts";

type Props = { rows: Row[]; users: Person[]; busy: boolean; send: Send; attendance: Row[] };
const SHOW = ["Today's classes", "Teachers' work", "Learners needing support"];
export default function Supervision({ rows, users, busy, send, attendance }: Props) {
  const [tab, setTab] = useState(SHOW[0]);
  const [day, setDay] = useState(() => cairoDay(Date.now()));
  const [days, setDays] = useState(7);
  const today = cairoDay(Date.now());
  const course = (id?: string) => rows.find((r) => r.kind === "course" && r.id === id)?.title || "—";
  const daily = classWork(rows, attendance, day, day);
  const ended = daily.filter((x) => x.over);
  const period = tab === SHOW[1] ? teacherWork(classWork(rows, attendance, cairoDay(Date.now() - (days - 1) * 864e5), today)) : [];
  const support = needSupport(rows);
  const pct = (n: number, of: number) => (of ? Math.round((n * 100) / of) + "%" : "—");
  const teachersLate = new Set(ended.filter((x) => x.missing.length || (!x.marked && x.learners.length)).map((x) => x.s.teacher)).size;
  return (
    <div className="stack">
      <div className="seg" role="group" aria-label={tx("Teachers' follow-up")}>
        {SHOW.map((t) => <button key={t} type="button" className={tab === t ? "selected" : ""} aria-pressed={tab === t} onClick={() => setTab(t)}>{tx(t)}{t === SHOW[2] && support.length ? " (" + support.length + ")" : ""}</button>)}
      </div>
      {tab === SHOW[0] && (
        <>
          <section className="panel stack">
            <DayPicker day={day} set={setDay} />
            <Tiles items={[["Classes", daily.length], ["Ended", ended.length], ["Attendance not taken", ended.filter((x) => !x.marked && x.learners.length).length], ["Reports written", ended.reduce((n, x) => n + x.reported.length, 0)], ["Reports missing", ended.reduce((n, x) => n + x.missing.length, 0)], ["Teachers with work missing", teachersLate]]} />
          </section>
          <section className="panel">
            <Table
              head={["Time", "Classroom", "Teacher", "Teacher's arrival", "Learners' attendance", "Learner reports"]} empty="No classes on this date"
              rows={daily.map((x) => ({
                key: x.s.id,
                cells: [
                  <span><b>{hour(x.s.start)}</b> – {hour(x.s.end)}</span>,
                  <RoomTag rows={rows} id={x.s.room} />,
                  <span dir="auto"><b>{nameIn(users, x.s.teacher)}</b><small className="under">{course(x.s.course)}</small>{x.s.regular && <small className="under">{tx("Covering for")} {nameIn(users, x.s.regular)}</small>}</span>,
                  x.check ? <span className={"tag " + (x.check.status === "On time" ? "ok" : x.check.status === "Late" ? "Pending" : "off")}>{tx(x.check.status === "Absent" ? "Did not come" : x.check.status)}</span> : <span className="muted">{tx("Not recorded")}</span>,
                  !x.learners.length ? <span className="muted">{tx("No learners in this course yet")}</span> : x.marked ? <span className="tag ok">{x.present.length} / {x.marked} {tx("present")}</span> : x.over ? <span className="tag off">{tx("Not taken yet")}</span> : <span className="muted">{tx("Class not finished")}</span>,
                  !x.over ? <span className="muted">{tx("Class not finished")}</span> : !x.missing.length ? <span className="tag ok"><CheckCircle2 /> {x.reported.length}</span> : (
                    <span>
                      <span className="row tight"><span className="tag off">{x.reported.length} / {x.reported.length + x.missing.length}</span>
                        <button type="button" disabled={busy || !x.s.teacher} aria-label={tx("Remind the teacher") + " · " + nameIn(users, x.s.teacher)} onClick={() => send({ action: "remindReports", id: x.s.id })}><BellRing /> {tx("Remind the teacher")}</button></span>
                      <details><summary>{tx("Reports missing")}</summary><small dir="auto">{x.missing.map((id) => nameIn(users, id)).join("، ")}</small></details>
                    </span>
                  ),
                ],
              }))}
            />
          </section>
        </>
      )}
      {tab === SHOW[1] && (
        <section className="panel stack">
          <div className="row between">
            <div className="seg" role="group" aria-label={tx("Period")}>{[7, 30].map((n) => <button key={n} type="button" className={days === n ? "selected" : ""} aria-pressed={days === n} onClick={() => setDays(n)}>{tx(n === 7 ? "7 days" : "30 days")}</button>)}</div>
            <button type="button" disabled={!period.length} onClick={() => toExcel("teachers-" + today, ["Teacher", "Classes held", "Late", "Did not come", "Attendance taken", "Reports written", "Expected reports"], period.map((t) => [nameIn(users, t.teacher), t.classes, t.late, t.absent, t.attendance, t.reports, t.expected]))}><FileDown /> {tx("Export to Excel")}</button>
          </div>
          <Table
            head={["Teacher", "Classes held", "Late", "Did not come", "Attendance taken", "Learner reports"]} empty="No classes in this period"
            rows={period.sort((a, b) => (a.expected ? a.reports / a.expected : 1) - (b.expected ? b.reports / b.expected : 1)).map((t) => ({ key: t.teacher, cells: [<b dir="auto">{nameIn(users, t.teacher)}</b>, t.classes, t.late, t.absent, pct(t.attendance, t.classes), <span>{pct(t.reports, t.expected)}<small className="under"><bdi dir="ltr">{t.reports} / {t.expected}</bdi></small></span>] }))}
          />
        </section>
      )}
      {tab === SHOW[2] && (
        <section className="panel stack">
          <Table
            head={["Learner", "Average of the last three marks", "Why", "Last note"]} empty="No learner needs support now"
            rows={support.map((x) => ({ key: x.course + x.student, cells: [<span dir="auto"><b>{nameIn(users, x.student)}</b><small className="under">{course(x.course)}</small></span>, x.average === undefined ? "—" : <bdi dir="ltr">{x.average}/100</bdi>, <span className="row tight">{x.reasons.map((r) => <span key={r} className="tag Pending">{tx(r)}</span>)}</span>, dayText(x.last)] }))}
          />
          <small className="muted">{tx("Marks under 60, behaviour in class that needs improvement, or an open behaviour case.")}</small>
        </section>
      )}
    </div>
  );
}
