"use client";
import { useMemo, useState } from "react";
import {
  Database,
  CircleHelp,
  CircleCheck,
  Layers,
  Plus,
  Upload,
  Download,
  FileText,
  ArrowRight,
  Pencil,
  Copy,
  Trash2,
  Search,
  LayoutGrid,
  List,
  Sparkles,
  Award,
  TrendingUp,
  ClipboardList,
  Printer,
  Tag,
  CalendarDays,
  X,
} from "lucide-react";
import { tx } from "./i18n";
import { ai, api } from "./api";
import { QuizAuthor, QuizResponse, asHtml, blank, kindLabels, type Kind, type EditableQuestion } from "./Quiz";
import type { Question } from "../lib/domain";
import { leaveOk, markDirty } from "./unsaved";
import RichText, { RichView } from "./RichText";
import {
  toEditable,
  fromEditable,
  quizPayload,
  toCsv,
  fromCsv,
  examPaper,
  type PaperSettings,
} from "./bankTools";
import { programs, type Row } from "../lib/domain";
import type { BankItem } from "../lib/bank";

const difficulties = ["Easy", "Medium", "Hard"];
const blooms = [
  "Remember",
  "Understand",
  "Apply",
  "Analyse",
  "Evaluate",
  "Create",
];
const groups: [string, Kind[]][] = [
  ["Objective questions", ["single", "multiple", "truefalse"]],
  ["Interactive questions", ["wordbank", "matching", "ordering"]],
  ["Written questions", ["fill", "short", "essay"]],
];
const typeNotes: Record<Kind, string> = {
  single: "One correct answer",
  multiple: "More than one correct answer",
  truefalse: "True or false only",
  fill: "The learner types the missing words",
  wordbank: "Drag words into the blanks, graded automatically",
  matching: "Connect matching items",
  ordering: "Put items in order",
  short: "A word or short sentence",
  essay: "Open answer, graded by a teacher",
};
const emptyMeta = (): Omit<BankItem, "type" | "prompt" | "points"> => ({
  id: "",
  difficulty: "Medium",
  bloom: "",
  tags: [],
  explanation: "",
  hint: "",
  passage: "",
  passageHtml: "",
  audio: "",
  image: "",
});
function download(name: string, text: string, mime: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const fileName = (s: string) =>
  s.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "bank";

type View =
  | { v: "list" }
  | { v: "bank"; id: string }
  | { v: "question"; id: string; index: number | null }
  | { v: "settings"; id: string | null }
  | { v: "import"; id: string | null }
  | { v: "export" }
  | { v: "paper"; id: string | null }
  | { v: "factory"; id: string }
  | { v: "quiz"; id: string; picked: string[] }
  | { v: "general" };

export default function QuestionBank({
  rows,
  busy,
  send,
}: {
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [view, go] = useState<View>({ v: "list" });
  const banks = rows.filter((r) => r.kind === "bank");
  const bank =
    "id" in view && view.id ? banks.find((b) => b.id === view.id) : undefined;
  const save = (b: Row, items: BankItem[], extra: Partial<Row> = {}) =>
    send({
      action: "saveBank",
      id: b.id,
      updated: b.updated,
      title: b.title,
      body: b.body,
      program: b.program,
      level: b.level,
      status: b.status,
      ...extra,
      items,
    });
  const back = (id?: string) => go(id ? { v: "bank", id } : { v: "list" });
  if (view.v === "settings")
    return (
      <BankSettings
        bank={bank}
        busy={busy}
        send={send}
        done={(id) => back(id || bank?.id)}
      />
    );
  if (view.v === "question" && bank)
    return (
      <QuestionEditor
        bank={bank}
        index={view.index}
        busy={busy}
        save={save}
        done={() => back(bank.id)}
        again={() => go({ v: "question", id: bank.id, index: null })}
      />
    );
  if (view.v === "import")
    return (
      <Importer
        banks={banks}
        bank={bank}
        busy={busy}
        save={save}
        done={(id) => back(id)}
      />
    );
  if (view.v === "export")
    return <Exporter banks={banks} done={() => back()} />;
  if (view.v === "paper")
    return <PaperMaker banks={banks} bank={bank} done={() => back(bank?.id)} />;
  if (view.v === "factory" && bank)
    return (
      <Factory bank={bank} rows={rows} busy={busy} save={save} done={() => back(bank.id)} />
    );
  if (view.v === "quiz" && bank)
    return (
      <QuizFromBank
        bank={bank}
        picked={view.picked}
        rows={rows}
        busy={busy}
        send={send}
        done={() => back(bank.id)}
      />
    );
  if (view.v === "general")
    return <GeneralExams banks={banks} rows={rows} busy={busy} send={send} done={() => back()} />;
  if (view.v === "bank" && bank)
    return <BankPage bank={bank} busy={busy} save={save} go={go} />;
  // ——— All banks ———
  const all = banks.flatMap((b) => b.bankItems || []);
  const stats: [string, number, any][] = [
    ["Total banks", banks.length, Database],
    ["Total questions", all.length, CircleHelp],
    [
      "Active banks",
      banks.filter((b) => b.status === "Active").length,
      CircleCheck,
    ],
    ["Categories", new Set(banks.map((b) => b.program)).size, Layers],
  ];
  return <ListPage banks={banks} stats={stats} go={go} />;
}

function ListPage({
  banks,
  stats,
  go,
}: {
  banks: Row[];
  stats: [string, number, any][];
  go: (v: View) => void;
}) {
  const [query, search] = useState("");
  const [program, pick] = useState("");
  const [status, pickStatus] = useState("Active");
  const [page, turn] = useState(0);
  const found = banks
    .filter(
      (b) =>
        (!program || b.program === program) &&
        (!status || b.status === status) &&
        (b.title + " " + (b.body || ""))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.updated.localeCompare(a.updated));
  const size = 12,
    pages = Math.max(1, Math.ceil(found.length / size)),
    at = Math.min(page, pages - 1);
  return (
    <div className="stack question-bank">
      <div className="panel row between bank-head">
        <div>
          <h2>
            <Database /> {tx("Question banks")}
          </h2>
          <small>
            {tx(
              "Manage and organise your question banks for quizzes and exams",
            )}
          </small>
        </div>
        <div className="row">
          <button
            type="button"
            className="success"
            onClick={() => go({ v: "import", id: null })}
          >
            <Upload /> {tx("Import questions")}
          </button>
          <button type="button" onClick={() => go({ v: "export" })}>
            <Download /> {tx("Export")}
          </button>
          <button type="button" onClick={() => go({ v: "paper", id: null })}>
            <Printer /> {tx("Exam generator")}
          </button>
          <button type="button" className="secondary" onClick={() => go({ v: "general" })}>
            <Award /> {tx("General exams")}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => go({ v: "settings", id: null })}
          >
            <Plus /> {tx("Create a new bank")}
          </button>
        </div>
      </div>
      <div className="stat-row">
        {stats.map(([label, n, Icon]) => (
          <div className="stat" key={label}>
            <i>
              <Icon />
            </i>
            <span>
              <b>{n}</b>
              <small>{tx(label)}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="panel stack">
        <div className="row toolbar-filters">
          <label className="search">
            <Search />
            <input
              placeholder={tx("Search banks")}
              value={query}
              onChange={(e) => (search(e.target.value), turn(0))}
            />
          </label>
          <select aria-label={tx("Category")}
            value={program}
            onChange={(e) => (pick(e.target.value), turn(0))}
          >
            <option value="">{tx("All categories")}</option>
            {programs.map((p) => (
              <option key={p} value={p}>
                {tx(p)}
              </option>
            ))}
          </select>
          <select aria-label={tx("Status")}
            value={status}
            onChange={(e) => (pickStatus(e.target.value), turn(0))}
          >
            <option value="">{tx("All statuses")}</option>
            <option value="Active">{tx("Active")}</option>
            <option value="Archived">{tx("Archived")}</option>
          </select>
        </div>
        {found.length ? (
          <div className="bank-grid">
            {found.slice(at * size, at * size + size).map((b) => (
              <article className="bank-card" key={b.id}>
                <div className="row between">
                  <i className="bank-icon">
                    <Database />
                  </i>
                  {b.status === "Archived" && (
                    <span className="tag">{tx("Archived")}</span>
                  )}
                </div>
                <h3 dir="auto">{b.title}</h3>
                <p dir="auto">{b.body || tx("No description")}</p>
                <div className="row between">
                  <span className="tag">
                    <Tag /> {tx(b.program || "")}
                  </span>
                  <span className="tag Published">
                    <CircleHelp /> {(b.bankItems || []).length}{" "}
                    {tx("questions")}
                  </span>
                </div>
                <div className="row actions">
                  <button
                    type="button"
                    onClick={() => go({ v: "bank", id: b.id })}
                  >
                    {tx("View")}
                  </button>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => go({ v: "question", id: b.id, index: null })}
                  >
                    <Plus /> {tx("Add question")}
                  </button>
                  <button
                    type="button"
                    className="plain"
                    onClick={() => go({ v: "import", id: b.id })}
                  >
                    <Upload /> {tx("Import")}
                  </button>
                </div>
                <footer className="row between">
                  <small>
                    <CalendarDays /> {tx("Created")}:{" "}
                    {new Date(b.created).toLocaleDateString()}
                  </small>
                  {b.level && <small dir="auto">{b.level}</small>}
                </footer>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty">
            <Database />
            <p>
              {banks.length
                ? tx("No banks match these filters.")
                : tx("No question banks yet. Create the first bank.")}
            </p>
          </div>
        )}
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
  );
}

function BankSettings({
  bank,
  busy,
  send,
  done,
}: {
  bank?: Row;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: (id?: string) => void;
}) {
  return (
    <form
      className="panel stack bank-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        const ok = await send({
          action: "saveBank",
          id: bank?.id,
          updated: bank?.updated,
          ...f,
        });
        if (ok) done(bank?.id);
      }}
    >
      <h2>{bank ? tx("Edit bank") : tx("Create a new bank")}</h2>
      <div className="columns">
        <label>
          {tx("Bank name")}
          <input
            name="title"
            required
            maxLength={160}
            dir="auto"
            defaultValue={bank?.title}
          />
        </label>
        <label>
          {tx("Category")}
          <select name="program" defaultValue={bank?.program || programs[0]}>
            {programs.map((p) => (
              <option key={p} value={p}>
                {tx(p)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Level or unit")} {tx("(optional)")}
          <input
            name="level"
            maxLength={90}
            dir="auto"
            defaultValue={bank?.level}
          />
        </label>
        <label>
          {tx("Status")}
          <select name="status" defaultValue={bank?.status || "Active"}>
            <option value="Active">{tx("Active")}</option>
            <option value="Archived">{tx("Archived")}</option>
          </select>
        </label>
      </div>
      <label>
        {tx("Description")}
        <textarea
          name="body"
          rows={3}
          maxLength={2000}
          dir="auto"
          defaultValue={bank?.body}
        />
      </label>
      <div className="row">
        <button className="primary" disabled={busy}>
          {tx("Save")}
        </button>
        <button type="button" onClick={() => done(bank?.id)}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
  );
}

function BankPage({
  bank,
  busy,
  save,
  go,
}: {
  bank: Row;
  busy: boolean;
  save: (b: Row, items: BankItem[]) => Promise<boolean>;
  go: (v: View) => void;
}) {
  const items = bank.bankItems || [];
  const [query, search] = useState("");
  const [type, pickType] = useState("");
  const [level, pickLevel] = useState("");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [picked, pick] = useState<string[]>([]);
  const count = (f: (q: BankItem) => boolean) => items.filter(f).length;
  const marks = items.reduce((n, q) => n + q.points, 0);
  const kinds = [...new Set(items.map((q) => q.type))];
  const shown = items
    .map((q, i) => ({ q, i }))
    .filter(
      ({ q }) =>
        (!type || q.type === type) &&
        (!level || q.difficulty === level) &&
        (q.prompt + " " + q.tags.join(" "))
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  const stats: [string, string | number, any][] = [
    ["Total questions", items.length, CircleHelp],
    ["Total marks", marks, Award],
    ["Question types", kinds.length, Layers],
    [
      "Average mark",
      items.length ? (marks / items.length).toFixed(1) : 0,
      TrendingUp,
    ],
  ];
  return (
    <div className="stack question-bank">
      <div className="panel row between bank-head">
        <div>
          <h2 dir="auto">{bank.title}</h2>
          <small>{tx("Question bank details")}</small>
        </div>
        <div className="row">
          <button
            type="button"
            className="primary"
            onClick={() => go({ v: "question", id: bank.id, index: null })}
          >
            <Plus /> {tx("Add question")}
          </button>
          <button
            type="button"
            className="success"
            onClick={() => go({ v: "import", id: bank.id })}
          >
            <Upload /> {tx("Import")}
          </button>
          <button
            type="button"
            onClick={() =>
              download(
                fileName(bank.title) + ".csv",
                toCsv(items),
                "text/csv;charset=utf-8",
              )
            }
            disabled={!items.length}
          >
            <Download /> {tx("Export")}
          </button>
          <button
            type="button"
            onClick={() => go({ v: "paper", id: bank.id })}
            disabled={!items.length}
          >
            <Printer /> {tx("Exam generator")}
          </button>
          <button
            type="button"
            onClick={() => go({ v: "factory", id: bank.id })}
          >
            <Sparkles /> {tx("Generate with AI")}
          </button>
          <button
            type="button"
            onClick={() => go({ v: "settings", id: bank.id })}
          >
            <Pencil /> {tx("Edit")}
          </button>
          <button type="button" onClick={() => go({ v: "list" })}>
            <ArrowRight /> {tx("Back")}
          </button>
        </div>
      </div>
      <div className="stat-row">
        {stats.map(([label, n, Icon]) => (
          <div className="stat" key={label}>
            <i>
              <Icon />
            </i>
            <span>
              <b>{n}</b>
              <small>{tx(label)}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="bank-body">
        <div className="stack">
          <div className="panel row toolbar-filters">
            <label className="search">
              <Search />
              <input
                placeholder={tx("Search questions")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            <select aria-label={tx("Type")} value={type} onChange={(e) => pickType(e.target.value)}>
              <option value="">{tx("All types")}</option>
              {(Object.keys(kindLabels) as Kind[]).map((k) =>
                count((q) => q.type === k) ? (
                  <option key={k} value={k}>
                    {tx(kindLabels[k])} ({count((q) => q.type === k)})
                  </option>
                ) : null,
              )}
            </select>
            <select aria-label={tx("Level")} value={level} onChange={(e) => pickLevel(e.target.value)}>
              <option value="">{tx("All levels")}</option>
              {difficulties.map((d) =>
                count((q) => q.difficulty === d) ? (
                  <option key={d} value={d}>
                    {tx(d)} ({count((q) => q.difficulty === d)})
                  </option>
                ) : null,
              )}
            </select>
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
          {picked.length > 0 && (
            <div className="notice row between">
              <span>
                {picked.length} {tx("selected")}
              </span>
              <span className="row">
                <button
                  type="button"
                  className="primary"
                  onClick={() => go({ v: "quiz", id: bank.id, picked })}
                >
                  <ClipboardList /> {tx("Create a quiz from these")}
                </button>
                <button type="button" onClick={() => pick([])}>
                  {tx("Clear")}
                </button>
              </span>
            </div>
          )}
          {shown.length ? (
            <div className={layout === "grid" ? "question-grid" : "stack"}>
              {shown.map(({ q, i }) => (
                <article className="question-card" key={q.id}>
                  <div className="row between">
                    <div className="row">
                      <input
                        type="checkbox"
                        aria-label={tx("Select")}
                        style={{ width: "auto" }}
                        checked={picked.includes(q.id)}
                        onChange={(e) =>
                          pick(
                            e.target.checked
                              ? [...picked, q.id]
                              : picked.filter((x) => x !== q.id),
                          )
                        }
                      />
                      <span className="num">{i + 1}</span>
                      <span className="tag">
                        {tx(kindLabels[q.type as Kind])}
                      </span>
                      {q.difficulty && (
                        <span className={"tag level-" + q.difficulty}>
                          {tx(q.difficulty)}
                        </span>
                      )}
                      <span className="tag Published">
                        {q.points} {tx("points")}
                      </span>
                      {q.bloom && <span className="tag">{tx(q.bloom)}</span>}
                    </div>
                    <div className="row">
                      <button
                        type="button"
                        className="icon"
                        title={tx("Edit")}
                        onClick={() =>
                          go({ v: "question", id: bank.id, index: i })
                        }
                      >
                        <Pencil />
                      </button>
                      <button
                        type="button"
                        className="icon"
                        title={tx("Duplicate")}
                        disabled={busy}
                        onClick={() =>
                          save(bank, [
                            ...items.slice(0, i + 1),
                            { ...q, id: "" },
                            ...items.slice(i + 1),
                          ])
                        }
                      >
                        <Copy />
                      </button>
                      <button
                        type="button"
                        className="icon"
                        title={tx("Delete")}
                        disabled={busy}
                        onClick={() =>
                          confirm(tx("Delete this question from the bank?")) &&
                          save(
                            bank,
                            items.filter((_, k) => k !== i),
                          )
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                  {q.image && (
                    <img
                      className="question-image"
                      src={q.image}
                      alt=""
                      loading="lazy"
                    />
                  )}
                  {q.audio && <audio controls preload="none" src={q.audio} />}
                  {q.passage && (
                    <p className="passage" dir="auto">
                      {q.passage.slice(0, 220)}
                      {q.passage.length > 220 ? "…" : ""}
                    </p>
                  )}
                  <h3 dir="auto">{q.prompt}</h3>
                  {(q.type === "single" || q.type === "multiple") && (
                    <ol className="opts" dir="auto">
                      {(q.options || []).map((o, k) => (
                        <li
                          key={k}
                          className={
                            (
                              Array.isArray(q.correct)
                                ? q.correct.includes(k)
                                : q.correct === k
                            )
                              ? "right"
                              : ""
                          }
                        >
                          {o}
                        </li>
                      ))}
                    </ol>
                  )}
                  {q.type === "truefalse" && (
                    <small>
                      {tx("Answer")}: <b className={q.correct === 0 ? "tf-yes" : "tf-no"} title={tx(q.correct === 0 ? "True" : "False")}>{q.correct === 0 ? "✓" : "✗"}</b>
                    </small>
                  )}
                  {q.tags.length > 0 && (
                    <div className="row">
                      {q.tags.map((t) => (
                        <span className="tag" key={t}>
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="panel empty">
              <CircleHelp />
              <p>
                {items.length
                  ? tx("No questions match these filters.")
                  : tx("This bank has no questions yet.")}
              </p>
            </div>
          )}
        </div>
        <aside className="stack">
          <div className="panel stack">
            <h3>
              <Database /> {tx("Bank information")}
            </h3>
            {[
              ["Category", tx(bank.program || "")],
              ["Level or unit", bank.level || "—"],
              ["Created", new Date(bank.created).toLocaleDateString()],
              ["Status", tx(bank.status)],
            ].map(([k, v]) => (
              <div className="pair" key={k}>
                <small>{tx(k)}</small>
                <b dir="auto">{v}</b>
              </div>
            ))}
            {bank.body && (
              <p dir="auto" className="pre">
                {bank.body}
              </p>
            )}
          </div>
          <div className="panel stack">
            <h3>{tx("Question types")}</h3>
            {(Object.keys(kindLabels) as Kind[]).map((k) => {
              const n = count((q) => q.type === k);
              return n ? (
                <div className="bar" key={k}>
                  <span>{tx(kindLabels[k])}</span>
                  <i
                    style={{ ["--w" as any]: (n / items.length) * 100 + "%" }}
                  />
                  <b>{n}</b>
                </div>
              ) : null;
            })}
          </div>
          <div className="panel stack">
            <h3>{tx("Difficulty")}</h3>
            <div className="levels">
              {difficulties.map((d) => (
                <div key={d} className={"level-" + d}>
                  <b>{count((q) => q.difficulty === d)}</b>
                  <small>{tx(d)}</small>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function QuestionEditor({
  bank,
  index,
  busy,
  save,
  done,
  again,
}: {
  bank: Row;
  index: number | null;
  busy: boolean;
  save: (b: Row, items: BankItem[]) => Promise<boolean>;
  done: () => void;
  again: () => void;
}) {
  const items = bank.bankItems || [];
  const old = index != null ? items[index] : undefined;
  const [q, setQ] = useState(() =>
    old ? toEditable(old) : { ...blank("single"), points: 1 },
  );
  const [meta, setMeta] = useState(() =>
    old
      ? {
          id: old.id,
          difficulty: old.difficulty,
          bloom: old.bloom,
          tags: old.tags,
          explanation: old.explanation,
          hint: old.hint,
          passage: old.passage,
          passageHtml: old.passageHtml || "",
          audio: old.audio || "",
          image: old.image || "",
        }
      : emptyMeta(),
  );
  const [tags, setTags] = useState(() => (old?.tags || []).join(", "));
  const [reading, setReading] = useState(!!old?.passage);
  const [problem, fail] = useState("");
  const type = (q.type ?? "single") as Kind;
  const put = (patch: Partial<typeof meta>) => {
    markDirty(true);
    setMeta({ ...meta, ...patch });
  };
  // Leaving with unsaved changes asks first.
  const leave = () => leaveOk() && done();
  async function store(next: boolean) {
    fail("");
    if (!q.prompt.trim()) return fail(tx("Write the question first."));
    const item = fromEditable(q, {
      ...meta,
      passage: reading ? meta.passage : "",
      passageHtml: reading ? meta.passageHtml : "",
      tags: tags
        .split(/[,،]/)
        .map((x) => x.trim())
        .filter(Boolean),
    });
    const list =
      index != null
        ? items.map((x, i) => (i === index ? item : x))
        : [...items, item];
    const ok = await save(bank, list);
    if (ok) {
      markDirty(false);
      next ? again() : done();
    }
  }
  return (
    <div className="stack question-bank">
      <div className="panel row between bank-head">
        <div>
          <h2>{old ? tx("Edit question") : tx("Add question")}</h2>
          <small dir="auto">{bank.title}</small>
        </div>
        <button type="button" onClick={leave}>
          <ArrowRight /> {tx("Back to the bank")}
        </button>
      </div>
      <div className="bank-body">
        <div className="stack">
          <div className="panel stack">
            <h3>{tx("Question type")}</h3>
            {groups.map(([label, kinds]) => (
              <div className="type-group" key={label}>
                <small>{tx(label)}</small>
                <div className="type-cards">
                  {kinds.map((k) => (
                    <button
                      type="button"
                      key={k}
                      className={type === k ? "selected" : ""}
                      onClick={() =>
                        k !== type &&
                        setQ({
                          ...blank(k),
                          prompt: q.prompt,
                          points: q.points,
                        })
                      }
                    >
                      <b>{tx(kindLabels[k])}</b>
                      <small>{tx(typeNotes[k])}</small>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <label className="check">
              <input
                type="checkbox"
                checked={reading}
                onChange={(e) => {
                  markDirty(true);
                  setReading(e.target.checked);
                }}
                style={{ width: "auto" }}
              />{" "}
              {tx("Reading question: add a passage before the question")}
            </label>
            {reading && (
              <div className="passage-editor">
                <RichText
                  label={tx("Reading passage")}
                  rows={6}
                  max={20000}
                  placeholder={tx("Write the reading text here…")}
                  value={meta.passageHtml || asHtml(meta.passage)}
                  onChange={(html, text) =>
                    put({ passageHtml: html, passage: text.slice(0, 6000) })
                  }
                />
              </div>
            )}
            <label>
              {tx("Audio link for a listening question")} {tx("(optional)")}
              <input
                dir="ltr"
                type="url"
                placeholder="https://"
                value={meta.audio || ""}
                onChange={(e) => put({ audio: e.target.value })}
              />
            </label>
            {meta.audio && <audio controls preload="none" src={meta.audio} />}
            <label>
              {tx("Question image")} {tx("(optional)")}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const chosen = e.target.files?.[0];
                  if (!chosen) return;
                  const form = new FormData();
                  form.append("file", chosen);
                  fail("");
                  try {
                    put({ image: "/api/files/" + (await api(form)).fileId });
                  } catch (x: any) {
                    fail(tx(x.message));
                  }
                }}
              />
            </label>
            {meta.image && (
              <div className="row">
                <img className="question-image" src={meta.image} alt="" />
                <button
                  type="button"
                  className="plain"
                  onClick={() => put({ image: "" })}
                >
                  {tx("Remove image")}
                </button>
              </div>
            )}
          </div>
          <div className="panel">
            <QuizAuthor
              items={[q]}
              onChange={(next) => next[0] && setQ(next[0])}
              settings={false}
              single
            />
          </div>
          <div className="panel stack">
            <h3>{tx("More settings")}</h3>
            <label>
              {tx("Explanation")} {tx("(optional)")}
              <textarea
                dir="auto"
                rows={2}
                maxLength={2000}
                value={meta.explanation}
                placeholder={tx("Shown after answering, and in the answer key")}
                onChange={(e) => put({ explanation: e.target.value })}
              />
            </label>
            <label>
              {tx("Hint")} {tx("(optional)")}
              <textarea
                dir="auto"
                rows={2}
                maxLength={500}
                value={meta.hint}
                onChange={(e) => put({ hint: e.target.value })}
              />
            </label>
          </div>
          {/* Saving at the end of the form too, without scrolling back up. */}
          <div className="panel row save-bar">
            <button type="button" className="primary" disabled={busy} onClick={() => store(false)}>
              <CircleCheck /> {tx("Save question")}
            </button>
            <button type="button" disabled={busy} onClick={() => store(true)}>
              <Plus /> {tx("Save and add another")}
            </button>
            {problem && <p role="alert">{problem}</p>}
          </div>
        </div>
        <aside className="stack">
          <div className="panel stack">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => store(false)}
            >
              <CircleCheck /> {tx("Save question")}
            </button>
            <button type="button" disabled={busy} onClick={() => store(true)}>
              <Plus /> {tx("Save and add another")}
            </button>
            <button type="button" onClick={leave}>
              <X /> {tx("Cancel")}
            </button>
            {problem && <p role="alert">{problem}</p>}
          </div>
          <div className="panel stack">
            <h3>{tx("Question settings")}</h3>
            <small>{tx("Points")}</small>
            <div className="row">
              {[1, 2, 5, 10].map((n) => (
                <button
                  type="button"
                  key={n}
                  className={q.points === n ? "selected" : ""}
                  onClick={() => {
                    markDirty(true);
                    setQ({ ...q, points: n });
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            <small>{tx("Difficulty")}</small>
            <div className="row levels-pick">
              {difficulties.map((d) => (
                <button
                  type="button"
                  key={d}
                  className={meta.difficulty === d ? "selected level-" + d : ""}
                  onClick={() => put({ difficulty: d })}
                >
                  {tx(d)}
                </button>
              ))}
            </div>
            <label>
              {tx("Bloom level")}
              <select
                value={meta.bloom}
                onChange={(e) => put({ bloom: e.target.value })}
              >
                <option value="">{tx("(optional)")}</option>
                {blooms.map((b) => (
                  <option key={b} value={b}>
                    {tx(b)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx("Tags")}
              <input
                dir="auto"
                value={tags}
                placeholder={tx("Separated by commas")}
                onChange={(e) => {
                  markDirty(true);
                  setTags(e.target.value);
                }}
              />
            </label>
          </div>
          <div className="panel stack preview-card">
            <h3>{tx("Live preview")}</h3>
            <div className="row">
              <span className="tag">{tx(kindLabels[type])}</span>
              <span className={"tag level-" + meta.difficulty}>
                {tx(meta.difficulty)}
              </span>
              <span className="tag Published">
                {q.points ?? 1} {tx("points")}
              </span>
            </div>
            {reading && meta.passage && (
              <div className="passage">
                <RichView html={meta.passageHtml || asHtml(meta.passage)} />
              </div>
            )}
            {!q.prompt && <b dir="auto">{tx("Start writing the question…")}</b>}
            {q.prompt ? (
              <form className="learner-preview" key={JSON.stringify(previewOf(q))} onSubmit={(e) => e.preventDefault()}>
                <QuizResponse questions={[previewOf(q)]} />
              </form>
            ) : null}
            {meta.hint && <small dir="auto">💡 {meta.hint}</small>}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Importer({
  banks,
  bank,
  busy,
  save,
  done,
}: {
  banks: Row[];
  bank?: Row;
  busy: boolean;
  save: (b: Row, items: BankItem[]) => Promise<boolean>;
  done: (id?: string) => void;
}) {
  const [target, setTarget] = useState(bank?.id || banks[0]?.id || "");
  const [found, keep] = useState<any[] | null>(null);
  const [problem, fail] = useState("");
  const into = banks.find((b) => b.id === target);
  const template =
    "type,prompt,option1,option2,option3,option4,option5,option6,correct,accepted,points,difficulty,bloom,tags,explanation,hint,passage\r\n" +
    'single,"ما جمع كتاب؟",كتب,كاتب,مكتبة,,,,1,,1,Easy,Remember,"مفردات",,,\r\n' +
    "truefalse,الشمس كوكب.,,,,,,,false,,1,Easy,Remember,,,,\r\n" +
    'short,"اكتب مفرد ""أقلام""",,,,,,,,قلم,1,Medium,Apply,,,,\r\n' +
    'fill,"أنا ___ طالب.",,,,,,,,,1,Easy,Apply,,,,\r\n';
  return (
    <div className="panel stack question-bank">
      <div className="row between">
        <h2>
          <Upload /> {tx("Import questions")}
        </h2>
        <button type="button" onClick={() => done(bank?.id)}>
          <ArrowRight /> {tx("Back")}
        </button>
      </div>
      <p>
        {tx(
          "Import a CSV file (from the template or a bank export) or a JSON export from another bank. Every question is checked before it is added.",
        )}
      </p>
      <div className="columns">
        <label>
          {tx("Add to bank")}
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} ({(b.bankItems || []).length})
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("File")}
          <input
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              fail("");
              keep(null);
              if (!f) return;
              try {
                const text = await f.text();
                const list = /\.json$/i.test(f.name)
                  ? JSON.parse(text)
                  : fromCsv(text);
                const items = Array.isArray(list) ? list : list.items;
                if (!Array.isArray(items) || !items.length)
                  throw Error("No questions found in this file.");
                keep(items.map((x: any) => ({ ...x, id: "" })));
              } catch (x: any) {
                fail(tx(x.message));
              }
            }}
          />
        </label>
      </div>
      <div>
        <button
          type="button"
          className="plain"
          onClick={() =>
            download(
              "question-bank-template.csv",
              "\uFEFF" + template,
              "text/csv;charset=utf-8",
            )
          }
        >
          <FileText /> {tx("Download the CSV template")}
        </button>
      </div>
      {!banks.length && <p className="notice">{tx("Create a bank first.")}</p>}
      {problem && <p role="alert">{problem}</p>}
      {found && into && (
        <div className="stack">
          <p className="notice">
            {found.length} {tx("questions ready to add to")} «{into.title}».
          </p>
          <ol dir="auto" className="import-list">
            {found.slice(0, 50).map((q, i) => (
              <li key={i}>
                <span className="tag">
                  {tx(kindLabels[(q.type || "single") as Kind] || q.type)}
                </span>{" "}
                {q.prompt}
              </li>
            ))}
          </ol>
          <div className="row">
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={async () => {
                const ok = await save(into, [
                  ...(into.bankItems || []),
                  ...found,
                ]);
                if (ok) done(into.id);
              }}
            >
              {tx("Add to bank")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Exporter({ banks, done }: { banks: Row[]; done: () => void }) {
  const [which, setWhich] = useState("");
  const [format, setFormat] = useState("csv");
  const chosen = which ? banks.filter((b) => b.id === which) : banks;
  return (
    <div className="panel stack question-bank">
      <div className="row between">
        <h2>
          <Download /> {tx("Export questions")}
        </h2>
        <button type="button" onClick={done}>
          <ArrowRight /> {tx("Back")}
        </button>
      </div>
      <div className="columns">
        <label>
          {tx("Bank")}
          <select value={which} onChange={(e) => setWhich(e.target.value)}>
            <option value="">{tx("All banks")}</option>
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} ({(b.bankItems || []).length})
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Format")}
          <select value={format} onChange={(e) => setFormat(e.target.value)}>
            <option value="csv">
              {tx("CSV for Excel, with answers, explanations and details")}
            </option>
            <option value="json">
              {tx("JSON, for importing into another bank")}
            </option>
          </select>
        </label>
      </div>
      <div>
        <button
          type="button"
          className="primary"
          disabled={!chosen.some((b) => (b.bankItems || []).length)}
          onClick={() => {
            const items = chosen.flatMap((b) => b.bankItems || []);
            const name = which ? fileName(chosen[0].title) : "question-banks";
            if (format === "json")
              download(
                name + ".json",
                JSON.stringify(
                  {
                    banks: chosen.map((b) => ({
                      title: b.title,
                      program: b.program,
                      level: b.level,
                      body: b.body,
                    })),
                    items,
                  },
                  null,
                  2,
                ),
                "application/json",
              );
            else
              download(name + ".csv", toCsv(items), "text/csv;charset=utf-8");
          }}
        >
          <Download /> {tx("Download")}
        </button>
      </div>
      <small>
        {tx(
          "Exports include the correct answers. Keep them away from learners.",
        )}
      </small>
    </div>
  );
}

function PaperMaker({
  banks,
  bank,
  done,
}: {
  banks: Row[];
  bank?: Row;
  done: () => void;
}) {
  const [id, setId] = useState(bank?.id || banks[0]?.id || "");
  const source = banks.find((b) => b.id === id);
  const [s, set] = useState({
    title: "",
    school: "UMA Academy",
    subject: "",
    grade: "",
    date: "",
    duration: "",
    total: 100,
    versions: 1,
    difficulty: "",
    type: "",
    count: 0,
    shuffleQuestions: true,
    shuffleAnswers: true,
    answerKey: true,
    bubbleSheet: false,
    hints: false,
    template: "formal" as PaperSettings["template"],
    accent: "#104f3b",
  });
  const put = (patch: Partial<typeof s>) => set({ ...s, ...patch });
  const pool = (source?.bankItems || []).filter(
    (q) =>
      (!s.difficulty || q.difficulty === s.difficulty) &&
      (!s.type || q.type === s.type),
  );
  const rtl = !/^[\x00-\x7F]*$/.test((pool[0]?.prompt || "") + s.title);
  return (
    <div className="stack question-bank">
      <div className="panel row between bank-head">
        <div>
          <h2>
            <Printer /> {tx("Exam generator")}
          </h2>
          <small>
            {tx(
              "Create a ready-to-print exam paper with several versions and an answer key",
            )}
          </small>
        </div>
        <button type="button" onClick={done}>
          <ArrowRight /> {tx("Back")}
        </button>
      </div>
      <div className="bank-body">
        <div className="stack">
          <div className="panel stack">
            <h3>{tx("Exam details and header")}</h3>
            <div className="columns">
              <label>
                {tx("Question bank")}
                <select value={id} onChange={(e) => setId(e.target.value)}>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({(b.bankItems || []).length})
                    </option>
                  ))}
                </select>
              </label>
              {(
                [
                  ["title", "Exam title", "e.g. End of term exam"],
                  ["school", "School or centre", ""],
                  ["subject", "Subject", "e.g. Arabic language"],
                  ["grade", "Class or level", "e.g. Level one"],
                  ["duration", "Time allowed", "e.g. 45 minutes"],
                ] as const
              ).map(([k, label, hint]) => (
                <label key={k}>
                  {tx(label)}
                  <input
                    dir="auto"
                    value={s[k]}
                    placeholder={hint ? tx(hint) : ""}
                    onChange={(e) => put({ [k]: e.target.value })}
                  />
                </label>
              ))}
              <label>
                {tx("Exam date")}
                <input
                  type="date"
                  value={s.date}
                  onChange={(e) => put({ date: e.target.value })}
                />
              </label>
              <label>
                {tx("Total marks")}
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={s.total}
                  onChange={(e) =>
                    put({ total: Number(e.target.value) || 100 })
                  }
                />
              </label>
            </div>
          </div>
          <div className="panel stack">
            <h3>{tx("Versions and selection")}</h3>
            <div className="columns">
              <label>
                {tx("Number of versions")}
                <select
                  value={s.versions}
                  onChange={(e) => put({ versions: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tx("Difficulty")}
                <select
                  value={s.difficulty}
                  onChange={(e) => put({ difficulty: e.target.value })}
                >
                  <option value="">{tx("All levels")}</option>
                  {difficulties.map((d) => (
                    <option key={d} value={d}>
                      {tx(d)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tx("Question type")}
                <select
                  value={s.type}
                  onChange={(e) => put({ type: e.target.value })}
                >
                  <option value="">{tx("All types")}</option>
                  {(Object.keys(kindLabels) as Kind[]).map((k) => (
                    <option key={k} value={k}>
                      {tx(kindLabels[k])}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tx("Number of questions")} ({pool.length} {tx("available")})
                <input
                  type="number"
                  min={0}
                  max={pool.length}
                  value={s.count || ""}
                  placeholder={tx("All")}
                  onChange={(e) => put({ count: Number(e.target.value) || 0 })}
                />
              </label>
            </div>
            {(
              [
                ["shuffleQuestions", "Shuffle questions in each version"],
                ["shuffleAnswers", "Shuffle answer choices"],
                ["answerKey", "Include an answer key with explanations"],
                ["bubbleSheet", "Include a separate answer sheet"],
                ["hints", "Print hints under questions"],
              ] as const
            ).map(([k, label]) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={s[k]}
                  onChange={(e) => put({ [k]: e.target.checked })}
                />{" "}
                {tx(label)}
              </label>
            ))}
          </div>
        </div>
        <aside className="stack">
          <div className="panel stack">
            <h3>{tx("Exam design")}</h3>
            {(
              [
                ["formal", "Formal", "Official school layout"],
                ["modern", "Modern", "Clean cards with an accent line"],
                ["quick", "Quick quiz", "One compact page"],
              ] as const
            ).map(([k, label, note]) => (
              <button
                type="button"
                key={k}
                className={
                  "design-card" + (s.template === k ? " selected" : "")
                }
                onClick={() => put({ template: k })}
              >
                <b>{tx(label)}</b>
                <small>{tx(note)}</small>
              </button>
            ))}
            <label>
              {tx("Accent colour")}
              <input
                type="color"
                value={s.accent}
                onChange={(e) => put({ accent: e.target.value })}
              />
            </label>
            <button
              type="button"
              className="primary"
              disabled={!pool.length || !s.title.trim()}
              onClick={() => {
                const take = s.count
                  ? [...pool].sort(() => Math.random() - 0.5).slice(0, s.count)
                  : pool;
                const html = examPaper(
                  take.map((q) => ({
                    ...q,
                    image: q.image
                      ? new URL(q.image, location.origin).href
                      : "",
                  })),
                  {
                    ...s,
                    dir: rtl ? "rtl" : "ltr",
                    labels: Object.fromEntries(
                      Object.entries({
                        version: "Version",
                        date: "Date",
                        duration: "Time",
                        total: "Total marks",
                        name: "Name",
                        cls: "Class",
                        score: "Score",
                        marks: "marks",
                        true: "True",
                        false: "False",
                        hint: "Hint",
                        teacher: "Teacher marks this answer",
                        sheet: "Answer sheet",
                        key: "Answer key",
                        print: "Print or save as PDF",
                      }).map(([k, v]) => [k, rtl ? arPaper[v] || v : v]),
                    ),
                  },
                  Date.now() % 100000,
                );
                const url = URL.createObjectURL(
                  new Blob([html], { type: "text/html" }),
                );
                window.open(url, "_blank");
                setTimeout(() => URL.revokeObjectURL(url), 60000);
              }}
            >
              <Printer /> {tx("Create exam paper")}
            </button>
            {!s.title.trim() && (
              <small>{tx("Write the exam title first.")}</small>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
// The paper follows the language of its questions, whatever the interface.
const arPaper: Record<string, string> = {
  Version: "نموذج",
  Date: "التاريخ",
  Time: "الزمن",
  "Total marks": "الدرجة الكلية",
  Name: "الاسم",
  Class: "الفصل",
  Score: "الدرجة",
  marks: "درجة",
  True: "صح",
  False: "خطأ",
  Hint: "تلميح",
  "Teacher marks this answer": "يصححها المعلم",
  "Answer sheet": "ورقة الإجابة",
  "Answer key": "نموذج الإجابة",
  "Print or save as PDF": "طباعة أو حفظ PDF",
};

function Factory({
  bank,
  rows,
  busy,
  save,
  done,
}: {
  bank: Row;
  rows: Row[];
  busy: boolean;
  save: (b: Row, items: BankItem[]) => Promise<boolean>;
  done: () => void;
}) {
  const [brief, setBrief] = useState({
    topic: bank.title,
    count: 10,
    types: ["single", "truefalse"] as string[],
    difficulty: "",
    language: /[\u0600-\u06FF]/.test(bank.title) ? "ar" : "en",
    source: "",
    tag: "",
  });
  const [result, keep] = useState<{
    sample: boolean;
    items: BankItem[];
  } | null>(null);
  const [chosen, choose] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [range, setRange] = useState({ from: "1", to: "30" });
  const [working, work] = useState(false);
  const [problem, fail] = useState("");
  return (
    <div className="stack question-bank">
      <div className="panel row between bank-head">
        <div>
          <h2>
            <Sparkles /> {tx("Question factory")}
          </h2>
          <small dir="auto">{bank.title}</small>
        </div>
        <button type="button" onClick={done}>
          <ArrowRight /> {tx("Back to the bank")}
        </button>
      </div>
      <div className="panel stack">
        <small>
          {tx(
            "The assistant proposes questions with answers, explanations and hints. Each one passes the same checks as a question you write. Choose which to add.",
          )}
        </small>
        <div className="columns">
          <label>
            {tx("Topic")}
            <input
              dir="auto"
              maxLength={300}
              value={brief.topic}
              onChange={(e) => setBrief({ ...brief, topic: e.target.value })}
            />
          </label>
          <label>
            {tx("Number of questions")}
            <input
              type="number"
              min={3}
              max={20}
              value={brief.count}
              onChange={(e) =>
                setBrief({ ...brief, count: Number(e.target.value) })
              }
            />
          </label>
          <label>
            {tx("Difficulty")}
            <select
              value={brief.difficulty}
              onChange={(e) =>
                setBrief({ ...brief, difficulty: e.target.value })
              }
            >
              <option value="">{tx("Mixed")}</option>
              {difficulties.map((d) => (
                <option key={d} value={d}>
                  {tx(d)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tx("Language")}
            <select
              value={brief.language}
              onChange={(e) => setBrief({ ...brief, language: e.target.value })}
            >
              <option value="ar">العربية</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            {tx("Tag for these questions")} {tx("(optional)")}
            <input
              dir="auto"
              value={brief.tag}
              onChange={(e) => setBrief({ ...brief, tag: e.target.value })}
            />
          </label>
        </div>
        <fieldset className="row">
          <legend>{tx("Question types")}</legend>
          {(["single", "multiple", "truefalse", "short", "fill"] as Kind[]).map(
            (k) => (
              <label className="check" key={k}>
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={brief.types.includes(k)}
                  onChange={(e) =>
                    setBrief({
                      ...brief,
                      types: e.target.checked
                        ? [...brief.types, k]
                        : brief.types.filter((x) => x !== k),
                    })
                  }
                />{" "}
                {tx(kindLabels[k])}
              </label>
            ),
          )}
        </fieldset>
        <div className="source-pick">
          <label>
            {tx("Take the text from a lesson")}
            <select
              value=""
              onChange={(e) => {
                const l = rows.find((r) => r.id === e.target.value);
                if (!l) return;
                const text = (l.body || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
                setBrief({ ...brief, source: text.slice(0, 6000), topic: brief.topic || l.title });
                setNote(text ? "" : tx("This lesson has no text; choose another or upload a PDF."));
              }}
            >
              <option value="">{tx("Choose a lesson…")}</option>
              {rows
                .filter((r) => r.kind === "course")
                .map((c) => {
                  const lessons = rows.filter((l) => l.kind === "lesson" && l.course === c.id);
                  return lessons.length ? (
                    <optgroup key={c.id} label={c.title}>
                      {lessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
            </select>
          </label>
          <label>
            {tx("Or upload a PDF")}
            <input
              type="file"
              accept="application/pdf"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setNote(tx("Reading the PDF…"));
                try {
                  const { pdfText } = await import("./PdfView");
                  const { text, pages } = await pdfText(f, Number(range.from) || 1, Number(range.to) || 30);
                  setBrief({ ...brief, source: text.slice(0, 6000) });
                  setNote(
                    text
                      ? tx("Text taken from the PDF") + " (" + pages + " " + tx("pages") + "). " + tx("Check it below before generating.")
                      : tx("No text found: the PDF may be scanned pictures."),
                  );
                } catch {
                  setNote(tx("The PDF could not be read."));
                }
              }}
            />
          </label>
          <label>
            {tx("Pages")}
            <span className="row">
              <input type="number" min={1} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} aria-label={tx("From page")} />
              <input type="number" min={1} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} aria-label={tx("To page")} />
            </span>
          </label>
        </div>
        {note && <small className="hint">{note}</small>}
        <label>
          {tx("Lesson text or notes to base the questions on")}{" "}
          {tx("(optional)")}
          <textarea
            dir="auto"
            rows={5}
            maxLength={6000}
            value={brief.source}
            onChange={(e) => setBrief({ ...brief, source: e.target.value })}
          />
        </label>
        <div>
          <button
            type="button"
            className="primary"
            disabled={working || !brief.topic.trim() || !brief.types.length}
            onClick={async () => {
              work(true);
              fail("");
              try {
                const r = await ai({
                  task: "questions",
                  ...brief,
                  program: bank.program,
                  level: bank.level,
                });
                keep(r);
                choose(r.items.map((x: BankItem) => x.id));
              } catch (e: any) {
                fail(tx(e.message));
              } finally {
                work(false);
              }
            }}
          >
            <Sparkles />{" "}
            {working
              ? tx("Writing questions… this can take a minute")
              : result
                ? tx("Generate again")
                : tx("Generate questions")}
          </button>
        </div>
        {problem && <p role="alert">{problem}</p>}
      </div>
      {result && (
        <div className="panel stack">
          {result.sample && (
            <p className="notice">
              {tx(
                "Sample questions: the AI key is not set up yet, so these are placeholders for trying the screens.",
              )}
            </p>
          )}
          {result.items.map((q) => (
            <label className="question-card factory-item" key={q.id}>
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={chosen.includes(q.id)}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [...chosen, q.id]
                      : chosen.filter((x) => x !== q.id),
                  )
                }
              />
              <div className="stack">
                <div className="row">
                  <span className="tag">{tx(kindLabels[q.type as Kind])}</span>
                  {q.difficulty && (
                    <span className={"tag level-" + q.difficulty}>
                      {tx(q.difficulty)}
                    </span>
                  )}
                  {q.bloom && <span className="tag">{tx(q.bloom)}</span>}
                </div>
                <b dir="auto">{q.prompt}</b>
                {(q.options || []).length > 0 && (
                  <ol className="opts" dir="auto">
                    {q.options!.map((o, k) => (
                      <li
                        key={k}
                        className={
                          (
                            Array.isArray(q.correct)
                              ? q.correct.includes(k)
                              : q.correct === k
                          )
                            ? "right"
                            : ""
                        }
                      >
                        {o}
                      </li>
                    ))}
                  </ol>
                )}
                {q.type === "truefalse" && (
                  <small>
                    {tx("Answer")}: <b className={q.correct === 0 ? "tf-yes" : "tf-no"} title={tx(q.correct === 0 ? "True" : "False")}>{q.correct === 0 ? "✓" : "✗"}</b>
                  </small>
                )}
                {(q.type === "short" || q.type === "fill") && (
                  <small dir="auto">
                    {tx("Answer")}: {JSON.stringify(q.accepted)}
                  </small>
                )}
                {q.explanation && <small dir="auto">{q.explanation}</small>}
              </div>
            </label>
          ))}
          <div>
            <button
              type="button"
              className="primary"
              disabled={busy || !chosen.length}
              onClick={async () => {
                const ok = await save(bank, [
                  ...(bank.bankItems || []),
                  ...result.items
                    .filter((x) => chosen.includes(x.id))
                    .map((x) => ({ ...x, id: "" })),
                ]);
                if (ok) done();
              }}
            >
              <Plus /> {tx("Add to bank")} ({chosen.length})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function QuizFromBank({
  bank,
  picked,
  rows,
  busy,
  send,
  done,
}: {
  bank: Row;
  picked: string[];
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const items = (bank.bankItems || []).filter((q) => picked.includes(q.id));
  const courses = rows.filter(
    (r) => r.kind === "course" && r.status === "Published",
  );
  const passages = [...new Set(items.map((q) => q.passage).filter(Boolean))];
  const tooLong = items.length > 50;
  return (
    <form
      className="panel stack question-bank"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        const ok = await send({
          action: "create",
          kind: "quiz",
          course: f.course,
          title: f.title,
          // Reading passages travel with their questions and show formatted
          // above them, so the instructions stay as written.
          body: String(f.body || "") || bank.title,
          mode: f.mode,
          minutes: f.minutes,
          pass: f.pass,
          reveal: f.reveal === "on",
          shuffle: f.shuffle === "on",
          questions: items.map(quizPayload),
        });
        if (ok) done();
      }}
    >
      <div className="row between">
        <h2>
          <ClipboardList /> {tx("Create a quiz from the bank")}
        </h2>
        <button type="button" onClick={done}>
          <ArrowRight /> {tx("Back to the bank")}
        </button>
      </div>
      <p>
        {items.length} {tx("questions")} ·{" "}
        {items.reduce((n, q) => n + q.points, 0)} {tx("points")}
        {passages.length
          ? " · " + tx("Reading passages show above their questions.")
          : ""}
      </p>
      {tooLong && (
        <p role="alert">
          {tx("A quiz holds up to 50 questions. Select fewer.")}
        </p>
      )}
      <div className="columns">
        <label>
          {tx("Course")}
          <select name="course" required>
            <option value="">{tx("Choose a published course")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Quiz title")}
          <input
            name="title"
            required
            maxLength={160}
            dir="auto"
            defaultValue={bank.title}
          />
        </label>
        <label>
          {tx("Exam type")}
          <select name="mode" defaultValue="Quiz">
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
        <label>
          {tx("Time limit in minutes")} {tx("(optional)")}
          <input name="minutes" type="number" min={0} max={600} />
        </label>
        <label>
          {tx("Pass mark %")} {tx("(optional)")}
          <input name="pass" type="number" min={0} max={100} />
        </label>
      </div>
      <label>
        {tx("Instructions")} {tx("(optional)")}
        <textarea name="body" rows={2} maxLength={2000} dir="auto" />
      </label>
      <label className="check">
        <input type="checkbox" name="reveal" style={{ width: "auto" }} />{" "}
        {tx("Show correct answers after submission")}
      </label>
      <label className="check">
        <input
          type="checkbox"
          name="shuffle"
          defaultChecked
          style={{ width: "auto" }}
        />{" "}
        {tx("Shuffle questions and options")}
      </label>
      <div className="row">
        <button
          className="primary"
          disabled={busy || tooLong || !items.length || !courses.length}
        >
          {tx("Create quiz")}
        </button>
      </div>
      {!courses.length && <small>{tx("Publish a course first.")}</small>}
    </form>
  );
}

// The question as a learner will see it, for the editor's live preview.
function previewOf(q: EditableQuestion): Question {
  const type = (q.type ?? "single") as Kind;
  const base = { type, prompt: q.prompt, html: q.html, points: q.points ?? 1 } as Question;
  if (type === "single" || type === "multiple") return { ...base, options: q.options.map((o, i) => o || "…" + (i + 1)) };
  if (type === "truefalse") return { ...base, options: ["True · صح", "False · خطأ"] };
  if (type === "wordbank") {
    const words = [...(q.answers || []), ...(q.distractors || [])].map((w) => w.trim()).filter(Boolean);
    // A steady mix (not the author's order), so the preview does not jump.
    return { ...base, options: words.map((w, i) => [w, (i * 7919) % 101] as const).sort((x, y) => x[1] - y[1]).map((x) => x[0]) };
  }
  if (type === "matching")
    return { ...base, items: (q.pairs || []).map((p) => p.left || "…"), options: (q.pairs || []).map((p) => p.right || "…").reverse() };
  if (type === "ordering") return { ...base, options: [...(q.items || [])].reverse() };
  return { ...base, options: [] };
}

// General exams: one exam over several units of a level, its questions
// drawn from the units' banks (all of a bank, or a random number). It is
// not tied to a lesson: learners find it under Quizzes, while the unit
// quizzes stay inside the level's curriculum.
function GeneralExams({
  banks,
  rows,
  busy,
  send,
  done,
}: {
  banks: Row[];
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const courses = rows.filter((r) => r.kind === "course" && r.status === "Published");
  const exams = rows
    .filter((r) => r.kind === "quiz" && !r.ref)
    .sort((a, b) => b.created.localeCompare(a.created));
  const [making, setMaking] = useState(false);
  const [course, setCourse] = useState("");
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState("Unit test");
  const [minutes, setMinutes] = useState("");
  const [pass, setPass] = useState("");
  const [attempts, setAttempts] = useState("1");
  const [reveal, setReveal] = useState(false);
  const [query, setQuery] = useState("");
  // Per bank: how many of its questions (0 = not in the exam).
  const [take, setTake] = useState<Record<string, number>>({});
  const c = courses.find((x) => x.id === course);
  const listed = banks
    .filter((b) => (b.bankItems || []).length)
    .filter((b) => !query.trim() || (b.title + " " + (b.level || "") + " " + (b.program || "")).toLowerCase().includes(query.trim().toLowerCase()))
    // The level's own banks first.
    .sort((a, b) => Number(!!c && b.level === c.level) - Number(!!c && a.level === c.level) || a.title.localeCompare(b.title));
  const chosen = Object.entries(take).filter(([, n]) => n > 0);
  const total = chosen.reduce((n, [, k]) => n + k, 0);
  const courseTitle = (id?: string) => courses.find((x) => x.id === id)?.title || rows.find((x) => x.id === id)?.title || "—";
  const build = () => {
    const out: BankItem[] = [];
    for (const [id, n] of chosen) {
      const items = [...(banks.find((b) => b.id === id)?.bankItems || [])];
      // A random selection when fewer than all are asked for.
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
      }
      out.push(...items.slice(0, n));
    }
    return out;
  };
  return (
    <div className="stack question-bank general-exams">
      <div className="panel row between bank-head">
        <div>
          <h2>
            <Award /> {tx("General exams")}
          </h2>
          <small>{tx("An exam over several units of a level, from the banks. Unit quizzes stay inside the curriculum.")}</small>
        </div>
        <div className="row">
          <button type="button" onClick={done}>
            <ArrowRight /> {tx("Back to the banks")}
          </button>
          {!making && (
            <button type="button" className="primary" onClick={() => setMaking(true)}>
              <Plus /> {tx("New general exam")}
            </button>
          )}
        </div>
      </div>
      {making && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const questions = build();
            const ok = await send({
              action: "create",
              kind: "quiz",
              course,
              title: title.trim(),
              body: tx("Answer the questions, then submit."),
              mode,
              minutes,
              pass,
              maxAttempts: attempts,
              reveal,
              shuffle: true,
              questions: questions.map(quizPayload),
            });
            if (ok) {
              setMaking(false);
              setTake({});
              setTitle("");
            }
          }}
        >
          <div className="columns">
            <label>
              {tx("Level")}
              <select required value={course} onChange={(e) => setCourse(e.target.value)}>
                <option value="">{tx("Choose a published course")}</option>
                {courses.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx("Exam title")}
              <input required maxLength={160} dir="auto" value={title} placeholder={tx("e.g. Units 1–4 exam")} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              {tx("Exam type")}
              <select value={mode} onChange={(e) => setMode(e.target.value)}>
                {["Unit test", "Midterm", "Final exam", "Placement test", "Quiz"].map((m) => (
                  <option key={m} value={m}>
                    {tx(m)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx("Time limit in minutes")} {tx("(optional)")}
              <input type="number" min={0} max={600} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
            <label>
              {tx("Pass mark %")} {tx("(optional)")}
              <input type="number" min={0} max={100} value={pass} onChange={(e) => setPass(e.target.value)} />
            </label>
            <label>
              {tx("Attempts allowed")}
              <input type="number" min={1} max={50} value={attempts} onChange={(e) => setAttempts(e.target.value)} />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" style={{ width: "auto" }} checked={reveal} onChange={(e) => setReveal(e.target.checked)} /> {tx("Show correct answers after submission")}
          </label>
          <h3>{tx("Units (banks) in the exam")}</h3>
          <label className="search">
            <Search />
            <input placeholder={tx("Search banks")} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <div className="ge-banks">
            {listed.map((b) => {
              const n = (b.bankItems || []).length;
              const k = take[b.id] || 0;
              return (
                <div key={b.id} className={"ge-bank" + (k ? " on" : "")}>
                  <label className="check">
                    <input type="checkbox" style={{ width: "auto" }} checked={k > 0} onChange={(e) => setTake({ ...take, [b.id]: e.target.checked ? n : 0 })} />
                    <span>
                      <b dir="auto">{b.title}</b>
                      <small>
                        {[b.program && tx(b.program), b.level].filter(Boolean).join(" · ")} · {n} {tx("questions")}
                      </small>
                    </span>
                  </label>
                  {k > 0 && (
                    <label className="ge-count">
                      {tx("Questions")}
                      <input type="number" min={1} max={n} value={k} onChange={(e) => setTake({ ...take, [b.id]: Math.max(1, Math.min(n, Math.trunc(+e.target.value) || 1)) })} />
                      <small>/ {n}</small>
                    </label>
                  )}
                </div>
              );
            })}
            {!listed.length && <p className="empty">{tx("No banks with questions yet")}</p>}
          </div>
          <p>
            <b>{total}</b> {tx("questions")} {tx("from")} <b>{chosen.length}</b> {tx("units")}
            {total > 50 && <span role="alert"> · {tx("A quiz holds up to 50 questions. Select fewer.")}</span>}
          </p>
          <div className="row">
            <button className="primary" disabled={busy || !course || !title.trim() || !total || total > 50}>
              <Plus /> {tx("Create the exam")}
            </button>
            <button type="button" onClick={() => setMaking(false)}>
              {tx("Cancel")}
            </button>
          </div>
        </form>
      )}
      <div className="stat-row">
        {(
          [
            ["General exams", exams.length, Award],
            ["Levels", new Set(exams.map((x) => x.course)).size, Layers],
            ["Total questions", exams.reduce((n, x) => n + (x.questions?.length || 0), 0), CircleHelp],
          ] as [string, number, any][]
        ).map(([label, n, Icon]) => (
          <div className="stat" key={label}>
            <i>
              <Icon />
            </i>
            <span>
              <b>{n}</b>
              <small>{tx(label)}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="panel">
        <table>
          <thead>
            <tr>
              <th>{tx("Exam")}</th>
              <th>{tx("Level")}</th>
              <th>{tx("Exam type")}</th>
              <th>{tx("Questions")}</th>
              <th>{tx("Time limit in minutes")}</th>
              <th>{tx("Created")}</th>
            </tr>
          </thead>
          <tbody>
            {exams.map((x) => (
              <tr key={x.id}>
                <td dir="auto">
                  <b>{x.title}</b>
                </td>
                <td dir="auto">{courseTitle(x.course)}</td>
                <td>{tx(x.mode || "Quiz")}</td>
                <td>{x.questions?.length || 0}</td>
                <td>{x.minutes || "—"}</td>
                <td>{x.created.slice(0, 10)}</td>
              </tr>
            ))}
            {!exams.length && (
              <tr>
                <td colSpan={6} className="empty">
                  {tx("No general exams yet")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <small className="muted">{tx("Edit, results and attempts: Assessment → Quizzes.")}</small>
      </div>
    </div>
  );
}
