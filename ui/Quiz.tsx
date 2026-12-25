"use client";
import { useEffect, useMemo, useState } from "react";
import { markDirty } from "./unsaved";
import { Plus, Trash2, Maximize2, Minimize2 } from "lucide-react";
import type { Question, Row } from "../lib/domain";
import { useT } from "./i18n";
import RichText, { RichView } from "./RichText";

export type Kind =
  | "single"
  | "multiple"
  | "truefalse"
  | "short"
  | "fill"
  | "wordbank"
  | "matching"
  | "ordering"
  | "essay";
export type EditableQuestion = {
  type?: Kind;
  prompt: string;
  options: string[];
  correct: number | number[];
  accepted?: string[];
  blanks?: string[][];
  // Drag into the blanks: the right word for each blank, and extra words.
  answers?: string[];
  distractors?: string[];
  pairs?: { left: string; right: string }[];
  items?: string[];
  points?: number;
  // Formatted question text and passage (HTML), recording and picture.
  html?: string;
  passage?: string;
  audio?: string;
  image?: string;
};
// Plain text as formatted text, for questions written before formatting.
export const asHtml = (text: string) =>
  text
    ? "<p>" +
      text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br>") +
      "</p>"
    : "";
const extras = (q: EditableQuestion) => ({
  html: q.html || undefined,
  passage: q.passage || undefined,
  audio: q.audio || undefined,
  image: q.image || undefined,
});
export const kindLabels: Record<Kind, string> = {
  single: "Single choice",
  multiple: "Multiple answers",
  truefalse: "True or false",
  short: "Short answer",
  fill: "Fill in the blanks",
  wordbank: "Drag words into the blanks",
  matching: "Matching",
  ordering: "Ordering",
  essay: "Written answer",
};
const blankMark = "___";
const countBlanks = (p: string) => p.split(blankMark).length - 1;
const lines = (v: string) =>
  v
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

