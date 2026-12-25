// Question authoring, answer validation and server-side grading.
// Learner-facing questions never contain the key. Keys live in quiz-key rows.
import { check, richText, safeUrl } from "./domain.ts";

export const questionTypes = [
  "single",
  "multiple",
  "truefalse",
  "short",
  "fill",
  "wordbank",
  "matching",
  "ordering",
  "essay",
] as const;
export type QuestionType = (typeof questionTypes)[number];
export const examModes = [
  "Quiz",
  "Unit test",
  "Midterm",
  "Final exam",
  "Placement test",
];
export type Question = {
  prompt: string;
  options: string[];
  type?: QuestionType;
  items?: string[];
  points?: number;
  // Formatted question text and reading passage (cleaned HTML), and the
  // question's recording and picture. The plain prompt stays for grading.
  html?: string;
  passage?: string;
  audio?: string;
  image?: string;
};
// A question's formatting and media, cleaned like any formatted text.
function extras(q: any) {
  const out: Partial<Question> = {};
  const rich = (v: unknown, max: number) => {
    if (typeof v !== "string" || !v.trim()) return undefined;
    check(v.length <= max * 6, "The formatted text is too long", 400);
    const r = richText.clean(v, max);
    return r.text ? r.html : undefined;
  };
  const link = (v: unknown) =>
    typeof v === "string" && /^\/api\/files\/[a-z0-9-]{8,40}$/i.test(v)
      ? v
      : safeUrl(v, false) || undefined;
  out.html = rich(q.html, 4000);
  out.passage = rich(q.passage, 20000);
  out.audio = link(q.audio);
  out.image = link(q.image);
  for (const k of Object.keys(out) as (keyof Question)[])
    if (out[k] === undefined) delete out[k];
  return out;
}
// single/truefalse: index · multiple/matching/ordering: indexes · short: accepted strings · fill: accepted strings per blank · essay: null
export type KeyEntry = number | number[] | string[] | string[][] | null;
export const trueFalse = ["True · صح", "False · خطأ"];
export const blankMark = "___";

const text = (v: unknown, max: number, label = "Check question text") => {
  check(typeof v === "string", label, 400);
  const t = v.trim();
  check(t.length > 0 && t.length <= max, label, 400);
  return t;
};
const index = (v: unknown, size: number) => {
  check(
    Number.isInteger(v) && (v as number) >= 0 && (v as number) < size,
    "Choose the correct answer",
    400,
  );
  return v as number;
};
const unique = (list: string[]) => {
  check(new Set(list).size === list.length, "Options must be unique", 400);
  return list;
};
export const blanks = (prompt: string) => prompt.split(blankMark).length - 1;
function shuffled(n: number) {
  const order = [...Array(n).keys()];
  for (let tries = 0; tries < 8; tries++) {
    for (let i = n - 1; i > 0; i--) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (n < 2 || order.some((v, i) => v !== i)) break;
  }
  return order;
}
const accepted = (v: unknown) => {
  check(
    Array.isArray(v) && v.length >= 1 && v.length <= 10,
    "Add one to ten accepted answers",
    400,
  );
  return unique(v.map((x) => text(x, 200, "Check accepted answers")));
};

