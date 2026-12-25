"use client";
// The office: the day's follow-up (did the teacher come, was the attendance
// taken), registering learners, the departments, a head's page, and what the
// administration sees of the secretariat's and the heads' work.
import { useEffect, useMemo, useState } from "react";
import { BellRing, Building2, CheckCircle2, ClipboardCheck, Clock3, Pencil, Plus, UserCheck, UserPlus, UserX, X } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { SHIFTS, came, programs, roomLabel, shiftOf, type Row } from "../lib/domain";
import { DayPicker, RoomTag, dayOf, groupsOf, hour } from "./Rooms";

type Person = { id: string; name: string; role: string; email?: string; enabled?: boolean };
type Send = (p: any) => Promise<boolean>;
type Base = { rows: Row[]; users: Person[] };
const EARLY = 15 * 60000;
const CHECKS: [string, any][] = [
  ["On time", UserCheck],
  ["Late", Clock3],
  ["Absent", UserX],
];
const tone: Record<string, string> = { "On time": "ok", Late: "Pending", Absent: "off" };
const nameIn = (users: Person[], id?: string) => users.find((u) => u.id === id)?.name || "—";
const when = (v?: string) =>
  v ? new Date(v).toLocaleString(activeLocale(), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";
function useNow() {
  const [now, set] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return now;
}
const activeLearners = (rows: Row[], course?: string) =>
  new Set(rows.filter((r) => r.kind === "enrollment" && r.course === course && r.status === "Active").map((r) => r.student));

// Every class of a day with its classroom, teacher and attendance. The
// secretariat records whether the teacher came; a head and the
// administration read the same board.
export function DayBoard({ rows, users, attendance, busy, send, act, home }: Base & { attendance: Row[]; busy: boolean; send: Send; act: boolean; home?: boolean }) {
  const now = useNow();
  const [day, setDay] = useState(() => dayOf(new Date()));
  const [only, setOnly] = useState("");
  const [shift, setShift] = useState("");
  const course = (id?: string) => rows.find((r) => r.kind === "course" && r.id === id)?.title || "";
  const list = rows
    .filter((r) => r.kind === "session" && !r.archived && r.status !== "Cancelled" && r.start && dayOf(new Date(r.start)) === day && (!shift || shiftOf(r.start) === shift))
    .sort((a, b) => a.start!.localeCompare(b.start!))
    .map((s) => {
      const learners = activeLearners(rows, s.course);
      const marks = attendance.filter((a) => a.ref === s.id);
      const started = Date.parse(s.start!) <= now;
      return {
        s,
        learners: learners.size,
        marked: marks.length,
        present: marks.filter(came).length,
        started,
        running: started && Date.parse(s.end!) > now,
        missing: started && !!learners.size && !marks.length,
        check: rows.find((r) => r.kind === "classcheck" && r.ref === s.id),
        reminders: rows.filter((r) => r.kind === "reminder" && r.ref === s.id),
      };
    });
  const groups: [string, (x: (typeof list)[number]) => boolean, any][] = [
    ["Classes today", () => true, ClipboardCheck],
    ["Running now", (x) => x.running, Clock3],
    ["Attendance not taken", (x) => x.missing, BellRing],
    ["Teacher late or absent", (x) => ["Late", "Absent"].includes(x.check?.status || ""), UserX],
  ];
  const shown = list.filter(groups.find(([k]) => k === only)?.[1] || (() => true));
  return (
    <div className="stack day-board">
      <div className="panel row between">
        <DayPicker day={day} set={setDay} />
        <select aria-label={tx("Shift")} value={shift} onChange={(e) => setShift(e.target.value)}>
          <option value="">{tx("Both shifts")}</option>
          {SHIFTS.map((x) => <option key={x} value={x}>{tx(x)}</option>)}
        </select>
      </div>
      {!home && <div className="figures">
        {groups.map(([k, test, Icon]) => (
          <button key={k} type="button" className={"figure-btn" + (only === k ? " on" : "")} aria-pressed={only === k} onClick={() => setOnly(only === k ? "" : k)}>
            <small>
              <Icon /> {tx(day === dayOf(new Date()) || k !== "Classes today" ? k : "Classes")}
            </small>
            <strong>{list.filter(test).length}</strong>
          </button>
        ))}
      </div>}
      <section className="panel">
        {!shown.length ? (
          <p className="empty">{tx("No classes on this date")}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>{tx("Time")}</th>
                  <th>{tx("Classroom")}</th>
                  <th>{tx("Teacher")}</th>
                  <th>{tx("Learners' attendance")}</th>
                  <th>{tx("Teacher's arrival")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={x.s.id}>
                    <td>
                      <b>{hour(x.s.start)}</b> – {hour(x.s.end)}
                      <small className="under">{tx(shiftOf(x.s.start!))}</small>
                    </td>
                    <td>
                      <RoomTag rows={rows} id={x.s.room} />
                    </td>
                    <td>
                      <b dir="auto">{nameIn(users, x.s.teacher)}</b>
                      <small className="under" dir="auto">{course(x.s.course)}</small>
                    </td>
                    <td>
                      {x.marked ? (
                        <span className="tag ok">
                          <CheckCircle2 /> {tx("Taken")} · {x.present} / {x.marked} {tx("present")}
                        </span>
                      ) : x.missing ? (
                        <span className="row tight">
                          <span className="tag off">{tx("Not taken yet")}</span>
                          {act && (
                            <button type="button" disabled={busy} onClick={() => send({ action: "remindTeacher", id: x.s.id })}>
                              <BellRing /> {tx("Remind the teacher")}
                            </button>
                          )}
                        </span>
                      ) : (
                        <span className="muted">{x.learners ? tx("Not started yet") : tx("No learners in this course yet")}</span>
                      )}
                      {!!x.reminders.length && (
                        <small className="under">
                          {tx("Reminded")} {x.reminders.length}× · {hour(x.reminders[0].created)}
                        </small>
                      )}
                    </td>
                    <td>
                      {act ? (
                        <div className="row tight attendance-choice" role="group" aria-label={tx("Teacher's arrival") + " · " + nameIn(users, x.s.teacher)}>
                          {CHECKS.map(([v, Icon]) => (
                            <button
                              key={v}
                              type="button"
                              className={x.check?.status === v ? "primary" : ""}
                              aria-pressed={x.check?.status === v}
                              disabled={busy || Date.parse(x.s.start!) - EARLY > now}
                              onClick={() => send({ action: "classCheck", id: x.s.id, status: v })}
                            >
                              <Icon /> {tx(v === "Absent" ? "Did not come" : v)}
                            </button>
                          ))}
                        </div>
                      ) : x.check ? (
                        <span className={"tag " + tone[x.check.status]}>{tx(x.check.status === "Absent" ? "Did not come" : x.check.status)}</span>
                      ) : (
                        <span className="muted">{tx("Not recorded")}</span>
                      )}
                      {x.check && (
                        <small className="under" dir="auto">
                          {nameIn(users, x.check.author)} · {hour(x.check.updated)}
                        </small>
                      )}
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

// A password the family replaces from the welcome message.
const freshPassword = () => {
  const set = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint32Array(14))].map((n) => set[n % set.length]).join("");
};
// Registering a learner: the learner, the parent and the group in one step.
// From an inquiry, the form starts with what the family already said.
export function RegisterStudent({ rows, users, admin, busy, send, lead }: Base & { admin: boolean; busy: boolean; send: Send; lead?: Row }) {
  const empty = () => ({ name: "", email: "", phone: "", password: freshPassword() });
  const [learner, setLearner] = useState(() => ({ ...empty(), name: lead?.title || "" }));
  const [parent, setParent] = useState(() => ({ ...empty(), name: lead?.guardian || "", phone: lead?.phone || "", email: lead?.email || "" }));
  const [mode, setMode] = useState("new");
  const [existing, setExisting] = useState("");
  const [course, setCourse] = useState("");
  const [about, setAbout] = useState({ program: lead?.program || programs[0], born: "", country: lead?.country || "" });
  const [done, setDone] = useState<{ name: string; email: string; password: string }[]>([]);
  const parents = users.filter((u) => u.role === "parent" && u.enabled !== false);
  const groups = groupsOf(rows);
  const recent = rows
    .filter((r) => r.kind === "registration")
    .sort((a, b) => b.created.localeCompare(a.created))
    .slice(0, 10);
  const fields = (v: ReturnType<typeof empty>, set: (x: ReturnType<typeof empty>) => void, who: string) => (
    <div className="columns">
      <label>
        {tx(who)}
        <input required dir="auto" maxLength={90} value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} />
      </label>
      <label>
        {tx("Phone")}
        <input type="tel" dir="ltr" maxLength={40} value={v.phone} onChange={(e) => set({ ...v, phone: e.target.value })} />
      </label>
      <label>
        {tx("Email (for signing in)")}
        <input required type="email" dir="ltr" value={v.email} onChange={(e) => set({ ...v, email: e.target.value })} />
      </label>
      <label>
        {tx("First password")}
        <input required dir="ltr" minLength={12} maxLength={128} autoComplete="off" value={v.password} onChange={(e) => set({ ...v, password: e.target.value })} />
      </label>
    </div>
  );
  return (
    <div className="stack register-page">
      {!!done.length && (
        <section className="panel stack" role="status">
          <h2>
            <CheckCircle2 /> {tx("Registered. Give the family these sign-in details:")}
          </h2>
          {done.map((d) => (
            <div className="pair" key={d.email}>
              <b dir="auto">{d.name}</b>
              <span dir="ltr">
                {d.email} · <code>{d.password}</code>
              </span>
            </div>
          ))}
          <small className="muted">{tx("The password is shown this once only.")}</small>
        </section>
      )}
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await send({
            action: "registerStudent",
            student: learner,
            parent: mode === "new" ? parent : mode === "existing" ? { id: existing } : undefined,
            course: (admin && course) || undefined,
            lead: lead?.id,
            ...about,
          });
          if (!ok) return;
          setDone(mode === "new" ? [learner, parent] : [learner]);
          setLearner(empty());
          setParent(empty());
          setExisting("");
          setCourse("");
          setAbout({ program: programs[0], born: "", country: "" });
        }}
      >
        <section className="panel stack">
          <h2>1 · {tx("The learner")}</h2>
          {fields(learner, setLearner, "Learner's name")}
          <div className="columns">
            <label>
              {tx("Program")}
              <select value={about.program} onChange={(e) => setAbout({ ...about, program: e.target.value })}>
                {programs.map((x) => (
                  <option key={x} value={x}>{tx(x)}</option>
                ))}
              </select>
            </label>
            <label>
              {tx("Date of birth")} {tx("(optional)")}
              <input type="date" dir="ltr" max={new Date().toLocaleDateString("en-CA")} value={about.born} onChange={(e) => setAbout({ ...about, born: e.target.value })} />
            </label>
            <label>
              {tx("Nationality")} {tx("(optional)")}
              <input dir="auto" maxLength={80} value={about.country} onChange={(e) => setAbout({ ...about, country: e.target.value })} />
            </label>
          </div>
        </section>
        <section className="panel stack">
          <h2>2 · {tx("The parent")}</h2>
          <div className="seg" role="group" aria-label={tx("The parent")}>
            {[
              ["new", "A new parent"],
              ["existing", "Already registered"],
              ["none", "No parent (adult learner)"],
            ].map(([v, label]) => (
              <button key={v} type="button" className={mode === v ? "selected" : ""} aria-pressed={mode === v} onClick={() => setMode(v)}>
                {tx(label)}
              </button>
            ))}
          </div>
          {mode === "new" && fields(parent, setParent, "Parent's name")}
          {mode === "existing" && (
            <label>
              {tx("Parent")}
              <select required value={existing} onChange={(e) => setExisting(e.target.value)}>
                <option value="">{tx("Choose…")}</option>
                {parents.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} · {u.email}
                  </option>
                ))}
              </select>
            </label>
          )}
        </section>
        {admin ? (
        <section className="panel stack">
          <h2>3 · {tx("The group")}</h2>
          <label>
            {tx("Group")} {tx("(optional)")}
            <select value={course} onChange={(e) => setCourse(e.target.value)}>
              <option value="">{tx("Choose the group later")}</option>
              {groups.map(({ c, room, taken, full }) => (
                <option key={c.id} value={c.id} disabled={full}>
                  {c.title}
                  {room ? " · " + tx("Classroom") + " " + roomLabel(room) + " · " + taken + "/" + room.capacity : ""}
                  {full ? " · " + tx("Full") : ""}
                </option>
              ))}
            </select>
          </label>
        </section>
        ) : (
          <p className="notice-line">{tx("Next, from Learner files: the documents and the level test. The group opens after the head of department approves the level.")}</p>
        )}
        <div className="row">
          <button className="primary" disabled={busy}>
            <UserPlus /> {tx("Register the student")}
          </button>
        </div>
      </form>
      <section className="panel stack">
        <h2>{tx("Latest registrations")}</h2>
        {!recent.length ? <p className="empty">{tx("No registrations yet")}</p> : <Registrations rows={rows} users={users} list={recent} />}
      </section>
    </div>
  );
}
function Registrations({ rows, users, list }: Base & { list: Row[] }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>{tx("Learner")}</th>
            <th>{tx("Parent")}</th>
            <th>{tx("Group")}</th>
            <th>{tx("Registered by")}</th>
            <th>{tx("Date")}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.id}>
              <td dir="auto">{r.title}</td>
              <td dir="auto">{r.ref ? nameIn(users, r.ref) : "—"}</td>
              <td dir="auto">{rows.find((c) => c.kind === "course" && c.id === r.course)?.title || "—"}</td>
              <td dir="auto">{nameIn(users, r.author)}</td>
              <td>{when(r.created)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// The administration's view of the secretariat: what each secretary recorded.
export function SecretariatWork({ rows, users, attendance }: Base & { attendance: Row[] }) {
  const [days, setDays] = useState(7);
  const now = useNow();
  const since = now - days * 864e5;
  const recent = (kind: string, by?: string) =>
    rows.filter((r) => r.kind === kind && Date.parse(r.updated) >= since && (!by || r.author === by));
  const held = rows.filter(
    (s) => s.kind === "session" && s.status !== "Cancelled" && !s.archived && Date.parse(s.end || s.start!) <= now && Date.parse(s.start!) >= since,
  );
  const checked = new Set(rows.filter((r) => r.kind === "classcheck").map((r) => r.ref));
  const marked = new Set(attendance.map((a) => a.ref));
  const team = users.filter((u) => u.role === "secretary");
  const log = [
    ...recent("classcheck").map((r) => ({ r, what: "Teacher's arrival", detail: nameIn(users, r.teacher) + " · " + tx(r.status === "Absent" ? "Did not come" : r.status) })),
    ...recent("reminder").map((r) => ({ r, what: "Reminder to a teacher", detail: nameIn(users, r.teacher) })),
    ...recent("leveltest").filter((r) => team.some((u) => u.id === r.author)).map((r) => ({ r, what: "Level test", detail: r.title })),
    ...recent("document").filter((r) => team.some((u) => u.id === r.author)).map((r) => ({ r, what: "Document", detail: nameIn(users, r.student) + " · " + tx(r.category!) })),
    ...recent("registration").map((r) => ({ r, what: "Student registration", detail: r.title })),
  ].sort((a, b) => b.r.updated.localeCompare(a.r.updated));
  return (
    <div className="stack">
      <div className="panel row between">
        <h2>{tx("The secretariat's follow-up")}</h2>
        <Period days={days} set={setDays} />
      </div>
      <Tiles
        items={[
          ["Classes held", held.length],
          ["Not followed up", held.filter((s) => !checked.has(s.id)).length],
          ["Attendance not taken", held.filter((s) => !marked.has(s.id) && activeLearners(rows, s.course).size).length],
          ["Students registered", recent("registration").length],
        ]}
      />
      <section className="panel">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{tx("Secretary")}</th>
                <th>{tx("Classes followed up")}</th>
                <th>{tx("Reminders sent")}</th>
                <th>{tx("Students registered")}</th>
              </tr>
            </thead>
            <tbody>
              {team.map((u) => (
                <tr key={u.id}>
                  <td dir="auto">{u.name}</td>
                  <td>{recent("classcheck", u.id).length}</td>
                  <td>{recent("reminder", u.id).length}</td>
                  <td>{recent("registration", u.id).length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!team.length && <p className="empty">{tx("Add a secretary account from the Users page.")}</p>}
      </section>
      <section className="panel stack">
        <h2>{tx("Latest work")}</h2>
        {!log.length ? (
          <p className="empty">{tx("Nothing recorded in this period")}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>{tx("Date")}</th>
                  <th>{tx("By")}</th>
                  <th>{tx("Work")}</th>
                  <th>{tx("Details")}</th>
                </tr>
              </thead>
              <tbody>
                {log.slice(0, 60).map(({ r, what, detail }) => (
                  <tr key={r.id}>
                    <td>{when(r.updated)}</td>
                    <td dir="auto">{nameIn(users, r.author)}</td>
                    <td>{tx(what)}</td>
                    <td dir="auto">{detail}</td>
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
function Period({ days, set }: { days: number; set: (n: number) => void }) {
  return (
    <div className="seg" role="group" aria-label={tx("Period")}>
      {[1, 7, 30].map((n) => (
        <button key={n} type="button" className={days === n ? "selected" : ""} aria-pressed={days === n} onClick={() => set(n)}>
          {tx(n === 1 ? "24 hours" : n === 7 ? "7 days" : "30 days")}
        </button>
      ))}
    </div>
  );
}
const Tiles = ({ items }: { items: [string, string | number][] }) => (
  <div className="person-tiles">
    {items.map(([k, v]) => (
      <div key={k}>
        <span>
          <strong>{v}</strong>
          <small>{tx(k)}</small>
        </span>
      </div>
    ))}
  </div>
);

// Departments: their programs and their heads (administration), and what
// each head recorded.
export function Departments({ rows, users, busy, send }: Base & { busy: boolean; send: Send }) {
  const heads = users.filter((u) => u.role === "head" && u.enabled !== false);
  const known = [...new Set([...programs, ...rows.filter((r) => r.kind === "category" && !r.parent).map((r) => r.title)])];
  const [form, edit] = useState<{ id?: string; title: string; ref: string; items: string[]; status: string } | null>(null);
  const list = rows.filter((r) => r.kind === "department");
  const visits = rows.filter((r) => r.kind === "visit").sort((a, b) => b.updated.localeCompare(a.updated));
  return (
    <div className="stack">
      <div className="panel row between">
        <h2>{tx("Departments and their heads")}</h2>
        <button className="primary" disabled={!heads.length} onClick={() => edit({ title: "", ref: heads[0].id, items: [], status: "Active" })}>
          <Plus /> {tx("Add a department")}
        </button>
      </div>
      {!heads.length && <p className="panel empty">{tx("Add a head of department account from the Users page first.")}</p>}
      {form && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send({ action: "saveDepartment", ...form })) edit(null);
          }}
        >
          <div className="row between">
            <h2>{tx(form.id ? "Edit the department" : "Add a department")}</h2>
            <button type="button" className="icon" aria-label={tx("Close")} onClick={() => edit(null)}>
              <X />
            </button>
          </div>
          <div className="columns">
            <label>
              {tx("Department name")}
              <input required dir="auto" maxLength={80} value={form.title} onChange={(e) => edit({ ...form, title: e.target.value })} />
            </label>
            <label>
              {tx("Head of department")}
              <select required value={form.ref} onChange={(e) => edit({ ...form, ref: e.target.value })}>
                {heads.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="plain-set">
            <legend>{tx("Programs of the department")}</legend>
            <div className="pick-list">
              {known.map((x) => (
                <label key={x} className="check">
                  <input
                    type="checkbox"
                    style={{ width: "auto" }}
                    checked={form.items.includes(x)}
                    onChange={() => edit({ ...form, items: form.items.includes(x) ? form.items.filter((y) => y !== x) : [...form.items, x] })}
                  />{" "}
                  {tx(x)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="row">
            <button className="primary" disabled={busy || !form.items.length}>{tx("Save")}</button>
          </div>
        </form>
      )}
      {!!list.length && (
        <div className="room-grid">
          {list.map((d) => (
            <section key={d.id} className="panel stack">
              <div className="row between">
                <h2 dir="auto">
                  <Building2 aria-hidden /> {d.title}
                </h2>
                <button className="icon" aria-label={tx("Edit the department") + " " + d.title} onClick={() => edit({ id: d.id, title: d.title, ref: d.ref!, items: d.items || [], status: d.status })}>
                  <Pencil />
                </button>
              </div>
              <p dir="auto">{nameIn(users, d.ref)}</p>
              <div className="row">
                {(d.items || []).map((x) => (
                  <span className="tag" key={x}>{tx(x)}</span>
                ))}
              </div>
              <small className="muted">
                {tx("Class visits")}: {visits.filter((v) => v.author === d.ref).length}
              </small>
            </section>
          ))}
        </div>
      )}
      <section className="panel stack">
        <h2>{tx("Class visits by the heads")}</h2>
        <VisitList rows={rows} users={users} list={visits.slice(0, 60)} by />
      </section>
    </div>
  );
}
function VisitList({ rows, users, list, by }: Base & { list: Row[]; by?: boolean }) {
  if (!list.length) return <p className="empty">{tx("No class visits yet")}</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>{tx("Date")}</th>
            {by && <th>{tx("Head of department")}</th>}
            <th>{tx("Teacher")}</th>
            <th>{tx("Class")}</th>
            <th>{tx("Mark")}</th>
            <th>{tx("Notes")}</th>
          </tr>
        </thead>
        <tbody>
          {list.map((v) => (
            <tr key={v.id}>
              <td>{when(v.updated)}</td>
              {by && <td dir="auto">{nameIn(users, v.author)}</td>}
              <td dir="auto">{nameIn(users, v.teacher)}</td>
              <td dir="auto">
                {v.title}
                <small className="under">{rows.find((c) => c.kind === "course" && c.id === v.course)?.title}</small>
              </td>
              <td>{v.score}/100</td>
              <td dir="auto">{v.body}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// A head's teachers: classes, arrivals, attendance and visits.
export function HeadTeachers({ rows, users, attendance }: Base & { attendance: Row[] }) {
  const [days, setDays] = useState(30);
  const now = useNow();
  const list = useMemo(() => {
    const since = now - days * 864e5;
    const held = rows.filter(
      (s) => s.kind === "session" && s.status !== "Cancelled" && Date.parse(s.end || s.start!) <= now && Date.parse(s.start!) >= since,
    );
    const ids = new Set(rows.filter((r) => r.kind === "course" || r.kind === "session").map((r) => r.teacher).filter(Boolean) as string[]);
    return [...ids].map((id) => {
      const mine = held.filter((s) => s.teacher === id);
      const refs = new Set(mine.map((s) => s.id));
      const marks = attendance.filter((a) => refs.has(a.ref!));
      const checks = rows.filter((r) => r.kind === "classcheck" && refs.has(r.ref!));
      const visits = rows.filter((r) => r.kind === "visit" && r.teacher === id);
      return {
        id,
        held: mine.length,
        taken: mine.filter((s) => marks.some((a) => a.ref === s.id)).length,
        late: checks.filter((c) => c.status === "Late").length,
        absent: checks.filter((c) => c.status === "Absent").length,
        rate: marks.length ? Math.round((marks.filter(came).length * 100) / marks.length) + "%" : "—",
        visits: visits.length ? Math.round(visits.reduce((n, v) => n + (v.score || 0), 0) / visits.length) + "/100" : "—",
      };
    });
  }, [rows, attendance, days, now]);
  return (
    <div className="stack">
      <div className="panel row between">
        <h2>{tx("The department's teachers")}</h2>
        <Period days={days} set={setDays} />
      </div>
      <section className="panel">
        {!list.length ? (
          <p className="empty">{tx("No teachers in your department yet. The administration sets the department's programs.")}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {["Teacher", "Classes held", "Attendance taken", "Late", "Did not come", "Learners' attendance rate", "Average visit mark"].map((h) => (
                    <th key={h}>{tx(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id}>
                    <td dir="auto"><b>{nameIn(users, x.id)}</b></td>
                    <td>{x.held}</td>
                    <td>{x.taken} / {x.held}</td>
                    <td>{x.late}</td>
                    <td>{x.absent}</td>
                    <td>{x.rate}</td>
                    <td>{x.visits}</td>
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
export function HeadVisits({ rows, users, me, busy, send }: Base & { me: Person; busy: boolean; send: Send }) {
  const [id, setId] = useState("");
  const [score, setScore] = useState("");
  const [body, setBody] = useState("");
  const now = useNow();
  const past = rows
    .filter((s) => s.kind === "session" && s.status !== "Cancelled" && Date.parse(s.start!) <= now && Date.parse(s.start!) > now - 14 * 864e5)
    .sort((a, b) => b.start!.localeCompare(a.start!));
  const mine = rows.filter((r) => r.kind === "visit" && r.author === me.id).sort((a, b) => b.updated.localeCompare(a.updated));
  return (
    <div className="stack">
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await send({ action: "classVisit", id, score: Number(score), body })) {
            setId("");
            setScore("");
            setBody("");
          }
        }}
      >
        <h2>{tx("Record a class visit")}</h2>
        <div className="columns">
          <label>
            {tx("Class")}
            <select required value={id} onChange={(e) => setId(e.target.value)}>
              <option value="">{past.length ? tx("Choose…") : tx("No classes in the last 14 days")}</option>
              {past.map((s) => (
                <option key={s.id} value={s.id}>
                  {when(s.start)} · {nameIn(users, s.teacher)} · {s.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tx("Mark out of 100")}
            <input required type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} />
          </label>
        </div>
        <label>
          {tx("Notes")}
          <textarea required dir="auto" rows={3} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <div className="row">
          <button className="primary" disabled={busy}>{tx("Save the visit")}</button>
        </div>
      </form>
      <section className="panel stack">
        <h2>{tx("My visits")}</h2>
        <VisitList rows={rows} users={users} list={mine} />
      </section>
    </div>
  );
}
