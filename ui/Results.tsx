"use client";
// Monthly results and level certificates: a group's marks, approval, the
// certificates it issues and sends, and the month's figures.
import { useEffect, useState } from "react";
import { Award, CheckCircle2, FileDown, MessageCircle, RotateCcw, Send as SendIcon } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { cairoMonth, programs, type Row } from "../lib/domain";
import { LEVELS } from "../lib/admission";
import { GRADES, gradeOf, plainName, readPasted, scaleOf } from "../lib/results";
import { Form, Table, Tiles, byName, dayText, nameIn, toExcel, words, type Person, type Send } from "./Parts";
import { certificatesPdf, downloadCertificates } from "./certificate";

type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: Send; mail?: boolean };
const months = () => {
  const d = new Date(cairoMonth(Date.now()) + "-01T00:00:00Z");
  return Array.from({ length: 13 }, (_, i) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
};
export const monthText = (m?: string) => (m ? new Date(m + "-15T12:00:00Z").toLocaleDateString(activeLocale(), { month: "long", year: "numeric" }) : "—");
const levelIn = (v?: string) => (v && LEVELS.includes(v) ? v : "");
export const certificateOf = (rows: Row[], result: Row) => rows.find((c) => c.kind === "certificate" && c.ref === result.id && c.status === "Issued");

export function CertificateButton({ c, name, label = "Certificate PDF" }: { c: Row; name: string; label?: string }) {
  const [busy, set] = useState(false);
  return (
    <button type="button" disabled={busy} aria-label={tx(label) + " · " + name} onClick={async () => { set(true); try { await downloadCertificates([{ c, name }]); } finally { set(false); } }}>
      <FileDown /> {tx(busy ? "Preparing…" : label)}
    </button>
  );
}

// The learner's and the parents' page: approved results only.
export function FamilyResults({ rows, users }: Props) {
  const list = rows.filter((r) => r.kind === "result").sort((a, b) => b.month!.localeCompare(a.month!));
  return (
    <section className="panel stack">
      <h2>{tx("Results and certificates")}</h2>
      <Table
        head={["Learner", "Month", "Program", "Mark", "Grade earned", "Certificate"]} empty="No results yet"
        rows={list.map((r) => {
          const c = certificateOf(rows, r);
          return { key: r.id, cells: [<b dir="auto">{r.title}</b>, monthText(r.month), <span>{tx(r.program!)}<small className="under">{tx(r.level!)}</small></span>, <bdi dir="ltr">{r.score}/100</bdi>, tx(r.category!), c ? <CertificateButton c={c} name={nameIn(users, r.student)} /> : "—"] };
        })}
      />
    </section>
  );
}

export default function Results({ rows, users, me, busy, send, mail }: Props) {
  const admin = me.role === "admin", approver = admin || me.role === "head";
  const [month, setMonth] = useState(months()[0]);
  const [program, setProgram] = useState("");
  const [picked, pick] = useState<string[]>([]);
  const [entry, setEntry] = useState("");
  const [again, setAgain] = useState<Row | null>(null);
  const [work, setWork] = useState("");
  const scale = scaleOf(rows), pass = scale[scale.length - 1];
  const all = rows.filter((r) => r.kind === "result" && r.month === month && (!program || r.program === program)).sort((a, b) => a.title.localeCompare(b.title));
  const marked = all.filter((r) => r.score != null), passed = marked.filter((r) => r.score! >= pass);
  const issued = all.map((r) => certificateOf(rows, r)).filter(Boolean) as Row[];
  const waiting = marked.filter((r) => r.status !== "Approved");
  const chosen = picked.filter((id) => waiting.some((r) => r.id === id));
  const nameFor = (c: Row) => nameIn(users, c.student) === "—" ? c.title : nameIn(users, c.student);
  const phones = (student?: string) => {
    const ids = [...rows.filter((r) => r.kind === "guardian" && r.student === student && r.status === "Active").map((r) => r.ref), student];
    return ids.map((id) => rows.find((r) => r.kind === "profile" && r.ref === id)?.phone).find(Boolean);
  };
  const deliver = async (list: Row[]) => {
    for (const [i, c] of list.entries()) {
      setWork(tx("Sending the certificates") + " " + (i + 1) + " / " + list.length);
      const { base64 } = await certificatesPdf([{ c, name: nameFor(c) }]);
      if (!(await send({ action: "certificateSend", id: c.id, pdf: base64 }))) break;
    }
    setWork("");
  };
  // Approval issues the certificates; the families are told in the platform
  // at once, and then each certificate is emailed by itself.
  const [sendAfter, setSendAfter] = useState<string[]>([]);
  const ready = sendAfter.length ? issued.filter((c) => sendAfter.includes(c.ref!) && !c.sentAt) : [];
  useEffect(() => {
    if (!ready.length || work) return;
    setSendAfter([]);
    void deliver(ready);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready.length, work]);
  const unsent = issued.filter((c) => !c.sentAt);
  const rate = (n: number, of: number) => (of ? Math.round((n * 100) / of) + "%" : "—");
  const teacher = me.role === "teacher";
  return (
    <div className="stack results-page">
      <section className="panel stack">
        <div className="row between">
          <h2>{tx("Results and certificates")}</h2>
          <div className="row file-filter">
            <select aria-label={tx("Month")} value={month} onChange={(e) => { setMonth(e.target.value); pick([]); }}>
              {months().map((m) => <option key={m} value={m}>{monthText(m)}</option>)}
            </select>
            <select aria-label={tx("Program")} value={program} onChange={(e) => { setProgram(e.target.value); pick([]); }}>
              <option value="">{tx("All programs")}</option>
              {programs.map((x) => <option key={x} value={x}>{tx(x)}</option>)}
            </select>
          </div>
        </div>
        <Tiles items={[["Records", all.length], ["Marked", marked.length], ["Passed", passed.length], ["Did not pass", marked.length - passed.length], ["Waiting for approval", waiting.length], ["Certificates issued", issued.length], ["Average mark", marked.length ? Math.round((marked.reduce((n, r) => n + r.score!, 0) * 10) / marked.length) / 10 : "—"], ["Pass rate", rate(passed.length, marked.length)]]} />
      </section>
      <MarkEntry key={month} month={month} entry={entry} setEntry={setEntry} rows={rows} users={users} busy={busy} send={send} />
      {again && (
        <section className="panel">
          <Form title="Reopen the result" label="Reopen" busy={busy} cancel={() => setAgain(null)} fields={[{ k: "reason", label: "Reason", hint: "The certificate is cancelled, and a new one is issued after the next approval." }]} save={(v) => send({ action: "resultReopen", id: again.id, ...v })} />
        </section>
      )}
      <section className="panel stack">
        <div className="row between">
          <h2>{monthText(month)}</h2>
          <div className="row">
            {approver && !!waiting.length && (
              <>
                <button type="button" onClick={() => pick(chosen.length === waiting.length ? [] : waiting.map((r) => r.id))}>{tx(chosen.length === waiting.length ? "Clear the selection" : "Select all waiting")}</button>
                <button type="button" className="primary" disabled={busy || !!work || !chosen.length} onClick={async () => { if (await send({ action: "resultsApprove", ids: chosen })) { if (mail) setSendAfter(chosen); pick([]); } }}>
                  <CheckCircle2 /> {tx("Approve and issue")} ({chosen.length})
                </button>
              </>
            )}
            {approver && mail && !!unsent.length && <button type="button" disabled={busy || !!work} onClick={() => deliver(unsent)}><SendIcon /> {tx("Email the unsent certificates")} ({unsent.length})</button>}
            {!!issued.length && <button type="button" disabled={!!work} onClick={async () => { try { await downloadCertificates(issued.map((c) => ({ c, name: nameFor(c) })), "certificates-" + month, (n) => setWork(tx("Preparing…") + " " + n + " / " + issued.length)); } finally { setWork(""); } }}><FileDown /> {tx("All certificates in one PDF")}</button>}
            <button type="button" disabled={!all.length} onClick={() => toExcel("results-" + month, ["Learner", "Level", "Program", "Mark", "Grade earned", "Notes", "Status", "Certificate number", "Issue date"], all.map((r) => { const c = certificateOf(rows, r); return [r.title, tx(r.level!), tx(r.program!), r.score ?? "", r.score == null ? "" : tx(r.category || gradeOf(r.score, scale)), r.body || "", tx(r.status === "Approved" ? "Approved" : "Waiting for approval"), c?.number || "", c?.start || ""]; }))}><FileDown /> {tx("Export to Excel")}</button>
          </div>
        </div>
        {work && <p role="status" className="notice-line">{work}</p>}
        {approver && !mail && <small className="muted">{tx("Families are told in the platform as soon as a result is approved. Sending by email starts once the email service is set up on the Integrations page.")}</small>}
        <Table
          head={[...(approver ? ["Select"] : []), "Learner", "Program", "Mark", "Grade earned", "Status", "Certificate", ...(approver ? ["Actions"] : [])]} empty="No results for this month yet"
          rows={all.map((r) => {
            const c = certificateOf(rows, r), done = r.status === "Approved", phone = c && phones(r.student);
            return {
              key: r.id,
              cells: [
                ...(approver ? [done || r.score == null ? "" : <input type="checkbox" aria-label={tx("Select") + " · " + r.title} checked={chosen.includes(r.id)} onChange={(e) => pick(e.target.checked ? [...chosen, r.id] : chosen.filter((x) => x !== r.id))} />] : []),
                <span className="name-cell" dir="auto"><b>{r.title}</b>{r.body && <small className="under">{r.body}</small>}</span>,
                <span>{tx(r.program!)}<small className="under">{tx(r.level!)}</small></span>,
                r.score == null ? tx("Not marked") : <bdi dir="ltr">{r.score}/100</bdi>,
                r.score == null ? "—" : tx(r.category || gradeOf(r.score, scale)),
                <span className={"tag " + (done ? "ok" : "Pending")}>{tx(done ? "Approved" : "Waiting for approval")}</span>,
                c ? <span><bdi dir="ltr">{c.number}</bdi><small className="under">{dayText(c.start)}{c.sentAt ? " · " + tx("Emailed") + " " + dayText(c.sentAt) : ""}</small></span> : "—",
                ...(approver ? [<span className="row tight">
                  {c && <CertificateButton c={c} name={nameFor(c)} />}
                  {phone && <a className="button" target="_blank" rel="noreferrer" aria-label={"WhatsApp · " + r.title} href={"https://wa.me/" + phone.replace(/\D/g, "").replace(/^00/, "") + "?text=" + encodeURIComponent(tx("Congratulations! The level certificate is ready in the platform, on the Certificates page.") + "\n" + r.title + " · " + tx(r.level!) + "\n" + location.origin + "/lms")}><MessageCircle /> {tx("WhatsApp")}</a>}
                  {admin && done && <button type="button" aria-label={tx("Reopen") + " · " + r.title} onClick={() => setAgain(r)}><RotateCcw /> {tx("Reopen")}</button>}
                </span>] : []),
              ],
            };
          })}
        />
        {teacher && <small className="muted">{tx("The head of department or the administration approves the marks, then the certificates are issued.")}</small>}
      </section>
      {admin && <PasteMarks month={month} rows={rows} users={users} busy={busy} send={send} />}
      {admin && (
        <details className="panel">
          <summary>{tx("Grade scale")}</summary>
          <Form key={scale.join()} busy={busy} init={Object.fromEntries(scale.map((m, i) => ["g" + i, m]))} fields={GRADES.map((g, i) => ({ k: "g" + i, label: g, type: "number" as const, min: 1, max: 100, hint: i === GRADES.length - 1 ? "Below this mark there is no certificate." : undefined }))} save={(v) => send({ action: "gradeScale", marks: GRADES.map((_, i) => Number(v["g" + i])) })} />
        </details>
      )}
    </div>
  );
}

const learnersOf = (rows: Row[], users: Person[], course: string) => users.filter((u) => rows.some((e) => e.kind === "enrollment" && e.course === course && e.student === u.id && e.status === "Active")).sort(byName);
type Line = { level: string; score: string; body: string };
function MarkEntry({ month, entry, setEntry, rows, users, busy, send }: { month: string; entry: string; setEntry: (c: string) => void; rows: Row[]; users: Person[]; busy: boolean; send: Send }) {
  const [typed, type] = useState<Record<string, Partial<Line>>>({});
  const [level, setLevel] = useState("");
  const courses = rows.filter((r) => r.kind === "course" && r.status === "Published" && rows.some((e) => e.kind === "enrollment" && e.course === r.id && e.status === "Active")).sort((a, b) => a.title.localeCompare(b.title));
  const course = courses.find((c) => c.id === entry);
  const learners = course ? learnersOf(rows, users, course.id) : [];
  const old = (id: string) => rows.find((r) => r.kind === "result" && r.course === entry && r.student === id && r.month === month);
  const line = (id: string): Line => {
    const r = old(id);
    const known = rows.find((x) => x.kind === "registration" && x.student === id && x.program === course?.program)?.level;
    const before = rows.filter((x) => x.kind === "result" && x.course === entry && x.student === id).sort((a, b) => b.month!.localeCompare(a.month!))[0]?.level;
    return { level: r?.level || level || levelIn(course?.level) || levelIn(known) || levelIn(before), score: r?.score == null ? "" : String(r.score), body: r?.body || "", ...typed[id] };
  };
  const put = (id: string, x: Partial<Line>) => type({ ...typed, [id]: { ...typed[id], ...x } });
  return (
    <section className="panel stack">
      <h2><Award /> {tx("Enter a group's marks")}</h2>
      <div className="columns">
        <label>
          {tx("Group")}
          <select value={entry} onChange={(e) => { setEntry(e.target.value); type({}); }}>
            <option value="">{tx("Choose…")}</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        {course && (
          <label>
            {tx("One level for the whole group")}
            <select value={level} onChange={(e) => { setLevel(e.target.value); type(Object.fromEntries(Object.entries(typed).map(([k, { level: _level, ...v }]) => [k, v]))); }}>
              <option value="">{tx("Each learner's own level")}</option>
              {words(LEVELS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </label>
        )}
      </div>
      {course && (
        <form className="stack" onSubmit={async (e) => {
          e.preventDefault();
          const marks = learners.filter((u) => old(u.id)?.status !== "Approved").map((u) => ({ student: u.id, ...line(u.id) })).filter((m) => m.level);
          if (await send({ action: "resultsSave", course: course.id, month, marks })) type({});
        }}>
          <Table
            head={["Learner", "Level", "Mark out of 100", "Notes"]} empty="No learners in this course yet"
            rows={learners.map((u) => {
              const v = line(u.id), done = old(u.id)?.status === "Approved";
              return { key: u.id, cells: [
                <b dir="auto">{u.name}</b>,
                <select aria-label={tx("Level") + " · " + u.name} disabled={done} required={!!v.score} value={v.level} onChange={(e) => put(u.id, { level: e.target.value })}>{!v.level && <option value="">{tx("Choose…")}</option>}{words(LEVELS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>,
                <input aria-label={tx("Mark out of 100") + " · " + u.name} disabled={done} type="number" dir="ltr" min={0} max={100} step="0.1" value={v.score} onChange={(e) => put(u.id, { score: e.target.value })} />,
                done ? tx("Approved") : <input aria-label={tx("Notes") + " · " + u.name} dir="auto" maxLength={500} value={v.body} onChange={(e) => put(u.id, { body: e.target.value })} />,
              ] };
            })}
          />
          {!!learners.length && <div className="row"><button className="primary" disabled={busy || learners.every((u) => old(u.id)?.status === "Approved")}>{tx("Save the marks")}</button></div>}
        </form>
      )}
    </section>
  );
}

// The old sheet's rows, matched with the learners by name and program.
function PasteMarks({ month, rows, users, busy, send }: { month: string; rows: Row[]; users: Person[]; busy: boolean; send: Send }) {
  const [text, setText] = useState("");
  const list = readPasted(text).map((x) => {
    const same = users.filter((u) => u.role === "student" && plainName(u.name) === plainName(x.name));
    const places = same.flatMap((u) => rows.filter((e) => e.kind === "enrollment" && e.student === u.id && e.status === "Active" && rows.some((c) => c.kind === "course" && c.id === e.course && c.program === x.program)).map((e) => ({ student: u.id, course: e.course! })));
    return { ...x, place: places.length === 1 ? places[0] : undefined, why: !same.length ? "No account with this name" : !places.length ? "Not in a group of this program" : "More than one match" };
  });
  const good = list.filter((x) => x.place), bad = list.filter((x) => !x.place);
  const save = async () => {
    for (const course of new Set(good.map((x) => x.place!.course)))
      if (!(await send({ action: "resultsSave", course, month, marks: good.filter((x) => x.place!.course === course).map((x) => ({ student: x.place!.student, level: x.level, score: x.score, body: "" })) }))) return;
    setText("");
  };
  return (
    <details className="panel">
      <summary>{tx("Paste marks from the Google sheet")}</summary>
      <div className="stack">
        <label>
          {tx("Copy the month's rows from the sheet and paste them here")}
          <textarea dir="auto" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
          <small className="muted">{tx("Each learner needs an account with the same name, in a group of the same program. The marks are saved for")} {monthText(month)}.</small>
        </label>
        {!!text.trim() && <p role="status">{tx("Matched")}: {good.length} · {tx("Not matched")}: {bad.length}</p>}
        {!!bad.length && <Table head={["Learner", "Program", "Reason"]} empty="" rows={bad.map((x, i) => ({ key: String(i), cells: [<span dir="auto">{x.name}</span>, tx(x.program), tx(x.why)] }))} />}
        <div className="row"><button type="button" className="primary" disabled={busy || !good.length} onClick={save}>{tx("Save the marks")} ({good.length})</button></div>
      </div>
    </details>
  );
}
