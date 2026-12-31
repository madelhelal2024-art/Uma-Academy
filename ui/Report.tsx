"use client";
// A class report: the form a teacher fills for each learner, the learner's
// marks over time, and the bilingual page a family prints.
import { useState } from "react";
import { FileDown } from "lucide-react";
import { translate, tx } from "./i18n";
import { api } from "./api";
import { cairoDay, type Row } from "../lib/domain";
import { HOMEWORK_STATES, MANNERS, SKILLS, TASKS, average, reportClosed } from "../lib/followup";
import { gradeOf } from "../lib/results";
import { byName, dayText, nameIn, words, type Person, type Send } from "./Parts";
import { a4Sheet, esc, pdfFromElement, saveBlob } from "./payslip";

const today = () => cairoDay(Date.now());
type Values = { title: string; start: string; studied: string; category: string; vocab: string; score: string; skills: Record<string, string>; manner: string; body: string; notes: string; goals: string; tasks: Record<string, string>; due: string; mode: string; file: string; reason: string };
const strings = (x?: Record<string, unknown>) => Object.fromEntries(Object.entries(x || {}).map(([k, v]) => [k, String(v)]));
const from = (r?: Row): Values => ({
  title: r?.title || "", start: r?.start || today(), studied: r?.studied || "", category: r?.category || "", vocab: r?.vocab || "",
  score: r?.score == null ? "" : String(r.score), skills: strings(r?.skills), manner: r?.manner || "", body: r?.body || "", notes: r?.notes || "",
  goals: r?.goals || "", tasks: strings(r?.tasks), due: r?.due || "", mode: r?.mode || HOMEWORK_STATES[0], file: r?.file || "", reason: "",
});

