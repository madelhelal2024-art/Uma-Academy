"use client";
// The lesson board: a teacher opens it in a class and shares the screen.
// Three surfaces share one set of tools: a mushaf page, a letter card and
// blank pages. Each surface keeps its own drawing, marks and history.
import { TAFSIRS, TRANSLATIONS } from "../../lib/quranExtra";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import type { InkTool, Stroke } from "./Ink";
import { LETTERS, forms, madd, tanween, vowels, type Cell } from "../letters";
import "../board.css";
import { api } from "../../ui/api";
import { pdfjs } from "../../ui/PdfView";

const ownFile = (u?: string) => (u && /^\/api\/files\/[A-Za-z0-9_-]{1,80}$/.test(u) ? u : "");
// A picture as a JPEG small enough to upload (at most 2000px wide).
async function toJpeg(source: CanvasImageSource & { width: number; height: number }, max = 2000): Promise<Blob> {
  const k = Math.min(1, max / Math.max(source.width, source.height));
  const c = document.createElement("canvas");
  c.width = Math.round(source.width * k);
  c.height = Math.round(source.height * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(source, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), "image/jpeg", 0.86));
}
async function uploadPicture(blob: Blob, name: string): Promise<string> {
  const form = new FormData();
  form.append("file", new File([blob], name, { type: "image/jpeg" }));
  form.append("level", "Board");
  const d = await api(form);
  return "/api/files/" + d.fileId;
}
import { useRecite } from "./Recite";
import Madani, { loadPageFont } from "./Madani";
import { RULES } from "./tajweedRules";
import type { MPage, MWord } from "../../lib/mushaf";

const Ink = dynamic(() => import("./Ink"), { ssr: false });

type Lang = "ar" | "en";
type Mode = "quran" | "letters" | "blank";
type Tool = "point" | "rule" | "highlight" | "hide" | "error" | "pen" | "marker" | "text" | "eraser";
type Background = "plain" | "lines" | "guide" | "grid";
// Typed text is HTML over the page (not drawn on the canvas), so Arabic
// letters join and their vowel marks stay in place at every zoom.
// x, y: where the text starts (its right edge for Arabic, left for English).
// Texts from before ("anchor" missing) stay centred on their point.
type Note = { id: string; x: number; y: number; text: string; color: string; size: number; font?: string; anchor?: "start" };
// The direction of a text: its first letter decides.
const dirOf = (text: string): "rtl" | "ltr" | null => {
  const m = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]|[A-Za-z\u00C0-\u024F]/.exec(text);
  return m ? (/[A-Za-z\u00C0-\u024F]/.test(m[0]) ? "ltr" : "rtl") : null;
};
// Arabic grows to the left of its starting point, English to the right.
const placeOf = (n: Note, dir: "rtl" | "ltr"): React.CSSProperties =>
  n.anchor
    ? {
        left: n.x,
        top: n.y,
        transform: dir === "rtl" ? "translate(-100%, -50%)" : "translate(0, -50%)",
        textAlign: dir === "rtl" ? "right" : "left",
      }
    : { left: n.x, top: n.y };
type Surface = {
  strokes: Stroke[];
  marks: Record<string, "hl" | "hide">;
  notes?: Note[];
  bg?: Background;
  // A picture under the drawing (an uploaded image or a page of a PDF):
  // only the academy's own files are drawn.
  img?: string;
  // Where the picture sits on the page (page units); none: it fills the page.
  imgBox?: { x: number; y: number; w: number; h: number };
  // When it last changed (ms): the newer copy wins between device and server.
  t?: number;
};
type Learner = { id: string; name: string };
type RecError = { id: string; ref: string; type: string; page?: number; note: string; at: string };
type Group = { id: string; title: string; students: string[] };
type Record_ = { learners: Learner[]; groups?: Group[]; errors: RecError[]; place: { ref: string; page?: number; at: string } | null };
// Recitation error types (PRD Q3), stored in English, shown in either language.
const ERRORS: [string, string, string, string][] = [
  ["Memorization", "حفظ", "Memorization", "#b91c1c"],
  ["Vowels", "تشكيل", "Vowels", "#6d28d9"],
  ["Tajweed", "تجويد", "Tajweed", "#047857"],
  ["Articulation", "مخرج", "Articulation", "#1d4ed8"],
  ["Stopping", "وقف", "Stopping", "#b45309"],
];
const TEXT_SIZES: Record<number, number> = { 3: 24, 5: 34, 9: 50 };
// Fonts for typed text; Arial first, the default.
const FONTS: Record<string, [string, string, string]> = {
  arial: ["Arial", "Arial", 'Arial, "Board Naskh", sans-serif'],
  tahoma: ["Tahoma", "Tahoma", 'Tahoma, Arial, sans-serif'],
  times: ["Times New Roman", "Times New Roman", '"Times New Roman", Times, serif'],
  naskh: ["نسخ", "Naskh", '"Board Naskh", serif'],
  amiri: ["أميري", "Amiri", '"Board Quran", serif'],
};
// Texts written before fonts could be chosen keep the Naskh they had.
const fontOf = (n: { font?: string }) => FONTS[n.font || "naskh"]?.[2] || FONTS.arial[2];
type Verse = { s: number; a: number; t: string };
type Sura = { n: number; ayas: number; name: string; tname: string; page: number };

// The page is landscape, 16:9 like a shared screen: presenting fills the
// screen with no empty sides. Longer content (a dense mushaf page) makes the
// page taller, and presenting then shrinks it to fit.
const WIDTH = 1280;
const MIN_HEIGHT = 720;
const COLORS = ["#1f2937", "#c0392b", "#1d6fd1", "#15803d", "#b45309"];
const SIZES = [3, 5, 9];
const STORE = "ala-board-v1";

const words: Record<string, [string, string]> = {
  quran: ["المصحف", "Mushaf"],
  letters: ["الحروف", "Letters"],
  blank: ["سبورة", "Board"],
  point: ["تحديد", "Select"],
  rule: ["شرح التجويد", "Tajweed rules"],
  highlight: ["تمييز كلمة", "Highlight word"],
  hide: ["إخفاء للتسميع", "Hide to recite"],
  pen: ["قلم", "Pen"],
  marker: ["قلم تحديد", "Highlighter"],
  text: ["كتابة", "Text"],
  textHint: ["اكتب هنا…", "Type here…"],
  download: ["تحميل كصورة", "Download as image"],
  downloading: ["جارٍ التحميل…", "Preparing…"],
  downloadFailed: ["تعذّر تجهيز الصورة. أعد المحاولة.", "The image could not be made. Try again."],
  eraser: ["ممحاة", "Eraser"],
  undo: ["تراجع", "Undo"],
  redo: ["إعادة", "Redo"],
  clear: ["مسح الرسم", "Clear drawing"],
  zoomIn: ["تكبير", "Zoom in"],
  zoomOut: ["تصغير", "Zoom out"],
  present: ["وضع العرض", "Present"],
  leave: ["إنهاء العرض", "Exit presenting"],
  surah: ["السورة", "Surah"],
  ayah: ["الآية", "Ayah"],
  go: ["اذهب", "Go"],
  page: ["صفحة", "Page"],
  prev: ["الصفحة السابقة", "Previous page"],
  next: ["الصفحة التالية", "Next page"],
  hidePage: ["إخفاء الصفحة", "Hide page"],
  showAll: ["إظهار الكل", "Show all"],
  clearMarks: ["إزالة التمييز", "Clear highlights"],
  forms: ["أشكال الحرف", "Letter forms"],
  vowels: ["الحركات", "Short vowels"],
  tanween: ["التنوين", "Tanween"],
  madd: ["المدود", "Long vowels"],
  plain: ["بيضاء", "Plain"],
  lines: ["أسطر", "Lines"],
  guide: ["كراسة الخط", "Handwriting"],
  grid: ["شبكة", "Grid"],
  addPage: ["صفحة جديدة", "New page"],
  back: ["لوحة التحكم", "Dashboard"],
  source: ["نص القرآن من مشروع تنزيل، دون تعديل", "Quran text from the Tanzil Project, unmodified"],
  printedSource: ["رسم المصحف المدني: مجمع الملك فهد، عبر", "Madani mushaf script: King Fahd Complex, via"],
  layout: ["شكل الصفحة", "Page style"],
  layoutPrinted: ["المصحف المدني", "Printed mushaf"],
  layoutFlow: ["نص متصل", "Running text"],
  printedFailed: ["تعذّر تحميل المصحف المدني، فظهر النص المتصل.", "The printed mushaf could not load; showing the running text."],
  loading: ["جارٍ تحميل الصفحة…", "Loading the page…"],
  failed: ["تعذّر تحميل الصفحة. تحقق من الاتصال ثم أعد المحاولة.", "The page could not load. Check the connection and try again."],
  retry: ["إعادة المحاولة", "Try again"],
  saved: ["محفوظ على هذا الجهاز", "Saved on this device"],
  savedServer: ["محفوظ", "Saved"],
  savingServer: ["جارٍ الحفظ…", "Saving…"],
  offline: ["غير متصل · محفوظ على الجهاز وسيُرفع عند عودة الاتصال", "Offline · kept on this device, sent when back online"],
  student: ["الطالب", "Learner"],
  noStudent: ["بدون طالب", "No learner"],
  error: ["تسجيل خطأ", "Mark an error"],
  pickStudent: ["اختر الطالب أولًا لتسجيل أخطائه.", "Choose the learner first to record errors."],
  errorsOf: ["أخطاء هذه الكلمة", "Errors on this word"],
  note: ["ملاحظة (اختياري)", "Note (optional)"],
  close: ["إغلاق", "Close"],
  remove: ["حذف", "Remove"],
  record: ["سجل الطالب", "Learner record"],
  lastPlace: ["آخر موضع", "Last place"],
  resume: ["استكمال", "Resume"],
  today: ["أخطاء اليوم", "Today's errors"],
  repeated: ["الأخطاء المتكررة", "Repeated errors"],
  noErrors: ["لا أخطاء مسجلة بعد.", "No errors recorded yet."],
  total: ["المجموع", "Total"],
  word: ["الكلمة", "word"],
  card: ["البطاقة", "Card"],
  trace: ["التتبع", "Tracing"],
  traceHint: ["اختر القلم وتتبّع الحرف بالإصبع أو القلم أو الفأرة.", "Pick the pen and trace the letter with a finger, stylus or mouse."],
  noVowel: ["الألف لا تحمل حركة؛ هي حرف مد.", "Alif carries no vowel: it is a long-vowel letter."],
  color: ["اللون", "Colour"],
  font: ["الخط", "Font"],
  move: ["اسحب لتحريك النص", "Drag to move the text"],
  panel: ["لوحة الخيارات", "Options panel"],
  tabMushaf: ["المصحف", "Mushaf"],
  tabRecite: ["التلاوة", "Recitation"],
  tabStudent: ["الطالب", "Learner"],
  tabPage: ["الصفحة", "Page"],
  layoutTajweed: ["مصحف التجويد", "Tajweed mushaf"],
  tajweedFailed: ["تعذّر تحميل مصحف التجويد، فظهر النص المتصل.", "The tajweed mushaf could not load; showing the running text."],
  tajweedNote: ["في مصحف التجويد: القلم والتمييز والكتابة متاحة؛ تمييز الكلمات وتسجيل الأخطاء في النص المتصل والمصحف المدني.", "In the tajweed mushaf the pen, highlighter and text work; marking words and errors is in the running text and the printed mushaf."],
  explainTitle: ["التفسير والترجمة", "Tafsir and translation"],
  tafsir: ["التفسير", "Tafsir"],
  translation: ["الترجمة", "Translation"],
  none: ["بدون", "None"],
  prevAyah: ["الآية السابقة", "Previous verse"],
  nextAyah: ["الآية التالية", "Next verse"],
  explainLoading: ["جارٍ التحميل…", "Loading…"],
  explainFailed: ["تعذّر تحميل التفسير أو الترجمة.", "The tafsir or translation could not load."],
  hideExplain: ["إخفاء", "Hide"],
  smaller: ["تصغير الخط", "Smaller text"],
  bigger: ["تكبير الخط", "Bigger text"],
  sources: ["المصادر", "Sources"],
  zoomLabel: ["نسبة التكبير", "Zoom"],
  media: ["صور وملفات", "Pictures and files"],
  uploadImage: ["رفع صورة", "Upload a picture"],
  uploadPdf: ["رفع ملف PDF للكتابة عليه", "Upload a PDF to write on"],
  removeImage: ["إزالة الصورة من الصفحة", "Remove the picture"],
  googleSearch: ["بحث صور Google", "Search Google Images"],
  searchHint: ["ابحث عن صورة…", "Search for a picture…"],
  pasteHint: ["يفتح البحث في نافذة جديدة؛ انسخ الصورة ثم الصقها هنا (Ctrl+V) أو ارفعها.", "Search opens in a new tab; copy a picture and paste it here (Ctrl+V), or upload it."],
  uploading: ["جارٍ الرفع…", "Uploading…"],
  uploadFailed: ["تعذّر الرفع. أعد المحاولة.", "The upload failed. Try again."],
  pdfFirst: ["أُضيفت أول ٤٠ صفحة من الملف.", "The file's first 40 pages were added."],
  sendTitle: ["إرسال السبورة للطلاب", "Send the board to learners"],
  group: ["المجموعة", "Group"],
  allMine: ["كل طلابي", "All my learners"],
  sendLabel: ["عنوان (اختياري)", "Title (optional)"],
  sendNow: ["إرسال الصفحة الحالية", "Send this page"],
  sending: ["جارٍ الإرسال…", "Sending…"],
  sent: ["أُرسلت إلى {n} من الطلاب.", "Sent to {n} learners."],
  sendHint: ["أزل العلامة عن أي طالب لا تريد الإرسال إليه. تظهر الصفحة للطالب في «السبورة» بلوحته.", "Untick anyone who should not get it. Learners find it under Board in their dashboard."],
  noLearners: ["لا يوجد طلاب مسجّلون في مقرراتك بعد.", "No learners are enrolled in your courses yet."],
  english: ["الإنجليزية", "English"],
  french: ["الفرنسية", "French"],
  german: ["الألمانية", "German"],
  size: ["السُّمك", "Thickness"],
};

