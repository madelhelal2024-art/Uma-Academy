"use client";
// A lesson's exam taken in the study page, as on the original site: a start
// card (questions, time, pass mark, attempts left, instructions), then one
// question at a time, then the result. Grading stays on the server.
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  HelpCircle,
  PlayCircle,
  RotateCcw,
  Send as SendIcon,
  Target,
  XCircle,
} from "lucide-react";
import type { Row } from "../lib/domain";
import { tx } from "./i18n";
import { QuizResponse, readAnswers } from "./Quiz";
import { Celebrate, Points, ScoreRing } from "./LearnerMotion";
import { points } from "../lib/points";

type Send = (p?: any) => Promise<boolean>;

export function ExamRunner({
  quiz: q,
  rows,
  me,
  send,
  busy,
  close,
}: {
  quiz: Row;
  rows: Row[];
  me: string;
  send: Send;
  busy: boolean;
  close: () => void;
}) {
  const mine = rows
    .filter((x) => x.kind === "submission" && x.ref === q.id && x.student === me)
    .sort((a, b) => b.created.localeCompare(a.created));
  const limit = q.maxAttempts ?? 1;
  const left = limit === 0 ? Infinity : Math.max(0, limit - mine.length);
  const attempt = rows.find(
    (x) => x.kind === "attempt" && x.ref === q.id && x.student === me && x.status !== "Finished",
  );
  const [stage, setStage] = useState<"intro" | "run" | "done">(attempt && q.minutes ? "run" : "intro");
  const [answered, setAnswered] = useState(0);
  const [error, setError] = useState("");
  const [now, tick] = useState(() => Date.now());
  const form = useRef<HTMLFormElement>(null);
  const total = q.questions?.length || 0;
  const ends = attempt?.start && q.minutes ? Date.parse(attempt.start) + q.minutes * 60000 : 0;
  const remaining = ends ? Math.max(0, ends - now) : 0;

  useEffect(() => {
    if (stage !== "run" || !ends) return;
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [stage, ends]);
  // Time is up: what is answered is handed in.
  useEffect(() => {
    if (stage === "run" && ends && remaining <= 0 && form.current) {
      form.current.noValidate = true;
      form.current.requestSubmit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining <= 0, stage]);

  const count = () => {
    if (!form.current || !q.questions) return;
    const a = readAnswers(q.questions, new FormData(form.current));
    setAnswered(
      a.filter((v: any) =>
        Array.isArray(v) ? v.some((x) => (typeof x === "number" ? x >= 0 : !!String(x).trim())) : typeof v === "number" ? v >= 0 : !!String(v).trim(),
      ).length,
    );
  };

  async function start() {
    setError("");
    if (q.minutes && !attempt) {
      const ok = await send({ action: "startQuiz", id: q.id });
      if (!ok) return;
    }
    setAnswered(0);
    setStage("run");
  }

  const last = mine[0];
  const passed = last && q.pass != null && last.score != null ? last.score >= q.pass : undefined;

  if (stage === "done" && last)
    return (
      <section className="exam-card exam-result">
        {last.score != null ? (
          <ScoreRing score={last.score} passed={passed} />
        ) : (
          <span className="exam-badge pass">
            <CheckCircle2 />
          </span>
        )}
        {passed && <Celebrate />}
        <h2 dir="auto">{q.title}</h2>
        {last.score == null && (
          <p className="muted">{tx("Your answers were sent. Written answers are reviewed by your teacher.")}</p>
        )}
        {passed != null && <p className={"exam-verdict " + (passed ? "pass" : "fail")}>{passed ? <CheckCircle2 /> : <XCircle />} {tx(passed ? "Passed" : "Not passed")}</p>}
        {last.level && <p className="muted" dir="auto">{last.level}</p>}
        {last.score != null && <Points value={points(rows, me)} from={points(rows.filter((r) => r.id !== last.id), me)} />}
        <div className="row exam-actions">
          <button type="button" onClick={close}>
            <ArrowLeft /> {tx("Back to the lesson")}
          </button>
          {left > 0 && (
            <button type="button" className="primary" onClick={() => setStage("intro")}>
              <RotateCcw /> {tx("Try again")}
            </button>
          )}
        </div>
      </section>
    );

  if (stage === "intro")
    return (
      <section className="exam-card">
        <header className="exam-intro-head">
          <span className="ic">
            <HelpCircle />
          </span>
          <div>
            <small className="section-label">{tx("Exam")}</small>
            <h2 dir="auto">{q.title}</h2>
          </div>
        </header>
        {q.body && (
          <p className="muted" dir="auto">
            {q.body}
          </p>
        )}
        <div className="exam-stats">
          <div>
            <small>{tx("Questions")}</small>
            <b>{total}</b>
          </div>
          <div>
            <small>{tx("Time")}</small>
            <b>{q.minutes ? q.minutes + " " + tx("min") : "∞"}</b>
          </div>
          <div>
            <small>{tx("To pass")}</small>
            <b>{q.pass != null ? q.pass + "%" : "—"}</b>
          </div>
          <div>
            <small>{tx("Attempts left")}</small>
            <b>{left === Infinity ? "∞" : left}</b>
          </div>
        </div>
        <div className="exam-rules">
          <b>{tx("Important instructions")}</b>
          {q.pass != null && (
            <p>
              <CheckCircle2 className="ok" /> {tx("Passing score")}: {q.pass}%
            </p>
          )}
          {!!q.minutes && (
            <p>
              <Clock className="warn" /> {tx("The timer starts when you press Start, and the exam is handed in when time runs out.")}
            </p>
          )}
          <p>
            <AlertTriangle className="warn" /> {tx("The exam cannot be paused once started.")}
          </p>
          {last && last.score != null && (
            <p>
              <Target /> {tx("Your last result")}: {last.score}%
            </p>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="row exam-actions">
          <button type="button" onClick={close}>
            <ArrowLeft /> {tx("Back to the lesson")}
          </button>
          {left > 0 && total > 0 ? (
            <button type="button" className="primary exam-start" disabled={busy} onClick={start}>
              <PlayCircle /> {tx("Start the exam now")}
            </button>
          ) : (
            <small className="muted">{tx(total ? "No attempts left" : "This exam has no questions yet.")}</small>
          )}
        </div>
      </section>
    );

  return (
    <form
      ref={form}
      className="exam-card"
      onChange={count}
      onSubmit={async (e) => {
        e.preventDefault();
        const timeUp = !!ends && remaining <= 0;
        if (!timeUp && answered < total && !confirm(tx("Some questions are not answered. Hand in the exam anyway?"))) return;
        const answers = readAnswers(q.questions || [], new FormData(e.currentTarget));
        const ok = await send({ action: "create", kind: "submission", ref: q.id, answers });
        if (ok) setStage("done");
      }}
    >
      <div className="row between exam-bar">
        <button type="button" className="plain" onClick={() => confirm(tx("Leave the exam? Your answers on this page are not saved.")) && close()}>
          <ArrowLeft /> {tx("Back to the lesson")}
        </button>
        {!!ends && (
          <span className={"exam-timer" + (remaining < 60000 ? " low" : "")} role="timer">
            <Clock /> {Math.floor(remaining / 60000)}:{String(Math.floor(remaining / 1000) % 60).padStart(2, "0")}
          </span>
        )}
      </div>
      <QuizResponse
        questions={q.questions || []}
        shuffle={!!q.shuffle}
        shuffleOptions={q.shuffleOptions ?? !!q.shuffle}
        backNav={q.backNav !== false}
        seed={q.id + me}
        exam={{
          answered,
          finish: (
            <button className="primary" disabled={busy}>
              <SendIcon /> {tx("Hand in the exam")}
            </button>
          ),
        }}
      />
    </form>
  );
}

