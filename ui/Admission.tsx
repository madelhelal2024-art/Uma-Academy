"use client";
// A learner's file: the secretariat's lists and the file itself (details,
// documents, level test, group, state), the head's approval of levels, the
// family's requests to correct details, and what the family reads.
import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, FileText, FolderOpen, Trash2, Undo2, Upload, X } from "lucide-react";
import { tx, activeLocale } from "./i18n";
import { api } from "./api";
import { programs, roomLabel, type Row } from "../lib/domain";
import { CHANGE_FIELDS, DOC_TYPES, FILE_STATES, LEVELS, STAGES, TEST_MODES, admissions, childDocs, isChild, requiredDocs, type Admission } from "../lib/admission";
import { Form, Search, Table, byName, dayText, nameIn, words, type Field, type Person, type Send } from "./Parts";
import { groupsOf } from "./Rooms";

type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: Send };
const GOOD = ["Active", "Approved", "Graduated"], BAD = ["Suspended", "Withdrawn", "Returned", "Declined", "File incomplete"];
const LABEL: Record<string, string> = { Submitted: "Waiting for approval", Returned: "New test asked for", Registered: "In study" };
const Stage = ({ v }: { v: string }) => <span className={"tag " + (GOOD.includes(v) ? "ok" : BAD.includes(v) ? "off" : "Pending")}>{tx(LABEL[v] || v)}</span>;
const phoneOf = (rows: Row[], id?: string) => rows.find((r) => r.kind === "profile" && r.ref === id)?.phone || "";
// Whether the learner took the level test, by the newest result.
const tested = (a: Admission) => tx(!a.tests.length ? "Not tested yet" : a.tests[0].mode === TEST_MODES[1] ? TEST_MODES[1] : "Took the test");
const today = () => new Date().toLocaleDateString("en-CA");
const FileLink = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <a className="button" href={"/api/files/" + id} target="_blank" rel="noreferrer">
    <FileText /> {children}
  </a>
);
const COUNTRY: Field = { k: "country", label: "Nationality", optional: true };
const BORN: Field = { k: "born", label: "Date of birth", type: "date", optional: true, max: today() };

// Asked of learners under 18, by the date of birth on the form.
const forChild = (v: Record<string, any>) => isChild(v.born);
const CARE: Field[] = [
  { k: "emergency", label: CHANGE_FIELDS.emergency, optional: true, hint: "A name, how they are related, and a phone.", show: forChild },
  { k: "pickup", label: CHANGE_FIELDS.pickup, type: "area", optional: true, hint: "Names and how they are related.", show: forChild },
  { k: "health", label: CHANGE_FIELDS.health, type: "area", optional: true, hint: "Allergies or a condition the teacher must know in an emergency. Write “None” if there is none.", show: forChild },
];

// Sends the chosen file, then the record that names it.
function useUpload() {
  const [state, set] = useState("");
  return {
    state,
    run: async (file: File | null | undefined, then: (id?: string) => Promise<boolean>) => {
      if (!file) return then(undefined);
      set("loading");
      try {
        const form = new FormData();
        form.append("file", file);
        const { fileId } = await api(form);
        set("");
        return await then(fileId);
      } catch (e: any) {
        set(e.message);
        return false;
      }
    },
  };
}

