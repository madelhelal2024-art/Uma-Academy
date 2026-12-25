"use client";
// Course administration pages: course details, unit management and lesson
// management. Every change saves the whole course through buildCourse, the
// same rules as the wizard.
import { useMemo, useState } from "react";
import {
  BookOpen,
  Pencil,
  Layers,
  EllipsisVertical,
  Users,
  Star,
  CircleCheck,
  DollarSign,
  Plus,
  Megaphone,
  ArrowRight,
  Search,
  Folder,
  GripVertical,
  Eye,
  EyeOff,
  Clock,
  FileText,
  ChevronDown,
  Video,
  HelpCircle,
  Unlock,
  LayoutGrid,
  List,
  Globe,
  GraduationCap,
} from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import { PAY_CURRENCY, type Row, type User } from "../lib/domain";
import { organize } from "./CourseBuilder";
import { RichView } from "./RichText";
import {
  LessonDrawer,
  TypePicker,
  UnitModal,
  blankLesson,
  duration,
  typeOf,
  type Lesson,
  type Unit,
} from "./LessonStudio";

type Send = (p: any) => Promise<unknown>;

// The full buildCourse request for a course as stored, with new units.
export function coursePayload(c: Row, units: Unit[], status = c.status) {
  return {
    action: "buildCourse",
    id: c.id,
    updated: c.updated,
    title: c.title,
    titleAr: c.titleAr || "",
    summary: c.summary || "",
    body: c.body || "",
    rich: c.rich || "",
    program: c.program,
    subcategory: c.subcategory || "",
    level: c.level || "",
    language: c.language || "",
    mode: c.mode || "In person",
    teacher: c.teacher || "",
    goals: c.goals || "",
    requirements: c.requirements || "",
    audience: c.audience || "",
    cover: c.file || "",
    video: c.video || "",
    amount: c.amount ? String(c.amount) : "",
    currency: c.currency || (c.amount ? "USD" : PAY_CURRENCY),
    salePrice: c.salePrice != null ? String(c.salePrice) : "",
    saleStart: c.saleStart || "",
    saleEnd: c.saleEnd || "",
    certificate: !!c.certificate,
    discussions: !!c.discussions,
    reviews: !!c.reviews,
    blog: !!c.blog,
    drip: !!c.drip,
    watermark: !!c.watermark,
    noDownload: !!c.noDownload,
    seoTitle: c.seoTitle || "",
    seoDescription: c.seoDescription || "",
    keywords: c.keywords || "",
    units: units.map((u) => ({
      ...u,
      lessons: u.lessons.map((l) => ({
        ...l,
        start: l.mode === "In class" && l.start ? l.start : undefined,
      })),
    })),
    status,
  };
}
const money = (n: number, currency = "USD") => {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: n % 1 ? 2 : 0,
    }).format(n);
  } catch {
    return currency + " " + n;
  }
};
const day = (v?: string) => (v ? v.slice(0, 10).replace(/-/g, "/") : "—");
const minutesOf = (ls: Lesson[]) =>
  ls.reduce((n, l) => n + (l.minutes || 0), 0);

function useUploader() {
  const [uploading, load] = useState("");
  const [problem, fail] = useState("");
  async function upload(file: File, done: (id: string) => void, tag: string) {
    const form = new FormData();
    form.append("file", file);
    load(tag);
    fail("");
    try {
      done((await api(form)).fileId);
    } catch (x: any) {
      fail(tx(x.message));
    } finally {
      load("");
    }
  }
  return { uploading, upload, problem };
}

