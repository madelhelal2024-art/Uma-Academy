"use client";
// Lesson building in pop-ups: the unit window, the lesson-type drawer and a
// lesson drawer per type, with tabs and a readiness check.
import { useMemo, useState } from "react";
import {
  Video,
  FileText,
  ClipboardList,
  Headphones,
  HelpCircle,
  Newspaper,
  Type,
  Download,
  ExternalLink,
  MousePointerClick,
  Presentation,
  Search,
  Zap,
  X,
  UploadCloud,
  Paperclip,
  CircleCheck,
  Circle,
  Trash2,
  Plus,
  Lightbulb,
} from "lucide-react";
import { tx } from "./i18n";
import Needs from "./Needs";
import RichText from "./RichText";
import { embedUrl, linkFromEmbed } from "../lib/embed";
import type { Row } from "../lib/domain";
import type { BankItem } from "../lib/bank";
import { quizPayload } from "./bankTools";

export type Lesson = {
  id?: string;
  updated?: string;
  title: string;
  status: string;
  mode?: string;
  body?: string;
  rich?: string;
  summary?: string;
  url?: string;
  // Documents shown right under the first frame (its audio).
  frames?: { url: string; audio?: boolean }[];
  file?: string;
  minutes?: number;
  required?: boolean;
  start?: string;
  provider?: string;
  thumb?: string;
  preview?: boolean;
  release?: string;
  opens?: string;
  days?: number;
  attachments?: string[];
  locked?: boolean;
};
export type Unit = {
  title: string;
  body?: string;
  hidden?: boolean;
  lessons: Lesson[];
};

export const lessonTypes = [
  {
    mode: "Video",
    label: "Video",
    note: "A video lesson from YouTube, Vimeo or a direct link",
    icon: Video,
    source: "Video source",
  },
  {
    mode: "PDF",
    label: "PDF file",
    note: "A PDF document learners read inside the lesson",
    icon: FileText,
    source: "PDF file",
  },
  {
    mode: "In class",
    label: "In the classroom",
    note: "A lesson the teacher gives in the classroom",
    icon: Presentation,
    source: "Date of the class",
  },
  {
    mode: "Assignment",
    label: "Assignment",
    note: "A task learners submit for marking",
    icon: ClipboardList,
    source: "Assignment details",
  },
  {
    mode: "Audio",
    label: "Audio",
    note: "A listening lesson, dictation or recitation",
    icon: Headphones,
    source: "Audio file",
  },
  {
    mode: "Quiz",
    label: "Quiz",
    note: "Questions chosen from the question bank",
    icon: HelpCircle,
    source: "Quiz questions",
  },
  {
    mode: "Article",
    label: "Article",
    note: "A long reading with headings, images and tables",
    icon: Newspaper,
    source: "Lesson content",
  },
  {
    mode: "Text",
    label: "Text",
    note: "A short written explanation",
    icon: Type,
    source: "Lesson content",
  },
  {
    mode: "File",
    label: "Downloadable file",
    note: "A worksheet or file learners download",
    icon: Download,
    source: "File to download",
  },
  {
    mode: "Link",
    label: "External link",
    note: "A page on another website",
    icon: ExternalLink,
    source: "Link address",
  },
  {
    mode: "Interactive",
    label: "Interactive content",
    note: "H5P, Wordwall, Genially or an HTML activity",
    icon: MousePointerClick,
    source: "Interactive content",
  },
  {
    mode: "Presentation",
    label: "Presentation",
    note: "Slides as a PDF, Google Slides or Canva link",
    icon: Presentation,
    source: "Presentation file",
  },
] as const;
const popular = ["Video", "PDF", "Quiz", "Article"];
export const typeOf = (mode?: string) =>
  lessonTypes.find(
    (t) => t.mode === (mode === "HTML" ? "Interactive" : mode),
  ) || lessonTypes[7];

export function blankLesson(mode: string): Lesson {
  return {
    title: "",
    mode,
    status: "Published",
    minutes: 0,
    release: "now",
    provider:
      mode === "Video" ? "youtube" : undefined,
    attachments: [],
  };
}
// Minutes from "45", "1:30" or "1:30:00".
export function minutesFrom(v: string) {
  const parts = v
    .trim()
    .split(":")
    .map((x) => Number(x));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return NaN;
  if (parts.length === 1) return Math.round(parts[0]);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3)
    return parts[0] * 60 + parts[1] + (parts[2] >= 30 ? 1 : 0);
  return NaN;
}
export const duration = (m?: number) =>
  !m
    ? ""
    : m < 60
      ? m + " " + tx("min")
      : Math.floor(m / 60) +
        ":" +
        String(m % 60).padStart(2, "0") +
        " " +
        tx("h");

