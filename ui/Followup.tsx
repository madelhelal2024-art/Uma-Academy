"use client";
// Following a learner between classes: progress notes (lesson, memorisation,
// mark, strengths, what to improve, homework) and behaviour notes. Teachers
// write them, the office and the administration follow them, and parents
// read and answer.
import { useState } from "react";
import { LockOpen, Pencil, Plus, Reply } from "lucide-react";
import { tx } from "./i18n";
import { cairoDay, type Row } from "../lib/domain";
import { BEHAVIOR_STATES, BEHAVIOR_TYPES, HOMEWORK_STATES, reportClosed } from "../lib/followup";
import { gradeOf } from "../lib/results";
import { MarksLine, PrintReports, ReportDetails, ReportForm } from "./Report";
import { Form, Search, Table, byName, dayText, nameIn, words, type Field, type Person, type Send } from "./Parts";

type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: Send };
const today = () => cairoDay(Date.now());
const DATE: Field = { k: "start", label: "Date", type: "date", max: today() };
const needsFollowing = (v: Record<string, any>) => v.mode !== BEHAVIOR_TYPES[0];

export default function FollowUp({ rows, users, me, busy, send }: Props) {
  const behavior = rows.some((r) => r.kind === "behavior"),
    family = me.role === "parent" || me.role === "student",
    writes = me.role === "teacher" || me.role === "admin";
  const tabs = me.role === "secretary" ? ["Behaviour"] : me.role === "student" || (me.role === "parent" && !behavior) ? ["Progress notes"] : ["Progress notes", "Behaviour"];
  const [picked, setTab] = useState(tabs[0]);
  const tab = tabs.includes(picked) ? picked : tabs[0];
  const kind = tab === "Behaviour" ? "behavior" : "progress";
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<"" | "new" | Row>("");
  const [answer, setAnswer] = useState<Row | null>(null);
  const [unlock, setUnlock] = useState<Row | null>(null);
  const opens = me.role === "admin" || me.role === "head";
  const word = find.trim().toLowerCase();
  const list = rows
    .filter((r) => r.kind === kind && (!word || nameIn(users, r.student).toLowerCase().includes(word)))
    .sort((a, b) => Number(b.status === "Open") - Number(a.status === "Open") || b.start!.localeCompare(a.start!) || b.created.localeCompare(a.created));
  const course = (id?: string) => rows.find((r) => r.kind === "course" && r.id === id)?.title || "";
  const who = (r: Row) => <span dir="auto"><b>{nameIn(users, r.student)}</b><small className="under">{course(r.course)}</small></span>;
  const reply = (r: Row) =>
    r.response ? (
      <span dir="auto">{r.response}<small className="under">{dayText(r.respondedAt)}</small></span>
    ) : me.role === "parent" ? (
      <button type="button" aria-label={tx("Write a reply") + " · " + nameIn(users, r.student) + " · " + dayText(r.start)} onClick={() => setAnswer(r)}><Reply /> {tx("Write a reply")}</button>
    ) : "—";
  // One learner's reports together: a family's child, or the one searched for.
  const people = [...new Set(list.map((r) => r.student!))];
  const one = kind === "progress" && people.length === 1 ? people[0] : "";
  const pick = (t: string) => { setTab(t); setOpen(""); setAnswer(null); };
  return (
    <div className="stack follow-up">
      {tabs.length > 1 && (
        <div className="seg" role="group" aria-label={tx("Follow-up")}>
          {tabs.map((t) => <button key={t} type="button" className={tab === t ? "selected" : ""} aria-pressed={tab === t} onClick={() => pick(t)}>{tx(t)}</button>)}
        </div>
      )}
      {open && kind === "progress" && <ReportForm key={open === "new" ? "new" : open.id} old={open === "new" ? undefined : open} rows={rows} users={users} busy={busy} send={send} close={() => setOpen("")} />}
      {open === "new" && kind === "behavior" && <BehaviorForm rows={rows} users={users} busy={busy} send={send} close={() => setOpen("")} />}
      {open && open !== "new" && kind === "behavior" && (
        <section className="panel stack">
          <p dir="auto"><b>{nameIn(users, open.student)}</b> · {open.body}</p>
          <ShareForm key={open.id} note={open} busy={busy} send={send} close={() => setOpen("")} />
        </section>
      )}
      {unlock && (
        <section className="panel">
          <Form key={unlock.id} title="Open the report for a day" label="Open for changes" busy={busy} cancel={() => setUnlock(null)} fields={[{ k: "reason", label: "Reason" }]} save={(v) => send({ action: "progressUnlock", id: unlock.id, ...v })} />
        </section>
      )}
      {answer && (
        <section className="panel">
          <Form key={answer.id} title="Answer the note" label="Send" busy={busy} cancel={() => setAnswer(null)} fields={[{ k: "body", label: "Text of the reply", type: "area" }]} save={(v) => send({ action: "followReply", id: answer.id, ...v })} />
        </section>
      )}
      <section className="panel stack">
        <div className="row between">
          <h2>{tx(tab)}</h2>
          <div className="row file-filter">
            {!family && <Search value={find} set={setFind} label="Search by name" />}
            {writes && <button type="button" className="primary" onClick={() => setOpen("new")}><Plus /> {tx(kind === "progress" ? "Write a class report" : "Add a note")}</button>}
            {one && <PrintReports list={list} name={nameIn(users, one)} label="All reports in one PDF" />}
          </div>
        </div>
        {kind === "progress" && (family ? people : one ? [one] : []).map((id) => <div key={id}>{people.length > 1 && <b dir="auto">{nameIn(users, id)}</b>}<MarksLine list={list.filter((r) => r.student === id)} /></div>)}
        {kind === "progress" ? (
          <Table
            head={["Learner", "Date", "Lesson or skill", "Mark", "Strengths", "Needs improvement", "Homework", "Parent's answer", "Actions"]} empty="No notes yet"
            rows={list.map((r) => ({
              key: r.id,
              cells: [
                who(r), <span><span className="day">{dayText(r.start)}</span><small className="under" dir="auto">{nameIn(users, r.author)}</small></span>,
                <span dir="auto">{r.title}{r.category && <small className="under">{r.category}</small>}<ReportDetails r={r} /></span>,
                r.score != null ? <span><bdi dir="ltr">{r.score}/100</bdi><small className="under">{tx(gradeOf(r.score))}</small></span> : "—",
                <span dir="auto">{r.body || "—"}</span>, <span dir="auto">{r.notes || "—"}</span>,
                <span dir="auto">{r.goals || "—"}{r.mode !== HOMEWORK_STATES[0] && <small className="under">{tx("Last homework")}: {tx(r.mode!)}</small>}</span>,
                reply(r),
                <span className="row tight">
                  {writes && (me.role === "admin" || !reportClosed(r)) && <button type="button" aria-label={tx("Edit") + " · " + nameIn(users, r.student) + " · " + r.title} onClick={() => setOpen(r)}><Pencil /> {tx("Edit")}</button>}
                  {opens && reportClosed(r) && <button type="button" aria-label={tx("Open for changes") + " · " + nameIn(users, r.student) + " · " + r.title} onClick={() => setUnlock(r)}><LockOpen /> {tx("Open for changes")}</button>}
                  <PrintReports list={[r]} name={nameIn(users, r.student)} label="PDF" />
                  {!!r.edits?.length && <small className="under" dir="auto">{tx("Changed after closing")}: {nameIn(users, r.edits.at(-1)!.by)} · {r.edits.at(-1)!.reason}</small>}
                </span>,
              ],
            }))}
          />
        ) : (
          <Table
            head={["Learner", "Date", "Type", "What happened", "What was done", ...(family ? [] : ["Status"]), "Parent's answer", ...(family ? [] : ["Actions"])]} empty="No notes yet"
            rows={list.map((r) => ({
              key: r.id,
              cells: [
                who(r), <span><span className="day">{dayText(r.start)}</span><small className="under" dir="auto">{nameIn(users, r.author)}</small></span>,
                <span className={"tag " + (r.mode === BEHAVIOR_TYPES[0] ? "ok" : "Pending")}>{tx(r.mode!)}</span>,
                <span dir="auto">{r.body}</span>, <span dir="auto">{r.notes || "—"}</span>,
                ...(family ? [] : [
                  <span>{tx(r.status === "Open" ? "New case" : r.status)}{r.due && <small className="under">{tx("Look again on")}<br />{dayText(r.due)}</small>}{r.audience === "parents" && <small className="under">{tx("Shared with the parents")}</small>}</span>,
                ]),
                reply(r),
                ...(family ? [] : [<button type="button" aria-label={tx("Follow the case") + " · " + nameIn(users, r.student)} onClick={() => setOpen(r)}><Pencil /> {tx("Follow the case")}</button>]),
              ],
            }))}
          />
        )}
        {kind === "behavior" && !family && <small className="muted">{tx("Describe what happened, not the child. Parents see a note only after it is shared with them.")}</small>}
      </section>
    </div>
  );
}

