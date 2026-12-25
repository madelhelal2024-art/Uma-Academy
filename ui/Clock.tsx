"use client";
// The fingerprint page: reads the file the device exports, in the browser,
// shows whose numbers are whose and what each column holds, then saves the
// days. Below it, each teacher's month and the days still to decide. The
// rules are in lib/clock.ts and lib/accounts.ts.
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarOff, FileDown, Pencil, Save, Upload, X } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { type Row } from "../lib/domain";
import { SETTLED, cairoDay, contractFor, monthPrints } from "../lib/accounts";
import { COLUMNS, DAY_STATES, clockFigures, dayFigures, guessColumns, isWorkday, monthDays, readPrints, type Columns } from "../lib/clock";
import { readSheets, SheetError } from "../lib/sheets";
import { Form, Table, Tiles, byName, dayText, nameIn, toExcel, words, type Person, type Send } from "./Parts";

type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: Send };
const LABELS: Record<(typeof COLUMNS)[number], string> = {
  who: "Number on the device", name: "Name", date: "Date", time: "Print time", in: "Arrival print", out: "Departure print", status: "Status",
};
const same = (t: string) => t.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export default function Fingerprint({ rows, users, busy, send }: Props) {
  const today = cairoDay();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [file, setFile] = useState<{ name: string; rows: string[][] } | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState("");
  const [edit, setEdit] = useState("");
  const [holiday, setHoliday] = useState(false);
  const teachers = users.filter((u) => u.role === "teacher" && u.enabled !== false).sort(byName);
  const list = teachers
    .map((u) => ({ u, c: contractFor(rows, u.id, month), days: monthPrints(rows, u.id, month) }))
    .filter((x) => x.c?.clock || Object.keys(x.days).length)
    .map((x) => ({ ...x, f: x.c?.clock && clockFigures(x.days, x.c.clock, month, today), done: rows.some((r) => r.kind === "payslip" && r.teacher === x.u.id && r.month === month && SETTLED.includes(r.status)) }));
  const at = list.find((x) => x.u.id === open);
  const sum = (k: "absent" | "late" | "unrecorded") => list.reduce((n, x) => n + (x.f ? x.f[k] : 0), 0);
  const waiting = teachers.filter((u) => { const c = contractFor(rows, u.id, month); return c?.mode === "Monthly salary" && !c.clock; });
  const read = async (f?: File) => {
    setError("");
    if (!f) return;
    try {
      if (f.size > 8_000_000) throw new SheetError("This file is too large");
      const sheets = await readSheets(new Uint8Array(await f.arrayBuffer()));
      // The sheet whose headings look most like a list of prints.
      const best = sheets.filter((x) => x.rows.length > 1).sort((a, b) => Object.keys(guessColumns(b.rows).columns).length - Object.keys(guessColumns(a.rows).columns).length)[0];
      if (!best) throw new SheetError("This file has no days to save");
      setFile({ name: f.name, rows: best.rows });
    } catch (e) {
      setError(e instanceof SheetError ? e.message : "This file could not be read");
    }
  };
  return (
    <div className="stack clock-page">
      <section className="panel stack">
        <div className="row between">
          <label>
            {tx("Month")}
            <input type="month" dir="ltr" value={month} max={today.slice(0, 7)} onChange={(e) => e.target.value && (setMonth(e.target.value), setOpen(""))} />
          </label>
          <div className="row">
            <button type="button" onClick={() => setHoliday(true)}><CalendarOff /> {tx("Holiday for everyone")}</button>
            <label className="button primary file-pick">
              <Upload /> {tx("Upload the device's file")}
              <input type="file" accept=".xlsx,.xls,.csv,.txt" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          </div>
        </div>
        <small className="muted">{tx("Excel (.xlsx) or CSV as the device exports it. The file is read on your device and only the days are saved.")}</small>
        {error && <p className="notice-line" role="alert"><AlertTriangle /> {tx(error)}</p>}
        {!!waiting.length && (
          <p className="notice-line"><AlertTriangle /> <span>{tx("Monthly salaries that do not follow the fingerprint yet: set their hours in the contract.")} <span dir="auto">{waiting.map((u) => u.name).join(activeLocale().startsWith("ar") ? "، " : ", ")}</span></span></p>
        )}
        {holiday && (
          <Form title="Holiday for everyone" busy={busy} cancel={() => setHoliday(false)} fields={[{ k: "date", label: "Date", type: "date" }, { k: "note", label: "Reason" }]} save={(v) => send({ action: "clockHoliday", ...v })} />
        )}
      </section>
      {file && <Preview key={file.name} file={file} rows={rows} teachers={teachers} today={today} busy={busy} send={send} close={(m) => { setFile(null); if (m) setMonth(m); }} />}
      {!!list.length && <Tiles items={[["Absent days", sum("absent")], ["Late minutes", sum("late")], ["Days without a record", sum("unrecorded")]]} />}
      <section className="panel stack">
        <div className="row between">
          <h2>{tx("Teachers' attendance by fingerprint")}</h2>
          <button type="button" disabled={!list.length} onClick={() => toExcel("fingerprint-" + month, ["Teacher", "Date", "Arrival print", "Departure print", "Status", "Late minutes", "Early leaving minutes", "Reason"], list.flatMap((x) => Object.entries(x.days).sort().map(([d, v]) => { const f = x.c?.clock && isWorkday(d, x.c.clock.week) ? dayFigures(v, x.c.clock) : { late: 0, early: 0 }; return [x.u.name, d, v.in || "", v.out || "", tx(v.status), f.late, f.early, v.note || ""]; })))}>
            <FileDown /> {tx("Export to Excel")}
          </button>
        </div>
        <Table
          head={["Teacher", "Working days", "Present", "Absent", "Permission or leave", "Late minutes", "Early leaving minutes", "Without a record", "Days"]} empty="No contract follows the fingerprint in this month"
          rows={list.map(({ u, f, done }) => ({
            key: u.id,
            cells: [
              <span dir="auto"><b>{u.name}</b>{done && <small className="under">{tx("Pay approved: the days are closed")}</small>}</span>,
              ...(f ? [f.days, f.present, f.absent, f.excused, f.late, f.early, f.unrecorded ? <span className="tag off">{f.unrecorded}</span> : 0] : ["—", "—", "—", "—", "—", "—", "—"]),
              <button type="button" aria-expanded={open === u.id} aria-label={tx("Days") + " · " + u.name} onClick={() => { setOpen(open === u.id ? "" : u.id); setEdit(""); }}>{tx("View")}</button>,
            ],
          }))}
        />
      </section>
      {at && (
        <section className="panel stack">
          <h2 dir="auto">{at.u.name}</h2>
          {edit && (
            <Form
              key={edit} title={dayText(edit)} busy={busy} cancel={() => setEdit("")} init={at.days[edit] || { status: "Permission" }}
              fields={[
                { k: "status", label: "Status", type: "select", options: words(DAY_STATES) },
                { k: "in", label: "Arrival print", type: "time", optional: true, show: (v) => v.status === "Present" },
                { k: "out", label: "Departure print", type: "time", optional: true, show: (v) => v.status === "Present" },
                { k: "note", label: "Reason" },
              ]}
              save={(v) => send({ action: "clockSet", teacher: at.u.id, date: edit, ...v })}
            />
          )}
          <Table
            head={["Date", "Arrival print", "Departure print", "Status", "Late minutes", "Early leaving minutes", "Reason", "Actions"]} empty="No days yet"
            rows={monthDays(month).filter((d) => at.days[d] || (d <= today && at.c?.clock && isWorkday(d, at.c.clock.week))).map((d) => {
              const v = at.days[d], off = !at.c?.clock || !isWorkday(d, at.c.clock.week), f = v && !off ? dayFigures(v, at.c!.clock!) : null;
              return {
                key: d,
                cells: [
                  <span>{new Date(d + "T12:00:00Z").toLocaleDateString(activeLocale(), { weekday: "long" })}<small className="under">{dayText(d)}</small></span>,
                  <bdi dir="ltr">{v?.in || "—"}</bdi>, <bdi dir="ltr">{v?.out || "—"}</bdi>,
                  <span className={"tag " + (!v || v.status === "Absent" ? "off" : v.status === "Present" ? "ok" : "Pending")}>{tx(v?.status || "No record")}</span>,
                  f?.late || "—", f?.early || "—",
                  <span dir="auto">{v?.note || (off ? tx("Not a working day") : v?.status === "Present" && !(v.in && v.out) ? tx("One print only") : "—")}{v?.by && <small className="under">{nameIn(users, v.by)}</small>}</span>,
                  at.done ? "—" : <button type="button" aria-label={tx("Edit") + " · " + dayText(d)} onClick={() => setEdit(d)}><Pencil /> {tx("Edit")}</button>,
                ],
              };
            })}
          />
        </section>
      )}
    </div>
  );
}

