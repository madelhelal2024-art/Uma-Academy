"use client";
// The small parts the office's and the accountant's pages share: a table,
// a form, figures and a search box.
import { useState } from "react";
import { X } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { saveBlob } from "./payslip";

export type Person = { id: string; name: string; role: string; email?: string; enabled?: boolean };
export type Send = (p: any) => Promise<boolean>;
export const dayText = (v?: string) =>
  v ? new Date(v.length === 10 ? v + "T12:00:00Z" : v).toLocaleDateString(activeLocale(), { timeZone: "Africa/Cairo", day: "numeric", month: "short", year: "numeric" }) : "—";
export const nameIn = (users: Person[], id?: string) => users.find((u) => u.id === id)?.name || "—";
export const byName = (a: Person, b: Person) => a.name.localeCompare(b.name);

export function Tiles({ items }: { items: [string, React.ReactNode][] }) {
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
export function Table({ head, rows, empty }: { head: string[]; rows: { key: string; cells: React.ReactNode[] }[]; empty: string }) {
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
export type Field = {
  k: string;
  label: string;
  type?: "text" | "number" | "date" | "month" | "time" | "week" | "select" | "area";
  options?: [string, string][];
  optional?: boolean;
  min?: number | string;
  max?: number | string;
  step?: string;
  hint?: string;
  // Asked only when the answers so far call for it.
  show?: (v: Record<string, any>) => boolean;
};
// One form for every record here: its fields, then save or cancel.
export function Form({ title, fields, init = {}, busy, save, cancel, label = "Save" }: {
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
        {fields.filter((f) => !f.show || f.show(v)).map((f) => {
          const common = {
            required: !f.optional,
            value: String(v[f.k] ?? ""),
            onChange: (e: { target: { value: string } }) => set({ ...v, [f.k]: e.target.value }),
          };
          if (f.type === "week") {
            const on: number[] = Array.isArray(v[f.k]) ? v[f.k] : [];
            return (
              <fieldset key={f.k} className="row week-days">
                <legend>{tx(f.label)}</legend>
                {[6, 0, 1, 2, 3, 4, 5].map((d) => (
                  <label className="check" key={d}>
                    <input type="checkbox" checked={on.includes(d)} onChange={(e) => set({ ...v, [f.k]: e.target.checked ? [...on, d] : on.filter((x) => x !== d) })} />{" "}
                    {new Date(Date.UTC(2026, 0, 4 + d, 12)).toLocaleDateString(activeLocale(), { weekday: "long", timeZone: "UTC" })}
                  </label>
                ))}
              </fieldset>
            );
          }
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
export const words = (list: readonly string[]): [string, string][] => list.map((x) => [x, tx(x)]);
export function Search({ value, set, label }: { value: string; set: (v: string) => void; label: string }) {
  return <input type="search" className="account-search" dir="auto" aria-label={tx(label)} placeholder={tx(label)} value={value} onChange={(e) => set(e.target.value)} />;
}
// A file Excel opens with Arabic intact. A cell never starts a formula.
export function toExcel(name: string, head: string[], rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    const t = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? "'" + v : String(v);
    return '"' + t.replace(/"/g, '""') + '"';
  };
  const text = [head.map((h) => tx(h)), ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  saveBlob(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }), name + ".csv");
}