function hasSource(l: Lesson, linked: number) {
  switch (l.mode) {
    case "Text":
    case "Article":
      return !!(l.rich || l.body || "").trim();
    case "In class":
      return !!l.start;
    case "Quiz":
    case "Assignment":
      return linked > 0;
    case "Link":
      return !!l.url;
    default:
      return !!l.url || !!l.file;
  }
}
const plain = (html?: string) =>
  (html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export function lessonReadiness(l: Lesson, linked = 0) {
  const t = typeOf(l.mode);
  const items: [string, boolean, boolean][] = [
    ["A clear lesson title", l.title.trim().length >= 5, true],
    [t.source, hasSource(l, linked), true],
    [
      "A description of what the learner will learn",
      plain(l.summary).length >= 20,
      true,
    ],
    ["Lesson duration", (l.minutes || 0) > 0, true],
    ["Free preview of the lesson", !!l.preview, false],
    ["Lesson thumbnail", !!l.thumb, false],
  ];
  return {
    items,
    percent: Math.round(
      (items.filter((x) => x[1]).length / items.length) * 100,
    ),
  };
}

// ——— Shared pop-up frames ———
export function Modal({
  title,
  onClose,
  children,
  foot,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  foot?: React.ReactNode;
}) {
  return (
    <div
      className="pop-shade"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="pop" role="dialog" aria-modal="true" aria-label={title}>
        <header className="row between">
          <h3>{title}</h3>
          <button
            type="button"
            className="icon"
            title={tx("Close")}
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <div className="pop-body stack">{children}</div>
        {foot && <footer className="row">{foot}</footer>}
      </div>
    </div>
  );
}
export function Drawer({
  title,
  sub,
  onClose,
  children,
  foot,
  wide,
}: {
  title: React.ReactNode;
  sub?: string;
  onClose: () => void;
  children: React.ReactNode;
  foot?: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="pop-shade side"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside
        className={"drawer" + (wide ? " wide" : "")}
        role="dialog"
        aria-modal="true"
      >
        <header className="row between">
          <div>
            <h3>{title}</h3>
            {sub && <small>{sub}</small>}
          </div>
          <button
            type="button"
            className="icon"
            title={tx("Close")}
            onClick={onClose}
          >
            <X />
          </button>
        </header>
        <div className="drawer-body stack">{children}</div>
        {foot && <footer className="row">{foot}</footer>}
      </aside>
    </div>
  );
}

// ——— Unit window ———
export function UnitModal({
  unit,
  onSave,
  onClose,
}: {
  unit?: Unit;
  onSave: (title: string, body: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(unit?.title || "");
  const [body, setBody] = useState(unit?.body || "");
  return (
    <Modal
      title={unit ? tx("Edit unit") : tx("Add a new unit")}
      onClose={onClose}
      foot={
        <>
          <button type="button" onClick={onClose}>
            {tx("Cancel")}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!title.trim()}
            onClick={() => onSave(title.trim(), body.trim())}
          >
            {unit ? tx("Save unit") : tx("Add unit")}
          </button>
        </>
      }
    >
      <label>
        {tx("Unit title")} <em className="req">*</em>
        <input
          autoFocus
          dir="auto"
          maxLength={160}
          value={title}
          placeholder={tx("e.g. Introduction and course basics")}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && title.trim())
              onSave(title.trim(), body.trim());
          }}
        />
      </label>
      <label>
        {tx("Unit description")} {tx("(optional)")}
        <textarea
          dir="auto"
          rows={3}
          maxLength={2000}
          value={body}
          placeholder={tx("A short description of what this unit covers")}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
    </Modal>
  );
}

