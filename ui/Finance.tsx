"use client";
// Teaching teams, sales earnings, payout requests and affiliate links.
// Amounts in different currencies are never added together.
import { useState } from "react";
import { Users, Wallet, Link2, Plus, Pencil, Copy, X } from "lucide-react";
import { tx } from "./i18n";
import { available, payoutMinimum, type Row } from "../lib/domain";
// The balance rule from the server, on the rows this person can see.
const balance = (rows: Row[], id: string, currency: string) =>
  available({ version: 0, users: [], rows }, id, currency);

type Person = { id: string; name: string; role: string };
type Props = {
  rows: Row[];
  users: Person[];
  me: Person;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
};
const money = (n: number, c = "USD") =>
  (Math.round(n * 100) / 100).toFixed(2) + " " + c;
const day = (v?: string) => (v ? new Date(v).toLocaleDateString() : "");
const nameOf = (users: Person[], id?: string) =>
  users.find((x) => x.id === id)?.name || "—";
// Totals per currency, so amounts in different currencies stay apart.
function byCurrency(list: Row[]) {
  const m = new Map<string, number>();
  for (const r of list)
    m.set(
      r.currency || "USD",
      (m.get(r.currency || "USD") || 0) + (r.amount || 0),
    );
  return [...m.entries()];
}
function Amounts({ list }: { list: Row[] }) {
  const sums = byCurrency(list);
  return (
    <>{sums.length ? sums.map(([c, n]) => money(n, c)).join(" · ") : "—"}</>
  );
}
function Kpis({ items }: { items: [string, React.ReactNode, string?][] }) {
  return (
    <div className="kpi-row">
      {items.map(([label, value, tone]) => (
        <div className={"kpi " + (tone || "")} key={label}>
          <small>{tx(label)}</small>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}
function Period({
  from,
  to,
  set,
}: {
  from: string;
  to: string;
  set: (from: string, to: string) => void;
}) {
  return (
    <div className="panel row toolbar-filters">
      <label>
        {tx("From date")}
        <input
          type="date"
          value={from}
          onChange={(e) => set(e.target.value, to)}
        />
      </label>
      <label>
        {tx("To date")}
        <input
          type="date"
          value={to}
          onChange={(e) => set(from, e.target.value)}
        />
      </label>
      <button type="button" className="plain" onClick={() => set("", "")}>
        {tx("Reset")}
      </button>
    </div>
  );
}
const within = (r: Row, from: string, to: string) =>
  (!from || r.created >= from) && (!to || r.created.slice(0, 10) <= to);

// ——— Co-instructors ———
export function TeamManager({ rows, users, busy, send }: Props) {
  const courses = rows.filter((r) => r.kind === "course" && !r.archived);
  const teachers = users.filter((u) => u.role === "teacher");
  const [open, show] = useState("");
  const helping = new Set(courses.flatMap((c) => c.team || []));
  return (
    <div className="stack course-admin">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Teaching team")}</small>
          <h2>{tx("Co-instructors")}</h2>
          <p>
            {tx(
              "Add teachers who help with a course, and set the main teacher's share of its sales.",
            )}
          </p>
        </div>
      </section>
      <Kpis
        items={[
          ["Courses", courses.length],
          ["Co-instructors", helping.size, "teal"],
          [
            "Courses without help",
            courses.filter((c) => !c.team?.length).length,
            "amber",
          ],
        ]}
      />
      <div className="quiz-grid">
        {courses.map((c) =>
          open === c.id ? (
            <TeamEditor
              key={c.id}
              course={c}
              teachers={teachers}
              busy={busy}
              send={send}
              done={() => show("")}
            />
          ) : (
            <article className="quiz-card" key={c.id}>
              <div className="quiz-title">
                <i>
                  <Users />
                </i>
                <span>
                  <b dir="auto">{c.title}</b>
                  <small>
                    <span className={"tag " + c.status}>{tx(c.status)}</span>
                  </small>
                </span>
              </div>
              <p>
                {tx("Main teacher")}: <b>{nameOf(users, c.teacher)}</b>
                {c.share ? " · " + tx("Sales share") + " " + c.share + "%" : ""}
              </p>
              <p>
                {c.team?.length
                  ? c.team.map((id) => nameOf(users, id)).join("، ")
                  : tx("Nobody helping yet")}
              </p>
              <footer>
                <button className="plain" onClick={() => show(c.id)}>
                  <Pencil /> {tx("Manage team")}
                </button>
              </footer>
            </article>
          ),
        )}
      </div>
    </div>
  );
}
function TeamEditor({
  course,
  teachers,
  busy,
  send,
  done,
}: {
  course: Row;
  teachers: Person[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const [team, setTeam] = useState<string[]>(course.team || []);
  const [share, setShare] = useState(course.share ? String(course.share) : "");
  return (
    <form
      className="quiz-card stack team-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send({ action: "saveTeam", course: course.id, team, share }))
          done();
      }}
    >
      <b dir="auto">{course.title}</b>
      <fieldset className="plain-set stack">
        <legend>{tx("Co-instructors")}</legend>
        {teachers
          .filter((t) => t.id !== course.teacher)
          .map((t) => (
            <label key={t.id} className="check">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={team.includes(t.id)}
                onChange={(e) =>
                  setTeam(
                    e.target.checked
                      ? [...team, t.id]
                      : team.filter((x) => x !== t.id),
                  )
                }
              />{" "}
              {t.name}
            </label>
          ))}
      </fieldset>
      <label>
        {tx("Main teacher's share of sales (%)")}
        <input
          type="number"
          min={0}
          max={100}
          value={share}
          onChange={(e) => setShare(e.target.value)}
        />
      </label>
      <div className="row">
        <button className="primary" disabled={busy}>
          {tx("Save team")}
        </button>
        <button type="button" onClick={done}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
  );
}

// ——— Earnings: the academy's sales for admins, own earnings for teachers ———
export function Earnings({ rows, users, me, busy, send }: Props) {
  const admin = me.role === "admin";
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const inRange = (r: Row) => within(r, from, to);
  const earnings = rows.filter((r) => r.kind === "earning" && inRange(r));
  const orders = rows.filter(
    (r) => r.kind === "order" && r.status === "Approved" && inRange(r),
  );
  const commissions = rows.filter(
    (r) => r.kind === "commission" && r.status !== "Rejected" && inRange(r),
  );
  const payouts = rows.filter((r) => r.kind === "payout");
  const currencies = [
    ...new Set(
      rows.filter((r) => r.kind === "earning").map((r) => r.currency || "USD"),
    ),
  ];
  // Months, newest first, with amounts kept per currency.
  const months = [...new Set(earnings.map((r) => r.created.slice(0, 7)))]
    .sort()
    .reverse();
  const courseTotals = [
    ...new Set(earnings.map((r) => r.course + "|" + (r.currency || "USD"))),
  ].map((k) => {
    const [course, currency] = k.split("|");
    const list = earnings.filter(
      (r) => r.course === course && (r.currency || "USD") === currency,
    );
    return {
      course: rows.find((r) => r.id === course)?.title || "—",
      amount: list.reduce((n, r) => n + (r.amount || 0), 0),
      count: list.length,
      currency,
    };
  });
  return (
    <div className="stack course-admin earnings">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Finance")}</small>
          <h2>{tx("Earnings")}</h2>
          <p>
            {tx(
              admin
                ? "Sales, teachers' shares and affiliate commissions by period. Currencies are never added together."
                : "Your share of course sales, your balance and your payout requests.",
            )}
          </p>
        </div>
      </section>
      <Period
        from={from}
        to={to}
        set={(a, b) => {
          setFrom(a);
          setTo(b);
        }}
      />
      {admin ? (
        <Kpis
          items={[
            ["Paid sales", <Amounts list={orders} />],
            ["Teachers' shares", <Amounts list={earnings} />, "amber"],
            ["Affiliate commissions", <Amounts list={commissions} />, "teal"],
            ["Approved orders", orders.length, "green"],
          ]}
        />
      ) : (
        <Kpis
          items={[
            ["Recorded earnings", <Amounts list={earnings} />],
            [
              "Available to withdraw",
              currencies.length
                ? currencies
                    .map((c) => money(balance(rows, me.id, c), c))
                    .join(" · ")
                : "—",
              "green",
            ],
            [
              "Paid out",
              <Amounts
                list={payouts.filter((r) => r.status === "Completed")}
              />,
              "teal",
            ],
            ["Payout minimum", money(payoutMinimum), "amber"],
          ]}
        />
      )}
      {!admin && (
        <PayoutRequest
          rows={rows}
          me={me}
          currencies={currencies}
          busy={busy}
          send={send}
        />
      )}
      <div className="details-grid">
        <section className="panel stack">
          <h3>{tx("By month")}</h3>
          {!months.length ? (
            <p className="empty">{tx("No earnings in this period")}</p>
          ) : (
            <table className="attempts">
              <thead>
                <tr>
                  <th>{tx("Month")}</th>
                  <th>{tx("Amount")}</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m}>
                    <td>{m}</td>
                    <td>
                      <Amounts
                        list={earnings.filter((r) => r.created.startsWith(m))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="panel stack">
          <h3>{tx("By course")}</h3>
          {!courseTotals.length ? (
            <p className="empty">{tx("No earnings in this period")}</p>
          ) : (
            <table className="attempts">
              <thead>
                <tr>
                  <th>{tx("Course")}</th>
                  <th>{tx("Sales")}</th>
                  <th>{tx("Amount")}</th>
                </tr>
              </thead>
              <tbody>
                {courseTotals.map((c) => (
                  <tr key={c.course + c.currency}>
                    <td dir="auto">{c.course}</td>
                    <td>{c.count}</td>
                    <td>{money(c.amount, c.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
      <section className="panel stack">
        <h3>{tx("Recent earning records")}</h3>
        {!earnings.length ? (
          <p className="empty">{tx("No earnings in this period")}</p>
        ) : (
          <div className="table-scroll">
            <table className="attempts">
              <thead>
                <tr>
                  <th>{tx("Date")}</th>
                  <th>{tx("Course")}</th>
                  {admin && <th>{tx("Teacher")}</th>}
                  <th>{tx("Share")}</th>
                  <th>{tx("Amount")}</th>
                </tr>
              </thead>
              <tbody>
                {earnings.slice(0, 100).map((r) => (
                  <tr key={r.id}>
                    <td>{day(r.created)}</td>
                    <td dir="auto">{r.title}</td>
                    {admin && <td>{nameOf(users, r.teacher)}</td>}
                    <td>{r.amountShare}%</td>
                    <td>{money(r.amount || 0, r.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {!admin && (
        <PayoutList
          rows={payouts}
          users={users}
          me={me}
          busy={busy}
          send={send}
        />
      )}
    </div>
  );
}
function PayoutRequest({
  rows,
  me,
  currencies,
  busy,
  send,
}: {
  rows: Row[];
  me: Person;
  currencies: string[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [currency, setCurrency] = useState(currencies[0] || "USD");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const left = balance(rows, me.id, currency);
  return (
    <form
      className="panel stack payout-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (
          await send({ action: "requestPayout", amount, currency, body: note })
        )
          setAmount("");
      }}
    >
      <h3>
        <Wallet /> {tx("Request a payout")}
      </h3>
      <div className="columns">
        <label>
          {tx("Amount")}
          <input
            type="number"
            min={payoutMinimum}
            max={left}
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <small>
            {tx("Available")}: {money(left, currency)}
          </small>
        </label>
        <label>
          {tx("Currency")}
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {(currencies.length ? currencies : ["USD"]).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          {tx("Payment details or note")} {tx("(optional)")}
          <input
            dir="auto"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
      </div>
      <div>
        <button className="primary" disabled={busy || left < payoutMinimum}>
          {tx("Send request")}
        </button>
      </div>
    </form>
  );
}
function PayoutList({
  rows,
  users,
  me,
  busy,
  send,
  profiles = [],
}: {
  profiles?: Row[];
  rows: Row[];
  users: Person[];
  me: Person;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const admin = me.role === "admin";
  const next: Record<string, string[]> = {
    Pending: ["Approved", "Rejected"],
    Approved: ["Processing", "Completed", "Rejected"],
    Processing: ["Completed", "Rejected"],
  };
  return (
    <section className="panel stack">
      <h3>{tx(admin ? "Payout requests" : "Your payout requests")}</h3>
      {!rows.length ? (
        <p className="empty">{tx("No payout requests yet")}</p>
      ) : (
        <div className="table-scroll">
          <table className="attempts payouts">
            <thead>
              <tr>
                <th>{tx("Date")}</th>
                {admin && <th>{tx("Teacher")}</th>}
                <th>{tx("Amount")}</th>
                {admin && <th>{tx("Payment method")}</th>}
                <th>{tx("Note")}</th>
                <th>{tx("Status")}</th>
                <th>{tx("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{day(r.created)}</td>
                  {admin && <td>{nameOf(users, r.teacher)}</td>}
                  <td>{money(r.amount || 0, r.currency)}</td>
                  {admin &&
                    (() => {
                      const pay = profiles.find((x) => x.ref === r.teacher);
                      return (
                        <td dir="auto">
                          {pay?.method ? tx(pay.method) : tx("Not specified")}
                          {pay?.details && (
                            <small className="pre"> {pay.details}</small>
                          )}
                        </td>
                      );
                    })()}
                  <td dir="auto">{r.body}</td>
                  <td>
                    <span className={"tag " + r.status}>{tx(r.status)}</span>
                  </td>
                  <td className="row">
                    {admin
                      ? (next[r.status] || []).map((x) => (
                          <button
                            key={x}
                            disabled={busy}
                            onClick={() =>
                              send({
                                action: "payoutStatus",
                                id: r.id,
                                status: x,
                              })
                            }
                          >
                            {tx(
                              x === "Completed"
                                ? "Mark paid"
                                : x === "Approved"
                                  ? "Approve"
                                  : x === "Rejected"
                                    ? "Reject"
                                    : "Processing",
                            )}
                          </button>
                        ))
                      : r.status === "Pending" && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              send({
                                action: "payoutStatus",
                                id: r.id,
                                status: "Cancelled",
                              })
                            }
                          >
                            {tx("Cancel request")}
                          </button>
                        )}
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
export function Payouts({ rows, users, me, busy, send }: Props) {
  const list = rows.filter((r) => r.kind === "payout");
  return (
    <div className="stack course-admin">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Finance")}</small>
          <h2>{tx("Payout requests")}</h2>
          <p>{tx("Teachers' requests to be paid their share of sales.")}</p>
        </div>
      </section>
      <Kpis
        items={[
          ["Total requests", list.length],
          [
            "Waiting for review",
            list.filter((r) => r.status === "Pending").length,
            "amber",
          ],
          [
            "Paid out",
            <Amounts list={list.filter((r) => r.status === "Completed")} />,
            "green",
          ],
        ]}
      />
      <PayoutList
        rows={list}
        users={users}
        me={me}
        busy={busy}
        send={send}
        profiles={rows.filter((r) => r.kind === "profile")}
      />
    </div>
  );
}

// ——— Affiliate links ———
export function Affiliates({ rows, busy, send }: Props) {
  const links = rows.filter((r) => r.kind === "affiliate");
  const commissions = rows.filter((r) => r.kind === "commission");
  const courses = rows.filter((r) => r.kind === "course" && !r.archived);
  const [editing, edit] = useState<Row | null | undefined>(undefined);
  const [copied, copy] = useState("");
  const site = typeof location === "undefined" ? "" : location.origin;
  const clicks = links.reduce((n, l) => n + (l.clicks || 0), 0);
  const sales = links.reduce((n, l) => n + (l.conversions || 0), 0);
  return (
    <div className="stack course-admin">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Affiliate marketing")}</small>
          <h2>{tx("Affiliate links")}</h2>
          <p>
            {tx(
              "Create links for partners, track clicks and sales, and pay a commission on each paid order.",
            )}
          </p>
        </div>
        <button className="primary" onClick={() => edit(null)}>
          <Plus /> {tx("New link")}
        </button>
      </section>
      <Kpis
        items={[
          ["Total links", links.length],
          ["Clicks", clicks, "teal"],
          ["Sales", sales, "green"],
          [
            "Conversion rate",
            clicks ? Math.round((sales * 100) / clicks) + "%" : "—",
            "amber",
          ],
        ]}
      />
      {editing !== undefined && (
        <AffiliateEditor
          link={editing}
          courses={courses}
          busy={busy}
          send={send}
          done={() => edit(undefined)}
        />
      )}
      <section className="panel stack">
        {!links.length ? (
          <div className="empty-state">
            <Link2 />
            <p>{tx("No affiliate links yet")}</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="attempts affiliates">
              <thead>
                <tr>
                  <th>{tx("Partner")}</th>
                  <th>{tx("Link")}</th>
                  <th>{tx("Course")}</th>
                  <th>{tx("Commission")}</th>
                  <th>{tx("Clicks")}</th>
                  <th>{tx("Sales")}</th>
                  <th>{tx("Status")}</th>
                  <th aria-label={tx("Actions")} />
                </tr>
              </thead>
              <tbody>
                {links.map((l) => {
                  const url = site + "/go/" + l.code;
                  return (
                    <tr key={l.id}>
                      <td dir="auto">
                        <b>{l.title}</b>
                        {l.email && <small> · {l.email}</small>}
                      </td>
                      <td>
                        <code dir="ltr">/go/{l.code}</code>{" "}
                        <button
                          className="plain"
                          aria-label={tx("Copy link")}
                          onClick={() => {
                            navigator.clipboard?.writeText(url).catch(() => {});
                            copy(l.id);
                          }}
                        >
                          <Copy /> {copied === l.id ? tx("Copied") : ""}
                        </button>
                      </td>
                      <td dir="auto">
                        {courses.find((c) => c.id === l.course)?.title ||
                          tx("All courses")}
                      </td>
                      <td>{l.rate}%</td>
                      <td>{l.clicks || 0}</td>
                      <td>{l.conversions || 0}</td>
                      <td>
                        <span className={"tag " + l.status}>
                          {tx(l.status)}
                        </span>
                      </td>
                      <td>
                        <button className="plain" onClick={() => edit(l)}>
                          <Pencil /> {tx("Edit")}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="panel stack">
        <h3>{tx("Commission records")}</h3>
        {!commissions.length ? (
          <p className="empty">{tx("No commission records yet")}</p>
        ) : (
          <div className="table-scroll">
            <table className="attempts commissions">
              <thead>
                <tr>
                  <th>{tx("Date")}</th>
                  <th>{tx("Partner")}</th>
                  <th>{tx("Amount")}</th>
                  <th>{tx("Status")}</th>
                  <th>{tx("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {commissions.map((c) => (
                  <tr key={c.id}>
                    <td>{day(c.created)}</td>
                    <td dir="auto">{c.title}</td>
                    <td>
                      {money(c.amount || 0, c.currency)}{" "}
                      <small>({c.amountShare}%)</small>
                    </td>
                    <td>
                      <span className={"tag " + c.status}>{tx(c.status)}</span>
                    </td>
                    <td className="row">
                      {c.status === "Pending" &&
                        ["Approved", "Rejected"].map((x) => (
                          <button
                            key={x}
                            disabled={busy}
                            onClick={() =>
                              send({
                                action: "commissionStatus",
                                id: c.id,
                                status: x,
                              })
                            }
                          >
                            {tx(x === "Approved" ? "Approve" : "Reject")}
                          </button>
                        ))}
                      {c.status === "Approved" && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            send({
                              action: "commissionStatus",
                              id: c.id,
                              status: "Paid",
                            })
                          }
                        >
                          {tx("Mark paid")}
                        </button>
                      )}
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
function AffiliateEditor({
  link,
  courses,
  busy,
  send,
  done,
}: {
  link: Row | null;
  courses: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const [f, set] = useState({
    title: link?.title || "",
    email: link?.email || "",
    code: link?.code || "",
    course: link?.course || "",
    rate: link?.rate != null ? String(link.rate) : "10",
    status: link?.status || "Enabled",
    body: link?.body || "",
  });
  return (
    <form
      className="panel stack affiliate-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send({ action: "saveAffiliate", id: link?.id, ...f })) done();
      }}
    >
      <div className="row between">
        <h3>{tx(link ? "Edit link" : "New link")}</h3>
        <button
          type="button"
          className="plain"
          aria-label={tx("Close")}
          onClick={done}
        >
          <X />
        </button>
      </div>
      <div className="columns">
        <label>
          {tx("Partner name")}
          <input
            dir="auto"
            required
            maxLength={120}
            value={f.title}
            onChange={(e) => set({ ...f, title: e.target.value })}
          />
        </label>
        <label>
          {tx("Partner email")} {tx("(optional)")}
          <input
            type="email"
            value={f.email}
            onChange={(e) => set({ ...f, email: e.target.value })}
          />
        </label>
        <label>
          {tx("Link code")}
          <input
            dir="ltr"
            required
            minLength={3}
            maxLength={40}
            pattern="[A-Za-z0-9_-]+"
            value={f.code}
            onChange={(e) => set({ ...f, code: e.target.value })}
          />
          <small>/go/{f.code.toUpperCase() || "CODE"}</small>
        </label>
        <label>
          {tx("Course")}
          <select
            value={f.course}
            onChange={(e) => set({ ...f, course: e.target.value })}
          >
            <option value="">{tx("All courses")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Commission (%)")}
          <input
            type="number"
            min={0}
            max={90}
            required
            value={f.rate}
            onChange={(e) => set({ ...f, rate: e.target.value })}
          />
        </label>
        <label>
          {tx("Status")}
          <select
            value={f.status}
            onChange={(e) => set({ ...f, status: e.target.value })}
          >
            <option value="Enabled">{tx("Enabled")}</option>
            <option value="Disabled">{tx("Disabled")}</option>
          </select>
        </label>
      </div>
      <div className="row">
        <button className="primary" disabled={busy}>
          {tx("Save link")}
        </button>
        <button type="button" onClick={done}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
  );
}
