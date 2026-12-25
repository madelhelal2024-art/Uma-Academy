"use client";
// The accountant's pages, shared with the administration: learners' fees
// (statements, invoices, overdue amounts), teachers' pay by contract
// (contracts, monthly payroll, extras and deductions, advances) and the
// setup behind them. The rules and figures come from lib/accounts.ts.
import { useMemo, useState } from "react";
import { AlertTriangle, Ban, Calculator, CheckCircle2, FileDown, Pencil, Plus, Receipt, Send as SendIcon, Undo2, Wallet, X } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { PAY_CURRENCY, PAYMENT_METHODS, programs, type Row } from "../lib/domain";
import {
  CUT_REASONS, EXTRA_REASONS, FEE_TYPES, PAY_BASES, SETTLED, advanceLeft, cairoDay, contractFor, invoiceState,
  monthlySummary, net, seatsUsed, slipPaid, statement,
} from "../lib/accounts";
import { downloadReceipt } from "./Billing";
import { a4Sheet, downloadPayslip, esc, pdfFromElement, saveBlob } from "./payslip";

type Person = { id: string; name: string; role: string; email?: string; enabled?: boolean };
type Send = (p: any) => Promise<boolean>;
type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: Send };

const amount = (n = 0) => n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
const Money = ({ n }: { n?: number }) => (
  <bdi className="money">
    {amount(n)} {tx(PAY_CURRENCY)}
  </bdi>
);
const dayText = (v?: string) =>
  v ? new Date(v.length === 10 ? v + "T12:00:00Z" : v).toLocaleDateString(activeLocale(), { timeZone: "Africa/Cairo", day: "numeric", month: "short", year: "numeric" }) : "—";
const monthText = (m?: string) =>
  m ? new Date(m + "-15T12:00:00Z").toLocaleDateString(activeLocale(), { month: "long", year: "numeric" }) : "—";
const thisMonth = () => cairoDay().slice(0, 7);
const nameIn = (users: Person[], id?: string) => users.find((u) => u.id === id)?.name || "—";
const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);
const lineTitle = (t: string) => {
  const [name, times] = t.split(" × ");
  return tx(name) + (times ? " × " + times : "");
};
const OK = ["Paid", "Active", "Approved", "Disbursed", "Repaid"];
const BAD = ["Overdue", "Cancelled", "Rejected", "Deferred"];
const LABEL: Record<string, string> = { Submitted: "Waiting for approval", Approved: "Approved · to be paid" };
const Status = ({ v, plain }: { v: string; plain?: boolean }) => (
  <span className={"tag " + (OK.includes(v) ? "ok" : BAD.includes(v) ? "off" : "Pending")}>{tx((!plain && LABEL[v]) || v)}</span>
);