// Arabic-Indic digits for verse markers and page numbers.
const digits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]);
// Tokens that are only marks (pause marks, rub el hizb, sajdah) are not words.
const isWord = (t: string) => /[\u0621-\u064A\u0671-\u06D3]/.test(t);

export default function Board({
  lang: startLang,
  user,
  embedded = false,
}: {
  lang: Lang;
  user: string;
  // Inside the dashboard: it fills the page area and follows the
  // dashboard's language; present mode still takes the whole screen.
  embedded?: boolean;
}) {
  const [lang, setLang] = useState<Lang>(startLang);
  useEffect(() => {
    if (embedded) setLang(startLang);
  }, [embedded, startLang]);
  const t = (k: keyof typeof words) => words[k][lang === "ar" ? 0 : 1];
  const [mode, setMode] = useState<Mode>("quran");
  const [tool, setTool] = useState<Tool>("point");
  // The tajweed rules of the word tapped with the rules tool.
  const [ruleCard, setRuleCard] = useState<{ word: string; rules: string[] } | null>(null);
  // How much of the width the mushaf takes beside the tafsir (%), kept.
  const [splitAt, setSplitAt] = useState(55);
  useEffect(() => {
    const n = Number(localStorage.getItem("ala-board-split"));
    if (n >= 25 && n <= 75) setSplitAt(n);
  }, []);
  const setSplit = (v: number) => {
    const n = Math.max(25, Math.min(75, v));
    setSplitAt(n);
    try {
      localStorage.setItem("ala-board-split", String(Math.round(n)));
    } catch {}
  };
  const [color, setColor] = useState(COLORS[1]);
  const [size, setSize] = useState(SIZES[1]);
  const [font, setFont] = useState("arial");
  const [zoom, setZoom] = useState(1);
  const [presenting, setPresenting] = useState(false);
  // Where each surface is.
  const [page, setPage] = useState(1);
  const [letter, setLetter] = useState(1);
  const [blank, setBlank] = useState(1);
  const [blankCount, setBlankCount] = useState(1);
  // Mushaf data.
  const [suras, setSuras] = useState<Sura[]>([]);
  // The mushaf as printed (two facing Madani pages in the King Fahd Complex
  // font), or the text running freely. The printed layout is the default;
  // if its font or layout cannot load, the running text is shown instead.
  const [layout, setLayout] = useState<"madani" | "flow" | "tajweed">("madani");
  useEffect(() => {
    try {
      const saved = localStorage.getItem("ala-board-layout");
      if (saved === "flow" || saved === "tajweed") setLayout(saved);
    } catch {}
  }, []);
  // The tajweed mushaf: one page of colour-coded text (cleaned on the server).
  const [tajweed, setTajweed] = useState<{ page: number; verses: { s: number; a: number; html: string }[] } | null>(null);
  const [tajweedFailed, setTajweedFailed] = useState(false);
  // Tafsir and translation of one verse, from the listed sources.
  const [tafsirPick, setTafsirPick] = useState("");
  const [trPick, setTrPick] = useState("");
  useEffect(() => {
    try {
      setTafsirPick(localStorage.getItem("ala-board-tafsir") || "");
      setTrPick(localStorage.getItem("ala-board-tr") || "");
    } catch {}
  }, []);
  const [focusRef, setFocusRef] = useState("");
  const [explainOpen, setExplainOpen] = useState(true);
  // The tafsir's text size, kept on this device.
  const [explainSize, setExplainSize] = useState(22);
  useEffect(() => {
    const n = Number(localStorage.getItem("ala-board-tafsir-size"));
    if (n >= 14 && n <= 44) setExplainSize(n);
  }, []);
  const sizeBy = (d: number) =>
    setExplainSize((n) => {
      const v = Math.max(14, Math.min(44, n + d));
      try {
        localStorage.setItem("ala-board-tafsir-size", String(v));
      } catch {}
      return v;
    });
  const [explained, setExplained] = useState<{ ref: string; tafsir: { ar: string; en: string; text: string } | null; translation: { name: string; text: string; lang: string } | null } | null>(null);
  const [explainState, setExplainState] = useState<"" | "loading" | "failed">("");
  const [sideTab, setSideTab] = useState<"main" | "recite" | "student">("main");
  const [showSources, setShowSources] = useState(false);
  const [zoomText, setZoomText] = useState<string | null>(null);
  const [madani, setMadani] = useState<MPage[] | null>(null);
  const [madaniFailed, setMadaniFailed] = useState(false);
  const [basmalaText, setBasmalaText] = useState("");
  const [starts, setStarts] = useState<[number, number][]>([]);
  const [verses, setVerses] = useState<Verse[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [ayah, setAyah] = useState("");
  const [height, setHeight] = useState(MIN_HEIGHT);
  const [editing, setEditing] = useState<Note | null>(null);
  // While typing: the box's direction follows the first letter typed (the
  // board's language before that), and its width follows the text.
  const [editDir, setEditDir] = useState<"rtl" | "ltr">("rtl");
  useEffect(() => {
    if (editing) setEditDir(dirOf(editing.text) || (lang === "ar" ? "rtl" : "ltr"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id]);
  const fitEdit = (el: HTMLTextAreaElement) => {
    el.style.width = "0";
    el.style.width = Math.max(160, el.scrollWidth + 4) + "px";
  };
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const sheetBox = useRef<HTMLDivElement>(null);
  // Drawings and marks of every surface, with their undo history.
  const [surfaces, setSurfaces] = useState<Record<string, Surface>>({});
  const history = useRef<Record<string, { past: Surface[]; future: Surface[] }>>({});
  const [, tick] = useState(0);
  const sheet = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  // Letters: the card, or the page for tracing the letter (A2).
  const [letterView, setLetterView] = useState<"card" | "trace">("card");
  // The Madani and the colour tajweed mushaf share the printed page; the
  // running tajweed text is only a fallback when its page cannot load.
  const colored = layout === "tajweed";
  const printed = (layout === "madani" || colored) && !madaniFailed;
  // Facing pages: the odd page on the right, as in a printed mushaf.
  // With the tafsir beside it, the printed mushaf shows one page, not two.
  const splitOn = mode === "quran" && !!(tafsirPick || trPick) && explainOpen;
  const single = printed && splitOn;
  const spread = printed && !single ? (page % 2 ? page : page - 1) : page;
  const shown = printed && !single ? [spread, spread + 1].filter((n) => n <= 604) : [page];
  const tajweedOn = colored && madaniFailed && !tajweedFailed;
  const key =
    mode === "quran"
      ? (single ? "qs" : printed ? (colored ? "qc" : "qm") : tajweedOn ? "qt" : "q") + spread
      : mode === "letters"
        ? (letterView === "trace" ? "t" : "l") + letter
        : "b" + blank;
  const current: Surface = surfaces[key] || { strokes: [], marks: {} };
  const storeKey = STORE + ":" + user;
  // Start the font and the surah list early (deduplicated by React).
  preload("/board/fonts/amiri-quran.woff2", { as: "font", type: "font/woff2", crossOrigin: "" });
  preload("/board/quran/index.json", { as: "fetch", crossOrigin: "" });

  // The learner the board is for ("" = none). Each learner has their own
  // board: kept on this device and on the server, the newer copy of each
  // page winning, so a dropped connection or another device loses nothing.
  const [student, setStudent] = useState<string | null>(null);
  const [learners, setLearners] = useState<Learner[]>([]);
  // Sending the board to learners: a group (or all), less anyone left out.
  const [groups, setGroups] = useState<Group[]>([]);
  const [sendGroup, setSendGroup] = useState("");
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [sendTitle, setSendTitle] = useState("");
  const [sendState, setSendState] = useState("");
  const [record, setRecord] = useState<Record_ | null>(null);
  const [sync, setSync] = useState<"local" | "saving" | "saved" | "offline">("local");
  const dirty = useRef<Set<string>>(new Set());
  const surfacesRef = useRef(surfaces);
  surfacesRef.current = surfaces;
  const flushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const localKey = (st: string) => storeKey + ":" + (st || "none");

  // Which learner: the last one chosen here, if the teacher still teaches them.
  useEffect(() => {
    let last = "";
    try {
      last = localStorage.getItem(storeKey + ":last") || "";
    } catch {}
    api({ action: "boardRecord", student: "" })
      .then((r: Record_) => {
        setLearners(r.learners);
        setGroups(r.groups || []);
        setStudent(r.learners.some((x) => x.id === last) ? last : "");
      })
      .catch(() => setStudent(last));
  }, [storeKey]);

  const flush = useCallback(async () => {
    if (student === null) return;
    const keys = [...dirty.current];
    if (!keys.length) return;
    const sent: Record<string, Surface | undefined> = {};
    const pages: Record<string, Surface | null> = {};
    for (const k of keys) {
      sent[k] = surfacesRef.current[k];
      pages[k] = sent[k] || null;
    }
    setSync("saving");
    try {
      await api({ action: "boardSave", student, pages });
      for (const k of keys) if (surfacesRef.current[k] === sent[k]) dirty.current.delete(k);
      setSync(dirty.current.size ? "saving" : "saved");
      if (dirty.current.size) flushTimer.current = setTimeout(flush, 1200);
    } catch {
      setSync("offline");
      flushTimer.current = setTimeout(flush, 15000);
    }
  }, [student]);
  const schedule = () => {
    clearTimeout(flushTimer.current);
    flushTimer.current = setTimeout(flush, 1200);
  };

  // Open a learner's board: this device's copy at once, then the server's.
  useEffect(() => {
    if (student === null) return;
    history.current = {};
    dirty.current = new Set();
    let saved: any = null;
    try {
      saved = JSON.parse(
        localStorage.getItem(localKey(student)) ||
          // Boards kept before learners were chosen belong to "no learner".
          (student === "" ? localStorage.getItem(storeKey) : null) ||
          "null",
      );
      localStorage.setItem(storeKey + ":last", student);
    } catch {}
    setSurfaces(saved?.surfaces || {});
    if (saved?.mode) setMode(saved.mode);
    if (saved?.page) setPage(saved.page);
    if (saved?.letter) setLetter(saved.letter);
    if (saved?.blankCount) setBlankCount(saved.blankCount);
    let live = true;
    api({ action: "boardLoad", student })
      .then(({ pages }: { pages: Record<string, { data: Surface; t: number }> }) => {
        if (!live) return;
        setSurfaces((mine) => {
          const merged = { ...mine };
          for (const [k, v] of Object.entries(pages || {}))
            if (!merged[k] || (merged[k].t || 0) < v.t) merged[k] = { ...v.data, t: v.t };
          // Pages changed here and not yet on the server go up now.
          for (const k of Object.keys(merged))
            if (!pages?.[k] || (merged[k].t || 0) > pages[k].t) dirty.current.add(k);
          return merged;
        });
        setSync("saved");
        schedule();
      })
      .catch(() => live && setSync("offline"));
    if (student)
      api({ action: "boardRecord", student })
        .then((r: Record_) => live && setRecord(r))
        .catch(() => {});
    else setRecord(null);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student]);
  // This device's copy, written as the teacher works.
  useEffect(() => {
    if (student === null) return;
    const id = setTimeout(() => {
      try {
        localStorage.setItem(
          localKey(student),
          JSON.stringify({ surfaces, mode, page, letter, blankCount }),
        );
      } catch {}
    }, 500);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surfaces, mode, page, letter, blankCount, student]);
  useEffect(() => () => clearTimeout(flushTimer.current), []);
  // Leaving or hiding the page (closing the tab, switching apps on a
  // tablet): send what is not saved yet, with a request that outlives the
  // page. Large pages that do not fit stay on this device and go next time.
  useEffect(() => {
    const send = () => {
      if (student === null || !dirty.current.size) return;
      const pages: Record<string, Surface | null> = {};
      for (const k of dirty.current) pages[k] = surfacesRef.current[k] || null;
      const body = JSON.stringify({ action: "boardSave", student, pages });
      if (body.length > 60000) return;
      fetch("/api/academy", {
        method: "POST",
        keepalive: true,
        headers: { "content-type": "application/json", "X-Academy": "1" },
        body,
      }).catch(() => {});
    };
    const hidden = () => document.visibilityState === "hidden" && send();
    addEventListener("pagehide", send);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      removeEventListener("pagehide", send);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [student]);

  useEffect(() => {
    fetch("/board/quran/index.json")
      .then((r) => r.json())
      .then((d) => {
        setSuras(d.suras);
        setStarts(d.pages);
        setBasmalaText(d.basmala || "");
      })
      .catch(() => setFailed(true));
  }, []);
  // Only the latest request draws: a slower answer for pages the teacher has
  // already left must not replace the pages now asked for.
  const latestLoad = useRef(0);
  const loadPage = useCallback((list: number[], withLayout: boolean, tajweedFont = false) => {
    const ticket = ++latestLoad.current;
    setVerses(null);
    setMadani(null);
    setFailed(false);
    // The pages are drawn once their text and fonts are all here, so the
    // words never reflow from a fallback font (no layout shift).
    const text = Promise.all(
      list.map((n) =>
        fetch("/board/quran/" + String(n).padStart(3, "0") + ".json").then((r) => {
          if (!r.ok) throw new Error();
          return r.json();
        }),
      ),
    );
    const layoutData = withLayout
      ? Promise.all(
          list.map((n) =>
            Promise.all([
              fetch("/api/mushaf/" + n + (tajweedFont ? "?tajweed=1" : "")).then((r) => {
                if (!r.ok) throw new Error();
                return r.json() as Promise<MPage>;
              }),
              loadPageFont(n, tajweedFont),
            ]).then(([d]) => d),
          ),
        ).catch(() => null)
      : Promise.resolve(null);
    Promise.all([text, layoutData, document.fonts?.load('36px "Board Quran"').catch(() => null)])
      .then(([pages, mp]) => {
        if (ticket !== latestLoad.current) return;
        if (withLayout && !mp) setMadaniFailed(true);
        setMadani(mp);
        setVerses(pages.flatMap((d: { verses: Verse[] }) => d.verses));
      })
      .catch(() => ticket === latestLoad.current && setFailed(true));
  }, []);
  useEffect(() => {
    if (mode === "quran") loadPage(shown, printed, colored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, spread, printed, single, colored, loadPage]);
  useEffect(() => {
    // The running tajweed text: only when the colour page cannot load.
    if (mode !== "quran" || layout !== "tajweed" || !madaniFailed) return;
    let live = true;
    setTajweed(null);
    fetch("/api/mushaf/tajweed/" + page)
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((d) => live && setTajweed(d))
      .catch(() => live && setTajweedFailed(true));
    return () => {
      live = false;
    };
  }, [mode, layout, page, madaniFailed]);
  // The verse the tafsir and translation are for: the one chosen, the one
  // reciting, or the first on the page.
  useEffect(() => {
    if (!tafsirPick && !trPick) return setExplained(null);
    const ref = focusRef || (verses?.[0] ? verses[0].s + ":" + verses[0].a : "");
    if (!ref) return;
    let live = true;
    setExplainState("loading");
    const q = new URLSearchParams({ ref });
    if (tafsirPick) q.set("tafsir", tafsirPick);
    if (trPick) q.set("tr", trPick);
    fetch("/api/mushaf/explain?" + q)
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((d) => {
        if (!live) return;
        setExplained(d);
        setExplainState("");
      })
      .catch(() => live && setExplainState("failed"));
    return () => {
      live = false;
    };
  }, [focusRef, tafsirPick, trPick, verses]);

  // Fit the page to the screen width; the teacher can zoom from there.
  const fit = useCallback((whole?: boolean) => {
    const el = stage.current;
    // With the tafsir beside the page, the page has its own column.
    const w = (el?.querySelector(".bd-split-main") as HTMLElement | null)?.clientWidth || el?.clientWidth || WIDTH;
    if ((presenting || whole === true) && el) {
      // Presenting: the whole page on screen, nothing to scroll.
      const pager = (el.querySelector(".bd-pager") as HTMLElement | null)?.offsetHeight || 0;
      // The stage's padding (12 + 12), the gap under the pager (10) and a
      // little air: what is left is for the page.
      const h = el.clientHeight - pager - (pager ? 10 : 0) - 32;
      setZoom(Math.max(0.2, Math.min((w - 32) / WIDTH, h / height)));
      return;
    }
    setZoom(Math.min(1.25, Math.max(0.3, (w - 24) / WIDTH)));
    // Only presenting fits the height; otherwise a new page keeps the zoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting, presenting ? height : 0]);
  // Opening or closing the tafsir beside the page fits the page to its column.
  useEffect(() => {
    requestAnimationFrame(() => fit(splitOn));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [splitOn]);
  // The board's own width (inside the dashboard it is not the screen's):
  // below 1000px the side panel becomes a drawer, below 700px the tools
  // sit in one scrolling row.
  const root = useRef<HTMLDivElement>(null);
  // Whether the board fills the screen (its own button, or presenting).
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const on = () => setIsFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const [width, setWidth] = useState(1200);
  const narrow = width < 1000,
    compact = width < 700;
  const [side, setSide] = useState(true);
  // Measured before the first paint, so the layout does not jump.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => setSide(!narrow), [narrow]);
  // Fit the page whenever the space for it changes (first fit before paint).
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    fit();
    // Re-fit only when the area itself changes size (window, side panel,
    // presenting), not when zooming in adds scroll bars inside it: that
    // was undoing every zoom in.
    let last = el.offsetWidth + "x" + el.offsetHeight;
    const ro = new ResizeObserver(() => {
      const now = el.offsetWidth + "x" + el.offsetHeight;
      if (now === last) return;
      last = now;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);
  const closeOnNarrow = () => narrow && setSide(false);
  // The drawing layer covers the whole page, however long it is.
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeight(Math.max(MIN_HEIGHT, el.scrollHeight)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  const changeAt = (at: string, next: (s: Surface) => Surface) => {
    setSurfaces((all) => {
      const before = all[at] || { strokes: [], marks: {} };
      const h = (history.current[at] ||= { past: [], future: [] });
      h.past.push(before);
      if (h.past.length > 100) h.past.shift();
      h.future = [];
      return { ...all, [at]: { ...next(before), t: Date.now() } };
    });
    dirty.current.add(at);
    schedule();
    tick((n) => n + 1);
  };
  const change = (next: (s: Surface) => Surface) => changeAt(key, next);
  // Pictures and PDFs on the board: an image on this page, or each PDF page
  // on a new page after the last one.
  const [busy, setBusy] = useState("");
  const [search, setSearch] = useState("");
  const putImage = async (file: Blob, name = "board.jpg") => {
    setBusy(t("uploading"));
    setNotice("");
    try {
      const bmp = await createImageBitmap(file);
      const url = await uploadPicture(await toJpeg(bmp), name.replace(/\.[^.]+$/, "") + ".jpg");
      change((s) => ({ ...s, img: url }));
    } catch (e: any) {
      setNotice(e?.message || t("uploadFailed"));
    } finally {
      setBusy("");
    }
  };
  const putPdf = async (file: File) => {
    setNotice("");
    try {
      const lib = await pdfjs();
      const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
      const count = Math.min(doc.numPages, 40);
      const first = blankCount + 1;
      for (let n = 1; n <= count; n++) {
        setBusy(t("uploading") + " " + n + "/" + count);
        const pg = await doc.getPage(n);
        const vp0 = pg.getViewport({ scale: 1 });
        const vp = pg.getViewport({ scale: Math.min(3, 1800 / Math.max(vp0.width, vp0.height)) });
        const c = document.createElement("canvas");
        c.width = Math.round(vp.width);
        c.height = Math.round(vp.height);
        await pg.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
        const url = await uploadPicture(await toJpeg(c), file.name.replace(/\.pdf$/i, "") + "-" + n + ".jpg");
        changeAt("b" + (first + n - 1), (s) => ({ ...s, img: url }));
        setBlankCount(first + n - 1);
      }
      setMode("blank");
      setBlank(first);
      if (doc.numPages > count) setNotice(t("pdfFirst"));
    } catch (e: any) {
      setNotice(e?.message || t("uploadFailed"));
    } finally {
      setBusy("");
    }
  };
  // Paste a picture (copied from a browser or a screenshot) onto the board.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (mode !== "blank" || (e.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]")) return;
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
      const f = item?.getAsFile();
      if (!f) return;
      e.preventDefault();
      putImage(f, "pasted.jpg");
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, key]);
  const step = (dir: "undo" | "redo") => {
    const h = history.current[key];
    if (!h) return;
    const from = dir === "undo" ? h.past : h.future;
    const to = dir === "undo" ? h.future : h.past;
    const target = from.pop();
    if (!target) return;
    setSurfaces((all) => {
      to.push(all[key] || { strokes: [], marks: {} });
      return { ...all, [key]: { ...target, t: Date.now() } };
    });
    dirty.current.add(key);
    schedule();
    tick((n) => n + 1);
  };
  const h = history.current[key];

  // Keyboard: Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z, arrows for mushaf pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,select,textarea")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        step(e.shiftKey ? "redo" : "undo");
      } else if (mode === "quran" && e.key === "ArrowLeft") turn((p) => Math.min(604, p + (printed ? 2 : 1)));
      else if (mode === "quran" && e.key === "ArrowRight") turn((p) => Math.max(1, p - (printed ? 2 : 1)));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Download the page as a picture: the browser draws the same page that is
  // on screen (text, marks, writing and drawing), at twice its size.
  // The board as a picture (the same as the download).
  const capture = async (): Promise<Blob> => {
    const el = sheetBox.current!;
    el.classList.add("exporting");
    try {
      const { toBlob } = await import("html-to-image");
      const opts = {
        width: WIDTH,
        height,
        pixelRatio: 1.5,
        cacheBust: false,
        style: { transform: "none", boxShadow: "none", borderRadius: "0" },
        filter: (n: HTMLElement) => !n.classList?.contains("bd-catch") && !n.classList?.contains("bd-note-grip"),
      };
      await toBlob(el, opts);
      const blob = await toBlob(el, opts);
      if (!blob) throw new Error("empty");
      return toJpeg(await createImageBitmap(blob), 2400);
    } finally {
      el.classList.remove("exporting");
    }
  };
  const sendTo = groups.find((g) => g.id === sendGroup)?.students || learners.map((x) => x.id);
  const chosen = sendTo.filter((id) => !leftOut.includes(id));
  const sendBoard = async () => {
    if (!chosen.length) return;
    setSendState(t("sending"));
    try {
      const url = await uploadPicture(await capture(), "board.jpg");
      const label =
        sendTitle.trim() ||
        (mode === "quran" ? (sura ? "سورة " + sura.name + " · " : "") + t("page") + " " + shown.join("–") : mode === "letters" ? t("letters") + " · " + LETTERS[letter - 1].ch : t("blank") + " " + blank);
      await api({ action: "boardSend", file: url.split("/").pop(), students: chosen, course: sendGroup || undefined, title: label });
      setSendState(t("sent").replace("{n}", String(chosen.length)));
      setSendTitle("");
    } catch (e: any) {
      setSendState(e?.message || t("uploadFailed"));
    }
  };
  const download = async () => {
    const el = sheetBox.current;
    if (!el || saving) return;
    setSaving(true);
    setNotice("");
    // The sources line is shown only in the picture (as the text's terms ask).
    el.classList.add("exporting");
    try {
      const { toBlob } = await import("html-to-image");
      const opts = {
        width: WIDTH,
        height,
        pixelRatio: 2,
        cacheBust: false,
        style: { transform: "none", boxShadow: "none", borderRadius: "0" },
        filter: (n: HTMLElement) => !n.classList?.contains("bd-catch") && !n.classList?.contains("bd-note-grip"),
      };
      // Safari can miss fonts on the first pass; the second is complete.
      await toBlob(el, opts);
      const blob = await toBlob(el, opts);
      if (!blob) throw new Error("empty");
      const url = URL.createObjectURL(blob);
      // Latin file names: some browsers drop names in Arabic letters.
      const name =
        mode === "quran"
          ? (shown.length > 1 ? "mushaf-pages-" : "mushaf-page-") + shown.map((n) => String(n).padStart(3, "0")).join("-")
          : mode === "letters"
            ? "letter-" + LETTERS[letter - 1].en.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "")
            : "board-" + blank;
      const a = document.createElement("a");
      a.href = url;
      a.download = name + ".png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch {
      setNotice(t("downloadFailed"));
    } finally {
      el.classList.remove("exporting");
      setSaving(false);
    }
  };
  // Page turns the teacher makes (not the recitation's) move the learner's
  // last place.
  const userNav = useRef(false);
  const turn = (to: number | ((p: number) => number)) => {
    userNav.current = true;
    setPage(to);
  };
  useEffect(() => {
    userNav.current = false;
  }, [student]);
  useEffect(() => {
    if (!student || mode !== "quran" || !verses?.length || !userNav.current) return;
    // The start of the page the teacher opened (not of the two-page spread).
    const [fs, fa] = starts[page - 1] || [verses[0].s, verses[0].a];
    const ref = fs + ":" + fa;
    if (record?.place?.ref === ref) return;
    // Saved a moment after the page settles; switching to letters or the
    // blank board meanwhile does not cancel it (only another page turn does).
    const id = setTimeout(() => {
      api({ action: "recitePlace", student, ref, page })
        .then((r: Record_) => setRecord(r))
        .catch(() => {});
    }, 1500);
    return () => clearTimeout(id);
    // The page counts too: both pages of a spread share the same verses.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verses, page, student]);

  // Recitation errors (Q3): tap a word with the error tool, choose the type.
  const [errMenu, setErrMenu] = useState<{ k: string; x: number; y: number; word: string } | null>(null);
  const [errNote, setErrNote] = useState("");
  const [errBusy, setErrBusy] = useState(false);
  const errorsByRef = useMemo(() => {
    const m: Record<string, RecError[]> = {};
    for (const e of record?.errors || []) (m[e.ref] ||= []).push(e);
    return m;
  }, [record]);
  const openError = (k: string, el?: HTMLElement) => {
    if (!student) {
      setNotice(t("pickStudent"));
      return;
    }
    const r = el?.getBoundingClientRect();
    setErrNote("");
    setErrMenu({ k, x: r ? r.left + r.width / 2 : 200, y: r ? r.bottom + 8 : 200, word: el?.dataset.text || el?.textContent || "" });
  };
  const saveError = async (type: string) => {
    if (!errMenu || !student) return;
    setErrBusy(true);
    try {
      setRecord(await api({ action: "recite", student, ref: errMenu.k, category: type, page, body: errNote }));
      setErrMenu(null);
    } catch (e: any) {
      setNotice(e?.message || t("offline"));
    } finally {
      setErrBusy(false);
    }
  };
  const removeError = async (id: string) => {
    setErrBusy(true);
    try {
      setRecord(await api({ action: "unrecite", id, student }));
    } catch (e: any) {
      setNotice(e?.message || t("offline"));
    } finally {
      setErrBusy(false);
    }
  };
  const errorLabel = (type: string) => {
    const e = ERRORS.find((x) => x[0] === type);
    return e ? (lang === "ar" ? e[1] : e[2]) : type;
  };
  const errorColor = (type: string) => ERRORS.find((x) => x[0] === type)?.[3] || "#dc2626";
  const refLabel = (ref: string) => {
    const [ss, aa, ww] = ref.split(":").map(Number);
    const sr = suras.find((x) => x.n === ss);
    const name = sr ? (lang === "ar" ? sr.name : sr.tname) : ss;
    return lang === "ar"
      ? name + " " + digits(aa) + (ww ? " · " + t("word") + " " + digits(ww) : "")
      : name + " " + aa + (ww ? " · " + t("word") + " " + ww : "");
  };
  const pageOf = (s: number, a: number) => {
    let p = 1;
    starts.forEach(([ss, aa], i) => {
      if (ss < s || (ss === s && aa <= a)) p = i + 1;
    });
    return p;
  };
  const goTo = (s: number, a: number) => {
    userNav.current = true;
    setMode("quran");
    setPage(pageOf(s, a));
    setFocusRef(s + ":" + a);
    setFlash(s + ":" + a);
    setTimeout(() => setFlash(null), 2600);
  };
  const sura = suras.find((x) => x.n === (verses?.[0]?.s || 1));
  const [pickSura, setPickSura] = useState(1);

  // A printed word can cover two of Tanzil's words (بعد ما): it is marked
  // as one, on both.
  const markWord = (k: string | string[], el?: HTMLElement, rules?: string[]) => {
    const keys = Array.isArray(k) ? k : [k];
    // Tajweed rules: the word's rules in a card.
    if (tool === "rule") {
      setRuleCard({ word: (el?.dataset.text || "").trim(), rules: rules || [] });
      return;
    }
    if (tool === "error") return openError(keys[0], el);
    // With the pointer, a word plays its verse (and shows its tafsir).
    if (tool === "point" && keys[0]) {
      const [ss, aa] = keys[0].split(":").map(Number);
      if (ss && aa) {
        setFocusRef(ss + ":" + aa);
        recite.playVerse(ss, aa);
      }
      return;
    }
    if (tool !== "highlight" && tool !== "hide") return;
    const kind = tool === "highlight" ? "hl" : "hide";
    change((s) => {
      const marks = { ...s.marks };
      const on = marks[keys[0]] === kind;
      for (const x of keys) {
        if (on) delete marks[x];
        else marks[x] = kind;
      }
      return { ...s, marks };
    });
  };
  const markVerse = (v: Verse, keys: string[]) => {
    if (tool === "point") {
      setFocusRef(v.s + ":" + v.a);
      return recite.playVerse(v.s, v.a);
    }
    if (tool !== "highlight" && tool !== "hide") return;
    const kind = tool === "highlight" ? "hl" : "hide";
    const all = keys.every((k) => current.marks[k] === kind);
    change((s) => {
      const marks = { ...s.marks };
      for (const k of keys) {
        if (all) delete marks[k];
        else marks[k] = kind;
      }
      return { ...s, marks };
    });
  };

  // One verse as tappable words. The basmala at the head of a surah's first
  // verse is drawn on its own line, as in the printed mushaf.
  const pageWords = useMemo(() => {
    if (!verses) return [];
    return verses.map((v) => {
      const tokens = v.t.split(" ");
      const head = v.a === 1 && v.s !== 1 && v.s !== 9 ? tokens.slice(0, 4) : [];
      const body = tokens.slice(head.length);
      let w = 0;
      const items: { tok: string; k: string }[] = [];
      for (const tok of body) {
        // A pause mark is a combining mark set after a space: it stays in the
        // same run of text as its word (word, space, mark, as in the source)
        // so the font can raise it over the word's end.
        if (/^\p{M}/u.test(tok) && items.length) items[items.length - 1].tok += " " + tok;
        else items.push(isWord(tok) ? { tok, k: v.s + ":" + v.a + ":" + ++w } : { tok, k: "" });
      }
      return { v, head, items };
    });
  }, [verses]);

  // Recitation (Q5): the surah chosen in the panel if it is on this page,
  // else the page's first surah; the page follows the verse playing.
  const reciteSurah = verses?.some((v) => v.s === pickSura) ? pickSura : verses?.[0]?.s || pickSura;
  const recite = useRecite({
    lang,
    suras,
    surah: reciteSurah,
    pageVerses: verses,
    onVerse: (ref, ss, aa) => {
      if (ref && ss && aa && starts.length) setPage(pageOf(ss, aa));
      if (ref && ss && aa) setFocusRef(ss + ":" + aa);
    },
  });
  // With the highlight or hide tool, words and verse numbers are buttons:
  // reachable with Tab, pressed with Enter or Space.
  const marking = tool === "highlight" || tool === "hide" || tool === "error";
  const pressable = (run: () => void, pressed?: boolean) =>
    marking
      ? {
          role: "button",
          tabIndex: 0,
          "aria-pressed": pressed,
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              run();
            }
          },
        }
      : {};
  const Area = embedded ? "section" : "main";
  // The printed pages: each word with the board's marks, errors and taps.
  const tokOf = useMemo(() => {
    const m: Record<string, string> = {};
    for (const p of pageWords) for (const i of p.items) if (i.k) m[i.k] = i.tok;
    return m;
  }, [pageWords]);
  const printedWord = (w: MWord, pg: number, i: number) => {
    const keys = w.k || [];
    const k = keys[0];
    const mark = keys.map((x) => current.marks[x]).find(Boolean);
    const errs = keys.flatMap((x) => errorsByRef[x] || []);
    const verse = k.split(":").slice(0, 2).join(":");
    const text = keys.map((x) => tokOf[x]).filter(Boolean).join(" ") || w.t || "";
    return (
      <span
        key={pg + "-" + i}
        className={
          "bd-word" +
          (mark ? " " + mark : "") +
          (errs.length ? " err" : "") +
          (flash === verse ? " flash" : "") +
          (recite.playing === verse ? " playing" : "")
        }
        style={errs.length ? ({ "--err": errorColor(errs[0].type) } as React.CSSProperties) : undefined}
        data-word={k}
        data-text={text}
        title={errs.length ? errs.map((x) => errorLabel(x.type)).join("، ") : undefined}
        role="img"
        aria-label={text}
        onClick={(e) => markWord(keys, e.currentTarget, w.r)}
        {...pressable(
          () => markWord(keys, document.querySelector(`[data-word="${k}"]`) as HTMLElement),
          tool === "error" ? undefined : !!mark,
        )}
      >
        {w.g}
      </span>
    );
  };
  const printedEnd = (w: MWord, pg: number, i: number) => {
    const v = w.end!;
    const verse = verses?.find((x) => x.s + ":" + x.a === v);
    const keys = pageWords.find((p) => p.v.s + ":" + p.v.a === v)?.items.filter((x) => x.k).map((x) => x.k) || [];
    const label = t("ayah") + " " + v.split(":")[1];
    return (
      <span
        key={pg + "-" + i}
        className={"bd-end-mark" + (recite.playing === v ? " playing" : "")}
        data-verse={v}
        title={label}
        role="img"
        aria-label={label}
        onClick={() => verse && markVerse(verse, keys)}
        {...pressable(() => verse && markVerse(verse, keys))}
      >
        {w.g}
      </span>
    );
  };
  // A surah's basmala as Tanzil writes it (95 and 97 differ slightly).
  const basmalaOf = (surah: number) => {
    const v = verses?.find((x) => x.s === surah && x.a === 1);
    return v ? v.t.split(" ").slice(0, 4).join(" ") : basmalaText;
  };
  // Typing on the page: a new note where the teacher taps, or an existing one.
  const commitNote = (value: string) => {
    const note = editing;
    setEditing(null);
    if (!note) return;
    const text = value.replace(/\s+$/, "");
    const stored = (current.notes || []).find((x) => x.id === note.id);
    if (!stored && !text) return;
    if (
      stored &&
      text === stored.text &&
      stored.x === note.x &&
      stored.y === note.y &&
      stored.font === note.font
    )
      return;
    change((s) => {
      const notes = (s.notes || []).filter((x) => x.id !== note.id);
      return { ...s, notes: text ? [...notes, { ...note, text }] : notes };
    });
  };
  const ink: InkTool = tool === "pen" || tool === "marker" || tool === "eraser" ? tool : null;
  const cell = (c: Cell, big = false) => (
    <div className={"bd-cell" + (big ? " big" : "")} key={c.text}>
      <span className="bd-glyph">{c.text}</span>
      <small>{lang === "ar" ? c.label : c.en}</small>
    </div>
  );
  const L = LETTERS[letter - 1];
  const bg = current.bg || "plain";

  const present = async () => {
    // Inside the dashboard: the board opens presenting in its own tab.
    if (embedded && !presenting) {
      window.open("/board?present=1", "_blank", "noopener");
      return;
    }
    const on = !presenting;
    setPresenting(on);
    try {
      // Only the board goes full screen: no dashboard menu or buttons on top.
      if (on && !document.fullscreenElement) await root.current?.requestFullscreen?.();
      if (!on && document.fullscreenElement) await document.exitFullscreen?.();
    } catch {}
  };
  useEffect(() => {
    if (!embedded && new URLSearchParams(location.search).get("present") === "1") setPresenting(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Leaving full screen with Esc ends presenting too.
  useEffect(() => {
    const off = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    document.addEventListener("fullscreenchange", off);
    return () => document.removeEventListener("fullscreenchange", off);
  }, []);

  const toolButton = (k: Tool, icon: string, show = true) =>
    show && (
      <button
        key={k}
        type="button"
        className={"bd-tool" + (tool === k ? " on" : "")}
        aria-pressed={tool === k}
        title={t(k)}
        aria-label={t(k)}
        onClick={() => setTool(k)}
      >
        <span aria-hidden="true">{icon}</span>
        <em>{t(k)}</em>
      </button>
    );

  return (
    <div
      ref={root}
      className={
        "bd" +
        (embedded ? " embedded" : "") +
        (presenting ? " presenting" : "") +
        (narrow ? " narrow" : "") +
        (compact ? " compact" : "")
      }
      dir={lang === "ar" ? "rtl" : "ltr"}
      lang={lang}
    >
      <header className="bd-bar">
        {(
          <button
            type="button"
            className={"bd-tool bd-panel" + (side ? " on" : "")}
            aria-expanded={side}
            aria-controls="bd-side"
            aria-label={t("panel")}
            title={t("panel")}
            onClick={() => setSide(!side)}
          >
            <span aria-hidden="true">☰</span>
          </button>
        )}
        {!presenting && !embedded && (
          <a className="bd-back" href="/lms" title={t("back")}>
            ‹ {t("back")}
          </a>
        )}
        <nav className="bd-modes" aria-label={t("blank")}>
          {(["quran", "letters", "blank"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={mode === m ? "on" : ""}
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m);
                if (m !== "quran" && (tool === "highlight" || tool === "hide")) setTool("point");
              }}
            >
              {t(m)}
            </button>
          ))}
        </nav>
        {mode === "blank" && (
          <div className="bd-row bd-bgs" role="radiogroup" aria-label={t("layout")}>
            {(["plain", "lines", "guide", "grid"] as Background[]).map((b) => (
              <button key={b} type="button" role="radio" aria-checked={bg === b} className={bg === b ? "on" : ""} title={t(b)} onClick={() => change((x) => ({ ...x, bg: b }))}>
                {t(b)}
              </button>
            ))}
          </div>
        )}
        <div className="bd-tools" role="toolbar">
          {toolButton("point", "☝")}
          {toolButton("rule", "ⓘ", mode === "quran" && colored)}
          {toolButton("highlight", "▮", mode === "quran")}
          {toolButton("hide", "▭", mode === "quran")}
          {toolButton("error", "✗", mode === "quran")}
          {toolButton("pen", "✎")}
          {toolButton("marker", "▬")}
          {toolButton("text", "T")}
          {toolButton("eraser", "⌫")}
          <span className="bd-sep" />
          {(tool === "pen" || tool === "marker" || tool === "text") && (
            <>
              <span className="bd-swatches" role="radiogroup" aria-label={t("color")}>
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color === c}
                    aria-label={c}
                    className={"bd-swatch" + (color === c ? " on" : "")}
                    style={{ background: c }}
                    onClick={() => setColor(c)}
                  />
                ))}
              </span>
              {tool === "text" && (
                <select
                  className="bd-font"
                  aria-label={t("font")}
                  title={t("font")}
                  value={font}
                  onChange={(e) => {
                    setFont(e.target.value);
                    // The text being typed takes the font and keeps the cursor.
                    if (editing) {
                      setEditing({ ...editing, font: e.target.value });
                      setTimeout(() => (document.querySelector(".bd-note-edit") as HTMLTextAreaElement | null)?.focus());
                    }
                  }}
                >
                  {Object.entries(FONTS).map(([k, [ar, en, family]]) => (
                    <option key={k} value={k} style={{ fontFamily: family }}>
                      {lang === "ar" ? ar : en}
                    </option>
                  ))}
                </select>
              )}
              <span className="bd-sizes" role="radiogroup" aria-label={t("size")}>
                {SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={size === s}
                    aria-label={t("size") + " " + s}
                    className={"bd-size" + (size === s ? " on" : "")}
                    onClick={() => setSize(s)}
                  >
                    <i style={{ width: s + 4, height: s + 4 }} />
                  </button>
                ))}
              </span>
            </>
          )}
          <button type="button" className="bd-tool" disabled={!h?.past.length} onClick={() => step("undo")} title={t("undo")} aria-label={t("undo")}>
            <span aria-hidden="true">↶</span>
          </button>
          <button type="button" className="bd-tool" disabled={!h?.future.length} onClick={() => step("redo")} title={t("redo")} aria-label={t("redo")}>
            <span aria-hidden="true">↷</span>
          </button>
          <button
            type="button"
            className="bd-tool"
            disabled={!current.strokes.length && !current.notes?.length}
            onClick={() => change((s) => ({ ...s, strokes: [], notes: [] }))}
            title={t("clear")}
            aria-label={t("clear")}
          >
            <span aria-hidden="true">🗑</span>
          </button>
          <span className="bd-sep" />
          <button type="button" className="bd-tool" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.15).toFixed(2)))} title={t("zoomOut")} aria-label={t("zoomOut")}>
            <span aria-hidden="true">−</span>
          </button>
          <label className="bd-zoom" title={t("zoomLabel")}>
            <input
              inputMode="numeric"
              aria-label={t("zoomLabel")}
              value={zoomText ?? String(Math.round(zoom * 100))}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setZoomText(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
              onBlur={() => {
                const n = Number(zoomText);
                if (zoomText && n) setZoom(Math.min(3, Math.max(0.2, n / 100)));
                setZoomText(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  setZoomText(null);
                  e.currentTarget.blur();
                }
              }}
            />
            %
          </label>
          <button type="button" className="bd-tool" onClick={() => setZoom((z) => Math.min(3, +(z + 0.15).toFixed(2)))} title={t("zoomIn")} aria-label={t("zoomIn")}>
            <span aria-hidden="true">+</span>
          </button>
          {/* Full screen: the board fills the screen (Esc leaves), its page fitted. */}
          <button
            type="button"
            className={"bd-tool bd-fit" + (isFull ? " on" : "")}
            aria-pressed={isFull}
            onClick={async () => {
              try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await root.current?.requestFullscreen?.();
              } catch {}
              setTimeout(() => fit(true), 250);
            }}
            title={lang === "ar" ? (isFull ? "الخروج من ملء الشاشة" : "ملء الشاشة") : isFull ? "Exit full screen" : "Full screen"}
            aria-label={lang === "ar" ? (isFull ? "الخروج من ملء الشاشة" : "ملء الشاشة") : isFull ? "Exit full screen" : "Full screen"}
          >
            <span aria-hidden="true">{isFull ? "⤡" : "⤢"}</span>
          </button>
          <span className="bd-sep" />
          <button
            type="button"
            className="bd-tool"
            onClick={download}
            disabled={saving || (mode === "quran" && !verses)}
            title={saving ? t("downloading") : t("download")}
            aria-label={saving ? t("downloading") : t("download")}
            aria-busy={saving}
          >
            <span aria-hidden="true">⤓</span>
          </button>
        </div>
        <div className="bd-end">
          {!presenting && !embedded && (
            <button type="button" className="bd-lang" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
              {lang === "ar" ? "EN" : "ع"}
            </button>
          )}
          <button
            type="button"
            className="bd-present"
            onClick={present}
            aria-label={presenting ? t("leave") : t("present")}
            title={presenting ? t("leave") : t("present")}
          >
            {compact ? <span aria-hidden="true">{presenting ? "✕" : "⛶"}</span> : presenting ? t("leave") : t("present")}
          </button>
        </div>
      </header>

      <div className="bd-body">
        {side && narrow && (
          <div className="bd-scrim" onClick={() => setSide(false)} aria-hidden="true" />
        )}
        {side && (
          <aside className="bd-side" id="bd-side">
            <div className="bd-tabs" role="tablist">
              {(mode === "quran" ? (["main", "recite", "student"] as const) : (["main", "student"] as const)).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={sideTab === k || (k === "main" && sideTab === "recite" && mode !== "quran")}
                  className={sideTab === k || (k === "main" && sideTab === "recite" && mode !== "quran") ? "on" : ""}
                  onClick={() => setSideTab(k)}
                >
                  {k === "main" ? t(mode === "quran" ? "tabMushaf" : "tabPage") : k === "recite" ? t("tabRecite") : t("tabStudent")}
                </button>
              ))}
            </div>
            {sideTab === "student" && (
            <label>
              {t("student")}
              <select
                value={student ?? ""}
                disabled={student === null}
                onChange={async (e) => {
                  // Read the choice now: the field shows the current learner
                  // again until the switch below.
                  const next = e.target.value;
                  await flush();
                  setStudent(next);
                }}
              >
                <option value="">{t("noStudent")}</option>
                {learners.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            )}
            {sideTab === "student" && (
              <section className="bd-send" aria-label={t("sendTitle")}>
                <h2>{t("sendTitle")}</h2>
                {!learners.length ? (
                  <p className="bd-small">{t("noLearners")}</p>
                ) : (
                  <>
                    <label>
                      {t("group")}
                      <select value={sendGroup} onChange={(e) => { setSendGroup(e.target.value); setLeftOut([]); }}>
                        <option value="">{t("allMine")}</option>
                        {groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.title} ({g.students.length})
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="bd-checks">
                      {sendTo.map((id) => (
                        <label key={id}>
                          <input
                            type="checkbox"
                            checked={!leftOut.includes(id)}
                            onChange={(e) => setLeftOut((l) => (e.target.checked ? l.filter((x) => x !== id) : [...l, id]))}
                          />
                          {learners.find((x) => x.id === id)?.name || id}
                        </label>
                      ))}
                    </div>
                    <label>
                      {t("sendLabel")}
                      <input value={sendTitle} maxLength={120} onChange={(e) => setSendTitle(e.target.value)} />
                    </label>
                    <button type="button" className="bd-send-btn" disabled={!chosen.length || sendState === t("sending")} onClick={sendBoard}>
                      {t("sendNow")} ({chosen.length})
                    </button>
                    {sendState && <p className="bd-small" role="status">{sendState}</p>}
                    <p className="bd-small">{t("sendHint")}</p>
                  </>
                )}
              </section>
            )}
            {mode === "quran" && sideTab === "main" && (
              <>
                <label>
                  {t("surah")}
                  <select
                    value={pickSura}
                    onChange={(e) => {
                      const n = +e.target.value;
                      setPickSura(n);
                      setAyah("");
                      goTo(n, 1);
                      closeOnNarrow();
                    }}
                  >
                    {suras.map((s) => (
                      <option key={s.n} value={s.n}>
                        {s.n}. {lang === "ar" ? s.name : s.tname}
                      </option>
                    ))}
                  </select>
                </label>
                <form
                  className="bd-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const s = suras.find((x) => x.n === pickSura);
                    const a = Math.min(Math.max(1, +ayah || 1), s?.ayas || 1);
                    goTo(pickSura, a);
                    closeOnNarrow();
                  }}
                >
                  <label>
                    {t("ayah")}
                    <input inputMode="numeric" value={ayah} onChange={(e) => setAyah(e.target.value.replace(/\D/g, ""))} placeholder="1" />
                  </label>
                  <button type="submit">{t("go")}</button>
                </form>
                <label>
                  {t("page")}
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={page}
                    onChange={(e) => turn(Math.min(604, Math.max(1, +e.target.value || 1)))}
                  />
                </label>
                <div className="bd-row" role="radiogroup" aria-label={t("layout")}>
                  {(["madani", "tajweed", "flow"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      role="radio"
                      aria-checked={layout === l}
                      className={layout === l ? "on" : ""}
                      onClick={() => {
                        setLayout(l);
                        setMadaniFailed(false);
                        setTajweedFailed(false);
                        try {
                          localStorage.setItem("ala-board-layout", l);
                        } catch {}
                      }}
                    >
                      {t(l === "madani" ? "layoutPrinted" : l === "tajweed" ? "layoutTajweed" : "layoutFlow")}
                    </button>
                  ))}
                </div>
                {madaniFailed && layout === "madani" && <p className="bd-small">{t("printedFailed")}</p>}
                {tajweedFailed && layout === "tajweed" && <p className="bd-small">{t("tajweedFailed")}</p>}
                {tajweedOn && <p className="bd-small">{t("tajweedNote")}</p>}
                <h2>{t("explainTitle")}</h2>
                <label>
                  {t("tafsir")}
                  <select
                    value={tafsirPick}
                    onChange={(e) => {
                      setTafsirPick(e.target.value);
                      setExplainOpen(true);
                      try {
                        localStorage.setItem("ala-board-tafsir", e.target.value);
                      } catch {}
                    }}
                  >
                    <option value="">{t("none")}</option>
                    {TAFSIRS.map((x) => (
                      <option key={x.k} value={x.k}>
                        {lang === "ar" ? x.ar : x.en}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("translation")}
                  <select
                    value={trPick}
                    onChange={(e) => {
                      setTrPick(e.target.value);
                      setExplainOpen(true);
                      try {
                        localStorage.setItem("ala-board-tr", e.target.value);
                      } catch {}
                    }}
                  >
                    <option value="">{t("none")}</option>
                    {(["en", "fr", "de"] as const).map((g) => (
                      <optgroup key={g} label={t(g === "en" ? "english" : g === "fr" ? "french" : "german")}>
                        {TRANSLATIONS.filter((x) => x.lang === g).map((x) => (
                          <option key={x.k} value={x.k}>
                            {x.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
                <div className="bd-row">
                  <button type="button" onClick={() => change((s) => {
                    const marks = { ...s.marks };
                    for (const p of pageWords) for (const i of p.items) if (i.k) marks[i.k] = "hide";
                    return { ...s, marks };
                  })}>
                    {t("hidePage")}
                  </button>
                  <button type="button" disabled={!Object.keys(current.marks).length} onClick={() => change((s) => ({ ...s, marks: {} }))}>
                    {t("showAll")}
                  </button>
                </div>
              </>
            )}
            {mode === "quran" && sideTab === "student" && student && record && (
              <section className="bd-record" aria-label={t("record")}>
                <h2>{t("record")}</h2>
                {record.place && (
                  <div className="bd-row">
                    <span className="bd-small">
                      {t("lastPlace")}: {refLabel(record.place.ref)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const [ss, aa] = record.place!.ref.split(":").map(Number);
                        goTo(ss, aa);
                        closeOnNarrow();
                      }}
                    >
                      {t("resume")}
                    </button>
                  </div>
                )}
                {(() => {
                  const today = new Date().toDateString();
                  const todays = record.errors.filter((x) => new Date(x.at).toDateString() === today);
                  const counts: Record<string, number> = {};
                  for (const e of record.errors) counts[e.ref] = (counts[e.ref] || 0) + 1;
                  const repeated = Object.entries(counts)
                    .filter(([, n]) => n > 1)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 5);
                  return record.errors.length ? (
                    <>
                      <p className="bd-small">
                        {t("today")}: {todays.length} · {t("total")}: {record.errors.length}
                      </p>
                      <div className="bd-chips">
                        {ERRORS.map(([k]) => {
                          const n = todays.filter((x) => x.type === k).length;
                          return n ? (
                            <span key={k} className="bd-chip" style={{ borderColor: errorColor(k) }}>
                              {errorLabel(k)} {n}
                            </span>
                          ) : null;
                        })}
                      </div>
                      {repeated.length > 0 && (
                        <>
                          <p className="bd-small">{t("repeated")}</p>
                          <ul className="bd-list">
                            {repeated.map(([ref, n]) => (
                              <li key={ref}>
                                <button
                                  type="button"
                                  className="bd-link"
                                  onClick={() => {
                                    const [ss, aa] = ref.split(":").map(Number);
                                    goTo(ss, aa);
                                    closeOnNarrow();
                                  }}
                                >
                                  {refLabel(ref)} ×{n}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="bd-small">{t("noErrors")}</p>
                  );
                })()}
              </section>
            )}
            {mode === "quran" && sideTab === "recite" && recite.panel}
            {mode === "letters" && sideTab !== "student" && (
              <div className="bd-row" role="radiogroup" aria-label={t("letters")}>
                {(["card", "trace"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={letterView === v}
                    className={letterView === v ? "on" : ""}
                    onClick={() => setLetterView(v)}
                  >
                    {t(v)}
                  </button>
                ))}
              </div>
            )}
            {mode === "letters" && sideTab !== "student" && (
              <div className="bd-letters" role="listbox" aria-label={t("letters")}>
                {LETTERS.map((l, i) => (
                  <button
                    key={l.ch}
                    type="button"
                    role="option"
                    aria-selected={letter === i + 1}
                    className={letter === i + 1 ? "on" : ""}
                    onClick={() => {
                      setLetter(i + 1);
                      closeOnNarrow();
                    }}
                    title={lang === "ar" ? l.name : l.en}
                  >
                    {l.ch}
                  </button>
                ))}
              </div>
            )}
            {mode === "blank" && sideTab !== "student" && (
              <>
                <div className="bd-row" role="radiogroup">
                  {(["plain", "lines", "guide", "grid"] as Background[]).map((b) => (
                    <button key={b} type="button" role="radio" aria-checked={bg === b} className={bg === b ? "on" : ""}
                      onClick={() => change((s) => ({ ...s, bg: b }))}>
                      {t(b)}
                    </button>
                  ))}
                </div>
                <h2>{t("media")}</h2>
                <form
                  className="bd-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (search.trim())
                      window.open("https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(search.trim()), "_blank", "noopener,noreferrer");
                  }}
                >
                  <input aria-label={t("googleSearch")} placeholder={t("searchHint")} value={search} onChange={(e) => setSearch(e.target.value)} />
                  <button type="submit" title={t("googleSearch")}>Google</button>
                </form>
                <p className="bd-small">{t("pasteHint")}</p>
                <label className="bd-file">
                  🖼 {t("uploadImage")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    hidden
                    disabled={!!busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) putImage(f, f.name);
                    }}
                  />
                </label>
                <label className="bd-file">
                  📄 {t("uploadPdf")}
                  <input
                    type="file"
                    accept="application/pdf"
                    hidden
                    disabled={!!busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) putPdf(f);
                    }}
                  />
                </label>
                {busy && <p className="bd-small" role="status">{busy}</p>}
                {ownFile(current.img) && (
                  <button type="button" onClick={() => change((s) => ({ ...s, img: undefined }))}>
                    {t("removeImage")}
                  </button>
                )}
                <div className="bd-pages">
                  {Array.from({ length: blankCount }, (_, i) => (
                    <button key={i} type="button" className={blank === i + 1 ? "on" : ""} onClick={() => setBlank(i + 1)}>
                      {lang === "ar" ? digits(i + 1) : i + 1}
                    </button>
                  ))}
                  <button type="button" onClick={() => { setBlankCount((n) => n + 1); setBlank(blankCount + 1); }}>
                    + {t("addPage")}
                  </button>
                </div>
              </>
            )}
            <p className={"bd-note " + sync} role="status">
              {sync === "saved" ? "✓ " + t("savedServer") : sync === "saving" ? t("savingServer") : sync === "offline" ? t("offline") : "✓ " + t("saved")}
            </p>
            {mode === "quran" && (
              <div className="bd-sources">
                <button type="button" className="bd-link" aria-expanded={showSources} onClick={() => setShowSources(!showSources)}>
                  ⓘ {t("sources")}
                </button>
                {showSources && (
                  <p className="bd-small">
                    {t("source")} · <a href="https://tanzil.net" target="_blank" rel="noopener noreferrer">tanzil.net</a>
                    <br />
                    {t("printedSource")} <a href="https://quran.com" target="_blank" rel="noopener noreferrer">quran.com</a>
                    <br />
                    {lang === "ar" ? "مصحف التجويد والتفاسير والترجمات والتلاوات: Quran Foundation (quran.com)" : "Tajweed script, tafsirs, translations and recitations: Quran Foundation (quran.com)"}
                  </p>
                )}
              </div>
            )}
          </aside>
        )}

        {/* Its own page's main area; inside the dashboard, a region of it.
            Focusable so the keyboard can scroll it. */}
        <Area
          className="bd-stage"
          ref={stage}
          tabIndex={0}
          aria-label={t(mode)}
          role={embedded ? "region" : undefined}
        >
          <div className={"bd-split" + (splitOn ? " on" : "")}>
          <div className="bd-split-main" style={splitOn ? ({ flexBasis: splitAt + "%" } as React.CSSProperties) : undefined}>
          {mode === "quran" && (
            <div className="bd-pager" dir="rtl">
              <button type="button" onClick={() => turn((p) => Math.max(1, (printed && !single ? spread : p) - (printed && !single ? 2 : 1)))} disabled={spread <= 1} aria-label={t("prev")}>
                ›
              </button>
              <span>
                {sura ? (lang === "ar" ? "سورة " + sura.name : sura.tname) + " · " : ""}
                {t("page")} {shown.map((n) => (lang === "ar" ? digits(n) : n)).join(lang === "ar" ? " – " : "–")}
              </span>
              <button type="button" onClick={() => turn((p) => Math.min(604, (printed && !single ? spread : p) + (printed && !single ? 2 : 1)))} disabled={shown[shown.length - 1] >= 604} aria-label={t("next")}>
                ‹
              </button>
            </div>
          )}
          {notice && (
            <p className="bd-alert" role="alert">
              {notice}{" "}
              <button type="button" className="bd-link" onClick={() => setNotice("")}>
                {t("close")}
              </button>
            </p>
          )}
          {mode === "quran" && recite.bar}
          <div className="bd-frame" style={{ width: WIDTH * zoom, height: height * zoom }}>
            <div
              ref={sheetBox}
              className={"bd-sheet bg-" + (mode === "blank" ? bg : "plain") + " tool-" + tool}
              style={{ width: WIDTH, height, transform: `scale(${zoom})` }}
            >
              {mode === "blank" && ownFile(current.img) && (
                <PlacedImage
                  src={ownFile(current.img)!}
                  box={current.imgBox}
                  page={{ w: WIDTH, h: height }}
                  active={tool === "point"}
                  label={lang === "ar" ? "اسحب الصورة لتحريكها، واسحب الزاوية لتكبيرها" : "Drag to move; drag the corner to resize"}
                  save={(b) => change((x) => ({ ...x, imgBox: b }))}
                />
              )}
              <div ref={sheet} className="bd-content">
                {mode === "quran" &&
                  (failed ? (
                    <div className="bd-empty" role="alert">
                      {t("failed")} <button type="button" onClick={() => loadPage(shown, printed, colored)}>{t("retry")}</button>
                    </div>
                  ) : !verses ? (
                    <div className="bd-empty" role="status">{t("loading")}</div>
                  ) : printed && madani ? (
                    <Madani pages={madani} suras={suras} basmala={basmalaOf} word={printedWord} end={printedEnd} tajweed={colored} />
                  ) : tajweedOn ? (
                    !tajweed ? (
                      <div className="bd-empty" role="status">{t("loading")}</div>
                    ) : (
                      <div className="bd-mushaf bd-tajweed" lang="ar" dir="rtl">
                        {tajweed.verses.map((v) => (
                          <span
                            key={v.s + ":" + v.a}
                            className={"bd-verse" + (flash === v.s + ":" + v.a ? " flash" : "") + (recite.playing === v.s + ":" + v.a ? " playing" : "")}
                            data-verse={v.s + ":" + v.a}
                            onClick={() => {
                              setFocusRef(v.s + ":" + v.a);
                              if (tool === "point") recite.playVerse(v.s, v.a);
                            }}
                          >
                            {v.a === 1 && (
                              <span className="bd-surah">
                                <span>سورة {suras.find((x) => x.n === v.s)?.name}</span>
                              </span>
                            )}
                            {v.a === 1 && v.s !== 1 && v.s !== 9 && <span className="bd-basmala">{basmalaOf(v.s)}</span>}
                            {/* Cleaned on the server: only tajweed colour spans. */}
                            <span dangerouslySetInnerHTML={{ __html: v.html }} />{" "}
                          </span>
                        ))}
                      </div>
                    )
                  ) : (
                    <div className="bd-mushaf" lang="ar" dir="rtl">
                      {pageWords.map(({ v, head, items }) => {
                        const s = suras.find((x) => x.n === v.s);
                        const keys = items.filter((i) => i.k).map((i) => i.k);
                        return (
                          <span key={v.s + ":" + v.a} className={
                              "bd-verse" +
                              (flash === v.s + ":" + v.a ? " flash" : "") +
                              (recite.playing === v.s + ":" + v.a ? " playing" : "")
                            } data-verse={v.s + ":" + v.a}>
                            {v.a === 1 && (
                              <span className="bd-surah">
                                <span>سورة {s?.name}</span>
                              </span>
                            )}
                            {head.length > 0 && <span className="bd-basmala">{head.join(" ")}</span>}
                            {items.map((i, n) =>
                              i.k ? (
                                <span
                                  key={n}
                                  className={
                                    "bd-word" +
                                    (current.marks[i.k] ? " " + current.marks[i.k] : "") +
                                    (errorsByRef[i.k] ? " err" : "")
                                  }
                                  style={
                                    errorsByRef[i.k]
                                      ? ({ "--err": errorColor(errorsByRef[i.k][0].type) } /* newest first */ as React.CSSProperties)
                                      : undefined
                                  }
                                  title={errorsByRef[i.k]?.map((x) => errorLabel(x.type)).join("، ")}
                                  data-word={i.k}
                                  onClick={(e) => markWord(i.k, e.currentTarget)}
                                  {...pressable(
                                    () => markWord(i.k, document.querySelector(`[data-word="${i.k}"]`) as HTMLElement),
                                    tool === "error" ? undefined : !!current.marks[i.k],
                                  )}
                                >
                                  {i.tok}
                                </span>
                              ) : (
                                <span key={n} className="bd-mark">{i.tok}</span>
                              ),
                            ).flatMap((el, n) => (n ? [" ", el] : [el]))}{" "}
                            <span
                              className="bd-end-mark"
                              onClick={() => markVerse(v, keys)}
                              title={t("ayah") + " " + v.a}
                              aria-label={marking ? t("ayah") + " " + v.a : undefined}
                              {...pressable(() => markVerse(v, keys))}
                            >
                              {"\u06DD" + digits(v.a)}
                            </span>{" "}
                          </span>
                        );
                      })}
                    </div>
                  ))}
                {mode === "letters" && L && letterView === "trace" && (
                  <div className="bd-trace" lang="ar" dir="rtl">
                    <p className="bd-hint">{t("traceHint")}</p>
                    <div className="bd-trace-grid">
                    {forms(L).map((c) => (
                      <div className="bd-trace-row" key={c.text}>
                        <span className="bd-trace-glyph model">{c.text}</span>
                        <span className="bd-trace-glyph">{c.text}</span>
                        <span className="bd-trace-glyph">{c.text}</span>
                        <small>{lang === "ar" ? c.label : c.en}</small>
                      </div>
                    ))}
                    </div>
                  </div>
                )}
                {mode === "letters" && L && letterView === "card" && (
                  <div className="bd-card" lang="ar" dir="rtl">
                    <div className="bd-hero">
                      <span className="bd-glyph">{L.ch}</span>
                      <b>{lang === "ar" ? L.name : L.en + " · " + L.name}</b>
                    </div>
                    {/* Landscape: the letter on one side, its rows on the other. */}
                    <div className="bd-card-rows">
                      <section className="bd-sec">
                        <h2>{t("forms")}</h2>
                        <div className="bd-cells">{forms(L).map((c) => cell(c, true))}</div>
                      </section>
                      {vowels(L).length ? (
                        <>
                          <section className="bd-sec">
                            <h2>{t("vowels")}</h2>
                            <div className="bd-cells">{vowels(L).map((c) => cell(c))}</div>
                          </section>
                          <section className="bd-sec">
                            <h2>{t("tanween")}</h2>
                            <div className="bd-cells">{tanween(L).map((c) => cell(c))}</div>
                          </section>
                        </>
                      ) : (
                        <p className="bd-hint">{t("noVowel")}</p>
                      )}
                      {madd(L).length > 0 && (
                        <section className="bd-sec">
                          <h2>{t("madd")}</h2>
                          <div className="bd-cells">{madd(L).map((c) => cell(c))}</div>
                        </section>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <Ink
                key={key}
                width={WIDTH}
                height={height}
                zoom={zoom}
                tool={ink}
                color={tool === "marker" ? (color === COLORS[0] ? "#facc15" : color) : color}
                size={size}
                strokes={current.strokes}
                onAdd={(st) => change((s) => ({ ...s, strokes: [...s.strokes, st] }))}
                onErase={(ids) => change((s) => ({ ...s, strokes: s.strokes.filter((x) => !ids.includes(x.id)) }))}
              />
              {/* Tanzil's terms: the source is named on the page, and so in
                  every picture made from it. */}
              {mode === "quran" && verses && (
                <p className="bd-credit" aria-hidden="true">
                  {printed && madani ? (
                    <>
                      {t("printedSource")} · <a href="https://quran.com" target="_blank" rel="noopener noreferrer">quran.com</a> ·{" "}
                    </>
                  ) : null}
                  {t("source")} · <a href="https://tanzil.net" target="_blank" rel="noopener noreferrer">tanzil.net</a>
                </p>
              )}
              <div className={"bd-notes" + (tool === "text" || tool === "eraser" ? " live" : "")}>
                {tool === "text" && (
                  <div
                    className="bd-catch"
                    onPointerDown={(e) => {
                      if (editing) {
                        // A text still open (e.g. after the font list): finish it.
                        const open = document.querySelector(".bd-note-edit") as HTMLTextAreaElement | null;
                        commitNote(open?.value ?? editing.text);
                        return;
                      }
                      const r = e.currentTarget.getBoundingClientRect();
                      const k = r.width / WIDTH;
                      const note: Note = {
                        id: Math.random().toString(36).slice(2, 10),
                        x: Math.round((e.clientX - r.left) / k),
                        y: Math.round((e.clientY - r.top) / k),
                        text: "",
                        color,
                        size: TEXT_SIZES[size] || 34,
                        font,
                        anchor: "start",
                      };
                      e.preventDefault();
                      setEditing(note);
                    }}
                  />
                )}
                {(current.notes || []).map((n) =>
                  editing?.id === n.id ? null : (
                    <div
                      key={n.id}
                      className="bd-note-text"
                      dir={dirOf(n.text) || "rtl"}
                      style={{ ...placeOf(n, dirOf(n.text) || "rtl"), color: n.color, fontSize: n.size, fontFamily: fontOf(n) }}
                      onPointerDown={(e) => {
                        if (tool === "eraser") {
                          e.preventDefault();
                          change((s) => ({ ...s, notes: (s.notes || []).filter((x) => x.id !== n.id) }));
                        } else if (tool === "text") {
                          e.preventDefault();
                          e.stopPropagation();
                          setEditing(n);
                        }
                      }}
                    >
                      {n.text}
                    </div>
                  ),
                )}
                {editing && (
                  <div
                    className={"bd-note-box" + (editing.anchor ? " anchored" : "")}
                    dir={editDir}
                    style={placeOf(editing, editDir)}
                  >
                    {/* The handle: hold it to move the text anywhere on the page. */}
                    <button
                      type="button"
                      className="bd-note-grip"
                      aria-label={t("move")}
                      title={t("move")}
                      onPointerDown={(e) => {
                        // Keep the cursor in the text while moving it.
                        e.preventDefault();
                        const grip = e.currentTarget;
                        grip.setPointerCapture(e.pointerId);
                        const r = grip.closest(".bd-sheet")!.getBoundingClientRect();
                        const k = r.width / WIDTH;
                        const from = { x: e.clientX, y: e.clientY, nx: editing.x, ny: editing.y };
                        const move = (ev: PointerEvent) =>
                          setEditing((n) =>
                            n && {
                              ...n,
                              x: Math.round(Math.min(WIDTH, Math.max(0, from.nx + (ev.clientX - from.x) / k))),
                              y: Math.round(Math.min(height, Math.max(0, from.ny + (ev.clientY - from.y) / k))),
                            },
                          );
                        const end = () => {
                          grip.removeEventListener("pointermove", move);
                          grip.removeEventListener("pointerup", end);
                          grip.removeEventListener("pointercancel", end);
                          (document.querySelector(".bd-note-edit") as HTMLTextAreaElement | null)?.focus();
                        };
                        grip.addEventListener("pointermove", move);
                        grip.addEventListener("pointerup", end);
                        grip.addEventListener("pointercancel", end);
                      }}
                      onKeyDown={(e) => {
                        // Arrow keys move it too (Shift: further).
                        const step = e.shiftKey ? 20 : 4;
                        const d: Record<string, [number, number]> = {
                          ArrowLeft: [-step, 0],
                          ArrowRight: [step, 0],
                          ArrowUp: [0, -step],
                          ArrowDown: [0, step],
                        };
                        if (!d[e.key]) return;
                        e.preventDefault();
                        setEditing((n) => n && { ...n, x: n.x + d[e.key][0], y: n.y + d[e.key][1] });
                      }}
                    >
                      <span aria-hidden="true">✥</span>
                    </button>
                  <textarea
                    key={editing.id}
                    className="bd-note-edit"
                    dir={editDir}
                    wrap="off"
                    autoFocus
                    ref={(el) => {
                      if (el) fitEdit(el);
                    }}
                    aria-label={t("text")}
                    placeholder={t("textHint")}
                    defaultValue={editing.text}
                    rows={Math.max(1, editing.text.split("\n").length)}
                    style={{ color: editing.color, fontSize: editing.size, fontFamily: fontOf(editing) }}
                    onInput={(e) => {
                      const el = e.currentTarget;
                      el.rows = Math.max(1, el.value.split("\n").length);
                      setEditDir(dirOf(el.value) || editDir);
                      fitEdit(el);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setEditing(null);
                      }
                    }}
                    onBlur={(e) => {
                      // Picking a font or holding the handle keeps the text open.
                      const to = e.relatedTarget as HTMLElement | null;
                      if (to?.classList?.contains("bd-font") || to?.classList?.contains("bd-note-grip")) return;
                      commitNote(e.currentTarget.value);
                    }}
                  />
                  </div>
                )}
              </div>
            </div>
          </div>

          </div>
          {splitOn && (
            <div
              className="bd-divider"
              role="separator"
              aria-orientation="vertical"
              aria-valuemin={25}
              aria-valuemax={75}
              aria-valuenow={Math.round(splitAt)}
              tabIndex={0}
              title={lang === "ar" ? "اسحب لتغيير المساحة بين المصحف والتفسير" : "Drag to resize the mushaf and the tafsir"}
              aria-label={lang === "ar" ? "الفاصل بين المصحف والتفسير" : "Divider between the mushaf and the tafsir"}
              onPointerDown={(e) => {
                e.preventDefault();
                const el = e.currentTarget;
                el.setPointerCapture(e.pointerId);
                const box = el.parentElement!.getBoundingClientRect();
                const rtl = getComputedStyle(el).direction === "rtl";
                const move = (ev: PointerEvent) => {
                  const x = rtl ? box.right - ev.clientX : ev.clientX - box.left;
                  setSplit((x / box.width) * 100);
                };
                const end = () => {
                  el.removeEventListener("pointermove", move);
                  el.removeEventListener("pointerup", end);
                  requestAnimationFrame(() => fit(true));
                };
                el.addEventListener("pointermove", move);
                el.addEventListener("pointerup", end);
              }}
              onKeyDown={(e) => {
                const d = e.key === "ArrowLeft" ? -3 : e.key === "ArrowRight" ? 3 : 0;
                if (!d) return;
                e.preventDefault();
                setSplit(splitAt + (getComputedStyle(e.currentTarget).direction === "rtl" ? -d : d));
                requestAnimationFrame(() => fit(true));
              }}
            >
              <span aria-hidden="true">⇆</span>
            </div>
          )}
          {mode === "quran" && (tafsirPick || trPick) && (
            explainOpen ? (
              <section className="bd-explain" aria-label={t("explainTitle")} style={{ "--ex": explainSize + "px" } as React.CSSProperties}>
                <header>
                  <b>{explained?.ref ? refLabel(explained.ref) : ""}</b>
                  <span>
                    <button type="button" aria-label={t("prevAyah")} title={t("prevAyah")} onClick={() => {
                      const [ss, aa] = (explained?.ref || focusRef || "1:1").split(":").map(Number);
                      if (aa > 1) setFocusRef(ss + ":" + (aa - 1));
                      else if (ss > 1) setFocusRef(ss - 1 + ":" + (suras.find((x) => x.n === ss - 1)?.ayas || 1));
                    }}>{lang === "ar" ? "›" : "‹"}</button>
                    <button type="button" aria-label={t("nextAyah")} title={t("nextAyah")} onClick={() => {
                      const [ss, aa] = (explained?.ref || focusRef || "1:1").split(":").map(Number);
                      const max = suras.find((x) => x.n === ss)?.ayas || 1;
                      if (aa < max) setFocusRef(ss + ":" + (aa + 1));
                      else if (ss < 114) setFocusRef(ss + 1 + ":1");
                    }}>{lang === "ar" ? "‹" : "›"}</button>
                    <button type="button" aria-label={t("smaller")} title={t("smaller")} onClick={() => sizeBy(-2)}>A−</button>
                    <button type="button" aria-label={t("bigger")} title={t("bigger")} onClick={() => sizeBy(2)}>A+</button>
                    <button type="button" onClick={() => setExplainOpen(false)}>{t("hideExplain")}</button>
                  </span>
                </header>
                {explainState === "loading" && <p className="bd-small">{t("explainLoading")}</p>}
                {explainState === "failed" && <p className="bd-small" role="alert">{t("explainFailed")}</p>}
                {explained?.tafsir && (
                  <div dir="rtl" lang="ar">
                    <h3>{lang === "ar" ? explained.tafsir.ar : explained.tafsir.en}</h3>
                    <p>{explained.tafsir.text}</p>
                  </div>
                )}
                {explained?.translation && (
                  <div dir="ltr" lang={explained.translation.lang}>
                    <h3>{explained.translation.name}</h3>
                    <p>{explained.translation.text}</p>
                  </div>
                )}
              </section>
            ) : (
              <button type="button" className="bd-explain-open" onClick={() => setExplainOpen(true)}>
                {t("explainTitle")}
              </button>
            )
          )}
          </div>
          {ruleCard && tool === "rule" && (
            <div className="bd-rulecard" role="dialog" aria-label={lang === "ar" ? "أحكام التجويد" : "Tajweed rules"}>
              <header>
                <b dir="rtl" lang="ar">{ruleCard.word}</b>
                <button type="button" aria-label={lang === "ar" ? "إغلاق" : "Close"} onClick={() => setRuleCard(null)}>×</button>
              </header>
              {ruleCard.rules.filter((r) => RULES[r]).length ? (
                ruleCard.rules
                  .filter((r) => RULES[r])
                  .map((r) => (
                    <div key={r} className="bd-rule">
                      <i style={{ background: RULES[r].color }} />
                      <div>
                        <b>{lang === "ar" ? RULES[r].ar : RULES[r].en}</b>
                        <p>{lang === "ar" ? RULES[r].arText : RULES[r].enText}</p>
                      </div>
                    </div>
                  ))
              ) : (
                <p className="bd-small">{lang === "ar" ? "لا حكم ملوّن في هذه الكلمة." : "No coloured rule in this word."}</p>
              )}
            </div>
          )}
        </Area>
      </div>
      {errMenu && (
        <div className="bd-pop-scrim" onPointerDown={() => setErrMenu(null)}>
          <div
            className="bd-pop"
            role="dialog"
            aria-modal="true"
            aria-label={t("error")}
            style={{
              left: Math.min(Math.max(errMenu.x, 150), (typeof window !== "undefined" ? window.innerWidth : 800) - 150),
              top: Math.min(errMenu.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 320),
            }}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && setErrMenu(null)}
          >
            <p className="bd-pop-word" lang="ar" dir="rtl">
              {errMenu.word} <small>{refLabel(errMenu.k)}</small>
            </p>
            <div className="bd-pop-types">
              {ERRORS.map(([k]) => (
                <button
                  key={k}
                  type="button"
                  disabled={errBusy}
                  style={{ borderColor: errorColor(k), color: errorColor(k) }}
                  onClick={() => saveError(k)}
                  autoFocus={k === "Memorization"}
                >
                  {errorLabel(k)}
                </button>
              ))}
            </div>
            <label className="bd-small">
              {t("note")}
              <input value={errNote} maxLength={300} onChange={(e) => setErrNote(e.target.value)} />
            </label>
            {errorsByRef[errMenu.k]?.length ? (
              <>
                <p className="bd-small">{t("errorsOf")}</p>
                <ul className="bd-list">
                  {errorsByRef[errMenu.k].map((x) => (
                    <li key={x.id}>
                      <span style={{ color: errorColor(x.type) }}>{errorLabel(x.type)}</span>{" "}
                      <small>{new Date(x.at).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB")}</small>
                      {x.note ? <small> · {x.note}</small> : null}{" "}
                      <button type="button" className="bd-link" disabled={errBusy} onClick={() => removeError(x.id)}>
                        {t("remove")}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <button type="button" className="bd-link" onClick={() => setErrMenu(null)}>
              {t("close")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// A picture on the blank board: with the pointer, drag it to move it and
// drag its corner to resize it (its shape kept); arrows nudge it.
function PlacedImage({
  src,
  box,
  page,
  active,
  label,
  save,
}: {
  src: string;
  box?: { x: number; y: number; w: number; h: number };
  page: { w: number; h: number };
  active: boolean;
  label: string;
  save: (b: { x: number; y: number; w: number; h: number }) => void;
}) {
  const [live, setLive] = useState<typeof box>(undefined);
  // Selected: its frame and the eight handles show.
  const [picked, setPicked] = useState(false);
  const [ratio, setRatio] = useState(0);
  const b = live || box;
  // Until placed, it fills the page as before.
  if (!b)
    return (
      <img
        className={"bd-bgimg" + (active ? " movable" : "")}
        src={src}
        alt=""
        draggable={false}
        title={active ? label : undefined}
        onLoad={(e) => setRatio(e.currentTarget.naturalHeight / Math.max(1, e.currentTarget.naturalWidth))}
        onPointerDown={(e) => {
          if (!active || !ratio) return;
          // The first touch turns it into a placed picture of the same size.
          // Placed at 85% of the page, so every handle is within reach.
          let w = page.w * 0.85,
            h = w * ratio;
          if (h > page.h * 0.85) (h = page.h * 0.85), (w = h / ratio);
          const start = { x: Math.round((page.w - w) / 2), y: Math.round((page.h - h) / 2), w: Math.round(w), h: Math.round(h) };
          setLive(start);
          save(start);
          e.preventDefault();
        }}
      />
    );
  // Move (no handle) or resize from a corner (shape kept) or a side.
  const drag = (e: React.PointerEvent, handle = "") => {
    if (!active) return;
    e.preventDefault();
    e.stopPropagation();
    setPicked(true);
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const k = el.closest(".bd-sheet")!.getBoundingClientRect().width / page.w;
    const px = e.clientX,
      py = e.clientY,
      from = { ...b };
    const r = from.h / Math.max(1, from.w);
    let last = b;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - px) / k,
        dy = (ev.clientY - py) / k;
      if (!handle) {
        last = {
          ...from,
          x: Math.round(Math.min(page.w - 40, Math.max(40 - from.w, from.x + dx))),
          y: Math.round(Math.min(page.h - 40, Math.max(40 - from.h, from.y + dy))),
        };
      } else {
        let { x, y, w, h } = from;
        const east = handle.includes("e"),
          west = handle.includes("w"),
          north = handle.includes("n"),
          south = handle.includes("s");
        if (east) w = from.w + dx;
        if (west) (w = from.w - dx), (x = from.x + dx);
        if (south) h = from.h + dy;
        if (north) (h = from.h - dy), (y = from.y + dy);
        // A corner keeps the picture's shape.
        if ((east || west) && (north || south)) {
          h = w * r;
          if (north) y = from.y + from.h - h;
        }
        w = Math.max(40, w);
        h = Math.max(30, h);
        if (west) x = Math.min(x, from.x + from.w - 40);
        if (north) y = Math.min(y, from.y + from.h - 30);
        last = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
      }
      setLive(last);
    };
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      save(last);
      setLive(undefined);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };
  return (
    <div
      className={"bd-placed" + (active ? " movable" : "") + (active && picked ? " picked" : "")}
      style={{ left: b.x, top: b.y, width: b.w, height: b.h }}
      title={active ? label : undefined}
      tabIndex={active ? 0 : -1}
      aria-label={label}
      onPointerDown={(e) => drag(e)}
      onBlur={() => setPicked(false)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 20 : 4;
        const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (!active || !d[e.key]) return;
        e.preventDefault();
        save({ ...b, x: b.x + d[e.key][0], y: b.y + d[e.key][1] });
      }}
    >
      <img src={src} alt="" draggable={false} />
      {active && picked &&
        ["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((h) => (
          <span key={h} className={"bd-handle h-" + h} aria-hidden="true" onPointerDown={(e) => drag(e, h)} />
        ))}
    </div>
  );
}
