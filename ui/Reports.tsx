"use client";
// Reports & analytics for the administration: a period, then an overview,
// money, learners, teachers and courses, with CSV and PDF exports and a
// full report per teacher. Amounts are shown per currency, never summed
// across currencies.
import { useEffect, useMemo, useState } from "react";
import { BarChart3, Wallet, Users, GraduationCap, BookOpen, FileDown, FileSpreadsheet, AlertTriangle, RefreshCw } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { api } from "./api";
import { A4, a4Sheet, esc, pdfFromPages, saveBlob } from "./payslip";
import type { Reports as Data, Money } from "../lib/reports";

export type ReportTab = "overview" | "financial" | "learners" | "teachers" | "courses" | "export";
const tabs: [ReportTab, string, any][] = [
  ["overview", "Overview", BarChart3],
  ["financial", "Financial reports", Wallet],
  ["learners", "Student reports", Users],
  ["teachers", "Teacher reports", GraduationCap],
  ["courses", "Course analytics", BookOpen],
  ["export", "Export centre", FileDown],
];
const money = (m: Money) =>
  Object.keys(m).length ? Object.entries(m).map(([c, n]) => n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + c).join(" · ") : "—";
const dash = (v: number | null | undefined, suffix = "") => (v == null ? "—" : v + suffix);
const iso = (d: Date) => d.toISOString().slice(0, 10);

// A table as CSV (UTF-8 with a BOM, so Excel reads Arabic).
function csv(name: string, head: string[], rows: (string | number | null)[][]) {
  const cell = (v: unknown) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  const text = "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  saveBlob(new Blob([text], { type: "text/csv;charset=utf-8" }), name + ".csv");
}
// A report as A4 pages: a header on the first page, each table with its
// heading row repeated on every page it continues on, never a row cut in
// two, a footer with the page number on every page.
type Part = { heading: string; head: string[]; rows: (string | number | null)[][] };
export async function pdf(name: string, title: string, period: string, parts: Part[]) {
  const rtl = activeLocale().startsWith("ar");
  const td = "padding:7px 8px;border-bottom:1px solid #e6e9de;vertical-align:top;word-break:break-word";
  const footerH = 40;
  const pages: HTMLElement[] = [];
  let page!: HTMLElement, body!: HTMLElement;
  const fresh = () => {
    page = a4Sheet();
    page.dir = rtl ? "rtl" : "ltr";
    page.style.height = A4.H + "px";
    page.style.overflow = "hidden";
    page.style.left = "-10000px";
    body = document.createElement("div");
    page.appendChild(body);
    if (!pages.length)
      body.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #104f3b;padding-bottom:12px;margin-bottom:8px"><div><h1 style="margin:0;font-size:22px;color:#303245">' +
        esc(title) + '</h1><p style="margin:4px 0 0;color:#6b6f7d">' + esc(period) + '</p></div><img src="/v18/logo.png" style="height:36px"/></div>';
    pages.push(page);
    document.body.appendChild(page);
  };
  // Room left on the page: its height less the padding and the footer.
  const fits = () => body.offsetHeight <= A4.H - 96 - footerH;
  const table = (p: Part, cont: boolean) => {
    const h = document.createElement("h2");
    h.style.cssText = "font-size:15px;color:#104f3b;margin:18px 0 8px";
    h.textContent = p.heading + (cont ? " (" + tx("continued") + ")" : "");
    const t = document.createElement("table");
    t.style.cssText = "width:100%;border-collapse:collapse;font-size:11.5px;table-layout:auto";
    t.innerHTML = "<thead><tr>" + p.head.map((x) => '<th style="background:#f0f3e6;color:#303245;text-align:start;padding:8px;border-bottom:2px solid #d2dad0;font-weight:700">' + esc(x) + "</th>").join("") + "</tr></thead><tbody></tbody>";
    body.append(h, t);
    return { h, t, tb: t.tBodies[0] };
  };
  fresh();
  for (const p of parts) {
    let cur = table(p, false);
    // A heading with no room for its first rows starts the next page.
    if (!fits()) {
      cur.h.remove(); cur.t.remove(); fresh(); cur = table(p, false);
    }
    const rows = p.rows.length ? p.rows : [null];
    rows.forEach((r, k) => {
      const tr = document.createElement("tr");
      if (k % 2) tr.style.background = "#fcfaf8";
      tr.innerHTML = r
        ? r.map((v) => '<td dir="auto" style="' + td + '">' + esc(v ?? "—") + "</td>").join("")
        : '<td style="' + td + ';color:#888" colspan="' + p.head.length + '">—</td>';
      cur.tb.appendChild(tr);
      if (!fits() && cur.tb.rows.length > 1) {
        tr.remove();
        fresh();
        cur = table(p, true);
        cur.tb.appendChild(tr);
      }
    });
  }
  const stamp = new Date().toISOString().slice(0, 10);
  pages.forEach((pg, n) => {
    const f = document.createElement("div");
    f.style.cssText = "position:absolute;left:54px;right:54px;bottom:28px;display:flex;justify-content:space-between;border-top:1px solid #eee;padding-top:8px;color:#8a8f9c;font-size:11px";
    f.innerHTML = "<span>UMA Academy · " + esc(title) + " · " + stamp + "</span><span>" + (n + 1) + " / " + pages.length + "</span>";
    pg.style.position = "fixed";
    pg.appendChild(f);
    pg.remove();
  });
  saveBlob(await pdfFromPages(pages, title), name + ".pdf");
}

