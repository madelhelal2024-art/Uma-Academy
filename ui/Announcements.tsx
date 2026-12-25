"use client";
// Announcements: administrators write to the whole academy or a group of
// people (students, teachers, parents), teachers to their courses. The text
// is formatted, with pictures and an optional video; pinned ones come first.
import { useMemo, useState } from "react";
import { Megaphone, Pin, Pencil, Trash2, X } from "lucide-react";
import RichText, { RichView } from "./RichText";
import { tx } from "./i18n";
import { embedUrl } from "../lib/embed";
import type { Row } from "../lib/domain";

type Person = { id: string; name: string; role: string };
type Props = { rows: Row[]; users: Person[]; me: Person; busy: boolean; send: (p: any) => Promise<boolean> };
const AUDIENCES = ["course", "all", "students", "teachers", "parents"] as const;
const audienceLabel: Record<string, string> = {
  all: "The whole academy",
  students: "All learners",
  teachers: "All teachers",
  parents: "All parents",
};
const when = (v?: string) => (v ? new Date(v).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "");

export function VideoView({ src }: { src?: string }) {
  if (!src) return null;
  const e = embedUrl(src);
  if (e)
    return (
      <div className="ann-video">
        <iframe src={e} title={tx("Video")} loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      </div>
    );
  return /^\/api\/files\//.test(src) ? <video className="ann-video-file" src={src} controls preload="metadata" /> : null;
}

export default function Announcements({ rows, users, me, busy, send }: Props) {
  const staff = me.role === "admin" || me.role === "teacher";
  const admin = me.role === "admin";
  const courses = rows.filter((r) => r.kind === "course");
  const list = useMemo(
    () =>
      rows
        .filter((r) => r.kind === "announcement")
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.created.localeCompare(a.created)),
    [rows],
  );
  const blank = { id: "", title: "", body: "", audience: admin ? "all" : "course", course: courses[0]?.id || "", video: "", pinned: false };
  const [draft, setDraft] = useState<typeof blank | null>(null);
  const [filter, setFilter] = useState("");
  const shown = list.filter((r) => !filter || (filter === "academy" ? !r.course : r.course === filter));
  const save = async () => {
    if (!draft) return;
    const ok = await send({
      action: "announce",
      id: draft.id || undefined,
      title: draft.title,
      body: draft.body,
      audience: draft.audience,
      course: draft.audience === "course" ? draft.course : undefined,
      video: draft.video,
      pinned: draft.pinned,
    });
    if (ok) setDraft(null);
  };
  const who = (id?: string) => users.find((x) => x.id === id)?.name || "";
  return (
    <section className="ann">
      <div className="ann-bar">
        <label>
          {tx("Show")}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">{tx("All announcements")}</option>
            <option value="academy">{tx("Academy-wide")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
        {staff && !draft && (
          <button type="button" className="btn" onClick={() => setDraft(blank)}>
            <Megaphone /> {tx("New announcement")}
          </button>
        )}
      </div>

      {draft && (
        <form
          className="panel ann-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <header>
            <h2>{draft.id ? tx("Edit announcement") : tx("New announcement")}</h2>
            <button type="button" className="icon" aria-label={tx("Close")} onClick={() => setDraft(null)}>
              <X />
            </button>
          </header>
          <div className="ann-grid">
            <label>
              {tx("Send to")}
              <select value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value })}>
                {AUDIENCES.filter((a) => admin || a === "course").map((a) => (
                  <option key={a} value={a}>
                    {a === "course" ? tx("One course") : tx(audienceLabel[a])}
                  </option>
                ))}
              </select>
            </label>
            {draft.audience === "course" && (
              <label>
                {tx("Course")}
                <select value={draft.course} onChange={(e) => setDraft({ ...draft, course: e.target.value })} required>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label>
            {tx("Title")}
            <input name="title" required maxLength={140} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <RichText label={tx("Announcement")} value={draft.body} onChange={(v) => setDraft({ ...draft, body: v })} rows={8} />
          <label>
            {tx("Video (optional)")}
            <input dir="ltr" placeholder="https://www.youtube.com/watch?v=…" value={draft.video} onChange={(e) => setDraft({ ...draft, video: e.target.value.trim() })} />
          </label>
          {draft.video && !embedUrl(draft.video) && !/^\/api\/files\//.test(draft.video) && (
            <p className="muted">{tx("Use a YouTube or Vimeo link, or an uploaded video")}</p>
          )}
          <label className="check">
            <input type="checkbox" checked={draft.pinned} onChange={(e) => setDraft({ ...draft, pinned: e.target.checked })} />
            {tx("Pin to the top")}
          </label>
          <div className="actions">
            <button className="btn" disabled={busy}>
              {draft.id ? tx("Save") : tx("Publish")}
            </button>
            <button type="button" className="btn secondary" onClick={() => setDraft(null)}>
              {tx("Cancel")}
            </button>
          </div>
        </form>
      )}

      {!shown.length ? (
        <div className="panel empty">
          <Megaphone />
          <p>{tx("No announcements yet")}</p>
        </div>
      ) : (
        <div className="ann-list">
          {shown.map((r) => {
            const mine = admin || r.author === me.id;
            const course = courses.find((c) => c.id === r.course);
            const html = /<[a-z][\s\S]*>/i.test(r.body || "");
            return (
              <article key={r.id} className={"panel ann-card" + (r.pinned ? " pinned" : "")}>
                <header>
                  <div>
                    <h2 dir="auto">
                      {r.pinned && <Pin className="ann-pin" aria-label={tx("Pinned")} />} {r.title}
                    </h2>
                    <small>
                      {[who(r.author), course ? course.title : r.audience ? tx(audienceLabel[r.audience] || r.audience) : "", when(r.created)]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  {staff && mine && (
                    <span className="ann-tools">
                      <button
                        type="button"
                        className="icon"
                        aria-label={tx("Edit")}
                        title={tx("Edit")}
                        onClick={() =>
                          setDraft({
                            id: r.id,
                            title: r.title,
                            body: r.body || "",
                            audience: r.course ? "course" : r.audience || "all",
                            course: r.course || courses[0]?.id || "",
                            video: r.video || "",
                            pinned: !!r.pinned,
                          })
                        }
                      >
                        <Pencil />
                      </button>
                      <button
                        type="button"
                        className="icon"
                        aria-label={tx("Delete")}
                        title={tx("Delete")}
                        onClick={() => confirm(tx("Delete this announcement?")) && send({ action: "unannounce", id: r.id })}
                      >
                        <Trash2 />
                      </button>
                    </span>
                  )}
                </header>
                {html ? <RichView html={r.body} /> : <RichView text={r.body} />}
                <VideoView src={r.video} />
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
