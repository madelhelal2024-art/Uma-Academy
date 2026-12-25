"use client";
// A person's full file for administrators, opened in its own tab: who they
// are, how to reach them, and, by role, their learning record and payments
// (students), their children and follow-up (parents), or their classes,
// hours and pay statements (teachers). Managing courses stays in Member.
import { personLink } from "./links";
import { useEffect, useMemo, useState } from "react";
import {
  Mail,
  Phone,
  MapPin,
  MessageCircle,
  Printer,
  Clock3,
  CalendarCheck,
  Wallet,
  Users,
  BookOpen,
  GraduationCap,
  FileDown,
  CheckCircle,
  Eye,
  ExternalLink,
} from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { api } from "./api";
import Member from "./Member";
import { contractFor } from "../lib/accounts";
import { downloadPayslip, payslipPdf } from "./payslip";
import { PAY_CURRENCY, cairoMonth, came, type PayClass, type Row, type User } from "../lib/domain";

type Person = Omit<User, "epoch">;
const day = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(activeLocale(), { day: "numeric", month: "short", year: "numeric" }) : "—";
const money = (n: number, c = "USD") => n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + c;
// Link to another person's file, in a new tab.
const fileLink = personLink;

export default function PersonFile({
  person,
  users,
  rows,
  busy,
  send,
  show,
  message,
}: {
  person: Person;
  users: Person[];
  rows: Row[];
  busy: boolean;
  send: (data: any) => Promise<boolean | unknown>;
  show: (r: Row) => void;
  message?: () => void;
}) {
  const profile = rows.find((r) => r.kind === "profile" && r.ref === person.id);
  const presence = rows.find((r) => r.kind === "presence" && r.ref === person.id);
  const visits = presence?.visits || [];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const recent = visits.filter((d) => Date.parse(d) >= Date.now() - 30 * 864e5).length;
  const lastSeen = !visits[0] ? tx("Never") : visits[0] === today ? tx("Today") : day(visits[0]);
  const phone = (profile?.phone || "").replace(/[^\d+]/g, "");
  const role = person.role;
  if (role === "teacher")
    return (
      <TeacherLayout
        person={person}
        rows={rows}
        busy={busy}
        send={send}
        show={show}
        message={message}
        phone={phone}
        lastSeen={lastSeen}
        recent={recent}
      />
    );
  return (
    <div className="stack person-file">
      <section className="panel person-head">
        {profile?.photo ? (
          <img className="person-photo" src={"/api/files/" + profile.photo} alt="" />
        ) : (
          <span className="person-photo empty">{person.name[0]}</span>
        )}
        <div className="person-id">
          <h2 dir="auto">{person.name}</h2>
          <div className="row">
            <span className="tag">{tx(role)}</span>
            <span className={"tag " + (person.enabled ? "ok" : "off")}>
              {person.enabled ? tx("Active") : tx("Disabled")}
            </span>
            <small>
              <Eye /> {tx("Last seen")}: {lastSeen}
            </small>
          </div>
          <ul className="person-contact">
            <li>
              <Mail /> <a href={"mailto:" + person.email} dir="ltr">{person.email}</a>
            </li>
            {phone && (
              <li>
                <Phone /> <a href={"tel:" + phone} dir="ltr">{profile!.phone}</a>
                <a className="wa" href={"https://wa.me/" + phone.replace(/^\+/, "")} target="_blank" rel="noreferrer">
                  <MessageCircle /> WhatsApp
                </a>
              </li>
            )}
            {profile?.city && (
              <li>
                <MapPin /> <span dir="auto">{profile.city}</span>
              </li>
            )}
          </ul>
          {profile?.details && <p className="person-bio" dir="auto">{profile.details}</p>}
        </div>
        <div className="person-actions">
          {message && (
            <button className="primary" onClick={message}>
              <Mail /> {tx("Send message")}
            </button>
          )}
          {role !== "admin" && (
            <button disabled={busy} onClick={() => send({ action: "toggle", id: person.id })}>
              {person.enabled ? tx("Disable") : tx("Enable")}
            </button>
          )}
          <button onClick={() => print()}>
            <Printer /> {tx("Print")}
          </button>
          <small>{tx("Messages are delivered inside the platform, in Messages.")}</small>
        </div>
      </section>
      {role === "student" && <StudentFile person={person} users={users} rows={rows} recent={recent} />}
      {role === "parent" && (
        <ParentFile person={person} users={users} rows={rows} recent={recent} lastSeen={lastSeen} visits={visits} />
      )}
      {role === "student" && (
        <section className="panel">
          <h2>{tx("Courses and enrolment")}</h2>
          <Member key={person.id} person={person} admin rows={rows} show={show} busy={busy} send={send} compact />
        </section>
      )}
    </div>
  );
}