// Bars for a series: one value per label.
function Bars({ data, label }: { data: { label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="rep-bars" role="img" aria-label={label}>
      {data.map((d) => (
        <div key={d.label} className="rep-bar" title={d.label + ": " + d.value.toLocaleString("en-US")}>
          <span style={{ height: Math.max(2, (d.value / max) * 100) + "%" }} />
          <small>{d.label.slice(2)}</small>
        </div>
      ))}
    </div>
  );
}

export default function Reports({ initial = "overview" }: { initial?: ReportTab }) {
  const [tab, setTab] = useState<ReportTab>(initial);
  useEffect(() => setTab(initial), [initial]);
  const today = new Date();
  const [from, setFrom] = useState(iso(new Date(Date.now() - 29 * 864e5)));
  const [to, setTo] = useState(iso(today));
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [currency, setCurrency] = useState("");
  const load = async () => {
    setBusy(true);
    setErr("");
    try {
      setD(await api({ action: "reports", from, to }));
    } catch (e: any) {
      setErr(tx(e.message));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);
  const preset = (days: number | "year") => {
    const end = new Date();
    setTo(iso(end));
    setFrom(days === "year" ? end.getUTCFullYear() + "-01-01" : iso(new Date(Date.now() - (days - 1) * 864e5)));
  };
  const currencies = useMemo(() => [...new Set((d?.financial.monthly || []).flatMap((m) => Object.keys(m.money)).concat(Object.keys(d?.overview.revenue || {})))], [d]);
  const cur = currency || currencies[0] || "USD";
  const period = d ? tx("Period") + ": " + d.from + " → " + d.to : "";

  // Tables shared by the screen and the exports.
  const tables = useMemo(() => {
    if (!d) return null;
    return {
      learners: {
        head: [tx("Name"), tx("Country"), tx("Status"), tx("Courses"), tx("Attendance"), tx("Average mark"), tx("Last seen"), tx("Needs attention")],
        rows: d.learners.rows.map((r) => [r.name, r.country || "—", tx(r.active ? "Active" : "Not studying"), r.courses, dash(r.attendance, "%"), dash(r.score, "%"), r.lastSeen || "—", r.risk ? tx("Yes") : ""]),
      },
      teachers: {
        head: [tx("Teacher"), tx("Courses"), tx("Learners"), tx("Classes"), tx("Hours"), tx("Attendance"), tx("Average mark"), tx("Rating"), tx("Pay approved") + " (EGP)"],
        rows: d.teachers.map((t) => [t.name, t.courses, t.learners, t.classes, t.hours, dash(t.attendance, "%"), dash(t.score, "%"), dash(t.rating), t.pay]),
      },
      courses: {
        head: [tx("Course"), tx("Type"), tx("Teacher"), tx("Learners"), tx("New in period"), tx("Progress"), tx("Completed"), tx("Average mark"), tx("Rating"), tx("Income")],
        rows: d.courses.map((c) => [c.title, tx(c.type), c.teacher || "—", c.learners, c.newLearners, dash(c.progress, "%"), c.completed, dash(c.score, "%"), dash(c.rating), money(c.revenue)]),
      },
      money: {
        head: [tx("Source"), tx("Amount")],
        rows: [
          ...Object.entries(d.financial.bySource).map(([k, m]) => [tx(k), money(m)]),
          ...Object.entries(d.financial.byMethod).map(([k, m]) => [tx("Method") + ": " + tx(k), money(m)]),
          [tx("Refunds"), money(d.financial.refunds)],
          [tx("Waiting for confirmation"), money(d.financial.pending)],
          [tx("Teacher pay approved"), money(d.financial.teacherPay)],
        ],
      },
      countries: {
        head: [tx("Country"), tx("Learners"), tx("Income")],
        rows: [...new Set([...Object.keys(d.learners.countries), ...Object.keys(d.financial.byCountry)])].map((c) => [tx(c), d.learners.countries[c] || 0, money(d.financial.byCountry[c] || {})]),
      },
      monthly: {
        head: [tx("Month"), tx("Income"), tx("New learners")],
        rows: d.financial.monthly.map((m) => [m.month, money(m.money), m.joined]),
      },
    };
  }, [d]);

  const o = d?.overview;
  return (
    <div className="stack reports">
      <div className="rep-tabs" role="tablist">
        {tabs.map(([k, label, Icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            <Icon /> {tx(label)}
          </button>
        ))}
      </div>
      <section className="panel rep-period">
        <div className="row">
          {([[7, "7 days"], [30, "30 days"], [90, "90 days"], ["year", "This year"]] as const).map(([v, l]) => (
            <button key={l} type="button" className="chip" onClick={() => preset(v)}>
              {tx(l)}
            </button>
          ))}
        </div>
        <label>
          {tx("From")}
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          {tx("To")}
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
        <button type="button" onClick={load} disabled={busy} title={tx("Refresh")}>
          <RefreshCw /> {busy ? "…" : tx("Refresh")}
        </button>
      </section>
      {err && <p role="alert">{err}</p>}
      {!d || !tables ? (
        <p className="empty">{busy ? "…" : ""}</p>
      ) : tab === "overview" ? (
        <>
          <div className="rep-tiles">
            <div><small>{tx("Income in period")}</small><b dir="ltr">{money(o!.revenue)}</b></div>
            <div><small>{tx("Active learners")}</small><b>{o!.active} / {o!.learners}</b></div>
            <div><small>{tx("New learners")}</small><b>{o!.newLearners}</b></div>
            <div className={o!.atRisk ? "warn" : ""}><small>{tx("Need attention")}</small><b>{o!.atRisk}</b></div>
            <div><small>{tx("Classes held")}</small><b>{o!.classes}</b></div>
            <div><small>{tx("Attendance")}</small><b>{dash(o!.attendance, "%")}</b></div>
            <div><small>{tx("Quiz attempts")}</small><b>{o!.attempts}</b></div>
            <div><small>{tx("Average mark")}</small><b>{dash(o!.score, "%")}</b></div>
            <div><small>{tx("Published courses")}</small><b>{o!.courses}</b></div>
            <div><small>{tx("Teachers")}</small><b>{o!.teachers}</b></div>
            <div><small>{tx("Waiting for confirmation")}</small><b dir="ltr">{money(o!.pending)}</b></div>
            <div><small>{tx("Refunds")}</small><b dir="ltr">{money(o!.refunds)}</b></div>
          </div>
          <section className="panel stack">
            <div className="row between">
              <h2>{tx("Income by month")}</h2>
              {currencies.length > 1 && (
                <select value={cur} onChange={(e) => setCurrency(e.target.value)} aria-label={tx("Currency")}>
                  {currencies.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              )}
            </div>
            <Bars label={tx("Income by month") + " (" + cur + ")"} data={d.financial.monthly.map((m) => ({ label: m.month, value: m.money[cur] || 0 }))} />
            <h2>{tx("New learners by month")}</h2>
            <Bars label={tx("New learners by month")} data={d.financial.monthly.map((m) => ({ label: m.month, value: m.joined }))} />
          </section>
        </>
      ) : tab === "financial" ? (
        <>
          <Table title={tx("Income by source and method")} t={tables.money} name="financial" period={period} />
          <Table title={tx("By country")} t={tables.countries} name="countries" period={period} />
          <Table title={tx("Month by month")} t={tables.monthly} name="monthly" period={period} />
        </>
      ) : tab === "learners" ? (
        <>
          <p className="notice soft">
            <AlertTriangle /> {tx("Needs attention: studying now, and attending under 60%, averaging under 50%, or not seen for two weeks.")}
          </p>
          <Table title={tx("Learners")} t={tables.learners} name="learners" period={period} />
          <Table title={tx("By country")} t={tables.countries} name="countries" period={period} />
        </>
      ) : tab === "teachers" ? (
        <Table title={tx("Teachers")} t={tables.teachers} name="teachers" period={period} />
      ) : tab === "courses" ? (
        <Table title={tx("Courses")} t={tables.courses} name="courses" period={period} />
      ) : (
        <section className="panel stack">
          <h2>{tx("Export centre")}</h2>
          <p>{period}</p>
          <div className="rep-exports">
            {(
              [
                ["Full report", "full", [["Income by source and method", tables.money], ["Month by month", tables.monthly], ["By country", tables.countries], ["Learners", tables.learners], ["Teachers", tables.teachers], ["Courses", tables.courses]]],
                ["Financial reports", "financial", [["Income by source and method", tables.money], ["Month by month", tables.monthly], ["By country", tables.countries]]],
                ["Student reports", "learners", [["Learners", tables.learners]]],
                ["Teacher reports", "teachers", [["Teachers", tables.teachers]]],
                ["Course analytics", "courses", [["Courses", tables.courses]]],
              ] as [string, string, [string, { head: string[]; rows: any[][] }][]][]
            ).map(([label, name, parts]) => (
              <div key={name} className="rep-export">
                <b>{tx(label)}</b>
                <div className="row">
                  <button type="button" onClick={() => pdf("report-" + name + "-" + d.from + "-" + d.to, tx(label), period, parts.map(([h, t]) => ({ heading: tx(h), ...t })))}>
                    <FileDown /> PDF
                  </button>
                  {parts.length === 1 && (
                    <button type="button" onClick={() => csv("report-" + name + "-" + d.from + "-" + d.to, parts[0][1].head, parts[0][1].rows)}>
                      <FileSpreadsheet /> CSV
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <h2>{tx("A full report per teacher")}</h2>
          <div className="rep-exports">
            {d.teachers.map((t, i) => (
              <div key={t.id} className="rep-export">
                <b dir="auto">{t.name}</b>
                <button
                  type="button"
                  onClick={() =>
                    pdf("teacher-" + t.name.replace(/\s+/g, "-") + "-" + d.from + "-" + d.to, tx("Teacher report") + " · " + t.name, period, [
                      { heading: tx("Summary"), head: tables.teachers.head, rows: [tables.teachers.rows[i]] },
                      {
                        heading: tx("Courses"),
                        head: tables.courses.head,
                        rows: d.courses.map((c, k) => [c, tables.courses.rows[k]] as const).filter(([c]) => c.teacher === t.name).map(([, r]) => r),
                      },
                    ])
                  }
                >
                  <FileDown /> PDF
                </button>
              </div>
            ))}
            {!d.teachers.length && <p className="empty">{tx("No teachers yet")}</p>}
          </div>
          <small>{tx("Scheduled reports by email will come with the email service.")}</small>
        </section>
      )}
    </div>
  );
}

function Table({ title, t, name, period }: { title: string; t: { head: string[]; rows: (string | number | null)[][] }; name: string; period: string }) {
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>
          {title} <small>({t.rows.length})</small>
        </h2>
        <div className="row">
          <button type="button" onClick={() => csv("report-" + name, t.head, t.rows)}>
            <FileSpreadsheet /> CSV
          </button>
          <button type="button" onClick={() => pdf("report-" + name, title, period, [{ heading: title, ...t }])}>
            <FileDown /> PDF
          </button>
        </div>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {t.head.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i}>
                {r.map((v, k) => (
                  <td key={k} dir="auto">
                    {v ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
            {!t.rows.length && (
              <tr>
                <td colSpan={t.head.length} className="empty">
                  {tx("Nothing in this period")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