// ── The secretariat ───────────────────────────────────────────────────────
export function LearnerFiles({ rows, users, me, busy, send }: Props) {
  const all = useMemo(() => admissions(rows), [rows]);
  const [only, setOnly] = useState("");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState("");
  const [extra, setExtra] = useState("");
  const current = all.find((a) => a.reg.student === open);
  if (current) return <LearnerFile a={current} rows={rows} users={users} me={me} busy={busy} send={send} close={() => setOpen("")} />;
  const word = find.trim().toLowerCase();
  const shown = all.filter(
    (a) =>
      (!only || (only === "missing" ? a.missing.length : a.stage === only)) &&
      (!word || (nameIn(users, a.reg.student) + " " + phoneOf(rows, a.reg.student)).toLowerCase().includes(word)),
  );
  const unfiled = users.filter((u) => u.role === "student" && u.enabled !== false && !all.some((a) => a.reg.student === u.id)).sort(byName);
  const lists: [string, string, number][] = [
    ["missing", "Details or documents missing", all.filter((a) => a.missing.length).length],
    ...STAGES.slice(1, 5).map((x): [string, string, number] => [x, x, all.filter((a) => a.stage === x).length]),
  ];
  return (
    <div className="stack">
      <div className="figures">
        {lists.map(([k, label, n]) => (
          <button key={k} type="button" className={"figure-btn" + (only === k ? " on" : "")} aria-pressed={only === k} onClick={() => setOnly(only === k ? "" : k)}>
            <small>{tx(label)}</small>
            <strong>{n}</strong>
          </button>
        ))}
      </div>
      <section className="panel stack">
        <div className="row between">
          <h2>{tx("Learner files")}</h2>
          <div className="row file-filter">
            <select aria-label={tx("Stage")} value={only} onChange={(e) => setOnly(e.target.value)}>
              <option value="">{tx("All stages")}</option>
              <option value="missing">{tx("Details or documents missing")}</option>
              {STAGES.map((x) => (
                <option key={x} value={x}>{tx(x)}</option>
              ))}
            </select>
            <Search value={find} set={setFind} label="Search by name or phone" />
          </div>
        </div>
        <Table
          head={["Learner", "Program", "Level test", "Approved level", "Stage", "Still missing", "Actions"]}
          empty="No learners in this list"
          rows={shown.map((a) => ({
            key: a.reg.id,
            cells: [
              <b dir="auto">{nameIn(users, a.reg.student)}</b>,
              tx(a.reg.program || "—"),
              tested(a),
              tx(a.reg.level || "—"),
              <Stage v={a.stage} />,
              a.missing.length ? <small>{a.missing.map((x) => tx(x)).join(activeLocale().startsWith("ar") ? "، " : ", ")}</small> : <Check aria-label={tx("Complete")} />,
              <button type="button" onClick={() => setOpen(a.reg.student!)} aria-label={tx("Open the file") + " · " + nameIn(users, a.reg.student)}>
                <FolderOpen /> {tx("Open the file")}
              </button>,
            ],
          }))}
        />
      </section>
      {!!unfiled.length && (
        <details className="panel" open={extra === "unfiled"} onToggle={(e) => setExtra((e.target as HTMLDetailsElement).open ? "unfiled" : "")}>
          <summary>{tx("Learners without a file")} · {unfiled.length}</summary>
          <Form
            fields={[{ k: "student", label: "Learner", type: "select", options: unfiled.map((u) => [u.id, u.name]) }]}
            label="Open a file" busy={busy}
            save={async (v) => {
              const ok = await send({ action: "fileOpen", student: v.student });
              if (ok) setOpen(v.student);
              return ok;
            }}
          />
        </details>
      )}
      {me.role === "admin" && <DocRules rows={rows} busy={busy} send={send} />}
    </div>
  );
}
function DocRules({ rows, busy, send }: { rows: Row[]; busy: boolean; send: Send }) {
  const [items, set] = useState(() => requiredDocs(rows));
  const [rules, setRules] = useState(() => childDocs(rows));
  const boxes = (legend: string, held: string[], put: (x: string[]) => void, fixed: string[] = []) => (
    <fieldset className="row doc-rules">
      <legend>{tx(legend)}</legend>
      {DOC_TYPES.filter((x) => x !== "Other" && !fixed.includes(x)).map((x) => (
        <label className="check" key={x}>
          <input type="checkbox" checked={held.includes(x)} onChange={(e) => put(e.target.checked ? [...held, x] : held.filter((y) => y !== x))} /> {tx(x)}
        </label>
      ))}
    </fieldset>
  );
  return (
    <details className="panel">
      <summary>{tx("Required documents")}</summary>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void send({ action: "docRules", items, rules }); }}>
        <p className="muted">{tx("A file stays incomplete until these are uploaded.")}</p>
        {boxes("From every learner", items, set)}
        {boxes("From learners under 18 as well", rules, setRules, items)}
        <div className="row"><button className="primary" disabled={busy}>{tx("Save")}</button></div>
      </form>
    </details>
  );
}

