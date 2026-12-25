export type Row = { id: string; org: string; kind: string; [key: string]: any };
export type Question = {
  prompt: string;
  answer: string;
  wrong: string[];
  accept: string[];
  hint: string;
  feedback: string;
  group: string;
  media: string;
};
export type Content = {
  title: string;
  subject: string;
  level: string;
  age: string;
  visibility: string;
  seconds: number;
  points: number;
  tries: number;
  strict: boolean;
  questions: Question[];
};
export function norm(s: string, strict = false) {
  const t = s.normalize("NFC").toLowerCase().trim().replace(/\s+/gu, " ");
  return strict
    ? t
    : t.replace(/[\u0640\u064b-\u0652\u0670\u06d6-\u06ed]/gu, "");
}
export const modes = {
  match: ["Match up", "توصيل"],
  memory: ["Memory", "الذاكرة"],
  wheel: ["Spin the wheel", "عجلة الأسئلة"],
  boxes: ["Open the box", "افتح الصندوق"],
  cards: ["Flashcards", "بطاقات"],
  quiz: ["Multiple choice", "اختيار"],
  truth: ["True or false", "صح أم خطأ"],
  groups: ["Group sort", "تصنيف"],
  cross: ["Crossword", "كلمات متقاطعة"],
  search: ["Word search", "البحث عن كلمة"],
  spell: ["Anagram", "ترتيب الحروف"],
  write: ["Dictation", "إملاء"],
  sentence: ["Sentence builder", "ترتيب الجملة"],
  missing: ["Missing letter", "الحرف الناقص"],
  listen: ["Listen & choose", "استمع واختر"],
  balloon: ["Balloon pop", "فرقعة البالونات"],
  drag: ["Drag and drop", "السحب والإفلات"],
  picture: ["Image matching", "مطابقة الصورة"],
  finish: ["Complete the sentence", "أكمل الجملة"],
  battle: ["Word battle", "تحدّي الكلمات"],
  race: ["Car race", "سباق السيارات"],
  random: ["Random cards", "بطاقات عشوائية"],
  blanks: ["Missing word", "الكلمة الناقصة"],
  live: ["Live quiz", "مسابقة مباشرة"],
  team: ["Team quiz", "مسابقة الفرق"],
  fast: ["Fastest answer", "الأسرع"],
  relay: ["Team race", "سباق الفرق"],
};
export type Mode = keyof typeof modes;
export const live = ["live", "team", "fast", "relay", "battle"];
export const limits: Record<string, number[]> = {
  Free: [10, 20, 12, 10],
  "Teacher Pro": [60, 60, 30, 100],
  Academy: [250, 500, 80, 500],
  Enterprise: [2000, 5000, 200, 2000],
};
export const cleanWord = (s: string) => norm(s).replace(/\s/g, "");
export function allowed(q: Question[]) {
  const words = q.map((x) => cleanWord(x.answer));
  const distinct = new Set(words).size === words.length;
  return Object.keys(modes).filter((m) => {
    if (m === "picture") return q.every((x) => x.media.startsWith("image:"));
    if (m === "finish") return q.every((x) => x.answer.trim().includes(" "));
    if (["match", "memory"].includes(m)) return distinct;
    if (["groups"].includes(m))
      return (
        q.every((x) => x.group) && new Set(q.map((x) => x.group)).size >= 2
      );
    if (["search", "cross"].includes(m))
      return (
        distinct &&
        q.length <= 10 &&
        words.every((x) => /^[\p{L}]{2,10}$/u.test(x)) &&
        (m !== "cross" || crossword(words) !== null)
      );
    if (["spell", "missing"].includes(m))
      return (
        words.every((x) => x.length > 1) &&
        q.every((x) => !x.answer.includes(" "))
      );
    if (["sentence", "blanks"].includes(m))
      return q.every((x) => x.answer.trim().includes(" "));
    if (m === "listen" || m === "write")
      return q.every((x) => x.media.startsWith("audio:"));
    return true;
  });
}
// Rows and columns use logical order. Column zero is drawn at the right in Arabic.
export function crossword(words: string[]) {
  type Cell = { letter: string; dir: number; links: number[] };
  const map: Record<string, Cell> = {},
    starts: number[][] = [];
  const key = (r: number, c: number) => r + "," + c;
  const left = new Set(words.map((_, i) => i));
  function place(i: number, r: number, c: number, d: number) {
    const letters = Array.from(words[i]),
      at = (n: number) => key(r + d * n, c + (1 - d) * n);
    if (map[at(-1)] || map[at(letters.length)]) return false;
    let count = 0;
    for (let n = 0; n < letters.length; n++) {
      const cell = map[at(n)];
      if (cell) {
        if (
          cell.dir === d ||
          cell.links.length > 1 ||
          cell.letter !== letters[n]
        )
          return false;
        count++;
      } else
        for (let k of [-1, 1])
          if (map[key(r + d * n + k * (1 - d), c + (1 - d) * n + k * d)])
            return false;
    }
    if (!count && starts.length) return false;
    starts[i] = [r, c, d];
    left.delete(i);
    letters.forEach((letter, n) => {
      (map[at(n)] ??= { letter, dir: d, links: [] }).links.push(i);
    });
    return true;
  }
  place(
    words.indexOf([...words].sort((a, b) => b.length - a.length)[0]),
    0,
    0,
    0,
  );
  while (left.size) {
    const size = left.size;
    for (const i of left) {
      loop: for (const [pos, x] of Object.entries(map)) {
        const [r, c] = pos.split(",").map(Number);
        for (let n = 0; n < words[i].length; n++)
          if (
            words[i][n] === x.letter &&
            place(i, r - n * (1 - x.dir), c - n * x.dir, 1 - x.dir)
          )
            break loop;
      }
    }
    if (size === left.size) return null;
  }
  return { map, starts };
}
export const fresh = (): Question => ({
  prompt: "",
  answer: "",
  wrong: [],
  accept: [],
  hint: "",
  feedback: "",
  group: "",
  media: "",
});
export const blank = (): Content => ({
  title: "",
  subject: "Arabic",
  level: "A1",
  age: "All",
  visibility: "Private",
  seconds: 30,
  points: 100,
  tries: 3,
  strict: false,
  questions: [fresh(), fresh()],
});
