"use client";
import { useEffect, useRef, useState } from "react";
import { api, ai } from "./api";
import { FileView, PdfView } from "./PdfView";
import { remotePdf } from "../lib/embed";
import { useT, tx } from "./i18n";
import {
  ArrowDown,
  ArrowUp,
  Plus,
  Copy,
  BookOpen,
  Trash2,
  Info,
  Layers,
  Image as ImageIcon,
  DollarSign,
  Settings,
  CircleCheck,
  CircleX,
  Sparkles,
  Cloud,
  ChevronLeft,
  ChevronRight,
  Send,
  X,
  GripVertical,
  Users,
  Video,
  Check,
  FileText,
  Upload,
  FolderOpen,
  Gift,
  CreditCard,
  TrendingUp,
  Target,
  Percent,
  ShieldCheck,
  CalendarClock,
  ClipboardCheck,
  Save,
  EllipsisVertical,
  Pencil,
  Lightbulb,
  Eye,
  ListTree,
  Clock,
  FolderPlus,
  Award,
  MessagesSquare,
  Star,
  PenLine,
  Droplets,
  Lock,
  Search as SearchIcon,
} from "lucide-react";
import {
  currencies,
  lessonModes,
  programs,
  type Row,
  type User,
  PAY_CURRENCY,
} from "../lib/domain";
import { CourseCard } from "./CourseGallery";
import RichText, { RichView, textOf } from "./RichText";
import {
  LessonDrawer,
  Modal,
  TypePicker,
  UnitModal,
  blankLesson,
  duration,
  typeOf,
  type Lesson,
  type Unit,
} from "./LessonStudio";
import { embedUrl } from "../lib/embed";

export function organize(c: Row | null, rows: Row[]) {
  const list: Unit[] = (c?.units || []).map((title, i) => ({
    title,
    body: c?.unitNotes?.[i] || "",
    hidden: !!c?.unitHidden?.[i],
    lessons: [],
  }));
  const lessons = rows
    .filter((l) => l.kind === "lesson" && l.course === c?.id)
    .sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
  for (const l of lessons) {
    if (!list.length) list.push({ title: "Curriculum", lessons: [] });
    const mode = lessonModes.includes(l.mode || "")
      ? l.mode
      : l.url
        ? "Link"
        : "Text";
    (list[l.unitIndex ?? 0] || list[0]).lessons.push({
      id: l.id,
      updated: l.updated,
      required: l.required,
      title: l.title,
      body: l.body,
      rich: l.rich,
      summary: l.summary,
      url: l.url,
      file: l.file,
      minutes: l.minutes,
      status: l.status,
      mode,
      start: l.start,
      provider: l.provider,
      thumb: l.thumb,
      preview: l.preview,
      release: l.release,
      opens: l.opens,
      days: l.days,
      attachments: l.attachments || [],
      locked: l.locked,
    });
  }
  return list;
}
// An HTML lesson runs in a sandbox with no access to the academy: no
// cookies, storage or same-origin requests, and no navigation of the page.
export function HtmlLesson({ file }: { file: string }) {
  const src = "/api/files/" + file;
  return (
    <div className="html-lesson">
      <iframe
        src={src}
        title={tx("Interactive lesson")}
        sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
        allow="fullscreen"
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <a className="button" href={src} target="_blank" rel="noreferrer">
        {tx("Open full screen")}
      </a>
    </div>
  );
}
export function LessonBody({ l, locked }: { l: Lesson; locked?: boolean }) {
  const frame = embedUrl(l.url);
  const stop = locked
    ? { onContextMenu: (e: React.MouseEvent) => e.preventDefault() }
    : {};
  return (
    <div className="lesson-read" {...stop}>
      {l.locked && (
        <p className="notice">
          {tx("This lesson opens on")}{" "}
          {l.opens ? new Date(l.opens).toLocaleDateString() : ""}
        </p>
      )}
      {l.summary && <RichView html={l.summary} />}
      {frame &&
      ["Video", "Interactive", "Presentation", "PDF", "File"].includes(
        l.mode || "",
      ) ? (
        <div className="embed-preview">
          <iframe
            src={frame}
            title={l.title}
            loading="lazy"
            allow="fullscreen; encrypted-media"
            sandbox="allow-scripts allow-same-origin allow-popups allow-presentation allow-forms"
          />
        </div>
      ) : (
        l.url &&
        l.mode === "Video" && (
          <video
            controls
            preload="none"
            controlsList={locked ? "nodownload" : undefined}
            style={{ width: "100%" }}
            src={l.url}
          />
        )
      )}
      {l.file && l.mode === "HTML" && <HtmlLesson file={l.file} />}
      {l.file && ["PDF", "Presentation", "File"].includes(l.mode || "") && (
        <FileView
          file={l.file}
          title={l.title}
          download={!locked}
          print={l.mode === "File" || !locked}
        />
      )}
      {l.file && l.mode === "Audio" && (
        <audio
          controls
          preload="none"
          controlsList={locked ? "nodownload" : undefined}
          src={"/api/files/" + l.file}
        />
      )}
      {l.url && l.mode === "Audio" && (
        <audio
          controls
          preload="none"
          controlsList={locked ? "nodownload" : undefined}
          src={l.url}
        />
      )}
      <RichView html={l.rich} text={l.rich ? "" : l.body} />
      {remotePdf(l.url) && (
        <PdfView
          src={"/api/files/remote?u=" + encodeURIComponent(l.url!)}
          title={l.title}
          download={!locked}
          print={l.mode === "File" || !locked}
        />
      )}
      {l.url &&
        l.url.startsWith("https://") &&
        !frame &&
        !remotePdf(l.url) &&
        l.mode !== "Video" &&
        l.mode !== "Audio" && (
          <a className="button" target="_blank" rel="noreferrer" href={l.url}>
            {tx("Open link")}
          </a>
        )}
      {l.file &&
        !["PDF", "Presentation", "File", "HTML", "Audio"].includes(l.mode || "") && (
          <FileView file={l.file} title={l.title} download={!locked} print />
        )}
      {!!l.attachments?.length && <Attachments files={l.attachments} download={!locked} />}
    </div>
  );
}

