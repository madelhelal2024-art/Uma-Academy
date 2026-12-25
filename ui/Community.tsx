"use client";
// Course community: discussions (on a course or one of its lessons), course
// reviews with moderation and replies, and frequently asked questions.
// The server decides who sees what; these pages show what each person has.
import { useMemo, useState } from "react";
import {
  MessagesSquare,
  CheckCircle2,
  CircleDot,
  Reply,
  Star,
  HelpCircle,
  Plus,
  Pencil,
  X,
} from "lucide-react";
import { tx } from "./i18n";
import { faqCategories, type Row } from "../lib/domain";

type Person = { id: string; name: string; role: string };
type Props = {
  rows: Row[];
  users: Person[];
  me: Person;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
};
const when = (v?: string) =>
  v
    ? new Date(v).toLocaleString([], {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
const nameOf = (users: Person[], id?: string) =>
  users.find((x) => x.id === id)?.name || tx("Learner");
function Kpis({ items }: { items: [string, string | number, string?][] }) {
  return (
    <div className="kpi-row">
      {items.map(([label, value, tone]) => (
        <div className={"kpi " + (tone || "")} key={label}>
          <small>{tx(label)}</small>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}

// ——— Discussions ———
export function Discussions({
  rows,
  users,
  me,
  busy,
  send,
  lessonsOnly = false,
}: Props & { lessonsOnly?: boolean }) {
  const staff = me.role === "admin" || me.role === "teacher";
  const courses = rows.filter((r) => r.kind === "course" && !r.archived);
  const lessons = rows.filter((r) => r.kind === "lesson" && !r.archived);
  const all = rows
    .filter((r) => r.kind === "discussion" && (!lessonsOnly || !!r.ref))
    .sort((a, b) => b.created.localeCompare(a.created));
  const [course, setCourse] = useState("");
  const [status, setStatus] = useState("");
  const [open, show] = useState<string>("");
  const [writing, write] = useState(false);
  const list = all.filter(
    (d) => (!course || d.course === course) && (!status || d.status === status),
  );
  const replies = list.reduce((n, d) => n + (d.replies?.length || 0), 0);
  const chosen = all.find((d) => d.id === open);
  if (chosen)
    return (
      <Thread
        d={chosen}
        rows={rows}
        users={users}
        me={me}
        busy={busy}
        send={send}
        back={() => show("")}
      />
    );
  return (
    <div className="stack community">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Student communication")}</small>
          <h2>{tx(lessonsOnly ? "Lesson comments" : "Discussions")}</h2>
          <p>
            {tx(
              "Triage questions, follow replies and help learners move forward.",
            )}
          </p>
        </div>
        {!lessonsOnly && courses.length > 0 && (
          <button className="primary" onClick={() => write(!writing)}>
            <Plus /> {tx("New discussion")}
          </button>
        )}
      </section>
      <Kpis
        items={[
          ["Matching discussions", list.length],
          ["Open", list.filter((d) => d.status === "Open").length, "amber"],
          [
            "Resolved",
            list.filter((d) => d.status === "Resolved").length,
            "green",
          ],
          ["Replies", replies, "teal"],
        ]}
      />
      {writing && (
        <NewDiscussion
          courses={courses}
          lessons={lessons}
          busy={busy}
          send={send}
          done={() => write(false)}
        />
      )}
      <div className="panel row toolbar-filters">
        <select
          aria-label={tx("Course")}
          value={course}
          onChange={(e) => setCourse(e.target.value)}
        >
          <option value="">{tx("All courses")}</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          aria-label={tx("Status")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">{tx("All statuses")}</option>
          <option value="Open">{tx("Open")}</option>
          <option value="Resolved">{tx("Resolved")}</option>
        </select>
      </div>
      {!list.length ? (
        <div className="panel empty-state">
          <MessagesSquare />
          <p>{tx("No discussions yet")}</p>
        </div>
      ) : (
        <div className="stack discussion-list">
          {list.map((d) => {
            const lesson = lessons.find((l) => l.id === d.ref);
            const waiting =
              staff &&
              d.status === "Open" &&
              !(d.replies || []).some((x) => x.author === me.id);
            return (
              <button
                key={d.id}
                className="panel discussion-card"
                onClick={() => show(d.id)}
              >
                <span
                  className={
                    "pill " + (d.status === "Open" ? "amber" : "green")
                  }
                >
                  {d.status === "Open" ? <CircleDot /> : <CheckCircle2 />}{" "}
                  {tx(d.status)}
                </span>
                <span className="grow">
                  <b dir="auto">{d.title}</b>
                  <small>
                    {nameOf(users, d.author)} ·{" "}
                    {courses.find((c) => c.id === d.course)?.title}
                    {lesson ? " › " + lesson.title : ""} · {when(d.created)}
                  </small>
                </span>
                <span className="reply-count">
                  <Reply /> {d.replies?.length || 0}
                  {waiting && (
                    <i className="dot" title={tx("Awaiting reply")} />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
function NewDiscussion({
  courses,
  lessons,
  busy,
  send,
  done,
}: {
  courses: Row[];
  lessons: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const [f, set] = useState({
    course: courses[0]?.id || "",
    lesson: "",
    title: "",
    body: "",
  });
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send({ action: "discuss", ...f })) done();
      }}
    >
      <div className="columns">
        <label>
          {tx("Course")}
          <select
            value={f.course}
            onChange={(e) => set({ ...f, course: e.target.value, lesson: "" })}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Lesson")} {tx("(optional)")}
          <select
            value={f.lesson}
            onChange={(e) => set({ ...f, lesson: e.target.value })}
          >
            <option value="">{tx("The whole course")}</option>
            {lessons
              .filter((l) => l.course === f.course)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label>
        {tx("Title")}
        <input
          dir="auto"
          required
          maxLength={200}
          value={f.title}
          onChange={(e) => set({ ...f, title: e.target.value })}
        />
      </label>
      <label>
        {tx("Your question or comment")}
        <textarea
          dir="auto"
          required
          rows={4}
          maxLength={5000}
          value={f.body}
          onChange={(e) => set({ ...f, body: e.target.value })}
        />
      </label>
      <div className="row">
        <button className="primary" disabled={busy}>
          {tx("Post")}
        </button>
        <button type="button" onClick={done}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
  );
}
function Thread({
  d,
  rows,
  users,
  me,
  busy,
  send,
  back,
}: Props & { d: Row; back: () => void }) {
  const [text, setText] = useState("");
  const staff = me.role === "admin" || me.role === "teacher";
  const lesson = rows.find((r) => r.kind === "lesson" && r.id === d.ref);
  const course = rows.find((r) => r.kind === "course" && r.id === d.course);
  return (
    <div className="stack community">
      <div className="crumbs top row">
        <button type="button" className="plain" onClick={back}>
          <X /> {tx("Back to discussions")}
        </button>
      </div>
      <section className="panel stack thread">
        <div className="row between">
          <h2 dir="auto">{d.title}</h2>
          {(staff || d.author === me.id) && (
            <button
              disabled={busy}
              onClick={() =>
                send({
                  action: "resolveDiscussion",
                  id: d.id,
                  status: d.status === "Open" ? "Resolved" : "Open",
                })
              }
            >
              {d.status === "Open" ? <CheckCircle2 /> : <CircleDot />}{" "}
              {tx(d.status === "Open" ? "Mark resolved" : "Reopen")}
            </button>
          )}
        </div>
        <small>
          {course?.title}
          {lesson ? " › " + lesson.title : ""}
        </small>
        <article className="post">
          <header>
            <b>{nameOf(users, d.author)}</b> <small>{when(d.created)}</small>
          </header>
          <p className="pre" dir="auto">
            {d.body}
          </p>
        </article>
        {(d.replies || []).map((x) => {
          const who = users.find((u) => u.id === x.author);
          return (
            <article
              key={x.id}
              className={
                "post reply" + (who && who.role !== "student" ? " staff" : "")
              }
            >
              <header>
                <b>{nameOf(users, x.author)}</b>
                {who && who.role !== "student" && (
                  <span className="pill teal">
                    {tx(who.role === "admin" ? "Admin" : "Teacher")}
                  </span>
                )}{" "}
                <small>{when(x.at)}</small>
              </header>
              <p className="pre" dir="auto">
                {x.body}
              </p>
            </article>
          );
        })}
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send({ action: "reply", id: d.id, body: text }))
              setText("");
          }}
        >
          <label>
            {tx("Your reply")}
            <textarea
              dir="auto"
              required
              rows={3}
              maxLength={5000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div>
            <button className="primary" disabled={busy}>
              <Reply /> {tx("Reply")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

// ——— Reviews ———
function Stars({ n }: { n: number }) {
  return (
    <span className="stars" aria-label={n + "/5"}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={i <= n ? "on" : ""} />
      ))}
    </span>
  );
}
export function Reviews({ rows, users, me, busy, send }: Props) {
  const admin = me.role === "admin";
  const staff = admin || me.role === "teacher";
  const courses = rows.filter((r) => r.kind === "course" && !r.archived);
  const [course, setCourse] = useState("");
  const [answered, setAnswered] = useState("");
  const [sort, setSort] = useState("new");
  const all = rows.filter((r) => r.kind === "review");
  const list = useMemo(
    () =>
      all
        .filter(
          (r) =>
            (!course || r.course === course) &&
            (!answered || (answered === "yes") === !!r.response),
        )
        .sort((a, b) =>
          sort === "high"
            ? (b.rating || 0) - (a.rating || 0)
            : sort === "old"
              ? a.created.localeCompare(b.created)
              : b.created.localeCompare(a.created),
        ),
    [all, course, answered, sort],
  );
  // Statistics count approved reviews only, like the public course pages.
  const approved = list.filter((r) => r.status === "Approved");
  const average = approved.length
    ? approved.reduce((n, r) => n + (r.rating || 0), 0) / approved.length
    : 0;
  const share = (k: number) =>
    approved.length
      ? Math.round(
          (approved.filter((r) => r.rating === k).length * 100) /
            approved.length,
        )
      : 0;
  const withReply = approved.filter((r) => r.response).length;
  return (
    <div className="stack community">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Reviews & Ratings")}</small>
          <h2>{tx("Reviews")}</h2>
          <p>
            {tx(
              staff
                ? "View, moderate and answer learners' reviews."
                : "Rate the courses you study. Reviews show after approval.",
            )}
          </p>
        </div>
      </section>
      {!staff && <WriteReview rows={rows} me={me} busy={busy} send={send} />}
      {staff && (
        <div className="details-grid reverse">
          <Kpis
            items={[
              ["Approved reviews", approved.length],
              [
                "Average rating",
                average ? average.toFixed(1) + " / 5" : "—",
                "amber",
              ],
              [
                "Reply rate",
                approved.length
                  ? Math.round((withReply * 100) / approved.length) + "%"
                  : "—",
                "teal",
              ],
              [
                "Awaiting approval",
                list.filter((r) => r.status === "Pending").length,
                "green",
              ],
            ]}
          />
          <section className="panel stack">
            <h3>{tx("Rating distribution")}</h3>
            {[5, 4, 3, 2, 1].map((k) => (
              <div className="row dist-row" key={k}>
                <span>{k} ★</span>
                <span className="mini-bar">
                  <i style={{ width: share(k) + "%" }} />
                </span>
                <small>{share(k)}%</small>
              </div>
            ))}
          </section>
        </div>
      )}
      {staff && (
        <div className="panel row toolbar-filters">
          <select
            aria-label={tx("Course")}
            value={course}
            onChange={(e) => setCourse(e.target.value)}
          >
            <option value="">{tx("All courses")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <select
            aria-label={tx("Response status")}
            value={answered}
            onChange={(e) => setAnswered(e.target.value)}
          >
            <option value="">{tx("All reviews")}</option>
            <option value="yes">{tx("Replied")}</option>
            <option value="no">{tx("No reply")}</option>
          </select>
          <select
            aria-label={tx("Sort by")}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="new">{tx("Newest")}</option>
            <option value="old">{tx("Oldest")}</option>
            <option value="high">{tx("Highest rated")}</option>
          </select>
        </div>
      )}
      {!list.length ? (
        <div className="panel empty-state">
          <Star />
          <p>{tx("No reviews yet")}</p>
        </div>
      ) : (
        <div className="stack">
          {list.map((r) => (
            <ReviewCard
              key={r.id}
              r={r}
              course={courses.find((c) => c.id === r.course)}
              author={nameOf(users, r.student)}
              admin={admin}
              staff={staff}
              busy={busy}
              send={send}
            />
          ))}
        </div>
      )}
    </div>
  );
}
function ReviewCard({
  r,
  course,
  author,
  admin,
  staff,
  busy,
  send,
}: {
  r: Row;
  course?: Row;
  author: string;
  admin: boolean;
  staff: boolean;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [reply, setReply] = useState(r.response || "");
  const [editing, edit] = useState(false);
  return (
    <article className="panel stack review-card">
      <div className="row between">
        <span>
          <b>{author}</b> · <small dir="auto">{course?.title}</small>
        </span>
        <span className="row">
          <Stars n={r.rating || 0} />
          <span
            className={
              "pill " +
              (r.status === "Approved"
                ? "green"
                : r.status === "Hidden"
                  ? "red"
                  : "amber")
            }
          >
            {tx(r.status)}
          </span>
        </span>
      </div>
      {r.body && (
        <p className="pre" dir="auto">
          {r.body}
        </p>
      )}
      {r.response && !editing && (
        <blockquote className="response">
          <b>{tx("Instructor reply")}</b>
          <p className="pre" dir="auto">
            {r.response}
          </p>
        </blockquote>
      )}
      {staff && (
        <div className="row">
          {admin &&
            (["Approved", "Hidden"] as const)
              .filter((x) => x !== r.status)
              .map((x) => (
                <button
                  key={x}
                  disabled={busy}
                  onClick={() =>
                    send({ action: "moderateReview", id: r.id, status: x })
                  }
                >
                  {tx(x === "Approved" ? "Approve" : "Hide")}
                </button>
              ))}
          <button className="plain" onClick={() => edit(!editing)}>
            <Pencil /> {tx(r.response ? "Edit reply" : "Reply")}
          </button>
        </div>
      )}
      {editing && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await send({ action: "replyReview", id: r.id, response: reply })
            )
              edit(false);
          }}
        >
          <textarea
            dir="auto"
            rows={3}
            maxLength={2000}
            aria-label={tx("Your reply")}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
          />
          <div>
            <button className="primary" disabled={busy}>
              {tx("Save reply")}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
function WriteReview({
  rows,
  me,
  busy,
  send,
}: {
  rows: Row[];
  me: Person;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const mine = rows.filter(
    (r) =>
      r.kind === "enrollment" && r.student === me.id && r.status === "Active",
  );
  const courses = rows.filter(
    (r) => r.kind === "course" && mine.some((e) => e.course === r.id),
  );
  const [course, setCourse] = useState(courses[0]?.id || "");
  const old = rows.find(
    (r) => r.kind === "review" && r.course === course && r.student === me.id,
  );
  const [rating, rate] = useState(old?.rating || 0);
  const [text, setText] = useState(old?.body || "");
  if (!courses.length) return null;
  return (
    <form
      className="panel stack write-review"
      onSubmit={async (e) => {
        e.preventDefault();
        await send({ action: "review", course, rating, body: text });
      }}
    >
      <h3>{tx(old ? "Edit your review" : "Rate a course")}</h3>
      <label>
        {tx("Course")}
        <select
          value={course}
          onChange={(e) => {
            setCourse(e.target.value);
            const o = rows.find(
              (r) =>
                r.kind === "review" &&
                r.course === e.target.value &&
                r.student === me.id,
            );
            rate(o?.rating || 0);
            setText(o?.body || "");
          }}
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      <div
        className="row star-pick"
        role="radiogroup"
        aria-label={tx("Rating")}
      >
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            type="button"
            key={i}
            role="radio"
            aria-checked={rating === i}
            aria-label={i + " " + tx("stars")}
            className={"plain" + (i <= rating ? " on" : "")}
            onClick={() => rate(i)}
          >
            <Star />
          </button>
        ))}
      </div>
      <label>
        {tx("Your review")} {tx("(optional)")}
        <textarea
          dir="auto"
          rows={3}
          maxLength={2000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div>
        <button className="primary" disabled={busy || !rating}>
          {tx("Send review")}
        </button>
      </div>
    </form>
  );
}

// ——— Frequently asked questions ———
export function Faq({ rows, me, busy, send }: Props) {
  const admin = me.role === "admin";
  const staff = admin || me.role === "teacher";
  const courses = rows.filter((r) => r.kind === "course" && !r.archived);
  const [course, setCourse] = useState("");
  const [category, setCategory] = useState("");
  const [editing, edit] = useState<Row | null | undefined>(undefined);
  const all = rows.filter((r) => r.kind === "faq");
  const list = all
    .filter(
      (r) =>
        (!course || (course === "general" ? !r.course : r.course === course)) &&
        (!category || r.category === category),
    )
    .sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9));
  return (
    <div className="stack community">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Knowledge center")}</small>
          <h2>{tx("FAQ")}</h2>
          <p>{tx("Answers to common questions about the courses.")}</p>
        </div>
        {staff && (
          <button className="primary" onClick={() => edit(null)}>
            <Plus /> {tx("Add new question")}
          </button>
        )}
      </section>
      {staff && (
        <Kpis
          items={[
            ["Total questions", all.length],
            [
              "General",
              all.filter((r) => r.category === "General").length,
              "amber",
            ],
            [
              "Technical",
              all.filter((r) => r.category === "Technical").length,
              "teal",
            ],
            [
              "Published",
              all.filter((r) => r.status === "Published").length,
              "green",
            ],
          ]}
        />
      )}
      {editing !== undefined && (
        <FaqEditor
          faq={editing}
          courses={courses}
          admin={admin}
          busy={busy}
          send={send}
          done={() => edit(undefined)}
        />
      )}
      <div className="panel row toolbar-filters">
        <select
          aria-label={tx("Course")}
          value={course}
          onChange={(e) => setCourse(e.target.value)}
        >
          <option value="">{tx("All courses")}</option>
          <option value="general">{tx("General questions")}</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <select
          aria-label={tx("Category")}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">{tx("All categories")}</option>
          {faqCategories.map((c) => (
            <option key={c} value={c}>
              {tx(c)}
            </option>
          ))}
        </select>
      </div>
      {!list.length ? (
        <div className="panel empty-state">
          <HelpCircle />
          <p>{tx("No FAQs yet")}</p>
        </div>
      ) : (
        <div className="stack faq-list">
          {list.map((r) => (
            <details className="panel faq-item" key={r.id}>
              <summary>
                <b dir="auto">{r.title}</b>
                <small>
                  {tx(r.category || "General")} ·{" "}
                  {courses.find((c) => c.id === r.course)?.title ||
                    tx("General questions")}
                  {r.status === "Draft" ? " · " + tx("Draft") : ""}
                </small>
              </summary>
              <p className="pre" dir="auto">
                {r.body}
              </p>
              {staff && (admin || r.course) && (
                <button className="plain" onClick={() => edit(r)}>
                  <Pencil /> {tx("Edit")}
                </button>
              )}
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
function FaqEditor({
  faq,
  courses,
  admin,
  busy,
  send,
  done,
}: {
  faq: Row | null;
  courses: Row[];
  admin: boolean;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const [f, set] = useState({
    title: faq?.title || "",
    body: faq?.body || "",
    course: faq?.course || (admin ? "" : courses[0]?.id || ""),
    category: faq?.category || "General",
    position: faq?.position != null ? String(faq.position) : "",
    status: faq?.status || "Published",
  });
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send({ action: "saveFaq", id: faq?.id, ...f })) done();
      }}
    >
      <h3>{tx(faq ? "Edit question" : "Add new question")}</h3>
      <label>
        {tx("Question")}
        <input
          dir="auto"
          required
          maxLength={300}
          value={f.title}
          onChange={(e) => set({ ...f, title: e.target.value })}
        />
      </label>
      <label>
        {tx("Answer")}
        <textarea
          dir="auto"
          required
          rows={4}
          maxLength={5000}
          value={f.body}
          onChange={(e) => set({ ...f, body: e.target.value })}
        />
      </label>
      <div className="columns">
        <label>
          {tx("Course")}
          <select
            value={f.course}
            onChange={(e) => set({ ...f, course: e.target.value })}
          >
            {admin && <option value="">{tx("General questions")}</option>}
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Category")}
          <select
            value={f.category}
            onChange={(e) => set({ ...f, category: e.target.value })}
          >
            {faqCategories.map((c) => (
              <option key={c} value={c}>
                {tx(c)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Display order")}
          <input
            type="number"
            min={0}
            value={f.position}
            onChange={(e) => set({ ...f, position: e.target.value })}
          />
        </label>
        <label>
          {tx("Status")}
          <select
            value={f.status}
            onChange={(e) => set({ ...f, status: e.target.value })}
          >
            <option value="Published">{tx("Published")}</option>
            <option value="Draft">{tx("Draft")}</option>
          </select>
        </label>
      </div>
      <div className="row">
        <button className="primary" disabled={busy}>
          {tx("Save")}
        </button>
        <button type="button" onClick={done}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
  );
}