// The group, then one of its learners.
function Who({ rows, users, course, student, set }: { rows: Row[]; users: Person[]; course: string; student: string; set: (course: string, student: string) => void }) {
  const courses = rows.filter((r) => r.kind === "course" && r.status === "Published" && rows.some((e) => e.kind === "enrollment" && e.course === r.id && e.status === "Active")).sort((a, b) => a.title.localeCompare(b.title));
  const learners = users.filter((u) => rows.some((e) => e.kind === "enrollment" && e.course === course && e.student === u.id && e.status === "Active")).sort(byName);
  return (
    <div className="columns">
      <label>
        {tx("Group")}
        <select value={course} onChange={(e) => set(e.target.value, "")}>
          <option value="">{tx("Choose…")}</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </label>
      <label>
        {tx("Learner")}
        <select value={student} onChange={(e) => set(course, e.target.value)}>
          <option value="">{tx("Choose…")}</option>
          {learners.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
      </label>
    </div>
  );
}
type FormProps = { rows: Row[]; users: Person[]; busy: boolean; send: Send; close: () => void };
function BehaviorForm({ rows, users, busy, send, close }: FormProps) {
  const [[course, student], set] = useState(["", ""]);
  const [share, setShare] = useState(false);
  return (
    <section className="panel stack">
      <h2>{tx("A new behaviour note")}</h2>
      <Who rows={rows} users={users} course={course} student={student} set={(c, s) => set([c, s])} />
      <label className="check"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> {tx("Share with the parents now")}</label>
      <Form
        init={{ start: today() }} busy={busy || !student} cancel={close}
        fields={[
          { k: "mode", label: "Type", type: "select", options: words(BEHAVIOR_TYPES) }, DATE,
          { k: "body", label: "What happened", type: "area", hint: "Describe what you saw, without judging the child." },
          { k: "notes", label: "What was done", type: "area", optional: true },
          { k: "due", label: "Look again on", type: "date", optional: true, show: needsFollowing },
        ]}
        save={(v) => send({ action: "behaviorSave", course, student, share, ...v })}
      />
    </section>
  );
}
function ShareForm({ note, busy, send, close }: { note: Row; busy: boolean; send: Send; close: () => void }) {
  const [share, setShare] = useState(false);
  return (
    <>
      {note.audience !== "parents" && <label className="check"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> {tx("Share with the parents now")}</label>}
      <Form
        title="Follow the case" busy={busy} cancel={close} init={{ ...note, mode: note.status }}
        fields={[
          { k: "status", label: "Status", type: "select", options: BEHAVIOR_STATES.map((x) => [x, tx(x === "Open" ? "New case" : x)]) },
          { k: "notes", label: "What was done", type: "area", optional: true },
          { k: "due", label: "Look again on", type: "date", optional: true, show: (v) => v.status !== "Closed" },
        ]}
        save={(v) => send({ action: "behaviorFollow", id: note.id, share, ...v })}
      />
    </>
  );
}
