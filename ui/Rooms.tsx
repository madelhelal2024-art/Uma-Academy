"use client";
// Classrooms: the number a class is held in, wherever a class is shown, and
// the administration's list of classrooms with each one's day.
import { useState } from "react";
import { ChevronLeft, ChevronRight, DoorOpen, Pencil, Plus, Users, X } from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { roomLabel, type Row } from "../lib/domain";
import { classLink } from "./links";

type Person = { id: string; name: string; role: string };
type Send = (p: any) => Promise<boolean>;

export const roomOf = (rows: Row[], id?: string) =>
  id ? rows.find((r) => r.kind === "room" && r.id === id) : undefined;
export const openRooms = (rows: Row[]) =>
  rows
    .filter((r) => r.kind === "room" && r.status === "Active")
    .sort((a, b) =>
      (a.branch || "").localeCompare(b.branch || "") || a.title.localeCompare(b.title, undefined, { numeric: true }),
    );
// "Classroom 12 · Main branch", for messages and lists.
export const roomText = (rows: Row[], id?: string) => {
  const r = roomOf(rows, id);
  return r ? tx("Classroom") + " " + roomLabel(r) : "";
};
export function RoomTag({ rows, id }: { rows: Row[]; id?: string }) {
  const text = roomText(rows, id);
  return (
    <span className={"room-tag" + (text ? "" : " missing")}>
      <DoorOpen aria-hidden /> <span dir="auto">{text || tx("No classroom yet")}</span>
    </span>
  );
}
export function RoomSelect({
  rows,
  value,
  onChange,
  name,
  required,
}: {
  rows: Row[];
  value?: string;
  onChange?: (id: string) => void;
  name?: string;
  required?: boolean;
}) {
  const list = openRooms(rows);
  return (
    <select
      name={name}
      required={required}
      {...(onChange ? { value: value || "", onChange: (e: any) => onChange(e.target.value) } : { defaultValue: value || "" })}
    >
      <option value="">{list.length ? tx("Choose a classroom") : tx("No classrooms added yet")}</option>
      {list.map((r) => (
        <option key={r.id} value={r.id}>
          {tx("Classroom")} {roomLabel(r)} ({r.capacity} {tx("seats")})
        </option>
      ))}
    </select>
  );
}
// One classroom for all of a course's upcoming classes.
export function RoomForm({ rows, course, current, busy, disabled, send }: { rows: Row[]; course: string; current?: string; busy: boolean; disabled?: boolean; send: Send }) {
  const [picked, pick] = useState<string>();
  const value = picked ?? current ?? "";
  return (
    <form
      className="row sc-linkform"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await send({ action: "courseRoom", course, room: value })) pick(undefined);
      }}
    >
      <label>
        {tx("Classroom for all upcoming classes")}
        <RoomSelect rows={rows} value={value} onChange={pick} required />
      </label>
      <button className="primary" disabled={busy || disabled || !value || value === current}>
        {tx("Save for all classes")}
      </button>
    </form>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
export const dayOf = (d: Date) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
export const hour = (v?: string) =>
  v ? new Date(v).toLocaleTimeString(activeLocale(), { hour: "numeric", minute: "2-digit" }) : "";
// The day a board shows, a day back and forward.
// The open groups, each with the classroom of its next class and its seats.
export const groupsOf = (rows: Row[]) =>
  rows
    .filter((r) => r.kind === "course" && r.status === "Published" && !r.archived)
    .map((c) => {
      const next = rows
        .filter((s) => s.kind === "session" && s.course === c.id && s.status === "Scheduled" && Date.parse(s.end!) > Date.now())
        .sort((a, b) => a.start!.localeCompare(b.start!))[0];
      const room = roomOf(rows, next?.room);
      const taken = new Set(rows.filter((r) => r.kind === "enrollment" && r.course === c.id && r.status === "Active").map((r) => r.student)).size;
      return { c, room, taken, full: !!room?.capacity && taken >= room.capacity };
    });
export function DayPicker({ day, set }: { day: string; set: (d: string) => void }) {
  const move = (n: number) => {
    const d = new Date(day + "T12:00:00");
    d.setDate(d.getDate() + n);
    set(dayOf(d));
  };
  return (
    <div className="row day-picker">
      <button type="button" className="icon" aria-label={tx("Previous day")} onClick={() => move(-1)}>
        <ChevronRight className="rtl-only" />
        <ChevronLeft className="ltr-only" />
      </button>
      <input type="date" aria-label={tx("Day")} value={day} onChange={(e) => e.target.value && set(e.target.value)} />
      <button type="button" className="icon" aria-label={tx("Next day")} onClick={() => move(1)}>
        <ChevronLeft className="rtl-only" />
        <ChevronRight className="ltr-only" />
      </button>
      <button type="button" onClick={() => set(dayOf(new Date()))}>{tx("Today")}</button>
    </div>
  );
}

