// The printed Madani mushaf layout (King Fahd Complex, 15 lines a page),
// read from Quran.com's API: each word's glyph in that page's font and its
// line. Words are tied to the board's word numbers, which follow Tanzil's
// text (errors and marks are stored by them). Cached a day, within Quran
// Foundation's limit of a week; the fonts load in the browser from
// verses.quran.com and are not stored here.

export type MWord = {
  // Glyphs in the page's font (code_v1).
  g: string;
  // Board word keys "s:a:w" this word covers (usually one; two where
  // Tanzil splits a word, e.g. بعد ما).
  k?: string[];
  // A verse-end ornament: the verse "s:a".
  end?: string;
  // The word in plain Uthmani letters (for titles and screen readers).
  t?: string;
  // Its tajweed rules (the colour tajweed mushaf only).
  r?: string[];
};
export type MPage = { page: number; lines: { n: number; words: MWord[] }[] };

// Verses whose words Quran.com groups differently from Tanzil: for each of
// its words, the Tanzil word numbers it covers ([] = the verse number that
// its data lists as a word in 2:181). Found by aligning all 6236 verses
// (2026-12-23); every other verse matches word for word.
export const ALIGN: Record<string, number[][]> = {
  "2:181": [[1], [2], [3, 4], [5], [6], [7], [8], [9], [10], [11], [12], [13], [14], []],
  "8:6": [[1], [2], [3], [4, 5], [6], [7], [8], [9], [10], [11], [12]],
  "13:37": [[1], [2], [3], [4], [5], [6], [7], [8, 9], [10], [11], [12], [13], [14], [15], [16], [17], [18], [19], [20]],
  "37:130": [[1], [2], [3, 4]],
};

type QfWord = { position: number; char_type_name: string; line_number: number; code_v1?: string; code_v2?: string; text_uthmani: string; text_uthmani_tajweed?: string };
type QfVerse = { verse_key: string; words: QfWord[] };

export function toPage(page: number, verses: QfVerse[], code: "code_v1" | "code_v2" = "code_v1"): MPage {
  const lines = new Map<number, MWord[]>();
  for (const v of verses) {
    const align = ALIGN[v.verse_key];
    let i = 0;
    for (const w of v.words) {
      const out: MWord = { g: w[code] || "" };
      const asWord = w.char_type_name === "word";
      if (asWord) {
        const map = align ? align[i] : [i + 1];
        i++;
        if (map && map.length) {
          out.k = map.map((n) => v.verse_key + ":" + n);
          out.t = w.text_uthmani;
          const rules = [...new Set([...(w.text_uthmani_tajweed || "").matchAll(/class=([a-z_]+)/g)].map((m) => m[1]).filter((x) => x !== "custom"))];
          if (rules.length) out.r = rules;
        } else out.end = v.verse_key; // the verse number listed as a word
      } else if (w.char_type_name === "end") out.end = v.verse_key;
      else continue;
      (lines.get(w.line_number) || lines.set(w.line_number, []).get(w.line_number)!).push(out);
    }
  }
  return {
    page,
    lines: [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([n, words]) => ({ n, words })),
  };
}

// tajweed: the King Fahd Complex colour-coded tajweed mushaf (Quran.com's
// QCF V4 layout, mushaf 19), drawn with its colour fonts.
export async function madaniPage(page: number, tajweed = false): Promise<MPage> {
  const url =
    "https://api.qurancdn.com/api/qdc/verses/by_page/" +
    page +
    (tajweed
      ? "?words=true&word_fields=code_v2,line_number,text_uthmani,text_uthmani_tajweed,char_type_name,position&per_page=60&mushaf=19"
      : "?words=true&word_fields=code_v1,line_number,text_uthmani,char_type_name,position&per_page=60&mushaf=2");
  const r = await fetch(url, { next: { revalidate: 86400 } });
  if (!r.ok) throw new Error("Mushaf layout unavailable");
  const d = await r.json();
  return toPage(page, d.verses, tajweed ? "code_v2" : "code_v1");
}