function Preview({ file, rows, teachers, today, busy, send, close }: { file: { name: string; rows: string[][] }; rows: Row[]; teachers: Person[]; today: string; busy: boolean; send: Send; close: (month?: string) => void }) {
  const guess = useMemo(() => guessColumns(file.rows), [file]);
  const [columns, setColumns] = useState<Columns>(guess.columns);
  const [chosen, choose] = useState<Record<string, string>>({});
  const head = file.rows[guess.head];
  const { prints, unread } = useMemo(() => readPrints(file.rows, guess.head, columns), [file, guess, columns]);
  const people = [...new Map(prints.map((p) => [p.who, p])).values()];
  const teacherOf = (who: string, name: string) =>
    chosen[who] ??
    (teachers.find((t) => rows.some((r) => r.kind === "badge" && r.code === who && r.ref === t.id)) || teachers.find((t) => same(t.name) === same(name || who)))?.id ??
    "";
  const closed = (teacher: string, date: string) => rows.some((r) => r.kind === "payslip" && r.teacher === teacher && r.month === date.slice(0, 7) && SETTLED.includes(r.status));
  const all = prints.map((p) => ({ ...p, teacher: teacherOf(p.who, p.name) })).filter((p) => p.teacher);
  const ready = all.filter((p) => p.date <= today && !closed(p.teacher, p.date));
  const timed = columns.in !== undefined || columns.out !== undefined || prints.some((p) => p.in);
  const usable = (columns.who !== undefined || columns.name !== undefined) && columns.date !== undefined && timed;
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Check the file before saving")}</h2>
        <bdi className="muted">{file.name}</bdi>
      </div>
      <fieldset className="clock-columns">
        <legend>{tx("What each column holds")}</legend>
        <div className="columns">
          {COLUMNS.map((k) => (
            <label key={k}>
              {tx(LABELS[k])}
              <select value={columns[k] ?? ""} onChange={(e) => setColumns({ ...columns, [k]: e.target.value === "" ? undefined : Number(e.target.value) })}>
                <option value="">{tx("Not in the file")}</option>
                {head.map((h, i) => <option key={i} value={i}>{h || tx("Column") + " " + (i + 1)}</option>)}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
      {!usable ? (
        <p className="notice-line" role="status"><AlertTriangle /> {tx("Choose the columns of the number or name, the date, and the time or the prints.")}</p>
      ) : (
        <>
          <p role="status">
            {prints.length ? <>{tx("Days in the file")}: <b>{prints.length}</b> · {dayText(prints[0].date)} – {dayText(prints.at(-1)!.date)}</> : tx("This file has no days to save")}
            {!!unread && <> · {tx("Lines skipped")}: {unread}</>}
            {all.length > ready.length && <> · {tx("Days in closed or future months, left out")}: {all.length - ready.length}</>}
          </p>
          <Table
            head={["Number on the device", "Name in the file", "Days", "Teacher"]} empty="This file has no days to save"
            rows={people.map((p) => ({
              key: p.who,
              cells: [
                <bdi>{p.who}</bdi>, <span dir="auto">{p.name || "—"}</span>, prints.filter((x) => x.who === p.who).length,
                <select aria-label={tx("Teacher") + " · " + p.who} value={teacherOf(p.who, p.name)} onChange={(e) => choose({ ...chosen, [p.who]: e.target.value })}>
                  <option value="">{tx("Leave out")}</option>
                  {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>,
              ],
            }))}
          />
          <small className="muted">{tx("The numbers are remembered for next time. A working day without a print, when others printed, is saved as absent; you can change it below.")}</small>
        </>
      )}
      <div className="row">
        <button
          type="button" className="primary" disabled={busy || !usable || !ready.length}
          onClick={async () => {
            // Two numbers given to one teacher in one day keep the first.
            const days = new Map(ready.map((p) => [p.teacher + p.date, { teacher: p.teacher, date: p.date, in: p.in, out: p.out, status: p.status }]).reverse() as [string, any][]);
            const badges = people.map((p) => ({ code: p.who, teacher: teacherOf(p.who, p.name) })).filter((b) => b.teacher);
            if (await send({ action: "clockImport", days: [...days.values()], badges })) close(ready.at(-1)!.date.slice(0, 7));
          }}
        >
          <Save /> {tx("Save the days")} ({ready.length})
        </button>
        <button type="button" onClick={() => close()}><X /> {tx("Cancel")}</button>
      </div>
    </section>
  );
}
