"use client";
import { activeLocale, tx } from "./i18n";
import { useState } from "react";
import { UserRound, BookOpen, Mail } from "lucide-react";
import type { Row, User } from "../lib/domain";
export default function Member({
  person,
  admin,
  rows,
  show,
  send,
  busy,
  message,
  compact,
}: {
  // In the full file page, the record and payments have their own sections.
  compact?: boolean;
  person: Omit<User, "epoch">;
  admin: boolean;
  rows: Row[];
  show: (r: Row) => void;
  send: (data: any) => Promise<unknown>;
  busy: boolean;
  message?: () => void;
}) {
  const [title, change] = useState(person.name);
  const learner = person.role === "student";
  const own = rows.filter((x) => x.student === person.id);
  const courses = rows.filter(
    (c) =>
      c.kind === "course" &&
      (learner
        ? own.some(
            (x) =>
              x.kind === "enrollment" &&
              x.status === "Active" &&
              x.course === c.id,
          )
        : c.teacher === person.id),
  );
  const attendance = own.filter((x) => x.kind === "attendance" && !x.archived),
    attempts = own.filter((x) => x.kind === "submission"),
    scored = attempts.filter((x) => x.score != null);
  const taught = rows.filter(
    (x) =>
      x.kind === "session" &&
      !x.archived &&
      x.teacher === person.id &&
      x.status !== "Cancelled",
  );
  const enrolled = new Set(
    rows
      .filter(
        (x) =>
          x.kind === "enrollment" &&
          x.status === "Active" &&
          courses.some((c) => c.id === x.course),
      )
      .map((x) => x.student),
  );
  // Totals of sessions and attendance moved to the archive.
  const tally = rows.find((x) => x.kind === "tally" && x.ref === person.id);
  const summary = learner
    ? [
        [
          "Present / marked",
          attendance.filter((x) => x.status === "Present").length +
            (tally?.present || 0) +
            " / " +
            (attendance.length + (tally?.marked || 0)),
        ],
        ["Submissions", attempts.length],
        [
          "Mean grade",
          scored.length
            ? Math.round(
                scored.reduce((n, r) => n + r.score!, 0) / scored.length,
              ) + "%"
            : "—",
        ],
      ]
    : [
        ["Learners", enrolled.size],
        [
          "Completed classes",
          taught.filter((x) => x.status === "Completed").length +
            (tally?.completedClasses || 0),
        ],
        [
          "Scheduled classes",
          taught.filter((x) => x.status === "Scheduled").length,
        ],
      ];
  return (
    <div className="stack">
      {!compact && (
      <div className="row">
        <UserRound />
        <strong>{person.name}</strong>
        <span className="tag">{person.role}</span>
        <small>{person.enabled ? tx("Active") : tx("Disabled")}</small>
      </div>
      )}
      {admin && (
        <>
          {!compact && <p>{person.email}</p>}
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              send({ action: "rename", id: person.id, name: title });
            }}
          >
            <label>
              {tx("Display name")}
              <input
                required
                dir="auto"
                maxLength={90}
                value={title}
                onChange={(e) => change(e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={!title.trim() || title.trim() === person.name || busy}
            >
              {tx("Save name")}
            </button>
          </form>
        </>
      )}
      {message && !compact && (
        <button onClick={message}>
          <Mail />
          {tx("Send message")}
        </button>
      )}
      {person.role !== "admin" && (
        <>
          {!compact && (
          <div className="student-summary">
            {summary.map(([k, v]) => (
              <div key={k}>
                <strong>{v}</strong>
                <small>{tx(String(k))}</small>
              </div>
            ))}
          </div>
          )}
          <h3>
            {tx("Courses ·")} {courses.length}
          </h3>
          {admin && person.enabled && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                const course = String(
                  new FormData(e.currentTarget).get("course"),
                );
                if (!course) return;
                if (
                  !learner &&
                  !confirm(
                    "Make " +
                      person.name +
                      " the instructor of this course? Its future classes move too.",
                  )
                )
                  return;
                send(
                  learner
                    ? { action: "enrollMany", course, students: [person.id] }
                    : { action: "assignTeacher", course, teacher: person.id },
                );
              }}
            >
              <label>
                {learner ? tx("Enroll in course") : tx("Assign as instructor")}
                <select name="course" required defaultValue="">
                  <option value="">{tx("Choose…")}</option>
                  {rows
                    .filter(
                      (c) =>
                        c.kind === "course" &&
                        c.status === "Published" &&
                        !courses.some((x) => x.id === c.id),
                    )
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                </select>
              </label>
              <button className="primary" disabled={busy}>
                {learner ? tx("Enroll") : tx("Assign")}
              </button>
            </form>
          )}
          {courses.map((c) => (
            <button key={c.id} className="entry" onClick={() => show(c)}>
              <BookOpen />
              <span dir="auto">{c.title}</span>
              <small>{c.status}</small>
            </button>
          ))}
          {learner && !compact && (
            <>
              <h3>{tx("Learning history")}</h3>
              {own
                .filter((r) =>
                  [
                    "attendance",
                    "evaluation",
                    "submission",
                    "certificate",
                  ].includes(r.kind),
                )
                .map((r) => (
                  <button className="entry" key={r.id} onClick={() => show(r)}>
                    <div>
                      <strong dir="auto">{r.title}</strong>
                      <small>
                        {r.kind} ·{" "}
                        {new Date(r.updated).toLocaleDateString(activeLocale())}
                      </small>
                    </div>
                    <span className="tag">
                      {r.score != null ? r.score + "/100" : r.status}
                    </span>
                  </button>
                ))}
              {admin && (
                <>
                  <h3>{tx("Subscriptions and payments")}</h3>
                  {own
                    .filter((r) =>
                      ["subscription", "payment", "order"].includes(r.kind),
                    )
                    .map((r) => (
                      <button
                        className="entry"
                        key={r.id}
                        onClick={() => show(r)}
                      >
                        <div>
                          <strong>{r.title}</strong>
                          <small>{r.kind}</small>
                        </div>
                        <span>
                          {r.amount != null ? "$" + r.amount : r.hours + " h"} ·{" "}
                          {r.status}
                        </span>
                      </button>
                    ))}
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