function LearnerFile({ a, rows, users, me, busy, send, close }: Props & { a: Admission; close: () => void }) {
  const { reg } = a;
  const Back = activeLocale().startsWith("ar") ? ArrowRight : ArrowLeft;
  const waiting = a.tests.some((t) => t.status === "Submitted");
  const parent = rows.filter((r) => r.kind === "guardian" && r.student === reg.student && r.status === "Active").map((r) => nameIn(users, r.ref));
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="row between">
          <h2 dir="auto">{nameIn(users, reg.student)}</h2>
          <button type="button" onClick={close}><Back /> {tx("Back to the list")}</button>
        </div>
        <div className="row">
          <Stage v={a.stage} />
          {reg.program && <span>{tx(reg.program)}</span>}
          {reg.level && <b>{tx(reg.level)}</b>}
          {!!parent.length && <span dir="auto">{tx("Parent")}: {parent.join(" · ")}</span>}
        </div>
        {reg.health && <p dir="auto">{tx(CHANGE_FIELDS.health)}: <b>{reg.health}</b></p>}
        {!!a.missing.length && <p className="notice-line">{tx("Still missing")}: {a.missing.map((x) => tx(x)).join(" · ")}</p>}
      </section>
      <section className="panel">
        <Form
          key={reg.updated} title="1 · Details" busy={busy} init={{ ...reg, phone: phoneOf(rows, reg.student) }}
          fields={[{ k: "program", label: "Program", type: "select", options: words(programs) }, BORN, COUNTRY, { k: "phone", label: "Phone", optional: true }, ...CARE]}
          save={(v) => send({ action: "fileSave", id: reg.id, ...v })}
        />
      </section>
      <Documents a={a} busy={busy} send={send} />
      <section className="panel stack">
        <h2>3 · {tx("Level test")}</h2>
        <Tests a={a} users={users} />
        {!reg.program ? (
          <p className="muted">{tx("Choose the learner's program first")}</p>
        ) : waiting ? (
          <p className="muted">{tx("The head of department is reviewing the level.")}</p>
        ) : (
          reg.status === "Registered" && <TestForm key={a.tests.length} student={reg.student!} busy={busy} send={send} again={!!reg.level} />
        )}
      </section>
      {reg.status === "Registered" && <Place a={a} rows={rows} admin={me.role === "admin"} busy={busy} send={send} />}
      <section className="panel stack">
        <h2>5 · {tx("The learner's state")}</h2>
        {reg.body && <p className="muted" dir="auto">{tx("Last reason")}: {reg.body}</p>}
        <Form
          key={reg.status} busy={busy} label="Change the state"
          fields={[
            { k: "status", label: "New state", type: "select", options: FILE_STATES.filter((x) => x !== reg.status).map((x) => [x, tx(LABEL[x] || x)]) },
            { k: "body", label: "Reason", hint: "The learner leaves their groups and the seats open. A suspended learner returns to the same groups when reactivated." },
          ]}
          save={(v) => send({ action: "fileState", id: reg.id, ...v })}
        />
      </section>
    </div>
  );
}
function Documents({ a, busy, send }: { a: Admission; busy: boolean; send: Send }) {
  const missing = DOC_TYPES.find((x) => a.missing.includes(x)) || DOC_TYPES[0];
  const [category, setCategory] = useState(missing);
  const up = useUpload();
  return (
    <section className="panel stack">
      <h2>2 · {tx("Documents")}</h2>
      <Table
        head={["Document", "File", "Date", "Actions"]} empty="No documents yet"
        rows={a.docs.map((r) => ({
          key: r.id,
          cells: [
            tx(r.category!), <FileLink id={r.file!}>{tx("View")}</FileLink>, dayText(r.created),
            <button type="button" disabled={busy} aria-label={tx("Remove") + " · " + tx(r.category!)} onClick={() => confirm(tx("Remove this document from the file?")) && send({ action: "docRemove", id: r.id })}><Trash2 /> {tx("Remove")}</button>,
          ],
        }))}
      />
      <form
        className="row account-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget, file = (form.elements.namedItem("paper") as HTMLInputElement).files?.[0];
          if (await up.run(file, (id) => send({ action: "docAdd", student: a.reg.student, category, file: id }))) form.reset();
        }}
      >
        <label>
          {tx("Document")}
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {DOC_TYPES.map((x) => <option key={x} value={x}>{tx(x)}</option>)}
          </select>
        </label>
        <label>
          {tx("File (PDF or picture, under 4 MB)")}
          <input name="paper" type="file" required accept="application/pdf,image/png,image/jpeg,image/webp" />
        </label>
        <button className="primary" disabled={busy || up.state === "loading"}><Upload /> {tx("Upload the document")}</button>
      </form>
      {up.state && up.state !== "loading" && <p role="alert" className="notice-line">{tx(up.state)}</p>}
      <small className="muted">{tx("Only the administration, the secretariat, the learner and their parents can open these documents.")}</small>
    </section>
  );
}
function Tests({ a, users }: { a: Admission; users: Person[] }) {
  return (
    <Table
      head={["Date", "Mark", "Proposed level", "Decision", "Decided by", "Notes", "File"]} empty="No level test yet"
      rows={a.tests.map((t) => ({
        key: t.id,
        cells: [
          dayText(t.start), t.score != null ? <bdi dir="ltr">{t.score}/100</bdi> : tx("Without a test"), tx(t.level!),
          <span><Stage v={t.status} />{t.approved && <small className="under">{tx(t.approved)}</small>}</span>,
          t.respondedAt ? <span dir="auto">{nameIn(users, t.teacher)}<small className="under">{dayText(t.respondedAt)}</small></span> : "—",
          <span dir="auto">{t.body || (!t.response && "—")}{t.response && <small className="under">{t.response}</small>}</span>,
          t.file ? <FileLink id={t.file}>{tx("Test paper")}</FileLink> : "—",
        ],
      }))}
    />
  );
}
function TestForm({ student, busy, send, again }: { student: string; busy: boolean; send: Send; again: boolean }) {
  const [paper, setPaper] = useState<File | null>(null);
  const [shown, show] = useState(!again);
  const up = useUpload();
  if (!shown) return <div className="row"><button type="button" onClick={() => show(true)}>{tx("Record another level test")}</button></div>;
  return (
    <>
      <label>
        {tx("Test paper (PDF or picture)")} {tx("(optional)")}
        <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => setPaper(e.target.files?.[0] || null)} />
      </label>
      <Form
        title="Record the result" label="Send for approval" busy={busy || up.state === "loading"} init={{ start: today() }}
        fields={[
          { k: "mode", label: "Way", type: "select", options: words(TEST_MODES) },
          { k: "score", label: "Mark out of 100", type: "number", min: 0, max: 100, step: "0.5", show: (v) => v.mode === TEST_MODES[0] },
          { k: "level", label: "Proposed level", type: "select", options: words(LEVELS) },
          { k: "start", label: "Date", type: "date", max: today() },
          { k: "body", label: "Notes", type: "area", optional: true, hint: "Without a test, write why: a learner moving from another school, for example." },
        ]}
        save={(v) => up.run(paper, (file) => send({ action: "levelTest", student, file, ...v }))}
      />
      {up.state && up.state !== "loading" && <p role="alert" className="notice-line">{tx(up.state)}</p>}
    </>
  );
}
function Place({ a, rows, admin, busy, send }: { a: Admission; rows: Row[]; admin: boolean; busy: boolean; send: Send }) {
  const { reg } = a;
  const [course, setCourse] = useState("");
  const groups = groupsOf(rows).filter((g) => !a.groups.includes(g.c.id));
  const fits = (g: (typeof groups)[number]) => g.c.program === reg.program;
  const ready = admin || !!reg.level || !!a.groups.length;
  const list = (g: (typeof groups)[number]) => (
    <option key={g.c.id} value={g.c.id} disabled={g.full}>
      {g.c.title}
      {g.c.level ? " · " + tx(g.c.level) : ""}
      {g.room ? " · " + tx("Classroom") + " " + roomLabel(g.room) + " · " + g.taken + "/" + g.room.capacity : ""}
      {g.full ? " · " + tx("Full") : ""}
    </option>
  );
  return (
    <section className="panel stack">
      <h2>4 · {tx("The group")}</h2>
      {a.groups.map((id) => <p key={id}><Check /> <b dir="auto">{rows.find((r) => r.kind === "course" && r.id === id)?.title || "—"}</b></p>)}
      {!ready ? (
        <p className="muted">{tx("The group opens after the head of department approves the level.")}</p>
      ) : (
        <form className="row account-form" onSubmit={async (e) => { e.preventDefault(); if (await send({ action: "create", kind: "enrollment", course, student: reg.student })) setCourse(""); }}>
          <label>
            {tx("Group")}
            <select required value={course} onChange={(e) => setCourse(e.target.value)}>
              <option value="">{tx("Choose…")}</option>
              <optgroup label={tx("The learner's program")}>
                {groups.filter(fits).sort((x, y) => Number(y.c.level === reg.level) - Number(x.c.level === reg.level)).map(list)}
              </optgroup>
              <optgroup label={tx("Other programs")}>{groups.filter((g) => !fits(g)).map(list)}</optgroup>
            </select>
          </label>
          <button className="primary" disabled={busy}>{tx("Place in the group")}</button>
        </form>
      )}
    </section>
  );
}

