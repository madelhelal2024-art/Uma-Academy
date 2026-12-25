"use client";
// The reception's pages: inquiries from families, followed until the learner
// is registered, and book reservations until they are handed over. The rules
// are in lib/reception.ts.
import { useState } from "react";
import { Ban, Check, FileDown, PackageCheck, Pencil, Phone, Plus, UserPlus } from "lucide-react";
import { tx } from "./i18n";
import { PAY_CURRENCY, SHIFTS, programs, type Row } from "../lib/domain";
import { cairoDay } from "../lib/accounts";
import { BOOK_STATES, LEAD_CLOSED, LEAD_SOURCES, LEAD_STATES, bookPayment, leadStaff } from "../lib/reception";
import { Form, Search, Table, Tiles, byName, dayText, nameIn, toExcel, words, type Field, type Person, type Send } from "./Parts";
import { RegisterStudent } from "./Office";

type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: Send };

export function Inquiries({ rows, users, me, busy, send }: Props) {
  const today = cairoDay();
  const [show, setShow] = useState("open");
  const [find, setFind] = useState("");
  const [open, setOpen] = useState<{ what: "new" | "edit" | "follow" | "register"; id?: string } | null>(null);
  const all = rows.filter((r) => r.kind === "lead");
  const isOpen = (r: Row) => !LEAD_CLOSED.includes(r.status);
  const due = (r: Row) => isOpen(r) && !!r.due && r.due <= today;
  const word = find.trim().toLowerCase();
  const list = all
    .filter((r) => (show === "open" ? isOpen(r) : show === "due" ? due(r) : show === "mine" ? isOpen(r) && r.ref === me.id : !show || r.status === show))
    .filter((r) => !word || [r.title, r.guardian, r.phone, r.email].join(" ").toLowerCase().includes(word))
    .sort((a, b) => Number(isOpen(b)) - Number(isOpen(a)) || (a.due || "9").localeCompare(b.due || "9") || b.created.localeCompare(a.created));
  const row = all.find((r) => r.id === open?.id);
  const close = () => setOpen(null);
  const closed = all.filter((r) => !isOpen(r)).length,
    joined = all.filter((r) => r.status === "Registered").length;
  const fields: Field[] = [
    { k: "title", label: "Learner's name" },
    { k: "guardian", label: "Guardian's name", optional: true },
    { k: "phone", label: "Phone", optional: true, hint: "A phone number or an email is needed." },
    { k: "email", label: "Email", optional: true },
    { k: "age", label: "Learner's age", type: "number", min: 2, max: 99, step: "1", optional: true },
    { k: "country", label: "Nationality", optional: true },
    { k: "program", label: "Program", type: "select", options: words(programs) },
    { k: "period", label: "Preferred shift", type: "select", optional: true, options: words(SHIFTS) },
    { k: "source", label: "How they heard of us", type: "select", options: words(LEAD_SOURCES) },
    { k: "ref", label: "Followed by", type: "select", optional: true, options: leadStaff(users).sort(byName).map((u) => [u.id, u.name]) },
    { k: "due", label: "Next follow-up", type: "date", optional: true },
    { k: "notes", label: "Notes", type: "area", optional: true },
  ];
  if (open?.what === "register" && row)
    return (
      <div className="stack">
        <div className="row between">
          <h2 dir="auto">{row.title}</h2>
          <button type="button" onClick={close}>{tx("Back to the inquiries")}</button>
        </div>
        <RegisterStudent key={row.id} rows={rows} users={users} admin={me.role === "admin"} busy={busy} send={send} lead={row} />
      </div>
    );
  return (
    <div className="stack inquiries">
      <Tiles items={[["Open inquiries", all.filter(isOpen).length], ["To follow today", all.filter(due).length], ["Became learners", joined], ["Conversion rate", closed ? Math.round((joined * 100) / closed) + "%" : "—"]]} />
      {open?.what === "new" && (
        <section className="panel">
          <Form title="New inquiry" fields={fields} init={{ due: today, ref: me.id }} busy={busy} cancel={close} save={(v) => send({ action: "leadSave", ...v })} />
        </section>
      )}
      {open?.what === "edit" && row && (
        <section className="panel">
          <Form key={row.id} title="Edit the inquiry" fields={fields} init={row} busy={busy} cancel={close} save={(v) => send({ action: "leadSave", id: row.id, ...v })} />
        </section>
      )}
      {open?.what === "follow" && row && (
        <section className="panel stack">
          <h2 dir="auto">{row.title}{row.guardian && " · " + row.guardian}</h2>
          {row.notes && <p dir="auto">{row.notes}</p>}
          {!!row.replies?.length && (
            <ul className="lead-log">
              {[...row.replies].reverse().map((x) => (
                <li key={x.id} dir="auto">{x.body}<small className="under">{dayText(x.at)} · {nameIn(users, x.author)}</small></li>
              ))}
            </ul>
          )}
          <Form
            key={row.id} title="Record a contact" busy={busy} cancel={close}
            init={{ status: row.status === LEAD_STATES[0] ? LEAD_STATES[1] : row.status }}
            fields={[
              { k: "body", label: "What was said", type: "area" },
              { k: "status", label: "Status", type: "select", options: words(LEAD_STATES.filter((x) => x !== "Registered")) },
              { k: "due", label: "Next follow-up", type: "date", min: today, hint: "For a test appointment, its date.", show: (v) => !LEAD_CLOSED.includes(v.status) },
            ]}
            save={(v) => send({ action: "leadFollow", id: row.id, ...v })}
          />
        </section>
      )}
      <section className="panel stack">
        <div className="row between">
          <h2>{tx("Inquiries")}</h2>
          <div className="row file-filter">
            <Search value={find} set={setFind} label="Search by name or phone" />
            <select aria-label={tx("Status")} value={show} onChange={(e) => setShow(e.target.value)}>
              {[["open", "Open inquiries"], ["due", "To follow today"], ["mine", "Followed by me"], ["", "All statuses"], ...LEAD_STATES.map((x) => [x, x])].map(([v, t]) => <option key={v} value={v}>{tx(t)}</option>)}
            </select>
            <button type="button" className="primary" onClick={() => setOpen({ what: "new" })}><Plus /> {tx("New inquiry")}</button>
          </div>
        </div>
        <Table
          head={["Learner", "Contact", "Program", "Status", "Next follow-up", "Actions"]} empty="No inquiries here"
          rows={list.slice(0, 200).map((r) => ({
            key: r.id,
            cells: [
              <span dir="auto"><b>{r.title}</b><small className="under">{[r.guardian, r.age && r.age + " " + tx("years"), r.country].filter(Boolean).join(" · ")}</small></span>,
              <span><bdi dir="ltr">{r.phone || r.email}</bdi><small className="under">{tx(r.source!)} · {dayText(r.created)}</small></span>,
              <span>{tx(r.program!)}{r.period && <small className="under">{tx(r.period)}</small>}</span>,
              <span className={"tag " + (r.status === "Registered" ? "ok" : r.status === "Did not continue" ? "off" : "Pending")}>{tx(r.status)}</span>,
              <span>{due(r) ? <span className="tag off">{dayText(r.due)}</span> : dayText(r.due)}{r.ref && <small className="under" dir="auto">{nameIn(users, r.ref)}</small>}</span>,
              r.status === "Registered" ? "—" : (
                <span className="row lead-actions">
                  <button type="button" aria-label={tx("Record a contact") + " · " + r.title} onClick={() => setOpen({ what: "follow", id: r.id })}><Phone /> {tx("Follow-up")}</button>
                  <button type="button" aria-label={tx("Register") + " · " + r.title} onClick={() => setOpen({ what: "register", id: r.id })}><UserPlus /> {tx("Register")}</button>
                  <button type="button" aria-label={tx("Edit") + " · " + r.title} onClick={() => setOpen({ what: "edit", id: r.id })}><Pencil /></button>
                </span>
              ),
            ],
          }))}
        />
        {list.length > 200 && <small className="muted">{tx("The first 200 are shown. Search to find others.")}</small>}
      </section>
    </div>
  );
}

