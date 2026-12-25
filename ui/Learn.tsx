"use client";
// A learner's courses: the gallery of enrolled courses with their progress,
// and the study page that opens a course one lesson at a time with the
// course's units beside it. Progress comes from the lessons a learner marks
// complete (rows of kind "lessondone", each learner's own).
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  ClipboardList,
  Award,
  Clock,
  Code2,
  ExternalLink,
  FileText,
  Folder,
  Headphones,
  HelpCircle,
  Info,
  LayoutGrid,
  Lock,
  Maximize2,
  PlayCircle,
  Presentation,
  RefreshCw,
  Search,
  Sparkles,
  Type,
  User as UserIcon,
  Zap,
  Eye,
  X,
  ShoppingCart,
  Layers,
  Circle,
} from "lucide-react";
import type { Row, User as FullUser } from "../lib/domain";
type User = Omit<FullUser, "epoch">;
import { embedUrl } from "../lib/embed";
import { tx } from "./i18n";
import { Corrections, Points, ReadAlong } from "./LearnerMotion";
import { points } from "../lib/points";
import { ExamRunner } from "./ExamRunner";
import { LessonBody, organize } from "./CourseBuilder";
import type { Lesson } from "./LessonStudio";

type Send = (p?: any) => Promise<boolean>;
const cover = (id?: string) => (id ? "/api/files/" + encodeURIComponent(id) : "");
const hours = (m: number) =>
  m >= 60 ? Math.round(m / 60) + " " + tx("h") : m + " " + tx("min");
const kindIcon: Record<string, any> = {
  Video: PlayCircle,
  Text: Type,
  Article: FileText,
  PDF: FileText,
  File: FileText,
  Link: ExternalLink,
  Quiz: HelpCircle,
  Assignment: ClipboardList,
  "In class": Presentation,
  Audio: Headphones,
  Presentation: Presentation,
  Interactive: Code2,
  HTML: Code2,
};
const KindIcon = ({ mode }: { mode?: string }) => {
  const I = kindIcon[mode || "Text"] || Type;
  return <I />;
};

// A course's lessons a learner can see, in order, with what they finished.
export function courseProgress(c: Row, rows: Row[], me: string) {
  const units = organize(c, rows).filter((u) => !u.hidden);
  const lessons = units.flatMap((u) => u.lessons).filter((l) => l.status !== "Draft");
  const done = new Set(
    rows
      .filter((r) => r.kind === "lessondone" && r.course === c.id && r.student === me)
      .map((r) => r.ref),
  );
  // Work handed in for a lesson's quiz or assignment counts as completing it,
  // the same rule the server uses for certificates.
  const handedIn = new Set(
    rows.filter((r) => r.kind === "submission" && r.student === me).map((r) => r.ref),
  );
  for (const r of rows)
    if ((r.kind === "quiz" || r.kind === "assignment") && r.course === c.id && r.ref && handedIn.has(r.id))
      done.add(r.ref);
  const finished = lessons.filter((l) => done.has(l.id)).length;
  const minutes = lessons.reduce((n, l) => n + (l.minutes || 0), 0);
  const pct = lessons.length ? Math.round((finished * 100) / lessons.length) : 0;
  const state =
    !lessons.length || finished === 0
      ? "Not started"
      : finished >= lessons.length
        ? "Completed"
        : "In progress";
  const last = rows
    .filter((r) => r.kind === "lessondone" && r.course === c.id && r.student === me)
    .map((r) => r.created)
    .sort()
    .pop();
  return { units, lessons, done, finished, minutes, pct, state, last };
}

const FILTERS: [string, any][] = [
  ["All", LayoutGrid],
  ["In progress", PlayCircle],
  ["Active", Zap],
  ["Completed", CheckCircle2],
  ["Not started", CircleDashed],
];