export function prepareQuestions(input: unknown) {
  check(
    Array.isArray(input) && input.length >= 1 && input.length <= 50,
    "Use 1 to 50 questions",
    400,
  );
  const questions: Question[] = [],
    key: KeyEntry[] = [];
  for (const q of input as any[]) {
    check(q && typeof q === "object", "Invalid question", 400);
    const type: QuestionType = q.type ?? "single";
    check(questionTypes.includes(type), "Choose a question type", 400);
    const prompt = text(q.prompt, 1000);
    const points = q.points == null || q.points === "" ? 1 : Number(q.points);
    check(
      Number.isFinite(points) && points >= 0.5 && points <= 100,
      "Points must be between 0.5 and 100",
      400,
    );
    const base = { type, prompt, points, ...extras(q) };
    if (type === "single" || type === "multiple") {
      check(
        Array.isArray(q.options) &&
          q.options.length >= 2 &&
          q.options.length <= 8,
        "Use 2 to 8 answers",
        400,
      );
      const options = unique(q.options.map((v: unknown) => text(v, 240)));
      if (type === "single") key.push(index(q.correct, options.length));
      else {
        check(
          Array.isArray(q.correct) && q.correct.length >= 1,
          "Choose the correct answers",
          400,
        );
        const marks = [
          ...new Set<number>(
            q.correct.map((v: unknown) => index(v, options.length)),
          ),
        ].sort((a, b) => a - b);
        key.push(marks);
      }
      questions.push({ ...base, options });
    } else if (type === "truefalse") {
      key.push(index(q.correct, 2));
      questions.push({ ...base, options: trueFalse });
    } else if (type === "short") {
      key.push(accepted(q.accepted));
      questions.push({ ...base, options: [] });
    } else if (type === "fill") {
      const n = blanks(prompt);
      check(n >= 1 && n <= 10, "Mark each blank with ___", 400);
      check(
        Array.isArray(q.accepted) && q.accepted.length === n,
        "Add accepted answers for every blank",
        400,
      );
      key.push(q.accepted.map(accepted));
      questions.push({ ...base, options: [] });
    } else if (type === "wordbank") {
      // Learners drag words from a bank into the blanks: the right word for
      // each blank, plus optional extra words. Graded automatically.
      const n = blanks(prompt);
      check(n >= 1 && n <= 10, "Mark each blank with ___", 400);
      check(
        Array.isArray(q.answers) && q.answers.length === n,
        "Add the right word for every blank",
        400,
      );
      const answers = q.answers.map((v: unknown) => text(v, 80, "Add the right word for every blank"));
      const extra = (Array.isArray(q.distractors) ? q.distractors : [])
        .map((v: unknown) => String(v ?? "").trim())
        .filter(Boolean);
      check(extra.length <= 8, "Use up to 8 extra words", 400);
      const bank = [...answers, ...extra.map((v: string) => text(v, 80, "Check the extra words"))];
      const order = shuffled(bank.length);
      questions.push({ ...base, options: order.map((i) => bank[i]) });
      key.push(answers);
    } else if (type === "matching") {
      check(
        Array.isArray(q.pairs) && q.pairs.length >= 2 && q.pairs.length <= 10,
        "Use 2 to 10 pairs",
        400,
      );
      const left = unique(q.pairs.map((p: any) => text(p?.left, 200)));
      const right = unique(q.pairs.map((p: any) => text(p?.right, 200)));
      const order = shuffled(right.length);
      questions.push({
        ...base,
        items: left,
        options: order.map((i) => right[i]),
      });
      key.push(left.map((_, i) => order.indexOf(i)));
    } else if (type === "ordering") {
      check(
        Array.isArray(q.items) && q.items.length >= 2 && q.items.length <= 10,
        "Use 2 to 10 items",
        400,
      );
      const items = unique(q.items.map((v: unknown) => text(v, 200)));
      const order = shuffled(items.length);
      questions.push({ ...base, options: order.map((i) => items[i]) });
      key.push(items.map((_, i) => order.indexOf(i)));
    } else {
      key.push(null);
      questions.push({ ...base, options: [] });
    }
  }
  return { questions, key };
}

