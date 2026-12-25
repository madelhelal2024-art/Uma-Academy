"use client";
// A parent's view of one child, always up to date: levels, hours, the class
// schedule, attendance, grades and exams, progress, certificates and the
// boards the teacher shared, with a PDF of all of it. Each class shows its
// classroom.
import { CalendarDays, CheckCircle2, XCircle, Clock3, FileBadge, FileDown, Presentation, GraduationCap, Star } from "lucide-react";
import type { Row } from "../lib/domain";
import { activeLocale, tx } from "./i18n";
import { RoomTag } from "./Rooms";
import { courseProgress } from "./Learn";
import { pdf } from "./Reports";
import ReadingResults from "./ReadingResults";

type Person = { id: string; name: string; role: string };

export default function ChildReport({ child, rows, users, go, open }: { child: string; rows: Row[]; users: Person[]; go: (page: string) => void; open: (r: Row) => void }) {
  const locale = activeLocale().startsWith("ar") ? "ar-EG" : "en-GB";
  const when = (iso?: string) => (iso ? new Date(iso).toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
  const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : "—");
  const name = users.find((u) => u.id === child)?.name || tx("Child");
  const now = Date.now();
  const enrolled = rows.filter((r) => r.kind === "enrollment" && r.student === child && r.status === "Active");
  const courses = enrolled.map((e) => rows.find((r) => r.kind === "course" && r.id === e.course)).filter(Boolean) as Row[];
  const ids = new Set(courses.map((c) => c.id));
  const sessions = rows.filter((r) => r.kind === "session" && ids.has(r.course!) && !r.archived);
  const upcoming = sessions.filter((s) => s.status === "Scheduled" && Date.parse(s.end || s.start!) > now).sort((a, b) => a.start!.localeCompare(b.start!));
  const marks = rows.filter((r) => r.kind === "attendance" && r.student === child && !r.archived).sort((a, b) => b.created.localeCompare(a.created));
  const present = marks.filter((r) => r.status === "Present");
  const absent = marks.filter((r) => r.status === "Absent");
  const hoursOf = (r: Row) => {
    const s = rows.find((x) => x.id === r.ref);
    return s?.start && s.end ? (Date.parse(s.end) - Date.parse(s.start)) / 36e5 : 0;
  };
  const attendedHours = present.reduce((v, r) => v + hoursOf(r), 0);
  const plans = rows.filter((r) => r.kind === "subscription" && r.student === child && r.status === "Active" && r.mode === "Classes" && Date.parse(r.end!) > now);
  const remaining = Math.max(0, plans.reduce((v, r) => v + Number(r.hours || 0), 0) - present.filter((m) => plans.some((p) => p.created <= (rows.find((x) => x.id === m.ref)?.start || ""))).reduce((v, r) => v + hoursOf(r), 0));
  const grades = [
    ...rows.filter((r) => r.kind === "evaluation" && r.student === child).map((r) => ({ title: r.title, score: r.score, at: r.created, what: "Evaluation" })),
    ...rows.filter((r) => r.kind === "submission" && r.student === child && r.score != null).map((r) => ({ title: r.title, score: r.score, at: r.created, what: rows.find((x) => x.id === r.ref)?.kind === "quiz" ? "Exam" : "Assignment" })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const average = grades.length ? Math.round(grades.reduce((v, g) => v + Number(g.score || 0), 0) / grades.length) : null;
  const certs = rows.filter((r) => r.kind === "certificate" && r.student === child);
  const boards = rows.filter((r) => r.kind === "boardshare" && r.student === child);
  const progress = courses.map((c) => ({ c, p: courseProgress(c, rows, child) }));
  const level = (c: Row) => [tx(c.program || ""), c.level ? tx(c.level) : ""].filter(Boolean).join(" · ");
  const download = () =>
    pdf("report-" + name.replace(/\s+/g, "-") + "-" + new Date().toISOString().slice(0, 10), tx("Learner report") + " · " + name, tx("Up to") + " " + day(new Date().toISOString()), [
      { heading: tx("Summary"), head: [tx("Classes attended"), tx("Absences"), tx("Hours attended"), tx("Remaining hours"), tx("Average mark"), tx("Certificates")], rows: [[present.length, absent.length, attendedHours.toFixed(1), remaining.toFixed(1), average == null ? "—" : average + "%", certs.length]] },
      { heading: tx("Levels and progress"), head: [tx("Course"), tx("Level"), tx("Progress"), tx("Status")], rows: progress.map(({ c, p }) => [c.title, level(c), p.pct + "%", tx(p.state)]) },
      { heading: tx("Upcoming classes"), head: [tx("When"), tx("Class")], rows: upcoming.slice(0, 15).map((s) => [when(s.start), s.title]) },
      { heading: tx("Attendance"), head: [tx("Date"), tx("Class"), tx("Status")], rows: marks.slice(0, 40).map((m) => [day(rows.find((x) => x.id === m.ref)?.start || m.created), m.title, tx(m.status)]) },
      { heading: tx("Grades and exams"), head: [tx("Type"), tx("Title"), tx("Mark"), tx("Date")], rows: grades.slice(0, 40).map((g) => [tx(g.what), g.title, g.score + "%", day(g.at)]) },
      { heading: tx("Certificates"), head: [tx("Certificate"), tx("Date")], rows: certs.map((c) => [c.title, day(c.created)]) },
    ]);
  const tile = (label: string, value: string | number, Icon: any, tone = "") => (
    <div className={"cr-tile " + tone}>
      <i>
        <Icon />
      </i>
      <span>
        <b>{value}</b>
        <small>{tx(label)}</small>
      </span>
    </div>
  );
  return (
    <section className="panel stack child-report">
      <header className="row between cr-head">
        <div className="row">
          <span className="cr-avatar">{name.trim()[0]}</span>
          <div>
            <h2 dir="auto">{name}</h2>
            <small className="muted">{courses.map((c) => c.title + (level(c) ? " · " + level(c) : "")).join(" — ") || tx("Not enrolled yet")}</small>
          </div>
        </div>
        <button type="button" className="primary" onClick={download}>
          <FileDown /> {tx("Download the report (PDF)")}
        </button>
      </header>
      <div className="cr-tiles">
        {tile("Classes attended", present.length, CheckCircle2, "good")}
        {tile("Absences", absent.length, XCircle, absent.length ? "warn" : "")}
        {tile("Hours attended", attendedHours.toFixed(1), Clock3)}
        {tile("Remaining hours", remaining.toFixed(1), Clock3)}
        {tile("Average mark", average == null ? "—" : average + "%", Star)}
        {tile("Certificates", certs.length, FileBadge)}
      </div>
      <div className="cr-grid">
        <div className="cr-box">
          <h3>
            <CalendarDays /> {tx("Upcoming classes")}
          </h3>
          {upcoming.slice(0, 6).map((s) => (
            <div key={s.id} className="cr-line">
              <button type="button" className="plain" onClick={() => open(s)}>
                <b>{when(s.start)}</b> <span dir="auto">{s.title}</span>
              </button>
              <RoomTag rows={rows} id={s.room} />
            </div>
          ))}
          {!upcoming.length && <p className="empty">{tx("No upcoming classes")}</p>}
        </div>
        <div className="cr-box">
          <h3>
            <GraduationCap /> {tx("Levels and progress")}
          </h3>
          {progress.map(({ c, p }) => (
            <div key={c.id} className="cr-prog">
              <div className="row between">
                <span dir="auto">{c.title}</span>
                <b>{p.pct}%</b>
              </div>
              <div className="cr-bar">
                <span style={{ width: p.pct + "%" }} />
              </div>
            </div>
          ))}
          {!progress.length && <p className="empty">{tx("Not enrolled yet")}</p>}
        </div>
        <div className="cr-box">
          <h3>
            <CheckCircle2 /> {tx("Attendance")}
          </h3>
          {marks.slice(0, 6).map((m) => (
            <div key={m.id} className="cr-line">
              <span dir="auto">{m.title}</span>
              <span className={"tag " + m.status}>{tx(m.status)}</span>
            </div>
          ))}
          {!marks.length && <p className="empty">{tx("No attendance yet")}</p>}
        </div>
        <div className="cr-box">
          <h3>
            <Star /> {tx("Grades and exams")}
          </h3>
          {grades.slice(0, 6).map((g, i) => (
            <div key={i} className="cr-line">
              <span dir="auto">
                <small>{tx(g.what)}</small> {g.title}
              </span>
              <b>{g.score}%</b>
            </div>
          ))}
          {!grades.length && <p className="empty">{tx("No grades yet")}</p>}
        </div>
      </div>
      <ReadingResults rows={rows} users={users} child={child} />
      <div className="row cr-links">
        <button type="button" onClick={() => go("Lesson board")}>
          <Presentation /> {tx("Shared lesson boards")} ({boards.length})
        </button>
        <button type="button" onClick={() => go("Certificates")}>
          <FileBadge /> {tx("Certificates")} ({certs.length})
        </button>
      </div>
    </section>
  );
}
