// Question banks: administrators keep reusable questions with their keys,
// difficulty, Bloom level, tags, explanation, hint and optional reading
// passage. Banks never reach teachers or learners; questions copied from a
// bank into a quiz go through the quiz rules, which keep keys separate.
import { check, richText, safeUrl } from "./domain.ts";
import { prepareQuestions, questionTypes } from "./assessment.ts";

export const difficulties = ["Easy", "Medium", "Hard"] as const;
export const blooms = [
  "Remember",
  "Understand",
  "Apply",
  "Analyse",
  "Evaluate",
  "Create",
] as const;
export type BankItem = {
  id: string;
  type: (typeof questionTypes)[number];
  prompt: string;
  points: number;
  options?: string[];
  correct?: number | number[];
  accepted?: string[] | string[][];
  pairs?: { left: string; right: string }[];
  items?: string[];
  // Drag-into-the-blank questions: the right word per blank, extra words.
  answers?: string[];
  distractors?: string[];
  difficulty: string;
  bloom: string;
  tags: string[];
  explanation: string;
  hint: string;
  passage: string;
  // Formatted question text and passage (cleaned HTML); the plain fields
  // above stay for search, export and grading.
  html?: string;
  passageHtml?: string;
  // A listening question's recording, as an HTTPS or site link.
  audio?: string;
  // A picture shown with the question.
  image?: string;
};
export const MAX_BANK_ITEMS = 1000;

const text = (v: unknown, max: number) => {
  check(v == null || typeof v === "string", "Invalid text", 400);
  const t = String(v ?? "").trim();
  check(t.length <= max, "Text is too long", 400);
  return t;
};
const strings = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => String(x ?? "").trim()) : [];

// Formatted text, cleaned like lesson text; empty formatting is dropped.
function formatted(v: unknown, max: number) {
  if (typeof v !== "string" || !v.trim()) return undefined;
  check(v.length <= max * 6, "The formatted text is too long", 400);
  const r = richText.clean(v, max);
  return r.text ? r.html : undefined;
}
// A file kept by the academy (/api/files/…) or an HTTPS link.
function audioLink(v: unknown) {
  if (typeof v === "string" && /^\/api\/files\/[a-z0-9-]{8,40}$/i.test(v))
    return v;
  return safeUrl(v, false) || undefined;
}
// One question: the server's quiz rules check it, then its details are kept.
export function cleanItem(q: any): BankItem {
  check(q && typeof q === "object", "Invalid question", 400);
  const type = (q.type ?? "single") as BankItem["type"];
  check(questionTypes.includes(type), "Choose a question type", 400);
  const points = q.points == null || q.points === "" ? 1 : Number(q.points);
  const core: any = { type, prompt: String(q.prompt ?? "").trim(), points };
  if (type === "single" || type === "multiple") {
    core.options = strings(q.options);
    core.correct = q.correct;
  } else if (type === "truefalse") core.correct = q.correct;
  else if (type === "short")
    core.accepted = strings(q.accepted).filter(Boolean);
  else if (type === "fill")
    core.accepted = (Array.isArray(q.accepted) ? q.accepted : []).map(
      (x: unknown) => strings(x).filter(Boolean),
    );
  else if (type === "matching")
    core.pairs = (Array.isArray(q.pairs) ? q.pairs : []).map((x: any) => ({
      left: String(x?.left ?? "").trim(),
      right: String(x?.right ?? "").trim(),
    }));
  else if (type === "ordering") core.items = strings(q.items);
  else if (type === "wordbank") {
    core.answers = strings(q.answers);
    core.distractors = strings(q.distractors).filter(Boolean);
  }
  prepareQuestions([core]);
  const tags = (
    Array.isArray(q.tags) ? q.tags : String(q.tags ?? "").split(/[,،]/)
  )
    .map((x: unknown) =>
      String(x ?? "")
        .trim()
        .slice(0, 40),
    )
    .filter(Boolean);
  check(tags.length <= 10, "Use up to 10 tags", 400);
  return {
    ...core,
    id:
      typeof q.id === "string" && /^[a-z0-9-]{8,40}$/i.test(q.id)
        ? q.id
        : crypto.randomUUID(),
    difficulty: difficulties.includes(q.difficulty) ? q.difficulty : "",
    bloom: blooms.includes(q.bloom) ? q.bloom : "",
    tags: [...new Set(tags)] as string[],
    explanation: text(q.explanation, 2000),
    hint: text(q.hint, 500),
    passage: text(q.passage, 6000),
    html: formatted(q.html, 4000),
    passageHtml: formatted(q.passageHtml, 20000),
    audio: audioLink(q.audio),
    image: audioLink(q.image),
  };
}
export function cleanItems(list: unknown): BankItem[] {
  check(
    Array.isArray(list) && list.length <= MAX_BANK_ITEMS,
    "A bank holds up to " + MAX_BANK_ITEMS + " questions",
    400,
  );
  const seen = new Set<string>();
  return (list as unknown[]).map((q, i) => {
    try {
      const item = cleanItem(q);
      if (seen.has(item.id)) item.id = crypto.randomUUID();
      seen.add(item.id);
      return item;
    } catch (e: any) {
      e.message = "Question " + (i + 1) + ": " + e.message;
      throw e;
    }
  });
}
