"use client";
// Results of the exercises inside the books' lessons, and the lessons
// completed: the learner's own, or a teacher's learners'.
import { BookOpenCheck } from "lucide-react";
import type { Row } from "../lib/domain";
import { tx } from "./i18n";

type Person = { id: string; name: string; role: string };

export default function ReadingResults({ rows, users, staff, child }: { rows: Row[]; users: Person[]; staff?: boolean; child?: string }) {
  const scores = rows.filter((r) => r.kind === "readscore" && (!child || r.student === child)).sort((a, b) => b.updated.localeCompare(a.updated));
  const done = rows.filter((r) => r.kind === "readmark" && (!child || r.student === child));
  if (!scores.length && !done.length) return null;
  const name = (id?: string) => users.find((u) => u.id === id)?.name || "—";
  const kind = (part?: string) => tx(/^quiz/.test(part || "") ? "Quiz" : /^cls/.test(part || "") ? "Classification" : "Fill in the blanks");
  const avg = scores.length ? Math.round(scores.reduce((v, r) => v + (r.score || 0), 0) / scores.length) : null;
  return (
    <section className="panel stack reading-results">
      <h2 className="row">
        <BookOpenCheck /> {tx("Books: lessons and exercises")}
      </h2>
      <p className="muted">
        {done.length} {tx("lessons completed")} · {scores.length} {tx("exercises")} {avg != null && <> · {tx("Average")} <b>{avg}%</b></>}
      </p>
      {scores.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {staff && <th>{tx("Student")}</th>}
                <th>{tx("Lesson")}</th>
                <th>{tx("Exercise")}</th>
                <th>{tx("Mark")}</th>
                <th>{tx("Date")}</th>
              </tr>
            </thead>
            <tbody>
              {scores.slice(0, 50).map((r) => (
                <tr key={r.id}>
                  {staff && <td>{name(r.student)}</td>}
                  <td dir="auto">{r.title}</td>
                  <td>{kind(r.part)}</td>
                  <td>
                    <b>
                      {r.got} / {r.of}
                    </b>{" "}
                    <small>({r.score}%)</small>
                  </td>
                  <td>{new Date(r.updated).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
