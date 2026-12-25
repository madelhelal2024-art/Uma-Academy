// Extra mushaf content for the lesson board, from Quran Foundation's public
// API (the source of the printed Madani layout already in use): the
// colour-coded tajweed text, tafsirs and translations. Only the sources
// listed here are served, and nothing from them reaches the page as HTML
// except the tajweed colour tags, rebuilt from an allow-list.
const API = "https://api.qurancdn.com/api/qdc/";

export const TAFSIRS: { k: string; ar: string; en: string }[] = [
  { k: "ar-tafsir-muyassar", ar: "التفسير الميسّر", en: "Al-Muyassar" },
  { k: "ar-tafseer-al-saddi", ar: "تفسير السعدي", en: "Al-Sa'di" },
  { k: "ar-tafsir-ibn-kathir", ar: "تفسير ابن كثير", en: "Ibn Kathir" },
  { k: "ar-tafsir-al-tabari", ar: "تفسير الطبري", en: "Al-Tabari" },
  { k: "ar-tafseer-al-qurtubi", ar: "تفسير القرطبي", en: "Al-Qurtubi" },
  { k: "ar-tafsir-al-baghawi", ar: "تفسير البغوي", en: "Al-Baghawi" },
  { k: "ar-tafsir-al-wasit", ar: "التفسير الوسيط (طنطاوي)", en: "Al-Wasit (Tantawi)" },
  { k: "en-tafisr-ibn-kathir", ar: "ابن كثير المختصر (إنجليزي)", en: "Ibn Kathir, abridged (English)" },
];
export const TRANSLATIONS: { k: string; lang: "en" | "fr" | "de"; name: string }[] = [
  { k: "20", lang: "en", name: "Saheeh International" },
  { k: "85", lang: "en", name: "M.A.S. Abdel Haleem" },
  { k: "31", lang: "fr", name: "Muhammad Hamidullah" },
  { k: "136", lang: "fr", name: "Montada Islamic Foundation" },
  { k: "27", lang: "de", name: "Frank Bubenheim & Nadeem Elyas" },
  { k: "208", lang: "de", name: "Abu Reda Muhammad ibn Ahmad" },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

// The tajweed text with only its colour tags, rebuilt and balanced.
export function cleanTajweed(raw: string): string {
  let out = "";
  const open: string[] = [];
  for (const part of String(raw || "").split(/(<[^>]*>)/)) {
    if (!part) continue;
    if (!part.startsWith("<")) {
      out += esc(decode(part));
      continue;
    }
    const tj = part.match(/^<tajweed\s+class=["']?([a-z_]{2,30})["']?\s*>$/i);
    const end = /^<span\s+class=["']?end["']?\s*>$/i.test(part);
    if (tj) {
      out += '<span class="tj tj-' + tj[1].toLowerCase() + '">';
      open.push("span");
    } else if (end) {
      out += '<span class="tj-end">';
      open.push("span");
    } else if (/^<\/(tajweed|span)\s*>$/i.test(part) && open.length) {
      out += "</span>";
      open.pop();
    }
    // Anything else is dropped.
  }
  return out + "</span>".repeat(open.length);
}
// Plain text with paragraph breaks (footnote markers removed).
export function plainText(raw: string): string {
  return decode(
    String(raw || "")
      .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, "")
      .replace(/<(br|\/?p|\/?h\d|\/div|\/li)[^>]*>/gi, "\n")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

async function get(path: string) {
  const r = await fetch(API + path, { next: { revalidate: 86400 } });
  if (!r.ok) throw new Error("Source unavailable");
  return r.json();
}

// One mushaf page (1-604) in the tajweed script.
export async function tajweedPage(page: number) {
  const d = await get("verses/by_page/" + page + "?fields=text_uthmani_tajweed&per_page=60");
  return {
    page,
    verses: (d.verses || []).map((v: any) => {
      const [s, a] = String(v.verse_key).split(":").map(Number);
      return { s, a, html: cleanTajweed(v.text_uthmani_tajweed) };
    }),
  };
}

export const validRef = (ref: string) => {
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(ref);
  return !!m && +m[1] >= 1 && +m[1] <= 114 && +m[2] >= 1 && +m[2] <= 286;
};
// One verse's tafsir and translation, from the listed sources only.
export async function explain(ref: string, tafsir?: string, translation?: string) {
  if (!validRef(ref)) throw Object.assign(new Error("Invalid verse"), { status: 400 });
  const tf = tafsir ? TAFSIRS.find((x) => x.k === tafsir) : undefined;
  const tr = translation ? TRANSLATIONS.find((x) => x.k === translation) : undefined;
  if ((tafsir && !tf) || (translation && !tr)) throw Object.assign(new Error("Unknown source"), { status: 400 });
  const [a, b] = await Promise.all([
    tf ? get("tafsirs/" + tf.k + "/by_ayah/" + ref) : null,
    tr ? get("verses/by_key/" + ref + "?translations=" + tr.k) : null,
  ]);
  return {
    ref,
    tafsir: tf && a ? { k: tf.k, ar: tf.ar, en: tf.en, text: plainText(a.tafsir?.text || "") } : null,
    translation: tr && b ? { k: tr.k, lang: tr.lang, name: tr.name, text: plainText(b.verse?.translations?.[0]?.text || "") } : null,
  };
}