export function blank(type: Kind): EditableQuestion {
  if (type === "matching")
    return {
      type,
      prompt: "",
      options: [],
      correct: -1,
      pairs: [
        { left: "", right: "" },
        { left: "", right: "" },
      ],
    };
  if (type === "ordering")
    return { type, prompt: "", options: [], correct: -1, items: ["", ""] };
  if (type === "short")
    return { type, prompt: "", options: [], correct: -1, accepted: [] };
  if (type === "fill")
    return { type, prompt: "", options: [], correct: -1, blanks: [] };
  if (type === "wordbank")
    return { type, prompt: "", options: [], correct: -1, answers: [], distractors: [] };
  if (type === "multiple")
    return { type, prompt: "", options: ["", "", ""], correct: [] };
  if (type === "truefalse" || type === "essay")
    return { type, prompt: "", options: [], correct: -1 };
  return { prompt: "", options: ["", ""], correct: -1 };
}
// What the server's prepareQuestions expects.
export function toPayload(q: EditableQuestion) {
  const type = q.type ?? "single";
  const base = {
    type,
    prompt: q.prompt,
    points: q.points ?? 1,
    ...extras(q),
  };
  if (type === "single" || type === "multiple")
    return { ...base, options: q.options, correct: q.correct };
  if (type === "truefalse") return { ...base, correct: q.correct };
  if (type === "short")
    return { ...base, accepted: lines((q.accepted || []).join("\n")) };
  if (type === "fill")
    return {
      ...base,
      accepted: (q.blanks || []).map((x) => lines(x.join("\n"))),
    };
  if (type === "matching") return { ...base, pairs: q.pairs };
  if (type === "ordering") return { ...base, items: q.items };
  if (type === "wordbank")
    return {
      ...base,
      answers: (q.answers || []).map((x) => x.trim()),
      distractors: (q.distractors || []).map((x) => x.trim()).filter(Boolean),
    };
  return base;
}
// Rebuild an editable copy from a quiz and its key, for staff only.
export function fromQuiz(quiz: Row, key?: Row): EditableQuestion[] {
  const entries: any[] = key?.key ?? key?.correct ?? [];
  return (quiz.questions || []).map((q, i) => {
    const type = (q.type ?? "single") as Kind,
      k = entries[i];
    const base: EditableQuestion = {
      type,
      prompt: q.prompt,
      points: q.points ?? 1,
      options: [],
      correct: -1,
      html: q.html,
      passage: q.passage,
      audio: q.audio,
      image: q.image,
    };
    if (type === "single" || type === "multiple")
      return {
        ...base,
        options: q.options,
        correct: k ?? (type === "multiple" ? [] : -1),
      };
    if (type === "truefalse") return { ...base, correct: k ?? -1 };
    if (type === "short") return { ...base, accepted: k ?? [] };
    if (type === "fill") return { ...base, blanks: k ?? [] };
    if (type === "wordbank") {
      // The bank minus the right words (each once) are the extra words.
      const rest = [...q.options];
      for (const w of (k || []) as string[]) {
        const at = rest.indexOf(w);
        if (at >= 0) rest.splice(at, 1);
      }
      return { ...base, answers: k ?? [], distractors: rest };
    }
    if (type === "matching")
      return {
        ...base,
        pairs: (q.items || []).map((left, n) => ({
          left,
          right: q.options[k?.[n]] ?? "",
        })),
      };
    if (type === "ordering")
      return { ...base, items: (k || []).map((n: number) => q.options[n]) };
    return base;
  });
}
const localDate = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
export function QuizAuthor({
  items,
  onChange,
  settings = true,
  quiz,
  single = false,
}: {
  items: EditableQuestion[];
  onChange: (next: EditableQuestion[]) => void;
  settings?: boolean;
  quiz?: Row;
  // One question edited on its own, as in the question bank.
  single?: boolean;
}) {
  const t = useT();
  const [next, choose] = useState<Kind>("truefalse");
  // Any edit counts as unsaved work until the editor closes or saves.
  useEffect(() => () => markDirty(false), []);
  function update(index: number, patch: Partial<EditableQuestion>) {
    markDirty(true);
    onChange(items.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  }
  const total = items.reduce((n, q) => n + (Number(q.points) || 1), 0);
  return (
    <div className="stack">
      {settings && (
        <div className="box quiz-settings">
          <strong>{t("Exam settings")}</strong>
          <div className="grid2">
            <label>
              {t("Exam type")}
              <select name="mode" defaultValue={quiz?.mode || "Quiz"}>
                {[
                  "Quiz",
                  "Unit test",
                  "Midterm",
                  "Final exam",
                  "Placement test",
                ].map((m) => (
                  <option key={m} value={m}>
                    {t(m)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Time limit in minutes")} {t("(optional)")}
              <input
                name="minutes"
                type="number"
                min="0"
                max="600"
                defaultValue={quiz?.minutes || ""}
              />
            </label>
            <label>
              {t("Pass mark %")} {t("(optional)")}
              <input
                name="pass"
                type="number"
                min="0"
                max="100"
                defaultValue={quiz?.pass ?? ""}
              />
            </label>
            <label>
              {t("Opens")} {t("(optional)")}
              <input
                name="start"
                type="datetime-local"
                defaultValue={localDate(quiz?.start)}
              />
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              name="reveal"
              defaultChecked={!!quiz?.reveal}
            />{" "}
            {t("Show correct answers after submission")}
          </label>
          <label className="check">
            <input
              type="checkbox"
              name="shuffle"
              defaultChecked={!!quiz?.shuffle}
            />{" "}
            {t("Shuffle questions and options")}
          </label>
          <label className="check">
            <input
              type="checkbox"
              name="exact"
              defaultChecked={!!quiz?.exact}
            />{" "}
            {t("Require exact Arabic diacritics in typed answers")}
          </label>
        </div>
      )}
      {!single && (
        <small>
          {items.length
            ? t("The server grades every question except written answers.") +
              " · " +
              total +
              " " +
              t("points")
            : t(
                "Leave this as a written response for manual grading, or add questions.",
              )}
        </small>
      )}
      {items.map((q, i) => {
        const type = q.type ?? "single";
        const correctList = Array.isArray(q.correct) ? q.correct : [];
        return (
          <fieldset className="question" key={i}>
            <legend>
              {t("Question")} {i + 1} · {t(kindLabels[type])}
            </legend>
            <div className="prompt-editor">
              <RichText
                label={t("Prompt")}
                rows={3}
                max={4000}
                value={q.html || asHtml(q.prompt)}
                onChange={(html, text) => {
                  const prompt = text.slice(0, 1000);
                  if (type !== "fill" && type !== "wordbank") return update(i, { prompt, html });
                  const n = Math.min(10, countBlanks(prompt));
                  if (type === "wordbank")
                    return update(i, {
                      prompt,
                      html,
                      answers: Array.from({ length: n }, (_, b) => q.answers?.[b] ?? ""),
                    });
                  update(i, {
                    prompt,
                    html,
                    blanks: Array.from(
                      { length: n },
                      (_, b) => q.blanks?.[b] ?? [],
                    ),
                  });
                }}
              />
            </div>
            {(type === "fill" || type === "wordbank") && (
              <small>{t("Write ___ where each blank goes.")}</small>
            )}
            {(type === "single" || type === "multiple") && (
              <>
                <small className="author-hint">
                  {type === "single"
                    ? t("Tick the correct answer.")
                    : t("Tick every correct answer.")}
                </small>
                <div className="option-grid">
                  {q.options.map((v, j) => {
                    const right =
                      type === "multiple" ? correctList.includes(j) : q.correct === j;
                    return (
                      <div className={"option-edit" + (right ? " right" : "")} key={j}>
                        <label className="mark" title={t("Correct answer")}>
                          <input
                            type="checkbox"
                            aria-label={t("Correct answer") + " " + (j + 1)}
                            checked={right}
                            onChange={(e) =>
                              update(i, {
                                correct:
                                  type === "multiple"
                                    ? e.target.checked
                                      ? [...correctList, j].sort((x, y) => x - y)
                                      : correctList.filter((n) => n !== j)
                                    : e.target.checked
                                      ? j
                                      : -1,
                              })
                            }
                          />
                        </label>
                        <span className="letter">{String.fromCharCode(65 + j)}</span>
                        <input
                          dir="auto"
                          required
                          maxLength={240}
                          aria-label={t("Option") + " " + (j + 1)}
                          placeholder={t("Option") + " " + (j + 1)}
                          value={v}
                          onChange={(e) =>
                            update(i, {
                              options: q.options.map((x, n) => (n === j ? e.target.value : x)),
                            })
                          }
                        />
                        {q.options.length > 2 && (
                          <button
                            type="button"
                            className="plain remove"
                            aria-label={t("Remove option")}
                            onClick={() =>
                              update(i, {
                                options: q.options.filter((_, n) => n !== j),
                                correct:
                                  type === "multiple"
                                    ? correctList.filter((n) => n !== j).map((n) => (n > j ? n - 1 : n))
                                    : q.correct === j
                                      ? -1
                                      : (q.correct as number) > j
                                        ? (q.correct as number) - 1
                                        : q.correct,
                              })
                            }
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {q.options.length < 8 && (
                  <button
                    type="button"
                    className="add-option"
                    onClick={() => update(i, { options: [...q.options, ""] })}
                  >
                    <Plus /> {t("Add option")}
                  </button>
                )}
              </>
            )}
            {type === "truefalse" && (
              <div className="tf-pick" role="radiogroup" aria-label={t("Correct answer")}>
                {["True", "False"].map((label, j) => (
                  <button
                    type="button"
                    key={j}
                    role="radio"
                    aria-checked={q.correct === j}
                    aria-label={t(label)}
                    title={t(label)}
                    className={(q.correct === j ? "on " : "") + (j === 0 ? "yes" : "no")}
                    onClick={() => update(i, { correct: j })}
                  >
                    <span aria-hidden="true">{j === 0 ? "✓" : "✗"}</span>
                    <span className="sr-only">{t(label)}</span>
                  </button>
                ))}
                <small>{t("Choose the correct answer.")}</small>
              </div>
            )}
            {type === "short" && (
              <label>
                {t("Accepted answers, one per line")}
                <textarea
                  dir="auto"
                  required
                  rows={2}
                  value={(q.accepted || []).join("\n")}
                  onChange={(e) =>
                    update(i, { accepted: e.target.value.split("\n") })
                  }
                />
              </label>
            )}
            {type === "fill" &&
              (q.blanks || []).map((alts, b) => (
                <label key={b}>
                  {t("Blank")} {b + 1} · {t("Accepted answers, one per line")}
                  <textarea
                    dir="auto"
                    required
                    rows={1}
                    value={alts.join("\n")}
                    onChange={(e) =>
                      update(i, {
                        blanks: (q.blanks || []).map((x, n) =>
                          n === b ? e.target.value.split("\n") : x,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            {type === "wordbank" && (
              <div className="stack wordbank-edit">
                {!(q.answers || []).length && (
                  <small className="author-hint">
                    {t("Example: The cat sat ___ the mat. Each ___ becomes a blank.")}
                  </small>
                )}
                {(q.answers || []).map((w, b) => (
                  <label key={b}>
                    {t("Blank")} {b + 1} · {t("The right word")}
                    <input
                      dir="auto"
                      required
                      maxLength={80}
                      value={w}
                      onChange={(e) =>
                        update(i, {
                          answers: (q.answers || []).map((x, n) => (n === b ? e.target.value : x)),
                        })
                      }
                    />
                  </label>
                ))}
                <label>
                  {t("Extra words (optional), one per line")}
                  <textarea
                    dir="auto"
                    rows={2}
                    value={(q.distractors || []).join("\n")}
                    onChange={(e) => update(i, { distractors: e.target.value.split("\n") })}
                  />
                  <small>{t("Words that do not fit any blank, to make the learner think.")}</small>
                </label>
              </div>
            )}
            {type === "matching" && (
              <>
                {(q.pairs || []).map((pair, j) => (
                  <div className="grid2" key={j}>
                    <label>
                      {t("Item")} {j + 1}
                      <input
                        dir="auto"
                        required
                        value={pair.left}
                        onChange={(e) =>
                          update(i, {
                            pairs: q.pairs!.map((x, n) =>
                              n === j ? { ...x, left: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                    <label>
                      {t("Matches")} {j + 1}
                      <input
                        dir="auto"
                        required
                        value={pair.right}
                        onChange={(e) =>
                          update(i, {
                            pairs: q.pairs!.map((x, n) =>
                              n === j ? { ...x, right: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                  </div>
                ))}
                <div className="row">
                  {(q.pairs || []).length < 10 && (
                    <button
                      type="button"
                      onClick={() =>
                        update(i, {
                          pairs: [...q.pairs!, { left: "", right: "" }],
                        })
                      }
                    >
                      {t("Add pair")}
                    </button>
                  )}
                  {(q.pairs || []).length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        update(i, { pairs: q.pairs!.slice(0, -1) })
                      }
                    >
                      {t("Remove last pair")}
                    </button>
                  )}
                </div>
              </>
            )}
            {type === "ordering" && (
              <>
                <small>
                  {t(
                    "Enter the items in the correct order. Learners see them shuffled.",
                  )}
                </small>
                {(q.items || []).map((v, j) => (
                  <label key={j}>
                    {t("Position")} {j + 1}
                    <input
                      dir="auto"
                      required
                      value={v}
                      onChange={(e) =>
                        update(i, {
                          items: q.items!.map((x, n) =>
                            n === j ? e.target.value : x,
                          ),
                        })
                      }
                    />
                  </label>
                ))}
                <div className="row">
                  {(q.items || []).length < 10 && (
                    <button
                      type="button"
                      onClick={() => update(i, { items: [...q.items!, ""] })}
                    >
                      {t("Add item")}
                    </button>
                  )}
                  {(q.items || []).length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        update(i, { items: q.items!.slice(0, -1) })
                      }
                    >
                      {t("Remove last item")}
                    </button>
                  )}
                </div>
              </>
            )}
            {type === "essay" && (
              <small>{t("A teacher grades this answer.")}</small>
            )}
            <label>
              {t("Points")}
              <input
                type="number"
                min="0.5"
                max="100"
                step="0.5"
                value={q.points ?? 1}
                onChange={(e) => update(i, { points: Number(e.target.value) })}
              />
            </label>
            {!single && (
              <button
                type="button"
                onClick={() => onChange(items.filter((_, j) => i !== j))}
              >
                <Trash2 />
                {t("Remove question")}
              </button>
            )}
          </fieldset>
        );
      })}
      {!single && items.length < 50 && (
        <div className="row">
          <button
            type="button"
            onClick={() => onChange([...items, blank("single")])}
          >
            <Plus />
            {t("Add multiple-choice question")}
          </button>
          <select
            aria-label={t("Question type")}
            value={next}
            onChange={(e) => choose(e.target.value as Kind)}
          >
            {(Object.keys(kindLabels) as Kind[])
              .filter((k) => k !== "single")
              .map((k) => (
                <option key={k} value={k}>
                  {t(kindLabels[k])}
                </option>
              ))}
          </select>
          <button
            type="button"
            onClick={() => onChange([...items, blank(next)])}
          >
            <Plus />
            {t("Add question")}
          </button>
        </div>
      )}
    </div>
  );
}
function order(n: number, on: boolean, seed: string) {
  const list = [...Array(n).keys()];
  if (!on) return list;
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  for (let i = n - 1; i > 0; i--) {
    h = (h * 1103515245 + 12345) >>> 0;
    const j = h % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
// Answers keep the author's question and option numbers, whatever order is shown.
export function readAnswers(questions: Question[], form: FormData) {
  return questions.map((q, i) => {
    const type = q.type ?? "single";
    if (type === "single" || type === "truefalse")
      return Number(form.get("answer" + i) ?? -1);
    if (type === "multiple") return form.getAll("answer" + i).map(Number);
    if (type === "fill")
      return Array.from({ length: countBlanks(q.prompt) }, (_, b) =>
        String(form.get("answer" + i + "_" + b) ?? ""),
      );
    if (type === "wordbank")
      return Array.from({ length: countBlanks(q.prompt) }, (_, b) => {
        const v = form.get("answer" + i + "_" + b);
        return v === null || v === "" ? -1 : Number(v);
      });
    if (type === "matching" || type === "ordering") {
      const size = type === "matching" ? q.items!.length : q.options.length;
      return Array.from({ length: size }, (_, n) =>
        Number(form.get("answer" + i + "_" + n) || -1),
      );
    }
    return String(form.get("answer" + i) ?? "");
  });
}
export function QuizResponse({
  questions,
  shuffle = false,
  shuffleOptions = shuffle,
  onePerPage = false,
  backNav = true,
  seed = "",
  exam,
}: {
  questions: Question[];
  shuffle?: boolean;
  shuffleOptions?: boolean;
  onePerPage?: boolean;
  backNav?: boolean;
  seed?: string;
  // The exam page in a lesson: one question at a time on a card, with how
  // many are answered and the submit button on the last question.
  exam?: { answered: number; finish: React.ReactNode };
}) {
  const t = useT();
  const shown = useMemo(
    () => order(questions.length, shuffle, seed),
    [questions.length, shuffle, seed],
  );
  const [at, go] = useState(0);
  // Full screen: the exam alone on the screen, larger, while it is taken.
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const fullButton = (
    <button
      type="button"
      className="exam-full"
      title={t(full ? "Exit full screen" : "Full screen")}
      aria-label={t(full ? "Exit full screen" : "Full screen")}
      aria-pressed={full}
      onClick={async (e) => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await ((e.currentTarget.closest("form") || e.currentTarget.closest(".exam-run")) as HTMLElement | null)?.requestFullscreen();
        } catch {}
      }}
    >
      {full ? <Minimize2 /> : <Maximize2 />} <span>{t(full ? "Exit full screen" : "Full screen")}</span>
    </button>
  );
  // One question per page keeps every answer in the form; the others hide.
  const paged = !!exam || (onePerPage && shown.length > 1);
  return (
    <div className={"stack" + (exam ? " exam-run" : "")}>
      {exam ? (
        <div className="exam-top">
          <span className="exam-count">
            <b>{exam.answered}</b> / {shown.length} {t("answered")}
          </span>
          <span className="exam-step" aria-live="polite">
            {t("Question")} {at + 1} {t("of")} {shown.length}
          </span>
          {fullButton}
        </div>
      ) : (
        <div className="row between quiz-top">
          {paged ? (
            <p className="tag" aria-live="polite">
              {t("Question")} {at + 1} / {shown.length}
            </p>
          ) : (
            <span />
          )}
          {fullButton}
        </div>
      )}
      {shown.map((i, place) => {
        const q = questions[i],
          type = q.type ?? "single";
        const options = order(
          q.options.length,
          shuffleOptions && ["single", "multiple"].includes(type),
          seed + i,
        );
        return (
          <fieldset key={i} className={"question" + (exam ? " exam-q" : "")} hidden={paged && place !== at}>
            {exam && (
              <div className="exam-q-head">
                <b>
                  {t("Question")} {place + 1}
                </b>
                <span className="exam-pts">
                  {q.points ?? 1} {t(q.points && q.points !== 1 ? "points" : "point")}
                </span>
              </div>
            )}
            {q.passage &&
              (place === 0 ||
                questions[shown[place - 1]]?.passage !== q.passage) && (
                <div className="passage-box">
                  <RichView html={q.passage} />
                </div>
              )}
            <legend dir="auto">
              {exam ? "" : place + 1 + ". "}
              {type === "fill" || type === "wordbank" || !q.html ? (
                type === "fill" || type === "wordbank" ? (
                  t(type === "wordbank" ? "Drag each word into its place" : "Fill in the blanks")
                ) : (
                  q.prompt
                )
              ) : (
                <span className="sr-only">{q.prompt}</span>
              )}
              {!exam && q.points && q.points !== 1
                ? " · " + q.points + " " + t("points")
                : ""}
            </legend>
            {type !== "fill" && type !== "wordbank" && q.html && (
              <div className="prompt-rich" aria-hidden="true">
                <RichView html={q.html} />
              </div>
            )}
            {q.image && <img className="question-image" src={q.image} alt="" />}
            {q.audio && <audio controls preload="none" src={q.audio} />}
            {type === "single" &&
              options.map((n) => (
                <label key={n} className="option">
                  <input
                    type="radio"
                    required={!paged}
                    name={"answer" + i}
                    value={n}
                  />
                  <span dir="auto">{q.options[n]}</span>
                </label>
              ))}
            {/* True or false: a tick and a cross, in their stored order. */}
            {type === "truefalse" && (
              <div className="tf-answer">
                {[0, 1].map((n) => (
                  <label key={n} className={"option tf " + (n === 0 ? "yes" : "no")} title={t(n === 0 ? "True" : "False")}>
                    <input type="radio" required={!paged} name={"answer" + i} value={n} aria-label={t(n === 0 ? "True" : "False")} />
                    <span aria-hidden="true">{n === 0 ? "✓" : "✗"}</span>
                  </label>
                ))}
              </div>
            )}
            {type === "multiple" && (
              <>
                <small>{t("Choose every correct answer.")}</small>
                {options.map((n) => (
                  <label key={n} className="option">
                    <input type="checkbox" name={"answer" + i} value={n} />
                    <span dir="auto">{q.options[n]}</span>
                  </label>
                ))}
              </>
            )}
            {type === "short" && (
              <input
                dir="auto"
                required={!paged}
                maxLength={300}
                name={"answer" + i}
                aria-label={q.prompt}
              />
            )}
            {type === "essay" && (
              <textarea
                dir="auto"
                required={!paged}
                rows={5}
                maxLength={8000}
                name={"answer" + i}
                aria-label={q.prompt}
              />
            )}
            {type === "fill" && (
              <p dir="auto" className="fill">
                {q.prompt.split(blankMark).map((part, b, all) => (
                  <span key={b}>
                    {part}
                    {b < all.length - 1 && (
                      <input
                        dir="auto"
                        required={!paged}
                        maxLength={200}
                        name={"answer" + i + "_" + b}
                        aria-label={t("Blank") + " " + (b + 1)}
                        size={10}
                      />
                    )}
                  </span>
                ))}
              </p>
            )}
            {type === "wordbank" && <WordBank q={q} i={i} required={!paged} />}
            {type === "matching" &&
              q.items!.map((left, n) => (
                <label key={n} className="match-row">
                  <span dir="auto">{left}</span>
                  <span className="match-arrow" aria-hidden="true">⟷</span>
                  <select
                    required={!paged}
                    name={"answer" + i + "_" + n}
                    defaultValue=""
                  >
                    <option value="">{t("Choose…")}</option>
                    {q.options.map((o, j) => (
                      <option key={j} value={j}>
                        {o}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            {type === "ordering" && (
              <>
                <p dir="auto">{q.prompt}</p>
                {q.options.map((_, n) => (
                  <label key={n}>
                    {t("Position")} {n + 1}
                    <select
                      required={!paged}
                      name={"answer" + i + "_" + n}
                      defaultValue=""
                    >
                      <option value="">{t("Choose…")}</option>
                      {q.options.map((o, j) => (
                        <option key={j} value={j}>
                          {o}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </>
            )}
          </fieldset>
        );
      })}
      {paged && (
        <div className="row between quiz-pager">
          <button
            type="button"
            disabled={!backNav || at === 0}
            onClick={() => go(at - 1)}
          >
            {t("Previous")}
          </button>
          {at < shown.length - 1 ? (
            <button
              type="button"
              className="primary"
              onClick={() => {
                go(at + 1);
                if (exam) document.querySelector(".exam-run")?.scrollIntoView({ block: "start", behavior: "smooth" });
              }}
            >
              {t("Next")}
            </button>
          ) : (
            exam?.finish
          )}
        </div>
      )}
    </div>
  );
}
// Staff view of a quiz with its key.
export function QuizKey({ quiz, keyRow }: { quiz: Row; keyRow?: Row }) {
  const t = useT();
  const entries: any[] = keyRow?.key ?? keyRow?.correct ?? [];
  return (
    <>
      {quiz.questions?.map((q, i) => {
        const type = (q.type ?? "single") as Kind,
          k = entries[i];
        return (
          <div key={i} className="box">
            <strong dir="auto">
              {i + 1}. {q.prompt}
            </strong>
            <small>
              {t(kindLabels[type])} · {q.points ?? 1} {t("points")}
            </small>
            {type === "matching" ? (
              q.items!.map((l, n) => (
                <span dir="auto" key={n}>
                  {l} → {q.options[k?.[n]]}
                </span>
              ))
            ) : type === "ordering" ? (
              (k || []).map((n: number, p: number) => (
                <span dir="auto" key={p}>
                  {p + 1}. {q.options[n]}
                </span>
              ))
            ) : type === "short" ? (
              <span dir="auto">✓ {(k || []).join(" / ")}</span>
            ) : type === "fill" ? (
              (k || []).map((alts: string[], b: number) => (
                <span dir="auto" key={b}>
                  {t("Blank")} {b + 1}: ✓ {alts.join(" / ")}
                </span>
              ))
            ) : type === "wordbank" ? (
              <>
                {(k || []).map((w: string, b: number) => (
                  <span dir="auto" key={b}>
                    {t("Blank")} {b + 1}: ✓ {w}
                  </span>
                ))}
                <small dir="auto">
                  {t("Word bank")}: {q.options.join(" · ")}
                </small>
              </>
            ) : type === "essay" ? (
              <small>{t("A teacher grades this answer.")}</small>
            ) : (
              q.options.map((opt, j) => (
                <span dir="auto" key={j}>
                  {(Array.isArray(k) ? k.includes(j) : k === j) ? "✓ " : ""}
                  {opt}
                </span>
              ))
            )}
          </div>
        );
      })}
    </>
  );
}

// Drag a word from the bank into a blank (or tap a word, then a blank, on a
// phone). Each word is used once; each blank keeps the word's bank number in
// a hidden field, so the form sends it like any other answer.
function WordBank({ q, i, required }: { q: Question; i: number; required: boolean }) {
  const t = useT();
  const parts = q.prompt.split(blankMark);
  const n = parts.length - 1;
  const [placed, setPlaced] = useState<(number | null)[]>(() => Array(n).fill(null));
  const [held, hold] = useState<number | null>(null);
  const used = new Set(placed.filter((x): x is number => x != null));
  const put = (word: number, blankAt: number) =>
    setPlaced((p) => p.map((x, b) => (b === blankAt ? word : x === word ? null : x)));
  return (
    <div className="wordbank">
      <div className="word-pool" aria-label={t("Word bank")}>
        {q.options.map((w, k) =>
          used.has(k) ? null : (
            <button
              type="button"
              key={k}
              className={"word-chip" + (held === k ? " held" : "")}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", String(k));
                e.dataTransfer.effectAllowed = "move";
              }}
              onClick={() => hold(held === k ? null : k)}
              dir="auto"
            >
              {w}
            </button>
          ),
        )}
        {used.size === q.options.length && <small>{t("All words are placed.")}</small>}
      </div>
      <p dir="auto" className="word-sentence">
        {parts.map((part, b) => (
          <span key={b}>
            {part}
            {b < n && (
              <span
                className={"word-slot" + (placed[b] != null ? " filled" : "") + (held != null ? " ready" : "")}
                role="button"
                tabIndex={0}
                aria-label={t("Blank") + " " + (b + 1) + (placed[b] != null ? ": " + q.options[placed[b]!] : "")}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const k = Number(e.dataTransfer.getData("text/plain"));
                  if (Number.isInteger(k)) put(k, b);
                }}
                onClick={() => {
                  if (held != null) {
                    put(held, b);
                    hold(null);
                  } else if (placed[b] != null) setPlaced((p) => p.map((x, j) => (j === b ? null : x)));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    (e.currentTarget as HTMLElement).click();
                  }
                }}
              >
                <b className="slot-no">{b + 1}</b>
                {placed[b] != null ? q.options[placed[b]!] : "\u00a0"}
                <input
                  type="hidden"
                  name={"answer" + i + "_" + b}
                  value={placed[b] ?? ""}
                />
              </span>
            )}
          </span>
        ))}
      </p>
      {required && placed.some((x) => x == null) && (
        <input className="sr-only" tabIndex={-1} required aria-hidden="true" value="" onChange={() => {}} />
      )}
      <small className="hint">{t("Drag a word to a blank, or tap a word and then a blank. Tap a filled blank to empty it.")}</small>
    </div>
  );
}
