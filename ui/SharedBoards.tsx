"use client";
// The learner's boards: pages of the lesson board their teachers sent them,
// newest first. A picture opens full size and can be saved.
import { useState } from "react";
import { tx } from "./i18n";

type Row = { id: string; kind: string; title: string; file?: string; teacher?: string; author?: string; created: string; body?: string; course?: string };
type Person = { id: string; name: string };

export default function SharedBoards({ rows, users }: { rows: Row[]; users: Person[] }) {
  const list = rows.filter((r) => r.kind === "boardshare" && r.file).sort((a, b) => b.created.localeCompare(a.created));
  const [open, setOpen] = useState<Row | null>(null);
  const who = (id?: string) => users.find((u) => u.id === id)?.name || "";
  const course = (id?: string) => rows.find((r) => r.kind === "course" && r.id === id)?.title || "";
  const when = (iso: string) =>
    new Date(iso).toLocaleString(document.documentElement.lang === "ar" ? "ar-EG" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
  if (!list.length)
    return (
      <section className="panel shared-boards">
        <p className="muted">{tx("Your teachers have not sent you a board yet. Pages they send appear here.")}</p>
      </section>
    );
  return (
    <section className="shared-boards">
      <div className="sb-grid">
        {list.map((r) => (
          <button key={r.id} type="button" className="sb-card" onClick={() => setOpen(r)}>
            <img src={"/api/files/" + r.file} alt="" loading="lazy" />
            <b>{r.title}</b>
            <small>
              {[who(r.teacher || r.author), course(r.course), when(r.created)].filter(Boolean).join(" · ")}
            </small>
          </button>
        ))}
      </div>
      {open && (
        <div className="sb-view" role="dialog" aria-modal="true" aria-label={open.title} onClick={() => setOpen(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={"/api/files/" + open.file} alt={open.title} />
            <figcaption>
              <b>{open.title}</b>
              <span>
                <a className="btn" href={"/api/files/" + open.file} download={"board-" + open.id + ".jpg"}>
                  {tx("Download")}
                </a>
                <button type="button" onClick={() => setOpen(null)}>
                  {tx("Close")}
                </button>
              </span>
            </figcaption>
          </figure>
        </div>
      )}
    </section>
  );
}
