"use client";
import { activeLocale, tx } from "./i18n";
import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Download,
} from "lucide-react";
import type { Row } from "../lib/domain";
function dayKey(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function offset(d: Date, count: number) {
  const result = new Date(d);
  result.setDate(result.getDate() + count);
  return result;
}
function calendarExport(items: Row[], place: (r: Row) => string) {
  const stamp = (s: string) =>
    new Date(s).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//UMA Academy//Class schedule//EN",
    "CALSCALE:GREGORIAN",
  ];
  const escape = (s: string) =>
    s
      .replaceAll("\\", "\\\\")
      .replace(/\r\n|\r|\n/g, "\\n")
      .replace(/[;,]/g, "\\$&");
  for (const r of items) {
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + r.id + "@academy.local",
      "DTSTAMP:" + stamp(r.updated),
      "DTSTART:" + stamp(r.start!),
      "DTEND:" + stamp(r.end!),
      "SUMMARY:" + escape(r.title),
      ...(place(r) ? ["LOCATION:" + escape(place(r))] : []),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:UMA class",
      "TRIGGER:-PT15M",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const folded = lines.map((line) => {
    let len = 0,
      str = "";
    for (const c of line) {
      const bytes = new TextEncoder().encode(c).length;
      if (len + bytes > 74) {
        str += "\r\n ";
        len = 1;
      }
      str += c;
      len += bytes;
    }
    return str;
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([folded.join("\r\n") + "\r\n"], {
      type: "text/calendar;charset=utf-8",
    }),
  );
  a.download = "Academy-classes.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export default function Calendar({
  sessions,
  place,
  show,
  children,
}: {
  sessions: Row[];
  place: (r: Row) => string;
  show: (r: Row) => void;
  children: React.ReactNode;
}) {
  const [mode, choose] = useState("List"),
    [cursor, select] = useState(() => new Date());
  const day = mode === "Day";
  const week = mode === "Week",
    month = mode === "Month";
  const first = month
    ? new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12)
    : cursor;
  const start = offset(first, -((first.getDay() + 6) % 7));
  const length = week
    ? 7
    : Math.ceil(
        (((first.getDay() + 6) % 7) +
          new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()) /
          7,
      ) * 7;
  const days = day
    ? [cursor]
    : Array.from({ length }, (_, i) => offset(start, i));
  const on = (day: Date) =>
    sessions.filter((r) => dayKey(new Date(r.start!)) === dayKey(day));
  const title = day
    ? cursor.toDateString()
    : month
      ? first.toLocaleDateString(activeLocale(), {
          month: "long",
          year: "numeric",
        })
      : [start, days[6]]
          .map((d) =>
            d.toLocaleDateString(activeLocale(), {
              day: "numeric",
              month: "short",
              year: "numeric",
            }),
          )
          .join(" – ");
  const step = (n: number) =>
    select(
      day
        ? offset(cursor, n)
        : week
          ? offset(cursor, n * 7)
          : new Date(first.getFullYear(), first.getMonth() + n, 1, 12),
    );
  const filtered = sessions.filter(
    (r) =>
      r.status === "Scheduled" &&
      (mode === "List" ||
        (day || week
          ? days.some((d) => dayKey(d) === dayKey(new Date(r.start!)))
          : dayKey(cursor).slice(0, 7) ===
            dayKey(new Date(r.start!)).slice(0, 7))),
  );
  const time = (r: Row) =>
    new Date(r.start!).toLocaleTimeString(activeLocale(), {
      hour: "2-digit",
      minute: "2-digit",
    });
  return (
    <div className="stack calendar">
      <div className="row between">
        <div className="row tight">
          {["List", "Day", "Week", "Month"].map((x) => (
            <button
              key={x}
              aria-pressed={mode === x}
              className={mode === x ? "selected" : ""}
              onClick={() => choose(x)}
            >
              {tx(x)}
            </button>
          ))}
        </div>
        <button
          disabled={!filtered.length}
          onClick={() => calendarExport(filtered, place)}
        >
          <Download />
          {tx("Export schedule")}
        </button>
      </div>
      <small>
        {Intl.DateTimeFormat().resolvedOptions().timeZone}{" "}
        {tx("· Calendar export includes scheduled classes in this view.")}
      </small>
      {mode === "List" ? (
        children
      ) : (
        <>
          <div className="row between">
            <h2>{title}</h2>
            <div className="row tight">
              <button
                aria-label={tx("Previous period")}
                onClick={() => step(-1)}
              >
                <ChevronLeft />
              </button>
              <button onClick={() => select(new Date())}>{tx("Today")}</button>
              <button aria-label={tx("Next period")} onClick={() => step(1)}>
                <ChevronRight />
              </button>
            </div>
          </div>
          <div
            className="cal-grid"
            hidden={day}
            style={day ? { display: "none" } : undefined}
          >
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <small key={d}>{d}</small>
            ))}
            {days.map((d) => {
              const hits = on(d),
                key = dayKey(d);
              return (
                <button
                  key={key}
                  aria-pressed={key === dayKey(cursor)}
                  aria-label={key + " · " + hits.length + " classes"}
                  className={
                    (dayKey(cursor) === key ? "selected " : "") +
                    (key === dayKey(new Date()) ? "today " : "") +
                    (month && d.getMonth() !== cursor.getMonth()
                      ? "outside "
                      : "")
                  }
                  onClick={() => select(d)}
                >
                  <span>{d.getDate()}</span>
                  {hits.length > 0 && (
                    <>
                      <i>{hits.length}</i>
                      <small>
                        {time(hits[0])} · {hits[0].title}
                      </small>
                    </>
                  )}
                </button>
              );
            })}
          </div>
          <div className="dayClasses">
            <h3>
              <CalendarDays />{" "}
              {cursor.toLocaleDateString(activeLocale(), {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </h3>
            {on(cursor).length ? (
              on(cursor).map((r) => (
                <button className="entry" key={r.id} onClick={() => show(r)}>
                  <strong>{time(r)}</strong>
                  <span>{r.title}</span>
                  <small>{place(r) || tx(r.status)}</small>
                </button>
              ))
            ) : (
              <p>{tx("No classes on this date")}</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
