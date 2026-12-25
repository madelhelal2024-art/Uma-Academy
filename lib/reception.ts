// The reception's work beyond registration. An inquiry (kind "lead") is a
// family asking about joining: who they are, who follows them and when to
// call again; it closes by registering the learner. A book reservation (kind
// "bookorder") is of a fee item of the type "Books": confirming it issues its
// invoice, and the accountant takes the payment like any other.
import {
  check,
  choice,
  programs,
  record,
  str,
  type Row,
  type State,
  type User,
} from "./domain.ts";
import { cairoDay, cancelInvoice, cents, dayValue, invoiceState, issueInvoice, whole } from "./accounts.ts";

export const LEAD_STATES = ["New inquiry", "Contacted", "Test appointment", "Application made", "Registered", "Did not continue"];
export const LEAD_CLOSED = LEAD_STATES.slice(4);
export const LEAD_SOURCES = ["Phone call", "Visit", "WhatsApp", "Facebook", "Website", "A friend", "Other"];
export const BOOK_STATES = ["Reserved", "Order confirmed", "Handed over", "Cancelled"];
export const receptionActions = ["leadSave", "leadFollow", "bookOrderAdd", "bookOrderMove"];

export const leadStaff = (users: { id: string; name: string; role: string; enabled?: boolean }[]) =>
  users.filter((x) => (x.role === "secretary" || x.role === "admin") && x.enabled !== false);
// Whether a reservation's invoice is paid.
export function bookPayment(rows: Row[], order: Row): string {
  const charge = rows.find((r) => r.kind === "charge" && r.ref === order.id && r.status === "Active");
  const invoice = charge?.invoice && rows.find((r) => r.kind === "invoice" && r.id === charge.invoice);
  return invoice ? invoiceState(rows, invoice).status : "Not invoiced";
}
// What the secretariat reads: inquiries, reservations with whether they are
// paid, and the books on sale. No invoices, amounts paid or other fees.
export const receptionRows = (s: State): Row[] =>
  s.rows.flatMap((r) =>
    r.kind === "lead" || (r.kind === "fee" && r.category === "Books" && r.status === "Active") ? [r]
    : r.kind === "bookorder" ? [{ ...r, settled: bookPayment(s.rows, r) }]
    : [],
  );
// A placement or class request from the website is an inquiry to follow.
export function websiteLead(s: State, r: Row) {
  if (s.rows.some((x) => x.kind === "lead" && x.email === r.email && x.title === r.title && !LEAD_CLOSED.includes(x.status))) return;
  s.rows.unshift(
    record("lead", r.title, LEAD_STATES[0], "visitor", {
      email: r.email,
      phone: r.phone,
      country: r.country,
      program: r.program,
      period: r.period || "",
      source: "Website",
      due: cairoDay(),
      notes: r.body || "",
    }),
  );
}
// The inquiry a registration came from is closed with it.
export function closeLead(s: State, id: string | undefined, student: string) {
  const r = id && s.rows.find((x) => x.kind === "lead" && x.id === id);
  if (r) Object.assign(r, { status: "Registered", student, due: undefined, updated: new Date().toISOString() });
}

