"use client";
// The month's attendance of one group on one sheet: a learner in each line, a
// day in each column, and the totals. It is filled from the attendance the
// teachers take in class; nothing is typed here.
import { useState } from "react";
import { FileDown } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { ATTENDANCE, SHIFTS, cairoDay, cairoMonth, came, shiftOf, type Row } from "../lib/domain";
import { byName, nameIn, toExcel, words, type Person } from "./Parts";

const MARK: Record<string, [string, string]> = { Present: ["P", "ح"], Late: ["L", "ت"], Absent: ["A", "غ"], Excused: ["E", "ع"] };
const lastMonth = () => {
  const d = new Date(cairoMonth(Date.now()) + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};
export default function MonthSheet({ rows, users, attendance }: { rows: Row[]; users: Person[]; attendance: Row[] }) {
  const ar = activeLocale().startsWith("ar");
  const thisMonth = cairoMonth(Date.now()), before = lastMonth();
  const [month, setMonth] = useState(thisMonth);
  const [shift, setShift] = useState("");
  const [picked, setCourse] = useState("");
  const held = rows.filter((r) => r.kind === "session" && r.start && !r.archived && r.status !== "Cancelled" && Date.parse(r.start) <= Date.now() && cairoMonth(r.start) === month && (!shift || shiftOf(r.start) === shift));
  const courses = rows.filter((r) => r.kind === "course" && held.some((s) => s.course === r.id)).sort((a, b) => a.title.localeCompare(b.title));
  const course = courses.find((c) => c.id === picked) || courses[0];
  const classes = held.filter((s) => s.course === course?.id).sort((a, b) => a.start!.localeCompare(b.start!));
  const count = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
  const days = Array.from({ length: count }, (_, i) => month + "-" + String(i + 1).padStart(2, "0"));
  const onDay = new Map(days.map((d) => [d, classes.filter((s) => cairoDay(s.start!) === d)]));
  const ids = new Set(classes.map((s) => s.id));
  const marks = new Map(attendance.filter((a) => ids.has(a.ref!)).map((a) => [a.ref + a.student!, a]));
  const people = new Set([...rows.filter((r) => r.kind === "enrollment" && r.course === course?.id && r.status === "Active").map((r) => r.student!), ...[...marks.values()].map((a) => a.student!)]);
  const lines = users.filter((u) => people.has(u.id)).sort(byName).map((u) => {
    const mine = classes.map((s) => marks.get(s.id + u.id)).filter(Boolean) as Row[];
    return {
      u,
      cells: days.map((d) => onDay.get(d)!.map((s) => marks.get(s.id + u.id)?.status || "")),
      totals: ATTENDANCE.map((x) => mine.filter((a) => a.status === x).length),
      rate: mine.length ? Math.round((mine.filter(came).length * 100) / mine.length) + "%" : "—",
    };
  });
  const letter = (x: string) => (x ? MARK[x][ar ? 1 : 0] : "·");
  const totalsHead = [...ATTENDANCE, "Rate"];
  const label = (m: string) => new Date(m + "-15T12:00:00Z").toLocaleDateString(activeLocale(), { month: "long", year: "numeric" });
  const shifts = [...new Set(classes.map((s) => shiftOf(s.start!)))];
  return (
    <section className="panel stack month-sheet">
      <div className="row between">
        <h2>{tx("Monthly attendance")}</h2>
        <button type="button" disabled={!lines.length} onClick={() => toExcel("attendance-" + month, ["Learner", ...days.map((d) => String(+d.slice(8))), ...totalsHead], lines.map((l) => [l.u.name, ...l.cells.map((c) => c.map((x) => (x ? tx(x) : "")).filter(Boolean).join(" / ")), ...l.totals, l.rate]))}>
          <FileDown /> {tx("Export to Excel")}
        </button>
      </div>
      <div className="row account-form">
        <label>
          {tx("Month")}
          <select value={month} onChange={(e) => setMonth(e.target.value)}>
            {[thisMonth, before].map((m) => <option key={m} value={m}>{label(m)}</option>)}
          </select>
        </label>
        <label>
          {tx("Shift")}
          <select value={shift} onChange={(e) => setShift(e.target.value)}>
            <option value="">{tx("Both shifts")}</option>
            {words(SHIFTS).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label>
          {tx("Group")}
          <select value={course?.id || ""} disabled={!courses.length} onChange={(e) => setCourse(e.target.value)}>
            {!courses.length && <option value="">—</option>}
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
      </div>
      {!lines.length ? (
        <p className="empty">{tx("No classes were held in this month")}</p>
      ) : (
        <>
          <p className="muted" dir="auto">{tx("Teacher")}: {nameIn(users, course!.teacher)} · {shifts.map((x) => tx(x)).join(" · ")} · {classes.length} {tx("classes held")}</p>
          <div className="scroll" tabIndex={0} role="region" aria-label={tx("Monthly attendance") + " · " + course!.title}>
            <table className="attendance-grid">
              <thead>
                <tr>
                  <th scope="col">{tx("Learner")}</th>
                  {days.map((d) => (
                    <th scope="col" key={d} className={onDay.get(d)!.length ? "held" : ""}>
                      {+d.slice(8)} <small>{new Date(d + "T12:00:00Z").toLocaleDateString(activeLocale(), { weekday: ar ? "narrow" : "short" }).slice(0, 2)}</small>
                    </th>
                  ))}
                  {totalsHead.map((h) => <th scope="col" key={h}>{tx(h)}</th>)}
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.u.id}>
                    <th scope="row" dir="auto">{l.u.name}</th>
                    {l.cells.map((c, i) => (
                      <td key={i} className={"cell " + (c.length === 1 ? c[0] : "")} title={c.map((x) => tx(x || "Not marked")).join(" / ") || undefined}>
                        {c.map((x) => letter(x)).join(" ")}
                      </td>
                    ))}
                    {l.totals.map((n, i) => <td key={ATTENDANCE[i]} className="cell">{n}</td>)}
                    <td className="cell">{l.rate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small className="muted">
            {ATTENDANCE.map((x) => letter(x) + " " + tx(x)).join(" · ")} · “·” {tx("Not marked")}. {tx("The rate counts present and late; excused is counted apart.")}
          </small>
        </>
      )}
    </section>
  );
}
