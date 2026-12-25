"use client";
// Exam administration like the original platform: quiz management, quiz
// details, settings, questions, attempts with question-by-question marking,
// results and analytics, a student preview, and proctoring.
import { personLink } from "./links";
import { levelResult } from "../lib/levels";
import { useEffect, useMemo, useState } from "react";
import {
  HelpCircle,
  ListOrdered,
  Users,
  TrendingUp,
  Search,
  EllipsisVertical,
  Pencil,
  Eye,
  Award,
  Clock,
  BarChart3,
  ArrowRight,
  ClipboardList,
  Plus,
  CircleCheck,
  CircleX,
  Target,
  Shield,
  Flag,
  RefreshCw,
  Save,
  BookOpen,
  FileText,
} from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { api } from "./api";
import type { Row, User } from "../lib/domain";
import {
  QuizAuthor,
  QuizResponse,
  fromQuiz,
  toPayload,
  kindLabels,
  type EditableQuestion,
  type Kind,
} from "./Quiz";

type Send = (p: any) => Promise<unknown>;
type People = Omit<User, "epoch">[];
export type QuizPage =
  "details" | "edit" | "questions" | "attempts" | "results" | "preview";

const pct = (n: number) => Math.round(n * 10) / 10 + "%";
const when = (v?: string) =>
  v
    ? new Date(v).toLocaleString([], {
        dateStyle: "short",
        timeStyle: "short",
      })
    : "—";
