// The letter cards: the 28 letters and the hamza, their positional forms,
// short vowels, tanween and long vowels. Forms are written with a zero-width
// joiner (U+200D) so the font draws the joined shape on its own.
export type Letter = { ch: string; name: string; en: string; joins: boolean };

const ZWJ = "\u200D";
export const LETTERS: Letter[] = [
  ["ا", "ألف", "Alif", false], ["ب", "باء", "Ba", true], ["ت", "تاء", "Ta", true],
  ["ث", "ثاء", "Tha", true], ["ج", "جيم", "Jim", true], ["ح", "حاء", "Ha", true],
  ["خ", "خاء", "Kha", true], ["د", "دال", "Dal", false], ["ذ", "ذال", "Dhal", false],
  ["ر", "راء", "Ra", false], ["ز", "زاي", "Zay", false], ["س", "سين", "Sin", true],
  ["ش", "شين", "Shin", true], ["ص", "صاد", "Sad", true], ["ض", "ضاد", "Dad", true],
  ["ط", "طاء", "Ta (heavy)", true], ["ظ", "ظاء", "Za", true], ["ع", "عين", "Ayn", true],
  ["غ", "غين", "Ghayn", true], ["ف", "فاء", "Fa", true], ["ق", "قاف", "Qaf", true],
  ["ك", "كاف", "Kaf", true], ["ل", "لام", "Lam", true], ["م", "ميم", "Mim", true],
  ["ن", "نون", "Nun", true], ["ه", "هاء", "Ha (light)", true], ["و", "واو", "Waw", false],
  ["ي", "ياء", "Ya", true], ["ء", "همزة", "Hamza", false],
].map(([ch, name, en, joins]) => ({ ch, name, en, joins }) as Letter);

export type Cell = { text: string; label: string; en: string };

/** Positional forms. Letters that do not join the next one have no initial or
 *  medial shape of their own; the hamza on the line has only one shape. */
export function forms(l: Letter): Cell[] {
  const c = l.ch;
  if (c === "ء") return [{ text: c, label: "منفردة", en: "Isolated" }];
  if (!l.joins)
    return [
      { text: c, label: "منفردة", en: "Isolated" },
      { text: ZWJ + c, label: "متصلة من قبلها", en: "Joined before" },
    ];
  return [
    { text: c, label: "منفردة", en: "Isolated" },
    { text: c + ZWJ, label: "في الأول", en: "Initial" },
    { text: ZWJ + c + ZWJ, label: "في الوسط", en: "Medial" },
    { text: ZWJ + c, label: "في الآخر", en: "Final" },
  ];
}

const FATHA = "\u064E", DAMMA = "\u064F", KASRA = "\u0650", SUKUN = "\u0652";
/** Short vowels and sukun. The alif carries none: it is a long-vowel letter. */
export function vowels(l: Letter): Cell[] {
  if (l.ch === "ا") return [];
  const c = l.ch;
  return [
    { text: c + FATHA, label: "فتحة", en: "Fatha" },
    { text: c + KASRA, label: "كسرة", en: "Kasra" },
    { text: c + DAMMA, label: "ضمة", en: "Damma" },
    { text: c + SUKUN, label: "سكون", en: "Sukun" },
  ];
}

/** Tanween: fathatan is written with a supporting alif after most letters. */
export function tanween(l: Letter): Cell[] {
  if (l.ch === "ا") return [];
  const c = l.ch;
  return [
    { text: c + "\u064B" + (c === "ء" ? "" : "ا"), label: "تنوين فتح", en: "Tanween fath" },
    { text: c + "\u064D", label: "تنوين كسر", en: "Tanween kasr" },
    { text: c + "\u064C", label: "تنوين ضم", en: "Tanween damm" },
  ];
}

/** The three long vowels: alif after fatha, waw after damma, ya after kasra. */
export function madd(l: Letter): Cell[] {
  if (l.ch === "ا" || l.ch === "ء") return [];
  const c = l.ch;
  return [
    { text: c + FATHA + "ا", label: "مد بالألف", en: "Long a" },
    { text: c + DAMMA + "و", label: "مد بالواو", en: "Long u" },
    { text: c + KASRA + "ي", label: "مد بالياء", en: "Long i" },
  ];
}