const money = (n: number, cur = "USD") => {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: cur, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);
  } catch {
    return cur + " " + n;
  }
};
function priceNow(c: Row) {
  const now = Date.now();
  const sale =
    c.salePrice != null &&
    (!c.saleStart || Date.parse(c.saleStart) <= now) &&
    (!c.saleEnd || Date.parse(c.saleEnd) > now);
  return sale ? c.salePrice! : c.amount || 0;
}
function readCart(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem("ala-cart") || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
const cartUrl = () => (document.documentElement.lang === "ar" || document.dir === "rtl" ? "/ar" : "") + "/library/cart";

// Courses to join, inside the portal: free ones in one click, paid ones into
// the same cart as the website, with the details in a window.
function Catalogue({
  list,
  mine,
  browse,
  study,
  send,
  back,
}: {
  list: Row[];
  mine: Row[];
  browse: boolean;
  study: (course: string, lesson?: string) => void;
  send?: Send;
  back: () => void;
}) {
  const [query, setQuery] = useState("");
  const [program, setProgram] = useState("");
  const [cart, setCart] = useState<string[]>(() => readCart());
  const [open, setOpen] = useState<Row | null>(null);
  const [joining, setJoining] = useState("");
  const programs = [...new Set(list.map((c) => c.program).filter(Boolean))] as string[];
  const shown = list.filter(
    (c) =>
      (!program || c.program === program) &&
      (!query || (c.title + " " + (c.titleAr || "") + " " + (c.summary || "")).toLowerCase().includes(query.toLowerCase())),
  );
  const add = (c: Row) => {
    const next = [...readCart().filter((x) => x !== c.ref), c.ref!].slice(-20);
    localStorage.setItem("ala-cart", JSON.stringify(next));
    setCart(next);
    // The top bar's cart count listens for focus.
    window.dispatchEvent(new Event("focus"));
  };
  const join = async (c: Row) => {
    if (!send) return;
    setJoining(c.ref!);
    const ok = await send({ action: "joinCourse", course: c.ref });
    setJoining("");
    if (ok) {
      setOpen(null);
      study(c.ref!);
    }
  };
  const action = (c: Row) => {
    const price = priceNow(c);
    if (mine.some((m) => m.id === c.ref))
      return (
        <button type="button" className="primary" onClick={() => study(c.ref!)}>
          <PlayCircle /> {tx("Continue learning")}
        </button>
      );
    if (!price)
      return (
        <button type="button" className="primary" disabled={!!joining} onClick={() => join(c)}>
          <PlayCircle /> {tx("Start the course for free")}
        </button>
      );
    return cart.includes(c.ref!) ? (
      <button type="button" className="primary" onClick={() => location.assign(cartUrl())}>
        <ShoppingCart /> {tx("Go to checkout")}
      </button>
    ) : (
      <button type="button" className="primary" onClick={() => add(c)}>
        <ShoppingCart /> {tx("Add to cart")}
      </button>
    );
  };
  const priceTag = (c: Row) => {
    const now = priceNow(c);
    if (!now) return <b className="cat-price free">{tx("Free")}</b>;
    return (
      <b className="cat-price">
        {money(now, c.currency)} {now < (c.amount || 0) && <s>{money(c.amount!, c.currency)}</s>}
      </b>
    );
  };
  return (
    <div className="learn stack">
      <div className="learn-bar">
        <div className="learn-filters">
          <button type="button" onClick={back}>
            {document.dir === "rtl" ? <ChevronRight /> : <ChevronLeft />} {tx("My courses")}
          </button>
          <h2 className="cat-title">
            <Sparkles /> {tx(browse ? "Courses you can join" : "Recommended for you")}
          </h2>
        </div>
        <div className="learn-tools">
          {programs.length > 1 && (
            <select aria-label={tx("Category")} value={program} onChange={(e) => setProgram(e.target.value)}>
              <option value="">{tx("All categories")}</option>
              {programs.map((p) => (
                <option key={p} value={p}>
                  {tx(p)}
                </option>
              ))}
            </select>
          )}
          <div className="search">
            <Search />
            <input placeholder={tx("Search courses")} value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {!!cart.length && (
            <a className="button" href={cartUrl()}>
              <ShoppingCart /> {tx("Cart")} ({cart.length})
            </a>
          )}
        </div>
      </div>
      {shown.length ? (
        <div className="learn-grid">
          {shown.map((c) => (
            <article className="learn-card cat-card" key={c.id}>
              <button type="button" className="learn-cover" onClick={() => setOpen(c)} aria-label={tx("Course details")}>
                {c.file ? <img src={cover(c.file)} alt="" loading="lazy" /> : <BookOpen />}
                <span className="learn-state">{priceTag(c)}</span>
              </button>
              <div className="learn-body">
                <div className="learn-meta">
                  {c.program && (
                    <span className="chip">
                      <Folder /> {tx(c.program)}
                    </span>
                  )}
                  {c.level && <span>{tx(c.level)}</span>}
                </div>
                <h3 dir="auto">{c.title}</h3>
                {c.titleAr && c.titleAr !== c.title && <small dir="rtl">{c.titleAr}</small>}
                <div className="learn-meta">
                  <span>
                    <Layers /> {c.units?.length || 0} {tx("units")}
                  </span>
                  <span>
                    <FileText /> {c.lessonCount || 0} {tx("lessons")}
                  </span>
                  {!!c.minutes && (
                    <span>
                      <Clock /> {hours(c.minutes)}
                    </span>
                  )}
                </div>
                <div className="learn-actions">
                  {action(c)}
                  <button type="button" className="icon" title={tx("Course details")} aria-label={tx("Course details")} onClick={() => setOpen(c)}>
                    <Info />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel empty-state">
          <BookOpen />
          <p>{tx(list.length ? "No courses match this filter." : "You are enrolled in every course we offer now.")}</p>
        </div>
      )}
      {open && (
        <div className="overlay" onClick={() => setOpen(null)}>
          <div className="dialog cat-dialog" role="dialog" aria-modal="true" aria-label={open.title} onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h2 dir="auto">{open.title}</h2>
              <button type="button" className="icon" aria-label={tx("Close")} onClick={() => setOpen(null)}>
                <X />
              </button>
            </div>
            {open.file && <img className="cat-hero" src={cover(open.file)} alt="" />}
            <div className="learn-meta">
              {open.program && <span className="chip">{tx(open.program)}</span>}
              {open.level && <span>{tx(open.level)}</span>}
              <span>
                <FileText /> {open.lessonCount || 0} {tx("lessons")}
              </span>
              {!!open.minutes && (
                <span>
                  <Clock /> {hours(open.minutes)}
                </span>
              )}
              {priceTag(open)}
            </div>
            {open.summary && (
              <p dir="auto" className="cat-summary">
                {open.summary}
              </p>
            )}
            {!!open.units?.length && (
              <>
                <h4>{tx("Course content")}</h4>
                <ol className="cat-units">
                  {open.units.map((u, i) => (
                    <li key={i} dir="auto">
                      {u}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <div className="row">{action(open)}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export function MyCourses({
  rows,
  users,
  me,
  study,
  goTo,
  send,
  initial = "All",
}: {
  rows: Row[];
  users: User[];
  me: User;
  study: (course: string, lesson?: string) => void;
  goTo: (page: string) => void;
  send?: Send;
  initial?: string;
}) {
  const [filter, setFilter] = useState(initial);
  const [query, setQuery] = useState("");
  const mine = useMemo(() => {
    const ids = new Set(
      rows
        .filter(
          (r) => r.kind === "enrollment" && r.student === me.id && r.status === "Active",
        )
        .map((r) => r.course),
    );
    return rows
      .filter((r) => r.kind === "course" && ids.has(r.id))
      .map((c) => {
        const enrolled = rows.find(
          (r) => r.kind === "enrollment" && r.course === c.id && r.student === me.id,
        );
        return { c, p: courseProgress(c, rows, me.id), since: enrolled?.created || c.created };
      })
      .sort((a, b) => (b.p.last || b.since).localeCompare(a.p.last || a.since));
  }, [rows, me.id]);
  const count = (f: string) =>
    f === "All" || f === "Active" ? mine.length : mine.filter((x) => x.p.state === f).length;
  const shown = mine.filter(
    (x) =>
      (filter === "All" || filter === "Active" || x.p.state === filter) &&
      (!query || x.c.title.toLowerCase().includes(query.toLowerCase())),
  );
  const teacher = (id?: string) => users.find((u) => u.id === id)?.name || "";
  // Courses the learner is not in yet (the catalogue entries the server
  // adds), those of the same programmes first.
  const programs = new Set(mine.map((x) => x.c.program));
  const others = rows.filter((r) => r.kind === "catalog");
  const suggested = others
    .filter((r) => !programs.size || programs.has(r.program))
    .slice(0, filter === "Recommended" ? 12 : 3);
  if (filter === "Recommended" || filter === "Browse")
    return (
      <Catalogue
        list={filter === "Browse" ? others : suggested}
        mine={mine.map((x) => x.c)}
        browse={filter === "Browse"}
        study={study}
        send={send}
        back={() => setFilter("All")}
      />
    );
  return (
    <div className="learn stack">
      <div className="learn-bar">
        <div className="learn-filters" role="tablist">
          {FILTERS.map(([f, I]) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={filter === f ? "on" : ""}
              onClick={() => setFilter(f)}
            >
              <I /> {tx(f)} <b>{count(f)}</b>
            </button>
          ))}
        </div>
        <div className="learn-tools">
          <div className="search">
            <Search />
            <input
              placeholder={tx("Search my courses")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Points value={points(rows, me.id)} />
          <small>
            {mine.length} {tx(mine.length === 1 ? "course" : "courses")}
          </small>
        </div>
      </div>
      {shown.length ? (
        <>
        {/* The list's heading, for screen readers: course titles sit under it. */}
        <h2 className="sr-only">{tx("My courses")}</h2>
        <div className="learn-grid">
          {shown.map(({ c, p, since }) => {
            const next =
              p.lessons.find((l) => !p.done.has(l.id) && !l.locked) || p.lessons[0];
            return (
              <article className="learn-card" key={c.id}>
                <button
                  type="button"
                  className="learn-cover"
                  onClick={() => study(c.id, next?.id)}
                  aria-label={tx("Open the course")}
                >
                  {c.file ? <img src={cover(c.file)} alt="" loading="lazy" /> : <BookOpen />}
                  <span className={"learn-state s-" + p.state.replace(" ", "-").toLowerCase()}>
                    {p.state === "Completed" ? (
                      <CheckCircle2 />
                    ) : p.state === "In progress" ? (
                      <PlayCircle />
                    ) : (
                      <CircleDashed />
                    )}{" "}
                    {tx(p.state)}
                  </span>
                  <span className="learn-play">
                    <PlayCircle />
                  </span>
                </button>
                <div className="learn-body">
                  <div className="learn-meta">
                    {c.program && (
                      <span className="chip">
                        <Folder /> {tx(c.program)}
                      </span>
                    )}
                    {!!p.minutes && (
                      <span>
                        <Clock /> {hours(p.minutes)}
                      </span>
                    )}
                  </div>
                  <h3 dir="auto">{c.title}</h3>
                  {teacher(c.teacher) && (
                    <p className="learn-teacher">
                      <UserIcon /> <span dir="auto">{teacher(c.teacher)}</span>
                    </p>
                  )}
                  <div className="learn-progress">
                    <div className="row between">
                      <small>{tx("Progress")}</small>
                      <b>{p.pct}%</b>
                    </div>
                    <div
                      className="bar"
                      role="progressbar"
                      aria-label={tx("Progress")}
                      aria-valuenow={p.pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <span style={{ width: p.pct + "%" }} />
                    </div>
                    <div className="row between">
                      <small>
                        {p.finished} / {p.lessons.length} {tx("lessons")}
                      </small>
                      <small title={tx(p.last ? "Last studied" : "Enrolled on")}>
                        <Clock /> {new Date(p.last || since).toLocaleDateString("en-GB")}
                      </small>
                    </div>
                  </div>
                  <div className="learn-actions">
                    <button
                      type="button"
                      className="primary"
                      onClick={() => study(c.id, next?.id)}
                    >
                      {tx(
                        p.state === "Completed"
                          ? "Review the course"
                          : p.state === "In progress"
                            ? "Continue learning"
                            : "Start the course",
                      )}
                    </button>
                    {rows.some(
                      (r) => r.kind === "certificate" && r.course === c.id && r.student === me.id,
                    ) && (
                      <button
                        type="button"
                        className="icon cert"
                        title={tx("Certificate")}
                        aria-label={tx("Certificate")}
                        onClick={() => goTo("Certificates")}
                      >
                        <Award />
                      </button>
                    )}
                    <a
                      className="button icon"
                      href={"/courses/" + c.id}
                      target="_blank"
                      rel="noreferrer"
                      title={tx("Course details")}
                      aria-label={tx("Course details")}
                    >
                      <Info />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        </>
      ) : (
        <div className="panel empty-state">
          <BookOpen />
          <p>
            {mine.length
              ? tx("No courses match this filter.")
              : tx("You are not enrolled in a course yet.")}
          </p>
          <button type="button" className="primary" onClick={() => setFilter("Browse")}>
            {tx("Browse courses")}
          </button>
        </div>
      )}
      {!!suggested.length && (
        <section className="learn-suggest">
          <h3>
            <Sparkles /> {tx("Recommended for you")}
          </h3>
          <div className="learn-suggest-grid">
            {suggested.map((c) => (
              <button key={c.id} type="button" onClick={() => setFilter("Recommended")}>
                {c.file ? <img src={cover(c.file)} alt="" loading="lazy" /> : <BookOpen />}
                <span dir="auto">{c.title}</span>
              </button>
            ))}
          </div>
          <a className="more" href="/library/courses" target="_blank" rel="noreferrer">
            {tx("Browse courses")} →
          </a>
        </section>
      )}
    </div>
  );
}

// An embedded lesson (Canva, YouTube, Google, …): reload, full screen and
// open in a new tab, with where it comes from.
// more: documents under the first frame, which is then the audio bar (an
// imported "book and audio" lesson: the recording, the book right below).
function Embedded({ src, title, locked, more = [] }: { src: string; title: string; locked?: boolean; more?: { url: string; audio?: boolean }[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [n, reload] = useState(0);
  let host = "";
  try {
    host = new URL(src).hostname;
  } catch {}
  return (
    <div className="embed-card" ref={box}>
      <header>
        <span className="ic">
          <Code2 />
        </span>
        <div>
          <b>{tx("Embedded content")}</b>
          <small>
            {tx("Served from")} <bdi>{host}</bdi>
          </small>
        </div>
        <div className="row">
          <button type="button" className="icon" title={tx("Reload")} onClick={() => reload(n + 1)}>
            <RefreshCw />
          </button>
          <button
            type="button"
            className="icon"
            title={tx("Full screen")}
            onClick={() => (box.current?.querySelector(".embed-slot.doc iframe") || box.current?.querySelector("iframe"))?.requestFullscreen?.()}
          >
            <Maximize2 />
          </button>
          {!locked && (
            <a className="button" href={src} target="_blank" rel="noreferrer">
              <ExternalLink /> {tx("Open in a new tab")}
            </a>
          )}
        </div>
      </header>
      {/* Covers Google Drive's "open in a new window" button when the
          course does not allow downloads. */}
      {more.length ? (
        <div className="embed-stack">
          <div className="embed-slot audio">
            {locked && host === "drive.google.com" && <span className="embed-shield" aria-hidden />}
            <iframe key={n} src={src} title={title} allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-forms" />
          </div>
          {more.map((m, i) => (
            <div className={"embed-slot " + (m.audio ? "audio" : "doc")} key={i}>
              {locked && /^https:\/\/drive\.google\.com\//.test(m.url) && <span className="embed-shield" aria-hidden />}
              <iframe key={n} src={m.url} title={`${title} ${i + 2}`} allow={m.audio ? "autoplay; encrypted-media" : "fullscreen"} allowFullScreen={!m.audio} sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-forms" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {locked && host === "drive.google.com" && <span className="embed-shield" aria-hidden />}
          <iframe
            key={n}
            src={src}
            title={title}
            allow="fullscreen; encrypted-media; autoplay"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-forms"
          />
        </>
      )}
    </div>
  );
}

// The lesson's exam or assignment, taken right here: questions, time,
// attempts and the latest result.
function TaskCard({
  row: q,
  rows,
  me,
  preview,
  take,
  goTo,
}: {
  row: Row;
  rows: Row[];
  me: string;
  preview: boolean;
  take?: (row: Row) => void;
  goTo: (page: string) => void;
}) {
  const quiz = q.kind === "quiz";
  const mine = rows
    .filter((x) => x.kind === "submission" && x.ref === q.id && x.student === me)
    .sort((a, b) => b.created.localeCompare(a.created));
  const limit = quiz ? (q.maxAttempts ?? 1) : 1;
  const left = limit === 0 ? Infinity : Math.max(0, limit - mine.length);
  const last = mine[0];
  const closed = !!q.end && Date.parse(q.end) < Date.now();
  const notYet = !!q.start && Date.parse(q.start) > Date.now();
  return (
    <section className="task-card">
      <span className="ic">{quiz ? <HelpCircle /> : <ClipboardList />}</span>
      <div className="stack">
        <small className="section-label">{tx(quiz ? "Exam" : "Assignment")}</small>
        <b dir="auto">{q.title}</b>
        <div className="study-tags">
          {quiz && !!q.questions?.length && (
            <span>
              {q.questions.length} {tx("questions")}
            </span>
          )}
          {!!q.minutes && (
            <span>
              <Clock /> {q.minutes} {tx("min")}
            </span>
          )}
          {quiz && (
            <span>
              {tx("Attempts")}: {mine.length}/{limit === 0 ? "∞" : limit}
            </span>
          )}
          {q.pass != null && (
            <span>
              {tx("Pass mark")}: {q.pass}%
            </span>
          )}
        </div>
        {last && (
          <p className={"task-result" + (/Not passed/.test(last.level || "") ? " fail" : "")}>
            <CheckCircle2 /> {tx(last.status)}
            {last.score != null ? " · " + last.score + "%" : ""}
            {last.level ? " · " + last.level : ""}
          </p>
        )}
      </div>
      <div className="task-go">
        {preview ? (
          <small className="muted">{tx("Learners take it here.")}</small>
        ) : closed ? (
          <small className="muted">{tx("Due date passed")}</small>
        ) : notYet ? (
          <small className="muted">{tx("Not open yet")}</small>
        ) : left > 0 && take ? (
          <button type="button" className="primary" onClick={() => take(q)}>
            {quiz ? <HelpCircle /> : <ClipboardList />}{" "}
            {tx(!quiz ? "Submit answer" : mine.length ? "Retake the quiz" : "Start the exam")}
          </button>
        ) : last ? (
          <button type="button" onClick={() => goTo(quiz ? "Quizzes" : "Assignments")}>
            {tx("See my results")}
          </button>
        ) : null}
      </div>
    </section>
  );
}

// The lesson kind as the course outline names it.
const kindLabel = (mode?: string) =>
  ({ Presentation: "Slides", Interactive: "Interactive", HTML: "Interactive" } as Record<string, string>)[mode || ""] ||
  mode ||
  "Text";

export function CoursePlayer({
  course: c,
  rows,
  me,
  lessonId,
  send,
  busy,
  open,
  back,
  goTo,
  take,
  preview = false,
}: {
  // Opens the quiz or assignment form over the lesson.
  take?: (row: Row) => void;
  course: Row;
  rows: Row[];
  me: User;
  lessonId?: string;
  send: Send;
  busy: boolean;
  open: (lesson: string) => void;
  back: () => void;
  goTo: (page: string) => void;
  // Staff see the learner's view: nothing is locked and nothing is recorded.
  preview?: boolean;
}) {
  const p = courseProgress(c, rows, me.id);
  const l: Lesson | undefined =
    p.lessons.find((x) => x.id === lessonId) ||
    p.lessons.find((x) => !p.done.has(x.id) && !x.locked) ||
    p.lessons[0];
  const at = l ? p.lessons.indexOf(l) : -1;
  const prev = at > 0 ? p.lessons[at - 1] : undefined;
  const next = at >= 0 && at < p.lessons.length - 1 ? p.lessons[at + 1] : undefined;
  const unitOf = (x: Lesson) => p.units.findIndex((u) => u.lessons.includes(x));
  const [openUnits, setOpen] = useState<Set<number>>(() => new Set([l ? unitOf(l) : 0]));
  // Desktop: the contents panel on the start side folds to a slim bar (kept
  // between visits). Phone: it is a drawer over the lesson.
  const [panel, showPanel] = useState(() => {
    try {
      return localStorage.getItem("ala-study-panel") !== "0";
    } catch {
      return true;
    }
  });
  const [drawer, setDrawer] = useState(false);
  // The lesson's exam, taken here instead of the lesson body.
  const [exam, setExam] = useState<Row | null>(null);
  const phone = () => typeof matchMedia === "function" && matchMedia("(max-width: 900px)").matches;
  const fold = (show: boolean) => {
    showPanel(show);
    try {
      localStorage.setItem("ala-study-panel", show ? "1" : "0");
    } catch {}
  };
  const toggleContents = () => (phone() ? setDrawer(!drawer) : fold(!panel));
  const pick = (id: string) => {
    open(id);
    setDrawer(false);
  };
  useEffect(() => {
    setExam(null);
    if (l) setOpen((s) => new Set([...s, unitOf(l)]));
    document.querySelector(".study-main")?.scrollTo?.(0, 0);
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l?.id]);
  const isDone = !!l?.id && p.done.has(l.id);
  const locked = !!l?.locked && !preview;
  const frame = l?.url && l.mode !== "Audio" ? embedUrl(l.url) : "";
  const quiz = l && rows.find((r) => r.kind === "quiz" && r.ref === l.id);
  const task = l && rows.find((r) => r.kind === "assignment" && r.ref === l.id);
  return (
    <div className={"study" + (panel ? "" : " no-panel") + (drawer ? " drawer-open" : "") + (preview ? " preview" : "")}>
      <aside className="study-panel" aria-label={tx("Course content")}>
          <div className="study-panel-head">
            <b>
              <ClipboardList /> {tx("Course content")}
            </b>
            <button
              type="button"
              className="icon"
              title={tx("Hide course content")}
              aria-label={tx("Hide course content")}
              onClick={() => (phone() ? setDrawer(false) : fold(false))}
            >
              {phone() ? <X /> : document.dir === "rtl" ? <ChevronRight /> : <ChevronLeft />}
            </button>
          </div>
          <div className="study-course">
            <b dir="auto">{c.title}</b>
            <div className="row between">
              <small>{tx("Completed")}</small>
              <small>{p.pct}%</small>
            </div>
            <div className="bar" role="progressbar" aria-label={tx("Completed")} aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: p.pct + "%" }} />
            </div>
          </div>
          <div className="study-units">
          {p.units.map((u, i) => {
            const doneHere = u.lessons.filter((x) => x.id && p.done.has(x.id)).length;
            const mins = u.lessons.reduce((n, x) => n + (x.minutes || 0), 0);
            const isOpen = openUnits.has(i);
            return (
              <section key={i} className={"study-unit" + (isOpen ? " open" : "") + (doneHere === u.lessons.length && u.lessons.length ? " all-done" : "")}>
                <button
                  type="button"
                  className="study-unit-head"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpen((s) => {
                      const n = new Set(s);
                      if (n.has(i)) n.delete(i);
                      else n.add(i);
                      return n;
                    })
                  }
                >
                  <span className="u-num">{i + 1}</span>
                  <span className="u-title" dir="auto">
                    {u.title}
                  </span>
                  <small>
                    {doneHere}/{u.lessons.length}
                    {mins ? " · " + hours(mins) : ""}
                  </small>
                  <ChevronDown />
                </button>
                {isOpen && (
                  <ol>
                    {u.lessons.map((x, j) => {
                      const here = x.id === l?.id;
                      const fin = !!x.id && p.done.has(x.id);
                      const shut = !!x.locked && !preview;
                      return (
                        <li key={x.id || j}>
                          <button
                            type="button"
                            className={"study-lesson" + (here ? " here" : "") + (fin ? " fin" : "") + (shut ? " shut" : "")}
                            aria-current={here ? "page" : undefined}
                            onClick={() => x.id && pick(x.id)}
                          >
                            <span className="ic">
                              <KindIcon mode={x.mode} />
                            </span>
                            <span className="t" dir="auto">
                              {x.title}
                            </span>
                            <small className="meta">
                              {tx(kindLabel(x.mode))}
                              {x.minutes ? " · " + x.minutes + " " + tx("min") : ""}
                            </small>
                            <span
                              className="st"
                              title={tx(shut ? "Locked" : fin ? "Completed" : "Not started")}
                              aria-label={tx(shut ? "Locked" : fin ? "Completed" : "Not started")}
                            >
                              {shut ? <Lock /> : fin ? <CheckCircle2 /> : <Circle />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            );
          })}
          </div>
        </aside>
      {!panel && (
        <nav className="study-rail" aria-label={tx("Course content")}>
          <button
            type="button"
            className="icon"
            title={tx("Show course content")}
            aria-label={tx("Show course content")}
            onClick={() => fold(true)}
          >
            {document.dir === "rtl" ? <ChevronLeft /> : <ChevronRight />}
          </button>
          <span className="rail-label">{tx("Course content")}</span>
          <small>{p.pct}%</small>
        </nav>
      )}
      {drawer && <div className="study-backdrop" onClick={() => setDrawer(false)} />}
      <main className="study-main">
        <div className="study-top">
          <button type="button" className="button" onClick={back}>
            {document.dir === "rtl" ? <ChevronRight /> : <ChevronLeft />} {tx(preview ? "Back" : "My courses")}
          </button>
          <button type="button" className="button contents-btn" onClick={toggleContents}>
            <ClipboardList /> {tx("Course content")}
          </button>
          {!preview && <Points value={points(rows, me.id)} />}
        </div>
        {preview && (
          <div className="notice study-preview">
            <Eye /> {tx("Student view: this is what learners see. Nothing you open here is recorded.")}
          </div>
        )}
        {l ? (
          <>
            <header className="study-head">
              <h1 dir="auto">{l.title}</h1>
              <div className="study-tags">
                <span className="chip">
                  <KindIcon mode={l.mode} /> {tx(l.mode === "Text" ? "Text" : l.mode || "Text")}
                </span>
                {!!l.minutes && (
                  <span>
                    <Clock /> {l.minutes} {tx("min")}
                  </span>
                )}
                {isDone && (
                  <span className="done">
                    <CheckCircle2 /> {tx("Completed")}
                  </span>
                )}
              </div>
            </header>
            <div className="study-body">
              {exam && !locked ? (
                <ExamRunner quiz={exam} rows={rows} me={me.id} send={send} busy={busy} close={() => setExam(null)} />
              ) : locked ? (
                <div className="notice">
                  <Lock /> {tx("This lesson opens on")}{" "}
                  {l.opens ? new Date(l.opens).toLocaleDateString("en-GB") : ""}
                </div>
              ) : (
                <>
                  {frame && <Embedded src={frame} title={l.title} locked={c.noDownload} more={(l.frames || []).map((x) => ({ url: embedUrl(x.url), audio: x.audio })).filter((x) => x.url)} />}
                  <Corrections key={l.id}>
                    {["Text", "Article"].includes(l.mode || "Text") && (l.rich || l.body) && c.program !== "Holy Qur’an" ? (
                      <ReadAlong>
                        <LessonBody l={frame ? { ...l, url: "" } : l} locked={c.noDownload} />
                      </ReadAlong>
                    ) : (
                      <LessonBody l={frame ? { ...l, url: "" } : l} locked={c.noDownload} />
                    )}
                  </Corrections>
                  {quiz && (
                    <TaskCard
                      row={quiz}
                      rows={rows}
                      me={me.id}
                      preview={preview}
                      // Proctored exams keep the checked exam window.
                      take={
                        rows.some((x) => x.kind === "proctor" && x.ref === quiz.id && x.status === "Active")
                          ? take
                          : (r) => {
                              setExam(r);
                              document.querySelector(".study-main")?.scrollIntoView({ block: "start" });
                            }
                      }
                      goTo={goTo}
                    />
                  )}
                  {task && (
                    <TaskCard row={task} rows={rows} me={me.id} preview={preview} take={take} goTo={goTo} />
                  )}
                </>
              )}
            </div>
            <footer className="study-foot" hidden={!!exam}>
              <button
                type="button"
                disabled={!prev}
                onClick={() => prev?.id && open(prev.id)}
              >
                {document.dir === "rtl" ? <ChevronRight /> : <ChevronLeft />} {tx("Previous")}
              </button>
              {!locked && !preview && l.id && (
                <button
                  type="button"
                  className={isDone ? "done-btn" : "primary"}
                  disabled={busy}
                  onClick={async () => {
                    const ok = await send({ action: "lessonDone", id: l.id, done: !isDone });
                    if (ok && !isDone && next?.id && !next.locked) open(next.id);
                  }}
                >
                  <Check /> {tx(isDone ? "Completed · undo" : "Mark complete and continue")}
                </button>
              )}
              <button
                type="button"
                disabled={!next}
                onClick={() => next?.id && open(next.id)}
              >
                {tx("Next")} {document.dir === "rtl" ? <ChevronLeft /> : <ChevronRight />}
              </button>
            </footer>
          </>
        ) : (
          <div className="panel empty-state">
            <BookOpen />
            <p>{tx("This course has no lessons yet.")}</p>
          </div>
        )}
      </main>
    </div>
  );
}