const NEXT: Record<string, [string, any]> = { "Order confirmed": ["Confirm the order", Check], "Handed over": ["Hand over", PackageCheck] };
export function BookOrders({ rows, users, busy, send }: Props) {
  const [adding, setAdding] = useState(false);
  const [show, setShow] = useState("open");
  const [find, setFind] = useState("");
  const [cancelling, setCancelling] = useState("");
  const books = rows.filter((r) => r.kind === "fee" && r.category === "Books" && r.status === "Active");
  const learners = users.filter((u) => u.role === "student" && u.enabled !== false).sort(byName);
  const money = (n = 0) => n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + tx(PAY_CURRENCY);
  const orders = rows.filter((r) => r.kind === "bookorder").map((r) => ({ r, paid: r.settled || bookPayment(rows, r) }));
  const word = find.trim().toLowerCase();
  const list = orders
    .filter(({ r, paid }) => (show === "open" ? BOOK_STATES.indexOf(r.status) < 2 : show === "unpaid" ? r.status !== "Cancelled" && r.status !== "Reserved" && paid !== "Paid" : !show || r.status === show))
    .filter(({ r }) => !word || (nameIn(users, r.student) + " " + r.title).toLowerCase().includes(word))
    .sort((a, b) => b.r.created.localeCompare(a.r.created));
  const count = (x: string) => orders.filter(({ r }) => r.status === x).length;
  return (
    <div className="stack">
      <Tiles items={[["Reserved", count("Reserved")], ["Waiting to be handed over", count("Order confirmed")], ["Handed over", count("Handed over")], ["Handed over, not paid", orders.filter((x) => x.r.status === "Handed over" && x.paid !== "Paid").length]]} />
      {adding && (
        <section className="panel stack">
          {!books.length ? <p className="empty">{tx("Add the books first: the accountant adds each as a fee item of the type Books.")}</p> : (
            <Form
              title="New book reservation" busy={busy} cancel={() => setAdding(false)} init={{ quantity: 1 }}
              fields={[
                { k: "student", label: "Learner", type: "select", options: learners.map((u) => [u.id, u.name]) },
                { k: "fee", label: "Book", type: "select", options: books.map((b) => [b.id, b.title + " · " + money(b.amount)]) },
                { k: "quantity", label: "Quantity", type: "number", min: 1, max: 100, step: "1" },
                { k: "notes", label: "Notes", type: "area", optional: true },
              ]}
              save={(v) => send({ action: "bookOrderAdd", ...v })}
            />
          )}
        </section>
      )}
      <section className="panel stack">
        <div className="row between">
          <h2>{tx("Book reservations")}</h2>
          <div className="row file-filter">
            <Search value={find} set={setFind} label="Search by learner or book" />
            <select aria-label={tx("Status")} value={show} onChange={(e) => setShow(e.target.value)}>
              {[["open", "Not handed over yet"], ["unpaid", "Not paid yet"], ["", "All statuses"], ...BOOK_STATES.map((x) => [x, x])].map(([v, t]) => <option key={v} value={v}>{tx(t)}</option>)}
            </select>
            <button type="button" className="primary" disabled={!learners.length} onClick={() => setAdding(true)}><Plus /> {tx("New reservation")}</button>
          </div>
        </div>
        <small className="muted">{tx("Confirming an order issues its invoice. The accountant records the payment.")}</small>
        <Table
          head={["Learner", "Book", "Quantity", "Total", "Reserved on", "Status", "Payment", "Actions"]} empty="No book reservations here"
          rows={list.slice(0, 200).map(({ r, paid }) => {
            const next = BOOK_STATES[BOOK_STATES.indexOf(r.status) + 1], step = NEXT[next], open = BOOK_STATES.indexOf(r.status) < 2, name = " · " + nameIn(users, r.student) + " · " + r.title;
            const Icon = step?.[1];
            return {
              key: r.id,
              cells: [
                <b dir="auto">{nameIn(users, r.student)}</b>, <span dir="auto">{r.title}{r.notes && <small className="under">{r.notes}</small>}</span>, r.quantity, <bdi>{money(r.amount! * r.quantity!)}</bdi>, dayText(r.created),
                <span className={"tag " + (r.status === "Handed over" ? "ok" : r.status === "Cancelled" ? "off" : "Pending")}>{tx(r.status)}</span>,
                r.status === "Reserved" || r.status === "Cancelled" ? "—" : <span className={"tag " + (paid === "Paid" ? "ok" : "off")}>{tx(paid === "Paid" ? "Paid in full" : paid === "PartiallyPaid" ? paid : paid === "Not invoiced" ? paid : "Not paid yet")}</span>,
                !open ? "—" : cancelling === r.id ? (
                  <span className="row lead-actions">
                    <button type="button" disabled={busy} onClick={async () => { if (await send({ action: "bookOrderMove", id: r.id, status: "Cancelled" })) setCancelling(""); }}>{tx("Yes, cancel it")}</button>
                    <button type="button" onClick={() => setCancelling("")}>{tx("Keep it")}</button>
                  </span>
                ) : (
                  <span className="row lead-actions">
                    <button type="button" disabled={busy} aria-label={tx(step[0]) + name} onClick={() => send({ action: "bookOrderMove", id: r.id, status: next })}><Icon /> {tx(step[0])}</button>
                    <button type="button" aria-label={tx("Cancel the reservation") + name} onClick={() => setCancelling(r.id)}><Ban /></button>
                  </span>
                ),
              ],
            };
          })}
        />
        <div className="row">
          <button type="button" disabled={!list.length} onClick={() => toExcel("book-reservations", ["Learner", "Book", "Quantity", "Total", "Reserved on", "Status", "Payment"], list.map(({ r, paid }) => [nameIn(users, r.student), r.title, r.quantity!, r.amount! * r.quantity!, cairoDay(r.created), tx(r.status), tx(paid)]))}><FileDown /> {tx("Export to Excel")}</button>
        </div>
      </section>
    </div>
  );
}