function PageHead({
  title,
  sub,
  crumb,
  children,
}: {
  title: string;
  sub?: string;
  crumb: string[];
  children?: React.ReactNode;
}) {
  return (
    <div className="panel page-head row between">
      <div>
        <h2>{title}</h2>
        {sub && <small dir="auto">{sub}</small>}
        <nav className="crumbs">
          {crumb.map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </nav>
      </div>
      <div className="row">{children}</div>
    </div>
  );
}
function Stat({
  label,
  value,
  Icon,
  tone,
  note,
}: {
  label: string;
  value: React.ReactNode;
  Icon: any;
  tone: string;
  note?: string;
}) {
  return (
    <div className={"kpi tone-" + tone}>
      <span>
        <small>{tx(label)}</small>
        <b>{value}</b>
        {note && <em>{note}</em>}
      </span>
      <i>
        <Icon />
      </i>
    </div>
  );
}

// ——— Course details ———
export function CourseDetails({
  course: c,
  rows,
  users,
  busy,
  send,
  back,
  edit,
  units,
  announce,
  study,
}: {
  course: Row;
  rows: Row[];
  users: Omit<User, "epoch">[];
  busy: boolean;
  send: Send;
  back: () => void;
  edit: () => void;
  units: () => void;
  announce: () => void;
  study?: () => void;
}) {
  const [tab, setTab] = useState("Overview");
  const [menu, setMenu] = useState(false);
  // Opens the Students tab with the "Add students" box already open.
  const [adding, startAdding] = useState(0);
  const addStudents = () => {
    setTab("Students");
    startAdding((n) => n + 1);
    setTimeout(() => document.querySelector(".roster")?.scrollIntoView({ behavior: "smooth" }), 50);
  };
  const structure = organize(c, rows);
  const lessons = structure.flatMap((u) => u.lessons);
  const roster = rows.filter(
    (r) =>
      r.kind === "enrollment" && r.course === c.id && r.status === "Active",
  );
  const orders = rows.filter(
    (r) =>
      r.kind === "order" &&
      r.status === "Approved" &&
      (r.ref === c.id || r.items?.includes(c.id)),
  );
  const revenue = orders.reduce(
    (n, o) =>
      n +
      ((o.items?.length || 1) === 1
        ? o.amount || 0
        : (c.salePrice ?? c.amount ?? 0)),
    0,
  );
  const certificates = rows.filter(
    (r) => r.kind === "certificate" && r.course === c.id,
  ).length;
  const completion = roster.length
    ? Math.round((certificates / roster.length) * 1000) / 10
    : 0;
  // Enrolments in each of the last six months.
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    return d.toISOString().slice(0, 7);
  });
  const perMonth = months.map(
    (m) =>
      rows.filter(
        (r) =>
          r.kind === "enrollment" &&
          r.course === c.id &&
          r.created.startsWith(m),
      ).length,
  );
  const top = Math.max(1, ...perMonth);
  const points = perMonth
    .map((v, i) => i * 60 + "," + (110 - (v / top) * 100))
    .join(" ");
  const name = (id?: string) => users.find((u) => u.id === id)?.name || "—";
  const published = c.status === "Published";
  return (
    <div className="stack course-admin">
      <div className="course-hero">
        <div className="row between">
          <div className="row">
            <i className="hero-ico">
              <BookOpen />
            </i>
            <div>
              <small>{tx("Course details")}</small>
              <h2 dir="auto">{c.title}</h2>
              <span className={"pill " + c.status}>{tx(c.status)}</span>
            </div>
          </div>
          <div className="row">
            <button type="button" className="primary" onClick={edit}>
              <Pencil /> {tx("Edit course")}
            </button>
            <button type="button" className="ghost" onClick={units}>
              <Layers /> {tx("Manage content")}
            </button>
            {study && (
              <button type="button" className="ghost" onClick={study}>
                <GraduationCap /> {tx("Student view")}
              </button>
            )}
            <div className="menu-wrap">
              <button
                type="button"
                className="ghost icon"
                title={tx("More")}
                onClick={() => setMenu(!menu)}
              >
                <EllipsisVertical />
              </button>
              {menu && (
                <div className="menu-backdrop" onClick={() => setMenu(false)} />
              )}
              {menu && (
                <div className="menu-list" onClick={() => setMenu(false)}>
                  {published && (
                    <a
                      href={"/courses/" + c.id}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Globe /> {tx("View on the website")}
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        !published ||
                        confirm(
                          tx(
                            "Hide this course from all learners and instructors?",
                          ),
                        )
                      )
                        send(
                          coursePayload(
                            c,
                            structure,
                            published ? "Draft" : "Published",
                          ),
                        );
                    }}
                  >
                    {published ? <EyeOff /> : <Eye />}{" "}
                    {published ? tx("Unpublish") : tx("Publish course")}
                  </button>
                  <button type="button" onClick={addStudents}>
                    <Users /> {tx("Add students")}
                  </button>
                  <button type="button" onClick={back}>
                    <ArrowRight /> {tx("Back to courses")}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        <nav className="crumbs light">
          <button type="button" className="link" onClick={back}>
            {tx("Courses")}
          </button>
          <span dir="auto">{c.title}</span>
        </nav>
      </div>
      <div className="kpi-row">
        <Stat
          label="Enrolled students"
          value={roster.length}
          Icon={Users}
          tone="copper"
        />
        <Stat
          label="Rating"
          value="0.0"
          Icon={Star}
          tone="gold"
          note={tx("from 0 reviews")}
        />
        <Stat
          label="Completion rate"
          value={completion + "%"}
          Icon={CircleCheck}
          tone="green"
          note={tx("of enrolled students")}
        />
        <Stat
          label="Total revenue"
          value={money(revenue, c.currency)}
          Icon={DollarSign}
          tone="rose"
        />
      </div>
      <div className="details-grid">
        <div className="stack">
          <section className="panel stack info-list">
            <h3>{tx("Course information")}</h3>
            <span className={"pill " + c.status}>{tx(c.status)}</span>
            {[
              [
                "Category",
                tx(c.program || "") +
                  (c.subcategory ? " › " + c.subcategory : ""),
              ],
              ["Level", tx(c.level || "")],
              ["Teacher", name(c.teacher)],
              ["Duration", duration(minutesOf(lessons)) || "—"],
              ["Price", c.amount ? money(c.amount, c.currency) : tx("Free")],
              ["Created", day(c.created)],
              ["Last update", day(c.updated)],
            ].map(([k, v]) => (
              <div className="pair-row" key={k}>
                <small>{tx(k)}</small>
                <b dir="auto">{v}</b>
              </div>
            ))}
          </section>
          <section className="panel stack quick-actions">
            <h3>{tx("Quick actions")}</h3>
            <button type="button" onClick={units}>
              <Layers /> {tx("Manage units and lessons")}
            </button>
            <button type="button" onClick={units}>
              <Plus /> {tx("Add a new unit")}
            </button>
            <button type="button" onClick={announce}>
              <Megaphone /> {tx("Post an announcement")}
            </button>
            <button type="button" onClick={addStudents}>
              <Plus /> {tx("Add students")}
            </button>
            <button type="button" onClick={() => setTab("Students")}>
              <Users /> {tx("View students")}
            </button>
          </section>
          <section className="panel stack">
            <h3>{tx("Course performance")}</h3>
            <svg
              viewBox="-10 0 320 130"
              className="spark"
              role="img"
              aria-label={tx("Enrolments per month")}
            >
              <polyline
                points={"0,110 " + points + " 300,110"}
                className="area"
              />
              <polyline points={points} className="line" />
              {months.map((m, i) => (
                <text key={m} x={i * 60} y="126">
                  {m.slice(5)}
                </text>
              ))}
            </svg>
            <small>{tx("New enrolments in the last six months")}</small>
          </section>
        </div>
        <div className="stack">
          {c.file && (
            <img
              className="details-cover"
              src={"/api/files/" + c.file}
              alt=""
            />
          )}
          <section className="panel">
            <nav className="tabs">
              {[
                ["Overview", "Overview"],
                ["Content", "Content"],
                ["Students", "Students"],
                ["Reviews", "Reviews"],
              ].map(([k, l]) => (
                <button
                  type="button"
                  key={k}
                  className={tab === k ? "current" : ""}
                  onClick={() => setTab(k)}
                >
                  {tx(l)}
                </button>
              ))}
            </nav>
            <div className="tab-body stack">
              {tab === "Overview" && (
                <>
                  <h3>{tx("Course description")}</h3>
                  <RichView html={c.rich} text={c.rich ? "" : c.body} />
                  {c.goals && (
                    <>
                      <h3>{tx("What the learner will learn")}</h3>
                      <ul dir="auto">
                        {c.goals.split("\n").map((g, i) => (
                          <li key={i}>{g}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {c.requirements && (
                    <>
                      <h3>{tx("Requirements")}</h3>
                      <ul dir="auto">
                        {c.requirements.split("\n").map((g, i) => (
                          <li key={i}>{g}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              )}
              {tab === "Content" &&
                (structure.length ? (
                  structure.map((u, i) => (
                    <details className="unit-read" key={i} open={i === 0}>
                      <summary>
                        <b dir="auto">
                          {i + 1}. {u.title}
                        </b>
                        <small>
                          {u.lessons.length} {tx("lessons")}
                          {u.hidden ? " · " + tx("Hidden") : ""}
                        </small>
                      </summary>
                      <ol>
                        {u.lessons.map((l, j) => (
                          <li key={j}>
                            <span dir="auto">{l.title}</span>
                            <small>
                              {tx(typeOf(l.mode).label)}
                              {l.minutes ? " · " + duration(l.minutes) : ""}
                              {l.preview ? " · " + tx("Free preview") : ""}
                              {l.status === "Draft" ? " · " + tx("Hidden") : ""}
                            </small>
                          </li>
                        ))}
                      </ol>
                    </details>
                  ))
                ) : (
                  <p className="empty">{tx("No units yet.")}</p>
                ))}
              {tab === "Students" && (
                <Roster key={adding} open={adding > 0} course={c} rows={rows} users={users} roster={roster} busy={busy} send={send} />
              )}
              {tab === "Reviews" && (
                <p className="empty">
                  {c.reviews
                    ? tx("No reviews yet.")
                    : tx("Reviews are turned off in the course settings.")}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

// ——— Unit management ———
type Open = { unit: number; index: number | null; lesson: Lesson; key: number };
export function UnitsManager({
  course: c,
  rows,
  busy,
  send,
  back,
  view,
}: {
  course: Row;
  rows: Row[];
  busy: boolean;
  send: Send;
  back: () => void;
  view: () => void;
}) {
  const units = organize(c, rows);
  const [query, search] = useState("");
  const [state, pick] = useState("");
  const [opened, setOpened] = useState<number[]>([]);
  const [chosen, choose] = useState<number[]>([]);
  const [unitWindow, openUnit] = useState<number | "new" | null>(null);
  const [picker, openPicker] = useState<number | null>(null);
  const [drawer, openDrawer] = useState<Open | null>(null);
  const [menu, setMenu] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const { uploading, upload, problem } = useUploader();
  const save = (next: Unit[]) => send(coursePayload(c, next));
  const lessons = units.flatMap((u) => u.lessons);
  const shown = units
    .map((u, i) => ({ u, i }))
    .filter(
      ({ u }) =>
        (!state || (state === "hidden" ? u.hidden : !u.hidden)) &&
        (u.title + " " + (u.body || ""))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  const move = (from: number, to: number) => {
    const next = [...units];
    next.splice(to, 0, ...next.splice(from, 1));
    save(next);
  };
  const setUnit = (i: number, patch: Partial<Unit>) =>
    save(units.map((u, k) => (k === i ? { ...u, ...patch } : u)));
  const place = (unit: number, index: number | null, l: Lesson) =>
    units.map((u, k) =>
      k !== unit
        ? u
        : {
            ...u,
            lessons:
              index == null
                ? [...u.lessons, l]
                : u.lessons.map((v, j) => (j === index ? l : v)),
          },
    );
  return (
    <div className="stack course-admin">
      <PageHead
        title={tx("Manage units")}
        sub={tx("Course units") + ": " + c.title}
        crumb={[tx("Home"), tx("Manage units")]}
      >
        <button type="button" onClick={back}>
          <ArrowRight /> {tx("Back to the course")}
        </button>
        <button
          type="button"
          className="primary"
          onClick={() => openUnit("new")}
        >
          <Plus /> {tx("Add a new unit")}
        </button>
      </PageHead>
      <div className="kpi-row">
        <Stat
          label="Total units"
          value={units.length}
          Icon={Layers}
          tone="copper"
        />
        <Stat
          label="Published"
          value={units.filter((u) => !u.hidden).length}
          Icon={CircleCheck}
          tone="green"
        />
        <Stat
          label="Draft"
          value={units.filter((u) => u.hidden).length}
          Icon={Pencil}
          tone="gold"
        />
        <Stat
          label="Total lessons"
          value={lessons.length}
          Icon={BookOpen}
          tone="blue"
        />
      </div>
      <div className="panel row between course-strip">
        <div className="row">
          {c.file && <img src={"/api/files/" + c.file} alt="" />}
          <div>
            <b dir="auto">{c.title}</b>
            <div className="row tags">
              <span className={"pill " + c.status}>{tx(c.status)}</span>
              <span className="pill">
                {units.length} {tx("units")}
              </span>
              <span className="pill">
                {lessons.length} {tx("lessons")}
              </span>
            </div>
          </div>
        </div>
        <button type="button" onClick={view}>
          <Eye /> {tx("View course")}
        </button>
      </div>
      <div className="panel row toolbar-filters">
        <label className="search">
          <Search />
          <input
            placeholder={tx("Search units…")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select aria-label={tx("Status")} value={state} onChange={(e) => pick(e.target.value)}>
          <option value="">{tx("All statuses")}</option>
          <option value="shown">{tx("Published")}</option>
          <option value="hidden">{tx("Draft")}</option>
        </select>
      </div>
      <section className="panel unit-table">
        <div className="row between table-head">
          <h3>
            <Layers /> {tx("Course units")}
          </h3>
          <div className="row">
            {chosen.length > 0 && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => (
                    save(
                      units.map((u, k) =>
                        chosen.includes(k) ? { ...u, hidden: false } : u,
                      ),
                    ),
                    choose([])
                  )}
                >
                  <Eye /> {tx("Publish selected")}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => (
                    save(
                      units.map((u, k) =>
                        chosen.includes(k) ? { ...u, hidden: true } : u,
                      ),
                    ),
                    choose([])
                  )}
                >
                  <EyeOff /> {tx("Hide selected")}
                </button>
              </>
            )}
            <label className="check">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={!!units.length && chosen.length === units.length}
                onChange={(e) =>
                  choose(e.target.checked ? units.map((_, i) => i) : [])
                }
              />{" "}
              {tx("Select all")}
            </label>
            <span className="pill">
              {units.length} {tx("units")}
            </span>
          </div>
        </div>
        {!units.length && (
          <div className="empty-state">
            <Folder />
            <h3>{tx("Start building your course content")}</h3>
            <button
              type="button"
              className="primary"
              onClick={() => openUnit("new")}
            >
              <Plus /> {tx("Add the first unit")}
            </button>
          </div>
        )}
        {shown.map(({ u, i }) => {
          const live = u.lessons.filter((l) => l.status === "Published").length;
          const isOpen = opened.includes(i);
          return (
            <div
              key={i}
              className={"unit-line" + (drag === i ? " dragging" : "")}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (drag != null && drag !== i) move(drag, i);
                setDrag(null);
              }}
            >
              <div className="row unit-main">
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={chosen.includes(i)}
                  onChange={(e) =>
                    choose(
                      e.target.checked
                        ? [...chosen, i]
                        : chosen.filter((k) => k !== i),
                    )
                  }
                />
                <span
                  className="grip"
                  draggable
                  onDragStart={() => setDrag(i)}
                  onDragEnd={() => setDrag(null)}
                >
                  <GripVertical />
                </span>
                <span className="num">{i + 1}</span>
                <i className="folder">
                  <Folder />
                </i>
                <div className="unit-text">
                  <b dir="auto">{u.title}</b>
                  <div className="row tags">
                    <span className="pill">
                      <FileText /> {u.lessons.length} {tx("lessons")}
                    </span>
                    <span className="pill green">
                      <CircleCheck /> {live}/{u.lessons.length}{" "}
                      {tx("published")}
                    </span>
                    <span className="pill">
                      <Clock /> {duration(minutesOf(u.lessons)) || "0"}
                    </span>
                  </div>
                  {u.body && <small dir="auto">{u.body}</small>}
                  <button
                    type="button"
                    className="link"
                    onClick={() =>
                      setOpened(
                        isOpen ? opened.filter((k) => k !== i) : [...opened, i],
                      )
                    }
                  >
                    <ChevronDown className={isOpen ? "flip-y" : ""} />{" "}
                    {tx("Show lessons")} ({u.lessons.length})
                  </button>
                </div>
                <span className={"pill " + (u.hidden ? "Draft" : "Published")}>
                  {u.hidden ? tx("Draft") : tx("Published")}
                </span>
                <div className="row actions">
                  <button
                    type="button"
                    className="icon"
                    title={tx("Add lesson")}
                    onClick={() => openPicker(i)}
                  >
                    <Plus />
                  </button>
                  <button
                    type="button"
                    className="icon"
                    title={tx("Edit unit")}
                    onClick={() => openUnit(i)}
                  >
                    <Pencil />
                  </button>
                  <button
                    type="button"
                    className="icon"
                    disabled={busy}
                    title={
                      u.hidden
                        ? tx("Show to learners")
                        : tx("Hide from learners")
                    }
                    onClick={() => setUnit(i, { hidden: !u.hidden })}
                  >
                    {u.hidden ? <Eye /> : <EyeOff />}
                  </button>
                  <div className="menu-wrap">
                    <button
                      type="button"
                      className="icon"
                      title={tx("More")}
                      onClick={() => setMenu(menu === i ? null : i)}
                    >
                      <EllipsisVertical />
                    </button>
                    {menu === i && (
                      <div className="menu-backdrop" onClick={() => setMenu(null)} />
                    )}
                    {menu === i && (
                      <div className="menu-list" onClick={() => setMenu(null)}>
                        <button
                          type="button"
                          disabled={i === 0 || busy}
                          onClick={() => move(i, i - 1)}
                        >
                          {tx("Move up")}
                        </button>
                        <button
                          type="button"
                          disabled={i === units.length - 1 || busy}
                          onClick={() => move(i, i + 1)}
                        >
                          {tx("Move down")}
                        </button>
                        {!u.lessons.some((l) => l.id) && (
                          <button
                            type="button"
                            className="danger"
                            disabled={busy}
                            onClick={() =>
                              confirm(
                                tx("Delete this unit and its new lessons?"),
                              ) && save(units.filter((_, k) => k !== i))
                            }
                          >
                            {tx("Delete unit")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {isOpen && (
                <ol className="lesson-list">
                  {u.lessons.map((l, j) => {
                    const lt = typeOf(l.mode);
                    return (
                      <li key={j}>
                        <i className={"type-ico t-" + lt.mode.toLowerCase()}>
                          <lt.icon />
                        </i>
                        <button
                          type="button"
                          className="lesson-open"
                          onClick={() =>
                            openDrawer({
                              unit: i,
                              index: j,
                              lesson: l,
                              key: Date.now(),
                            })
                          }
                        >
                          <b dir="auto">
                            {j + 1}. {l.title}
                          </b>
                          <small>
                            {tx(lt.label)}
                            {l.minutes ? " · " + duration(l.minutes) : ""}
                          </small>
                        </button>
                        {l.preview && (
                          <span className="pill teal">{tx("Preview")}</span>
                        )}
                        {l.status === "Draft" && (
                          <span className="pill Draft">{tx("Hidden")}</span>
                        )}
                        <button
                          type="button"
                          className="icon"
                          title={tx("Edit lesson")}
                          onClick={() =>
                            openDrawer({
                              unit: i,
                              index: j,
                              lesson: l,
                              key: Date.now(),
                            })
                          }
                        >
                          <Pencil />
                        </button>
                        <button
                          type="button"
                          className="icon"
                          disabled={busy}
                          title={
                            l.status === "Draft"
                              ? tx("Show to learners")
                              : tx("Hide from learners")
                          }
                          onClick={() =>
                            save(
                              place(i, j, {
                                ...l,
                                status:
                                  l.status === "Draft" ? "Published" : "Draft",
                              }),
                            )
                          }
                        >
                          {l.status === "Draft" ? <Eye /> : <EyeOff />}
                        </button>
                      </li>
                    );
                  })}
                  <li>
                    <button
                      type="button"
                      className="plain"
                      onClick={() => openPicker(i)}
                    >
                      <Plus /> {tx("Add lesson")}
                    </button>
                  </li>
                </ol>
              )}
            </div>
          );
        })}
      </section>
      {problem && <p role="alert">{problem}</p>}
      {unitWindow !== null && (
        <UnitModal
          unit={unitWindow === "new" ? undefined : units[unitWindow]}
          onClose={() => openUnit(null)}
          onSave={(title, body) => {
            save(
              unitWindow === "new"
                ? [...units, { title, body, lessons: [] }]
                : units.map((u, k) =>
                    k === unitWindow ? { ...u, title, body } : u,
                  ),
            );
            openUnit(null);
          }}
        />
      )}
      {picker !== null && (
        <TypePicker
          unitTitle={units[picker]?.title || ""}
          onClose={() => openPicker(null)}
          onPick={(mode) => {
            openDrawer({
              unit: picker,
              index: null,
              lesson: blankLesson(mode),
              key: Date.now(),
            });
            openPicker(null);
          }}
          onQuick={(mode, titles) => {
            save(
              units.map((u, k) =>
                k === picker
                  ? {
                      ...u,
                      lessons: [
                        ...u.lessons,
                        ...titles.map((title) => ({
                          ...blankLesson(mode),
                          title,
                          status: "Draft",
                        })),
                      ],
                    }
                  : u,
              ),
            );
            openPicker(null);
          }}
        />
      )}
      {drawer && (
        <LessonDrawer
          key={drawer.key}
          lesson={drawer.lesson}
          course={c}
          rows={rows}
          busy={busy}
          uploading={uploading}
          upload={upload}
          send={send}
          onClose={() => openDrawer(null)}
          onSave={(l, again) => {
            save(place(drawer.unit, drawer.index, l));
            openDrawer(
              again
                ? {
                    unit: drawer.unit,
                    index: null,
                    lesson: blankLesson(l.mode || "Text"),
                    key: Date.now(),
                  }
                : null,
            );
          }}
          onSaveNow={(l) => {
            save(place(drawer.unit, drawer.index, l));
            openDrawer(null);
          }}
        />
      )}
    </div>
  );
}

// ——— Lesson management across courses ———
export function LessonsManager({
  rows,
  busy,
  send,
  openCourse,
}: {
  rows: Row[];
  busy: boolean;
  send: Send;
  openCourse: (c: Row) => void;
}) {
  const courses = useMemo(() => rows.filter((r) => r.kind === "course"), [rows]);
  const all = useMemo(
    () =>
      courses.flatMap((c) =>
        organize(c, rows).flatMap((u, ui) =>
          u.lessons.map((l, li) => ({ c, u, ui, l, li })),
        ),
      ),
    [courses, rows],
  );
  const quizzes = rows.filter((r) => r.kind === "quiz" && r.ref);
  const [query, search] = useState("");
  const [kind, pickKind] = useState("");
  const [state, pickState] = useState("");
  const [course, pickCourse] = useState("");
  const [order, sort] = useState("default");
  const [previewOnly, setPreviewOnly] = useState(false);
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [page, turn] = useState(0);
  const [drawer, openDrawer] = useState<{
    c: Row;
    ui: number;
    li: number;
    lesson: Lesson;
    key: number;
  } | null>(null);
  const { uploading, upload } = useUploader();
  const found = all
    .filter(
      ({ c, l }) =>
        (!kind || typeOf(l.mode).mode === kind) &&
        (!state || l.status === state) &&
        (!course || c.id === course) &&
        (!previewOnly || l.preview) &&
        (l.title + " " + (l.body || ""))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "title"
        ? a.l.title.localeCompare(b.l.title)
        : order === "duration"
          ? (b.l.minutes || 0) - (a.l.minutes || 0)
          : order === "newest"
            ? (b.l.updated || "").localeCompare(a.l.updated || "")
            : 0,
    );
  const size = 20;
  const pages = Math.max(1, Math.ceil(found.length / size));
  const at = Math.min(page, pages - 1);
  const shown = found.slice(at * size, at * size + size);
  const saveLesson = (c: Row, ui: number, li: number, l: Lesson) => {
    const units = organize(c, rows);
    return send(
      coursePayload(
        c,
        units.map((u, k) =>
          k !== ui
            ? u
            : { ...u, lessons: u.lessons.map((v, j) => (j === li ? l : v)) },
        ),
      ),
    );
  };
  return (
    <div className="stack course-admin">
      <PageHead
        title={tx("Manage lessons")}
        sub={tx("View and manage all your lessons")}
        crumb={[tx("Home"), tx("Manage lessons")]}
      />
      <div className="kpi-row six">
        <Stat
          label="Total lessons"
          value={all.length}
          Icon={BookOpen}
          tone="copper"
        />
        <Stat
          label="Published"
          value={all.filter((x) => x.l.status === "Published").length}
          Icon={CircleCheck}
          tone="green"
        />
        <Stat
          label="Draft"
          value={all.filter((x) => x.l.status === "Draft").length}
          Icon={Pencil}
          tone="gold"
        />
        <Stat
          label="Video"
          value={all.filter((x) => x.l.mode === "Video").length}
          Icon={Video}
          tone="blue"
        />
        <Stat
          label="Quizzes"
          value={quizzes.length}
          Icon={HelpCircle}
          tone="amber"
        />
        <Stat
          label="Free preview"
          value={all.filter((x) => x.l.preview).length}
          Icon={Eye}
          tone="slate"
        />
      </div>
      <div className="panel stack">
        <div className="row toolbar-filters">
          <label className="search">
            <Search />
            <input
              placeholder={tx("Search lessons…")}
              value={query}
              onChange={(e) => (search(e.target.value), turn(0))}
            />
          </label>
          <select aria-label={tx("Type")}
            value={kind}
            onChange={(e) => (pickKind(e.target.value), turn(0))}
          >
            <option value="">{tx("All types")}</option>
            {[
              "Video",
              "Quiz",
              "Assignment",
              "Article",
              "Text",
              "In class",
              "PDF",
              "Audio",
              "File",
              "Link",
              "Interactive",
              "Presentation",
            ].map((m) => (
              <option key={m} value={m}>
                {tx(typeOf(m).label)}
              </option>
            ))}
          </select>
          <select aria-label={tx("Status")}
            value={state}
            onChange={(e) => (pickState(e.target.value), turn(0))}
          >
            <option value="">{tx("All statuses")}</option>
            <option value="Published">{tx("Published")}</option>
            <option value="Draft">{tx("Draft")}</option>
          </select>
          <select aria-label={tx("Course")}
            value={course}
            onChange={(e) => (pickCourse(e.target.value), turn(0))}
          >
            <option value="">{tx("All courses")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <select aria-label={tx("Sort by")} value={order} onChange={(e) => sort(e.target.value)}>
            <option value="default">{tx("Default order")}</option>
            <option value="newest">{tx("Recently updated")}</option>
            <option value="title">{tx("Title")}</option>
            <option value="duration">{tx("Longest first")}</option>
          </select>
        </div>
        <div className="row between">
          <label className="switch-row">
            <input
              type="checkbox"
              className="switch"
              checked={previewOnly}
              onChange={(e) => (setPreviewOnly(e.target.checked), turn(0))}
            />{" "}
            {tx("Free preview only")}
          </label>
          <div className="row">
            <button
              type="button"
              className={"icon" + (layout === "list" ? " selected" : "")}
              title={tx("List")}
              onClick={() => setLayout("list")}
            >
              <List />
            </button>
            <button
              type="button"
              className={"icon" + (layout === "grid" ? " selected" : "")}
              title={tx("Grid")}
              onClick={() => setLayout("grid")}
            >
              <LayoutGrid />
            </button>
          </div>
        </div>
      </div>
      <section className={"panel lesson-table " + layout}>
        <div className="row between table-head">
          <h3>
            <BookOpen /> {tx("Lesson list")}
          </h3>
          <span className="pill">
            {found.length} {tx("lessons")}
          </span>
        </div>
        {!shown.length && (
          <p className="empty">{tx("No lessons match these filters.")}</p>
        )}
        {shown.map(({ c, u, ui, l, li }, n) => {
          const lt = typeOf(l.mode);
          return (
            <div className="lesson-line" key={c.id + ui + "-" + li}>
              <span className="num">{at * size + n + 1}</span>
              <i className={"type-ico t-" + lt.mode.toLowerCase()}>
                <lt.icon />
              </i>
              <div className="lesson-text">
                <b dir="auto">{l.title}</b>
                <small className="where">
                  <button
                    type="button"
                    className="link"
                    onClick={() => openCourse(c)}
                  >
                    <BookOpen /> <span dir="auto">{c.title}</span>
                  </button>
                  {" · "}
                  <Folder /> <span dir="auto">{u.title}</span>
                </small>
                <div className="row tags">
                  <span className="pill">{tx(lt.label)}</span>
                  <span className="pill">
                    <Clock /> {duration(l.minutes) || "—"}
                  </span>
                  {l.preview && (
                    <span className="pill teal">
                      <Unlock /> {tx("Free preview")}
                    </span>
                  )}
                </div>
                {l.body && (
                  <small className="excerpt" dir="auto">
                    {l.body.slice(0, 180)}
                  </small>
                )}
              </div>
              <span className={"pill " + l.status}>
                {l.status === "Draft" ? tx("Draft") : tx("Published")}
              </span>
              <div className="row actions">
                <button
                  type="button"
                  className="icon"
                  title={tx("Edit lesson")}
                  onClick={() =>
                    openDrawer({ c, ui, li, lesson: l, key: Date.now() })
                  }
                >
                  <Pencil />
                </button>
                <button
                  type="button"
                  className="icon"
                  disabled={busy}
                  title={
                    l.status === "Draft"
                      ? tx("Show to learners")
                      : tx("Hide from learners")
                  }
                  onClick={() =>
                    saveLesson(c, ui, li, {
                      ...l,
                      status: l.status === "Draft" ? "Published" : "Draft",
                    })
                  }
                >
                  {l.status === "Draft" ? <Eye /> : <EyeOff />}
                </button>
              </div>
            </div>
          );
        })}
        {pages > 1 && (
          <div className="row pager">
            {Array.from({ length: pages }, (_, i) => (
              <button
                type="button"
                key={i}
                className={i === at ? "selected" : ""}
                onClick={() => turn(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </section>
      {drawer && (
        <LessonDrawer
          key={drawer.key}
          lesson={drawer.lesson}
          course={drawer.c}
          rows={rows}
          busy={busy}
          uploading={uploading}
          upload={upload}
          send={send}
          onClose={() => openDrawer(null)}
          onSave={(l) => {
            saveLesson(drawer.c, drawer.ui, drawer.li, l);
            openDrawer(null);
          }}
          onSaveNow={(l) => {
            saveLesson(drawer.c, drawer.ui, drawer.li, l);
            openDrawer(null);
          }}
        />
      )}
    </div>
  );
}

// The course's learners: add students by hand, withdraw one, and see each
// learner's progress through the lessons.
function Roster({
  open = false,
  course: c,
  rows,
  users,
  roster,
  busy,
  send,
}: {
  open?: boolean;
  course: Row;
  rows: Row[];
  users: Omit<User, "epoch">[];
  roster: Row[];
  busy: boolean;
  send: (p?: any) => Promise<unknown>;
}) {
  const [adding, add] = useState(open);
  const [query, setQuery] = useState("");
  const [picked, pick] = useState<string[]>([]);
  const inCourse = new Set(roster.map((r) => r.student));
  const lessons = rows.filter(
    (r) => r.kind === "lesson" && r.course === c.id && r.status !== "Draft",
  ).length;
  const doneBy = (id?: string) =>
    rows.filter((r) => r.kind === "lessondone" && r.course === c.id && r.student === id).length;
  const q = query.trim().toLowerCase();
  const candidates = users
    .filter(
      (u) =>
        u.role === "student" &&
        !inCourse.has(u.id) &&
        (!q || u.name.toLowerCase().includes(q) || (u.email || "").toLowerCase().includes(q)),
    )
    .slice(0, 50);
  const person = (id?: string) => users.find((u) => u.id === id);
  return (
    <div className="stack roster">
      <div className="row between">
        <b>
          {roster.length} {tx("enrolled students")}
        </b>
        <button type="button" className="primary" onClick={() => add(!adding)}>
          <Plus /> {tx("Add students")}
        </button>
      </div>
      {adding && (
        <div className="panel stack enrol-box">
          <div className="search">
            <Search />
            <input
              autoFocus
              placeholder={tx("Search students by name or email")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {candidates.length ? (
            <div className="enrol-list">
              {candidates.map((u) => (
                <label key={u.id} className="check">
                  <input
                    type="checkbox"
                    style={{ width: "auto" }}
                    checked={picked.includes(u.id)}
                    onChange={(e) =>
                      pick(e.target.checked ? [...picked, u.id] : picked.filter((x) => x !== u.id))
                    }
                  />
                  <span dir="auto">{u.name}</span>
                  <small>{u.email}</small>
                </label>
              ))}
            </div>
          ) : (
            <p className="empty">{tx("No other students match.")}</p>
          )}
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy || !picked.length}
              onClick={async () => {
                const ok = await send({ action: "enrollMany", course: c.id, students: picked });
                if (ok) {
                  pick([]);
                  setQuery("");
                  add(false);
                }
              }}
            >
              <Users /> {tx("Enrol")} {picked.length ? "(" + picked.length + ")" : ""}
            </button>
            <button type="button" onClick={() => add(false)}>
              {tx("Cancel")}
            </button>
          </div>
        </div>
      )}
      {roster.length ? (
        <table>
          <thead>
            <tr>
              <th>{tx("Student")}</th>
              <th>{tx("Email")}</th>
              <th>{tx("Enrolled")}</th>
              <th>{tx("Progress")}</th>
              <th aria-label={tx("Actions")} />
            </tr>
          </thead>
          <tbody>
            {roster.map((r) => {
              const done = doneBy(r.student);
              const pct = lessons ? Math.round((done * 100) / lessons) : 0;
              return (
                <tr key={r.id}>
                  <td dir="auto">{person(r.student)?.name || ""}</td>
                  <td>{person(r.student)?.email}</td>
                  <td>{new Date(r.created).toLocaleDateString("en-GB")}</td>
                  <td>
                    {pct}% <small>({done}/{lessons})</small>
                  </td>
                  <td>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(tx("Withdraw this student from the course?")))
                          send({ action: "status", id: r.id, status: "Withdrawn" });
                      }}
                    >
                      {tx("Withdraw from course")}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="empty">{tx("No students enrolled yet.")}</p>
      )}
    </div>
  );
}