// ——— Lesson type drawer ———
export function TypePicker({
  unitTitle,
  onPick,
  onQuick,
  onClose,
}: {
  unitTitle: string;
  onPick: (mode: string) => void;
  onQuick: (mode: string, titles: string[]) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [quick, setQuick] = useState(false);
  const [quickMode, setQuickMode] = useState("Text");
  const [lines, setLines] = useState("");
  const shown = lessonTypes.filter(
    (t) =>
      !q.trim() ||
      (tx(t.label) + " " + tx(t.note) + " " + t.label)
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const card = (t: (typeof lessonTypes)[number]) => (
    <button
      type="button"
      key={t.mode}
      className="type-card"
      onClick={() => onPick(t.mode)}
    >
      <i className={"type-ico t-" + t.mode.toLowerCase()}>
        <t.icon />
      </i>
      <span>
        <b>{tx(t.label)}</b>
        <small>{tx(t.note)}</small>
      </span>
    </button>
  );
  const titles = lines
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  return (
    <Drawer
      title={tx("Lesson studio – what do you want to add?")}
      sub={unitTitle}
      onClose={onClose}
    >
      <div className="search-box">
        <Search />
        <input
          autoFocus
          placeholder={tx("Search lesson types…")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {!q.trim() && (
        <>
          <h4>{tx("Most used")}</h4>
          <div className="type-grid two">
            {lessonTypes.filter((t) => popular.includes(t.mode)).map(card)}
          </div>
          <h4>{tx("All lesson types")}</h4>
        </>
      )}
      <div className="type-grid">{shown.map(card)}</div>
      {!shown.length && (
        <p className="empty">{tx("No lesson type matches your search.")}</p>
      )}
      <section className="quick-add">
        <button
          type="button"
          className="plain"
          onClick={() => setQuick(!quick)}
        >
          <Zap /> {tx("Quick add for several lessons")}
        </button>
        {quick && (
          <div className="stack">
            <small>
              {tx(
                "Write one lesson title per line. You can complete each lesson later.",
              )}
            </small>
            <label>
              {tx("Lesson type")}
              <select
                value={quickMode}
                onChange={(e) => setQuickMode(e.target.value)}
              >
                {lessonTypes.map((t) => (
                  <option key={t.mode} value={t.mode}>
                    {tx(t.label)}
                  </option>
                ))}
              </select>
            </label>
            <textarea
              dir="auto"
              rows={5}
              value={lines}
              placeholder={tx(
                "Lesson 1: The alphabet\nLesson 2: Short vowels\nLesson 3: Long vowels",
              )}
              onChange={(e) => setLines(e.target.value)}
            />
            <button
              type="button"
              className="primary"
              disabled={!titles.length || titles.length > 50}
              onClick={() =>
                onQuick(
                  quickMode,
                  titles.map((x) => x.slice(0, 160)),
                )
              }
            >
              <Plus /> {tx("Add")} {titles.length || ""} {tx("lessons")}
            </button>
            {titles.length > 50 && (
              <small role="alert">
                {tx("Add up to 50 lessons at a time.")}
              </small>
            )}
          </div>
        )}
      </section>
    </Drawer>
  );
}

// ——— Lesson drawer ———
type DrawerProps = {
  lesson: Lesson;
  course?: Row | null;
  rows: Row[];
  busy: boolean;
  uploading: string;
  upload: (file: File, done: (id: string) => void, tag: string) => void;
  send: (p: any) => Promise<unknown>;
  onSave: (l: Lesson, again: boolean) => void;
  onSaveNow: (l: Lesson) => void;
  onClose: () => void;
};
const tabs = ["Basics", "Content", "Attachments", "Availability"] as const;
const localDate = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
export function LessonDrawer(props: DrawerProps) {
  const { course, rows, busy, uploading, upload, onClose } = props;
  const [l, setL] = useState<Lesson>(props.lesson);
  const [tab, setTab] = useState<string>(
    props.lesson.id && ["Quiz", "Assignment"].includes(props.lesson.mode || "")
      ? "Questions"
      : "Basics",
  );
  const [time, setTime] = useState(l.minutes ? String(l.minutes) : "");
  const [problem, setProblem] = useState("");
  const t = typeOf(l.mode);
  const edit = (patch: Partial<Lesson>) => setL((v) => ({ ...v, ...patch }));
  const linked = rows.filter(
    (r) =>
      l.id && r.ref === l.id && (r.kind === "quiz" || r.kind === "assignment"),
  );
  const ready = lessonReadiness(l, linked.length);
  const extra =
    l.mode === "Quiz"
      ? "Questions"
      : l.mode === "Assignment"
        ? "Assignment"
        : "";
  const allTabs = extra
    ? [...tabs.slice(0, 1), extra, ...tabs.slice(1)]
    : [...tabs];
  function save(again: boolean) {
    if (!l.title.trim()) {
      setTab("Basics");
      setProblem(tx("Write the lesson title."));
      return;
    }
    if (l.mode === "Link" && !l.url) {
      setTab("Basics");
      setProblem(tx("Add the link address."));
      return;
    }
    props.onSave({ ...l, title: l.title.trim() }, again);
  }
  const drop = (
    accept: string,
    tag: string,
    done: (id: string) => void,
    label: string,
    current?: string,
  ) => (
    <label
      className={"drop" + (current ? " has" : "")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f) upload(f, done, tag);
      }}
    >
      <UploadCloud />
      <b>
        {uploading === tag
          ? tx("Uploading…")
          : current
            ? tx("File attached – drop another to replace it")
            : tx(label)}
      </b>
      <small>{tx("Drag the file here or click to choose · up to 4 MB")}</small>
      <input
        type="file"
        hidden
        accept={accept}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f, done, tag);
          e.target.value = "";
        }}
      />
    </label>
  );
  const linkInput = (label: string, placeholder: string, required = false) => (
    <label>
      {tx(label)} {required && <em className="req">*</em>}
      <input
        dir="ltr"
        type="url"
        placeholder={placeholder}
        value={l.url || ""}
        onChange={(e) => edit({ url: e.target.value.trim() })}
      />
    </label>
  );
  const sourceFields = () => {
    switch (l.mode) {
      case "Video":
        return (
          <>
            <div className="seg">
              {[
                ["youtube", "YouTube"],
                ["vimeo", "Vimeo"],
                ["link", "Direct link"],
                ["upload", "Upload"],
                ["library", "Media library"],
              ].map(([v, label]) => (
                <button
                  type="button"
                  key={v}
                  disabled={v === "upload" || v === "library"}
                  title={
                    v === "upload" || v === "library"
                      ? tx(
                          "Coming soon: video files are larger than the 4 MB upload limit",
                        )
                      : ""
                  }
                  className={(l.provider || "youtube") === v ? "selected" : ""}
                  onClick={() => edit({ provider: v })}
                >
                  {tx(label)}
                  {(v === "upload" || v === "library") && (
                    <small> · {tx("soon")}</small>
                  )}
                </button>
              ))}
            </div>
            {linkInput(
              l.provider === "vimeo"
                ? "Vimeo link"
                : l.provider === "link"
                  ? "Video link (MP4)"
                  : "YouTube link",
              l.provider === "vimeo"
                ? "https://vimeo.com/…"
                : l.provider === "link"
                  ? "https://…/video.mp4"
                  : "https://www.youtube.com/watch?v=…",
              true,
            )}
            {l.url && l.provider !== "link" && !embedUrl(l.url) && (
              <small className="warn">
                {tx(
                  "This link cannot be shown inside the lesson. Check the address.",
                )}
              </small>
            )}
            {embedUrl(l.url) && (
              <div className="embed-preview">
                <iframe
                  src={embedUrl(l.url)}
                  title={l.title}
                  allow="fullscreen; encrypted-media"
                  sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
                />
              </div>
            )}
          </>
        );
      case "PDF":
        return drop(
          "application/pdf",
          "pdf",
          (file) => edit({ file }),
          "Drop the PDF file here",
          l.file,
        );
      case "Presentation":
        return (
          <>
            {drop(
              "application/pdf",
              "slides",
              (file) => edit({ file }),
              "Drop the presentation as a PDF",
              l.file,
            )}
            {linkInput(
              "Or a Google Slides or Canva link",
              "https://docs.google.com/presentation/d/…",
            )}
          </>
        );
      case "Audio":
        return (
          <>
            {drop(
              "audio/mpeg,audio/wav,audio/mp4,.mp3,.wav,.m4a",
              "audio",
              (file) => edit({ file }),
              "Drop the audio file here (MP3, WAV or M4A)",
              l.file,
            )}
            {linkInput("Or an audio link", "https://…/audio.mp3")}
            {l.file && (
              <audio controls preload="none" src={"/api/files/" + l.file} />
            )}
          </>
        );
      case "File":
        return drop(
          "application/pdf,image/jpeg,image/png,image/webp",
          "download",
          (file) => edit({ file }),
          "Drop the file learners will download",
          l.file,
        );
      case "Link":
        return linkInput("Link address", "https://", true);
      case "In class":
        return (
            <label>
              {tx("Date of the class")} {tx("(optional)")}
              <input
                type="datetime-local"
                value={localDate(l.start)}
                onChange={(e) =>
                  edit({
                    start: e.target.value
                      ? new Date(e.target.value).toISOString()
                      : undefined,
                  })
                }
              />
            </label>
        );
      case "Assignment":
        return (
          <p className="note">
            <Lightbulb />{" "}
            {tx("You set the marks and the due date after saving the lesson.")}
          </p>
        );
      case "Quiz":
        return (
          <p className="note">
            <Lightbulb />{" "}
            {tx("You add the questions right after saving the lesson.")}
          </p>
        );
      case "Article":
      case "Text":
        return (
          <p className="note">
            <Lightbulb /> {tx("Write the lesson content in the Content tab.")}
          </p>
        );
      case "Interactive":
      case "HTML":
        return (
          <>
            <label>
              {tx("Embed code or link")}
              <textarea
                dir="ltr"
                rows={3}
                value={l.mode === "HTML" ? "" : l.url || ""}
                placeholder={
                  '<iframe src="https://h5p.org/h5p/embed/617"></iframe>'
                }
                onChange={(e) =>
                  edit({
                    mode: "Interactive",
                    url: linkFromEmbed(e.target.value),
                  })
                }
              />
              <small>
                {tx(
                  "H5P, Wordwall, Genially, Google Slides or Canva. Other sites open as a link.",
                )}
              </small>
            </label>
            {embedUrl(l.url) && (
              <div className="embed-preview">
                <iframe
                  src={embedUrl(l.url)}
                  title={l.title}
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                />
              </div>
            )}
            <small>
              {tx(
                "Or upload an HTML activity. It runs in a sealed frame with no access to accounts.",
              )}
            </small>
            {drop(
              ".html,.htm,text/html",
              "html",
              (file) => edit({ file, mode: "HTML", url: "" }),
              "Drop the HTML file here",
              l.mode === "HTML" ? l.file : "",
            )}
          </>
        );
    }
    return null;
  };
  return (
    <Drawer
      wide
      title={
        <>
          <i className={"type-ico t-" + t.mode.toLowerCase()}>
            <t.icon />
          </i>{" "}
          {l.id ? tx("Edit lesson") : tx("New lesson")} · {tx(t.label)}
        </>
      }
      onClose={onClose}
      foot={
        <>
          <button type="button" onClick={onClose}>
            {tx("Cancel")}
          </button>
          <span className="grow" />
          {!l.id && (
            <button type="button" onClick={() => save(true)}>
              {tx("Save and add another")}
            </button>
          )}
          <button type="button" className="primary" onClick={() => save(false)}>
            {tx("Save lesson")}
          </button>
        </>
      }
    >
      <div className="lesson-ready">
        <div className="row between">
          <b>{tx("Lesson readiness")}</b>
          <b>{ready.percent}%</b>
        </div>
        <div className="bar">
          <i style={{ width: ready.percent + "%" }} />
        </div>
        <ul>
          {ready.items.map(([label, ok, needed]) => (
            <li key={label} className={ok ? "ok" : ""}>
              {ok ? <CircleCheck /> : <Circle />} {tx(label)}
              {!needed && <em>{tx("Optional")}</em>}
            </li>
          ))}
        </ul>
      </div>
      <nav className="tabs lesson-tabs" role="tablist">
        {allTabs.map((x) => (
          <button
            type="button"
            role="tab"
            key={x}
            aria-selected={tab === x}
            className={tab === x ? "current" : ""}
            onClick={() => setTab(x)}
          >
            {tx(x)}
            {x === "Attachments" && l.attachments?.length
              ? " (" + l.attachments.length + ")"
              : ""}
          </button>
        ))}
      </nav>
      {tab === "Basics" && (
        <div className="stack">
          <label>
            {tx("Lesson title")} <em className="req">*</em>
            <input
              autoFocus
              dir="auto"
              maxLength={160}
              value={l.title}
              placeholder={tx("e.g. Explaining the object of the verb")}
              onChange={(e) => edit({ title: e.target.value })}
            />
          </label>
          {sourceFields()}
          <label>
            {tx("Lesson duration")}
            <input
              dir="ltr"
              inputMode="numeric"
              placeholder={tx("Minutes, or h:mm such as 1:30")}
              value={time}
              onChange={(e) => {
                setTime(e.target.value);
                const m = minutesFrom(e.target.value);
                if (Number.isFinite(m) && m <= 1440) edit({ minutes: m });
              }}
            />
            <small>
              {duration(l.minutes) ||
                tx("Counts toward the course's estimated duration")}
            </small>
          </label>
        </div>
      )}
      {tab === "Content" && (
        <div className="stack">
          <RichText
            mini
            label={tx("Lesson description")}
            rows={3}
            max={5000}
            value={l.summary || ""}
            placeholder={tx("What will the learner learn in this lesson?")}
            onChange={(summary) => edit({ summary })}
          />
          <RichText
            label={tx("Lesson content")}
            rows={12}
            max={60000}
            value={
              l.rich ||
              (l.body
                ? "<p>" +
                  l.body
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/\n/g, "<br>") +
                  "</p>"
                : "")
            }
            placeholder={tx("Write the explanation, examples and exercises…")}
            onChange={(rich, text) => edit({ rich, body: text })}
          />
        </div>
      )}
      {tab === "Attachments" && (
        <div className="stack">
          <h4>
            <Paperclip /> {tx("Attachments and resources")} (
            {l.attachments?.length || 0})
          </h4>
          {(l.attachments || []).map((f, i) => (
            <div className="row between file-row" key={f}>
              <a href={"/api/files/" + f} target="_blank" rel="noreferrer">
                {tx("Attachment")} {i + 1}
              </a>
              <button
                type="button"
                className="icon"
                title={tx("Remove")}
                onClick={() =>
                  edit({ attachments: l.attachments!.filter((x) => x !== f) })
                }
              >
                <Trash2 />
              </button>
            </div>
          ))}
          {(l.attachments?.length || 0) < 20 &&
            drop(
              "application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,.mp3",
              "attach",
              (id) => edit({ attachments: [...(l.attachments || []), id] }),
              "Drop a worksheet, picture or audio file",
            )}
        </div>
      )}
      {tab === "Availability" && (
        <div className="stack">
          <fieldset className="stack">
            <legend>
              {tx("Availability and scheduling")} {tx("(optional)")}
            </legend>
            <small>
              {tx(
                "Release rules apply when Content scheduling is on in the course settings.",
              )}
            </small>
            {[
              ["now", "Available as soon as the learner enrols"],
              ["date", "Available from a set date"],
              ["days", "Available some days after enrolment"],
            ].map(([v, label]) => (
              <label key={v} className="check">
                <input
                  type="radio"
                  name="release"
                  style={{ width: "auto" }}
                  checked={(l.release || "now") === v}
                  onChange={() => edit({ release: v })}
                />{" "}
                {tx(label)}
              </label>
            ))}
            {l.release === "date" && (
              <input
                type="datetime-local"
                value={localDate(l.opens)}
                onChange={(e) =>
                  edit({
                    opens: e.target.value
                      ? new Date(e.target.value).toISOString()
                      : undefined,
                  })
                }
              />
            )}
            {l.release === "days" && (
              <label>
                {tx("Days after enrolment")}
                <input
                  type="number"
                  min={0}
                  max={3650}
                  value={l.days ?? 0}
                  onChange={(e) => edit({ days: Number(e.target.value) })}
                />
              </label>
            )}
          </fieldset>
          <fieldset className="stack">
            <legend>
              {tx("Settings")} {tx("(optional)")}
            </legend>
            <label className="switch-row">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={!!l.preview}
                onChange={(e) => edit({ preview: e.target.checked })}
              />{" "}
              {tx(
                "Free preview: visitors can open this lesson before enrolling",
              )}
            </label>
            <label className="switch-row">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={!!l.required}
                onChange={(e) => edit({ required: e.target.checked })}
              />{" "}
              {tx("Required lesson for completing the course")}
            </label>
            <label className="switch-row">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={l.status === "Draft"}
                onChange={(e) =>
                  edit({ status: e.target.checked ? "Draft" : "Published" })
                }
              />{" "}
              {tx("Hide this lesson from learners")}
            </label>
            <div className="thumb-pick">
              {l.thumb ? <img src={"/api/files/" + l.thumb} alt="" /> : null}
              {drop(
                "image/jpeg,image/png,image/webp",
                "thumb",
                (thumb) => edit({ thumb }),
                "Lesson thumbnail (16:9 picture)",
                l.thumb,
              )}
              {l.thumb && (
                <button
                  type="button"
                  className="plain"
                  onClick={() => edit({ thumb: "" })}
                >
                  {tx("Remove picture")}
                </button>
              )}
            </div>
          </fieldset>
        </div>
      )}
      {tab === "Questions" && (
        <Needs group="banks">
          <QuizTab
            lesson={l}
            course={course}
            rows={rows}
            busy={busy}
            send={props.send}
            saveFirst={() => props.onSaveNow(l)}
            linked={linked}
          />
        </Needs>
      )}
      {tab === "Assignment" && (
        <AssignmentTab
          lesson={l}
          course={course}
          busy={busy}
          send={props.send}
          saveFirst={() => props.onSaveNow(l)}
          linked={linked}
        />
      )}
      {problem && <p role="alert">{problem}</p>}
    </Drawer>
  );
}

