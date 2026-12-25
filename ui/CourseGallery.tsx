"use client";
import { useMemo, useState } from "react";
import { tx } from "./i18n";
import {
  BookOpen,
  Layers,
  Users,
  Clock,
  Search,
  LayoutGrid,
  List,
  Eye,
  Pencil,
  FileText,
  CircleCheck,
  GraduationCap,
} from "lucide-react";
import { programs, type Row } from "../lib/domain";

const money = (amount: number, currency = "USD") => {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: amount % 1 ? 2 : 0,
    }).format(amount);
  } catch {
    return currency + " " + amount;
  }
};
// A sale shows when it has a price and today is inside its window.
function onSale(c: Row) {
  const now = Date.now();
  return (
    c.salePrice != null &&
    (!c.saleStart || Date.parse(c.saleStart) <= now) &&
    (!c.saleEnd || Date.parse(c.saleEnd) > now)
  );
}
const statusLabel = (s: string) => s;

export function CourseCard({
  course: c,
  lessons,
  units,
  students,
  minutes,
  open,
  edit,
  study,
}: {
  course: Row;
  lessons: number;
  units: number;
  students: number;
  minutes?: number;
  open?: () => void;
  edit?: () => void;
  study?: () => void;
}) {
  return (
    <article className="course-card">
      <div className="cover">
        {c.file ? (
          <img src={"/api/files/" + c.file} alt="" loading="lazy" />
        ) : (
          <BookOpen />
        )}
        <span className={"tag " + c.status}>{tx(statusLabel(c.status))}</span>
        <span className="price">
          {!c.amount ? (
            tx("Free")
          ) : onSale(c) ? (
            <>
              {money(c.salePrice!, c.currency)}{" "}
              <s>{money(c.amount, c.currency)}</s>
            </>
          ) : (
            money(c.amount, c.currency)
          )}
        </span>
      </div>
      <div className="stack body">
        <small className="category">
          {tx(c.program || "")}
          {c.level ? " · " + tx(c.level) : ""}
        </small>
        <h3 dir="auto">{c.title}</h3>
        {c.titleAr && <small dir="rtl">{c.titleAr}</small>}
        {c.summary && <p dir="auto">{c.summary}</p>}
        <div className="meta">
          <span>
            <Layers /> {units} {tx("units")}
          </span>
          <span>
            <FileText /> {lessons} {tx("lessons")}
          </span>
          <span>
            <Users /> {students}
          </span>
          {minutes ? (
            <span>
              <Clock /> {Math.round(minutes / 60)} {tx("h")}
            </span>
          ) : null}
        </div>
        {(open || edit || study) && (
          <div className="row actions">
            {open && (
              <button type="button" onClick={open}>
                <Eye /> {tx("View details")}
              </button>
            )}
            {study && lessons > 0 && (
              <button type="button" onClick={study}>
                <GraduationCap /> {tx(open ? "Student view" : "Open the course")}
              </button>
            )}
            {edit && (
              <button type="button" className="primary" onClick={edit}>
                <Pencil /> {tx("Build")}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

const pageSize = 12;
export default function CourseGallery({
  rows,
  canEdit,
  open,
  edit,
  initialStatus = "",
  create,
  study,
}: {
  study?: (c: Row) => void;
  initialStatus?: string;
  create?: () => void;
  rows: Row[];
  canEdit: (c: Row) => boolean;
  open?: (c: Row) => void;
  edit: (c: Row) => void;
}) {
  const [query, search] = useState("");
  const [program, pickProgram] = useState("");
  const [level, pickLevel] = useState("");
  const [status, pickStatus] = useState(initialStatus);
  const [order, sort] = useState("newest");
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const [page, turn] = useState(0);
  const courses = rows.filter((r) => r.kind === "course");
  const counts = useMemo(() => {
    const lessons = new Map<string, Row[]>(),
      students = new Map<string, Set<string>>();
    for (const r of rows) {
      if (r.kind === "lesson" && r.course)
        lessons.set(r.course, [...(lessons.get(r.course) || []), r]);
      if (r.kind === "enrollment" && r.status === "Active" && r.course)
        students.set(
          r.course,
          (students.get(r.course) || new Set()).add(r.student!),
        );
    }
    return { lessons, students };
  }, [rows]);
  const learners = new Set(
    rows
      .filter((r) => r.kind === "enrollment" && r.status === "Active")
      .map((r) => r.student),
  ).size;
  const by = (s: string) => courses.filter((c) => c.status === s).length;
  const found = courses
    .filter(
      (c) =>
        (!program || c.program === program) &&
        (!level || c.level === level) &&
        (!status || c.status === status) &&
        (c.title + " " + (c.titleAr || "") + " " + (c.summary || ""))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      order === "students"
        ? (counts.students.get(b.id)?.size || 0) -
          (counts.students.get(a.id)?.size || 0)
        : order === "title"
          ? a.title.localeCompare(b.title)
          : order === "oldest"
            ? a.created.localeCompare(b.created)
            : b.updated.localeCompare(a.updated),
    );
  const pages = Math.max(1, Math.ceil(found.length / pageSize));
  const at = Math.min(page, pages - 1);
  const shown = found.slice(at * pageSize, at * pageSize + pageSize);
  const stats: [string, number, any, string][] = [
    ["Total courses", courses.length, BookOpen, ""],
    ["Published", by("Published"), CircleCheck, "Published"],
    ["Drafts", by("Draft"), FileText, "Draft"],
    ["Learners enrolled", learners, Users, ""],
  ];
  return (
    <div className="stack course-gallery">
      <div className="stat-row">
        {stats.map(([label, n, Icon, s]) => (
          <button
            type="button"
            key={label}
            className={"stat" + (s && status === s ? " selected" : "")}
            onClick={() => {
              if (s || label === "Total courses")
                pickStatus(s === status ? "" : s);
              turn(0);
            }}
          >
            <i>
              <Icon />
            </i>
            <span>
              <b>{n}</b>
              <small>{tx(label)}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="panel stack">
        <div className="row between">
          <h2>{tx("Course list")}</h2>
          <div className="row">
            {create && (
              <button type="button" className="primary" onClick={create}>
                <Pencil /> {tx("Create a new course")}
              </button>
            )}
            <button
              type="button"
              className={"icon" + (layout === "grid" ? " selected" : "")}
              title={tx("Grid")}
              onClick={() => setLayout("grid")}
            >
              <LayoutGrid />
            </button>
            <button
              type="button"
              className={"icon" + (layout === "list" ? " selected" : "")}
              title={tx("List")}
              onClick={() => setLayout("list")}
            >
              <List />
            </button>
          </div>
        </div>
        <div className="row toolbar-filters">
          <label className="search">
            <Search />
            <input
              placeholder={tx("Search courses")}
              value={query}
              onChange={(e) => {
                search(e.target.value);
                turn(0);
              }}
            />
          </label>
          <select aria-label={tx("Category")}
            value={program}
            onChange={(e) => (pickProgram(e.target.value), turn(0))}
          >
            <option value="">{tx("All categories")}</option>
            {programs.map((p) => (
              <option key={p} value={p}>
                {tx(p)}
              </option>
            ))}
          </select>
          <select aria-label={tx("Level")}
            value={level}
            onChange={(e) => (pickLevel(e.target.value), turn(0))}
          >
            <option value="">{tx("All levels")}</option>
            {[...new Set(courses.map((c) => c.level).filter(Boolean))].map(
              (l) => (
                <option key={l} value={l}>
                  {tx(l!)}
                </option>
              ),
            )}
          </select>
          <select aria-label={tx("Status")}
            value={status}
            onChange={(e) => (pickStatus(e.target.value), turn(0))}
          >
            <option value="">{tx("All statuses")}</option>
            {["Published", "Draft", "Archived"].map((s) => (
              <option key={s} value={s}>
                {tx(statusLabel(s))}
              </option>
            ))}
          </select>
          <select aria-label={tx("Sort by")} value={order} onChange={(e) => sort(e.target.value)}>
            <option value="newest">{tx("Recently updated")}</option>
            <option value="oldest">{tx("Oldest")}</option>
            <option value="title">{tx("Title")}</option>
            <option value="students">{tx("Most students")}</option>
          </select>
        </div>
        {shown.length ? (
          <div className={layout === "grid" ? "course-grid" : "course-list"}>
            {shown.map((c) => {
              const lessons = counts.lessons.get(c.id) || [];
              return (
                <CourseCard
                  key={c.id}
                  course={c}
                  lessons={lessons.length}
                  units={c.units?.length || 0}
                  students={counts.students.get(c.id)?.size || 0}
                  minutes={lessons.reduce((n, l) => n + (l.minutes || 0), 0)}
                  open={open ? () => open(c) : undefined}
                  edit={canEdit(c) ? () => edit(c) : undefined}
                  study={study ? () => study(c) : undefined}
                />
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <BookOpen />
            <p>{tx("No courses match these filters.")}</p>
          </div>
        )}
        <div className="row between">
          <small>
            {found.length
              ? tx("Showing") +
                " " +
                (at * pageSize + 1) +
                "–" +
                (at * pageSize + shown.length) +
                " " +
                tx("of") +
                " " +
                found.length
              : ""}
          </small>
          {pages > 1 && (
            <div className="row">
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
        </div>
      </div>
    </div>
  );
}