export function receptionOperate(s: State, u: User, p: any): void {
  const now = () => new Date().toISOString();
  const find = (id: unknown, kind: string) => {
    const r = s.rows.find((x) => x.id === id && x.kind === kind);
    check(r, "Record not found", 404);
    return r;
  };
  const patch = (r: Row, props: Partial<Row>) => Object.assign(r, props, { updated: now() });
  const tell = (id: string | undefined, title: string) => {
    if (id && id !== u.id) s.rows.unshift(record("notice", title, "Unread", u.id, { ref: id, body: "" }));
  };
  const desk = u.role === "admin" || u.role === "secretary";
  check(u.enabled && (desk || (u.role === "accountant" && String(p.action).startsWith("bookOrder"))), "Access denied", 403);

  if (p.action === "leadSave") {
    const old = p.id ? find(p.id, "lead") : undefined;
    const ref = p.ref ? leadStaff(s.users).find((x) => x.id === p.ref)?.id : undefined;
    check(!p.ref || ref, "Account unavailable", 400);
    const phone = str(p.phone, 40),
      email = str(p.email, 160).toLowerCase();
    check(phone || email, "Write a phone number or an email", 400);
    check(!phone || /^\+?[\d\s()-]{7,40}$/.test(phone), "Check the phone number", 400);
    check(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Check the email", 400);
    const title = str(p.title, 100, true);
    const digits = (x?: string) => (x || "").replace(/\D/g, "");
    check(
      old || !phone || !s.rows.some((r) => r.kind === "lead" && r.title === title && digits(r.phone) === digits(phone) && !LEAD_CLOSED.includes(r.status)),
      "This inquiry is already in the list",
      409,
    );
    const fields = {
      title,
      guardian: str(p.guardian, 100),
      phone,
      email,
      age: p.age === "" || p.age == null ? undefined : whole(p.age, 2, 99),
      country: str(p.country, 80),
      program: choice(p.program, programs),
      period: p.period ? choice(p.period, ["Morning", "Evening"]) : "",
      source: choice(p.source, LEAD_SOURCES),
      due: p.due ? dayValue(p.due) : undefined,
      ref,
      notes: str(p.notes, 1000),
    };
    if (ref !== old?.ref) tell(ref, "Inquiry to follow · " + title);
    if (old) patch(old, fields);
    else s.rows.unshift(record("lead", title, LEAD_STATES[0], u.id, fields));
    return;
  }
  if (p.action === "leadFollow") {
    // What was said, where it stands now, and when to call again.
    const r = find(p.id, "lead");
    check(r.status !== "Registered", "This learner is already registered", 409);
    const status = choice(p.status, LEAD_STATES.filter((x) => x !== "Registered"));
    const closed = LEAD_CLOSED.includes(status);
    check(closed || p.due, "Choose the next follow-up", 400);
    const said = { id: crypto.randomUUID(), author: u.id, body: str(p.body, 1000, true), at: now() };
    patch(r, { status, due: closed ? undefined : dayValue(p.due), ref: r.ref || u.id, replies: [...(r.replies || []), said].slice(-50) });
    return;
  }
  if (p.action === "bookOrderAdd") {
    const student = s.users.find((x) => x.id === p.student && x.role === "student" && x.enabled);
    check(student, "Account unavailable", 400);
    const book = find(p.fee, "fee");
    check(book.category === "Books" && book.status === "Active", "This book is not on sale", 409);
    const quantity = whole(p.quantity, 1, 100);
    s.rows.unshift(
      record("bookorder", book.title, "Reserved", u.id, { student: student.id, ref: book.id, quantity, amount: book.amount, notes: str(p.notes, 500) }),
    );
    return;
  }
  // A reservation moves one step at a time, or is cancelled before the
  // books are handed over.
  const r = find(p.id, "bookorder");
  const status = choice(p.status, BOOK_STATES);
  const from = BOOK_STATES.indexOf(r.status);
  check(
    status === "Cancelled" ? from < 2 : from < 2 && BOOK_STATES.indexOf(status) === from + 1,
    "This reservation has moved on. Reload the page",
    409,
  );
  if (status === "Order confirmed") {
    const due = cairoDay();
    const charge = record("charge", r.title + (r.quantity! > 1 ? " × " + r.quantity : ""), "Active", u.id, {
      student: r.student, category: "Books", amount: cents(r.amount! * r.quantity!), due, ref: r.id,
    });
    s.rows.unshift(charge);
    issueInvoice(s, u.id, r.student!, [charge], due);
  }
  if (status === "Cancelled") {
    const charge = s.rows.find((x) => x.kind === "charge" && x.ref === r.id && x.status === "Active");
    const invoice = charge?.invoice && s.rows.find((x) => x.kind === "invoice" && x.id === charge.invoice);
    // An invoice the accountant made of this and other fees is theirs to cancel.
    check(!invoice || !s.rows.some((x) => x.kind === "charge" && x.invoice === invoice.id && x.id !== charge!.id), "Cancel the invoice first", 409);
    if (invoice) cancelInvoice(s, invoice, "Reservation cancelled");
    if (charge) patch(charge, { status: "Cancelled", response: "Reservation cancelled" });
  }
  patch(r, { status, ...(status === "Handed over" ? { end: cairoDay() } : {}) });
}
