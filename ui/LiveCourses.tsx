"use client";
// Groups: pick or create a course, its teacher and learners, the books
// it includes, and generate its classes from a weekly pattern.
import { LiveBoard } from "./LiveOps";
import { useMemo, useState } from "react";
import { Plus, Users, X } from "lucide-react";
import { tx } from "./i18n";
import { programs, type Row } from "../lib/domain";
import { RoomSelect } from "./Rooms";

type Person = { id: string; name: string; role: string; enabled?: boolean };
const days: [number, string][] = [
  [6, "Saturday"],
  [0, "Sunday"],
  [1, "Monday"],
  [2, "Tuesday"],
  [3, "Wednesday"],
  [4, "Thursday"],
  [5, "Friday"],
];
const when = (v?: string) =>
  v
    ? new Date(v).toLocaleString([], {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

// The classes a weekly pattern gives, in the browser's own time zone.
export function generate(
  first: string,
  weekdays: number[],
  time: string,
  minutes: number,
  count: number,
) {
  const out: { start: string; end: string }[] = [];
  if (!first || !time || !weekdays.length || !count || !minutes) return out;
  const [h, m] = time.split(":").map(Number);
  const d = new Date(first + "T00:00:00");
  for (let i = 0; out.length < count && i < 800; i++) {
    if (weekdays.includes(d.getDay())) {
      const start = new Date(d);
      start.setHours(h, m, 0, 0);
      out.push({
        start: start.toISOString(),
        end: new Date(start.getTime() + minutes * 60000).toISOString(),
      });
    }
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export function LiveCourses({
  rows,
  users,
  busy,
  send,
}: {
  rows: Row[];
  users: Person[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [planning, plan] = useState(false);
  const courses = rows.filter((r) => r.kind === "course" && !r.archived);
  const sessions = rows.filter((r) => r.kind === "session" && !r.archived);
  const live = courses.filter((c) => sessions.some((x) => x.course === c.id));
  if (planning)
    return (
      <Planner
        rows={rows}
        users={users}
        busy={busy}
        send={send}
        done={() => plan(false)}
      />
    );
  return (
    <div className="stack course-admin live-courses">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("In-person teaching")}</small>
          <h2>{tx("Groups")}</h2>
          <p>
            {tx(
              "Each group: its course, teacher, classroom, learners and class times.",
            )}
          </p>
        </div>
        <button className="primary" onClick={() => plan(true)}>
          <Plus /> {tx("Add a group")}
        </button>
      </section>
      {!live.length ? (
        <div className="panel empty-state">
          <Users />
          <p>{tx("No groups yet")}</p>
        </div>
      ) : (
        <LiveBoard rows={rows} users={users} busy={busy} send={send} />
      )}
    </div>
  );
}

function Planner({
  rows,
  users,
  busy,
  send,
  done,
}: {
  rows: Row[];
  users: Person[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const courses = rows.filter(
    (r) => r.kind === "course" && r.status === "Published" && !r.archived,
  );
  const teachers = users.filter(
    (u) => u.role === "teacher" && u.enabled !== false,
  );
  const learners = users.filter(
    (u) => u.role === "student" && u.enabled !== false,
  );
  const books = rows.filter(
    (r) => r.kind === "book" && r.status === "Published" && r.format !== "pack",
  );
  const [f, set] = useState({
    which: courses.length ? "existing" : "new",
    course: courses[0]?.id || "",
    title: "",
    program: programs[0],
    teacher: teachers[0]?.id || "",
    students: [] as string[],
    books: [] as string[],
    paired: [] as string[],
    first: new Date().toISOString().slice(0, 10),
    weekdays: [] as number[],
    time: "18:00",
    minutes: "60",
    count: "8",
    room: "",
    name: tx("Class"),
  });
  const [find, setFind] = useState("");
  const [dropped, drop] = useState<string[]>([]);
  const put = (x: Partial<typeof f>) => set({ ...f, ...x });
  const slots = useMemo(
    () =>
      generate(
        f.first,
        f.weekdays,
        f.time,
        Number(f.minutes),
        Math.min(104, Number(f.count)),
      ).filter((x) => !dropped.includes(x.start)),
    [f.first, f.weekdays, f.time, f.minutes, f.count, dropped],
  );
  const toggle = (list: string[], id: string) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  return (
    <form
      className="stack course-admin live-planner"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await send({
          action: "planGroup",
          course: f.which === "existing" ? f.course : undefined,
          title: f.which === "new" ? f.title : undefined,
          program: f.which === "new" ? f.program : undefined,
          teacher: f.teacher,
          students: f.students,
          books: f.books,
          paired: f.paired.filter(
            (id) => !(f.which === "existing" && id === f.course),
          ),
          slots,
          room: f.room || undefined,
          name: f.name,
        });
        if (ok) done();
      }}
    >
      <div className="crumbs top row">
        <button type="button" className="plain" onClick={done}>
          <X /> {tx("Back to the groups")}
        </button>
      </div>
      <section className="panel stack">
        <h3>1 · {tx("Course")}</h3>
        <div className="row">
          <label className="check">
            <input
              type="radio"
              style={{ width: "auto" }}
              checked={f.which === "existing"}
              disabled={!courses.length}
              onChange={() => put({ which: "existing" })}
            />{" "}
            {tx("An existing course")}
          </label>
          <label className="check">
            <input
              type="radio"
              style={{ width: "auto" }}
              checked={f.which === "new"}
              onChange={() => put({ which: "new" })}
            />{" "}
            {tx("A new course")}
          </label>
        </div>
        {f.which === "existing" ? (
          <label>
            {tx("Course")}
            <select
              value={f.course}
              onChange={(e) => put({ course: e.target.value })}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="columns">
            <label>
              {tx("Course title")}
              <input
                dir="auto"
                required
                maxLength={300}
                value={f.title}
                onChange={(e) => put({ title: e.target.value })}
              />
            </label>
            <label>
              {tx("Category")}
              <select
                value={f.program}
                onChange={(e) => put({ program: e.target.value })}
              >
                {programs.map((x) => (
                  <option key={x} value={x}>
                    {tx(x)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </section>

      <section className="panel stack">
        <h3>2 · {tx("Teacher")}</h3>
        <label>
          {tx("The teacher who gives the classes")}
          <select
            required
            value={f.teacher}
            onChange={(e) => put({ teacher: e.target.value })}
          >
            {!teachers.length && (
              <option value="">{tx("Add a teacher account first")}</option>
            )}
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="panel stack">
        <h3>
          3 · {tx("Learners")} <small>({f.students.length})</small>
        </h3>
        <input
          type="search"
          aria-label={tx("Search learners")}
          placeholder={tx("Search learners")}
          value={find}
          onChange={(e) => setFind(e.target.value)}
        />
        <div className="pick-list">
          {learners
            .filter(
              (u) => !find || u.name.toLowerCase().includes(find.toLowerCase()),
            )
            .map((u) => (
              <label key={u.id} className="check">
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={f.students.includes(u.id)}
                  onChange={() => put({ students: toggle(f.students, u.id) })}
                />{" "}
                {u.name}
              </label>
            ))}
        </div>
      </section>

      <section className="panel stack">
        <h3>4 · {tx("Class schedule generator")}</h3>
        <div className="columns">
          <label>
            {tx("Class name")}
            <input
              dir="auto"
              maxLength={120}
              value={f.name}
              onChange={(e) => put({ name: e.target.value })}
            />
          </label>
          <label>
            {tx("First day")}
            <input
              type="date"
              required
              value={f.first}
              onChange={(e) => put({ first: e.target.value })}
            />
          </label>
          <label>
            {tx("Start time")}
            <input
              type="time"
              required
              value={f.time}
              onChange={(e) => put({ time: e.target.value })}
            />
          </label>
          <label>
            {tx("Duration (minutes)")}
            <input
              type="number"
              min={15}
              max={480}
              required
              value={f.minutes}
              onChange={(e) => put({ minutes: e.target.value })}
            />
          </label>
          <label>
            {tx("Number of classes")}
            <input
              type="number"
              min={1}
              max={104}
              required
              value={f.count}
              onChange={(e) => put({ count: e.target.value })}
            />
          </label>
          <label>
            {tx("Classroom")}
            <RoomSelect rows={rows} value={f.room} onChange={(room) => put({ room })} />
          </label>
        </div>
        <fieldset className="plain-set">
          <legend>{tx("Class days")}</legend>
          <div className="row day-picks">
            {days.map(([d, label]) => (
              <label
                key={d}
                className={"chip" + (f.weekdays.includes(d) ? " on" : "")}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={f.weekdays.includes(d)}
                  onChange={() =>
                    put({
                      weekdays: f.weekdays.includes(d)
                        ? f.weekdays.filter((x) => x !== d)
                        : [...f.weekdays, d],
                    })
                  }
                />
                {tx(label)}
              </label>
            ))}
          </div>
        </fieldset>
        <h4>
          {tx("Generated classes")}: {slots.length}
        </h4>
        {!slots.length ? (
          <p className="empty">
            {tx("Choose the class days to see the schedule.")}
          </p>
        ) : (
          <ol className="answer-list generated">
            {slots.map((x, i) => (
              <li key={x.start} className="row between">
                <span>
                  <b>
                    {f.name} {i + 1}
                  </b>{" "}
                  · {when(x.start)}
                </span>
                <button
                  type="button"
                  className="plain"
                  aria-label={tx("Remove this class")}
                  onClick={() => drop([...dropped, x.start])}
                >
                  <X />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="panel stack">
        <h3>
          5 · {tx("Recorded courses for this course")}{" "}
          <small>{tx("(optional)")}</small>
        </h3>
        <p className="muted-note">
          {tx(
            "The learners are enrolled in these recorded courses too, to study between the classes.",
          )}
        </p>
        <div className="pick-list">
          {courses
            .filter((c) => !(f.which === "existing" && c.id === f.course))
            .map((c) => (
              <label key={c.id} className="check">
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={f.paired.includes(c.id)}
                  onChange={() => put({ paired: toggle(f.paired, c.id) })}
                />{" "}
                <span dir="auto">{c.title}</span>
              </label>
            ))}
          {!courses.length && (
            <p className="empty">{tx("No published courses yet")}</p>
          )}
        </div>
      </section>

      <section className="panel stack">
        <h3>
          6 · {tx("Books for this course")} <small>{tx("(optional)")}</small>
        </h3>
        <p className="muted-note">
          {tx("Every learner enrolled in the course can open these books.")}
        </p>
        <div className="pick-list">
          {books.map((b) => (
            <label key={b.id} className="check">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={f.books.includes(b.id)}
                onChange={() => put({ books: toggle(f.books, b.id) })}
              />{" "}
              <span dir="auto">{b.title}</span>{" "}
              <small className="tag">
                {tx(b.format === "pdf" ? "PDF" : "Interactive")}
              </small>
            </label>
          ))}
          {!books.length && <p className="empty">{tx("No books yet")}</p>}
        </div>
      </section>
      <div className="row">
        <button
          className="primary"
          disabled={busy || !slots.length || !f.teacher}
        >
          <Users /> {tx("Create the group")} ({slots.length}{" "}
          {tx("classes")})
        </button>
        <button type="button" onClick={done}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
  );
}