// An attempt's percentage, and whether it passed, failed or waits for marks.
export function outcome(a: Row, quiz?: Row) {
  const percent =
    a.score ?? (a.points ? Math.round(((a.earned || 0) * 100) / a.points) : 0);
  const state =
    a.status !== "Graded"
      ? "Needs grading"
      : quiz?.pass == null
        ? "Graded"
        : percent >= quiz.pass
          ? "Passed"
          : "Failed";
  return { percent, state };
}
// Attempts for administrators are loaded on demand; staff of a course have
// them in their own data already.
export { useRows } from "./shared";
function Kpi({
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
function Head({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="panel page-head row between">
      <div>
        <h2>{tx(title)}</h2>
        {sub && <small dir="auto">{tx(sub)}</small>}
      </div>
      <div className="row">{children}</div>
    </div>
  );
}
const questionTotal = (q: Row) =>
  (q.questions || []).reduce((n, x) => n + (x.points ?? 1), 0);
const courseName = (rows: Row[], id?: string) =>
  rows.find((r) => r.kind === "course" && r.id === id)?.title || "—";
const lessonName = (rows: Row[], id?: string) =>
  rows.find((r) => r.kind === "lesson" && r.id === id)?.title || "";

// ——— Quiz management ———
export function QuizzesManager({
  rows,
  attempts,
  open,
  create,
}: {
  rows: Row[];
  attempts: Row[];
  open: (quiz: Row, page: QuizPage) => void;
  create: () => void;
}) {
  const quizzes = rows.filter((r) => r.kind === "quiz");
  const courses = rows.filter((r) => r.kind === "course");
  const [course, pickCourse] = useState("");
  const [mode, pickMode] = useState("");
  const [query, search] = useState("");
  const [page, turn] = useState(0);
  const [menu, setMenu] = useState("");
  const byQuiz = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const a of attempts) m.set(a.ref!, [...(m.get(a.ref!) || []), a]);
    return m;
  }, [attempts]);
  const graded = attempts.filter((a) => a.status === "Graded");
  const passed = graded.filter((a) => {
    const q = quizzes.find((x) => x.id === a.ref);
    return outcome(a, q).state === "Passed";
  }).length;
  const found = quizzes.filter(
    (q) =>
      (!course || q.course === course) &&
      (!mode || (q.mode || "Quiz") === mode) &&
      q.title.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const size = 12;
  const pages = Math.max(1, Math.ceil(found.length / size));
  const at = Math.min(page, pages - 1);
  return (
    <div className="stack course-admin">
      <Head
        title="Quizzes management"
        sub="View and manage your course quizzes"
      >
        <button type="button" className="primary" onClick={create}>
          <Plus /> {tx("Create new quiz")}
        </button>
      </Head>
      <div className="kpi-row">
        <Kpi
          label="Total quizzes"
          value={quizzes.length}
          Icon={HelpCircle}
          tone="copper"
        />
        <Kpi
          label="Total questions"
          value={quizzes.reduce((n, q) => n + (q.questions?.length || 0), 0)}
          Icon={ListOrdered}
          tone="blue"
        />
        <Kpi
          label="Attempts"
          value={attempts.length}
          Icon={Users}
          tone="green"
        />
        <Kpi
          label="Pass rate"
          value={pct(graded.length ? (passed * 100) / graded.length : 0)}
          Icon={TrendingUp}
          tone="amber"
        />
      </div>
      <div className="panel row toolbar-filters">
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
        <select aria-label={tx("Type")}
          value={mode}
          onChange={(e) => (pickMode(e.target.value), turn(0))}
        >
          <option value="">{tx("All types")}</option>
          {["Quiz", "Unit test", "Midterm", "Final exam", "Placement test"].map(
            (m) => (
              <option key={m} value={m}>
                {tx(m)}
              </option>
            ),
          )}
        </select>
        <label className="search">
          <Search />
          <input
            placeholder={tx("Search…")}
            value={query}
            onChange={(e) => (search(e.target.value), turn(0))}
          />
        </label>
      </div>
      {!found.length && (
        <p className="panel empty">{tx("No quizzes match these filters.")}</p>
      )}
      <div className="quiz-grid">
        {found.slice(at * size, at * size + size).map((q) => {
          const tries = byQuiz.get(q.id) || [];
          const done = tries.filter((a) => a.status === "Graded");
          const ok = done.filter(
            (a) => outcome(a, q).state === "Passed",
          ).length;
          const rate = done.length ? (ok * 100) / done.length : 0;
          return (
            <article className="quiz-card" key={q.id}>
              <header className="row between">
                <button
                  type="button"
                  className="quiz-title"
                  onClick={() => open(q, "details")}
                >
                  <i>
                    <HelpCircle />
                  </i>
                  <b dir="auto">{q.title}</b>
                </button>
                <div className="menu-wrap">
                  <button
                    type="button"
                    className="icon"
                    title={tx("More")}
                    onClick={() => setMenu(menu === q.id ? "" : q.id)}
                  >
                    <EllipsisVertical />
                  </button>
                  {menu === q.id && (
                    <div className="menu-backdrop" onClick={() => setMenu("")} />
                  )}
                  {menu === q.id && (
                    <div className="menu-list" onClick={() => setMenu("")}>
                      {(
                        [
                          ["details", "Details", FileText],
                          ["edit", "Edit quiz", Pencil],
                          ["questions", "Manage questions", ListOrdered],
                          ["attempts", "View attempts", Users],
                          ["results", "Results and analytics", BarChart3],
                          ["preview", "Preview as student", Eye],
                        ] as const
                      ).map(([p, label, Icon]) => (
                        <button
                          type="button"
                          key={p}
                          onClick={() => open(q, p)}
                        >
                          <Icon /> {tx(label)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </header>
              <div className="quiz-nums">
                <span>
                  <b>{q.questions?.length || 0}</b>
                  <small>{tx("Questions")}</small>
                </span>
                <span className="green">
                  <b>{q.minutes || "∞"}</b>
                  <small>{tx("min")}</small>
                </span>
                <span className="teal">
                  <b>{tries.length}</b>
                  <small>{tx("Attempts")}</small>
                </span>
              </div>
              <div className="pair-row">
                <small>{tx("Passing score")}</small>
                <b>{q.pass != null ? q.pass + "%" : "—"}</b>
              </div>
              <div className="pair-row">
                <small>{tx("Pass rate")}</small>
                <span className="row tight">
                  <span className="mini-bar">
                    <i style={{ width: rate + "%" }} />
                  </span>
                  <b>{pct(rate)}</b>
                </span>
              </div>
              <footer dir="auto">
                <BookOpen /> {courseName(rows, q.course)}
              </footer>
            </article>
          );
        })}
      </div>
      <div className="row between">
        <small>
          {found.length
            ? tx("Showing") +
              " " +
              (at * size + 1) +
              "–" +
              Math.min(found.length, at * size + size) +
              " " +
              tx("of") +
              " " +
              found.length
            : ""}
        </small>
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
      </div>
    </div>
  );
}

// ——— One quiz ———
const flags: [keyof Row, string][] = [
  ["shuffle", "Shuffle questions"],
  ["shuffleOptions", "Shuffle options"],
  ["reveal", "Show correct answers"],
  ["showScore", "Show score immediately"],
  ["backNav", "Allow back navigation"],
  ["onePerPage", "One question per page"],
];
const on = (q: Row, k: keyof Row) =>
  k === "showScore" || k === "backNav" ? q[k] !== false : !!q[k];

export function QuizView({
  quiz: q,
  page,
  go,
  back,
  rows,
  attempts,
  users,
  busy,
  send,
  reload,
}: {
  quiz: Row;
  page: QuizPage;
  go: (p: QuizPage) => void;
  back: () => void;
  rows: Row[];
  attempts: Row[];
  users: People;
  busy: boolean;
  send: Send;
  reload: () => void;
}) {
  const [viewing, view] = useState<Row | null>(null);
  const keyRow = rows.find((r) => r.kind === "quiz-key" && r.ref === q.id);
  const mine = attempts.filter((a) => a.ref === q.id);
  const done = mine.filter((a) => a.status === "Graded");
  const scores = done.map((a) => outcome(a, q).percent);
  const average = scores.length
    ? scores.reduce((n, v) => n + v, 0) / scores.length
    : 0;
  const passRate = done.length
    ? (done.filter((a) => outcome(a, q).state === "Passed").length * 100) /
      done.length
    : 0;
  const name = (id?: string) => users.find((u) => u.id === id)?.name || "—";
  const hero = (
    <div className="course-hero">
      <nav className="crumbs light top">
        <button type="button" className="link" onClick={back}>
          {tx("Quizzes")}
        </button>
        <span dir="auto">{q.title}</span>
      </nav>
      <div className="row">
        <i className="hero-ico">
          <FileText />
        </i>
        <div>
          <small>{tx("Quizzes")}</small>
          <h2 dir="auto">{q.title}</h2>
          <small>
            {tx(
              {
                details: "Quiz details",
                edit: "Edit quiz",
                questions: "Manage questions",
                attempts: "Quiz attempts",
                results: "Results and analytics",
                preview: "Quiz preview",
              }[page],
            )}
          </small>
        </div>
      </div>
      <div className="row hero-actions">
        {(
          [
            ["details", "Details", FileText],
            ["edit", "Edit quiz", Pencil],
            ["questions", "Manage questions", ListOrdered],
            ["attempts", "Attempts", Users],
            ["results", "Results", Award],
            ["preview", "Preview as student", Eye],
          ] as const
        ).map(([p, label, Icon]) => (
          <button
            type="button"
            key={p}
            className={page === p ? "primary" : "ghost"}
            onClick={() => go(p)}
          >
            <Icon /> {tx(label)}
          </button>
        ))}
      </div>
    </div>
  );
  const kpis = (
    <div className="kpi-row">
      <Kpi
        label="Total attempts"
        value={mine.length}
        Icon={Users}
        tone="copper"
      />
      <Kpi
        label="Completed attempts"
        value={done.length}
        Icon={CircleCheck}
        tone="green"
      />
      <Kpi
        label="Average score"
        value={pct(average)}
        Icon={TrendingUp}
        tone="blue"
      />
      <Kpi label="Pass rate" value={pct(passRate)} Icon={Award} tone="amber" />
    </div>
  );
  return (
    <div className="stack course-admin">
      {hero}
      {page === "details" && (
        <>
          {kpis}
          <div className="details-grid reverse">
            <div className="stack">
              <section className="panel stack">
                <h3>{tx("Quiz information")}</h3>
                <div className="tile-grid">
                  <div className="tile warm">
                    <small>{tx("Questions count")}</small>
                    <b>{q.questions?.length || 0}</b>
                  </div>
                  <div className="tile green">
                    <small>{tx("Total points")}</small>
                    <b>{questionTotal(q)}</b>
                  </div>
                  <div className="tile amber">
                    <small>{tx("Passing score")}</small>
                    <b>{q.pass != null ? q.pass + "%" : "—"}</b>
                  </div>
                  <div className="tile teal">
                    <small>{tx("Time limit")}</small>
                    <b>
                      {q.minutes ? q.minutes + " " + tx("min") : tx("Not set")}
                    </b>
                  </div>
                </div>
                <h4>{tx("Quiz settings")}</h4>
                <div className="flag-grid">
                  {flags.map(([k, label]) => (
                    <span key={k} className={on(q, k) ? "ok" : ""}>
                      {on(q, k) ? <CircleCheck /> : <CircleX />} {tx(label)}
                    </span>
                  ))}
                  <span className="ok">
                    <RefreshCw /> {tx("Attempts allowed")}:{" "}
                    {q.maxAttempts === 0
                      ? tx("Unlimited")
                      : (q.maxAttempts ?? 1)}
                  </span>
                </div>
              </section>
              <section className="panel stack">
                <div className="row between">
                  <h3>{tx("Recent attempts")}</h3>
                  <button type="button" onClick={() => go("attempts")}>
                    {tx("View all")}
                  </button>
                </div>
                {mine.length ? (
                  <AttemptTable
                    attempts={mine.slice(0, 5)}
                    quizzes={[q]}
                    users={users}
                    rows={rows}
                    open={view}
                  />
                ) : (
                  <div className="empty-state">
                    <Users />
                    <b>{tx("No attempts yet")}</b>
                    <small>
                      {tx("No student has attempted this quiz yet")}
                    </small>
                  </div>
                )}
              </section>
            </div>
            <div className="stack">
              <section className="panel stack info-list">
                <h3>{tx("Quiz information")}</h3>
                <span className={"pill " + q.status}>{tx(q.status)}</span>
                {[
                  ["Lesson", lessonName(rows, q.ref) || "—"],
                  ["Course", courseName(rows, q.course)],
                  ["Exam type", tx(q.mode || "Quiz")],
                  ["Created", when(q.created)],
                  ["Last update", when(q.updated)],
                ].map(([k, v]) => (
                  <div className="pair-row" key={k}>
                    <small>{tx(k)}</small>
                    <b dir="auto">{v}</b>
                  </div>
                ))}
              </section>
              <section className="panel stack quick-actions">
                <h3>{tx("Quick actions")}</h3>
                <button type="button" onClick={() => go("edit")}>
                  <Pencil /> {tx("Edit quiz")}
                </button>
                <button type="button" onClick={() => go("questions")}>
                  <ListOrdered /> {tx("Manage questions")}
                </button>
                <button type="button" onClick={() => go("attempts")}>
                  <Users /> {tx("View attempts")}
                </button>
                <button type="button" onClick={() => go("results")}>
                  <BarChart3 /> {tx("Results and analytics")}
                </button>
              </section>
              <section className="panel stack">
                <h3>{tx("Questions summary")}</h3>
                <div className="pair-row">
                  <small>{tx("Total questions")}</small>
                  <b>{q.questions?.length || 0}</b>
                </div>
                <div className="pair-row">
                  <small>{tx("Total points")}</small>
                  <b>{questionTotal(q)}</b>
                </div>
                <button
                  type="button"
                  className="primary"
                  onClick={() => go("questions")}
                >
                  <ListOrdered /> {tx("Manage questions")}
                </button>
              </section>
            </div>
          </div>
        </>
      )}
      {page === "edit" && (
        <QuizSettings
          quiz={q}
          keyRow={keyRow}
          busy={busy}
          send={send}
          rows={rows}
          attempts={mine}
          done={() => go("details")}
        />
      )}
      {page === "questions" && (
        <QuizQuestions
          quiz={q}
          keyRow={keyRow}
          busy={busy}
          send={send}
          attempts={mine}
        />
      )}
      {page === "attempts" && (
        <>
          {kpis}
          <section className="panel stack">
            <div className="row between">
              <h3>{tx("Attempts list")}</h3>
              <span className="pill">
                {mine.length} {tx("attempts")}
              </span>
            </div>
            {mine.length ? (
              <AttemptTable
                attempts={mine}
                quizzes={[q]}
                users={users}
                rows={rows}
                open={view}
              />
            ) : (
              <p className="empty">{tx("No attempts for this quiz yet.")}</p>
            )}
          </section>
        </>
      )}
      {page === "results" && (
        <QuizResults quiz={q} attempts={mine} users={users} open={view} />
      )}
      {page === "preview" && (
        <section className="panel stack">
          <p className="notice">
            {tx(
              "This is a read-only preview. Questions appear with the settings a student receives; nothing is recorded.",
            )}
          </p>
          <div className="flag-grid">
            {flags.map(([k, label]) => (
              <span key={k} className={on(q, k) ? "ok" : ""}>
                {on(q, k) ? <CircleCheck /> : <CircleX />} {tx(label)}
              </span>
            ))}
            <span>
              <Clock /> {tx("Time limit")}:{" "}
              {q.minutes ? q.minutes + " " + tx("min") : tx("Not set")}
            </span>
          </div>
          {q.body && (
            <p className="pre" dir="auto">
              {q.body}
            </p>
          )}
          <form className="quiz-preview" onSubmit={(e) => e.preventDefault()}>
            <fieldset disabled>
              <QuizResponse
                questions={q.questions || []}
                shuffle={!!q.shuffle}
                seed={q.id}
              />
            </fieldset>
          </form>
        </section>
      )}
      {viewing && (
        <AttemptDetails
          attempt={attempts.find((a) => a.id === viewing.id) || viewing}
          quiz={q}
          keyRow={keyRow}
          users={users}
          busy={busy}
          send={async (p) => {
            const ok = await send(p);
            reload();
            return ok;
          }}
          close={() => view(null)}
        />
      )}
    </div>
  );
}

function AttemptTable({
  attempts,
  quizzes,
  users,
  rows,
  open,
}: {
  attempts: Row[];
  quizzes: Row[];
  users: People;
  rows: Row[];
  open: (a: Row) => void;
}) {
  return (
    <div className="table-scroll">
      <table className="attempts">
        <thead>
          <tr>
            <th>{tx("Student")}</th>
            <th>{tx("Quiz")}</th>
            <th>{tx("Date")}</th>
            <th>{tx("Score")}</th>
            <th>{tx("Percentage")}</th>
            <th>{tx("Status")}</th>
            <th>{tx("Actions")}</th>
          </tr>
        </thead>
        <tbody>
          {attempts.map((a) => {
            const quiz =
              quizzes.find((q) => q.id === a.ref) ||
              rows.find((r) => r.id === a.ref);
            const { percent, state } = outcome(a, quiz);
            return (
              <tr key={a.id}>
                <td dir="auto">
                  <span className="avatar">
                    {(users.find((u) => u.id === a.student)?.name || "?")[0]}
                  </span>{" "}
                  {users.find((u) => u.id === a.student)?.name || "—"}
                </td>
                <td dir="auto">{quiz?.title || a.title}</td>
                <td>{when(a.created)}</td>
                <td>
                  {a.points != null ? (a.earned ?? 0) + " / " + a.points : "—"}
                </td>
                <td>
                  <span
                    className={
                      "pill " +
                      (state === "Passed"
                        ? "green"
                        : state === "Failed"
                          ? "red"
                          : "Draft")
                    }
                  >
                    {percent}%
                  </span>
                </td>
                <td>
                  <span
                    className={
                      "pill " +
                      (state === "Passed"
                        ? "green"
                        : state === "Failed"
                          ? "red"
                          : "Draft")
                    }
                  >
                    {tx(state)}
                  </span>
                  {a.flagged && (
                    <span
                      className="pill red"
                      title={tx("Proctoring violations recorded")}
                    >
                      <Flag />
                    </span>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    className="icon"
                    title={tx("View details")}
                    onClick={() => open(a)}
                  >
                    <Eye />
                  </button>
                  {state === "Needs grading" && (
                    <button
                      type="button"
                      className="icon"
                      title={tx("Grade")}
                      onClick={() => open(a)}
                    >
                      <Pencil />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// A learner's answer and the right answer, in words.
function answerText(q: any, a: any) {
  const type = q.type ?? "single";
  const pick = (i: any) =>
    typeof i === "number" && i >= 0 ? (q.options?.[i] ?? "—") : "—";
  if (a == null || a === "" || (Array.isArray(a) && !a.length)) return "";
  if (type === "truefalse") return a === 0 ? "✓" : a === 1 ? "✗" : "—";
  if (type === "single") return pick(a);
  if (type === "multiple") return (a as number[]).map(pick).join("، ");
  if (type === "fill") return (a as string[]).join(" / ");
  if (type === "wordbank") return (a as number[]).map(pick).join(" / ");
  if (type === "matching")
    return (q.items || [])
      .map((left: string, n: number) => left + " ← " + pick(a[n]))
      .join(" · ");
  if (type === "ordering") return (a as number[]).map(pick).join(" ← ");
  return String(a);
}
function keyText(q: any, k: any) {
  const type = q.type ?? "single";
  if (k == null) return "";
  if (type === "short") return (k as string[]).join(" / ");
  if (type === "fill")
    return (k as string[][]).map((alts) => alts.join(" | ")).join(" / ");
  if (type === "wordbank") return (k as string[]).join(" / ");
  return answerText(q, k);
}

export function AttemptDetails({
  attempt: a,
  quiz,
  keyRow,
  users,
  busy,
  send,
  close,
}: {
  attempt: Row;
  quiz: Row;
  keyRow?: Row;
  users: People;
  busy: boolean;
  send: Send;
  close: () => void;
}) {
  const questions = quiz.questions || [];
  const key: any[] = keyRow?.key ?? keyRow?.correct ?? [];
  const [marks, setMarks] = useState<Record<number, string>>({});
  const { percent, state } = outcome(a, quiz);
  const results = a.marks || [];
  const correct = results.filter((m) => m === 1).length;
  const wrong = results.filter((m) => m === 0).length;
  const blank = (a.answers || []).filter(
    (x) => x == null || x === "" || (Array.isArray(x) && !x.length),
  ).length;
  return (
    <div
      className="pop-shade side"
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <aside className="drawer wide" role="dialog" aria-modal="true">
        <header className="row between">
          <div>
            <h3 dir="auto">{quiz.title}</h3>
            <small>
              {users.find((u) => u.id === a.student)?.name} · {when(a.created)}
            </small>
          </div>
          <button
            type="button"
            className="icon"
            title={tx("Close")}
            onClick={close}
          >
            <CircleX />
          </button>
        </header>
        <div className="drawer-body stack">
          {state === "Needs grading" && (
            <p className="notice">
              {tx(
                "Some answers still need manual marking, so the final score is not settled yet.",
              )}
            </p>
          )}
          {a.flagged && (
            <p className="notice warn">
              {tx("Proctoring violations were recorded during this attempt.")}
            </p>
          )}
          <div className="kpi-row">
            <Kpi
              label="Percentage"
              value={percent + "%"}
              Icon={Target}
              tone="copper"
              note={
                quiz.pass != null ? tx("Pass mark") + " " + quiz.pass + "%" : ""
              }
            />
            <Kpi
              label="Points"
              value={(a.earned ?? 0) + " / " + (a.points ?? "—")}
              Icon={Award}
              tone="blue"
            />
            <Kpi
              label="Correct"
              value={correct}
              Icon={CircleCheck}
              tone="green"
            />
            <Kpi
              label="Incorrect"
              value={wrong}
              Icon={CircleX}
              tone="rose"
              note={tx("Unanswered") + ": " + blank}
            />
          </div>
          {!a.marks ? (
            <>
              <p className="notice">
                {tx(
                  "This attempt was recorded before question-by-question results were kept.",
                )}
              </p>
              <p className="pre" dir="auto">
                {a.body}
              </p>
            </>
          ) : (
            <ol className="answer-list">
              {questions.map((q: any, i: number) => {
                const m = results[i];
                const full = q.points ?? 1;
                return (
                  <li
                    key={i}
                    className={
                      m == null
                        ? "pending"
                        : m === 1
                          ? "right"
                          : m > 0
                            ? "part"
                            : "wrong"
                    }
                  >
                    <div className="row between">
                      <b dir="auto">
                        {q.type === "fill"
                          ? tx("Fill in the blanks") + ": " + q.prompt
                          : q.prompt}
                      </b>
                      <span className="pill">
                        {m == null
                          ? tx("Needs grading")
                          : Math.round(m * full * 100) / 100 + " / " + full}
                      </span>
                    </div>
                    <small>{tx("Student answer")}</small>
                    <p dir="auto" className="pre">
                      {answerText(q, a.answers?.[i]) || tx("No answer given")}
                    </p>
                    {q.type !== "essay" && (
                      <>
                        <small>{tx("Correct answer")}</small>
                        <p dir="auto">{keyText(q, key[i]) || "—"}</p>
                      </>
                    )}
                    <label className="row tight grade-input">
                      <span>{tx("Points")}</span>
                      <input
                        type="number"
                        min={0}
                        max={full}
                        step="0.25"
                        value={
                          marks[i] ??
                          (m == null
                            ? ""
                            : String(Math.round(m * full * 100) / 100))
                        }
                        onChange={(e) =>
                          setMarks({ ...marks, [i]: e.target.value })
                        }
                      />
                      <small>/ {full}</small>
                    </label>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        {a.marks && (
          <footer className="row">
            <button type="button" onClick={close}>
              {tx("Close")}
            </button>
            <span className="grow" />
            <button
              type="button"
              className="primary"
              disabled={busy || !Object.keys(marks).length}
              onClick={async () => {
                const points = Object.fromEntries(
                  Object.entries(marks).filter(([, v]) => v !== ""),
                );
                if (await send({ action: "gradeAttempt", id: a.id, points }))
                  setMarks({});
              }}
            >
              <Save /> {tx("Save marks")}
            </button>
          </footer>
        )}
      </aside>
    </div>
  );
}

// ——— Settings ———
const localDate = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
function settingsOf(q: Row) {
  return {
    title: q.title,
    body: q.body || "",
    mode: q.mode || "Quiz",
    pass: q.pass != null ? String(q.pass) : "",
    minutes: q.minutes ? String(q.minutes) : "",
    maxAttempts: String(q.maxAttempts ?? 1),
    shuffle: !!q.shuffle,
    shuffleOptions: q.shuffleOptions ?? !!q.shuffle,
    showScore: q.showScore !== false,
    backNav: q.backNav !== false,
    onePerPage: !!q.onePerPage,
    showAnswers: q.showAnswers || (q.reveal ? "immediately" : "never"),
    exact: !!q.exact,
    start: localDate(q.start),
    end: localDate(q.end),
  };
}
function payload(
  q: Row,
  f: ReturnType<typeof settingsOf>,
  questions: EditableQuestion[],
) {
  return {
    action: "editQuiz",
    id: q.id,
    ...f,
    start: f.start ? new Date(f.start).toISOString() : "",
    end: f.end ? new Date(f.end).toISOString() : "",
    questions: questions.map(toPayload),
  };
}
function QuizSettings({
  quiz: q,
  keyRow,
  busy,
  send,
  rows,
  attempts,
  done,
}: {
  quiz: Row;
  keyRow?: Row;
  busy: boolean;
  send: Send;
  rows: Row[];
  attempts: Row[];
  done: () => void;
}) {
  const [f, set] = useState(() => settingsOf(q));
  const put = (p: Partial<typeof f>) => set({ ...f, ...p });
  const questions = useMemo(() => fromQuiz(q, keyRow), [q, keyRow]);
  const locked = attempts.length > 0;
  return (
    <div className="details-grid reverse">
      <div className="stack">
        {q.ref && (
          <p className="notice teal">
            <BookOpen className="inline" /> {tx("Lesson")}:{" "}
            <b dir="auto">{lessonName(rows, q.ref)}</b> ·{" "}
            {courseName(rows, q.course)}
          </p>
        )}
        <section className="panel stack">
          <h3>{tx("Basic information")}</h3>
          <label>
            {tx("Quiz title")} <em className="req">*</em>
            <input
              dir="auto"
              maxLength={160}
              value={f.title}
              onChange={(e) => put({ title: e.target.value })}
            />
          </label>
          <label>
            {tx("Quiz instructions")}
            <textarea
              dir="auto"
              rows={4}
              maxLength={8000}
              value={f.body}
              onChange={(e) => put({ body: e.target.value })}
            />
          </label>
          <label>
            {tx("Exam type")}
            <select
              value={f.mode}
              onChange={(e) => put({ mode: e.target.value })}
            >
              {[
                "Quiz",
                "Unit test",
                "Midterm",
                "Final exam",
                "Placement test",
              ].map((m) => (
                <option key={m} value={m}>
                  {tx(m)}
                </option>
              ))}
            </select>
          </label>
        </section>
        <section className="panel stack">
          <h3>{tx("Quiz settings")}</h3>
          <div className="columns three">
            <label>
              {tx("Passing score (%)")}
              <input
                type="number"
                min={0}
                max={100}
                value={f.pass}
                onChange={(e) => put({ pass: e.target.value })}
              />
            </label>
            <label>
              {tx("Time limit (minutes)")}
              <input
                type="number"
                min={0}
                max={600}
                value={f.minutes}
                onChange={(e) => put({ minutes: e.target.value })}
              />
            </label>
            <label>
              {tx("Max attempts")}
              <input
                type="number"
                min={0}
                max={50}
                value={f.maxAttempts}
                onChange={(e) => put({ maxAttempts: e.target.value })}
              />
              <small>{tx("0 means unlimited")}</small>
            </label>
          </div>
          <h4>{tx("Advanced options")}</h4>
          <div className="flag-grid">
            {(
              [
                ["shuffle", "Shuffle questions"],
                ["shuffleOptions", "Shuffle options"],
                ["showScore", "Show score immediately"],
                ["backNav", "Allow back navigation"],
                ["onePerPage", "One question per page"],
                ["exact", "Strict spelling and diacritics"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="switch-row">
                <input
                  type="checkbox"
                  className="switch"
                  checked={f[k]}
                  onChange={(e) => put({ [k]: e.target.checked })}
                />{" "}
                {tx(label)}
              </label>
            ))}
          </div>
          <h4>{tx("Availability period")}</h4>
          <div className="columns">
            <label>
              {tx("Available from")}
              <input
                type="datetime-local"
                value={f.start}
                onChange={(e) => put({ start: e.target.value })}
              />
              <small>{tx("Leave empty for immediate availability")}</small>
            </label>
            <label>
              {tx("Available until")}
              <input
                type="datetime-local"
                value={f.end}
                onChange={(e) => put({ end: e.target.value })}
              />
              <small>{tx("Leave empty for no end date")}</small>
            </label>
          </div>
          <label>
            {tx("Show answers after")}
            <select
              value={f.showAnswers}
              onChange={(e) => put({ showAnswers: e.target.value })}
            >
              <option value="immediately">
                {tx("Immediately after submit")}
              </option>
              <option value="after">{tx("After the due date")}</option>
              <option value="never">{tx("Never")}</option>
            </select>
            <small>{tx("When students can see the correct answers")}</small>
          </label>
        </section>
      </div>
      <div className="stack">
        <section className="panel stack">
          <h3>{tx("Quick stats")}</h3>
          <div className="pair-row">
            <small>{tx("Questions count")}</small>
            <b>{q.questions?.length || 0}</b>
          </div>
          <div className="pair-row">
            <small>{tx("Total points")}</small>
            <b>{questionTotal(q)}</b>
          </div>
          <div className="pair-row">
            <small>{tx("Passing score")}</small>
            <b>{f.pass ? f.pass + "%" : "—"}</b>
          </div>
          <div className="pair-row">
            <small>{tx("Time limit")}</small>
            <b>{f.minutes ? f.minutes + " " + tx("min") : tx("Unlimited")}</b>
          </div>
        </section>
        <section className="panel stack">
          <button
            type="button"
            className="primary"
            disabled={busy || locked || !f.title.trim()}
            onClick={async () => {
              if (await send(payload(q, f, questions))) done();
            }}
          >
            <Save /> {tx("Save changes")}
          </button>
          <button type="button" onClick={done}>
            {tx("Cancel")}
          </button>
        </section>
        {locked && (
          <p className="notice warn">
            {tx(
              "Students have already answered this quiz, so its settings and questions are locked. Create a new quiz to change them.",
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function QuizQuestions({
  quiz: q,
  keyRow,
  busy,
  send,
  attempts,
}: {
  quiz: Row;
  keyRow?: Row;
  busy: boolean;
  send: Send;
  attempts: Row[];
}) {
  const [items, setItems] = useState<EditableQuestion[]>(() =>
    fromQuiz(q, keyRow),
  );
  const locked = attempts.length > 0;
  const points = items.reduce((n, x) => n + (Number(x.points) || 1), 0);
  const types = Object.entries(
    items.reduce(
      (m, x) => ({
        ...m,
        [x.type || "single"]: (m[x.type || "single"] || 0) + 1,
      }),
      {} as Record<string, number>,
    ),
  );
  return (
    <div className="details-grid reverse">
      <section className="panel stack">
        <div className="row between">
          <h3>
            <ListOrdered /> {tx("Questions list")}{" "}
            <span className="pill">{items.length}</span>
          </h3>
          <button
            type="button"
            className="primary"
            disabled={busy || locked || !items.length}
            onClick={() => send(payload(q, settingsOf(q), items))}
          >
            <Save /> {tx("Save questions")}
          </button>
        </div>
        {locked && (
          <p className="notice warn">
            {tx(
              "Students have already answered this quiz, so its settings and questions are locked. Create a new quiz to change them.",
            )}
          </p>
        )}
        <fieldset disabled={locked} className="plain-set">
          <QuizAuthor
            items={items}
            onChange={setItems}
            settings={false}
            quiz={q}
          />
        </fieldset>
      </section>
      <div className="stack">
        <section className="panel stack">
          <h3>
            <BarChart3 /> {tx("Quiz statistics")}
          </h3>
          <div className="pair-row">
            <small>{tx("Number of questions")}</small>
            <b>{items.length}</b>
          </div>
          <div className="pair-row">
            <small>{tx("Total points")}</small>
            <b>{points}</b>
          </div>
          <div className="pair-row">
            <small>{tx("Average points per question")}</small>
            <b>
              {items.length ? Math.round((points / items.length) * 10) / 10 : 0}
            </b>
          </div>
          <div className="pair-row">
            <small>{tx("Passing score")}</small>
            <b>{q.pass != null ? q.pass + "%" : "—"}</b>
          </div>
        </section>
        <section className="panel stack">
          <h3>{tx("Question type distribution")}</h3>
          {types.map(([k, n]) => (
            <div key={k} className="dist">
              <span className="row between">
                <span>{tx(kindLabels[k as Kind] || k)}</span>
                <small>
                  {n} ({Math.round((n * 100) / items.length)}%)
                </small>
              </span>
              <span className="mini-bar">
                <i style={{ width: (n * 100) / items.length + "%" }} />
              </span>
            </div>
          ))}
        </section>
        <section className="tip-card teal">
          <h4>{tx("Tips for creating questions")}</h4>
          <ul>
            <li>{tx("Keep questions clear and direct")}</li>
            <li>{tx("Vary question types")}</li>
            <li>{tx("Add explanations for answers")}</li>
            <li>{tx("Review questions before publishing")}</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

// ——— Results and analytics ———
function QuizResults({
  quiz: q,
  attempts,
  users,
  open,
}: {
  quiz: Row;
  attempts: Row[];
  users: People;
  open: (a: Row) => void;
}) {
  const [query, search] = useState("");
  const [result, pickResult] = useState("");
  const [band, pickBand] = useState("");
  const done = attempts.filter((a) => a.status === "Graded");
  const scores = done.map((a) => outcome(a, q).percent).sort((x, y) => x - y);
  const avg = scores.length
    ? scores.reduce((n, v) => n + v, 0) / scores.length
    : 0;
  const median = scores.length ? scores[Math.floor(scores.length / 2)] : 0;
  const passed = done.filter((a) => outcome(a, q).state === "Passed").length;
  const students = new Set(attempts.map((a) => a.student)).size;
  const bands: [string, number, number][] = [
    ["90-100%", 90, 101],
    ["80-89%", 80, 90],
    ["70-79%", 70, 80],
    ["60-69%", 60, 70],
    ["Below 60%", 0, 60],
  ];
  const perQuestion = (q.questions || []).map((_, i) => {
    const marked = attempts.filter((a) => a.marks && a.marks[i] != null);
    return marked.length
      ? (marked.reduce((n, a) => n + (a.marks![i] || 0), 0) * 100) /
          marked.length
      : null;
  });
  const shown = attempts.filter((a) => {
    const o = outcome(a, q);
    const b = bands.find(([k]) => k === band);
    return (
      (!result || o.state === result) &&
      (!b || (o.percent >= b[1] && o.percent < b[2])) &&
      (users.find((u) => u.id === a.student)?.name || "")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  return (
    <>
      <div className="kpi-row six">
        <Kpi
          label="Attempts"
          value={attempts.length}
          Icon={Users}
          tone="copper"
        />
        <Kpi
          label="Pass rate"
          value={pct(done.length ? (passed * 100) / done.length : 0)}
          Icon={Award}
          tone="green"
          note={
            passed +
            " " +
            tx("passed") +
            " · " +
            (done.length - passed) +
            " " +
            tx("failed")
          }
        />
        <Kpi
          label="Average score"
          value={pct(avg)}
          Icon={TrendingUp}
          tone="blue"
          note={tx("Median") + " " + median + "%"}
        />
        <Kpi
          label="Highest score"
          value={(scores.at(-1) ?? 0) + "%"}
          Icon={Target}
          tone="amber"
        />
        <Kpi
          label="Lowest score"
          value={(scores[0] ?? 0) + "%"}
          Icon={Target}
          tone="rose"
        />
        <Kpi
          label="Unique students"
          value={students}
          Icon={Users}
          tone="slate"
        />
      </div>
      <div className="details-grid">
        <section className="panel stack">
          <h3>{tx("Score distribution")}</h3>
          {!done.length ? (
            <p className="empty">
              {tx("Not enough data to show the distribution yet.")}
            </p>
          ) : (
            bands.map(([k, lo, hi]) => {
              const n = scores.filter((v) => v >= lo && v < hi).length;
              return (
                <div key={k} className="dist">
                  <span className="row between">
                    <span>{tx(k)}</span>
                    <small>{n}</small>
                  </span>
                  <span className="mini-bar">
                    <i style={{ width: (n * 100) / done.length + "%" }} />
                  </span>
                </div>
              );
            })
          )}
          <h3>{tx("Correct answers per question")}</h3>
          {(q.questions || []).map((x, i) => (
            <div key={i} className="dist">
              <span className="row between">
                <span dir="auto">
                  {i + 1}. {x.prompt.slice(0, 60)}
                </span>
                <small>
                  {perQuestion[i] == null
                    ? "—"
                    : Math.round(perQuestion[i]!) + "%"}
                </small>
              </span>
              <span className="mini-bar">
                <i style={{ width: (perQuestion[i] ?? 0) + "%" }} />
              </span>
            </div>
          ))}
        </section>
        <section className="panel stack">
          <h3>{tx("Filter results")}</h3>
          <div className="row toolbar-filters">
            <label className="search">
              <Search />
              <input
                placeholder={tx("Search student")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select aria-label={tx("Result")} value={result} onChange={(e) => pickResult(e.target.value)}>
              <option value="">{tx("All")}</option>
              <option value="Passed">{tx("Passed")}</option>
              <option value="Failed">{tx("Failed")}</option>
              <option value="Needs grading">{tx("Needs grading")}</option>
            </select>
            <select aria-label={tx("Level")} value={band} onChange={(e) => pickBand(e.target.value)}>
              <option value="">{tx("All scores")}</option>
              {bands.map(([k]) => (
                <option key={k} value={k}>
                  {tx(k)}
                </option>
              ))}
            </select>
          </div>
          {shown.length ? (
            <AttemptTable
              attempts={shown}
              quizzes={[q]}
              users={users}
              rows={[]}
              open={open}
            />
          ) : (
            <p className="empty">{tx("No attempts match these filters.")}</p>
          )}
        </section>
      </div>
    </>
  );
}

// ——— All attempts ———
export function AttemptsManager({
  rows,
  attempts,
  users,
  busy,
  send,
  reload,
}: {
  rows: Row[];
  attempts: Row[];
  users: People;
  busy: boolean;
  send: Send;
  reload: () => void;
}) {
  const quizzes = rows.filter((r) => r.kind === "quiz");
  const courses = rows.filter((r) => r.kind === "course");
  const mine = attempts.filter((a) => quizzes.some((q) => q.id === a.ref));
  const [course, pickCourse] = useState("");
  const [quiz, pickQuiz] = useState("");
  const [state, pickState] = useState("");
  const [viewing, view] = useState<Row | null>(null);
  const states = mine.map((a) =>
    outcome(
      a,
      quizzes.find((q) => q.id === a.ref),
    ),
  );
  const done = states.filter((o) => o.state !== "Needs grading");
  const shown = mine.filter((a) => {
    const q = quizzes.find((x) => x.id === a.ref);
    return (
      (!course || a.course === course) &&
      (!quiz || a.ref === quiz) &&
      (!state || outcome(a, q).state === state)
    );
  });
  const current = viewing && quizzes.find((q) => q.id === viewing.ref);
  return (
    <div className="stack course-admin">
      <Head title="Quiz attempts" sub="Manage and review student attempts">
        <button type="button" onClick={reload}>
          <RefreshCw /> {tx("Refresh")}
        </button>
      </Head>
      <div className="kpi-row">
        <Kpi
          label="Total attempts"
          value={mine.length}
          Icon={FileText}
          tone="copper"
        />
        <Kpi
          label="Passed attempts"
          value={states.filter((o) => o.state === "Passed").length}
          Icon={CircleCheck}
          tone="green"
        />
        <Kpi
          label="Failed attempts"
          value={states.filter((o) => o.state === "Failed").length}
          Icon={CircleX}
          tone="rose"
        />
        <Kpi
          label="Average score"
          value={pct(
            done.length
              ? done.reduce((n, o) => n + o.percent, 0) / done.length
              : 0,
          )}
          Icon={TrendingUp}
          tone="blue"
        />
      </div>
      <ResultsBoard rows={rows} attempts={mine} users={users} open={view} />
      <div className="panel row toolbar-filters">
        <select
          aria-label={tx("Course")}
          value={course}
          onChange={(e) => pickCourse(e.target.value)}
        >
          <option value="">{tx("All courses")}</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          aria-label={tx("Quiz")}
          value={quiz}
          onChange={(e) => pickQuiz(e.target.value)}
        >
          <option value="">{tx("All quizzes")}</option>
          {quizzes
            .filter((q) => !course || q.course === course)
            .map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
        </select>
        <select
          aria-label={tx("Status")}
          value={state}
          onChange={(e) => pickState(e.target.value)}
        >
          <option value="">{tx("All statuses")}</option>
          <option value="Passed">{tx("Passed")}</option>
          <option value="Failed">{tx("Failed")}</option>
          <option value="Needs grading">{tx("Needs grading")}</option>
        </select>
      </div>
      <section className="panel stack">
        <h3>{tx("Quiz attempts")}</h3>
        {shown.length ? (
          <AttemptTable
            attempts={shown}
            quizzes={quizzes}
            users={users}
            rows={rows}
            open={view}
          />
        ) : (
          <p className="empty">{tx("No attempts match these filters.")}</p>
        )}
      </section>
      {viewing && current && (
        <AttemptDetails
          attempt={attempts.find((a) => a.id === viewing.id) || viewing}
          quiz={current}
          keyRow={rows.find(
            (r) => r.kind === "quiz-key" && r.ref === current.id,
          )}
          users={users}
          busy={busy}
          send={async (p) => {
            const ok = await send(p);
            reload();
            return ok;
          }}
          close={() => view(null)}
        />
      )}
    </div>
  );
}

// ——— Results by program and level ———
// For the administration: how learners do in each program and level, and
// with which teacher, so teachers' work can be followed. Each attempt opens
// with every answer.
function ResultsBoard({
  rows,
  attempts,
  users,
  open,
}: {
  rows: Row[];
  attempts: Row[];
  users: People;
  open: (a: Row) => void;
}) {
  const courses = new Map(rows.filter((r) => r.kind === "course").map((c) => [c.id, c]));
  const quizzes = new Map(rows.filter((r) => r.kind === "quiz").map((q) => [q.id, q]));
  const name = (id?: string) => users.find((u) => u.id === id)?.name || "—";
  const programOf = (a: Row) => courses.get(a.course!)?.program || "Other";
  const levelOf = (a: Row) => {
    const c = courses.get(a.course!);
    return c?.level?.trim() || c?.title || "—";
  };
  const programs = [...new Set(attempts.map(programOf))].sort();
  const [program, setProgram] = useState("");
  const [level, setLevel] = useState("");
  const active = program && programs.includes(program) ? program : programs[0] || "";
  const inProgram = attempts.filter((a) => programOf(a) === active);
  const summary = (list: Row[]) => {
    const done = list.map((a) => outcome(a, quizzes.get(a.ref!))).filter((o) => o.state !== "Needs grading");
    const passed = done.filter((o) => o.state === "Passed").length;
    const judged = done.filter((o) => o.state === "Passed" || o.state === "Failed").length;
    return {
      attempts: list.length,
      learners: new Set(list.map((a) => a.student)).size,
      average: done.length ? Math.round(done.reduce((n, o) => n + o.percent, 0) / done.length) : null,
      pass: judged ? Math.round((passed * 100) / judged) : null,
      waiting: list.length - done.length,
    };
  };
  const levels = [...new Set(inProgram.map(levelOf))].sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
  const teachers = [...new Set(inProgram.map((a) => courses.get(a.course!)?.teacher || ""))];
  const shown = level ? inProgram.filter((a) => levelOf(a) === level) : [];
  const tone = (n: number | null) => (n == null ? "" : n >= 80 ? "ok" : n >= 60 ? "Pending" : "off");
  if (!attempts.length) return null;
  return (
    <section className="panel stack results-board">
      <div className="row between">
        <h3>{tx("Results by program and level")}</h3>
        <small>{tx("Open a level to see each learner's answers.")}</small>
      </div>
      <div className="program-tabs" role="tablist">
        {programs.map((p) => {
          const n = attempts.filter((a) => programOf(a) === p).length;
          return (
            <button
              key={p}
              role="tab"
              aria-selected={p === active}
              className={p === active ? "on" : ""}
              onClick={() => {
                setProgram(p);
                setLevel("");
              }}
            >
              {tx(p)} <span className="tag">{n}</span>
            </button>
          );
        })}
      </div>
      <div className="level-cards">
        {levels.map((l) => {
          const s = summary(inProgram.filter((a) => levelOf(a) === l));
          const who = [...new Set(inProgram.filter((a) => levelOf(a) === l).map((a) => name(courses.get(a.course!)?.teacher)))];
          return (
            <button key={l} className={"level-card" + (level === l ? " on" : "")} onClick={() => setLevel(level === l ? "" : l)}>
              <b dir="auto">{tx(l)}</b>
              <small dir="auto">{who.join("، ")}</small>
              <span className="level-nums">
                <span>
                  <strong className={"tag " + tone(s.average)}>{s.average != null ? s.average + "%" : "—"}</strong>
                  <small>{tx("Average")}</small>
                </span>
                <span>
                  <strong>{s.pass != null ? s.pass + "%" : "—"}</strong>
                  <small>{tx("Pass rate")}</small>
                </span>
                <span>
                  <strong>{s.learners}</strong>
                  <small>{tx("Learners")}</small>
                </span>
                <span>
                  <strong>{s.attempts}</strong>
                  <small>{tx("Attempts")}</small>
                </span>
              </span>
              {s.waiting > 0 && (
                <small className="warn">
                  {s.waiting} {tx("waiting to be graded")}
                </small>
              )}
            </button>
          );
        })}
      </div>
      {level && (
        <div className="scroll">
          <h4 dir="auto">{tx(level)}</h4>
          <table>
            <thead>
              <tr>
                <th>{tx("Learner")}</th>
                <th>{tx("Teacher")}</th>
                <th>{tx("Quiz")}</th>
                <th>{tx("Score")}</th>
                <th>{tx("Status")}</th>
                <th>{tx("Date")}</th>
                <th aria-label={tx("Actions")} />
              </tr>
            </thead>
            <tbody>
              {shown
                .slice()
                .sort((a, b) => b.created.localeCompare(a.created))
                .map((a) => {
                  const o = outcome(a, quizzes.get(a.ref!));
                  const t = courses.get(a.course!)?.teacher;
                  return (
                    <tr key={a.id}>
                      <td>
                        <a href={personLink(a.student)} target="_blank" rel="noreferrer" dir="auto">
                          {name(a.student)}
                        </a>
                      </td>
                      <td>{t ? <a href={personLink(t)} target="_blank" rel="noreferrer" dir="auto">{name(t)}</a> : "—"}</td>
                      <td dir="auto">{quizzes.get(a.ref!)?.title || a.title}</td>
                      <td>
                        <span className={"tag " + tone(o.state === "Needs grading" ? null : o.percent)}>
                          {o.state === "Needs grading" ? "—" : o.percent + "%"}
                        </span>
                      </td>
                      <td>{tx(o.state)}</td>
                      <td>{new Date(a.created).toLocaleDateString(activeLocale())}</td>
                      <td>
                        <button onClick={() => open(a)}>{tx("See the answers")}</button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
      <div className="scroll">
        <h4>{tx("Teachers in this program")}</h4>
        <table>
          <thead>
            <tr>
              <th>{tx("Teacher")}</th>
              <th>{tx("Learners")}</th>
              <th>{tx("Attempts")}</th>
              <th>{tx("Average")}</th>
              <th>{tx("Pass rate")}</th>
              <th>{tx("Waiting to be graded")}</th>
            </tr>
          </thead>
          <tbody>
            {teachers.map((t) => {
              const s = summary(inProgram.filter((a) => (courses.get(a.course!)?.teacher || "") === t));
              return (
                <tr key={t || "none"}>
                  <td>{t ? <a href={personLink(t)} target="_blank" rel="noreferrer" dir="auto">{name(t)}</a> : tx("No teacher assigned")}</td>
                  <td>{s.learners}</td>
                  <td>{s.attempts}</td>
                  <td>
                    <span className={"tag " + tone(s.average)}>{s.average != null ? s.average + "%" : "—"}</span>
                  </td>
                  <td>{s.pass != null ? s.pass + "%" : "—"}</td>
                  <td>{s.waiting}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ——— Proctoring ———
const rules: [string, string, string][] = [
  [
    "tab",
    "Prevent tab switching",
    "Records a warning each time the student leaves the exam page.",
  ],
  [
    "copy",
    "Prevent copy and paste",
    "Blocks copying questions and pasting answers, and records the attempt.",
  ],
  [
    "rightClick",
    "Disable right-click menu",
    "Recorded as a note only; does not count toward warnings.",
  ],
  [
    "fullscreen",
    "Require fullscreen",
    "The exam opens fullscreen; leaving it records a warning.",
  ],
];
export function ProctoringManager({
  rows,
  violations,
  users,
  busy,
  send,
}: {
  rows: Row[];
  violations: Row[];
  users: People;
  busy: boolean;
  send: Send;
}) {
  const quizzes = rows.filter((r) => r.kind === "quiz");
  const settings = rows.filter((r) => r.kind === "proctor");
  const courses = rows.filter((r) => r.kind === "course");
  const [editing, edit] = useState<string | null>(null);
  const [course, pickCourse] = useState("");
  const [query, search] = useState("");
  const [state, pickState] = useState("");
  const shown = settings.filter((r) => {
    const q = quizzes.find((x) => x.id === r.ref);
    return (
      (!course || r.course === course) &&
      (!state || r.status === state) &&
      ((q?.title || "") + " " + courseName(rows, r.course))
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  });
  if (editing !== null)
    return (
      <ProctorForm
        quizzes={quizzes}
        rows={rows}
        current={settings.find((r) => r.ref === editing)}
        quizId={editing}
        busy={busy}
        send={send}
        done={() => edit(null)}
      />
    );
  return (
    <div className="stack course-admin">
      <div className="course-hero">
        <div className="row between">
          <div className="row">
            <i className="hero-ico">
              <Shield />
            </i>
            <div>
              <small>{tx("Exam proctoring")}</small>
              <h2>{tx("Proctoring management")}</h2>
              <small>
                {tx("Exam proctoring settings and attempt monitoring")}
              </small>
            </div>
          </div>
          <button type="button" className="primary" onClick={() => edit("")}>
            <Plus /> {tx("Add proctoring settings")}
          </button>
        </div>
      </div>
      <div className="kpi-row">
        <Kpi
          label="Settings"
          value={settings.length}
          Icon={Shield}
          tone="copper"
        />
        <Kpi
          label="Enabled"
          value={settings.filter((r) => r.status === "Active").length}
          Icon={CircleCheck}
          tone="green"
        />
        <Kpi
          label="Auto-end enabled"
          value={settings.filter((r) => r.rules?.includes("autoEnd")).length}
          Icon={Flag}
          tone="amber"
        />
        <Kpi
          label="Violations recorded"
          value={violations.length}
          Icon={Flag}
          tone="rose"
        />
      </div>
      <div className="panel row toolbar-filters">
        <select aria-label={tx("Course")} value={course} onChange={(e) => pickCourse(e.target.value)}>
          <option value="">{tx("All courses")}</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <label className="search">
          <Search />
          <input
            placeholder={tx("Quiz or course name")}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select aria-label={tx("Status")} value={state} onChange={(e) => pickState(e.target.value)}>
          <option value="">{tx("All")}</option>
          <option value="Active">{tx("Enabled")}</option>
          <option value="Off">{tx("Disabled")}</option>
        </select>
      </div>
      <section className="panel stack">
        <h3>
          <Shield /> {tx("Proctoring settings")}
        </h3>
        {!shown.length ? (
          <div className="empty-state">
            <Shield />
            <p>
              {tx(
                "Add proctoring settings to a quiz to protect exam integrity and record violations automatically.",
              )}
            </p>
            <button type="button" className="primary" onClick={() => edit("")}>
              <Plus /> {tx("Add proctoring settings")}
            </button>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>{tx("Quiz")}</th>
                <th>{tx("Course")}</th>
                <th>{tx("Rules")}</th>
                <th>{tx("Warnings allowed")}</th>
                <th>{tx("Violations")}</th>
                <th>{tx("Status")}</th>
                <th aria-label={tx("Actions")} />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td dir="auto">
                    {quizzes.find((q) => q.id === r.ref)?.title || r.title}
                  </td>
                  <td dir="auto">{courseName(rows, r.course)}</td>
                  <td>
                    {(r.rules || []).map((k) => (
                      <span key={k} className="pill">
                        {tx(
                          rules.find((x) => x[0] === k)?.[1] ||
                            "End the exam automatically",
                        )}
                      </span>
                    ))}
                  </td>
                  <td>{r.limit}</td>
                  <td>{violations.filter((v) => v.ref === r.ref).length}</td>
                  <td>
                    <span
                      className={
                        "pill " + (r.status === "Active" ? "green" : "Draft")
                      }
                    >
                      {r.status === "Active" ? tx("Enabled") : tx("Disabled")}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="icon"
                      title={tx("Edit")}
                      onClick={() => edit(r.ref!)}
                    >
                      <Pencil />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {violations.length > 0 && (
        <section className="panel stack">
          <h3>
            <Flag /> {tx("Violation log")}
          </h3>
          <table>
            <thead>
              <tr>
                <th>{tx("Student")}</th>
                <th>{tx("Quiz")}</th>
                <th>{tx("Type")}</th>
                <th>{tx("Date")}</th>
              </tr>
            </thead>
            <tbody>
              {violations.slice(0, 200).map((v) => (
                <tr key={v.id}>
                  <td dir="auto">
                    {users.find((u) => u.id === v.student)?.name || "—"}
                  </td>
                  <td dir="auto">{v.title}</td>
                  <td>
                    <span
                      className={"pill " + (v.status === "Note" ? "" : "red")}
                    >
                      {tx(
                        rules.find((x) => x[0] === v.mode)?.[1] || v.mode || "",
                      )}
                    </span>
                  </td>
                  <td>{when(v.created)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function ProctorForm({
  quizzes,
  rows,
  current,
  quizId,
  busy,
  send,
  done,
}: {
  quizzes: Row[];
  rows: Row[];
  current?: Row;
  quizId: string;
  busy: boolean;
  send: Send;
  done: () => void;
}) {
  const [quiz, pickQuiz] = useState(quizId);
  const [enabled, enable] = useState(
    current ? current.status === "Active" : true,
  );
  const [chosen, choose] = useState<string[]>(
    current?.rules || ["tab", "copy", "rightClick"],
  );
  const [limit, setLimit] = useState(String(current?.limit ?? 3));
  const [body, setBody] = useState(current?.body || "");
  const [notes, setNotes] = useState(current?.notes || "");
  const toggle = (k: string, v: boolean) =>
    choose(v ? [...chosen, k] : chosen.filter((x) => x !== k));
  return (
    <div className="stack course-admin">
      <div className="course-hero">
        <div className="row between">
          <div className="row">
            <i className="hero-ico">
              <Shield />
            </i>
            <div>
              <small>{tx("Exam proctoring")}</small>
              <h2>
                {current
                  ? tx("Edit proctoring settings")
                  : tx("Add proctoring settings")}
              </h2>
              <small>{tx("Create proctoring settings for a quiz")}</small>
            </div>
          </div>
          <button type="button" className="ghost" onClick={done}>
            <ArrowRight /> {tx("Back to settings")}
          </button>
        </div>
      </div>
      <div className="details-grid reverse">
        <div className="stack">
          <section className="panel stack">
            <h3>
              <HelpCircle /> {tx("Quiz")}
            </h3>
            <label>
              {tx("Proctored quiz")} <em className="req">*</em>
              <select
                value={quiz}
                disabled={!!current}
                onChange={(e) => pickQuiz(e.target.value)}
              >
                <option value="">{tx("-- Choose a quiz --")}</option>
                {quizzes.map((q) => (
                  <option key={q.id} value={q.id}>
                    {courseName(rows, q.course)} - {q.title}
                  </option>
                ))}
              </select>
              <small>
                {tx(
                  "Monitoring is configured per quiz. You can change it at any time before attempts begin.",
                )}
              </small>
            </label>
          </section>
          <section className="panel stack">
            <label className="toggle-card">
              <Shield />
              <span>
                <b>{tx("Exam proctoring")}</b>
                <small>
                  {tx(
                    "Monitor student behaviour during the exam and record violations.",
                  )}
                </small>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={enabled}
                onChange={(e) => enable(e.target.checked)}
              />
            </label>
            <h4 className="section-label">{tx("Browser lockdown")}</h4>
            <div className="toggle-grid">
              {rules.map(([k, label, note]) => (
                <label
                  key={k}
                  className={"toggle-card" + (chosen.includes(k) ? " on" : "")}
                >
                  <span>
                    <b>{tx(label)}</b>
                    <small>{tx(note)}</small>
                  </span>
                  <input
                    type="checkbox"
                    className="switch"
                    checked={chosen.includes(k)}
                    onChange={(e) => toggle(k, e.target.checked)}
                  />
                </label>
              ))}
            </div>
            <h4 className="section-label">{tx("Camera")}</h4>
            <div className="toggle-grid">
              {[
                "Webcam required",
                "Periodic screenshots",
                "Verify identity before starting",
              ].map((label) => (
                <label key={label} className="toggle-card muted">
                  <span>
                    <b>{tx(label)}</b>
                    <small>
                      {tx(
                        "Coming soon: camera monitoring needs a privacy policy and consent for minors first.",
                      )}
                    </small>
                  </span>
                  <input type="checkbox" className="switch" disabled />
                </label>
              ))}
            </div>
            <h4 className="section-label">
              {tx("What happens on a violation")}
            </h4>
            <div className="toggle-grid">
              <label className="toggle-card">
                <span>
                  <b>{tx("Warnings allowed")}</b>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
                  />
                  <small>{tx("Only warnings count; notes do not.")}</small>
                </span>
              </label>
              <label
                className={
                  "toggle-card" + (chosen.includes("autoEnd") ? " on" : "")
                }
              >
                <span>
                  <b>{tx("End the exam automatically")}</b>
                  <small>
                    {tx(
                      "At the warning limit the exam is submitted with the student's saved answers and flagged for review.",
                    )}
                  </small>
                </span>
                <input
                  type="checkbox"
                  className="switch"
                  checked={chosen.includes("autoEnd")}
                  onChange={(e) => toggle("autoEnd", e.target.checked)}
                />
              </label>
            </div>
            <label>
              {tx("Message shown to the student before starting")}
              <textarea
                dir="auto"
                rows={3}
                maxLength={500}
                value={body}
                placeholder={tx(
                  "e.g. This exam is proctored. Please stay on the page until you submit.",
                )}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
          </section>
          <section className="panel stack">
            <h3>{tx("Notes")}</h3>
            <label>
              {tx("Your private notes")}
              <textarea
                dir="auto"
                rows={3}
                maxLength={2000}
                value={notes}
                placeholder={tx("Not shown to the student")}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </section>
        </div>
        <div className="stack">
          <section className="panel stack">
            <h3>{tx("Before you enable this")}</h3>
            <ul className="ticks-list">
              <li>
                {tx(
                  "Tell your students what the exam requires, before exam day.",
                )}
              </li>
              <li>
                {tx(
                  "Auto-end submits the student's saved answers; it never discards them.",
                )}
              </li>
              <li>
                {tx(
                  "Violations are recorded for your review; the exam is never interrupted otherwise.",
                )}
              </li>
            </ul>
          </section>
          <section className="panel stack">
            <button
              type="button"
              className="primary"
              disabled={busy || !quiz}
              onClick={async () => {
                if (
                  await send({
                    action: "saveProctor",
                    quiz,
                    enabled,
                    rules: chosen,
                    limit,
                    body,
                    notes,
                  })
                )
                  done();
              }}
            >
              <Save /> {tx("Save settings")}
            </button>
            <button type="button" onClick={done}>
              {tx("Cancel")}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}

// Exam marks out of 100 for each lesson exam, and the level total that adds
// up every question of every exam in the course.
export function LevelResults({
  rows,
  attempts,
  users,
  me,
  staff,
  only,
  openAttempt,
}: {
  rows: Row[];
  attempts: Row[];
  users: { id: string; name: string; role: string }[];
  me: { id: string };
  staff: boolean;
  // One level only (opened from its card), and opening an attempt.
  only?: string;
  openAttempt?: (r: Row) => void;
}) {
  const all = useMemo(
    () => [...rows.filter((r) => r.kind !== "submission"), ...attempts],
    [rows, attempts],
  );
  const courses = rows.filter(
    (r) =>
      r.kind === "course" &&
      !r.archived &&
      rows.some((q) => q.kind === "quiz" && q.course === r.id && !q.archived),
  );
  const [course, setCourse] = useState("");
  const chosen = courses.find((c) => c.id === (only || course)) || (only ? undefined : courses[0]);
  if (!chosen) return null;
  const learners = staff
    ? [
        ...new Set(
          all
            .filter((x) => x.kind === "submission" && x.course === chosen.id)
            .map((x) => x.student!),
        ),
      ]
    : [me.id];
  const name = (id: string) => users.find((x) => x.id === id)?.name || "—";
  const results = learners.map((id) => ({
    id,
    ...levelResult(all, chosen.id, id),
  }));
  const quizzes = levelResult(all, chosen.id, "").parts.map((x) => x.quiz);
  return (
    <section className="panel stack level-results">
      <div className="row between">
        <h2>{tx("Level results")}</h2>
        {courses.length > 1 && !only && (
          <select
            value={chosen.id}
            onChange={(e) => setCourse(e.target.value)}
            aria-label={tx("Course")}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="muted-note">
        {tx(
          "Each exam is marked out of 100. The level total adds up the points of every question in the exams taken, out of 100.",
        )}
      </p>
      {!results.length ? (
        <p className="empty">{tx("No exam results yet.")}</p>
      ) : (
        <div className="table-wrap">
          <table className="attempts">
            <thead>
              <tr>
                {staff && <th>{tx("Student")}</th>}
                {quizzes.map((q) => (
                  <th key={q.id} dir="auto">
                    {q.title}
                  </th>
                ))}
                <th>{tx("Level total")}</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id}>
                  {staff && <td>{name(r.id)}</td>}
                  {r.parts.map((x) => (
                    <td key={x.quiz.id}>
                      {x.mark == null ? (
                        <small>{tx("Not taken")}</small>
                      ) : openAttempt ? (
                        <button
                          type="button"
                          className="plain mark-open"
                          title={tx("Open the attempt")}
                          onClick={() => {
                            const a = all
                              .filter((y) => y.kind === "submission" && y.ref === x.quiz.id && y.student === r.id && !y.archived)
                              .sort((m, n) => n.created.localeCompare(m.created))[0];
                            if (a) openAttempt(a);
                          }}
                        >
                          <b>{x.mark} / 100</b>
                        </button>
                      ) : (
                        <b>{x.mark} / 100</b>
                      )}
                    </td>
                  ))}
                  <td>
                    <b className="level-total">
                      {r.total == null ? "—" : r.total + " / 100"}
                    </b>
                    <small>
                      {" "}
                      ({r.taken} {tx("of")} {r.count} {tx("exams")})
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// A teacher's exam results: a card per level (course) with its exams, the
// learners who took them, the average and what waits for grading; a card
// opens the level's results per learner and exam.
export function LevelCards({
  rows,
  attempts,
  users,
  me,
  openAttempt,
}: {
  rows: Row[];
  attempts: Row[];
  users: { id: string; name: string; role: string }[];
  me: { id: string };
  openAttempt: (r: Row) => void;
}) {
  const [open, setOpen] = useState("");
  const all = useMemo(() => [...rows.filter((r) => r.kind !== "submission"), ...attempts], [rows, attempts]);
  const courses = rows.filter((r) => r.kind === "course" && !r.archived && rows.some((q) => q.kind === "quiz" && q.course === r.id && !q.archived));
  if (!courses.length) return <p className="empty panel">{tx("No exam results yet.")}</p>;
  if (open)
    return (
      <div className="stack">
        <button type="button" className="lc-back" onClick={() => setOpen("")}>
          <ArrowRight /> {tx("All levels")}
        </button>
        <LevelResults rows={rows} attempts={attempts} users={users} me={me} staff only={open} openAttempt={openAttempt} />
      </div>
    );
  return (
    <section className="lc-grid">
      {courses.map((c) => {
        const quizzes = all.filter((q) => q.kind === "quiz" && q.course === c.id && !q.archived && q.status !== "Draft");
        const ids = new Set(quizzes.map((q) => q.id));
        const subs = all.filter((x) => x.kind === "submission" && ids.has(x.ref!) && !x.archived);
        const learners = [...new Set(subs.map((x) => x.student!))];
        const totals = learners.map((id) => levelResult(all, c.id, id).total).filter((x): x is number => x != null);
        const average = totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : null;
        const waiting = subs.filter((x) => x.status === "Submitted").length;
        const last = subs.map((x) => x.created).sort().pop();
        return (
          <button key={c.id} type="button" className="lc-card" onClick={() => setOpen(c.id)}>
            <span className="lc-top">
              <i>
                <ClipboardList />
              </i>
              <span>
                <b dir="auto">{c.title}</b>
                <small>{[tx(c.program || ""), c.level ? tx(c.level) : ""].filter(Boolean).join(" · ")}</small>
              </span>
            </span>
            <span className="lc-figures">
              <span>
                <b>{quizzes.length}</b>
                <small>{tx("exams")}</small>
              </span>
              <span>
                <b>{learners.length}</b>
                <small>{tx("learners took them")}</small>
              </span>
              <span>
                <b>{average == null ? "—" : average + "%"}</b>
                <small>{tx("Average")}</small>
              </span>
            </span>
            {waiting > 0 && <span className="lc-wait">{waiting} {tx("waiting for grading")}</span>}
            {last && <small className="muted">{tx("Last attempt")}: {new Date(last).toLocaleDateString()}</small>}
          </button>
        );
      })}
    </section>
  );
}