const blank = { id: "", title: "", branch: "", capacity: "20", body: "", status: "Active" };
export default function Rooms({ rows, users, busy, send }: { rows: Row[]; users: Person[]; busy: boolean; send?: Send }) {
  const [form, edit] = useState<typeof blank | null>(null);
  const [day, setDay] = useState(() => dayOf(new Date()));
  const rooms = rows
    .filter((r) => r.kind === "room")
    .sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }));
  const classes = rows
    .filter((r) => r.kind === "session" && r.status !== "Cancelled" && !r.archived && dayOf(new Date(r.start!)) === day)
    .sort((a, b) => a.start!.localeCompare(b.start!));
  const course = (id?: string) => rows.find((r) => r.kind === "course" && r.id === id)?.title || "";
  const teacher = (id?: string) => users.find((u) => u.id === id)?.name || tx("No teacher assigned");
  const learners = (id?: string) =>
    rows.filter((r) => r.kind === "enrollment" && r.course === id && r.status === "Active").length;
  const put = (x: Partial<typeof blank>) => edit({ ...form!, ...x });
  const slots = (list: Row[]) =>
    !list.length ? (
      <p className="muted">{tx("Free all day")}</p>
    ) : (
      <ul className="room-day">
        {list.map((s) => (
          <li key={s.id}>
            <a href={classLink(s.id)} target="_blank" rel="noreferrer">
              <b>
                {hour(s.start)} – {hour(s.end)}
              </b>
              <span dir="auto">{teacher(s.teacher)}</span>
              <small dir="auto">
                {course(s.course)} · {learners(s.course)} {tx("learners")}
              </small>
            </a>
          </li>
        ))}
      </ul>
    );
  const homeless = classes.filter((s) => !s.room);
  return (
    <div className="stack rooms-page">
      <div className="panel row between">
        <DayPicker day={day} set={setDay} />
        {send && (
          <button className="primary" onClick={() => edit(blank)}>
            <Plus /> {tx("Add a classroom")}
          </button>
        )}
      </div>
      {form && send && (
        <form
          className="panel stack room-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send({ action: "saveRoom", ...form, id: form.id || undefined, capacity: Number(form.capacity) })) edit(null);
          }}
        >
          <div className="row between">
            <h2>{tx(form.id ? "Edit the classroom" : "Add a classroom")}</h2>
            <button type="button" className="icon" aria-label={tx("Close")} onClick={() => edit(null)}>
              <X />
            </button>
          </div>
          <div className="columns">
            <label>
              {tx("Classroom number")}
              <input required dir="auto" maxLength={80} placeholder="12" value={form.title} onChange={(e) => put({ title: e.target.value })} />
            </label>
            <label>
              {tx("Seats")}
              <input required type="number" min={1} max={1000} value={form.capacity} onChange={(e) => put({ capacity: e.target.value })} />
            </label>
            <label>
              {tx("Branch or floor")} {tx("(optional)")}
              <input dir="auto" maxLength={80} value={form.branch} onChange={(e) => put({ branch: e.target.value })} />
            </label>
            <label>
              {tx("Status")}
              <select value={form.status} onChange={(e) => put({ status: e.target.value })}>
                <option value="Active">{tx("Open for classes")}</option>
                <option value="Closed">{tx("Closed")}</option>
              </select>
            </label>
          </div>
          <div className="row">
            <button className="primary" disabled={busy}>{tx("Save")}</button>
          </div>
        </form>
      )}
      {!!homeless.length && (
        <section className="panel stack room-card missing">
          <h2>
            {tx("Classes without a classroom")} ({homeless.length})
          </h2>
          {slots(homeless)}
        </section>
      )}
      {!rooms.length ? (
        <div className="panel empty-state">
          <DoorOpen />
          <p>{tx("Add the classrooms with their numbers, then give each group its classroom.")}</p>
        </div>
      ) : (
        <div className="room-grid">
          {rooms.map((r) => (
            <section key={r.id} className={"panel stack room-card" + (r.status === "Closed" ? " closed" : "")}>
              <div className="row between">
                <h2 className="room-no" dir="auto">
                  <DoorOpen aria-hidden /> {tx("Classroom")} {r.title}
                </h2>
                {send && <button
                  className="icon"
                  aria-label={tx("Edit the classroom") + " " + r.title}
                  onClick={() =>
                    edit({ id: r.id, title: r.title, branch: r.branch || "", capacity: String(r.capacity), body: r.body || "", status: r.status })
                  }
                >
                  <Pencil />
                </button>}
              </div>
              <div className="row">
                <span className="tag">
                  <Users /> {r.capacity} {tx("seats")}
                </span>
                {r.branch && <span className="tag" dir="auto">{r.branch}</span>}
                {r.status === "Closed" && <span className="tag off">{tx("Closed")}</span>}
              </div>
              {slots(classes.filter((s) => s.room === r.id))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