function Tiles({ items }: { items: [string, string | number, any][] }) {
  return (
    <div className="person-tiles">
      {items.map(([k, v, Icon]) => (
        <div key={k}>
          <i>
            <Icon />
          </i>
          <span>
            <strong>{v}</strong>
            <small>{tx(k)}</small>
          </span>
        </div>
      ))}
    </div>
  );
}

// Money the person (or, for a parent, their children) paid or owes.
function Payments({ rows, ids }: { rows: Row[]; ids: string[] }) {
  const list = rows
    .filter((r) => ["order", "payment", "subscription"].includes(r.kind) && ids.includes(r.student!))
    .sort((a, b) => b.created.localeCompare(a.created));
  return (
    <section className="panel">
      <h2>{tx("Payments and subscriptions")}</h2>
      {!list.length ? (
        <p className="empty">{tx("No payments yet")}</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{tx("Date")}</th>
                <th>{tx("Item")}</th>
                <th>{tx("Type")}</th>
                <th>{tx("Amount")}</th>
                <th>{tx("Status")}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td>{day(r.created)}</td>
                  <td dir="auto">{r.title}</td>
                  <td>{tx(r.kind === "order" ? "Store order" : r.kind === "payment" ? "Payment" : "Subscription")}</td>
                  <td dir="ltr">
                    {r.amount != null ? money(r.amount, (r as any).currency || "USD") : r.hours != null ? r.hours + " h" : "—"}
                  </td>
                  <td>
                    <span className="tag">{tx(r.status)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
export function paidTotal(rows: Row[], ids: string[]) {
  const t: Record<string, number> = {};
  for (const r of rows)
    if (
      ids.includes(r.student!) &&
      ((r.kind === "payment" && r.status === "Confirmed") || (r.kind === "order" && r.status === "Approved")) &&
      r.amount
    ) {
      const c = (r as any).currency || "USD";
      t[c] = (t[c] || 0) + r.amount;
    }
  const parts = Object.entries(t).map(([c, n]) => money(n, c));
  return parts.length ? parts.join(" + ") : "0";
}

function StudentFile({ person, users, rows, recent }: { person: Person; users: Person[]; rows: Row[]; recent: number }) {
  const own = rows.filter((r) => r.student === person.id);
  const attendance = own.filter((r) => r.kind === "attendance").sort((a, b) => b.created.localeCompare(a.created));
  const tally = rows.find((r) => r.kind === "tally" && r.ref === person.id);
  const present = attendance.filter(came).length + (tally?.present || 0),
    marked = attendance.length + (tally?.marked || 0);
  const graded = own.filter((r) => ["submission", "evaluation"].includes(r.kind) && r.score != null);
  const mean = graded.length ? Math.round(graded.reduce((n, r) => n + r.score!, 0) / graded.length) + "%" : "—";
  const courses = own.filter((r) => r.kind === "enrollment" && r.status === "Active").length;
  const parents = rows
    .filter((r) => r.kind === "guardian" && r.student === person.id && r.status === "Active")
    .map((r) => users.find((x) => x.id === r.ref))
    .filter(Boolean) as Person[];
  const titles = new Map(rows.filter((r) => r.kind === "course").map((r) => [r.id, r.title]));
  const certificates = own.filter((r) => r.kind === "certificate");
  return (
    <>
      <Tiles
        items={[
          ["Active courses", courses, BookOpen],
          ["Attendance", marked ? Math.round((present / marked) * 100) + "% · " + present + "/" + marked : "—", CalendarCheck],
          ["Mean grade", mean, GraduationCap],
          ["Paid", paidTotal(rows, [person.id]), Wallet],
          ["Days active · 30 days", recent, Eye],
        ]}
      />
      <div className="columns">
        <section className="panel">
          <h2>{tx("Guardians")}</h2>
          {!parents.length ? (
            <p className="empty">{tx("No parent linked")}</p>
          ) : (
            parents.map((p) => (
              <a key={p.id} className="entry" href={fileLink(p.id)} target="_blank" rel="noreferrer">
                <span dir="auto">{p.name}</span>
                <small dir="ltr">{p.email}</small>
                <ExternalLink />
              </a>
            ))
          )}
          <h2>{tx("Certificates")}</h2>
          {!certificates.length ? (
            <p className="empty">{tx("No certificates yet")}</p>
          ) : (
            certificates.map((c) => (
              <div key={c.id} className="entry">
                <CheckCircle />
                <span dir="auto">{c.title}</span>
                <small>{day(c.created)}</small>
              </div>
            ))
          )}
        </section>
        <section className="panel">
          <h2>{tx("Grades")}</h2>
          {!graded.length ? (
            <p className="empty">{tx("No grades yet")}</p>
          ) : (
            graded.slice(0, 30).map((r) => (
              <div key={r.id} className="entry">
                <span dir="auto">{r.title}</span>
                <small>{titles.get(r.course!) || ""}</small>
                <span className="tag">{r.score}/100</span>
              </div>
            ))
          )}
        </section>
      </div>
      <section className="panel">
        <h2>{tx("Attendance record")}</h2>
        {!attendance.length ? (
          <p className="empty">{tx("No attendance recorded yet")}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>{tx("Date")}</th>
                  <th>{tx("Class")}</th>
                  <th>{tx("Course")}</th>
                  <th>{tx("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {attendance.slice(0, 60).map((r) => (
                  <tr key={r.id}>
                    <td>{day(r.created)}</td>
                    <td dir="auto">{r.title}</td>
                    <td dir="auto">{titles.get(r.course!) || ""}</td>
                    <td>
                      <span className={"tag " + (r.status === "Present" ? "ok" : r.status === "Absent" ? "off" : "Pending")}>{tx(r.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <Payments rows={rows} ids={[person.id]} />
    </>
  );
}

function ParentFile({
  person,
  users,
  rows,
  recent,
  lastSeen,
  visits,
}: {
  person: Person;
  users: Person[];
  rows: Row[];
  recent: number;
  lastSeen: string;
  visits: string[];
}) {
  const kids = rows
    .filter((r) => r.kind === "guardian" && r.ref === person.id && r.status === "Active")
    .map((r) => users.find((x) => x.id === r.student))
    .filter(Boolean) as Person[];
  const ids = [person.id, ...kids.map((k) => k.id)];
  // The last fourteen days, oldest first, marked when the parent came in.
  const strip = Array.from({ length: 14 }, (_, i) =>
    new Date(Date.now() - (13 - i) * 864e5).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }),
  );
  const follow = recent >= 8 ? "Follows closely" : recent >= 3 ? "Follows sometimes" : "Rarely follows";
  return (
    <>
      <Tiles
        items={[
          ["Children", kids.length, Users],
          ["Paid", paidTotal(rows, ids), Wallet],
          ["Days active · 30 days", recent, Eye],
          ["Last seen", lastSeen, Clock3],
        ]}
      />
      <section className="panel">
        <div className="row between">
          <h2>{tx("Follow-up")}</h2>
          <span className={"tag " + (recent >= 3 ? "ok" : "off")}>{tx(follow)}</span>
        </div>
        <div className="visit-strip" aria-label={tx("Days the parent opened the platform")}>
          {strip.map((d) => (
            <span key={d} className={visits.includes(d) ? "on" : ""} title={d} />
          ))}
        </div>
        <small>{tx("Each square is a day; filled squares are days the parent opened the platform.")}</small>
      </section>
      <section className="panel">
        <h2>{tx("Children")}</h2>
        {!kids.length ? (
          <p className="empty">{tx("No child linked yet")}</p>
        ) : (
          <div className="kid-cards">
            {kids.map((k) => {
              const enrolled = rows.filter((r) => r.kind === "enrollment" && r.student === k.id && r.status === "Active").length;
              const seen = rows.find((r) => r.kind === "presence" && r.ref === k.id)?.visits?.[0];
              return (
                <a key={k.id} className="kid-card" href={fileLink(k.id)} target="_blank" rel="noreferrer">
                  <span className="person-photo empty">{k.name[0]}</span>
                  <span>
                    <strong dir="auto">{k.name}</strong>
                    <small>
                      {enrolled} {tx("active courses")} · {tx("Last seen")}: {seen ? day(seen) : tx("Never")}
                    </small>
                  </span>
                  <ExternalLink />
                </a>
              );
            })}
          </div>
        )}
      </section>
      <Payments rows={rows} ids={ids} />
    </>
  );
}

function TeacherFile({
  person,
  rows,
  busy,
  send,
  tiles = true,
}: {
  person: Person;
  rows: Row[];
  busy: boolean;
  send: (data: any) => Promise<boolean | unknown>;
  tiles?: boolean;
}) {
  const thisMonth = cairoMonth(Date.now());
  const [month, setMonth] = useState(thisMonth);
  const [draft, setDraft] = useState<{ classes: PayClass[]; rate: number } | null>(null);
  const [chosen, choose] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState("");
  const savedRate = rows.find((r) => r.kind === "payrate" && r.ref === person.id)?.amount || 0;
  const [rate, setRate] = useState(String(savedRate || ""));
  useEffect(() => setRate(String(savedRate || "")), [savedRate]);
  const slips = rows
    .filter((r) => r.kind === "payslip" && r.teacher === person.id)
    .sort((a, b) => (b.month || "").localeCompare(a.month || ""));
  const courses = rows.filter((r) => r.kind === "course" && (r.teacher === person.id || r.team?.includes(person.id)));
  const learners = new Set(
    rows
      .filter((r) => r.kind === "enrollment" && r.status === "Active" && courses.some((c) => c.id === r.course))
      .map((r) => r.student),
  ).size;
  const load = async (m = month) => {
    setLoading(true);
    setProblem("");
    try {
      const d = await api({ action: "payDraft", teacher: person.id, month: m });
      setDraft(d);
      const old = slips.find((s) => s.month === m);
      // A draft keeps the classes chosen before; otherwise the classes with
      // attendance taken are proposed.
      choose(new Set(old ? (old.classes || []).map((c) => c.id) : d.classes.filter((c: PayClass) => c.marked > 0).map((c: PayClass) => c.id)));
      setNote(old?.body || "");
    } catch (e: any) {
      setProblem(tx(e.message || "Could not load the classes"));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load(month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, person.id]);
  const counted = (draft?.classes || []).filter((c) => chosen.has(c.id));
  const minutes = counted.reduce((n, c) => n + c.minutes, 0);
  const hours = Math.round((minutes / 60) * 100) / 100;
  const allMinutes = (draft?.classes || []).filter((c) => c.marked > 0).reduce((n, c) => n + c.minutes, 0);
  const current = slips.find((s) => s.month === month);
  const locked = !!current && current.status !== "Draft";
  const approve = async (slip: Row) => {
    if (!confirm(tx("Approve this statement and send it to the teacher?"))) return;
    setProblem("");
    try {
      const { base64 } = await payslipPdf({ ...slip, status: "Approved", respondedAt: new Date().toISOString() }, person.name);
      await send({ action: "payApprove", id: slip.id, pdf: base64 });
    } catch {
      setProblem(tx("The PDF could not be made. Try again."));
    }
  };
  return (
    <>
      {tiles && <Tiles
        items={[
          ["Courses", courses.length, BookOpen],
          ["Learners", learners, Users],
          ["Hours with attendance · this month", month === thisMonth && draft ? Math.round((allMinutes / 60) * 10) / 10 : "…", Clock3],
          ["Hourly rate", savedRate ? money(savedRate, PAY_CURRENCY) : tx("Not set"), Wallet],
        ]}
      />}
      <section className="panel stack">
        {contractFor(rows, person.id, month) && (
          <p className="hint">{tx("This teacher is paid by contract, from the payroll page")}</p>
        )}
        <div className="row between">
          <h2>{tx("Teaching hours and pay")}</h2>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              send({ action: "payRate", teacher: person.id, amount: Number(rate) });
            }}
          >
            <label>
              {tx("Hourly rate")} ({PAY_CURRENCY})
              <input type="number" min={0} max={100000} step="0.5" value={rate} onChange={(e) => setRate(e.target.value)} required />
            </label>
            <button disabled={busy || Number(rate) === savedRate}>{tx("Save rate")}</button>
          </form>
        </div>
        <div className="row">
          <label>
            {tx("Month")}
            <input type="month" value={month} max={thisMonth} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          </label>
          {current && <span className="tag">{tx(current.status)}</span>}
        </div>
        {problem && <p className="error">{problem}</p>}
        {loading ? (
          <p className="empty">{tx("Loading…")}</p>
        ) : !draft?.classes.length ? (
          <p className="empty">{tx("No classes in this month yet.")}</p>
        ) : (
          <>
            <p className="hint">
              {tx("Classes with attendance taken are ticked. Untick a class that should not be paid, or tick one that took place without attendance.")}
            </p>
            <div className="scroll">
              <table className="pay-table">
                <thead>
                  <tr>
                    <th aria-label={tx("Count this class")} />
                    <th>{tx("Date")}</th>
                    <th>{tx("Course")}</th>
                    <th>{tx("Minutes")}</th>
                    <th>{tx("Attendance")}</th>
                  </tr>
                </thead>
                <tbody>
                  {draft.classes.map((c) => (
                    <tr key={c.id} className={c.marked ? "" : "unmarked"}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={tx("Count this class")}
                          disabled={locked}
                          checked={chosen.has(c.id)}
                          onChange={(e) => {
                            const next = new Set(chosen);
                            if (e.target.checked) next.add(c.id);
                            else next.delete(c.id);
                            choose(next);
                          }}
                        />
                      </td>
                      <td dir="ltr">{new Date(c.start).toLocaleString(activeLocale(), { timeZone: "Africa/Cairo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                      <td dir="auto">{c.course || c.title}</td>
                      <td>{c.minutes}</td>
                      <td>{c.marked ? c.present + "/" + c.marked : tx("Not taken")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pay-total">
              <span>
                {counted.length} {tx("classes")} · {hours} {tx("hours")} × {savedRate || 0} {PAY_CURRENCY}
              </span>
              <strong dir="ltr">= {money(Math.round(hours * savedRate * 100) / 100, PAY_CURRENCY)}</strong>
            </div>
            {!locked && (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  send({ action: "payPrepare", teacher: person.id, month, classes: [...chosen], body: note });
                }}
              >
                <label className="grow">
                  {tx("Note on the statement (optional)")}
                  <input dir="auto" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
                <button className="primary" disabled={busy || !counted.length || !savedRate || !!contractFor(rows, person.id, month)}>
                  {current ? tx("Update draft") : tx("Save as draft")}
                </button>
              </form>
            )}
          </>
        )}
      </section>
      <section className="panel">
        <h2>{tx("Pay statements")}</h2>
        {!slips.length ? (
          <p className="empty">{tx("No statements yet")}</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>{tx("Month")}</th>
                  <th>{tx("Classes")}</th>
                  <th>{tx("Hours")}</th>
                  <th>{tx("Amount")}</th>
                  <th>{tx("Status")}</th>
                  <th aria-label={tx("Actions")} />
                </tr>
              </thead>
              <tbody>
                {slips.map((s) => (
                  <tr key={s.id}>
                    <td dir="ltr">{s.month}</td>
                    <td>{s.classes?.length || 0}</td>
                    <td>{s.hours}</td>
                    <td dir="ltr">{money(s.amount || 0, PAY_CURRENCY)}</td>
                    <td>
                      <span className={"tag " + (s.status === "Draft" ? "" : "ok")}>{tx(s.status)}</span>
                    </td>
                    <td>
                      <div className="row">
                        {s.status === "Draft" && !s.contract ? (
                          <>
                            <button className="primary" disabled={busy} onClick={() => approve(s)}>
                              {tx("Approve and send")}
                            </button>
                            <button disabled={busy} onClick={() => confirm(tx("Discard this draft?")) && send({ action: "payDiscard", id: s.id })}>
                              {tx("Discard")}
                            </button>
                          </>
                        ) : null}
                        <button onClick={() => downloadPayslip(s, person.name)}>
                          <FileDown /> PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

// The teacher's own approved statements, on their earnings page.
export function MyPayslips({ rows, me, busy, send }: { rows: Row[]; me: Person; busy?: boolean; send?: (p: any) => Promise<boolean | unknown> }) {
  const slips = useMemo(
    () =>
      rows
        .filter((r) => r.kind === "payslip" && r.teacher === me.id && r.status !== "Draft")
        .sort((a, b) => (b.month || "").localeCompare(a.month || "")),
    [rows, me.id],
  );
  // The month just finished, by default.
  const [month, setMonth] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  });
  // By contract, the accountant prepares the statement: no invoice to send.
  const contract = contractFor(rows, me.id, cairoMonth(Date.now()));
  const [note, setNote] = useState("");
  const [sent, setSent] = useState("");
  const label: Record<string, string> = { Submitted: "Waiting for approval", Approved: "Approved · to be paid", Paid: "Paid" };
  return (
    <section className="panel stack pay-invoices">
      <h2>{tx("Monthly invoices")}</h2>
      {send && !contract && (
        <form
          className="row pay-invoice-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setSent("");
            if (await send({ action: "payInvoice", month, body: note })) {
              setSent(tx("Your invoice was sent to the administration."));
              setNote("");
            }
          }}
        >
          <label>
            {tx("Month")}
            <input type="month" required value={month} max={new Date().toISOString().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} />
          </label>
          <label className="grow">
            {tx("Note (optional)")}
            <input dir="auto" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button className="primary" disabled={busy}>
            <FileDown /> {tx("Send the invoice")}
          </button>
          {sent && <span role="status" className="muted">{sent}</span>}
        </form>
      )}
      <small className="muted">{tx(contract ? "Your pay follows your contract. The accounts office prepares each month's statement and it appears here once approved." : "The invoice counts every class you gave in the month at your hourly rate. The administration approves it, then pays it to the account in your payment settings.")}</small>
      {slips.map((s) => (
        <div key={s.id} className="entry">
          <span dir="ltr">{s.month}</span>
          <small>
            {s.hours} {tx("hours")} · <bdi dir="ltr">{money(s.amount || 0, PAY_CURRENCY)}</bdi>
          </small>
          <span className={"tag " + s.status}>{tx(label[s.status] || s.status)}</span>
          <button onClick={() => downloadPayslip(s, me.name)}>
            <FileDown /> PDF
          </button>
        </div>
      ))}
    </section>
  );
}

// The administration's list of teachers' monthly invoices: approve, then
// mark paid (with a reference), each to the teacher's payment account.
export function TeacherInvoices({ rows, users, busy, send }: { rows: Row[]; users: { id: string; name: string }[]; busy: boolean; send: (p: any) => Promise<boolean | unknown> }) {
  const slips = rows.filter((r) => r.kind === "payslip" && !r.contract && ["Submitted", "Approved", "Paid"].includes(r.status)).sort((a, b) => b.updated.localeCompare(a.updated));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const name = (id?: string) => users.find((u) => u.id === id)?.name || "—";
  const payTo = (id?: string) => rows.find((r) => r.kind === "profile" && r.ref === id);
  if (!slips.length) return null;
  return (
    <section className="panel stack">
      <h2>{tx("Teacher invoices")}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{tx("Teacher")}</th>
              <th>{tx("Month")}</th>
              <th>{tx("Hours")}</th>
              <th>{tx("Amount")}</th>
              <th>{tx("Pay to")}</th>
              <th>{tx("Status")}</th>
              <th>{tx("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {slips.map((r) => {
              const p = payTo(r.teacher) as any;
              return (
                <tr key={r.id}>
                  <td>{name(r.teacher)}</td>
                  <td dir="ltr">{r.month}</td>
                  <td>{r.hours}</td>
                  <td>
                    <bdi dir="ltr">{money(r.amount || 0, PAY_CURRENCY)}</bdi>
                  </td>
                  <td dir="auto">
                    {p?.method ? <b>{tx(p.method)}</b> : <small>{tx("Not specified")}</small>}
                    {p?.payTo && (
                      <small className="pre">
                        {" "}
                        {[p.payTo.holder, p.payTo.number, p.payTo.bank].filter(Boolean).join(" · ")}
                      </small>
                    )}
                    {!p?.payTo && p?.details && <small className="pre"> {p.details}</small>}
                  </td>
                  <td>
                    <span className={"tag " + r.status}>{tx(r.status)}</span>
                  </td>
                  <td className="row">
                    {r.status === "Submitted" && (
                      <>
                        <button disabled={busy} className="primary" onClick={() => send({ action: "payApprove", id: r.id })}>
                          {tx("Approve")}
                        </button>
                        <button disabled={busy} onClick={() => confirm(tx("Discard this invoice?")) && send({ action: "payDiscard", id: r.id })}>
                          {tx("Discard")}
                        </button>
                      </>
                    )}
                    {r.status === "Approved" && (
                      <>
                        <input placeholder={tx("Transfer reference (optional)")} value={notes[r.id] || ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                        <button disabled={busy} className="primary" onClick={() => send({ action: "payPaid", id: r.id, note: notes[r.id] || "" })}>
                          {tx("Mark paid")}
                        </button>
                      </>
                    )}
                    <button onClick={() => downloadPayslip(r, name(r.teacher))}>
                      <FileDown /> PDF
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// A teacher's file: a side card (who they are, how to reach them, their pay
// at a glance) and tabs for the overview, courses, hours and pay, and the
// account's checks. Pay is by the hour only.
function TeacherLayout({
  person,
  rows,
  busy,
  send,
  show,
  message,
  phone,
  lastSeen,
  recent,
}: {
  person: Person;
  rows: Row[];
  busy: boolean;
  send: (data: any) => Promise<boolean | unknown>;
  show: (r: Row) => void;
  message?: () => void;
  phone: string;
  lastSeen: string;
  recent: number;
}) {
  const [tab, setTab] = useState<"overview" | "courses" | "pay" | "checks">("overview");
  const profile = rows.find((r) => r.kind === "profile" && r.ref === person.id);
  const rate = rows.find((r) => r.kind === "payrate" && r.ref === person.id)?.amount || 0;
  const courses = rows.filter((r) => r.kind === "course" && (r.teacher === person.id || r.team?.includes(person.id)));
  const ids = new Set(courses.map((c) => c.id));
  const learners = new Set(rows.filter((r) => r.kind === "enrollment" && r.status === "Active" && ids.has(r.course!)).map((r) => r.student)).size;
  const reviews = rows.filter((r) => r.kind === "review" && ids.has(r.course!) && r.rating && r.status !== "Rejected");
  const rating = reviews.length ? reviews.reduce((n, r) => n + (r.rating || 0), 0) / reviews.length : 0;
  const slips = rows.filter((r) => r.kind === "payslip" && r.teacher === person.id);
  const paid = slips.filter((r) => r.status !== "Draft").reduce((n, r) => n + (r.amount || 0), 0);
  const month = slips.find((r) => r.month === cairoMonth(Date.now()));
  const first = [profile?.created, ...courses.map((c) => c.created)].filter(Boolean).sort()[0];
  const checks: [string, boolean, string, string][] = [
    ["Account", person.enabled, "Active", "Disabled"],
    ["Email address", !!person.email, "Added", "Missing"],
    ["Phone number", !!phone, "Added", "Missing"],
    ["Profile photo", !!profile?.photo, "Added", "Missing"],
    ["About the teacher", !!profile?.details, "Added", "Missing"],
    ["Hourly rate", rate > 0, "Set", "Not set"],
  ];
  const tabs: [typeof tab, string, any][] = [
    ["overview", "Overview", Users],
    ["courses", "Courses", BookOpen],
    ["pay", "Hours and pay", Wallet],
    ["checks", "Account checks", CheckCircle],
  ];
  return (
    <div className="tfile">
      <aside className="stack tfile-side">
        <section className="panel tcard">
          <div className="tcard-head">
            {profile?.photo ? (
              <img src={"/api/files/" + profile.photo} alt="" />
            ) : (
              <span>{person.name.slice(0, 2)}</span>
            )}
            <h2 dir="auto">{person.name}</h2>
            <a href={"mailto:" + person.email} dir="ltr">
              <Mail /> {person.email}
            </a>
          </div>
          <div className="tcard-badges">
            <span className={"tag " + (person.enabled ? "ok" : "off")}>{person.enabled ? tx("Active") : tx("Disabled")}</span>
            <span className="tag">{tx("teacher")}</span>
            {rate > 0 && <span className="tag ok">{tx("Rate set")}</span>}
          </div>
          <ul className="tcard-info">
            <li>
              <Phone /> <span>{tx("Phone")}</span>
              <b dir="ltr">{profile?.phone || tx("Not set")}</b>
            </li>
            <li>
              <MapPin /> <span>{tx("City")}</span>
              <b dir="auto">{profile?.city || tx("Not set")}</b>
            </li>
            <li>
              <CalendarCheck /> <span>{tx("With us since")}</span>
              <b>{day(first)}</b>
            </li>
            <li>
              <Eye /> <span>{tx("Last seen")}</span>
              <b>{lastSeen}</b>
            </li>
          </ul>
          <div className="tcard-actions">
            {message && (
              <button className="primary" onClick={message}>
                <Mail /> {tx("Send message")}
              </button>
            )}
            {phone && (
              <a className="button" href={"https://wa.me/" + phone.replace(/^\+/, "")} target="_blank" rel="noreferrer">
                <MessageCircle /> WhatsApp
              </a>
            )}
            <button disabled={busy} onClick={() => send({ action: "toggle", id: person.id })}>
              {person.enabled ? tx("Disable") : tx("Enable")}
            </button>
            <button onClick={() => print()}>
              <Printer /> {tx("Print")}
            </button>
          </div>
        </section>
        <section className="panel tmoney">
          <h3>
            <Wallet /> {tx("Pay at a glance")}
          </h3>
          <div className="tmoney-grid">
            <div>
              <small>{tx("This month")}</small>
              <b dir="ltr">{money(month?.amount || 0, PAY_CURRENCY)}</b>
              <small>{month ? tx(month.status) : tx("No statement yet")}</small>
            </div>
            <div>
              <small>{tx("Total paid")}</small>
              <b dir="ltr">{money(paid, PAY_CURRENCY)}</b>
              <small>
                {slips.filter((r) => r.status !== "Draft").length} {tx("statements")}
              </small>
            </div>
          </div>
          <div className="row between trate">
            <span>
              <Clock3 /> {tx("Hourly rate")}
            </span>
            <b dir="ltr">{rate ? money(rate, PAY_CURRENCY) : tx("Not set")}</b>
          </div>
          <small>{tx("Per teaching hour, counted from attendance.")}</small>
        </section>
      </aside>
      <div className="stack tfile-main">
        <div className="tfile-tabs" role="tablist">
          {tabs.map(([k, label, Icon]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
              <Icon /> {tx(label)}
            </button>
          ))}
        </div>
        {tab === "overview" && (
          <>
            <section className="panel stack">
              <h3>{tx("Basic details")}</h3>
              <dl className="tfacts">
                <div>
                  <dt>{tx("Name")}</dt>
                  <dd dir="auto">{person.name}</dd>
                </div>
                <div>
                  <dt>{tx("Email")}</dt>
                  <dd dir="ltr">{person.email}</dd>
                </div>
                <div>
                  <dt>{tx("Phone")}</dt>
                  <dd dir="ltr">{profile?.phone || tx("Not set")}</dd>
                </div>
                <div>
                  <dt>{tx("City")}</dt>
                  <dd dir="auto">{profile?.city || tx("Not set")}</dd>
                </div>
              </dl>
              {profile?.details && <p className="person-bio" dir="auto">{profile.details}</p>}
            </section>
            <section className="panel stack">
              <h3>{tx("Statistics")}</h3>
              <Tiles
                items={[
                  ["Courses", courses.length, BookOpen],
                  ["Learners", learners, Users],
                  ["Rating", reviews.length ? rating.toFixed(1) + " / 5" : "—", GraduationCap],
                  ["Visits in 30 days", recent, Eye],
                ]}
              />
            </section>
          </>
        )}
        {tab === "courses" && (
          <section className="panel stack">
            <h3>
              {tx("Courses")} ({courses.length})
            </h3>
            {!courses.length ? (
              <p className="empty">{tx("No courses yet")}</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{tx("Course")}</th>
                      <th>{tx("Learners")}</th>
                      <th>{tx("Rating")}</th>
                      <th>{tx("Status")}</th>
                      <th>{tx("Created")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courses.map((c) => {
                      const rs = reviews.filter((r) => r.course === c.id);
                      return (
                        <tr key={c.id}>
                          <td>
                            <button type="button" className="link" dir="auto" onClick={() => show(c)}>
                              {c.title}
                            </button>
                          </td>
                          <td>{rows.filter((r) => r.kind === "enrollment" && r.status === "Active" && r.course === c.id).length}</td>
                          <td>{rs.length ? (rs.reduce((n, r) => n + (r.rating || 0), 0) / rs.length).toFixed(1) : "—"}</td>
                          <td>
                            <span className={"tag " + c.status}>{tx(c.status)}</span>
                          </td>
                          <td>{day(c.created)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <details>
              <summary>{tx("Assign courses")}</summary>
              <Member key={person.id} person={person} admin rows={rows} show={show} busy={busy} send={send} compact />
            </details>
          </section>
        )}
        {tab === "pay" && <TeacherFile person={person} rows={rows} busy={busy} send={send} tiles={false} />}
        {tab === "checks" && (
          <section className="panel stack">
            <h3>{tx("Account checks")}</h3>
            <ul className="tchecks">
              {checks.map(([label, ok, yes, no]) => (
                <li key={label} className={ok ? "ok" : "warn"}>
                  <span>{tx(label)}</span>
                  <b className={"tag " + (ok ? "ok" : "")}>{tx(ok ? yes : no)}</b>
                </li>
              ))}
            </ul>
            <small>{tx("Missing details can be added by the teacher from their profile.")}</small>
          </section>
        )}
      </div>
    </div>
  );
}