// Extra lesson files open one at a time in place.
function Attachments({ files, download }: { files: string[]; download: boolean }) {
  const [shown, show] = useState("");
  return (
    <div className="stack">
      <div className="row">
        {files.map((f, i) => (
          <button
            key={f}
            type="button"
            className={shown === f ? "primary" : "button"}
            aria-expanded={shown === f}
            onClick={() => show(shown === f ? "" : f)}
          >
            {tx("Attachment")} {i + 1}
          </button>
        ))}
      </div>
      {shown && <FileView key={shown} file={shown} title={tx("Attachment")} download={download} print />}
    </div>
  );
}
function ReadUnits({ units, locked }: { units: Unit[]; locked?: boolean }) {
  return (
    <>
      {units.map((unit, i) =>
        unit.hidden && !unit.lessons.length ? null : (
          <div className="box" key={i}>
            <strong dir="auto">
              {i + 1}. {unit.title}
              {unit.hidden ? tx(" · Hidden from learners") : ""}
            </strong>
            {unit.body && (
              <p dir="auto" className="pre">
                {unit.body}
              </p>
            )}
            {unit.lessons.map((l, j) => (
              <details key={j}>
                <summary dir="auto">
                  <b>{l.title}</b>{" "}
                  <small>
                    {[
                      tx(typeOf(l.mode).label),
                      l.minutes ? duration(l.minutes) : "",
                      l.required ? tx("Required") : "",
                      l.status === "Draft" ? tx("Draft") : "",
                      l.preview ? tx("Free preview") : "",
                      l.mode === "In class" && l.start
                        ? new Date(l.start).toLocaleString()
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </summary>
                <LessonBody l={l} locked={locked} />
              </details>
            ))}
          </div>
        ),
      )}
    </>
  );
}
export function Outline({ course, lessons }: { course: Row; lessons: Row[] }) {
  return (
    <>
      {course.titleAr && <h3 dir="rtl">{course.titleAr}</h3>}
      {course.rich && <RichView html={course.rich} />}
      {course.goals && (
        <p className="pre" dir="auto">
          {course.goals}
        </p>
      )}
      {course.requirements && (
        <div>
          <strong>{tx("Prerequisites")}</strong>
          <p className="pre" dir="auto">
            {course.requirements}
          </p>
        </div>
      )}
      <ReadUnits
        units={organize(course, lessons)}
        locked={!!course.noDownload}
      />
    </>
  );
}
function move<T>(items: T[], i: number, j: number) {
  const list = [...items];
  list.splice(j, 0, ...list.splice(i, 1));
  return list;
}
function Order({
  i,
  count,
  onMove,
}: {
  i: number;
  count: number;
  onMove: (to: number) => void;
}) {
  return (
    <>
      <button
        type="button"
        className="icon"
        title={tx("Move up")}
        disabled={i === 0}
        onClick={() => onMove(i - 1)}
      >
        <ArrowUp />
      </button>
      <button
        type="button"
        className="icon"
        title={tx("Move down")}
        disabled={i === count - 1}
        onClick={() => onMove(i + 1)}
      >
        <ArrowDown />
      </button>
    </>
  );
}
// ——— Course wizard ———
const levels = [
  "Preparatory level",
  ...Array.from({ length: 12 }, (_, i) => "Level " + (i + 1)),
  "All levels",
];
const languages = ["Arabic", "English", "French"];
type Info = {
  title: string;
  titleAr: string;
  summary: string;
  body: string;
  rich: string;
  program: string;
  subcategory: string;
  level: string;
  language: string;
  mode: string;
  teacher: string;
  outcomes: string[];
  requirements: string[];
  audience: string[];
  cover: string;
  video: string;
  paid: boolean;
  amount: string;
  currency: string;
  salePrice: string;
  saleStart: string;
  saleEnd: string;
  certificate: boolean;
  discussions: boolean;
  reviews: boolean;
  blog: boolean;
  drip: boolean;
  watermark: boolean;
  noDownload: boolean;
  seoTitle: string;
  seoDescription: string;
  keywords: string;
};
const lines = (v?: string) =>
  (v || "")
    .split("\n")
    .map((x) => x.replace(/^\s*[-•*\d.)]+\s*/, "").trim())
    .filter(Boolean);
const localDate = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const symbol = (currency: string) =>
  ({ USD: "$", EUR: "€", GBP: "£", SAR: "ر.س", AED: "د.إ", EGP: "ج.م" })[
    currency
  ] || currency;
const escape = (v: string) =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function start(c: Row | null, me: string, admin: boolean): Info {
  return {
    title: c?.title || "",
    titleAr: c?.titleAr || "",
    summary: c?.summary || "",
    body: c?.body || "",
    // Older courses had plain descriptions: open them as paragraphs.
    rich:
      c?.rich ||
      (c?.body
        ? c.body
            .split(/\n{2,}/)
            .map((p) => "<p>" + escape(p).replace(/\n/g, "<br>") + "</p>")
            .join("")
        : ""),
    program: c?.program || programs[0],
    subcategory: c?.subcategory || "",
    level: c?.level || levels[0],
    language: c?.language || languages[0],
    // Recorded courses are studied at the learner's own pace by default.
    mode: c?.mode || "Self-paced",
    teacher: c?.teacher || (admin ? "" : me),
    outcomes: lines(c?.goals),
    requirements: lines(c?.requirements),
    audience: lines(c?.audience),
    cover: c?.file || "",
    video: c?.video || "",
    paid: !!c?.amount,
    amount: c?.amount ? String(c.amount) : "",
    currency: c?.currency || (c?.amount ? "USD" : PAY_CURRENCY),
    salePrice: c?.salePrice != null ? String(c.salePrice) : "",
    saleStart: localDate(c?.saleStart),
    saleEnd: localDate(c?.saleEnd),
    certificate: c ? !!c.certificate : true,
    discussions: c ? !!c.discussions : true,
    reviews: c ? !!c.reviews : true,
    blog: !!c?.blog,
    drip: !!c?.drip,
    watermark: !!c?.watermark,
    noDownload: !!c?.noDownload,
    seoTitle: c?.seoTitle || "",
    seoDescription: c?.seoDescription || "",
    keywords: c?.keywords || "",
  };
}
const steps = [
  ["Basic information", Info],
  ["Learning content", BookOpen],
  ["Build the course", Layers],
  ["Media", ImageIcon],
  ["Pricing", DollarSign],
  ["Settings", Settings],
  ["Review and publish", CircleCheck],
] as const;
const tips = [
  "Choose an attractive, clear title that describes your course content accurately.",
  "Write learning outcomes as actions the learner can do at the end, such as “read a short text”.",
  "Short lessons of 5 to 15 minutes keep learners going. Mix videos, reading and quizzes.",
  "A clear 16:9 cover and a short preview video raise enrolments noticeably.",
  "A time-limited sale price creates urgency. Keep the full price realistic.",
  "Search titles under 60 characters and descriptions under 160 show in full on Google.",
  "Preview the course as a learner before publishing and check each lesson opens.",
];
export function readiness(info: Info, units: Unit[]) {
  const lessons = units.flatMap((u) => u.lessons);
  const items: [string, boolean, boolean, number][] = [
    ["Course name", !!info.title.trim(), true, 0],
    ["Detailed description", info.body.trim().length >= 100, true, 0],
    ["Course category", !!info.program, true, 0],
    [
      "Learning points (at least 3)",
      info.outcomes.filter((x) => x.trim()).length >= 3,
      true,
      1,
    ],
    [
      "Requirements",
      info.requirements.filter((x) => x.trim()).length >= 1,
      true,
      1,
    ],
    ["At least one unit", units.length >= 1, true, 2],
    ["At least one lesson", lessons.length >= 1, true, 2],
    ["Course image", !!info.cover, true, 3],
    ["Preview video", !!info.video, false, 3],
    ["Pricing", !info.paid || Number(info.amount) > 0, true, 4],
  ];
  const needed = items.filter((x) => x[2]);
  return {
    items,
    percent: Math.round(
      (needed.filter((x) => x[1]).length / needed.length) * 100,
    ),
    ready: needed.every((x) => x[1]),
  };
}
function ListEditor({
  label,
  badge,
  hints,
  items,
  min,
  set,
  note,
  kind,
  add,
}: {
  label: string;
  badge: string;
  hints: string[];
  items: string[];
  min: number;
  set: (v: string[]) => void;
  note?: string;
  kind: "goal" | "need" | "who";
  add: string;
}) {
  const shown =
    items.length < Math.max(min, 1)
      ? [...items, ...Array(Math.max(min, 1) - items.length).fill("")]
      : items;
  const filled = items.filter((x) => x.trim()).length;
  const Icon = kind === "goal" ? CircleCheck : kind === "need" ? Info : Users;
  return (
    <section className={"form-card stack list-editor kind-" + kind}>
      <div className="row between">
        <h3>
          <Icon /> {tx(label)}
        </h3>
        <span
          className={
            "badge" + (min && filled >= min ? " good" : min ? " need" : "")
          }
        >
          {tx(badge)}
        </span>
      </div>
      {note && <small className="section-note">{tx(note)}</small>}
      {shown.map((v, i) => (
        <div className="item-row" key={i}>
          <i className="item-ico">
            <Icon />
          </i>
          <input
            dir="auto"
            maxLength={200}
            placeholder={tx(hints[i] || hints[hints.length - 1])}
            value={v}
            onChange={(e) => {
              const next = [...shown];
              next[i] = e.target.value;
              set(next);
            }}
          />
          <button
            type="button"
            className="icon danger"
            title={tx("Remove")}
            disabled={shown.length <= 1 && !v}
            onClick={() =>
              set(shown.length > 1 ? shown.filter((_, k) => k !== i) : [""])
            }
          >
            <Trash2 />
          </button>
        </div>
      ))}
      <div>
        <button
          type="button"
          className="soft-add"
          disabled={shown.length >= 20}
          onClick={() => set([...shown, ""])}
        >
          <Plus /> {tx(add)}
        </button>
      </div>
    </section>
  );
}
type Proposal = {
  units: {
    title: string;
    description: string;
    lessons: { title: string; mode: string; minutes: number; notes: string }[];
    exam?: any[];
  }[];
  sample?: boolean;
  levelMatch?: string;
  review?: string[];
};
const cefr = ["Pre-A1", "A1", "A2", "B1", "B2", "C1", "C2"];
const actfl: Record<string, string> = {
  "Pre-A1": "Novice Low – Novice Mid",
  A1: "Novice High",
  A2: "Intermediate Low – Intermediate Mid",
  B1: "Intermediate High",
  B2: "Advanced Low – Advanced Mid",
  C1: "Advanced High",
  C2: "Superior",
};
// A book larger than the upload limit is cut to the chosen pages first.
async function pdfPages(file: File, from: number, to: number) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!from && !to && bytes.length < 4_000_000) return file;
  const { PDFDocument } = await import("pdf-lib");
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const a = Math.max(1, from || 1),
    b = Math.min(total, to || total);
  if (a > b) throw Error("Check the page range.");
  const out = await PDFDocument.create();
  const pages = await out.copyPages(
    src,
    Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i),
  );
  pages.forEach((x) => out.addPage(x));
  const data = await out.save();
  if (data.length > 4_300_000)
    throw Error("The PDF is larger than 4 MB. Choose fewer pages.");
  return new File([data as BlobPart], "pages.pdf", { type: "application/pdf" });
}
// The model's PDF proposal, in the shape the architect edits.
function fromPdf(r: any): Proposal {
  return {
    sample: r.sample,
    levelMatch: r.levelMatch,
    review: r.review,
    units: (r.units || []).map((u: any) => ({
      title: u.title,
      description: [
        u.description,
        u.objectives?.length
          ? tx("Objectives") +
            ":\n" +
            u.objectives.map((o: string) => "• " + o).join("\n")
          : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
      exam: u.exam || [],
      lessons: (u.lessons || []).map((l: any) => ({
        title: l.title,
        mode: l.mode,
        minutes: l.minutes,
        notes: [
          l.objectives?.length
            ? tx("Objectives") +
              ":\n" +
              l.objectives.map((o: string) => "• " + o).join("\n")
            : "",
          l.notes,
          l.pages ? tx("Book pages") + ": " + l.pages : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
      })),
    })),
  };
}
// The course architect: Claude proposes a structure, the teacher edits it,
// and it joins the course as hidden lessons until the course is saved.
function Architect({
  info,
  onApply,
  saveBanks,
  close,
}: {
  info: Info;
  onApply: (units: Unit[]) => void;
  saveBanks: (banks: { title: string; items: any[] }[]) => Promise<boolean>;
  close: () => void;
}) {
  const [source, setSource] = useState<"topic" | "pdf">("pdf");
  const [book, setBook] = useState({
    file: null as File | null,
    from: "",
    to: "",
    level: "A1",
    learners: "children",
    exams: true,
    questions: 8,
    notes: "",
  });
  const [brief, setBrief] = useState({
    topic: info.title,
    level: info.level,
    language: /^ar/i.test(info.language) || !info.language ? "ar" : "en",
    audience: info.audience.join("، "),
    units: 6,
    lessons: 5,
  });
  const [plan, setPlan] = useState<Proposal | null>(null);
  const [working, work] = useState(false);
  const [problem, fail] = useState("");
  const edit = (i: number, patch: any) =>
    setPlan(
      (p) =>
        p && {
          ...p,
          units: p.units.map((u, k) => (k === i ? { ...u, ...patch } : u)),
        },
    );
  return (
    <section className="box stack architect">
      <div className="row between">
        <h3>
          <Sparkles /> {tx("Course architect")}
        </h3>
        <button
          type="button"
          className="icon"
          title={tx("Close")}
          onClick={close}
        >
          <X />
        </button>
      </div>
      <small>
        {tx(
          "The assistant proposes a structure, you edit it, then add it to the course. Added lessons stay hidden until you review them and save.",
        )}
      </small>
      <div className="row type-chips" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={source === "pdf"}
          className={"chip" + (source === "pdf" ? " on" : "")}
          onClick={() => setSource("pdf")}
        >
          <FileText /> {tx("From a book or lesson (PDF)")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={source === "topic"}
          className={"chip" + (source === "topic" ? " on" : "")}
          onClick={() => setSource("topic")}
        >
          <Sparkles /> {tx("From a topic")}
        </button>
      </div>
      {source === "pdf" ? (
        <>
          <div className="columns">
            <label className="wide">
              {tx("The book or lesson (PDF)")}
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) =>
                  setBook({ ...book, file: e.target.files?.[0] || null })
                }
              />
              <small>
                {tx(
                  "Up to 4 MB is sent as it is. For a larger book, choose the pages to read.",
                )}
              </small>
            </label>
            <label>
              {tx("From page")} {tx("(optional)")}
              <input
                type="number"
                min={1}
                value={book.from}
                onChange={(e) => setBook({ ...book, from: e.target.value })}
              />
            </label>
            <label>
              {tx("To page")} {tx("(optional)")}
              <input
                type="number"
                min={1}
                value={book.to}
                onChange={(e) => setBook({ ...book, to: e.target.value })}
              />
            </label>
            <label>
              {tx("Level (CEFR)")}
              <select
                value={book.level}
                onChange={(e) => setBook({ ...book, level: e.target.value })}
              >
                {cefr.map((x) => (
                  <option key={x} value={x}>
                    {x} · ACTFL {actfl[x]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx("Learners")}
              <select
                value={book.learners}
                onChange={(e) => setBook({ ...book, learners: e.target.value })}
              >
                <option value="children">{tx("Children")}</option>
                <option value="adults">{tx("Adults")}</option>
              </select>
            </label>
            <label>
              {tx("Output language")}
              <select
                value={brief.language}
                onChange={(e) =>
                  setBrief({ ...brief, language: e.target.value })
                }
              >
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="check">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={book.exams}
                onChange={(e) => setBook({ ...book, exams: e.target.checked })}
              />{" "}
              {tx("Write an exam for each unit")}
            </label>
            {book.exams && (
              <label>
                {tx("Questions per exam")}
                <input
                  type="number"
                  min={3}
                  max={15}
                  value={book.questions}
                  onChange={(e) =>
                    setBook({ ...book, questions: Number(e.target.value) })
                  }
                />
              </label>
            )}
            <label className="wide">
              {tx("Notes for the assistant")} {tx("(optional)")}
              <textarea
                dir="auto"
                rows={2}
                maxLength={1500}
                value={book.notes}
                onChange={(e) => setBook({ ...book, notes: e.target.value })}
              />
            </label>
          </div>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={working || !book.file}
              onClick={async () => {
                work(true);
                fail("");
                try {
                  const file = await pdfPages(
                    book.file!,
                    Number(book.from) || 0,
                    Number(book.to) || 0,
                  );
                  const form = new FormData();
                  form.append("file", file);
                  form.append(
                    "brief",
                    JSON.stringify({
                      level: book.level,
                      learners: book.learners,
                      exams: book.exams,
                      questions: book.questions,
                      notes: book.notes,
                      language: brief.language,
                      title: info.title,
                    }),
                  );
                  setPlan(fromPdf(await ai(form)));
                } catch (e: any) {
                  fail(tx(e.message));
                } finally {
                  work(false);
                }
              }}
            >
              <Sparkles />{" "}
              {working
                ? tx("Reading the document… this can take a few minutes")
                : plan
                  ? tx("Generate again")
                  : tx("Build the course from the document")}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="columns">
            <label>
              {tx("Course topic")}
              <input
                dir="auto"
                maxLength={300}
                value={brief.topic}
                onChange={(e) => setBrief({ ...brief, topic: e.target.value })}
              />
            </label>
            <label>
              {tx("Level")}
              <select
                value={brief.level}
                onChange={(e) => setBrief({ ...brief, level: e.target.value })}
              >
                {levels.map((x) => (
                  <option key={x} value={x}>
                    {tx(x)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx("Output language")}
              <select
                value={brief.language}
                onChange={(e) =>
                  setBrief({ ...brief, language: e.target.value })
                }
              >
                <option value="ar">العربية</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              {tx("Target learners")} {tx("(optional)")}
              <input
                dir="auto"
                maxLength={600}
                value={brief.audience}
                onChange={(e) =>
                  setBrief({ ...brief, audience: e.target.value })
                }
              />
            </label>
            <label>
              {tx("Units")}
              <input
                type="number"
                min={1}
                max={20}
                value={brief.units}
                onChange={(e) =>
                  setBrief({ ...brief, units: Number(e.target.value) })
                }
              />
            </label>
            <label>
              {tx("Lessons per unit")}
              <input
                type="number"
                min={1}
                max={12}
                value={brief.lessons}
                onChange={(e) =>
                  setBrief({ ...brief, lessons: Number(e.target.value) })
                }
              />
            </label>
          </div>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={working || !brief.topic.trim()}
              onClick={async () => {
                work(true);
                fail("");
                try {
                  setPlan(
                    await ai({
                      task: "outline",
                      ...brief,
                      title: info.title,
                      program: info.program,
                      summary: info.summary,
                    }),
                  );
                } catch (e: any) {
                  fail(tx(e.message));
                } finally {
                  work(false);
                }
              }}
            >
              <Sparkles />{" "}
              {working
                ? tx("Generating… this can take a minute")
                : plan
                  ? tx("Generate again")
                  : tx("Generate proposal")}
            </button>
          </div>
        </>
      )}
      {problem && <p role="alert">{problem}</p>}
      {plan && (
        <div className="stack">
          {plan.sample && (
            <p className="notice">
              {tx(
                "Sample proposal: the AI key is not set up yet, so this is placeholder content for trying the screens.",
              )}
            </p>
          )}
          {plan.levelMatch && (
            <p className="notice">
              <b>{tx("Level check")}:</b> {plan.levelMatch}
            </p>
          )}
          {!!plan.review?.length && (
            <div className="box">
              <b>{tx("Review notes")}</b>
              <ul>
                {plan.review.map((x, k) => (
                  <li key={k} dir="auto">
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {plan.units.map((u, i) => (
            <details className="box" key={i} open={i === 0}>
              <summary dir="auto">
                {i + 1}. {u.title} · {u.lessons.length} {tx("lessons")}
                {!!u.exam?.length &&
                  " · " +
                    tx("Exam") +
                    ": " +
                    u.exam.length +
                    " " +
                    tx("questions")}
              </summary>
              <div className="row">
                <input
                  dir="auto"
                  value={u.title}
                  onChange={(e) => edit(i, { title: e.target.value })}
                />
                <Order
                  i={i}
                  count={plan.units.length}
                  onMove={(to) =>
                    setPlan({ ...plan, units: move(plan.units, i, to) })
                  }
                />
                <button
                  type="button"
                  className="icon"
                  title={tx("Remove")}
                  onClick={() =>
                    setPlan({
                      ...plan,
                      units: plan.units.filter((_, k) => k !== i),
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
              <textarea
                dir="auto"
                rows={2}
                value={u.description}
                onChange={(e) => edit(i, { description: e.target.value })}
              />
              {u.lessons.map((l, j) => {
                const put = (patch: any) =>
                  edit(i, {
                    lessons: u.lessons.map((x, k) =>
                      k === j ? { ...x, ...patch } : x,
                    ),
                  });
                return (
                  <div className="row proposal-lesson" key={j}>
                    <span className="tag">{j + 1}</span>
                    <input
                      dir="auto"
                      value={l.title}
                      title={l.notes}
                      onChange={(e) => put({ title: e.target.value })}
                    />
                    <select
                      value={l.mode}
                      onChange={(e) => put({ mode: e.target.value })}
                    >
                      {lessonModes.map((x) => (
                        <option key={x} value={x}>
                          {tx(x)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={240}
                      style={{ width: 80 }}
                      value={l.minutes}
                      onChange={(e) => put({ minutes: Number(e.target.value) })}
                    />
                    <Order
                      i={j}
                      count={u.lessons.length}
                      onMove={(to) =>
                        edit(i, { lessons: move(u.lessons, j, to) })
                      }
                    />
                    <button
                      type="button"
                      className="icon"
                      title={tx("Remove")}
                      onClick={() =>
                        edit(i, {
                          lessons: u.lessons.filter((_, k) => k !== j),
                        })
                      }
                    >
                      <X />
                    </button>
                  </div>
                );
              })}
            </details>
          ))}
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={working || !plan.units.length}
              onClick={async () => {
                const kept = plan.units.filter((u) => u.title.trim());
                const name = (u: { title: string }) =>
                  (info.title ? info.title + " · " : "") +
                  u.title.trim() +
                  " · " +
                  tx("Exam");
                const banks = kept
                  .filter((u) => u.exam?.length)
                  .map((u) => ({ title: name(u), items: u.exam! }));
                if (banks.length) {
                  work(true);
                  const ok = await saveBanks(banks);
                  work(false);
                  if (!ok) return;
                }
                onApply(
                  kept.map((u) => ({
                    title: u.title.trim(),
                    body: u.description,
                    lessons: [
                      ...u.lessons
                        .filter((l) => l.title.trim())
                        .map((l) => ({
                          title: l.title.trim(),
                          mode: l.mode,
                          minutes: l.minutes,
                          body: l.notes,
                          status: "Draft",
                        })),
                      ...(u.exam?.length
                        ? [
                            {
                              title: tx("Unit exam") + " · " + u.title.trim(),
                              mode: "Quiz",
                              minutes: 20,
                              body:
                                tx("Question bank") +
                                ": " +
                                name(u) +
                                " (" +
                                u.exam.length +
                                " " +
                                tx("questions") +
                                ")",
                              status: "Draft",
                            },
                          ]
                        : []),
                    ],
                  })),
                );
              }}
            >
              <Plus /> {tx("Add to course")} ({plan.units.length}{" "}
              {tx("units ·")}{" "}
              {plan.units.reduce((n, u) => n + u.lessons.length, 0)}{" "}
              {tx("lessons")})
            </button>
            <button type="button" onClick={() => setPlan(null)}>
              {tx("Discard proposal")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
// A short AI helper for text fields: generate, look, then use or discard.
function Suggest({
  task,
  info,
  render,
  apply,
}: {
  task: "details" | "seo";
  info: Info;
  render: (r: any) => React.ReactNode;
  apply: (r: any) => void;
}) {
  const [result, keep] = useState<any>(null);
  const [working, work] = useState(false);
  const [problem, fail] = useState("");
  return (
    <div className="stack suggest">
      <div>
        <button
          type="button"
          disabled={working || !info.title.trim()}
          title={info.title.trim() ? "" : tx("Write the course title first.")}
          onClick={async () => {
            work(true);
            fail("");
            try {
              keep(
                await ai({
                  task,
                  title: info.title,
                  topic: info.title,
                  program: info.program,
                  level: info.level,
                  audience: info.audience.join("، "),
                  summary: info.summary || info.body.slice(0, 1200),
                  language: /^ar/i.test(info.language) ? "ar" : "en",
                }),
              );
            } catch (e: any) {
              fail(tx(e.message));
            } finally {
              work(false);
            }
          }}
        >
          <Sparkles />{" "}
          {working
            ? tx("Writing…")
            : task === "seo"
              ? tx("Write search details with AI")
              : tx("Write with AI")}
        </button>
      </div>
      {problem && <p role="alert">{problem}</p>}
      {result && (
        <div className="box stack">
          {result.sample && (
            <p className="notice">
              {tx("Sample text: the AI key is not set up yet.")}
            </p>
          )}
          {render(result)}
          <div className="row">
            <button
              type="button"
              className="primary"
              onClick={() => {
                apply(result);
                keep(null);
              }}
            >
              {tx("Use this")}
            </button>
            <button type="button" onClick={() => keep(null)}>
              {tx("Discard")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
// Where to return after "save now" from a lesson drawer: the builder opens
// again on the saved course at the same step and lesson.
let resume: { step: number; unit?: number; index?: number } | null = null;
type Open = { unit: number; index: number | null; lesson: Lesson; key: number };
export default function CourseBuilder({
  course: c,
  rows,
  users,
  me,
  admin,
  busy,
  send,
  cancel,
}: {
  course: Row | null;
  rows: Row[];
  users: Omit<User, "epoch">[];
  me: string;
  admin: boolean;
  busy: boolean;
  send: (p: any) => Promise<unknown>;
  cancel: () => void;
}) {
  const t = useT();
  const key = "course-draft:" + (c?.id || "new");
  const [info, setInfo] = useState(() => start(c, me, admin));
  const [units, set] = useState(() => organize(c, rows));
  // Read the return point once, when this builder opens.
  const back = useRef<typeof resume | undefined>(undefined);
  if (back.current === undefined) {
    back.current = resume;
    resume = null;
  }
  const [step, go] = useState(back.current?.step ?? 0);
  const [restore, offer] = useState<any>(null);
  const [savedAt, stamp] = useState("");
  const [architect, openArchitect] = useState(false);
  const [library, openLibrary] = useState(false);
  const [videoSource, setVideoSource] = useState(() =>
    !c?.video
      ? ""
      : /vimeo/.test(c.video)
        ? "vimeo"
        : /muse\.ai/.test(c.video)
          ? "muse"
          : /youtu/.test(c.video)
            ? "youtube"
            : "link",
  );
  // Pictures already uploaded to the academy, for the media library.
  const pictures = rows
    .filter((r) => r.kind === "file" && /^image\//.test(r.mode || ""))
    .slice(0, 60);
  const [unitWindow, openUnit] = useState<number | "new" | null>(null);
  const [picker, openPicker] = useState<number | null>(null);
  // A lesson shown as learners see it, in a pop-up over the course.
  const [previewing, showLesson] = useState<Lesson | null>(null);
  const [drawer, openDrawer] = useState<Open | null>(() => {
    const r = back.current;
    if (r?.unit == null || r.index == null) return null;
    const l = organize(c, rows)[r.unit]?.lessons[r.index];
    return l ? { unit: r.unit, index: r.index, lesson: l, key: 1 } : null;
  });
  const [category, openCategory] = useState<"main" | "sub" | null>(null);
  const [newCategory, nameCategory] = useState("");
  const [dragging, drag] = useState<{ unit: number; lesson?: number } | null>(
    null,
  );
  const quizzes = rows.filter(
    (q) => c && q.kind === "quiz" && q.course === c.id && q.ref,
  );
  const [enabled, enable] = useState(() =>
    quizzes.filter((q) => q.status === "Published").map((q) => q.id),
  );
  const [preview, toggle] = useState(false);
  const [student, enroll] = useState("");
  const [picked, pick] = useState<string[]>([]);
  const [uploading, load] = useState("");
  const [problem, fail] = useState("");
  const first = useRef(true);
  const put = (patch: Partial<Info>) => setInfo((v) => ({ ...v, ...patch }));
  // Unsaved work is kept on this device and offered back when the same
  // version of the course is opened again.
  useEffect(() => {
    if (back.current) return;
    try {
      const d = JSON.parse(localStorage.getItem(key) || "null");
      if (d && d.base === (c?.updated || "")) offer(d);
      else if (d) localStorage.removeItem(key);
    } catch {}
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- offered once, when the course opens
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => {
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            base: c?.updated || "",
            info,
            units,
            at: Date.now(),
          }),
        );
        stamp(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      } catch {}
    }, 700);
    return () => clearTimeout(id);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- only edits to the course start a save
  }, [info, units]);
  const active = users.filter((u) => u.enabled);
  const roster = rows.filter(
    (r) =>
      c &&
      r.kind === "enrollment" &&
      r.course === c.id &&
      r.status === "Active",
  );
  const studentName = (id?: string) =>
    users.find((u) => u.id === id)?.name || "";
  const categories = rows.filter((r) => r.kind === "category");
  const mains = [
    ...programs,
    ...categories.filter((r) => !r.parent).map((r) => r.title),
  ];
  const subs = categories
    .filter((r) => r.parent === info.program)
    .map((r) => r.title);
  function change(i: number, patch: Partial<Unit>) {
    set(units.map((u, k) => (k === i ? { ...u, ...patch } : u)));
  }
  const total = units.flatMap((u) => u.lessons);
  const minutes = total.reduce((n, l) => n + (l.minutes || 0), 0);
  const ready = readiness(info, units);
  const published = c?.status === "Published";
  function submit(
    status: string,
    opts: {
      units?: Unit[];
      stay?: { step: number; unit?: number; index?: number };
    } = {},
  ) {
    const clean = (v: string[]) =>
      v
        .map((x) => x.trim())
        .filter(Boolean)
        .join("\n");
    const list = opts.units || units;
    if (opts.stay) resume = opts.stay;
    return send({
      action: "buildCourse",
      id: c?.id,
      updated: c?.updated,
      stay: !!opts.stay,
      title: info.title,
      titleAr: info.titleAr,
      summary: info.summary,
      body: info.body,
      rich: info.rich,
      program: info.program,
      subcategory: info.subcategory,
      level: info.level,
      language: info.language,
      mode: info.mode,
      teacher: info.teacher,
      goals: clean(info.outcomes),
      requirements: clean(info.requirements),
      audience: clean(info.audience),
      cover: info.cover,
      video: info.video,
      amount: info.paid ? info.amount : "",
      currency: info.currency,
      salePrice: info.paid ? info.salePrice : "",
      saleStart:
        info.paid && info.salePrice && info.saleStart
          ? new Date(info.saleStart).toISOString()
          : "",
      saleEnd:
        info.paid && info.salePrice && info.saleEnd
          ? new Date(info.saleEnd).toISOString()
          : "",
      certificate: info.certificate,
      discussions: info.discussions,
      reviews: info.reviews,
      blog: info.blog,
      drip: info.drip,
      watermark: info.watermark,
      noDownload: info.noDownload,
      seoTitle: info.seoTitle,
      seoDescription: info.seoDescription,
      keywords: info.keywords,
      units: list.map((u) => ({
        ...u,
        lessons: u.lessons.map((l) => ({
          ...l,
          start:
            l.mode === "In class" && l.start
              ? new Date(l.start).toISOString()
              : undefined,
        })),
      })),
      // Quizzes keep their current visibility, including ones created from a
      // lesson drawer after this builder opened; a hidden lesson hides its quiz.
      visibleQuizzes: rows
        .filter(
          (q) =>
            c &&
            q.kind === "quiz" &&
            q.course === c.id &&
            q.ref &&
            q.status === "Published" &&
            !q.needsReview &&
            list
              .flatMap((u) => u.lessons)
              .some((l) => l.id === q.ref && l.status === "Published"),
        )
        .map((q) => q.id),
      status,
      student: admin && status === "Published" ? student : "",
    }).then((ok) => {
      if (!ok) resume = null;
      return ok;
    });
  }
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
  const field = (
    label: string,
    input: React.ReactNode,
    hint?: string,
    wide?: boolean,
    required?: boolean,
  ) => (
    <label className={wide ? "wide" : ""}>
      <span>
        {tx(label)} {required && <em className="req">*</em>}
      </span>
      {input}
      {hint && <small>{tx(hint)}</small>}
    </label>
  );
  // Lessons: write one into its unit, at its place or at the end.
  function placeLesson(
    list: Unit[],
    unit: number,
    index: number | null,
    l: Lesson,
  ) {
    return list.map((u, k) =>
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
  }
  function dropOn(unit: number, lesson?: number) {
    if (!dragging) return;
    if (dragging.lesson == null) {
      if (lesson == null && dragging.unit !== unit)
        set(move(units, dragging.unit, unit));
    } else {
      const from = units[dragging.unit].lessons[dragging.lesson];
      let next = units.map((u, k) =>
        k === dragging.unit
          ? { ...u, lessons: u.lessons.filter((_, j) => j !== dragging.lesson) }
          : u,
      );
      next = next.map((u, k) => {
        if (k !== unit) return u;
        const at = lesson == null ? u.lessons.length : lesson;
        const ls = [...u.lessons];
        ls.splice(at, 0, from);
        return { ...u, lessons: ls };
      });
      set(next);
    }
    drag(null);
  }
  const statusNow = published ? "Published" : "Draft";
  const pages: React.ReactNode[] = [
    // 1. Basic information
    <div className="stack" key="info">
      <section className="form-card stack">
        {field(
          "Course name",
          <input
            dir="auto"
            maxLength={300}
            value={info.title}
            required
            onChange={(e) => put({ title: e.target.value })}
            placeholder={tx("e.g. Learn Arabic from scratch – Level One")}
          />,
          undefined,
          true,
          true,
        )}
        <div className="row between hint-row">
          <small>
            {tx(
              "Choose a clear, attractive title that describes the course content",
            )}
          </small>
          <small>{info.title.length}/300</small>
        </div>
        {field(
          "Short description",
          <textarea
            dir="auto"
            rows={3}
            maxLength={500}
            value={info.summary}
            onChange={(e) => put({ summary: e.target.value })}
            placeholder={tx(
              "A short, clear summary shown on the course card and in search",
            )}
          />,
          undefined,
          true,
        )}
        <div className="row between hint-row">
          <small>{tx("20 to 500 characters")}</small>
          <small
            className={
              info.summary.length && info.summary.length < 20 ? "warn" : ""
            }
          >
            {info.summary.length}/500
          </small>
        </div>
        <div className="stack">
          <div className="row between">
            <span className="field-label">
              {tx("Detailed description")} <em className="req">*</em>
            </span>
            <span
              className={
                "badge" + (info.body.trim().length >= 100 ? " good" : " need")
              }
            >
              {tx("Minimum: 100 characters")}
            </span>
          </div>
          <RichText
            value={info.rich}
            min={100}
            max={8000}
            rows={10}
            placeholder={tx(
              "Describe the course: who it is for, what it covers and how it is taught…",
            )}
            onChange={(rich, body) => put({ rich, body })}
          />
          <small>
            {tx(
              "Use headings to organise the content and bullet points to make it easy to read",
            )}
          </small>
        </div>
        <Suggest
          task="details"
          info={info}
          render={(r) => (
            <>
              <b dir="auto">{r.summary}</b>
              <p dir="auto" className="pre">
                {r.description}
              </p>
              <small>
                {tx("Also fills")}: {tx("Learning outcomes")} (
                {r.outcomes.length}) · {tx("Prerequisites")} (
                {r.requirements.length}) · {tx("Target learners")} (
                {r.audience.length})
              </small>
            </>
          )}
          apply={(r) =>
            put({
              summary: r.summary || info.summary,
              ...(r.description
                ? {
                    body: r.description,
                    rich: r.description
                      .split(/\n{2,}/)
                      .map(
                        (p: string) =>
                          "<p>" + escape(p).replace(/\n/g, "<br>") + "</p>",
                      )
                      .join(""),
                  }
                : {}),
              outcomes: r.outcomes.length ? r.outcomes : info.outcomes,
              requirements: r.requirements.length
                ? r.requirements
                : info.requirements,
              audience: r.audience.length ? r.audience : info.audience,
            })
          }
        />
      </section>
      <section className="form-card stack">
        <h3>{tx("Category and level")}</h3>
        <div className="columns">
          <label>
            <span>
              {tx("Main category")} <em className="req">*</em>
            </span>
            <span className="row tight">
              <select
                value={info.program}
                onChange={(e) =>
                  put({ program: e.target.value, subcategory: "" })
                }
              >
                {mains.map((p) => (
                  <option key={p} value={p}>
                    {tx(p)}
                  </option>
                ))}
              </select>
              {admin && (
                <button
                  type="button"
                  className="icon add"
                  title={tx("Add a main category")}
                  onClick={() => (nameCategory(""), openCategory("main"))}
                >
                  <Plus />
                </button>
              )}
            </span>
          </label>
          <label>
            <span>
              {tx("Sub-category")} {tx("(optional)")}
            </span>
            <span className="row tight">
              <select
                value={info.subcategory}
                disabled={!info.program}
                onChange={(e) => put({ subcategory: e.target.value })}
              >
                <option value="">
                  {subs.length
                    ? tx("Choose a sub-category")
                    : tx("No sub-categories yet")}
                </option>
                {subs.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              {admin && (
                <button
                  type="button"
                  className="icon add"
                  disabled={!info.program}
                  title={tx("Add a sub-category")}
                  onClick={() => (nameCategory(""), openCategory("sub"))}
                >
                  <Plus />
                </button>
              )}
            </span>
            <small>
              {tx("Choose the main category first to show its sub-categories")}
            </small>
          </label>
          {field(
            "Level",
            <select
              value={info.level}
              onChange={(e) => put({ level: e.target.value })}
            >
              {[...new Set([...levels, info.level])].map((x) => (
                <option key={x} value={x}>
                  {tx(x)}
                </option>
              ))}
            </select>,
            "Set the difficulty that suits the target audience",
            false,
            true,
          )}
          {field(
            "Course language",
            <select
              value={info.language}
              onChange={(e) => put({ language: e.target.value })}
            >
              {[...new Set([...languages, info.language])].map((x) => (
                <option key={x} value={x}>
                  {x === "English"
                    ? "English"
                    : x === "French"
                      ? "Français"
                      : tx(x)}
                </option>
              ))}
            </select>,
            undefined,
            false,
            true,
          )}
        </div>
      </section>
    </div>,
    // 2. Learning content
    <div className="stack" key="content">
      <ListEditor
        label="What the learner will learn"
        badge="Required (at least 3)"
        hints={[
          "e.g. Read and write the Arabic letters correctly",
          "e.g. Greet people and introduce yourself in Arabic",
          "e.g. Understand short everyday conversations",
          "e.g. Another skill the learner will gain",
        ]}
        kind="goal"
        add="Add a learning point"
        note="Add the main points the learner will gain after finishing the course. Make each one specific and measurable."
        items={info.outcomes}
        min={3}
        set={(v) => put({ outcomes: v })}
      />
      <ListEditor
        label="Basic requirements"
        badge="Required (at least 1)"
        hints={[
          "e.g. No previous Arabic needed",
          "e.g. A computer or phone with internet",
        ]}
        kind="need"
        add="Add a requirement"
        note="State what the learner needs to know or have before starting the course."
        items={info.requirements}
        min={1}
        set={(v) => put({ requirements: v })}
      />
      <ListEditor
        label="Target audience"
        badge="Optional"
        hints={[
          "e.g. Adult beginners",
          "e.g. Parents who want to teach their children",
        ]}
        kind="who"
        add="Add a target group"
        note="Describe who the course is for, to help learners know whether it suits them."
        items={info.audience}
        min={0}
        set={(v) => put({ audience: v })}
      />
      <section className="form-card stack">
        <div className="row between">
          <h3>
            <Clock /> {tx("Estimated duration")}
          </h3>
          <span className="badge">{tx("Calculated automatically")}</span>
        </div>
        <p className="big-number">{minutes ? duration(minutes) : "—"}</p>
        <small>
          {tx(
            "Calculated automatically from the total duration of the course lessons, and shown the same in the dashboard and on the website.",
          )}{" "}
          {total.length} {tx("lessons")}
          {total.some((l) => !l.minutes)
            ? " · " +
              total.filter((l) => !l.minutes).length +
              " " +
              tx("lessons have no duration yet")
            : ""}
        </small>
        {units.length > 0 && (
          <ul className="unit-times">
            {units.map((u, i) => (
              <li key={i}>
                <span dir="auto">{u.title}</span>
                <b>
                  {duration(
                    u.lessons.reduce((n, l) => n + (l.minutes || 0), 0),
                  ) || "—"}
                </b>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>,
    // 3. Build the course
    <div className="stack" key="build">
      <section className="build-head row between">
        <div>
          <h3>{tx("Build the course content")}</h3>
          <small>
            {units.length} {tx("units")} · {total.length} {tx("lessons")} ·{" "}
            {duration(minutes) || "0 " + tx("min")}
          </small>
        </div>
        <div className="row">
          {!architect && (
            <button type="button" onClick={() => openArchitect(true)}>
              <Sparkles /> {tx("Build with AI")}
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => openUnit("new")}
          >
            <Plus /> {tx("Add a new unit")}
          </button>
        </div>
      </section>
      {total.length < 1 && (
        <p className="notice warn">
          {tx("Add at least one lesson to publish the course.")}
        </p>
      )}
      {architect && (
        <Architect
          info={info}
          close={() => openArchitect(false)}
          saveBanks={async (banks) => {
            for (const b of banks)
              if (
                !(await send({
                  action: "saveBank",
                  title: b.title,
                  program: info.program,
                  level: info.level,
                  items: b.items,
                }))
              )
                return false;
            return true;
          }}
          onApply={(added) => {
            set([
              ...units.filter((u) => u.title || u.lessons.length),
              ...added,
            ]);
            openArchitect(false);
          }}
        />
      )}
      {!units.length && !architect && (
        <div className="empty-state big">
          <ListTree />
          <h3>{tx("Start building your course content")}</h3>
          <p>
            {tx(
              "Organise the course into units, then add lessons of any type to each unit.",
            )}
          </p>
          <button
            type="button"
            className="primary"
            onClick={() => openUnit("new")}
          >
            <Plus /> {tx("Add the first unit")}
          </button>
        </div>
      )}
      {units.map((u, i) => (
        <section
          key={i}
          className={
            "unit-card" +
            (u.hidden ? " muted" : "") +
            (dragging?.unit === i && dragging.lesson == null ? " dragging" : "")
          }
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            dropOn(i);
          }}
        >
          <header className="row between">
            <div className="row">
              <span
                className="grip"
                draggable
                onDragStart={() => drag({ unit: i })}
                onDragEnd={() => drag(null)}
                title={tx("Drag to reorder")}
              >
                <GripVertical />
              </span>
              <div>
                <b dir="auto">
                  {i + 1}. {u.title || tx("New unit")}
                </b>
                {u.body && (
                  <small dir="auto" className="unit-desc">
                    {u.body}
                  </small>
                )}
              </div>
            </div>
            <div className="row">
              <span className="tag">
                {u.lessons.length} {tx("lessons")}
              </span>
              {u.hidden && <span className="tag Draft">{tx("Hidden")}</span>}
              <details className="menu">
                <summary className="icon" title={tx("More")}>
                  <EllipsisVertical />
                </summary>
                <div
                  className="menu-backdrop"
                  onClick={(e) =>
                    (
                      e.currentTarget.parentElement as HTMLDetailsElement
                    ).removeAttribute("open")
                  }
                />
                <div
                  className="menu-list"
                  onClick={(e) =>
                    (
                      e.currentTarget.parentElement as HTMLDetailsElement
                    ).removeAttribute("open")
                  }
                >
                  <button type="button" onClick={() => openUnit(i)}>
                    <Pencil /> {tx("Edit unit")}
                  </button>
                  <button type="button" onClick={() => openPicker(i)}>
                    <Plus /> {tx("Add lesson")}
                  </button>
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => set(move(units, i, i - 1))}
                  >
                    {tx("Move up")}
                  </button>
                  <button
                    type="button"
                    disabled={i === units.length - 1}
                    onClick={() => set(move(units, i, i + 1))}
                  >
                    {tx("Move down")}
                  </button>
                  <button
                    type="button"
                    onClick={() => change(i, { hidden: !u.hidden })}
                  >
                    <Eye />{" "}
                    {u.hidden
                      ? tx("Show to learners")
                      : tx("Hide from learners")}
                  </button>
                  {!u.lessons.some((l) => l.id) && (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        if (
                          !u.lessons.length ||
                          confirm(tx("Delete this unit and its new lessons?"))
                        )
                          set(units.filter((_, k) => k !== i));
                      }}
                    >
                      <Trash2 /> {tx("Delete unit")}
                    </button>
                  )}
                </div>
              </details>
            </div>
          </header>
          {!u.lessons.length ? (
            <div className="empty-mini">
              <p>{tx("No lessons in this unit")}</p>
              <button
                type="button"
                className="primary"
                onClick={() => openPicker(i)}
              >
                <Plus /> {tx("Add the first lesson")}
              </button>
            </div>
          ) : (
            <ol className="lesson-list">
              {u.lessons.map((l, j) => {
                const lt = typeOf(l.mode);
                return (
                  <li
                    key={j}
                    className={
                      dragging?.unit === i && dragging.lesson === j
                        ? "dragging"
                        : ""
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      dropOn(i, j);
                    }}
                  >
                    <span
                      className="grip"
                      draggable
                      onDragStart={() => drag({ unit: i, lesson: j })}
                      onDragEnd={() => drag(null)}
                    >
                      <GripVertical />
                    </span>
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
                      <b dir="auto">{l.title || tx("New lesson")}</b>
                      <small>
                        {tx(lt.label)}
                        {l.minutes ? " · " + duration(l.minutes) : ""}
                        {l.preview ? " · " + tx("Free preview") : ""}
                        {l.status === "Draft" ? " · " + tx("Hidden") : ""}
                        {l.required ? " · " + tx("Required") : ""}
                      </small>
                    </button>
                    <button
                      type="button"
                      className="icon"
                      title={tx("Preview lesson")}
                      aria-label={tx("Preview lesson")}
                      onClick={() => showLesson(l)}
                    >
                      <Eye />
                    </button>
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
                      title={tx("Duplicate lesson")}
                      onClick={() =>
                        change(i, {
                          lessons: [
                            ...u.lessons,
                            {
                              ...l,
                              id: undefined,
                              updated: undefined,
                              file: undefined,
                              attachments: [],
                              thumb: undefined,
                              title: l.title + " (copy)",
                              status: "Draft",
                            },
                          ],
                        })
                      }
                    >
                      <Copy />
                    </button>
                    {!l.id && (
                      <button
                        type="button"
                        className="icon"
                        title={tx("Remove new lesson")}
                        onClick={() =>
                          change(i, {
                            lessons: u.lessons.filter((_, k) => k !== j),
                          })
                        }
                      >
                        <Trash2 />
                      </button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {u.lessons.length > 0 && (
            <button
              type="button"
              className="plain add-lesson"
              onClick={() => openPicker(i)}
            >
              <Plus /> {tx("Add lesson")}
            </button>
          )}
        </section>
      ))}
      {units.length > 0 && (
        <div className="row">
          <button type="button" onClick={() => toggle(true)}>
            <Eye /> {tx("Preview curriculum")}
          </button>
        </div>
      )}
    </div>,
    // 4. Media
    <div className="stack" key="media">
      <section className="form-card stack">
        <div className="row between">
          <h3>
            <ImageIcon /> {tx("Course image")}
          </h3>
          <span className={"badge" + (info.cover ? " good" : " need")}>
            {tx("Required")}
          </span>
        </div>
        <small className="section-note">
          {tx(
            "An attractive image shown in course lists and search results. 1280×720 pixels works best.",
          )}
        </small>
        <div className={"cover-stage" + (info.cover ? " has" : "")}>
          {info.cover ? (
            <>
              <img src={"/api/files/" + info.cover} alt="" />
              <button
                type="button"
                className="icon remove"
                title={tx("Remove image")}
                onClick={() => put({ cover: "" })}
              >
                <X />
              </button>
            </>
          ) : (
            <span>
              <ImageIcon />
              {tx("No image yet")}
            </span>
          )}
        </div>
        <div className="row cover-actions">
          <button
            type="button"
            className="primary"
            onClick={() => openLibrary(true)}
          >
            <FolderOpen /> {tx("Choose from the library")}
          </button>
          <label className="button">
            <Upload />{" "}
            {uploading === "cover" ? tx("Uploading…") : tx("Upload new")}
            <input
              type="file"
              hidden
              accept="image/jpeg,image/webp,image/png"
              onChange={(e) => {
                const chosen = e.target.files?.[0];
                if (chosen) upload(chosen, (cover) => put({ cover }), "cover");
                e.target.value = "";
              }}
            />
          </label>
          {info.cover && (
            <button
              type="button"
              className="icon"
              title={tx("Remove image")}
              onClick={() => put({ cover: "" })}
            >
              <X />
            </button>
          )}
        </div>
        <small>
          <Info className="inline" />{" "}
          {tx(
            "Recommended size: 1280×720 pixels. PNG, JPG or WEBP (up to 4 MB).",
          )}
        </small>
      </section>
      <section className="form-card stack">
        <div className="row between">
          <h3>
            <Video /> {tx("Preview video")}
          </h3>
          <span className="badge">{tx("Optional but recommended")}</span>
        </div>
        <small className="section-note">
          {tx(
            "A short 1–3 minute introduction that shows the course content and attracts learners.",
          )}
        </small>
        <div className="columns">
          {field(
            "Video source",
            <select
              value={videoSource}
              onChange={(e) => setVideoSource(e.target.value)}
            >
              <option value="">{tx("Choose the source…")}</option>
              <option value="youtube">YouTube</option>
              <option value="vimeo">Vimeo</option>
              <option value="muse">muse.ai</option>
              <option value="link">{tx("Direct link")}</option>
            </select>,
          )}
          {(videoSource || info.video) &&
            field(
              "Video link",
              <input
                dir="ltr"
                type="url"
                placeholder={
                  videoSource === "vimeo"
                    ? "https://vimeo.com/…"
                    : videoSource === "muse"
                      ? "https://muse.ai/v/…"
                      : videoSource === "link"
                        ? "https://…/video.mp4"
                        : "https://youtube.com/watch?v=…"
                }
                value={info.video}
                onChange={(e) => put({ video: e.target.value })}
              />,
            )}
        </div>
        {embedUrl(info.video) && (
          <div className="embed-preview">
            <iframe
              src={embedUrl(info.video)}
              title={tx("Preview video")}
              allow="fullscreen; encrypted-media"
              sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
            />
          </div>
        )}
      </section>
      <div className="tip-cards two">
        <section className="tip-card warm">
          <h4>
            <ImageIcon /> {tx("Tips for a great image")}
          </h4>
          <ul>
            <li>{tx("Use a high-quality image (1280×720 pixels)")}</li>
            <li>{tx("Make sure any text in the image is clear")}</li>
            <li>{tx("Use attractive colours that reflect the course")}</li>
            <li>{tx("Avoid a lot of text in the image")}</li>
          </ul>
        </section>
        <section className="tip-card teal">
          <h4>
            <Video /> {tx("Tips for the preview video")}
          </h4>
          <ul>
            <li>{tx("Keep it short (1–3 minutes)")}</li>
            <li>{tx("Introduce yourself and the course clearly")}</li>
            <li>{tx("Show a sample of the actual content")}</li>
            <li>{tx("Use good sound and picture quality")}</li>
          </ul>
        </section>
      </div>
    </div>,
    // 5. Pricing
    <div className="stack" key="price">
      <section className="form-card stack">
        <h3>
          <DollarSign /> {tx("Course pricing")}
        </h3>
        <small className="section-note">
          {tx("Choose the right pricing for your course")}
        </small>
        <div className="price-switch">
          <button
            type="button"
            className={info.paid ? "on" : ""}
            onClick={() => put({ paid: true })}
          >
            <CreditCard /> {tx("Paid course")}
          </button>
          <button
            type="button"
            className={!info.paid ? "on free" : ""}
            onClick={() => put({ paid: false })}
          >
            <Gift /> {tx("Free course")}
          </button>
        </div>
        {info.paid && (
          <div className="columns three">
            <label>
              <span>
                <DollarSign className="inline" /> {tx("Pricing currency")}
              </span>
              <span className="row tight">
                <b className="unit">{symbol(info.currency)}</b>
                <select
                  value={info.currency}
                  onChange={(e) => put({ currency: e.target.value })}
                >
                  {currencies.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </span>
            </label>
            <label>
              <span>
                {tx("Original price")} <em className="req">*</em>
              </span>
              <span className="row tight">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={info.amount}
                  onChange={(e) => put({ amount: e.target.value })}
                />
                <b className="unit">{info.currency}</b>
              </span>
              <small>{tx("Must be more than zero")}</small>
            </label>
            <label>
              <span>
                <Percent className="inline" /> {tx("Sale price")}{" "}
                {tx("(optional)")}
              </span>
              <span className="row tight">
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={info.salePrice}
                  onChange={(e) => put({ salePrice: e.target.value })}
                />
                <b className="unit">{info.currency}</b>
              </span>
              <small>{tx("Must be lower than the original price")}</small>
            </label>
            {info.salePrice &&
              field(
                "Sale starts",
                <input
                  type="datetime-local"
                  value={info.saleStart}
                  onChange={(e) => put({ saleStart: e.target.value })}
                />,
              )}
            {info.salePrice &&
              field(
                "Sale ends",
                <input
                  type="datetime-local"
                  value={info.saleEnd}
                  onChange={(e) => put({ saleEnd: e.target.value })}
                />,
              )}
          </div>
        )}
        <div className="price-preview">
          <b>{tx("The price will show as:")}</b>
          <div className="row">
            {!info.paid || !Number(info.amount) ? (
              <span className="now free">{tx("Free")}</span>
            ) : info.salePrice &&
              Number(info.salePrice) < Number(info.amount) ? (
              <>
                <span className="now">
                  {symbol(info.currency)} {Number(info.salePrice)}
                </span>
                <s>
                  {symbol(info.currency)} {Number(info.amount)}
                </s>
                <span className="off">
                  −
                  {Math.round(
                    (1 - Number(info.salePrice) / Number(info.amount)) * 100,
                  )}
                  %
                </span>
              </>
            ) : (
              <span className="now">
                {symbol(info.currency)} {Number(info.amount)}
              </span>
            )}
          </div>
        </div>
      </section>
      <section className="form-card stack">
        <h3>{tx("Pricing tips")}</h3>
        <div className="tip-cards three">
          {(
            [
              [
                TrendingUp,
                "Start with a competitive price",
                "For a first course, a lower starting price attracts the first learners and builds reviews.",
              ],
              [
                Target,
                "Watch the competition",
                "Look at prices of similar courses and choose one that reflects the quality of your content.",
              ],
              [
                Percent,
                "Use discounts wisely",
                "Time-limited discounts create urgency and increase sales.",
              ],
            ] as const
          ).map(([Icon, title, body]) => (
            <section className="tip-card" key={title}>
              <i>
                <Icon />
              </i>
              <h4>{tx(title)}</h4>
              <p>{tx(body)}</p>
            </section>
          ))}
        </div>
      </section>
    </div>,
    // 6. Settings
    <div className="stack" key="settings">
      <section className="form-card stack">
        <h3>{tx("Instructor and delivery")}</h3>
        <div className="columns">
          {admin &&
            field(
              "Instructor",
              <select
                value={info.teacher}
                onChange={(e) => put({ teacher: e.target.value })}
              >
                <option value="">{tx("Select instructor")}</option>
                {active
                  .filter((u) => u.role === "teacher")
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>,
              "Required before publishing",
              false,
              true,
            )}
          {field(
            "Delivery",
            <select
              value={info.mode}
              onChange={(e) => put({ mode: e.target.value })}
            >
              {["In person", "Self-paced", "Hybrid"].map((x) => (
                <option key={x} value={x}>
                  {tx(x)}
                </option>
              ))}
            </select>,
          )}
          {field(
            "Arabic title",
            <input
              dir="rtl"
              maxLength={160}
              value={info.titleAr}
              onChange={(e) => put({ titleAr: e.target.value })}
            />,
            "Optional",
          )}
        </div>
      </section>
      <section className="form-card stack">
        <h3>{tx("Learner features")}</h3>
        <div className="toggle-grid">
          {(
            [
              [
                "certificate",
                "Certificate of completion",
                "Issued when the learner completes the course",
                Award,
              ],
              [
                "discussions",
                "Discussions",
                "Learners ask questions and discuss lessons",
                MessagesSquare,
              ],
              [
                "reviews",
                "Ratings and reviews",
                "Learners rate the course after studying",
                Star,
              ],
              [
                "drip",
                "Content scheduling",
                "Release content gradually by each lesson's availability",
                CalendarClock,
              ],
              [
                "blog",
                "Instructor blog",
                "Articles from the instructor on the course page",
                PenLine,
              ],
            ] as const
          ).map(([k, label, note, Icon]) => (
            <label key={k} className="toggle-card">
              <Icon />
              <span>
                <b>{tx(label)}</b>
                <small>{tx(note)}</small>
              </span>
              <input
                type="checkbox"
                className="switch"
                checked={info[k]}
                onChange={(e) => put({ [k]: e.target.checked })}
              />
            </label>
          ))}
        </div>
      </section>
      <section className="form-card stack">
        <h3>{tx("Content protection")}</h3>
        <div className="toggle-grid">
          <label className="toggle-card">
            <Droplets />
            <span>
              <b>{tx("Watermark")}</b>
              <small>
                {tx(
                  "Shows the learner's name over videos and files · being prepared",
                )}
              </small>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={info.watermark}
              onChange={(e) => put({ watermark: e.target.checked })}
            />
          </label>
          <label className="toggle-card">
            <Lock />
            <span>
              <b>{tx("Prevent downloads")}</b>
              <small>
                {tx(
                  "Hides download buttons and the right-click menu in lessons",
                )}
              </small>
            </span>
            <input
              type="checkbox"
              className="switch"
              checked={info.noDownload}
              onChange={(e) => put({ noDownload: e.target.checked })}
            />
          </label>
        </div>
      </section>
      <section className="form-card stack">
        <h3>
          <SearchIcon /> {tx("Search engine optimisation (SEO)")}
        </h3>
        {field(
          "Search title",
          <input
            dir="auto"
            maxLength={200}
            value={info.seoTitle}
            placeholder={info.title}
            onChange={(e) => put({ seoTitle: e.target.value })}
          />,
          (info.seoTitle || info.title).length +
            "/60 · " +
            tx("Leave empty to use the course title"),
        )}
        {field(
          "Search description",
          <textarea
            dir="auto"
            rows={3}
            maxLength={500}
            value={info.seoDescription}
            placeholder={info.summary}
            onChange={(e) => put({ seoDescription: e.target.value })}
          />,
          (info.seoDescription || info.summary).length + "/160",
        )}
        {field(
          "Keywords",
          <input
            dir="auto"
            maxLength={300}
            value={info.keywords}
            onChange={(e) => put({ keywords: e.target.value })}
          />,
          "Separated by commas",
        )}
        <div className="serp">
          <small>{tx("Search results preview")}</small>
          <small dir="ltr">uma-academy.example › courses</small>
          <b dir="auto">
            {(info.seoTitle || info.title || tx("Course title")).slice(0, 60)}
          </b>
          <p dir="auto">
            {(info.seoDescription || info.summary).slice(0, 160)}
          </p>
        </div>
        <Suggest
          task="seo"
          info={info}
          render={(r) => (
            <>
              <b dir="auto">{r.title}</b>
              <p dir="auto">{r.description}</p>
              <small dir="auto">{r.keywords}</small>
            </>
          )}
          apply={(r) =>
            put({
              seoTitle: r.title,
              seoDescription: r.description,
              keywords: r.keywords,
            })
          }
        />
      </section>
    </div>,
    // 7. Review and publish
    <div className="stack" key="review">
      <section className="form-card stack">
        <h3>
          <ClipboardCheck /> {tx("Checklist")}
        </h3>
        <div className="check-board">
          <div className={"check-ring" + (ready.ready ? " done" : "")}>
            <div className="ring" style={{ ["--p" as any]: ready.percent }}>
              <b>{ready.percent}%</b>
            </div>
            <b>
              {ready.ready ? (
                <>
                  <CircleCheck /> {tx("Ready to publish")}
                </>
              ) : (
                tx("Complete the required items")
              )}
            </b>
          </div>
          <div className="check-grid">
            {ready.items.map(([label, ok, needed, at]) => (
              <button
                type="button"
                key={label}
                className={ok ? "ok" : needed ? "" : "optional"}
                onClick={() => go(at)}
              >
                {ok ? <CircleCheck /> : <CircleX />} <span>{tx(label)}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="form-card stack">
        <h3>
          <FileText /> {tx("Course summary")}
        </h3>
        <div className="review-grid">
          <div className="stack">
            {[
              ["Title", info.title || "—"],
              [
                "Category",
                tx(info.program) +
                  (info.subcategory ? " › " + info.subcategory : ""),
              ],
              ["Level", tx(info.level)],
              ["Course language", tx(info.language)],
              [
                "Instructor",
                users.find((u) => u.id === info.teacher)?.name || "—",
              ],
              [
                "Pricing",
                info.paid && Number(info.amount)
                  ? symbol(info.currency) + " " + Number(info.amount)
                  : tx("Free"),
              ],
              [
                "Content",
                units.length +
                  " " +
                  tx("units ·") +
                  " " +
                  total.length +
                  " " +
                  tx("lessons") +
                  (minutes ? " · " + duration(minutes) : ""),
              ],
              [
                "Learning points",
                String(info.outcomes.filter((x) => x.trim()).length),
              ],
            ].map(([k, v]) => (
              <div className="pair-row" key={k}>
                <small>{tx(k)}</small>
                <b dir="auto">{v}</b>
              </div>
            ))}
            <div className="pair-row">
              <small>{tx("Features")}</small>
              <span className="row tags">
                {info.certificate && (
                  <span className="pill green">{tx("Certificate")}</span>
                )}
                {info.discussions && (
                  <span className="pill teal">{tx("Discussions")}</span>
                )}
                {info.reviews && (
                  <span className="pill Draft">{tx("Reviews")}</span>
                )}
                {info.blog && (
                  <span className="pill">{tx("Instructor blog")}</span>
                )}
              </span>
            </div>
          </div>
          <div className="stack">
            <CourseCard
              course={
                {
                  id: c?.id || "preview",
                  kind: "course",
                  title: info.title || tx("Course title"),
                  titleAr: info.titleAr,
                  summary: info.summary,
                  status: c?.status || "Draft",
                  program: info.program,
                  level: info.level,
                  file: info.cover,
                  amount: info.paid ? Number(info.amount) || 0 : 0,
                  salePrice:
                    info.paid && info.salePrice
                      ? Number(info.salePrice)
                      : undefined,
                  currency: info.currency,
                  updated: c?.updated || new Date().toISOString(),
                } as Row
              }
              lessons={total.length}
              units={units.length}
              students={roster.length}
            />
            <small className="center">{tx("Course card preview")}</small>
          </div>
        </div>
        <div className="columns">
          <div>
            <h4>
              <CircleCheck className="inline" />{" "}
              {tx("What the learner will learn")}
            </h4>
            <ul className="ticks-list" dir="auto">
              {info.outcomes
                .filter((x) => x.trim())
                .map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
            </ul>
          </div>
          <div>
            <h4>
              <Info className="inline" /> {tx("Requirements")}
            </h4>
            <ul className="ticks-list need" dir="auto">
              {info.requirements
                .filter((x) => x.trim())
                .map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
            </ul>
          </div>
        </div>
      </section>
      {ready.ready && (
        <section className="form-card ready-banner">
          <h3>{tx("Your course is ready to publish!")} 🎉</h3>
        </section>
      )}
      <p className={ready.ready ? "notice good" : "notice"}>
        {ready.ready
          ? tx("Everything required is complete. You can publish the course.")
          : tx(
              "Complete the required items in the checklist before publishing.",
            )}
      </p>
      {admin && c && (
        <section className="box stack">
          <h3>{t("Course roster")}</h3>
          {roster.length ? (
            roster.map((r) => (
              <div className="row between" key={r.id}>
                <span dir="auto">{studentName(r.student)}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Withdraw " +
                          studentName(r.student) +
                          " from this course?",
                      )
                    )
                      send({ action: "status", id: r.id, status: "Withdrawn" });
                  }}
                >
                  {t("Withdraw")}
                </button>
              </div>
            ))
          ) : (
            <small>{t("No students enrolled yet.")}</small>
          )}
          {published && (
            <fieldset className="stack roster-pick">
              <legend>{t("Add students to this course")}</legend>
              {active
                .filter(
                  (u) =>
                    u.role === "student" &&
                    !roster.some((r) => r.student === u.id),
                )
                .map((u) => (
                  <label key={u.id}>
                    <input
                      style={{ width: "auto" }}
                      type="checkbox"
                      checked={picked.includes(u.id)}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...picked, u.id]
                            : picked.filter((x) => x !== u.id),
                        )
                      }
                    />{" "}
                    {u.name} · {u.email}
                  </label>
                ))}
              <button
                type="button"
                disabled={busy || !picked.length}
                onClick={async () => {
                  await send({
                    action: "enrollMany",
                    course: c.id,
                    students: picked,
                  });
                  pick([]);
                }}
              >
                {t("Enroll selected")} ({picked.length})
              </button>
            </fieldset>
          )}
        </section>
      )}
      {admin && (
        <label>
          {tx("Enroll on publication")}
          <select value={student} onChange={(e) => enroll(e.target.value)}>
            <option value="">{tx("No additional enrollment")}</option>
            {active
              .filter(
                (u) =>
                  u.role === "student" &&
                  !roster.some((r) => r.student === u.id),
              )
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        </label>
      )}
    </div>,
  ];
  const finish = published ? "Save changes" : "Publish course";
  const visible = (list: Unit[]) =>
    list.map((u) => ({
      ...u,
      lessons: u.lessons.filter((l) => l.status === "Published"),
    }));
  return (
    <div className="wizard">
      <div className="panel wizard-head">
        <div className="row between">
          <div className="wizard-title">
            <i>
              <BookOpen />
            </i>
            <div>
              <h2>
                {c ? tx("Edit") + ": " : tx("Create a new course")}
                {c && <span dir="auto">{c.title}</span>}
                {c && <span className={"tag " + c.status}>{tx(c.status)}</span>}
              </h2>
              <small>{tx("Interactive course creation wizard")}</small>
            </div>
          </div>
          <div className="row">
            <span className="autosave">
              <Cloud />{" "}
              {savedAt
                ? tx("Saved on this device") + " · " + savedAt
                : tx("Autosave on")}
            </span>
            <button type="button" onClick={cancel}>
              {tx("Back to courses")}
            </button>
          </div>
        </div>
        {restore && (
          <div className="notice row between">
            <span>
              {tx("You have unsaved changes to this course from")}{" "}
              {new Date(restore.at).toLocaleString()}.
            </span>
            <span className="row">
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setInfo({ ...start(c, me, admin), ...restore.info });
                  set(restore.units);
                  offer(null);
                }}
              >
                {tx("Restore")}
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.removeItem(key);
                  offer(null);
                }}
              >
                {tx("Discard")}
              </button>
            </span>
          </div>
        )}
        <ol className="stepper">
          {steps.map(([label, Icon], i) => {
            // A step is complete when its required checklist items are, or,
            // for steps without any, once the author has moved past it.
            const own = ready.items.filter((x) => x[3] === i && x[2]);
            const complete = own.length ? own.every((x) => x[1]) : i < step;
            return (
              <li
                key={label}
                className={
                  i === step ? "current" : complete ? "done complete" : ""
                }
              >
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={i === step ? "step" : undefined}
                >
                  <i>{complete && i !== step ? <Check /> : <Icon />}</i>
                  <span>{tx(label)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="wizard-body">
        <section className="panel stack">
          <h2>
            {(() => {
              const Icon = steps[step][1];
              return <Icon />;
            })()}{" "}
            {tx(steps[step][0])}
          </h2>
          {pages[step]}
          {problem && <p role="alert">{problem}</p>}
          <div className="row between wizard-nav nav-card">
            {step === 0 ? (
              <button type="button" onClick={cancel}>
                {tx("Cancel")}
              </button>
            ) : (
              <button type="button" onClick={() => go(step - 1)}>
                <ChevronLeft /> {tx("Previous")}
              </button>
            )}
            <div className="row">
              {!published && (
                <button
                  type="button"
                  disabled={busy || !info.title.trim()}
                  onClick={() => submit("Draft", { stay: { step } })}
                >
                  <Save /> {tx("Save as draft")}
                </button>
              )}
              {admin && published && (
                <button
                  type="button"
                  disabled={busy || !!student}
                  onClick={() => {
                    if (
                      confirm(
                        tx(
                          "Hide this course from all learners and instructors?",
                        ),
                      )
                    )
                      submit("Draft");
                  }}
                >
                  {tx("Unpublish")}
                </button>
              )}
              {step < steps.length - 1 ? (
                <button
                  type="button"
                  className="primary"
                  onClick={() => go(step + 1)}
                >
                  {step === 0 ? tx("Next step") : tx("Next")} <ChevronRight />
                </button>
              ) : (
                <button
                  type="button"
                  className="primary"
                  disabled={busy || (!published && !ready.ready)}
                  onClick={() => submit("Published")}
                >
                  <Send /> {tx(finish)}
                </button>
              )}
            </div>
          </div>
        </section>
        <aside className="panel stack readiness">
          <h3>
            <CircleCheck /> {tx("Course readiness")}
          </h3>
          <div className="ring" style={{ ["--p" as any]: ready.percent }}>
            <b>{ready.percent}%</b>
          </div>
          <small>
            {ready.ready
              ? tx("Ready to publish")
              : tx("Complete the required items")}
          </small>
          <ul>
            {ready.items.map(([label, ok, needed, at]) => (
              <li key={label} className={ok ? "ok" : ""}>
                <button type="button" className="link" onClick={() => go(at)}>
                  {ok ? <CircleCheck /> : <CircleX />} <span>{tx(label)}</span>
                </button>
                {!ok && <em>{needed ? tx("Required") : tx("Optional")}</em>}
              </li>
            ))}
          </ul>
          <div className="tip">
            <b>
              <Lightbulb /> {tx("Tip")}
            </b>
            <p>{tx(tips[step])}</p>
          </div>
          <div className="stack quick">
            <b>{tx("Quick actions")}</b>
            <button type="button" onClick={() => toggle(true)}>
              <Eye /> {tx("Preview the course")}
            </button>
            <button type="button" onClick={() => go(2)}>
              <ListTree /> {tx("Manage detailed content")}
            </button>
          </div>
        </aside>
      </div>
      {unitWindow !== null && (
        <UnitModal
          unit={unitWindow === "new" ? undefined : units[unitWindow]}
          onClose={() => openUnit(null)}
          onSave={(title, body) => {
            if (unitWindow === "new") {
              set([...units, { title, body, lessons: [] }]);
              openUnit(null);
              openPicker(null);
            } else {
              change(unitWindow, { title, body });
              openUnit(null);
            }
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
            change(picker, {
              lessons: [
                ...units[picker].lessons,
                ...titles.map((title) => ({ ...blankLesson(mode), title })),
              ],
            });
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
            const next = placeLesson(units, drawer.unit, drawer.index, l);
            set(next);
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
            const next = placeLesson(units, drawer.unit, drawer.index, {
              ...l,
              title: l.title.trim(),
            });
            const index = drawer.index ?? next[drawer.unit].lessons.length - 1;
            set(next);
            submit(statusNow, {
              units: next,
              stay: { step, unit: drawer.unit, index },
            });
          }}
        />
      )}
      {previewing && (
        <Modal
          title={tx("Preview") + " · " + (previewing.title || tx("New lesson"))}
          onClose={() => showLesson(null)}
        >
          <div className="lesson-preview">
            <LessonBody l={previewing} />
          </div>
        </Modal>
      )}
      {library && (
        <Modal title={tx("Media library")} onClose={() => openLibrary(false)}>
          {pictures.length ? (
            <div className="library-grid">
              {pictures.map((f) => (
                <button
                  type="button"
                  key={f.id}
                  aria-label={f.title || tx("Picture")}
                  aria-pressed={info.cover === f.id}
                  className={info.cover === f.id ? "selected" : ""}
                  onClick={() => {
                    put({ cover: f.id });
                    openLibrary(false);
                  }}
                >
                  <img src={"/api/files/" + f.id} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          ) : (
            <p className="empty">
              {tx("No pictures uploaded yet. Use Upload new.")}
            </p>
          )}
        </Modal>
      )}
      {category && (
        <Modal
          title={
            category === "main"
              ? tx("Add a main category")
              : tx("Add a sub-category") + " · " + tx(info.program)
          }
          onClose={() => openCategory(null)}
          foot={
            <>
              <button type="button" onClick={() => openCategory(null)}>
                {tx("Cancel")}
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy || !newCategory.trim()}
                onClick={async () => {
                  const name = newCategory.trim();
                  const ok = await send({
                    action: "saveCategory",
                    title: name,
                    parent: category === "sub" ? info.program : "",
                  });
                  if (ok) {
                    put(
                      category === "main"
                        ? { program: name, subcategory: "" }
                        : { subcategory: name },
                    );
                    openCategory(null);
                  }
                }}
              >
                <FolderPlus /> {tx("Add category")}
              </button>
            </>
          }
        >
          <label>
            {tx("Category name")}
            <input
              autoFocus
              dir="auto"
              maxLength={120}
              value={newCategory}
              onChange={(e) => nameCategory(e.target.value)}
            />
          </label>
        </Modal>
      )}
      {preview && (
        <Modal title={tx("Course preview")} onClose={() => toggle(false)}>
          <h3 dir="auto">{info.title || tx("Course title")}</h3>
          <RichView html={info.rich} />
          <ReadUnits units={visible(units)} locked={info.noDownload} />
        </Modal>
      )}
    </div>
  );
}
