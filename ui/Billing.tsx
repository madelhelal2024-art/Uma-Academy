"use client";
// Payments and subscriptions. The administration records what a learner
// paid for (program, level, plan, hours and period), confirms it (which
// numbers the receipt and opens the class hours), downloads or sends the
// receipt as a PDF, and refunds. Learners and parents see their own payments
// and download receipts.
import { personLink } from "./links";
import { useMemo, useState } from "react";
import { FileDown, Send, Plus, Receipt, X, CheckCircle } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { PAYMENT_METHODS, PAY_CURRENCY, currencies, programs, type Row, type User } from "../lib/domain";
import { a4Sheet, esc, pdfFromElement, saveBlob } from "./payslip";
import { api } from "./api";

type Person = Omit<User, "epoch">;
type Send = (data: any) => Promise<boolean | unknown>;
const money = (n: number, c = "USD") =>
  n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + " " + c;
const day = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(activeLocale(), { day: "numeric", month: "short", year: "numeric" }) : "—";
const PLANS = ["Starter plan", "Standard plan", "Premium plan", "Custom plan"];
const LEVELS = ["Foundation (Level 0)", "Level 1", "Level 2", "Level 3", "Level 4", "Level 5", "Level 6", "Level 7", "Level 8"];

// The receipt, drawn as HTML so Arabic names and titles read correctly.
function receiptSheet(r: Row, learner: string) {
  const el = a4Sheet();
  const line = (ar: string, en: string, v: string) =>
    `<tr><th>${ar}<small>${en}</small></th><td dir="auto">${v}</td></tr>`;
  el.innerHTML = `
  <style>
    .rc-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #104f3b;padding-bottom:16px;margin-bottom:24px}
    .rc-head h1{margin:0;font-size:26px;color:#104f3b}
    .rc-head p{margin:4px 0 0;color:#626677}
    .rc-no{background:#f1f5e5;border-radius:12px;padding:10px 14px;text-align:left}
    .rc-no b{font-size:18px;color:#104f3b}
    table{width:100%;border-collapse:collapse;font-size:14px}
    th{width:34%;text-align:right;background:#f6f4f7;padding:10px 12px;font-weight:bold;vertical-align:top}
    th small{display:block;color:#8a8f9c;font-weight:normal;font-size:11px}
    td{padding:10px 12px;border-bottom:1px solid #e2dfe3}
    .rc-total{margin-top:20px;display:flex;justify-content:space-between;align-items:center;background:#104f3b;color:#fff;border-radius:12px;padding:14px 18px;font-size:20px;font-weight:bold}
    .rc-stamp{margin-top:22px;display:inline-block;border:2px solid #10785b;color:#10785b;border-radius:10px;padding:6px 14px;font-weight:bold}
    .rc-foot{margin-top:28px;color:#626677;font-size:12px;line-height:1.7}
  </style>
  <div class="rc-head">
    <div><h1>إيصال دفع</h1><p>Payment receipt</p><p style="margin-top:10px"><b>أكاديمية أمة</b> · UMA Academy</p><p dir="ltr" style="text-align:right">www.uma-academy.example</p></div>
    <div class="rc-no"><small>رقم الإيصال · Receipt no.</small><br><b dir="ltr">${esc(r.receipt || "—")}</b><br><small dir="ltr">${esc(day(r.paidAt || r.updated))}</small></div>
  </div>
  <table>
    ${line("الطالب", "Learner", esc(learner))}
    ${line("البيان", "Description", esc(r.title))}
    ${r.program ? line("البرنامج", "Program", esc(tx(r.program)) + " · " + esc(r.program)) : ""}
    ${r.level ? line("المستوى", "Level", esc(tx(r.level)) + (tx(r.level) !== r.level ? " · " + esc(r.level) : "")) : ""}
    ${r.mode ? line("الباقة", "Plan", esc(tx(r.mode)) + (tx(r.mode) !== r.mode ? " · " + esc(r.mode) : "")) : ""}
    ${r.hours ? line("عدد الساعات", "Hours", String(r.hours)) : ""}
    ${r.hours && r.end ? line("المدة", "Period", `<span dir="ltr">${esc(day(r.start))} → ${esc(day(r.end))}</span>`) : ""}
    ${line("طريقة الدفع", "Method", esc(tx(r.method || "")) + (r.method && tx(r.method) !== r.method ? " · " + esc(r.method) : ""))}
    ${r.reference ? line("رقم العملية", "Reference", `<span dir="ltr">${esc(r.reference)}</span>`) : ""}
  </table>
  <div class="rc-total"><span>المبلغ المدفوع · Amount paid</span><span dir="ltr">${esc(money(r.amount || 0, r.currency || "USD"))}</span></div>
  <div class="rc-stamp">${r.status === "Refunded" ? "مُسترد · Refunded" : "مدفوع · Paid"}</div>
  ${r.body ? `<p class="rc-foot" dir="auto">${esc(r.body)}</p>` : ""}
  <p class="rc-foot">شكرًا لثقتكم في أكاديمية أمة. هذا الإيصال صادر إلكترونيًا ولا يحتاج إلى توقيع.<br>Thank you for learning with UMA Academy. This receipt was issued electronically and needs no signature.<br><span dir="ltr">www.uma-academy.example</span></p>`;
  return el;
}
export function receiptPdf(r: Row, learner: string) {
  return pdfFromElement(receiptSheet(r, learner), "Receipt " + (r.receipt || ""));
}
export async function downloadReceipt(r: Row, learner: string) {
  const { blob } = await receiptPdf(r, learner);
  saveBlob(blob, "receipt-" + (r.receipt || r.id.slice(0, 8)) + ".pdf");
}