// ── The head of department ────────────────────────────────────────────────
export function LevelApprovals({ rows, users, busy, send }: Props) {
  const all = useMemo(() => admissions(rows), [rows]);
  const waiting = rows.filter((r) => r.kind === "leveltest" && r.status === "Submitted").sort((x, y) => x.created.localeCompare(y.created));
  return (
    <div className="stack">
      {!waiting.length && <section className="panel"><p className="empty">{tx("No levels are waiting for approval")}</p></section>}
      {waiting.map((t) => <Decide key={t.id} t={t} users={users} busy={busy} send={send} />)}
      <section className="panel stack">
        <h2>{tx("Where each learner stands")}</h2>
        <Table
          head={["Learner", "Program", "Last mark", "Approved level", "Stage", "Decided by", "Last change"]} empty="No learners in this list"
          rows={all.map((a) => {
            const done = a.tests.find((t) => t.respondedAt);
            return {
              key: a.reg.id,
              cells: [
                <b dir="auto">{nameIn(users, a.reg.student)}</b>, tx(a.reg.program || "—"),
                a.tests[0]?.score != null ? <bdi dir="ltr">{a.tests[0].score}/100</bdi> : "—",
                tx(a.reg.level || "—"), <Stage v={a.stage} />, <span dir="auto">{done ? nameIn(users, done.teacher) : "—"}</span>, dayText(a.reg.updated),
              ],
            };
          })}
        />
      </section>
    </div>
  );
}
function Decide({ t, users, busy, send }: { t: Row; users: Person[]; busy: boolean; send: Send }) {
  const [level, setLevel] = useState(t.level!);
  const [body, setBody] = useState("");
  const name = nameIn(users, t.student);
  const act = (decision: string) => send({ action: "levelDecide", id: t.id, decision, level, body });
  return (
    <section className="panel stack" aria-label={name}>
      <div className="row between">
        <h2 dir="auto">{name}</h2>
        {t.file && <FileLink id={t.file}>{tx("Test paper")}</FileLink>}
      </div>
      <div className="row">
        <span>{tx(t.program!)}</span>
        <b>{t.score != null ? <bdi dir="ltr">{t.score}/100</bdi> : tx("Without a test")}</b>
        <span>{tx("Proposed level")}: <b>{tx(t.level!)}</b></span>
        <span className="muted" dir="auto">{nameIn(users, t.author)} · {dayText(t.start)}</span>
      </div>
      {t.body && <p dir="auto">{t.body}</p>}
      <div className="columns">
        <label>
          {tx("Approved level")}
          <select value={level} onChange={(e) => setLevel(e.target.value)}>
            {LEVELS.map((x) => <option key={x} value={x}>{tx(x)}</option>)}
          </select>
        </label>
        <label>
          {tx("Notes")}
          <input dir="auto" maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
          <small className="muted">{tx("Needed when you change the level or ask for a new test.")}</small>
        </label>
      </div>
      <div className="row">
        <button type="button" className="primary" disabled={busy || (level !== t.level && !body.trim())} onClick={() => act("Approve")}><Check /> {tx("Approve the level")}</button>
        <button type="button" disabled={busy || !body.trim()} onClick={() => act("Return")}><Undo2 /> {tx("Ask for a new test")}</button>
      </div>
    </section>
  );
}