function Tiles({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="kpi-row account-tiles">
      {items.map(([label, value]) => (
        <div className="kpi" key={label}>
          <small>{tx(label)}</small>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}
function Table({ head, rows, empty }: { head: string[]; rows: { key: string; cells: React.ReactNode[] }[]; empty: string }) {
  if (!rows.length) return <p className="empty">{tx(empty)}</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{tx(h)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
type Field = {
  k: string;
  label: string;
  type?: "text" | "number" | "date" | "month" | "select" | "area";
  options?: [string, string][];
  optional?: boolean;
  min?: number | string;
  max?: number | string;
  step?: string;
  hint?: string;
};
// One form for every record here: its fields, then save or cancel.
function Form({ title, fields, init = {}, busy, save, cancel, label = "Save" }: {
  title?: string;
  fields: Field[];
  init?: Record<string, any>;
  busy: boolean;
  save: (v: Record<string, any>) => Promise<boolean>;
  cancel?: () => void;
  label?: string;
}) {
  const start = () => Object.fromEntries(fields.map((f) => [f.k, init[f.k] ?? (f.type === "select" && !f.optional ? (f.options![0]?.[0] ?? "") : "")]));
  const [v, set] = useState<Record<string, any>>(start);
  return (
    <form
      className="stack account-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await save(v)) cancel ? cancel() : set(start());
      }}
    >
      {title && <h3>{tx(title)}</h3>}
      <div className="columns">
        {fields.map((f) => {
          const common = {
            required: !f.optional,
            value: String(v[f.k] ?? ""),
            onChange: (e: { target: { value: string } }) => set({ ...v, [f.k]: e.target.value }),
          };
          return (
            <label key={f.k}>
              <span>
                {tx(f.label)} {f.optional && tx("(optional)")}
              </span>
              {f.type === "select" ? (
                <select {...common}>
                  {f.optional && <option value="">{tx("None")}</option>}
                  {f.options!.map(([id, text]) => (
                    <option key={id} value={id}>
                      {text}
                    </option>
                  ))}
                </select>
              ) : f.type === "area" ? (
                <textarea dir="auto" rows={2} maxLength={500} {...common} />
              ) : (
                <input dir={f.type && f.type !== "text" ? "ltr" : "auto"} type={f.type || "text"} min={f.min} max={f.max} step={f.step ?? (f.type === "number" ? "0.01" : undefined)} maxLength={f.type ? undefined : 160} {...common} />
              )}
              {f.hint && <small className="muted">{tx(f.hint)}</small>}
            </label>
          );
        })}
      </div>
      <div className="row">
        <button className="primary" disabled={busy}>
          {tx(label)}
        </button>
        {cancel && (
          <button type="button" onClick={cancel}>
            <X /> {tx("Cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
const words = (list: readonly string[]): [string, string][] => list.map((x) => [x, tx(x)]);
const payFields = (left: number): Field[] => [
  { k: "amount", label: "Amount", type: "number", min: 0.01, max: left },
  { k: "method", label: "Method", type: "select", options: words(PAYMENT_METHODS) },
  { k: "reference", label: "Reference number", optional: true },
];
const reason: Field = { k: "body", label: "Reason" };
// A file Excel opens with Arabic intact. A cell never starts a formula.
function toExcel(name: string, head: string[], rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    const t = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v);
    return '"' + t.replace(/"/g, '""') + '"';
  };
  const text = [head.map((h) => tx(h)), ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  saveBlob(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }), name + ".csv");
}
const Export = ({ run }: { run: () => void }) => (
  <button type="button" onClick={run}>
    <FileDown /> {tx("Export to Excel")}
  </button>
);
function Search({ value, set, label }: { value: string; set: (v: string) => void; label: string }) {
  return <input type="search" className="account-search" dir="auto" aria-label={tx(label)} placeholder={tx(label)} value={value} onChange={(e) => set(e.target.value)} />;
}
// Every learner's statement, from their own rows only.
function useStatements(rows: Row[]) {
  return useMemo(() => {
    const own = new Map<string, Row[]>();
    for (const r of rows)
      if ((r.kind === "charge" || r.kind === "invoice" || r.kind === "payment") && r.student)
        own.get(r.student)?.push(r) || own.set(r.student, [r]);
    return new Map([...own].map(([id, list]) => [id, statement(list, id)]));
  }, [rows]);
}

// ── Home ──────────────────────────────────────────────────────────────────
export function AccountHome({ rows, go }: { rows: Row[]; go: (page: string) => void }) {
  const all = useStatements(rows);
  const months = useMemo(() => monthlySummary(rows, 6), [rows]);
  const list = [...all.values()];
  const slips = rows.filter((r) => r.kind === "payslip" && r.contract);
  const waiting: [string, number, string][] = [
    ["Learners with overdue fees", list.filter((x) => x.late > 0).length, "Overdue fees"],
    ["Statements returned to correct", slips.filter((r) => r.status === "Draft" && r.response).length, "Payroll"],
    ["Statements waiting for approval", slips.filter((r) => r.status === "Submitted").length, "Payroll"],
    ["Approved statements to pay", slips.filter((r) => ["Approved", "PartiallyPaid", "Deferred"].includes(r.status)).length, "Payroll"],
    ["Approved advances to pay", rows.filter((r) => r.kind === "advance" && r.status === "Approved").length, "Advances"],
  ];
  return (
    <div className="stack">
      <section className="panel stack">
        <h2>{tx("Waiting for you")}</h2>
        <div className="figures">
          {waiting.map(([label, n, page]) => (
            <button key={label} type="button" onClick={() => go(page)}>
              <small>{tx(label)}</small>
              <strong>{n}</strong>
            </button>
          ))}
        </div>
      </section>
      <section className="panel stack">
        <h2>{tx("Money in and out by month")}</h2>
        <Table
          head={["Month", "Invoiced", "Collected", "Salaries paid", "Advances paid", "Balance"]}
          empty="Nothing recorded yet"
          rows={months.map((m) => ({
            key: m.month,
            cells: [monthText(m.month), <Money n={m.billed} />, <Money n={m.collected} />, <Money n={m.salaries} />, <Money n={m.advances} />, <b><Money n={m.net} /></b>],
          }))}
        />
      </section>
    </div>
  );
}

// ── Learners' fees ────────────────────────────────────────────────────────
export function StudentFees({ rows, users, me, busy, send }: Props) {
  const [open, setOpen] = useState("");
  const [find, setFind] = useState("");
  const all = useStatements(rows);
  const learners = users.filter((u) => u.role === "student").sort(byName);
  const person = learners.find((u) => u.id === open);
  if (person)
    return <Statement key={person.id} person={person} rows={rows} me={me} busy={busy} send={send} back={() => setOpen("")} />;
  const shown = learners.filter((u) => (u.name + " " + (u.email || "")).toLowerCase().includes(find.toLowerCase()));
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Learners' accounts")}</h2>
        <Search value={find} set={setFind} label="Search for a learner" />
      </div>
      <Table
        head={["Learner", "Fees", "Paid so far", "Left", "Overdue", "Statement"]}
        empty="No learners found"
        rows={shown.slice(0, 200).map((u) => {
          const x = all.get(u.id);
          return {
            key: u.id,
            cells: [
              <b dir="auto">{u.name}</b>, <Money n={x?.net} />, <Money n={x?.paid} />, <Money n={x?.left} />,
              x?.late ? <span className="tag off"><Money n={x.late} /></span> : "—",
              <button type="button" onClick={() => setOpen(u.id)} aria-label={tx("Open the statement") + " · " + u.name}>{tx("View")}</button>,
            ],
          };
        })}
      />
      {shown.length > 200 && <small className="muted">{tx("The first 200 are shown. Search to find others.")}</small>}
    </section>
  );
}
function Statement({ person, rows, me, busy, send, back }: { person: Person; rows: Row[]; me: Person; busy: boolean; send: Send; back: () => void }) {
  const own = rows.filter((r) => r.student === person.id);
  const x = statement(own, person.id);
  const [form, setForm] = useState("");
  const [picked, pick] = useState<string[]>([]);
  const [cancelling, setCancelling] = useState("");
  const close = () => setForm("");
  const chosen = x.loose.filter((c) => picked.includes(c.id));
  const plans = rows.filter((r) => r.kind === "feeplan" && r.status === "Active");
  const grants = rows.filter((r) => r.kind === "scholarship" && r.status === "Active");
  const grantOptions: [string, string][] = grants.map((g) => [g.id, g.title + " · " + (g.percent ? g.percent + "%" : amount(g.amount) + " " + tx(PAY_CURRENCY))]);
  const act = (p: any) => send({ student: person.id, ...p });
  const forms: Record<string, React.ReactNode> = {
    plan: !plans.length ? <p className="empty">{tx("Add a fee plan first, from the setup pages.")}</p> : (
      <Form
        title="Give the learner a fee plan" label="Add the plan's fees" busy={busy} cancel={close} init={{ due: cairoDay(), invoice: "yes" }}
        fields={[
          { k: "plan", label: "Fee plan", type: "select", options: plans.map((p) => [p.id, p.title + " · " + amount(p.amount) + " " + tx(PAY_CURRENCY)]) },
          { k: "due", label: "First due date", type: "date", hint: "Each installment falls a month after the one before." },
          { k: "scholarship", label: "Scholarship", type: "select", optional: true, options: grantOptions },
          { k: "invoice", label: "Invoices", type: "select", options: [["yes", tx("Issue an invoice for each due date")], ["no", tx("Issue them later")]] },
        ]}
        save={(v) => act({ action: "planAssign", ...v, invoice: v.invoice === "yes" })}
      />
    ),
    fee: (
      <Form
        title="Add a fee" label="Add the fee" busy={busy} cancel={close} init={{ due: cairoDay(), category: "Other" }}
        fields={[
          { k: "title", label: "Description" },
          { k: "category", label: "Type", type: "select", options: words(FEE_TYPES) },
          { k: "amount", label: "Amount", type: "number", min: 0.01 },
          { k: "due", label: "Payment due", type: "date" },
        ]}
        save={(v) => act({ action: "chargeAdd", ...v })}
      />
    ),
    grant: !grants.length ? <p className="empty">{tx("Add a scholarship first, from the setup pages.")}</p> : (
      <Form
        title="Apply a scholarship to the chosen fees" label="Apply" busy={busy} cancel={close}
        fields={[{ k: "scholarship", label: "Scholarship", type: "select", options: grantOptions }]}
        save={(v) => act({ action: "scholarshipApply", charges: chosen.map((c) => c.id), ...v })}
      />
    ),
    invoice: (
      <Form
        title="Issue an invoice for the chosen fees" label="Issue the invoice" busy={busy} cancel={close}
        init={{ due: chosen.map((c) => c.due!).sort()[0] }}
        fields={[{ k: "due", label: "Payment due", type: "date" }]}
        save={async (v) => {
          const ok = await act({ action: "invoiceIssue", charges: chosen.map((c) => c.id), ...v });
          if (ok) pick([]);
          return ok;
        }}
      />
    ),
  };
  const payments = own.filter((r) => r.kind === "payment" && r.invoice);
  return (
    <div className="stack">
      <div className="row between">
        <h2 dir="auto">{person.name}</h2>
        <button type="button" onClick={back}>{tx("All learners")}</button>
      </div>
      <Tiles
        items={[
          ["Fees", <Money n={x.gross} />], ["Discounts", <Money n={x.discount} />], ["After discounts", <Money n={x.net} />],
          ["Paid so far", <Money n={x.paid} />], ["Left", <Money n={x.left} />], ["Overdue", <Money n={x.late} />],
        ]}
      />
      <section className="panel stack">
        <div className="row between">
          <h2>{tx("Fees")}</h2>
          <div className="row">
            <button type="button" className="primary" onClick={() => setForm("plan")}><Plus /> {tx("Fee plan")}</button>
            <button type="button" onClick={() => setForm("fee")}><Plus /> {tx("Single fee")}</button>
            <button type="button" disabled={!chosen.length} onClick={() => setForm("grant")}>{tx("Apply a scholarship")}</button>
            <button type="button" disabled={!chosen.length} onClick={() => setForm("invoice")}><Receipt /> {tx("Issue an invoice")}</button>
          </div>
        </div>
        {!!x.loose.length && <p className="hint">{tx("Tick fees that are not invoiced yet to issue an invoice or apply a scholarship.")}</p>}
        {form && (["grant", "invoice"].includes(form) && !chosen.length ? null : forms[form])}
        {cancelling && (
          <Form key={cancelling} title="Cancel this fee" label="Cancel the fee" busy={busy} cancel={() => setCancelling("")} fields={[reason]} save={(v) => send({ action: "chargeCancel", id: cancelling, ...v })} />
        )}
        <Table
          head={["Choose", "Description", "Type", "Payment due", "Amount", "Discount", "To pay", "Invoice"]}
          empty="No fees yet"
          rows={[...x.charges].sort((a, b) => a.due!.localeCompare(b.due!)).map((c) => ({
            key: c.id,
            cells: [
              c.invoice ? "" : (
                <input type="checkbox" aria-label={tx("Choose") + " · " + c.title} checked={picked.includes(c.id)} onChange={(e) => pick(e.target.checked ? [...picked, c.id] : picked.filter((y) => y !== c.id))} />
              ),
              <b dir="auto">{c.title}</b>, tx(c.category!), dayText(c.due), <Money n={c.amount} />, c.discount ? <Money n={c.discount} /> : "—", <Money n={net(c)} />,
              c.invoice ? <bdi dir="ltr">{rows.find((r) => r.id === c.invoice)?.title}</bdi> : (
                <button type="button" onClick={() => setCancelling(c.id)} aria-label={tx("Cancel the fee") + " · " + c.title}><Ban /> {tx("Cancel")}</button>
              ),
            ],
          }))}
        />
      </section>
      <section className="panel stack">
        <h2>{tx("Invoices")}</h2>
        <InvoiceTable list={x.invoices} users={[person]} busy={busy} send={send} />
      </section>
      <section className="panel stack">
        <h2>{tx("Payments received")}</h2>
        <Table
          head={["Receipt", "Invoice", "Date", "Method", "Amount", "Status", "File"]}
          empty="No payments yet"
          rows={payments.map((r) => ({
            key: r.id,
            cells: [
              <bdi dir="ltr">{r.receipt}</bdi>, <bdi dir="ltr">{r.title}</bdi>, dayText(r.paidAt), tx(r.method!), <Money n={r.amount} />, <Status v={r.status === "Confirmed" ? "Paid" : "Cancelled"} />,
              <button type="button" onClick={() => downloadReceipt(r, person.name)} aria-label={tx("Receipt") + " " + r.receipt}><FileDown /> PDF</button>,
            ],
          }))}
        />
        {me.role === "accountant" && !!payments.length && <small className="muted">{tx("Refunds are made by the administration, from the payments page.")}</small>}
      </section>
    </div>
  );
}
type Invoice = { r: Row } & ReturnType<typeof invoiceState>;
function InvoiceTable({ list, users, busy, send, named }: { list: Invoice[]; users: Person[]; busy: boolean; send: Send; named?: boolean }) {
  const [open, setOpen] = useState<{ id: string; what: "pay" | "cancel" } | null>(null);
  const x = open && list.find((i) => i.r.id === open.id);
  return (
    <>
      {x && open.what === "pay" && (
        <Form
          key={x.r.id} title="Record a payment" label="Record and issue a receipt" busy={busy} cancel={() => setOpen(null)} init={{ amount: x.left, paidAt: cairoDay() }}
          fields={[...payFields(x.left), { k: "paidAt", label: "Payment date", type: "date", max: cairoDay() }]}
          save={(v) => send({ action: "feePay", id: x.r.id, ...v })}
        />
      )}
      {x && open.what === "cancel" && (
        <Form key={x.r.id + "c"} title="Cancel this invoice" label="Cancel the invoice" busy={busy} cancel={() => setOpen(null)} fields={[reason]} save={(v) => send({ action: "invoiceCancel", id: x.r.id, ...v })} />
      )}
      <Table
        head={["Invoice", ...(named ? ["Learner"] : []), "Payment due", "Total", "Paid so far", "Left", "Status", "Actions"]}
        empty="No invoices yet"
        rows={list.slice(0, 300).map((i) => ({
          key: i.r.id,
          cells: [
            <bdi dir="ltr">{i.r.title}</bdi>, ...(named ? [<b dir="auto">{nameIn(users, i.r.student)}</b>] : []),
            dayText(i.r.due), <Money n={i.total} />, <Money n={i.paid} />, <Money n={i.left} />,
            <><Status v={i.status} />{i.late && <small className="under">{i.days} {tx("days late")}</small>}</>,
            <span className="row tight">
              {i.left > 0 && <button type="button" className="primary" onClick={() => setOpen({ id: i.r.id, what: "pay" })} aria-label={tx("Record a payment") + " · " + i.r.title}><Wallet /> {tx("Pay")}</button>}
              {i.status !== "Cancelled" && <button type="button" onClick={() => invoiceFile(i, nameIn(users, i.r.student))} aria-label={"PDF " + i.r.title}><FileDown /> PDF</button>}
              {i.status !== "Cancelled" && !i.paid && <button type="button" onClick={() => setOpen({ id: i.r.id, what: "cancel" })} aria-label={tx("Cancel the invoice") + " · " + i.r.title}><Ban /> {tx("Cancel")}</button>}
            </span>,
          ],
        }))}
      />
    </>
  );
}
async function invoiceFile(i: Invoice, learner: string) {
  const el = a4Sheet();
  const cash = (n: number) => `<span dir="ltr">${amount(n)} ${PAY_CURRENCY}</span>`;
  const line = (a: string, b: number) => `<p style="display:flex;justify-content:space-between;margin:6px 0"><span>${a}</span><b>${cash(b)}</b></p>`;
  el.innerHTML = `
  <style>table{width:100%;border-collapse:collapse}th{background:#f2f1f4;text-align:right;padding:9px}td{border-bottom:1px solid #e2dfe3;padding:9px}h1{margin:0;color:#0b3d2e;font-size:26px}</style>
  <div style="display:flex;justify-content:space-between;border-bottom:3px solid #0b3d2e;padding-bottom:16px;margin-bottom:22px">
    <div><h1>فاتورة</h1><p style="margin:6px 0 0"><b>أكاديمية أمة</b> · UMA Academy</p></div>
    <div style="text-align:left"><b dir="ltr" style="font-size:18px">${esc(i.r.title)}</b><p style="margin:6px 0 0">تاريخ الاستحقاق · Due <span dir="ltr">${esc(i.r.due)}</span></p></div>
  </div>
  <p>الطالب · Learner: <b dir="auto">${esc(learner)}</b></p>
  <table><thead><tr><th>البيان · Description</th><th>المبلغ · Amount</th><th>الخصم · Discount</th><th>الصافي · Net</th></tr></thead><tbody>
  ${i.charges.map((c) => `<tr><td dir="auto">${esc(c.title)}</td><td>${cash(c.amount || 0)}</td><td>${cash(c.discount || 0)}</td><td>${cash(net(c))}</td></tr>`).join("")}
  </tbody></table>
  <div style="margin:20px 0 0 auto;width:300px">${line("الإجمالي · Total", i.total)}${line("المدفوع · Paid", i.paid)}${line("المتبقي · Left", i.left)}</div>`;
  saveBlob((await pdfFromElement(el, i.r.title)).blob, i.r.title + ".pdf");
}
export function Invoices({ rows, users, busy, send }: Props) {
  const [find, setFind] = useState("");
  const [status, setStatus] = useState("");
  const all = useStatements(rows);
  const list = [...all.values()]
    .flatMap((x) => x.invoices)
    .filter((i) => (!status || i.status === status) && (i.r.title + " " + nameIn(users, i.r.student)).toLowerCase().includes(find.toLowerCase()))
    .sort((a, b) => b.r.title.localeCompare(a.r.title));
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Invoices")}</h2>
        <div className="row">
          <Search value={find} set={setFind} label="Search by number or learner" />
          <select aria-label={tx("Status")} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{tx("All statuses")}</option>
            {["Issued", "PartiallyPaid", "Overdue", "Paid", "Cancelled"].map((v) => <option key={v} value={v}>{tx(v)}</option>)}
          </select>
          <Export run={() => toExcel("invoices", ["Invoice", "Learner", "Payment due", "Total", "Paid so far", "Left", "Status"], list.map((i) => [i.r.title, nameIn(users, i.r.student), i.r.due!, i.total, i.paid, i.left, tx(i.status)]))} />
        </div>
      </div>
      <InvoiceTable list={list} users={users} busy={busy} send={send} named />
      {list.length > 300 && <small className="muted">{tx("The latest 300 are shown. Search to find others.")}</small>}
    </section>
  );
}
// The learner's own invoices, or each child's for a parent: read only.
export function MyInvoices({ rows, users }: { rows: Row[]; users: Person[] }) {
  const all = useStatements(rows.filter((r) => r.kind !== "payment" || r.invoice));
  const list = [...all].filter(([, x]) => x.invoices.length);
  if (!list.length) return <section className="panel"><p className="empty">{tx("No invoices yet")}</p></section>;
  return (
    <div className="stack">
      {list.map(([id, x]) => (
        <section className="panel stack" key={id}>
          <h2 dir="auto">{nameIn(users, id)}</h2>
          <Tiles items={[["Fees", <Money n={x.net} />], ["Paid so far", <Money n={x.paid} />], ["Left", <Money n={x.left} />], ["Overdue", <Money n={x.late} />]]} />
          <Table
            head={["Invoice", "Fees", "Payment due", "Total", "Paid so far", "Left", "Status", "File"]}
            empty="No invoices yet"
            rows={[...x.invoices].sort((a, b) => a.r.due!.localeCompare(b.r.due!)).map((i) => ({
              key: i.r.id,
              cells: [
                <bdi dir="ltr">{i.r.title}</bdi>, <span dir="auto">{i.charges.map((c) => c.title).join(" + ")}</span>, dayText(i.r.due), <Money n={i.total} />, <Money n={i.paid} />, <b><Money n={i.left} /></b>,
                <span><Status v={i.status} />{i.late && <small className="under">{i.days} {tx("days late")}</small>}</span>,
                <button type="button" onClick={() => invoiceFile(i, nameIn(users, id))} aria-label={"PDF " + i.r.title}><FileDown /> PDF</button>,
              ],
            }))}
          />
        </section>
      ))}
      <small className="muted">{tx("Fees are paid at the academy. Receipts are on the Payments page.")}</small>
    </div>
  );
}
const AGES = ["Not due yet", "1–30 days", "31–60 days", "61–90 days", "Over 90 days"];
export function OverdueFees({ rows, users }: Props) {
  const all = useStatements(rows);
  const [late, setLate] = useState(true);
  const list = [...all].filter(([, x]) => (late ? x.late > 0 : x.left > 0)).sort((a, b) => b[1].late - a[1].late);
  const sum = AGES.map((_, i) => list.reduce((n, [, x]) => n + x.ages[i], 0));
  const contact = (id: string) => rows.find((r) => r.kind === "profile" && r.ref === id)?.phone || "";
  // The learner's phone, or a parent's.
  const phone = (id: string) =>
    contact(id) || rows.filter((r) => r.kind === "guardian" && r.student === id).map((g) => contact(g.ref!)).find(Boolean) || "";
  return (
    <div className="stack">
      <Tiles items={AGES.map((a, i) => [a, <Money key={a} n={sum[i]} />])} />
      <section className="panel stack">
        <div className="row between">
          <h2>{tx("Fees by how late they are")}</h2>
          <div className="row">
            <label className="check">
              <input type="checkbox" checked={late} onChange={(e) => setLate(e.target.checked)} /> {tx("Overdue only")}
            </label>
            <Export run={() => toExcel("overdue-fees", ["Learner", "Phone", ...AGES, "Total"], list.map(([id, x]) => [nameIn(users, id), phone(id), ...x.ages, x.left]))} />
          </div>
        </div>
        <Table
          head={["Learner", "Phone", ...AGES, "Total"]}
          empty="No overdue fees"
          rows={list.map(([id, x]) => ({
            key: id,
            cells: [<b dir="auto">{nameIn(users, id)}</b>, <bdi dir="ltr">{phone(id) || "—"}</bdi>, ...x.ages.map((n) => (n ? <Money n={n} /> : "—")), <b><Money n={x.left} /></b>],
          }))}
        />
      </section>
    </div>
  );
}

// ── Teachers' pay ─────────────────────────────────────────────────────────
const basis = (r: Row) => (
  <span>
    {tx(r.mode!)} · <Money n={r.kind === "payslip" ? r.rate : r.amount} />
  </span>
);
const sumOf = (r: Row, bonus: boolean) => (r.pay || []).filter((l) => (l.type === "bonus") === bonus).reduce((n, l) => n + l.amount, 0);
export function Payroll({ rows, users, me, busy, send }: Props) {
  const admin = me.role === "admin";
  const today = cairoDay();
  // The month that is ending, or the one just finished.
  const [month, setMonth] = useState(() =>
    Number(today.slice(8)) >= 20 ? today.slice(0, 7) : new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 15)).toISOString().slice(0, 7),
  );
  const [open, setOpen] = useState<{ id: string; what: string } | null>(null);
  const slips = rows.filter((r) => r.kind === "payslip" && r.contract);
  const list = slips.filter((r) => r.month === month).sort((a, b) => nameIn(users, a.teacher).localeCompare(nameIn(users, b.teacher)));
  const drafts = list.filter((r) => r.status === "Draft").length;
  const missing = users.filter((u) => u.role === "teacher" && u.enabled !== false && !contractFor(rows, u.id, month));
  const total = (of: Row[], f: (r: Row) => number) => of.reduce((n, r) => n + f(r), 0);
  const months = [...new Set(slips.map((r) => r.month!))].sort().reverse();
  const at = open && slips.find((r) => r.id === open.id);
  const toggle = (id: string, what: string) => setOpen(open?.id === id && open.what === what ? null : { id, what });
  return (
    <div className="stack">
      <section className="panel stack">
        <div className="row between">
          <label>
            {tx("Month")}
            <input type="month" dir="ltr" value={month} max={thisMonth()} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" className={list.length ? "" : "primary"} disabled={busy} onClick={() => send({ action: "payrollPrepare", month })}>
              <Calculator /> {tx(list.length ? "Calculate again" : "Calculate the month")}
            </button>
            {!!drafts && (
              <button type="button" className="primary" disabled={busy} onClick={() => send({ action: "payrollSubmit", month })}>
                <SendIcon /> {tx("Send for approval")}
              </button>
            )}
            {!!list.length && (
              <Export run={() => toExcel("payroll-" + month, ["Teacher", "Pay basis", "Classes", "Hours", "Basic pay", "Extras", "Deductions", "Net pay", "Paid so far", "Status"], list.map((r) => [nameIn(users, r.teacher), tx(r.mode!) + " " + r.rate, r.classes?.length || 0, r.hours || 0, r.gross || 0, sumOf(r, true), sumOf(r, false), r.amount || 0, slipPaid(r), tx(r.status)]))} />
            )}
          </div>
        </div>
        <small className="muted">{tx("Each teacher is paid by their contract for the classes with attendance taken. The secretariat's record of late and absent teachers is deducted as the contract says.")}</small>
        {!!missing.length && (
          <p className="notice-line">
            <AlertTriangle /> {tx("No contract in this month:")} <span dir="auto">{missing.map((u) => u.name).join(activeLocale().startsWith("ar") ? "، " : ", ")}</span>
          </p>
        )}
      </section>
      {!!list.length && (
        <Tiles
          items={[
            ["Basic pay", <Money n={total(list, (r) => r.gross || 0)} />], ["Extras", <Money n={total(list, (r) => sumOf(r, true))} />],
            ["Deductions", <Money n={total(list, (r) => sumOf(r, false))} />], ["Net pay", <Money n={total(list, (r) => r.amount || 0)} />],
            ["Paid so far", <Money n={total(list, slipPaid)} />], ["Left", <Money n={total(list, (r) => (r.amount || 0) - slipPaid(r))} />],
          ]}
        />
      )}
      <section className="panel stack">
        <h2>{tx("Pay statements")} · {monthText(month)}</h2>
        <Table
          head={["Teacher", "Pay basis", "Classes", "Basic pay", "Extras", "Deductions", "Net pay", "Status", "Actions"]}
          empty="This month is not calculated yet"
          rows={list.map((r) => {
            const who = nameIn(users, r.teacher);
            return {
              key: r.id,
              cells: [
                <b dir="auto">{who}</b>, basis(r),
                <>{r.classes?.length || 0}{!!r.skipped?.length && <small className="under">{r.skipped.length} {tx("not counted")}</small>}</>,
                <Money n={r.gross} />, <Money n={sumOf(r, true)} />, <Money n={sumOf(r, false)} />, <b><Money n={r.amount} /></b>,
                <><Status v={r.status} />{r.status === "PartiallyPaid" && <small className="under">{tx("Left")}: <Money n={r.amount! - slipPaid(r)} /></small>}{r.response && <small className="under" dir="auto">{r.response}</small>}</>,
                <span className="row tight">
                  <button type="button" aria-expanded={open?.id === r.id && open.what === "details"} onClick={() => toggle(r.id, "details")} aria-label={tx("Details") + " · " + who}>{tx("Details")}</button>
                  {admin && r.status === "Submitted" && (
                    <>
                      <button type="button" className="primary" disabled={busy} onClick={() => send({ action: "payrollApprove", id: r.id })} aria-label={tx("Approve") + " · " + who}><CheckCircle2 /> {tx("Approve")}</button>
                      <button type="button" onClick={() => toggle(r.id, "return")} aria-label={tx("Return") + " · " + who}><Undo2 /> {tx("Return")}</button>
                    </>
                  )}
                  {["Approved", "PartiallyPaid", "Deferred"].includes(r.status) && <button type="button" className="primary" onClick={() => toggle(r.id, "pay")} aria-label={tx("Pay") + " · " + who}><Wallet /> {tx("Pay")}</button>}
                  {r.status === "Approved" && <button type="button" onClick={() => toggle(r.id, "defer")} aria-label={tx("Defer") + " · " + who}>{tx("Defer")}</button>}
                </span>,
              ],
            };
          })}
        />
        {at && at.month === month && open.what === "details" && <SlipDetails slip={at} who={nameIn(users, at.teacher)} rows={rows} />}
        {at && open.what === "return" && at.status === "Submitted" && (
          <Form key={at.id} title="Return the statement to the accountant" label="Return" busy={busy} cancel={() => setOpen(null)} fields={[{ k: "body", label: "What needs correcting?" }]} save={(v) => send({ action: "payrollReturn", id: at.id, ...v })} />
        )}
        {at && open.what === "pay" && SETTLED.includes(at.status) && at.status !== "Paid" && (
          <>
            <PayTo rows={rows} teacher={at.teacher!} />
            <Form key={at.id} title="Record the salary payment" label="Record the payment" busy={busy} cancel={() => setOpen(null)} init={{ amount: Math.round((at.amount! - slipPaid(at)) * 100) / 100 }} fields={payFields(at.amount!)} save={(v) => send({ action: "payrollPay", id: at.id, ...v })} />
          </>
        )}
        {at && open.what === "defer" && at.status === "Approved" && (
          <Form key={at.id} title="Defer this payment" label="Defer" busy={busy} cancel={() => setOpen(null)} fields={[reason]} save={(v) => send({ action: "payrollDefer", id: at.id, ...v })} />
        )}
      </section>
      <section className="panel stack">
        <h2>{tx("Earlier months")}</h2>
        <Table
          head={["Month", "Statements", "Basic pay", "Net pay", "Paid so far", "Left", "View"]}
          empty="No payroll yet"
          rows={months.map((m) => {
            const of = slips.filter((r) => r.month === m);
            return {
              key: m,
              cells: [
                monthText(m), of.length, <Money n={total(of, (r) => r.gross || 0)} />, <Money n={total(of, (r) => r.amount || 0)} />, <Money n={total(of, slipPaid)} />, <Money n={total(of, (r) => (r.amount || 0) - slipPaid(r))} />,
                <button type="button" onClick={() => setMonth(m)} aria-label={tx("View") + " · " + monthText(m)}>{tx("View")}</button>,
              ],
            };
          })}
        />
      </section>
    </div>
  );
}
function PayTo({ rows, teacher }: { rows: Row[]; teacher: string }) {
  const p = rows.find((r) => r.kind === "profile" && r.ref === teacher) as any;
  const to = [p?.payTo?.holder, p?.payTo?.number, p?.payTo?.bank].filter(Boolean).join(" · ") || p?.details || "";
  return (
    <p className="hint">
      {tx("Pay to")}: {p?.method ? tx(p.method) : tx("Not specified")} {to && <bdi>· {to}</bdi>}
    </p>
  );
}
function SlipDetails({ slip, who, rows }: { slip: Row; who: string; rows: Row[] }) {
  const time = (v: string) => new Date(v).toLocaleString(activeLocale(), { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <div className="stack slip-details">
      <div className="row between">
        <h3 dir="auto">{who}</h3>
        {SETTLED.includes(slip.status) && (
          <button type="button" onClick={() => downloadPayslip(slip, who)}><FileDown /> PDF</button>
        )}
      </div>
      <Table
        head={["Item", "Amount"]}
        empty="Nothing recorded yet"
        rows={[
          { key: "gross", cells: [<>{tx("Basic pay")} · {basis(slip)}</>, <Money n={slip.gross} />] },
          ...(slip.pay || []).map((l, i) => ({ key: String(i), cells: [lineTitle(l.title), <bdi dir="ltr">{l.type === "bonus" ? "+" : "−"} {amount(l.amount)}</bdi>] })),
          { key: "net", cells: [<b>{tx("Net pay")}</b>, <b><Money n={slip.amount} /></b>] },
        ]}
      />
      {!!slip.short && <p className="notice-line"><AlertTriangle /> {tx("Deductions are more than the month's pay by")} <Money n={slip.short} /></p>}
      <Table
        head={["Date", "Course", "Minutes", "Counted"]}
        empty="No classes in this month yet."
        rows={[...(slip.classes || []).map((c) => ({ ...c, reason: "" })), ...(slip.skipped || [])]
          .sort((a, b) => a.start.localeCompare(b.start))
          .map((c) => ({
            key: c.id,
            cells: [time(c.start), <span dir="auto">{c.course || c.title}</span>, c.minutes, c.reason ? <span className="tag off">{tx(c.reason)}</span> : <span className="tag ok">{tx("Yes")}</span>],
          }))}
      />
      {!!slip.paidParts?.length && (
        <Table head={["Payment date", "Method", "Reference number", "Amount"]} empty="No payments yet" rows={slip.paidParts.map((x, i) => ({ key: String(i), cells: [dayText(x.at), tx(x.method), <bdi dir="ltr">{x.reference || "—"}</bdi>, <Money n={x.amount} />] }))} />
      )}
      <PayTo rows={rows} teacher={slip.teacher!} />
    </div>
  );
}
const teacherOptions = (users: Person[]): [string, string][] =>
  users.filter((u) => u.role === "teacher" && u.enabled !== false).sort(byName).map((u) => [u.id, u.name]);
export function Contracts({ rows, users, me, busy, send }: Props) {
  const admin = me.role === "admin";
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const [ending, setEnding] = useState("");
  const list = rows.filter((r) => r.kind === "contract").sort((a, b) => a.title.localeCompare(b.title) || b.start!.localeCompare(a.start!));
  const used = (id: string) => rows.some((r) => r.kind === "payslip" && r.contract === id && SETTLED.includes(r.status));
  const old = edit && edit !== "new" ? edit : undefined;
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Teacher contracts")}</h2>
        {admin && <button type="button" className="primary" onClick={() => setEdit("new")}><Plus /> {tx("New contract")}</button>}
      </div>
      {!admin && <small className="muted">{tx("Contracts are set by the administration.")}</small>}
      {edit && (
        <Form
          key={old?.id || "new"} title={old ? "Edit the contract" : "New contract"} busy={busy} cancel={() => setEdit(null)}
          init={old ? { ...old } : { start: thisMonth() }}
          fields={[
            { k: "teacher", label: "Teacher", type: "select", options: teacherOptions(users) },
            { k: "mode", label: "Pay basis", type: "select", options: words(PAY_BASES) },
            { k: "amount", label: "Amount (per class, hour or month)", type: "number", min: 0.01 },
            { k: "lateFine", label: "Deduction for each late class", type: "number", min: 0, optional: true },
            { k: "absentFine", label: "Deduction for each absence", type: "number", min: 0, optional: true, hint: "A class the teacher missed is never paid per class or per hour." },
            { k: "start", label: "From month", type: "month" },
            { k: "end", label: "To month", type: "month", optional: true, hint: "Leave it empty for an open contract." },
            { k: "body", label: "Notes", optional: true },
          ]}
          save={(v) => send({ action: "contractSave", id: old?.id, ...v })}
        />
      )}
      {ending && (
        <Form key={ending} title="End the contract" label="End the contract" busy={busy} cancel={() => setEnding("")} init={{ end: thisMonth() }} fields={[{ k: "end", label: "Last month", type: "month" }]} save={(v) => send({ action: "contractEnd", id: ending, ...v })} />
      )}
      <Table
        head={["Teacher", "Pay basis", "Late class", "Absence", "From month", "To month", ...(admin ? ["Actions"] : [])]}
        empty="No contracts yet"
        rows={list.map((r) => ({
          key: r.id,
          cells: [
            <b dir="auto">{nameIn(users, r.teacher)}</b>, basis(r), r.lateFine ? <Money n={r.lateFine} /> : "—", r.absentFine ? <Money n={r.absentFine} /> : "—", monthText(r.start), r.end ? monthText(r.end) : tx("Open-ended"),
            ...(admin ? [
              <span className="row tight">
                {!used(r.id) && <button type="button" onClick={() => setEdit(r)} aria-label={tx("Edit") + " · " + r.title}><Pencil /> {tx("Edit")}</button>}
                {!r.end && <button type="button" onClick={() => setEnding(r.id)} aria-label={tx("End the contract") + " · " + r.title}>{tx("End the contract")}</button>}
              </span>,
            ] : []),
          ],
        }))}
      />
    </section>
  );
}
export function Adjustments({ rows, users, busy, send }: Props) {
  const [form, setForm] = useState("");
  const [month, setMonth] = useState("");
  const list = rows.filter((r) => r.kind === "adjustment" && (!month || r.month === month));
  const settled = (r: Row) => rows.some((x) => x.kind === "payslip" && x.teacher === r.teacher && x.month === r.month && SETTLED.includes(x.status));
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Extras and deductions")}</h2>
        <div className="row">
          <label>{tx("Month")} <input type="month" dir="ltr" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
          <button type="button" className="primary" onClick={() => setForm("Bonus")}><Plus /> {tx("Extra")}</button>
          <button type="button" onClick={() => setForm("Deduction")}><Plus /> {tx("Deduction")}</button>
        </div>
      </div>
      <small className="muted">{tx("Lateness and absence are deducted by themselves from the secretariat's record. Record only other deductions here.")}</small>
      {form && (
        <Form
          key={form} title={form === "Bonus" ? "New extra" : "New deduction"} busy={busy} cancel={() => setForm("")} init={{ month: thisMonth() }}
          fields={[
            { k: "teacher", label: "Teacher", type: "select", options: teacherOptions(users) },
            { k: "category", label: "Type", type: "select", options: words(form === "Bonus" ? EXTRA_REASONS : CUT_REASONS) },
            { k: "amount", label: "Amount", type: "number", min: 0.01 },
            { k: "month", label: "Month", type: "month" },
            reason,
          ]}
          save={(v) => send({ action: "adjustAdd", mode: form, ...v })}
        />
      )}
      <Table
        head={["Teacher", "Month", "Type", "Amount", "Reason", "Recorded by", "Status"]}
        empty="No extras or deductions yet"
        rows={list.map((r) => ({
          key: r.id,
          cells: [
            <b dir="auto">{nameIn(users, r.teacher)}</b>, monthText(r.month), <>{tx(r.mode === "Bonus" ? "Extra" : "Deduction")} · {tx(r.category!)}</>, <bdi dir="ltr">{r.mode === "Bonus" ? "+" : "−"} {amount(r.amount)}</bdi>, <span dir="auto">{r.body}</span>, <span dir="auto">{nameIn(users, r.author)}</span>,
            r.status === "Active" && !settled(r) ? <button type="button" disabled={busy} onClick={() => confirm(tx("Cancel this record?")) && send({ action: "adjustCancel", id: r.id })} aria-label={tx("Cancel") + " · " + r.title}><Ban /> {tx("Cancel")}</button> : <Status v={r.status} plain />,
          ],
        }))}
      />
    </section>
  );
}
export function Advances({ rows, users, me, busy, send }: Props) {
  const admin = me.role === "admin";
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState("");
  const list = rows.filter((r) => r.kind === "advance");
  const set = (id: string, status: string) => send({ action: "advanceStatus", id, status });
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Advances")}</h2>
        <button type="button" className="primary" onClick={() => setAdding(true)}><Plus /> {tx("New advance")}</button>
      </div>
      <small className="muted">{tx("The administration approves an advance, the accountant pays it, and its installments come off the monthly pay by themselves.")}</small>
      {adding && (
        <Form
          title="New advance" busy={busy} cancel={() => setAdding(false)} init={{ parts: 1, month: thisMonth() }}
          fields={[
            { k: "teacher", label: "Teacher", type: "select", options: teacherOptions(users) },
            { k: "amount", label: "Amount", type: "number", min: 0.01 },
            { k: "parts", label: "Number of installments", type: "number", min: 1, max: 24, step: "1" },
            { k: "month", label: "First deduction month", type: "month" },
            reason,
          ]}
          save={(v) => send({ action: "advanceAdd", ...v })}
        />
      )}
      {paying && (
        <Form key={paying} title="Record paying the advance" label="Record the payment" busy={busy} cancel={() => setPaying("")} fields={payFields(0).slice(1)} save={(v) => send({ action: "advanceStatus", id: paying, status: "Disbursed", ...v })} />
      )}
      <Table
        head={["Teacher", "Amount", "Installments", "From month", "Left", "Reason", "Status", "Actions"]}
        empty="No advances yet"
        rows={list.map((r) => ({
          key: r.id,
          cells: [
            <b dir="auto">{nameIn(users, r.teacher)}</b>, <Money n={r.amount} />, r.parts, monthText(r.month), ["Disbursed", "Repaid"].includes(r.status) ? <Money n={advanceLeft(rows, r)} /> : "—", <span dir="auto">{r.body}</span>, <Status v={r.status} />,
            <span className="row tight">
              {admin && r.status === "Requested" && (
                <>
                  <button type="button" className="primary" disabled={busy} onClick={() => set(r.id, "Approved")} aria-label={tx("Approve") + " · " + r.title}>{tx("Approve")}</button>
                  <button type="button" disabled={busy} onClick={() => set(r.id, "Rejected")} aria-label={tx("Reject") + " · " + r.title}>{tx("Reject")}</button>
                </>
              )}
              {r.status === "Approved" && <button type="button" className="primary" onClick={() => setPaying(r.id)} aria-label={tx("Pay") + " · " + r.title}><Wallet /> {tx("Pay")}</button>}
              {["Requested", "Approved"].includes(r.status) && <button type="button" disabled={busy} onClick={() => confirm(tx("Cancel this record?")) && set(r.id, "Cancelled")} aria-label={tx("Cancel") + " · " + r.title}>{tx("Cancel")}</button>}
            </span>,
          ],
        }))}
      />
    </section>
  );
}

// ── Setup ─────────────────────────────────────────────────────────────────
const statusField: Field = { k: "status", label: "Status", type: "select", options: [] };
const withStatus = (): Field => ({ ...statusField, options: words(["Active", "Closed"]) });
function Setup({ title, kind, fields, action, head, cells, rows, busy, send, add, empty, note }: {
  title: string; kind: string; fields: Field[]; action: string; head: string[]; cells: (r: Row) => React.ReactNode[]; rows: Row[]; busy: boolean; send: Send; add: string; empty: string; note?: string;
}) {
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const old = edit && edit !== "new" ? edit : undefined;
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx(title)}</h2>
        <button type="button" className="primary" onClick={() => setEdit("new")}><Plus /> {tx(add)}</button>
      </div>
      {note && <small className="muted">{tx(note)}</small>}
      {edit && <Form key={old?.id || "new"} title={old ? "Edit" : add} fields={fields} init={old ? { ...old } : {}} busy={busy} cancel={() => setEdit(null)} save={(v) => send({ action, id: old?.id, ...v })} />}
      <Table
        head={[...head, "Status", "Edit"]}
        empty={empty}
        rows={rows.filter((r) => r.kind === kind).map((r) => ({
          key: r.id,
          cells: [<b dir="auto">{r.title}</b>, ...cells(r), <Status v={r.status} plain />, <button type="button" onClick={() => setEdit(r)} aria-label={tx("Edit") + " · " + r.title}><Pencil /> {tx("Edit")}</button>],
        }))}
      />
    </section>
  );
}
export function FeeItems({ rows, busy, send }: Props) {
  return (
    <Setup
      title="Fee items" add="New fee item" empty="No fee items yet" kind="fee" action="feeSave" rows={rows} busy={busy} send={send}
      note="What the academy charges for. Plans are made of these items."
      fields={[{ k: "title", label: "Name" }, { k: "category", label: "Type", type: "select", options: words(FEE_TYPES) }, { k: "amount", label: "Usual amount", type: "number", min: 0.01 }, withStatus()]}
      head={["Name", "Type", "Usual amount"]}
      cells={(r) => [tx(r.category!), <Money n={r.amount} />]}
    />
  );
}
export function Scholarships({ rows, busy, send }: Props) {
  return (
    <Setup
      title="Scholarships" add="New scholarship" empty="No scholarships yet" kind="scholarship" action="scholarshipSave" rows={rows} busy={busy} send={send}
      note="A percentage or a fixed amount off tuition fees, not both."
      fields={[
        { k: "title", label: "Name" }, { k: "percent", label: "Percentage", type: "number", min: 0.01, max: 100, optional: true }, { k: "amount", label: "Fixed amount", type: "number", min: 0.01, optional: true },
        { k: "capacity", label: "Places", type: "number", min: 1, step: "1", optional: true, hint: "Leave it empty for no limit." }, { k: "body", label: "Conditions", type: "area", optional: true }, withStatus(),
      ]}
      head={["Name", "Discount", "Places used", "Conditions"]}
      cells={(r) => [r.percent ? r.percent + "%" : <Money n={r.amount} />, <bdi dir="ltr">{seatsUsed(rows, r.id)}{r.capacity ? " / " + r.capacity : ""}</bdi>, <span dir="auto">{r.body || "—"}</span>]}
    />
  );
}
export function FeePlans({ rows, busy, send }: Props) {
  const [edit, setEdit] = useState<Row | "new" | null>(null);
  const plans = rows.filter((r) => r.kind === "feeplan");
  const fees = rows.filter((r) => r.kind === "fee");
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Fee plans")}</h2>
        <button type="button" className="primary" onClick={() => setEdit("new")}><Plus /> {tx("New fee plan")}</button>
      </div>
      <small className="muted">{tx("Tuition is split into monthly installments. Other fees are due with the first one.")}</small>
      {edit && <PlanForm key={edit === "new" ? "new" : edit.id} old={edit === "new" ? undefined : edit} fees={fees} busy={busy} send={send} close={() => setEdit(null)} />}
      <Table
        head={["Name", "Program", "Fees", "Total", "Installments", "Status", "Edit"]}
        empty="No fee plans yet"
        rows={plans.map((r) => ({
          key: r.id,
          cells: [
            <b dir="auto">{r.title}</b>, <>{r.program ? tx(r.program) : tx("All programs")}{r.level ? " · " + tx(r.level) : ""}</>,
            <span dir="auto">{(r.lines || []).map((l) => fees.find((f) => f.id === l.id)?.title).filter(Boolean).join(" + ")}</span>,
            <Money n={r.amount} />, r.parts, <Status v={r.status} plain />,
            <button type="button" onClick={() => setEdit(r)} aria-label={tx("Edit") + " · " + r.title}><Pencil /> {tx("Edit")}</button>,
          ],
        }))}
      />
    </section>
  );
}
function PlanForm({ old, fees, busy, send, close }: { old?: Row; fees: Row[]; busy: boolean; send: Send; close: () => void }) {
  const [v, set] = useState({ title: old?.title || "", program: old?.program || "", level: old?.level || "", parts: String(old?.parts || 1), status: old?.status || "Active" });
  const [lines, setLines] = useState<Record<string, string>>(() => Object.fromEntries((old?.lines || []).map((l) => [l.id, String(l.amount)])));
  const usable = fees.filter((f) => f.status === "Active" || lines[f.id] !== undefined);
  const total = Object.values(lines).reduce((n, x) => n + (Number(x) || 0), 0);
  return (
    <form
      className="stack account-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send({ action: "planSave", id: old?.id, ...v, lines: Object.entries(lines).map(([id, amount]) => ({ id, amount })) })) close();
      }}
    >
      <h3>{tx(old ? "Edit" : "New fee plan")}</h3>
      <div className="columns">
        <label>{tx("Name")}<input required dir="auto" maxLength={120} value={v.title} onChange={(e) => set({ ...v, title: e.target.value })} /></label>
        <label>
          {tx("Program")}
          <select value={v.program} onChange={(e) => set({ ...v, program: e.target.value })}>
            <option value="">{tx("All programs")}</option>
            {programs.map((p) => <option key={p} value={p}>{tx(p)}</option>)}
          </select>
        </label>
        <label>{tx("Level")} {tx("(optional)")}<input dir="auto" maxLength={60} value={v.level} onChange={(e) => set({ ...v, level: e.target.value })} /></label>
        <label>{tx("Number of installments")}<input required type="number" dir="ltr" min={1} max={12} value={v.parts} onChange={(e) => set({ ...v, parts: e.target.value })} /></label>
        <label>
          {tx("Status")}
          <select value={v.status} onChange={(e) => set({ ...v, status: e.target.value })}>
            {words(["Active", "Closed"]).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="stack plan-lines">
        <legend>{tx("Fees in this plan")}</legend>
        {!usable.length && <p className="empty">{tx("Add fee items first.")}</p>}
        {usable.map((f) => (
          <div className="row" key={f.id}>
            <label className="check">
              <input
                type="checkbox"
                checked={lines[f.id] !== undefined}
                onChange={(e) => {
                  const next = { ...lines };
                  if (e.target.checked) next[f.id] = String(f.amount);
                  else delete next[f.id];
                  setLines(next);
                }}
              />
              <span dir="auto">{f.title}</span> · {tx(f.category!)}
            </label>
            {lines[f.id] !== undefined && <input type="number" dir="ltr" required min={0.01} step="0.01" aria-label={tx("Amount") + " · " + f.title} value={lines[f.id]} onChange={(e) => setLines({ ...lines, [f.id]: e.target.value })} />}
          </div>
        ))}
        <b>{tx("Total")}: <Money n={total} /></b>
      </fieldset>
      <div className="row">
        <button className="primary" disabled={busy || !Object.keys(lines).length}>{tx("Save")}</button>
        <button type="button" onClick={close}><X /> {tx("Cancel")}</button>
      </div>
    </form>
  );
}
