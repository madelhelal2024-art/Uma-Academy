// Following a reading word by word. Qur'anic text (between ﴿ and ﴾) is
// never marked, nor are punctuation marks standing alone.
export type Span = { from: number; to: number };
export function wordSpans(text: string): Span[] {
  const verses = [...text.matchAll(/﴿[^﴾]*﴾?/g)].map((m) => [m.index, m.index + m[0].length]);
  return [...text.matchAll(/\S+/g)]
    .map((m) => ({ from: m.index, to: m.index + m[0].length }))
    .filter((w) => /[\p{L}\p{N}]/u.test(text.slice(w.from, w.to)) && !verses.some(([a, b]) => w.from < b && w.to > a));
}
// How long a learner needs for a word: longer words take longer, and a
// sentence's end is a short rest. Vowel marks add nothing.
export function wordTime(word: string) {
  const letters = word.replace(/[^\p{L}\p{N}]/gu, "").length;
  return 260 + letters * 75 + (/[.!?؟:]$/.test(word) ? 450 : /[،,؛;]$/.test(word) ? 220 : 0);
}