// ── Requests to correct details ───────────────────────────────────────────
const Changes = ({ r }: { r: Row }) => (
  <>
    {Object.entries(r.changes || {}).map(([k, v]) => (
      <span className="under-line" key={k}>{tx(CHANGE_FIELDS[k])}: <b dir="auto">{k === "born" ? dayText(v) : v}</b></span>
    ))}
  </>
);
export function DataRequests({ rows, users, busy, send }: Props) {
  const [no, setNo] = useState("");
  const list = rows.filter((r) => r.kind === "datachange").sort((a, b) => Number(b.status === "New") - Number(a.status === "New") || b.created.localeCompare(a.created));
  const now = (r: Row): Record<string, string | undefined> => {
    const reg = rows.find((x) => x.kind === "registration" && x.student === r.student);
    return { name: nameIn(users, r.student), phone: phoneOf(rows, r.student), born: reg?.born && dayText(reg.born), country: reg?.country, emergency: reg?.emergency, pickup: reg?.pickup, health: reg?.health };
  };
  return (
    <section className="panel stack">
      <h2>{tx("Data change requests")}</h2>
      {no && <Form key={no} title="Decline the request" label="Decline" busy={busy} cancel={() => setNo("")} fields={[{ k: "body", label: "Reason" }]} save={(v) => send({ action: "dataDecide", id: no, decision: "Decline", ...v })} />}
      <Table
        head={["Learner", "Asked by", "Present details", "Requested correction", "Reason", "Status", "Actions"]} empty="No requests yet"
        rows={list.map((r) => ({
          key: r.id,
          cells: [
            <b dir="auto">{nameIn(users, r.student)}</b>,
            <span dir="auto">{nameIn(users, r.author)}<small className="under">{dayText(r.created)}</small></span>,
            r.status === "New" ? <>{Object.keys(r.changes || {}).map((k) => <span className="under-line" key={k}>{tx(CHANGE_FIELDS[k])}: <span dir="auto">{now(r)[k] || "—"}</span></span>)}</> : "—",
            <Changes r={r} />, <span dir="auto">{r.body || "—"}</span>,
            <span><Stage v={r.status} />{r.response && <small className="under" dir="auto">{r.response}</small>}</span>,
            r.status === "New" ? (
              <span className="row tight">
                <button type="button" className="primary" disabled={busy} aria-label={tx("Approve") + " · " + nameIn(users, r.student)} onClick={() => send({ action: "dataDecide", id: r.id, decision: "Approve" })}><Check /> {tx("Approve")}</button>
                <button type="button" disabled={busy} aria-label={tx("Decline") + " · " + nameIn(users, r.student)} onClick={() => setNo(r.id)}><X /> {tx("Decline")}</button>
              </span>
            ) : "—",
          ],
        }))}
      />
    </section>
  );
}