function SaveFirst({
  what,
  saveFirst,
  busy,
  disabled,
}: {
  what: string;
  saveFirst: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <div className="empty-state">
      <Lightbulb />
      <p>{tx(what)}</p>
      <button
        type="button"
        className="primary"
        disabled={busy || disabled}
        onClick={saveFirst}
      >
        {tx("Save the lesson now")}
      </button>
      {disabled && <small>{tx("Write the lesson title first.")}</small>}
    </div>
  );
}

// Words of a title for matching: no diacritics, one form of alef, ya and ta
// marbuta, lower case.
function words(t: string) {
  return new Set(
    t
      .normalize("NFKC")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 1 && !["the", "of", "and", "في", "من", "الى", "على"].includes(w)),
  );
}

function QuizTab({
  lesson,
  course,
  rows,
  busy,
  send,
  saveFirst,
  linked,
}: {
  lesson: Lesson;
  course?: Row | null;
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<unknown>;
  saveFirst: () => void;
  linked: Row[];
}) {
  const banks = rows.filter((r) => r.kind === "bank");
  // Banks ranked by how well their name matches this lesson and its course,
  // so the likely bank is first among 150+.
  const ranked = useMemo(() => {
    const want = words(lesson.title + " " + (course?.title || ""));
    const lw = words(lesson.title);
    return banks
      .map((b) => {
        const bw = words(b.title);
        let score = 0;
        for (const w of bw) if (lw.has(w)) score += 3;
          else if (want.has(w)) score += 1;
        // The same number ("Unit 5", "الدرس 5") counts strongly.
        const n = (lesson.title.match(/\d+/g) || []).filter((d) => b.title.match(new RegExp("(^|\\D)" + +d + "(\\D|$)")));
        score += n.length * 2;
        return { b, score };
      })
      .sort((x, y) => y.score - x.score);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [banks.length, lesson.title, course?.title]);
  const suggested = ranked.filter((x) => x.score > 0).slice(0, 3).map((x) => x.b);
  const first = suggested[0] || banks[0];
  const [bank, setBank] = useState(first?.id || "");
  const [find, setFind] = useState("");
  const [q, setQ] = useState("");
  // One bank is one exam: choosing a bank takes all of its questions.
  const [picked, pick] = useState<string[]>(() =>
    (first?.bankItems || []).map((x) => x.id),
  );
  const choose = (id: string) => {
    setBank(id);
    pick((banks.find((b) => b.id === id)?.bankItems || []).map((x) => x.id));
  };
  const fw = words(find);
  const listed = ranked
    .map((x) => x.b)
    .filter((b) => !fw.size || [...fw].every((w) => [...words(b.title)].some((t) => t.includes(w))) || b.id === bank);
  const [minutes, setMinutes] = useState("");
  const [pass, setPass] = useState("");
  const [reveal, setReveal] = useState(true);
  const items: BankItem[] = useMemo(
    () => banks.find((b) => b.id === bank)?.bankItems || [],
    [bank, banks],
  );
  const shown = items.filter(
    (x) =>
      !q.trim() ||
      x.prompt.includes(q.trim()) ||
      x.tags.some((t) => t.includes(q.trim())),
  );
  if (!lesson.id || !course)
    return (
      <SaveFirst
        what="You add the questions right after saving the lesson."
        saveFirst={saveFirst}
        busy={busy}
        disabled={!lesson.title.trim()}
      />
    );
  const chosen = items.filter((x) => picked.includes(x.id));
  return (
    <div className="stack">
      {linked
        .filter((r) => r.kind === "quiz")
        .map((r) => {
          const from = banks.find((b) => b.id === r.bank);
          const marks = (r.questions || []).reduce(
            (n, x: any) => n + (Number(x.points) || 1),
            0,
          );
          return (
            <div className="box row between" key={r.id}>
              <span dir="auto">
                <b>{r.title}</b> · {r.questions?.length || 0} {tx("questions")}{" "}
                · {marks} {tx("points")} · {tx("result out of 100")}
                {from && (
                  <small>
                    {" "}
                    · {tx("Bank")}: {from.title}
                  </small>
                )}
              </span>
              <span className="row">
                {from && (
                  <button
                    type="button"
                    className="plain"
                    disabled={busy}
                    title={tx(
                      "Replace the exam questions with the bank's current questions",
                    )}
                    onClick={() =>
                      send({
                        action: "editQuiz",
                        id: r.id,
                        title: r.title,
                        body: r.body,
                        mode: r.mode,
                        minutes: r.minutes,
                        pass: r.pass,
                        showAnswers: r.showAnswers,
                        shuffle: r.shuffle,
                        shuffleOptions: r.shuffleOptions,
                        showScore: r.showScore,
                        backNav: r.backNav,
                        onePerPage: r.onePerPage,
                        maxAttempts: r.maxAttempts,
                        exact: r.exact,
                        start: r.start,
                        end: r.end,
                        questions: (from.bankItems || [])
                          .slice(0, 50)
                          .map(quizPayload),
                      })
                    }
                  >
                    {tx("Update from bank")}
                  </button>
                )}
                <span className={"tag " + r.status}>{tx(r.status)}</span>
              </span>
            </div>
          );
        })}
      <h4>{tx("Attach an exam bank to this lesson")}</h4>
      <p className="notice teal">
        {tx(
          "Each bank is one exam. Choose the lesson's bank and all its questions are added. The learner's result is out of 100, and the level total adds up every exam.",
        )}
      </p>
      {!banks.length ? (
        <p className="empty">
          {tx("The question bank is empty. Add a bank first.")}
        </p>
      ) : (
        <>
          {!!suggested.length && (
            <div className="bank-suggest">
              <small>{tx("Suggested for this lesson")}</small>
              <div className="row">
                {suggested.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={b.id === bank ? "primary" : "button"}
                    onClick={() => choose(b.id)}
                  >
                    <bdi>{b.title}</bdi> ({b.bankItems?.length || 0})
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="columns">
            <label>
              {tx("Find a bank")}
              <input
                dir="auto"
                type="search"
                value={find}
                placeholder={tx("Type part of the bank's name")}
                onChange={(e) => {
                  setFind(e.target.value);
                  const w = words(e.target.value);
                  const hit = ranked
                    .map((x) => x.b)
                    .find((b) => w.size && [...w].every((x) => [...words(b.title)].some((t) => t.includes(x))));
                  if (hit) choose(hit.id);
                }}
              />
            </label>
            <label>
              {tx("Question bank")} ({listed.length}/{banks.length})
              <select value={bank} onChange={(e) => choose(e.target.value)}>
                {listed.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title} ({b.bankItems?.length || 0})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="columns">
            <label>
              {tx("Search questions")}
              <input
                dir="auto"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
          </div>
          <div className="row between">
            <small>
              {picked.length} {tx("selected")} ·{" "}
              {chosen.reduce((n, x) => n + x.points, 0)} {tx("points")}
            </small>
            <button
              type="button"
              className="plain"
              onClick={() => pick(picked.length ? [] : shown.map((x) => x.id))}
            >
              {picked.length ? tx("Clear selection") : tx("Select all shown")}
            </button>
          </div>
          <div className="pick-list">
            {shown.slice(0, 200).map((x) => (
              <label key={x.id} className="check">
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={picked.includes(x.id)}
                  onChange={(e) =>
                    pick(
                      e.target.checked
                        ? [...picked, x.id]
                        : picked.filter((id) => id !== x.id),
                    )
                  }
                />{" "}
                <span dir="auto">{x.prompt}</span>{" "}
                <small className="tag">{tx(x.type)}</small>
              </label>
            ))}
          </div>
          <div className="columns">
            <label>
              {tx("Time limit in minutes")} {tx("(optional)")}
              <input
                type="number"
                min={0}
                max={600}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>
            <label>
              {tx("Pass mark %")} {tx("(optional)")}
              <input
                type="number"
                min={0}
                max={100}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={reveal}
              onChange={(e) => setReveal(e.target.checked)}
            />{" "}
            {tx("Show correct answers after submission")}
          </label>
          {picked.length > 50 && (
            <p role="alert">
              {tx("A quiz holds up to 50 questions. Select fewer.")}
            </p>
          )}
          <button
            type="button"
            className="primary"
            disabled={busy || !picked.length || picked.length > 50}
            onClick={async () => {
              const ok = await send({
                action: "create",
                kind: "quiz",
                course: course.id,
                lesson: lesson.id,
                bank,
                title:
                  picked.length === items.length
                    ? banks.find((b) => b.id === bank)?.title || lesson.title
                    : lesson.title,
                body: tx("Answer the questions, then submit."),
                minutes,
                pass,
                reveal,
                shuffle: true,
                questions: chosen.map(quizPayload),
              });
              if (ok) pick(items.map((x) => x.id));
            }}
          >
            <Plus />{" "}
            {picked.length === items.length
              ? tx("Attach the whole bank as this lesson's exam")
              : tx("Create the quiz with")}{" "}
            ({picked.length} {tx("questions")})
          </button>
        </>
      )}
    </div>
  );
}

function AssignmentTab({
  lesson,
  course,
  busy,
  send,
  saveFirst,
  linked,
}: {
  lesson: Lesson;
  course?: Row | null;
  busy: boolean;
  send: (p: any) => Promise<unknown>;
  saveFirst: () => void;
  linked: Row[];
}) {
  const [body, setBody] = useState("");
  const [end, setEnd] = useState("");
  const [score, setScore] = useState("100");
  if (!lesson.id || !course)
    return (
      <SaveFirst
        what="You set the marks and the due date after saving the lesson."
        saveFirst={saveFirst}
        busy={busy}
        disabled={!lesson.title.trim()}
      />
    );
  return (
    <div className="stack">
      {linked
        .filter((r) => r.kind === "assignment")
        .map((r) => (
          <div className="box" key={r.id}>
            <b dir="auto">{r.title}</b>
            <small>
              {" "}
              · {tx("Full mark")} {r.score ?? 100}
              {r.end
                ? " · " + tx("Due") + " " + new Date(r.end).toLocaleString()
                : ""}
            </small>
            <p className="pre" dir="auto">
              {r.body}
            </p>
          </div>
        ))}
      <h4>{tx("Assignment details")}</h4>
      <label>
        {tx("Instructions")} <em className="req">*</em>
        <textarea
          dir="auto"
          rows={4}
          maxLength={8000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>
      <div className="columns">
        <label>
          {tx("Due date")} {tx("(optional)")}
          <input
            type="datetime-local"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <label>
          {tx("Full mark")}
          <input
            type="number"
            min={1}
            max={1000}
            value={score}
            onChange={(e) => setScore(e.target.value)}
          />
        </label>
      </div>
      <button
        type="button"
        className="primary"
        disabled={busy || !body.trim()}
        onClick={async () => {
          const ok = await send({
            action: "create",
            kind: "assignment",
            course: course.id,
            lesson: lesson.id,
            title: lesson.title,
            body,
            end: end ? new Date(end).toISOString() : undefined,
            score,
          });
          if (ok) setBody("");
        }}
      >
        <Plus /> {tx("Create the assignment")}
      </button>
    </div>
  );
}