export function ReportForm({ old, rows, users, busy, send, close }: { old?: Row; rows: Row[]; users: Person[]; busy: boolean; send: Send; close: () => void }) {
  const [course, setCourse] = useState(old?.course || "");
  const [student, setStudent] = useState(old?.student || "");
  const [v, set] = useState(() => from(old));
  const [state, setState] = useState("");
  const closed = !!old && reportClosed(old);
  const put = (x: Partial<Values>) => set({ ...v, ...x });
  const courses = rows.filter((r) => r.kind === "course" && r.status === "Published" && rows.some((e) => e.kind === "enrollment" && e.course === r.id && e.status === "Active")).sort((a, b) => a.title.localeCompare(b.title));
  const learners = users.filter((u) => rows.some((e) => e.kind === "enrollment" && e.course === course && e.student === u.id && e.status === "Active")).sort(byName);
  const written = (id: string) => rows.some((r) => r.kind === "progress" && r.course === course && r.student === id && r.start === v.start);
  const left = learners.filter((u) => !written(u.id));
  const numbers = Object.fromEntries(Object.entries(v.skills).filter(([, x]) => x !== "").map(([k, x]) => [k, Number(x)]));
  const mean = average(numbers);
  const area = (k: "vocab" | "body" | "notes" | "goals", label: string, max = 1000) => (
    <label>{tx(label)} {tx("(optional)")}<textarea dir="auto" rows={2} maxLength={max} value={v[k]} onChange={(e) => put({ [k]: e.target.value })} /></label>
  );
  const text = (k: "studied" | "category", label: string) => (
    <label>{tx(label)} {tx("(optional)")}<input dir="auto" maxLength={120} value={v[k]} onChange={(e) => put({ [k]: e.target.value })} /></label>
  );
  return (
    <section className="panel stack">
      <h2 dir="auto">{old ? nameIn(users, old.student) : tx("A new class report")}</h2>
      {!old && (
        <div className="columns">
          <label>{tx("Group")}
            <select value={course} onChange={(e) => { setCourse(e.target.value); setStudent(""); }}>
              <option value="">{tx("Choose…")}</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
          <label>{tx("Learner")}
            <select value={student} onChange={(e) => setStudent(e.target.value)}>
              <option value="">{tx("Choose…")}</option>
              {learners.map((u) => <option key={u.id} value={u.id}>{u.name}{written(u.id) ? " ✓" : ""}</option>)}
            </select>
            {!!course && <small className="muted">{tx("Reports left for this date")}: {left.length}</small>}
          </label>
        </div>
      )}
      <form className="stack account-form" onSubmit={async (e) => {
        e.preventDefault();
        if (!(await send({ action: "progressSave", id: old?.id, course, student, ...v }))) return;
        if (old) return close();
        // The next learner of the group: the lesson and the homework stay.
        const next = left.find((u) => u.id !== student);
        if (!next) return close();
        setStudent(next.id);
        set({ ...v, score: "", skills: {}, manner: "", body: "", notes: "", mode: HOMEWORK_STATES[0], reason: "" });
        window.scrollTo({ top: 0 });
      }}>
        <fieldset className="plain-set stack"><legend>{tx("The lesson")}</legend>
          <div className="columns">
            <label>{tx("Lesson or skill")}<input required dir="auto" maxLength={160} value={v.title} onChange={(e) => put({ title: e.target.value })} /></label>
            <label>{tx("Date")}<input required type="date" dir="ltr" max={today()} value={v.start} onChange={(e) => put({ start: e.target.value })} /></label>
            {text("studied", "Pages studied")}
            {text("category", "Memorisation or level reached")}
            {area("vocab", "New words and grammar")}
          </div>
        </fieldset>
        <fieldset className="plain-set stack"><legend>{tx("Skills out of 100")}</legend>
          <div className="columns skill-marks">
            {SKILLS.map((k) => <label key={k}>{tx(k)}<input type="number" dir="ltr" min={0} max={100} step="0.5" value={v.skills[k] || ""} onChange={(e) => put({ skills: { ...v.skills, [k]: e.target.value } })} /></label>)}
            {mean === undefined && <label>{tx("One mark instead")} {tx("(optional)")}<input type="number" dir="ltr" min={0} max={100} step="0.5" value={v.score} onChange={(e) => put({ score: e.target.value })} /></label>}
          </div>
          <p role="status">{tx("Average")}: {mean === undefined ? "—" : <b><bdi dir="ltr">{mean}/100</bdi> · {tx(gradeOf(mean))}</b>}</p>
          <div className="columns">
            <label>{tx("Behaviour in class")} {tx("(optional)")}
              <select value={v.manner} onChange={(e) => put({ manner: e.target.value })}><option value="">{tx("None")}</option>{words(MANNERS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
            </label>
            {area("body", "Strengths")}
            {area("notes", "Needs improvement")}
          </div>
        </fieldset>
        <fieldset className="plain-set stack"><legend>{tx("Homework")}</legend>
          <div className="columns">
            {TASKS.map((k) => <label key={k}>{tx(k)} {tx("(optional)")}<input dir="auto" maxLength={300} value={v.tasks[k] || ""} onChange={(e) => put({ tasks: { ...v.tasks, [k]: e.target.value } })} /></label>)}
            {area("goals", "More about the homework", 500)}
            <label>{tx("Due date")} {tx("(optional)")}<input type="date" dir="ltr" value={v.due} onChange={(e) => put({ due: e.target.value })} /></label>
            <label>{tx("Last homework")}<select value={v.mode} onChange={(e) => put({ mode: e.target.value })}>{words(HOMEWORK_STATES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
            <label>{tx("A photo of the board")} {tx("(optional)")}
              <input type="file" accept="image/*" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setState("loading");
                try {
                  const form = new FormData();
                  form.append("file", file);
                  const { fileId } = await api(form);
                  put({ file: fileId });
                  setState("");
                } catch (x: any) { setState(x.message); }
              }} />
              {state && <small role="status">{tx(state === "loading" ? "Uploading…" : state)}</small>}
              {v.file && !state && <small className="muted">{tx("The photo is attached.")} <button type="button" onClick={() => put({ file: "" })}>{tx("Remove")}</button></small>}
            </label>
          </div>
        </fieldset>
        {closed && <label>{tx("Reason for the change")}<input required dir="auto" maxLength={300} value={v.reason} onChange={(e) => put({ reason: e.target.value })} /><small className="muted">{tx("The report is closed. The reason is kept with your name.")}</small></label>}
        <div className="row">
          <button className="primary" disabled={busy || !student || state === "loading"}>{tx(old || left.filter((u) => u.id !== student).length === 0 ? "Save" : "Save, then the next learner")}</button>
          <button type="button" onClick={close}>{tx("Cancel")}</button>
        </div>
        <small className="muted">{tx("The learner and the parents read this report. It closes for changes at 4 pm, or two hours after writing.")}</small>
      </form>
    </section>
  );
}

// The marks of one learner over time, oldest first, with the same numbers in
// words for readers who do not see the line.
export function MarksLine({ list }: { list: Row[] }) {
  const marks = list.filter((r) => r.score != null).sort((a, b) => a.start!.localeCompare(b.start!) || a.created.localeCompare(b.created)).slice(-12);
  if (marks.length < 2) return null;
  const x = (i: number) => (i * 300) / (marks.length - 1), y = (n: number) => 105 - n;
  const line = marks.map((r, i) => x(i).toFixed(1) + "," + y(r.score!).toFixed(1)).join(" ");
  return (
    <figure className="marks-line">
      <figcaption><b>{tx("Marks over the last reports")}</b></figcaption>
      <svg viewBox="-34 -8 350 134" className="spark" role="img" direction="ltr" aria-label={marks.map((r) => dayText(r.start) + ": " + r.score).join(", ")}>
        {[0, 50, 100].map((n) => <g key={n}><line x1="0" x2="300" y1={y(n)} y2={y(n)} className="grid" /><text x="-6" y={y(n) + 3} textAnchor="end">{n}</text></g>)}
        <polyline points={line} className="line" />
        {marks.map((r, i) => <circle key={r.id} cx={x(i)} cy={y(r.score!)} r="3.5" className="dot"><title>{dayText(r.start) + " · " + r.score + "/100"}</title></circle>)}
        <text x="0" y="122" textAnchor="start">{dayText(marks[0].start)}</text>
        <text x="300" y="122" textAnchor="end">{dayText(marks.at(-1)!.start)}</text>
      </svg>
    </figure>
  );
}

// Everything a report holds, under its line in the table.
export function ReportDetails({ r }: { r: Row }) {
  const parts: [string, React.ReactNode][] = [
    ["Pages studied", r.studied], ["New words and grammar", r.vocab], ["Behaviour in class", r.manner && tx(r.manner)],
    ...TASKS.map((k): [string, React.ReactNode] => [k, r.tasks?.[k]]),
    ["Due date", r.due && dayText(r.due)],
  ];
  const shown = parts.filter(([, v]) => v);
  if (!shown.length && !r.skills && !r.file) return null;
  return (
    <details>
      <summary>{tx("Details")}</summary>
      {r.skills && <ul className="skill-list">{Object.entries(r.skills).map(([k, n]) => <li key={k}><span>{tx(k)}</span><meter min={0} max={100} value={n} aria-label={tx(k)} /><bdi dir="ltr">{n}</bdi></li>)}</ul>}
      {shown.map(([k, v]) => <p key={k} dir="auto"><b>{tx(k)}:</b> {v}</p>)}
      {r.file && <p><a href={"/api/files/" + r.file} target="_blank" rel="noreferrer">{tx("A photo of the board")}</a></p>}
    </details>
  );
}

// Reports as a page in Arabic and English, one after the other.
export function PrintReports({ list, name, label }: { list: Row[]; name: string; label: string }) {
  const [busy, set] = useState(false);
  const both = (k: string) => `${esc(translate("ar", k))} · <span dir="ltr">${esc(k === "Speaking skill" ? "Speaking" : k)}</span>`;
  const date = (v?: string) => (v ? new Date(v + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "Africa/Cairo" }) : "");
  const run = async () => {
    set(true);
    try {
      const el = a4Sheet();
      const row = (k: string, v?: string | number) => (v === undefined || v === "" ? "" : `<tr><th>${both(k)}</th><td dir="auto">${esc(v)}</td></tr>`);
      el.innerHTML = `<style>.rp h1{margin:0;font-size:22px;color:#104d3a}.rp section{border:1px solid #d9dcd2;border-radius:12px;padding:12px 16px;margin-top:16px}.rp table{width:100%;border-collapse:collapse;font-size:13px}.rp th{text-align:right;font-weight:600;color:#4b5060;padding:5px 0;width:44%;vertical-align:top}.rp td{padding:5px 0;border-bottom:1px solid #eef0ea}.rp h2{font-size:16px;margin:0 0 6px;color:#104d3a}</style>
      <div class="rp"><div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #104d3a;padding-bottom:12px"><div><h1>تقرير متابعة الطالب</h1><p dir="ltr" style="margin:4px 0 0;text-align:right">Learner progress report</p></div><img src="/v18/logo.png" alt="" style="height:64px"></div>
      <p style="font-size:18px" dir="auto"><b>${esc(name)}</b></p>
      ${list.map((r) => `<section><h2><span dir="auto">${esc(r.title)}</span> · <span dir="ltr">${date(r.start)}</span></h2><table>${[
        r.score == null ? "" : row("Mark", r.score + "/100 · " + translate("ar", gradeOf(r.score)) + " · " + gradeOf(r.score)),
        ...Object.entries(r.skills || {}).map(([k, n]) => row(k, n)),
        row("Pages studied", r.studied), row("Memorisation or level reached", r.category), row("New words and grammar", r.vocab),
        r.manner ? row("Behaviour in class", translate("ar", r.manner) + " · " + r.manner) : "",
        row("Strengths", r.body), row("Needs improvement", r.notes),
        ...TASKS.map((k) => row(k, r.tasks?.[k])), row("Homework", r.goals), row("Due date", date(r.due)),
      ].join("")}</table></section>`).join("")}</div>`;
      const { blob } = await pdfFromElement(el, "Progress report");
      saveBlob(blob, "report-" + (list.length === 1 ? list[0].start : today()) + ".pdf");
    } finally { set(false); }
  };
  return <button type="button" disabled={busy || !list.length} aria-label={tx(label) + " · " + name + (list.length === 1 ? " · " + dayText(list[0].start) : "")} onClick={run}><FileDown /> {tx(busy ? "Preparing…" : label)}</button>;
}