// ── The learner, and the parents ──────────────────────────────────────────
export function MyFile({ rows, users, busy, send }: Props) {
  const all = useMemo(() => admissions(rows), [rows]);
  if (!all.length) return <section className="panel"><p className="empty">{tx("The academy has not opened a file here yet")}</p></section>;
  return <div className="stack">{all.map((a) => <MyOne key={a.reg.id} a={a} rows={rows} users={users} busy={busy} send={send} />)}</div>;
}
function MyOne({ a, rows, users, busy, send }: { a: Admission } & Omit<Props, "me">) {
  const { reg } = a;
  const [ask, setAsk] = useState(false);
  const asked = rows.filter((r) => r.kind === "datachange" && r.student === reg.student).sort((x, y) => y.created.localeCompare(x.created));
  const name = nameIn(users, reg.student), phone = phoneOf(rows, reg.student);
  const facts: [string, React.ReactNode][] = [
    ["Stage", <Stage v={a.stage} />], ["Program", tx(reg.program || "—")], ["Approved level", tx(reg.level || "—")],
    ["Date of birth", dayText(reg.born)], ["Nationality", <span dir="auto">{reg.country || "—"}</span>], ["Phone", <bdi dir="ltr">{phone || "—"}</bdi>],
    ...(["emergency", "pickup", "health"] as const).filter((k) => isChild(reg.born) || reg[k]).map((k): [string, React.ReactNode] => [CHANGE_FIELDS[k], <span dir="auto">{reg[k] || "—"}</span>]),
  ];
  return (
    <section className="panel stack">
      <h2 dir="auto">{name}</h2>
      <dl className="file-facts">{facts.map(([k, v]) => <div key={k}><dt>{tx(k)}</dt><dd>{v}</dd></div>)}</dl>
      {!!a.missing.length && <p className="notice-line">{tx("Still missing")}: {a.missing.map((x) => tx(x)).join(" · ")}. {tx("Please bring it to the secretariat.")}</p>}
      <h3>{tx("Documents")}</h3>
      <Table head={["Document", "File", "Date"]} empty="No documents yet" rows={a.docs.map((r) => ({ key: r.id, cells: [tx(r.category!), <FileLink id={r.file!}>{tx("View")}</FileLink>, dayText(r.created)] }))} />
      <h3>{tx("Data change requests")}</h3>
      {!!asked.length && <Table head={["Date", "Requested correction", "Status"]} empty="No requests yet" rows={asked.map((r) => ({ key: r.id, cells: [dayText(r.created), <Changes r={r} />, <span><Stage v={r.status} />{r.response && <small className="under" dir="auto">{r.response}</small>}</span>] }))} />}
      {ask ? (
        <Form
          title="Ask to correct details" label="Send the request" busy={busy} cancel={() => setAsk(false)} init={{ ...reg, name, phone, body: "" }}
          fields={[{ k: "name", label: "Full name" }, { k: "phone", label: "Phone", optional: true }, BORN, COUNTRY, ...CARE, { k: "body", label: "Reason", optional: true }]}
          save={({ body, ...changes }) => send({ action: "dataRequest", student: reg.student, changes, body })}
        />
      ) : (
        !asked.some((r) => r.status === "New") && <div className="row"><button type="button" onClick={() => setAsk(true)}>{tx("Ask to correct details")}</button></div>
      )}
    </section>
  );
}
