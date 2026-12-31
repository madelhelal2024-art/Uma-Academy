"use client";
// The timetable of a day as the academy writes it: a column for each time, a
// line for each classroom. The administration and the heads change a class
// from here: another teacher, classroom or time, once or from now on.
import { useState } from "react";
import { CalendarClock, X } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { cairoDay, roomLabel, type Row } from "../lib/domain";
import { SCOPES, laterOnes, weekOf } from "../lib/timetable";
import { DayPicker, dayOf, hour, openRooms } from "./Rooms";
import { byName, dayText, nameIn, type Person, type Send } from "./Parts";

type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: Send };
const pad = (n: number) => String(n).padStart(2, "0");
const local = (iso: string) => { const d = new Date(iso); return dayOf(d) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
export default function Timetable({ rows, users, me, busy, send }: Props) {
  const changes = me.role === "admin" || me.role === "head";
  const [day, setDay] = useState(() => cairoDay(Date.now()));
  const [open, setOpen] = useState("");
  const course = (id?: string) => rows.find((r) => r.kind === "course" && r.id === id)?.title || "—";
  const list = rows.filter((r) => r.kind === "session" && !r.archived && r.status !== "Cancelled" && r.start && cairoDay(r.start) === day).sort((a, b) => a.start!.localeCompare(b.start!));
  // Classes that begin together share a column.
  const slots = [...new Set(list.map((s) => s.start!))];
  const used = new Set(list.map((s) => s.room));
  const rooms = [...openRooms(rows), ...rows.filter((r) => r.kind === "room" && r.status !== "Active" && used.has(r.id))];
  const lines: { id?: string; label: string }[] = [...rooms.map((r) => ({ id: r.id, label: roomLabel(r) })), ...(list.some((s) => !rooms.some((r) => r.id === s.room)) ? [{ id: undefined, label: tx("No classroom yet") }] : [])];
  const current = list.find((s) => s.id === open);
  return (
    <div className="stack">
      <section className="panel stack">
        <DayPicker day={day} set={(d) => { setDay(d); setOpen(""); }} />
        <div className="seg" role="group" aria-label={tx("Days of the week")}>
          {weekOf(day).map((d) => <button key={d} type="button" className={d === day ? "selected" : ""} aria-pressed={d === day} onClick={() => { setDay(d); setOpen(""); }}>{new Date(d + "T12:00:00Z").toLocaleDateString(activeLocale(), { weekday: "short", day: "numeric", timeZone: "UTC" })}</button>)}
        </div>
      </section>
      {current && changes && <Change key={current.id} s={current} rows={rows} users={users} busy={busy} send={send} close={() => setOpen("")} title={course(current.course)} />}
      <section className="panel">
        {!list.length ? <p className="empty">{tx("No classes on this date")}</p> : (
          <div className="scroll" tabIndex={0} role="region" aria-label={tx("Timetable") + " · " + dayText(day)}>
            <table className="timetable">
              <thead><tr><th scope="col">{tx("Classroom")}</th>{slots.map((t) => <th scope="col" key={t}>{hour(t)}</th>)}</tr></thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id || "none"}>
                    <th scope="row" dir="auto">{l.label}</th>
                    {slots.map((t) => (
                      <td key={t}>
                        {list.filter((s) => s.start === t && (l.id ? s.room === l.id : !rooms.some((r) => r.id === s.room))).map((s) => {
                          const inside = <><b dir="auto">{nameIn(users, s.teacher)}</b><span dir="auto">{course(s.course)}</span><small>{hour(s.start)} – {hour(s.end)}</small>{s.regular && <small>{tx("Covering for")} {nameIn(users, s.regular)}</small>}</>;
                          return changes && s.status === "Scheduled"
                            ? <button key={s.id} type="button" className={"slot" + (open === s.id ? " on" : "")} aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? "" : s.id)}>{inside}</button>
                            : <div key={s.id} className="slot">{inside}</div>;
                        })}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {changes && !!list.length && <small className="muted">{tx("Choose a class to change its teacher, classroom or time.")}</small>}
      </section>
    </div>
  );
}
function Change({ s, rows, users, busy, send, close, title }: { s: Row; rows: Row[]; users: Person[]; busy: boolean; send: Send; close: () => void; title: string }) {
  const [v, set] = useState({ teacher: s.teacher || "", room: s.room || "", start: local(s.start!), end: local(s.end!), scope: SCOPES[0], reason: "" });
  const [cancel, setCancel] = useState(false);
  const teachers = users.filter((u) => u.role === "teacher" && u.enabled !== false).sort(byName);
  const taken = (test: (x: Row) => boolean) => rows.some((x) => x.kind === "session" && x.id !== s.id && x.status !== "Cancelled" && !x.archived && test(x) && new Date(v.start).toISOString() < x.end! && new Date(v.end).toISOString() > x.start!);
  const valid = !!v.start && !!v.end && v.end > v.start;
  const count = laterOnes(rows, s).length;
  return (
    <section className="panel stack">
      <div className="row between">
        <h2 dir="auto"><CalendarClock /> {title}</h2>
        <button type="button" className="icon" aria-label={tx("Close")} onClick={close}><X /></button>
      </div>
      <form className="stack account-form" onSubmit={async (e) => {
        e.preventDefault();
        const ok = await send({ action: "classChange", id: s.id, scope: v.scope, reason: v.reason, ...(cancel ? { cancel: true } : { teacher: v.teacher, room: v.room, start: v.start === local(s.start!) ? undefined : new Date(v.start).toISOString(), end: v.end === local(s.end!) ? undefined : new Date(v.end).toISOString() }) });
        if (ok) close();
      }}>
        {!cancel && (
          <div className="columns">
            <label>{tx("Teacher")}
              <select required value={v.teacher} onChange={(e) => set({ ...v, teacher: e.target.value })}>
                {!teachers.some((u) => u.id === v.teacher) && <option value={v.teacher}>{v.teacher ? nameIn(users, v.teacher) : tx("Choose…")}</option>}
                {teachers.map((u) => <option key={u.id} value={u.id}>{u.name}{valid && taken((x) => x.teacher === u.id) ? " · " + tx("has a class then") : ""}</option>)}
              </select>
            </label>
            <label>{tx("Classroom")}
              <select value={v.room} onChange={(e) => set({ ...v, room: e.target.value })}>
                {!v.room && <option value="">{tx("Choose a classroom")}</option>}
                {openRooms(rows).map((r) => <option key={r.id} value={r.id}>{roomLabel(r)}{valid && taken((x) => x.room === r.id) ? " · " + tx("in use then") : ""}</option>)}
              </select>
            </label>
            <label>{tx("Starts")}<input required type="datetime-local" dir="ltr" value={v.start} onChange={(e) => set({ ...v, start: e.target.value })} /></label>
            <label>{tx("Ends")}<input required type="datetime-local" dir="ltr" min={v.start} value={v.end} onChange={(e) => set({ ...v, end: e.target.value })} /></label>
          </div>
        )}
        <div className="columns">
          <label>{tx("Applies to")}
            <select value={v.scope} onChange={(e) => set({ ...v, scope: e.target.value })}>
              <option value={SCOPES[0]}>{tx(SCOPES[0])}</option>
              {count > 1 && <option value={SCOPES[1]}>{tx(SCOPES[1])} ({count})</option>}
            </select>
          </label>
          <label>{tx("Reason")} {!cancel && tx("(optional)")}<input dir="auto" required={cancel} maxLength={300} value={v.reason} onChange={(e) => set({ ...v, reason: e.target.value })} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={cancel} onChange={(e) => setCancel(e.target.checked)} /> {tx("Cancel the class instead")}</label>
        <small className="muted">{tx("The learners, their parents and the teachers are told at once.")}</small>
        <div className="row"><button className="primary" disabled={busy || (!cancel && !valid)}>{tx(cancel ? "Cancel the class" : "Save the change")}</button></div>
      </form>
    </section>
  );
}