export function normalize(v: string, ignoreMarks = true) {
  let t = v
    .normalize("NFC")
    .replace(/\u0640/g, "")
    .toLowerCase();
  if (ignoreMarks) t = t.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");
  return t
    .replace(/\s+/g, " ")
    .replace(/^[\s.,!?؟،؛:;"'«»]+|[\s.,!?؟،؛:;"'«»]+$/g, "");
}

function answerText(q: Question, a: unknown) {
  const type = q.type ?? "single";
  if (type === "single" || type === "truefalse") return q.options[a as number];
  if (type === "multiple")
    return (a as number[]).map((i) => q.options[i]).join(" · ");
  if (type === "matching")
    return q
      .items!.map((l, i) => l + " → " + q.options[(a as number[])[i]])
      .join(" · ");
  if (type === "ordering")
    return (a as number[]).map((i) => q.options[i]).join(" → ");
  if (type === "fill") return (a as string[]).join(" · ");
  if (type === "wordbank") return (a as number[]).map((i) => q.options[i] ?? "—").join(" · ");
  return String(a);
}
function keyText(q: Question, k: KeyEntry) {
  const type = q.type ?? "single";
  if (type === "short") return (k as string[]).join(" / ");
  if (type === "fill")
    return (k as string[][]).map((x) => x.join(" / ")).join(" · ");
  if (type === "wordbank") return (k as string[]).join(" · ");
  if (type === "essay") return "";
  return answerText(q, k);
}

// Validate a learner's answers and grade what can be graded automatically.
export function gradeAnswers(
  questions: Question[],
  key: KeyEntry[],
  answers: unknown,
  { ignoreMarks = true, reveal = false } = {},
) {
  check(key?.length === questions.length, "Quiz key unavailable", 409);
  check(
    Array.isArray(answers) && answers.length === questions.length,
    "Complete every question",
    400,
  );
  let earned = 0,
    total = 0,
    manual = 0,
    correctCount = 0;
  const lines: string[] = [];
  // Each question's share of its points (0–1), or null when a teacher marks it.
  const marks: (number | null)[] = [];
  questions.forEach((q, i) => {
    const type = q.type ?? "single",
      a = answers[i],
      k = key[i],
      points = q.points ?? 1;
    total += points;
    let part = 0;
    if (type === "single" || type === "truefalse") {
      index(a, q.options.length);
      part = a === k ? 1 : 0;
    } else if (type === "multiple") {
      check(
        Array.isArray(a) && a.length >= 1 && a.length <= q.options.length,
        "Choose at least one answer",
        400,
      );
      const picked = [
        ...new Set(a.map((v) => index(v, q.options.length))),
      ].sort((x, y) => x - y);
      check(picked.length === a.length, "Invalid answer", 400);
      part = JSON.stringify(picked) === JSON.stringify(k) ? 1 : 0;
    } else if (type === "short") {
      const v = text(a, 300, "Answer every question");
      part = (k as string[]).some(
        (x) => normalize(x, ignoreMarks) === normalize(v, ignoreMarks),
      )
        ? 1
        : 0;
    } else if (type === "fill") {
      const list = k as string[][];
      check(
        Array.isArray(a) && a.length === list.length,
        "Fill every blank",
        400,
      );
      const hits = list.filter((alts, n) =>
        alts.some(
          (x) =>
            normalize(x, ignoreMarks) ===
            normalize(text(a[n], 200, "Fill every blank"), ignoreMarks),
        ),
      ).length;
      part = hits / list.length;
    } else if (type === "wordbank") {
      const words = k as string[];
      check(
        Array.isArray(a) && a.length === words.length,
        "Fill every blank",
        400,
      );
      const picked = a.map((v) => index(v, q.options.length));
      check(new Set(picked).size === picked.length, "Use each word once", 400);
      part = picked.filter((v, n) => q.options[v] === words[n]).length / words.length;
    } else if (type === "matching" || type === "ordering") {
      const size = type === "matching" ? q.items!.length : q.options.length;
      check(
        Array.isArray(a) && a.length === size,
        "Complete every question",
        400,
      );
      const picked = a.map((v) => index(v, q.options.length));
      check(
        new Set(picked).size === picked.length,
        "Use each answer once",
        400,
      );
      part = picked.filter((v, n) => v === (k as number[])[n]).length / size;
    } else {
      text(a, 8000, "Answer every question");
      manual += points;
    }
    if (type !== "essay") {
      earned += part * points;
      if (part === 1) correctCount++;
    }
    marks.push(type === "essay" ? null : Math.round(part * 1000) / 1000);
    const mark =
      type === "essay"
        ? "✎ Needs review"
        : part === 1
          ? "✓"
          : part > 0
            ? "◐"
            : "✗";
    let line = i + 1 + ". " + q.prompt + "\n" + answerText(q, a) + "\n" + mark;
    if (reveal && type !== "essay" && part < 1) line += " · " + keyText(q, k);
    lines.push(line);
  });
  const automatic = total - manual;
  return {
    total,
    earned: Math.round(earned * 100) / 100,
    manual: manual > 0,
    score: total ? Math.round((earned * 100) / total) : 0,
    correctCount,
    automatic,
    marks,
    body: lines.join("\n\n"),
  };
}