export function Payments({
  rows,
  users,
  me,
  busy,
  send,
}: {
  rows: Row[];
  users: Person[];
  me: Person;
  busy: boolean;
  send: Send;
}) {
  const admin = me.role === "admin";
  const [adding, setAdding] = useState(false);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const name = (id?: string) => users.find((x) => x.id === id)?.name || "";
  const list = useMemo(
    () =>
      rows
        .filter((r) => r.kind === "payment")
        .filter((r) => !status || r.status === status)
        .filter((r) => !query || (r.title + " " + name(r.student) + " " + (r.receipt || "")).toLowerCase().includes(query.toLowerCase()))
        .sort((a, b) => b.created.localeCompare(a.created)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, status, query, users],
  );
  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    for (const r of rows)
      if (r.kind === "payment" && r.status === "Confirmed") t[r.currency || "USD"] = (t[r.currency || "USD"] || 0) + (r.amount || 0);
    return Object.entries(t);
  }, [rows]);
  const pending = rows.filter((r) => r.kind === "payment" && r.status === "Pending").length;
  const sendReceipt = async (r: Row) => {
    setNotice("");
    try {
      const { base64 } = await receiptPdf(r, name(r.student));
      const res = await api({ action: "sendReceipt", id: r.id, pdf: base64 });
      setNotice(
        res?.sent
          ? tx("The receipt was sent to the learner and their parents.")
          : tx("Email is not connected yet. Download the receipt and send it yourself."),
      );
    } catch (e: any) {
      setNotice(tx(e?.message || "The PDF could not be made. Try again."));
    }
  };
  return (
    <div className="stack billing">
      {admin && (
        <div className="figures">
          <div className="figure">
            <small>{tx("Confirmed payments")}</small>
            <strong dir="ltr">{totals.length ? totals.map(([c, n]) => money(n, c)).join(" + ") : "0"}</strong>
          </div>
          <div className="figure">
            <small>{tx("Awaiting confirmation")}</small>
            <strong>{pending}</strong>
          </div>
          <div className="figure">
            <small>{tx("Receipts issued")}</small>
            <strong>{rows.filter((r) => r.kind === "payment" && r.receipt).length}</strong>
          </div>
        </div>
      )}
      <div className="panel row between">
        <div className="row">
          <input placeholder={tx("Search by learner, item or receipt…")} value={query} onChange={(e) => setQuery(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={tx("Status")}>
            <option value="">{tx("All statuses")}</option>
            {["Pending", "Confirmed", "Refunded", "Cancelled"].map((x) => (
              <option key={x} value={x}>
                {tx(x)}
              </option>
            ))}
          </select>
        </div>
        {admin && (
          <button className="primary" onClick={() => setAdding(!adding)}>
            {adding ? <X /> : <Plus />} {adding ? tx("Close") : tx("Record a payment")}
          </button>
        )}
      </div>
      {admin && adding && (
        <PaymentForm users={users} busy={busy} send={send} done={() => setAdding(false)} />
      )}
      {notice && <p className="notice">{notice}</p>}
      <section className="panel">
        {!list.length ? (
          <p className="empty">{tx("No payments yet")}</p>
        ) : (
          <div className="scroll">
            <table className="pay-list">
              <thead>
                <tr>
                  <th>{tx("Receipt")}</th>
                  {me.role !== "student" && <th>{tx("Learner")}</th>}
                  <th>{tx("Paid for")}</th>
                  <th>{tx("Amount")}</th>
                  <th>{tx("Method")}</th>
                  <th>{tx("Date")}</th>
                  <th>{tx("Status")}</th>
                  <th aria-label={tx("Actions")} />
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td dir="ltr">{r.receipt || "—"}</td>
                    {me.role !== "student" && (
                      <td>
                        {admin ? (
                          <a href={personLink(r.student)} target="_blank" rel="noreferrer" dir="auto">
                            {name(r.student)}
                          </a>
                        ) : (
                          <span dir="auto">{name(r.student)}</span>
                        )}
                      </td>
                    )}
                    <td dir="auto">
                      <b>{r.title}</b>
                      {r.hours && r.end ? (
                        <small>
                          {r.hours} {tx("hours")} · {day(r.start)} → {day(r.end)}
                        </small>
                      ) : null}
                    </td>
                    <td dir="ltr">{money(r.amount || 0, r.currency || "USD")}</td>
                    <td>{tx(r.method || "—")}</td>
                    <td>{day(r.paidAt || r.created)}</td>
                    <td>
                      <span className={"tag " + r.status}>{tx(r.status)}</span>
                    </td>
                    <td>
                      <div className="row">
                        {admin && r.status === "Pending" && (
                          <>
                            <button className="primary" disabled={busy} onClick={() => send({ action: "paymentStatus", id: r.id, status: "Confirmed" })}>
                              <CheckCircle /> {tx("Confirm")}
                            </button>
                            <button disabled={busy} onClick={() => confirm(tx("Cancel this payment?")) && send({ action: "paymentStatus", id: r.id, status: "Cancelled" })}>
                              {tx("Cancel")}
                            </button>
                          </>
                        )}
                        {admin && r.status === "Confirmed" && !r.receipt && (
                          <button disabled={busy} onClick={() => send({ action: "paymentStatus", id: r.id, status: "Confirmed" })}>
                            <Receipt /> {tx("Issue receipt")}
                          </button>
                        )}
                        {r.receipt && (
                          <button onClick={() => downloadReceipt(r, name(r.student) || me.name)}>
                            <FileDown /> {tx("Receipt")}
                          </button>
                        )}
                        {admin && r.receipt && r.status === "Confirmed" && (
                          <>
                            <button disabled={busy} onClick={() => sendReceipt(r)}>
                              <Send /> {tx("Send")}
                            </button>
                            <button disabled={busy} onClick={() => confirm(tx("Refund this payment? Its class hours are cancelled.")) && send({ action: "paymentStatus", id: r.id, status: "Refunded" })}>
                              {tx("Refund")}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function PaymentForm({ users, busy, send, done }: { users: Person[]; busy: boolean; send: Send; done: () => void }) {
  const learners = users.filter((x) => x.role === "student" && x.enabled);
  const [f, set] = useState({
    student: "",
    program: programs[0],
    level: "",
    plan: "Standard plan",
    hours: "8",
    months: "1",
    start: new Date().toISOString().slice(0, 10),
    amount: "",
    currency: PAY_CURRENCY,
    method: "Bank transfer",
    reference: "",
    paidAt: new Date().toISOString().slice(0, 10),
    title: "",
    body: "",
    status: "Confirmed",
  });
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const auto = [tx(f.program), f.level && tx(f.level), f.plan && tx(f.plan), Number(f.hours) ? f.hours + " " + tx("hours") : ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <form
      className="panel stack pay-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await send({
          action: "recordPayment",
          ...f,
          title: f.title || [f.program, f.level, f.plan, Number(f.hours) ? f.hours + " h" : ""].filter(Boolean).join(" · "),
          hours: Number(f.hours) || 0,
          amount: Number(f.amount),
          start: f.start,
          paidAt: f.paidAt,
        });
        if (ok) done();
      }}
    >
      <h2>
        <Receipt /> {tx("Record a payment")}
      </h2>
      <div className="form-grid">
        <label>
          {tx("Learner")} *
          <select required value={f.student} onChange={up("student")}>
            <option value="">{tx("Choose…")}</option>
            {learners.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Program")}
          <select value={f.program} onChange={up("program")}>
            {programs.map((x) => (
              <option key={x} value={x}>
                {tx(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Level")}
          <input list="pay-levels" value={f.level} onChange={up("level")} placeholder={tx("e.g. Level 2")} />
          <datalist id="pay-levels">
            {LEVELS.map((x) => (
              <option key={x} value={x} label={x} />
            ))}
          </datalist>
        </label>
        <label>
          {tx("Plan")}
          <select value={f.plan} onChange={up("plan")}>
            {PLANS.map((x) => (
              <option key={x} value={x}>
                {tx(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Class hours")}
          <input type="number" min={0} max={500} step="0.5" value={f.hours} onChange={up("hours")} />
          <small>{tx("0 for a payment without class hours (a book, a fee).")}</small>
        </label>
        <label>
          {tx("Months")}
          <input type="number" min={1} max={24} value={f.months} onChange={up("months")} />
        </label>
        <label>
          {tx("Starts on")}
          <input type="date" value={f.start} onChange={up("start")} />
        </label>
        <label>
          {tx("Amount")} *
          <input type="number" required min={0.01} step="0.01" value={f.amount} onChange={up("amount")} />
        </label>
        <label>
          {tx("Currency")}
          <select value={f.currency} onChange={up("currency")}>
            {currencies.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          {tx("Method")}
          <select value={f.method} onChange={up("method")}>
            {PAYMENT_METHODS.map((x) => (
              <option key={x} value={x}>
                {tx(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Transaction reference")}
          <input dir="ltr" maxLength={80} value={f.reference} onChange={up("reference")} />
        </label>
        <label>
          {tx("Paid on")}
          <input type="date" value={f.paidAt} onChange={up("paidAt")} />
        </label>
        <label className="wide">
          {tx("Description on the receipt")}
          <input dir="auto" maxLength={160} value={f.title} onChange={up("title")} placeholder={auto} />
        </label>
        <label className="wide">
          {tx("Note (optional)")}
          <input dir="auto" maxLength={1000} value={f.body} onChange={up("body")} />
        </label>
      </div>
      <fieldset className="row">
        <label className="check">
          <input type="radio" name="pay-status" checked={f.status === "Confirmed"} onChange={() => set({ ...f, status: "Confirmed" })} />
          {tx("Received: confirm now and issue the receipt")}
        </label>
        <label className="check">
          <input type="radio" name="pay-status" checked={f.status === "Pending"} onChange={() => set({ ...f, status: "Pending" })} />
          {tx("Awaiting: confirm later")}
        </label>
      </fieldset>
      <p className="hint">
        {tx("Confirming gives the payment its receipt number and, when it has class hours, opens them for the learner for the months chosen.")}
      </p>
      <div className="row">
        <button className="primary" disabled={busy}>
          {tx("Save payment")}
        </button>
        <button type="button" onClick={done}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
  );
}

// Class hours each learner has, from confirmed payments and plans bought
// online.
export function Subscriptions({ rows, users, me }: { rows: Row[]; users: Person[]; me: Person }) {
  const name = (id?: string) => users.find((x) => x.id === id)?.name || "";
  const now = Date.now();
  const list = rows
    .filter((r) => r.kind === "subscription")
    .sort((a, b) => (b.end || "").localeCompare(a.end || ""));
  const used = (sub: Row) =>
    rows
      .filter((a) => a.kind === "attendance" && a.student === sub.student && a.status === "Present")
      .map((a) => rows.find((x) => x.id === a.ref))
      .filter(
        (x) =>
          x &&
          x.status !== "Cancelled" &&
          x.start! >= (sub.start || sub.created) &&
          x.end! <= sub.end!,
      )
      .reduce((n, x) => n + (Date.parse(x!.end!) - Date.parse(x!.start!)) / 36e5, 0);
  return (
    <section className="panel">
      <p className="hint">
        {tx("Class hours open when a payment with hours is confirmed, or when a plan is bought online. To add hours, record a payment.")}
      </p>
      {!list.length ? (
        <p className="empty">{tx("No subscriptions yet")}</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {me.role !== "student" && <th>{tx("Learner")}</th>}
                <th>{tx("Plan")}</th>
                <th>{tx("Hours")}</th>
                <th>{tx("Used")}</th>
                <th>{tx("Remaining")}</th>
                <th>{tx("Period")}</th>
                <th>{tx("Status")}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const u = Math.round(used(r) * 10) / 10;
                const live = r.status === "Active" && Date.parse(r.end || "") > now;
                return (
                  <tr key={r.id}>
                    {me.role !== "student" && (
                      <td>
                        {me.role === "admin" ? (
                          <a href={personLink(r.student)} target="_blank" rel="noreferrer" dir="auto">
                            {name(r.student)}
                          </a>
                        ) : (
                          name(r.student)
                        )}
                      </td>
                    )}
                    <td dir="auto">{r.title}</td>
                    <td>{r.hours || "—"}</td>
                    <td>{r.mode === "Classes" ? u : "—"}</td>
                    <td>{r.mode === "Classes" ? Math.max(0, Math.round(((r.hours || 0) - u) * 10) / 10) : "—"}</td>
                    <td dir="ltr">
                      {day(r.start || r.created)} → {day(r.end)}
                    </td>
                    <td>
                      <span className={"tag " + (live ? "Active" : "off")}>{live ? tx("Active") : r.status === "Active" ? tx("Ended") : tx(r.status)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
