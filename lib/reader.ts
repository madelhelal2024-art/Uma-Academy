// Series volumes in the website library: the books inside a volume, each
// book's lessons, and the reader that opens one lesson at a time. A free
// lesson opens for every visitor; the others for the volume's owners.
import { esc } from "./site";
import { canRead, entitled, type Row, type State, type User } from "./domain";

type Lang = "en" | "ar";
const img = (id?: string) => (id ? "/api/files/" + encodeURIComponent(id) : "");
const icons = ["◫", "✎", "≡", "⌘", "◇", "✧", "◈", "▤"];

export function volumeOf(s: State, id: string) {
  return s.rows.find(
    (r) =>
      r.kind === "book" &&
      r.id === id &&
      r.format === "series" &&
      r.status === "Published",
  );
}
// A book's lessons in reading order: drafts stay out of the website.
export function lessonsOf(s: State, volume: string, shelf: number) {
  return s.rows
    .filter(
      (r) =>
        r.kind === "readlesson" &&
        r.ref === volume &&
        (r.unitIndex ?? 0) === shelf &&
        r.status !== "Draft",
    )
    .sort(
      (a, b) =>
        (a.position ?? 999) - (b.position ?? 999) ||
        a.created.localeCompare(b.created),
    );
}
const title = (l: Row, ar: boolean) => (ar && l.titleAr) || l.title;
const shelfName = (v: Row, n: number, ar: boolean) => {
  const x = (v.shelves || [])[n];
  return x ? (ar ? x.ar : x.en) : "";
};
const done = (s: State, user: User | null, lesson: string) =>
  !!user &&
  s.rows.some(
    (r) => r.kind === "readmark" && r.ref === lesson && r.student === user.id,
  );
const crumbs = (ar: boolean, base: string, items: [string, string][]) =>
  '<p class="crumbs reader-crumbs"><a href="' +
  base +
  '/library">' +
  (ar ? "المكتبة" : "Library") +
  "</a>" +
  items
    .map(([label, href]) =>
      " › " +
      (href ? '<a href="' + esc(href) + '">' + esc(label) + "</a>" : esc(label)),
    )
    .join("") +
  "</p>";
// The state of a lesson for this reader: open, free preview, locked or
// coming soon.
function badge(s: State, l: Row, user: User | null, ar: boolean) {
  if (l.status === "Coming soon")
    return '<span class="tag soon">' + (ar ? "قريبًا" : "Coming soon") + "</span>";
  if (done(s, user, l.id))
    return '<span class="tag done">✓ ' + (ar ? "مكتمل" : "Completed") + "</span>";
  if (canRead(s, user || undefined, l))
    return l.preview
      ? '<span class="tag free">' + (ar ? "مجاني" : "Free") + "</span>"
      : '<span class="tag open">' + (ar ? "متاح" : "Open") + "</span>";
  return '<span class="tag locked">🔒 ' + (ar ? "للمشتركين" : "Locked") + "</span>";
}

// On a volume's page: the books it holds.
export function volumeBooks(s: State, lang: Lang, v: Row) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const shelves = v.shelves || [];
  return (
    '<section class="volume-books"><h2>' +
    (ar ? "اختر كتابك" : "Choose your book") +
    "</h2><p>" +
    (ar
      ? shelves.length + " كتب متكاملة في هذا الجزء."
      : shelves.length + " complementary books in this volume.") +
    '</p><div class="volume-grid">' +
    shelves
      .map((x, n) => {
        const list = lessonsOf(s, v.id, n);
        const open = list.filter((l) => l.status === "Published").length;
        const free = list.some((l) => l.preview && l.status === "Published");
        return (
          '<a class="volume-book" href="' +
          base +
          "/library/" +
          esc(v.id) +
          "/book/" +
          n +
          '"><span class="icon">' +
          icons[n % icons.length] +
          "</span><h3>" +
          esc(ar ? x.ar : x.en) +
          "</h3><p>" +
          esc((ar ? x.aboutAr : x.about) || "") +
          "</p><small>" +
          (open
            ? open + (ar ? " درس متاح" : open === 1 ? " lesson" : " lessons")
            : ar
              ? "قريبًا"
              : "Coming soon") +
          (free ? (ar ? " · معاينة مجانية" : " · Free preview") : "") +
          "</small><b>" +
          (ar ? "افتح الكتاب ←" : "Open book →") +
          "</b></a>"
        );
      })
      .join("") +
    "</div></section>"
  );
}

// One book of a volume: its lessons.
export function shelfPage(
  s: State,
  lang: Lang,
  id: string,
  n: number,
  user: User | null,
) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const v = volumeOf(s, id);
  const shelf = v && (v.shelves || [])[n];
  if (!v || !shelf) return null;
  const list = lessonsOf(s, v.id, n);
  const name = ar ? shelf.ar : shelf.en;
  return {
    title: name + " · " + v.title,
    description: ((ar ? shelf.aboutAr : shelf.about) || v.body || "").slice(0, 155),
    share: img(v.cover),
    html:
      '<section class="wrap store shelf-page">' +
      crumbs(ar, base, [
        [v.title, base + "/library/" + v.id],
        [name, ""],
      ]) +
      '<header class="shelf-head"><span class="icon">' +
      icons[n % icons.length] +
      "</span><div><small>" +
      esc([v.bookSeries, v.part].filter(Boolean).join(" · ")) +
      "</small><h1>" +
      esc(name) +
      "</h1><p>" +
      esc((ar ? shelf.aboutAr : shelf.about) || "") +
      "</p></div></header>" +
      (list.length
        ? '<ol class="surah-grid">' +
          list
            .map((l, i) => {
              const soon = l.status === "Coming soon";
              const open = !soon && canRead(s, user || undefined, l);
              // The surah's picture, or its name in Mushaf script.
              const pic =
                '<span class="surah-pic">' +
                (l.cover
                  ? '<img loading="lazy" alt="" src="' + img(l.cover) + '"/>'
                  : '<span class="surah-name" lang="ar" dir="rtl">' +
                    esc((l.titleAr || l.title).replace(/^سورة\s+/, "")) +
                    "</span>") +
                '<span class="num">' +
                String(i + 1).padStart(2, "0") +
                "</span>" +
                badge(s, l, user, ar) +
                "</span>";
              const text =
                '<span class="surah-body"><h3>' +
                esc(title(l, ar)) +
                "</h3>" +
                (l.body ? "<small>" + esc(l.body) + "</small>" : "") +
                (soon
                  ? ""
                  : '<b class="go">' +
                    (open ? (ar ? "ابدأ ←" : "Start →") : ar ? "تفاصيل" : "Details") +
                    "</b>") +
                "</span>";
              return (
                '<li class="' +
                (soon ? "soon" : open ? "open" : "locked") +
                '">' +
                (soon
                  ? '<div class="surah-card">' + pic + text + "</div>"
                  : '<a class="surah-card" href="' +
                    base +
                    "/library/read/" +
                    esc(l.id) +
                    '">' +
                    pic +
                    text +
                    "</a>") +
                "</li>"
              );
            })
            .join("") +
          "</ol>"
        : '<p class="empty">' +
          (ar ? "الدروس قيد الإعداد." : "Lessons are being prepared.") +
          "</p>") +
      "</section>",
  };
}

// A series name as it appears in a link: "Qur'anic Arabic" → quranic-arabic.
export const seriesSlug = (x: string) =>
  x
    .toLowerCase()
    .replace(/['’ʼʻ`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

// The volumes (juz') of one series, published or announced as coming soon.
export function seriesVolumes(s: State, slug: string) {
  return s.rows
    .filter(
      (r) =>
        r.kind === "book" &&
        r.format === "series" &&
        (r.status === "Published" || r.status === "Coming soon") &&
        !!r.bookSeries &&
        seriesSlug(r.bookSeries) === slug,
    )
    .sort(
      (a, b) =>
        (a.position ?? 999) - (b.position ?? 999) ||
        a.created.localeCompare(b.created),
    );
}

// A series in the library: its volumes, the coming ones marked.
export function seriesPage(
  s: State,
  lang: Lang,
  slug: string,
  user: User | null,
) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const list = seriesVolumes(s, slug);
  if (!list.length) return null;
  const name = list[0].bookSeries!;
  const shown = (v: Row) => (ar && v.titleAr) || v.part || v.title;
  return {
    title: name,
    description: (ar
      ? "أجزاء " + name + ": كتب تفاعلية تُقرأ داخل المنصة."
      : name + ": interactive books read inside the platform, part by part."
    ).slice(0, 155),
    share: img(list.find((v) => v.cover)?.cover),
    html:
      '<section class="wrap store series-page">' +
      crumbs(ar, base, [[name, ""]]) +
      '<header class="shelf-head"><span class="icon">◫</span><div><small>' +
      (ar ? "كتب تفاعلية" : "Interactive books") +
      "</small><h1>" +
      esc(name) +
      "</h1><p>" +
      (ar
        ? "اختر الجزء، ثم الكتاب، ثم ابدأ السورة."
        : "Choose a part, then a book, then start a surah.") +
      '</p></div></header><div class="part-grid">' +
      list
        .map((v) => {
          const soon = v.status === "Coming soon";
          const owned = !!user && !soon && entitled(s, user.id, v);
          const books = (v.shelves || []).length;
          const inner =
            '<span class="part-cover">' +
            (v.cover
              ? '<img loading="lazy" alt="" src="' + img(v.cover) + '"/>'
              : '<span aria-hidden="true">' + esc(shown(v)) + "</span>") +
            "</span><span class=\"part-body\"><h2>" +
            esc(shown(v)) +
            "</h2><small>" +
            (books
              ? books + (ar ? " كتب" : " books")
              : "") +
            (v.body && !soon ? " · " + esc(v.body.slice(0, 90)) : "") +
            "</small>" +
            (soon
              ? '<span class="tag soon">' + (ar ? "قريبًا" : "Coming soon") + "</span>"
              : owned
                ? '<span class="tag open">' + (ar ? "في مكتبتك" : "In your library") + "</span>"
                : '<b class="go">' + (ar ? "افتح الجزء ←" : "Open →") + "</b>") +
            "</span>";
          return soon
            ? '<div class="part-card soon" aria-disabled="true">' + inner + "</div>"
            : '<a class="part-card" href="' + base + "/library/" + esc(v.id) + '">' + inner + "</a>";
        })
        .join("") +
      "</div></section>",
  };
}

// The reader: the lesson fills the page; a drawer on the start side holds
// the four books of the same surah, the book's lessons and the library.
export function readerPage(
  s: State,
  lang: Lang,
  lessonId: string,
  user: User | null,
  mode: "interactive" | "book" = "interactive",
) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const l = s.rows.find(
    (r) => r.kind === "readlesson" && r.id === lessonId && r.status !== "Draft",
  );
  const v = l && volumeOf(s, l.ref!);
  if (!l || !v) return null;
  const n = l.unitIndex ?? 0;
  const list = lessonsOf(s, v.id, n);
  const name = shelfName(v, n, ar);
  const can = (x: Row) => canRead(s, user || undefined, x);
  const open = l.status === "Published" && can(l);
  const readable = list.filter((x) => x.status === "Published");
  const finished = readable.filter((x) => done(s, user, x.id)).length;
  const at = readable.findIndex((x) => x.id === l.id);
  const prev = at > 0 ? readable[at - 1] : undefined;
  const next = at >= 0 && at < readable.length - 1 ? readable[at + 1] : undefined;
  const pct = readable.length ? Math.round((finished * 100) / readable.length) : 0;
  const isDone = done(s, user, l.id);
  const read = (id: string) => base + "/library/read/" + esc(id);
  const num = (i: number) => String(i + 1).padStart(2, "0");

  // The same surah in each book of the volume.
  const books = (v.shelves || [])
    .map((x, k) => {
      const same = lessonsOf(s, v.id, k).find(
        (y) => (y.position ?? -1) === (l.position ?? -2),
      );
      const label =
        '<span class="icon">' + icons[k % icons.length] + "</span><span>" + esc(ar ? x.ar : x.en) + "</span>";
      if (k === n)
        return '<li class="here" aria-current="page"><span class="rx-link">' + label + "</span></li>";
      if (!same || same.status !== "Published")
        return '<li class="off"><span class="rx-link">' + label + "<em>" + (ar ? "قريبًا" : "Soon") + "</em></span></li>";
      return (
        '<li><a class="rx-link" href="' + read(same.id) + '">' + label + (can(same) ? "" : "<em>🔒</em>") + "</a></li>"
      );
    })
    .join("");
  const lessons = list
    .map(
      (x, i) =>
        "<li" +
        (x.id === l.id ? ' class="here" aria-current="page"' : x.status === "Coming soon" ? ' class="off"' : "") +
        ">" +
        (x.status === "Coming soon" || x.id === l.id
          ? '<span class="rx-link"><b>' + num(i) + "</b><span>" + esc(title(x, ar)) + "</span>" +
            (x.status === "Coming soon" ? "<em>" + (ar ? "قريبًا" : "Soon") + "</em>" : "") +
            "</span>"
          : '<a class="rx-link" href="' + read(x.id) + '"><b>' + (done(s, user, x.id) ? "✓" : num(i)) + "</b><span>" +
            esc(title(x, ar)) + "</span>" + (can(x) ? "" : "<em>🔒</em>") + "</a>") +
        "</li>",
    )
    .join("");
  // What this learner owns, for a quick jump.
  const mine = user
    ? s.rows
        .filter(
          (r) =>
            r.kind === "book" &&
            r.status === "Published" &&
            r.format !== "pack" &&
            entitled(s, user.id, r),
        )
        .slice(0, 12)
    : [];
  const library =
    "<ul>" +
    (user
      ? '<li><a class="rx-link" href="/lms/student#' + encodeURIComponent("My library") + '"><span class="icon">▤</span><span>' +
        (ar ? "مكتبتي" : "My library") + "</span></a></li>"
      : "") +
    mine
      .map(
        (b) =>
          '<li' + (b.id === v.id ? ' class="here"' : "") + '><a class="rx-link" href="' + base + "/library/" + esc(b.id) +
          '"><span class="icon">' + (b.format === "series" ? "◫" : "📖") + "</span><span>" +
          esc((ar && b.titleAr) || b.title) + "</span></a></li>",
      )
      .join("") +
    '<li><a class="rx-link" href="' + base + '/library"><span class="icon">⌂</span><span>' +
    (ar ? "كل المكتبة" : "Browse the library") + "</span></a></li></ul>";

  // Interactive view, and the printed pages when the lesson has them.
  const book = mode === "book" && !!l.pdf;
  const views = l.pdf
    ? "<h3>" + (ar ? "طريقة العرض" : "View") + '</h3><ul class="rx-views">' +
      [
        ["interactive", ar ? "العرض التفاعلي" : "Interactive view", "◫", read(l.id)],
        ["book", ar ? "صفحات الكتاب" : "Book view", "▤", read(l.id) + "/book"],
      ]
        .map(([k, label, ic, href]) =>
          (k === "book") === book
            ? '<li class="here" aria-current="page"><span class="rx-link"><span class="icon">' + ic + "</span><span>" + label + "</span></span></li>"
            : '<li><a class="rx-link" href="' + href + '"><span class="icon">' + ic + "</span><span>" + label + "</span></a></li>",
        )
        .join("") +
      "</ul>"
    : "";
  const drawer =
    '<aside class="rx-drawer" id="rx-drawer" aria-label="' + (ar ? "قائمة القارئ" : "Reader menu") + '">' +
    '<div class="rx-top"><a class="rx-vol" href="' + base + "/library/" + esc(v.id) + '"><small>' +
    esc(v.bookSeries || "") + "</small><b>" + esc((ar && v.titleAr) || v.part || v.title) + "</b></a>" +
    '<button type="button" class="rx-pin" data-drawer-pin aria-pressed="false" title="' +
    (ar ? "تثبيت القائمة" : "Keep the menu open") + '">📌</button>' +
    '<button type="button" class="rx-close" data-drawer-close aria-label="' + (ar ? "إغلاق" : "Close") + '">×</button></div>' +
    views +
    "<h3>" + (ar ? "هذه السورة في" : "This surah in") + '</h3><ul class="rx-books">' + books + "</ul>" +
    '<div class="rx-index" hidden><h3>' + (ar ? "فهرس الدرس" : "Lesson contents") + "</h3><ol></ol></div>" +
    "<h3>" + esc(name) + '</h3><div class="reader-progress" role="progressbar" aria-valuenow="' + pct +
    '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + pct + '%"></span></div><small class="rx-count">' +
    (ar ? "أنهيت " + finished + " من " + readable.length : finished + " of " + readable.length + " completed") +
    '</small><ol class="rx-lessons">' + lessons + "</ol>" +
    "<h3>" + (ar ? "المكتبة" : "Library") + "</h3>" + library + "</aside>";

  const tools =
    '<div class="rx-bar"><button type="button" class="rx-menu" data-drawer-open aria-controls="rx-drawer" aria-expanded="false">☰ <span>' +
    (ar ? "القائمة" : "Menu") + "</span></button><div class=\"rx-title\"><small>" + esc(name) + "</small><h1>" +
    esc(title(l, ar)) + '</h1></div><div class="row">' +
    (prev ? '<a class="btn secondary" href="' + read(prev.id) + '">' + (ar ? "→ السابق" : "← Previous") + "</a>" : "") +
    (open && user
      ? '<button type="button" class="btn' + (isDone ? " secondary" : "") + '" data-read-done="' + esc(l.id) +
        '" data-done="' + (isDone ? "1" : "") + '">' +
        (isDone ? (ar ? "✓ مكتمل" : "✓ Completed") : ar ? "تحديد كمكتمل" : "Mark complete") + "</button>"
      : "") +
    (open && l.pdf
      ? '<a class="btn secondary" href="' + (book ? read(l.id) : read(l.id) + "/book") + '">' +
        (book ? (ar ? "العرض التفاعلي" : "Interactive view") : ar ? "صفحات الكتاب" : "Book view") + "</a>"
      : "") +
    (open ? '<button type="button" class="btn secondary" data-full>' + (ar ? "ملء الشاشة" : "Full screen") + "</button>" : "") +
    (next ? '<a class="btn secondary" href="' + read(next.id) + '">' + (ar ? "التالي ←" : "Next →") + "</a>" : "") +
    "</div></div>";
  // The same surah in the other books of the volume, one tap away.
  const kinds =
    (v.shelves || []).length > 1
      ? '<nav class="rx-kinds" aria-label="' + (ar ? "كتب هذه السورة" : "Books of this surah") + '">' +
        (v.shelves || [])
          .map((x, k) => {
            const same = lessonsOf(s, v.id, k).find((y) => (y.position ?? -1) === (l.position ?? -2));
            const label = esc(ar ? x.ar : x.en);
            if (k === n) return '<span class="here" aria-current="page">' + label + "</span>";
            if (!same || same.status !== "Published") return '<span class="off">' + label + " <em>" + (ar ? "قريبًا" : "Soon") + "</em></span>";
            return (
              '<a href="' + read(same.id) + (book && same.pdf ? "/book" : "") + '"' +
              (!book && can(same) && same.file ? ' data-file="' + img(same.file) + '" data-id="' + esc(same.id) + '"' : "") +
              ">" + label + (can(same) ? "" : " 🔒") + "</a>"
            );
          })
          .join("") +
        "</nav>"
      : "";
  const body = open
    ? (book
        ? // The printed pages, drawn one under another (PDF.js, served here).
          '<div class="book-pages" data-pdf="' + img(l.pdf) + '"><p class="book-wait">' +
          (ar ? "جارٍ تحميل صفحات الكتاب…" : "Loading the book pages…") +
          '</p><noscript><a class="btn" href="' + img(l.pdf) + '">' + (ar ? "افتح ملف PDF" : "Open the PDF") + "</a></noscript></div>"
        : // The lesson's contents, as a list that drops down at the side.
          '<div class="rx-toc" data-toc hidden><button type="button" class="rx-toc-btn" aria-expanded="false" aria-controls="rx-toc-list">' +
          '<span class="rx-toc-ic" aria-hidden="true">☰</span><span><small>' + (ar ? "فهرس الآيات" : "Verses") + '</small><b data-toc-now></b></span><span aria-hidden="true">▾</span></button>' +
          '<ol class="rx-toc-list" id="rx-toc-list" hidden></ol></div>' +
          '<div class="reader-frame"><iframe title="' + esc(title(l, ar)) + '" src="' + img(l.file) +
          '" sandbox="allow-scripts allow-forms allow-popups allow-modals" allow="fullscreen; autoplay" allowfullscreen></iframe></div>') +
      (user
        ? ""
        : '<p class="note">' +
          (ar
            ? "هذا درس مجاني للمعاينة. سجّل الدخول ليُحفظ تقدّمك، واشترِ الجزء لتفتح بقية الدروس."
            : "This is a free preview lesson. Sign in to save your progress, and buy the volume to open the other lessons.") +
          "</p>")
    : '<div class="reader-locked"><h2>' +
      (l.status === "Coming soon"
        ? ar ? "هذا الدرس قيد الإعداد" : "This lesson is being prepared"
        : ar ? "هذا الدرس للمشتركين" : "This lesson is for owners of the volume") +
      "</h2><p>" +
      (l.status === "Coming soon"
        ? ar ? "سيظهر هنا عند نشره." : "It will appear here when it is published."
        : ar
          ? "اشترِ الجزء لتفتح كل دروس كتبه، ومنها الدروس التي تُضاف لاحقًا."
          : "Buy the volume to open every lesson in its books, including lessons added later.") +
      "</p>" +
      (l.status === "Coming soon"
        ? ""
        : '<a class="btn" href="' + base + "/library/" + esc(v.id) + '">' + (ar ? "اشترِ الجزء" : "Buy the volume") + "</a>" +
          (user
            ? ""
            : ' <a class="btn secondary" href="/login?next=' + encodeURIComponent(base + "/library/read/" + l.id) + '">' +
              (ar ? "تسجيل الدخول" : "Sign in") + "</a>")) +
      "</div>";
  return {
    title: title(l, ar) + " · " + name,
    description: (l.body || v.body || "").slice(0, 155),
    share: img(v.cover),
    html:
      '<section class="rx" data-reader' + (user && open ? ' data-lesson="' + esc(l.id) + '"' : "") + ">" +
      '<div class="rx-edge" data-drawer-edge aria-hidden="true"></div>' +
      drawer +
      '<main class="rx-main">' + tools + kinds + body + "</main></section>",
  };
}

// The reader for a single book (a PDF or an interactive HTML book): the book
// fills the page in the site's frame; a drawer holds the book's details,
// related books and the reader's library. The PDF is drawn page by page
// (no download button), and the page reached is remembered on the device.
export function bookReaderPage(s: State, lang: Lang, bookId: string, user: User | null) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  // The academy sees its books before they are published too.
  const b = s.rows.find((r) => r.kind === "book" && r.id === bookId && (r.status === "Published" || user?.role === "admin"));
  if (!b || b.format === "series" || b.format === "pack") return null;
  const owned = !!user && (user.role === "admin" || entitled(s, user.id, b));
  const name = (ar && b.titleAr) || b.title;
  // Related: the same series, then the same program and level.
  const related = s.rows
    .filter((r) => r.kind === "book" && r.status === "Published" && r.id !== b.id && r.format !== "pack")
    .map((r) => ({ r, w: (b.bookSeries && r.bookSeries === b.bookSeries ? 4 : 0) + (b.program && r.program === b.program ? 2 : 0) + (b.level && r.level === b.level ? 1 : 0) }))
    .filter((x) => x.w > 0)
    .sort((x, y) => y.w - x.w)
    .slice(0, 8)
    .map((x) => x.r);
  const mine = user
    ? s.rows.filter((r) => r.kind === "book" && r.status === "Published" && r.format !== "pack" && r.id !== b.id && entitled(s, user.id, r)).slice(0, 10)
    : [];
  const link = (r: Row) => base + (r.format === "series" ? "/library/" : "/library/view/") + esc(r.id);
  const item = (r: Row) =>
    '<li><a class="rx-link" href="' + link(r) + '">' +
    (r.cover ? '<img class="rx-cover" src="' + img(r.cover) + '" alt="" loading="lazy"/>' : '<span class="icon">' + (r.format === "series" ? "◫" : "📖") + "</span>") +
    "<span>" + esc((ar && r.titleAr) || r.title) + "</span></a></li>";
  const drawer =
    '<aside class="rx-drawer" id="rx-drawer" aria-label="' + (ar ? "قائمة القارئ" : "Reader menu") + '">' +
    '<div class="rx-top"><a class="rx-vol" href="' + base + "/library/" + esc(b.id) + '"><small>' + esc(b.bookSeries || b.program || "") + "</small><b>" + esc(name) + "</b></a>" +
    '<button type="button" class="rx-pin" data-drawer-pin aria-pressed="false" title="' + (ar ? "تثبيت القائمة" : "Keep the menu open") + '">📌</button>' +
    '<button type="button" class="rx-close" data-drawer-close aria-label="' + (ar ? "إغلاق" : "Close") + '">×</button></div>' +
    (b.cover ? '<img class="rx-book-cover" src="' + img(b.cover) + '" alt=""/>' : "") +
    (b.body ? '<p class="rx-about">' + esc(b.body.slice(0, 300)) + "</p>" : "") +
    (b.format === "pdf" && owned
      ? "<h3>" + (ar ? "الصفحات" : "Pages") + '</h3><div class="rx-goto"><label>' + (ar ? "اذهب إلى صفحة" : "Go to page") +
        ' <input type="number" min="1" inputmode="numeric" data-goto-page/></label><small data-page-count></small></div>'
      : "") +
    (related.length ? "<h3>" + (ar ? "كتب مرتبطة" : "Related books") + '</h3><ul class="rx-related">' + related.map(item).join("") + "</ul>" : "") +
    "<h3>" + (ar ? "مكتبتي" : "My library") + "</h3><ul>" +
    (user
      ? '<li><a class="rx-link" href="/lms/' + (user.role === "parent" ? "parent" : "student") + "#" + encodeURIComponent("My library") + '"><span class="icon">▤</span><span>' + (ar ? "كل كتبي" : "All my books") + "</span></a></li>"
      : "") +
    mine.map(item).join("") +
    '<li><a class="rx-link" href="' + base + '/library"><span class="icon">⌂</span><span>' + (ar ? "تصفح المكتبة" : "Browse the library") + "</span></a></li></ul></aside>";
  const tools =
    '<div class="rx-bar"><button type="button" class="rx-menu" data-drawer-open aria-controls="rx-drawer" aria-expanded="false">☰ <span>' +
    (ar ? "القائمة" : "Menu") + '</span></button><div class="rx-title"><small>' + esc(b.bookSeries || b.program || (ar ? "كتاب" : "Book")) + "</small><h1>" + esc(name) + '</h1></div><div class="row">' +
    (owned && b.format === "pdf"
      ? '<button type="button" class="btn secondary" data-zoom="-1" aria-label="' + (ar ? "تصغير" : "Zoom out") + '">−</button>' +
        '<button type="button" class="btn secondary" data-zoom="1" aria-label="' + (ar ? "تكبير" : "Zoom in") + '">+</button>' +
        '<button type="button" class="btn secondary" data-night aria-pressed="false">' + (ar ? "وضع القراءة الليلي" : "Night reading") + "</button>"
      : "") +
    (owned ? '<button type="button" class="btn secondary" data-full>' + (ar ? "ملء الشاشة" : "Full screen") + "</button>" : "") +
    "</div></div>";
  const body = owned
    ? b.format === "pdf"
      ? '<div class="book-pages" data-pdf="' + img(b.file) + '" data-remember="' + esc(b.id) + '"><p class="book-wait">' + (ar ? "جارٍ تحميل صفحات الكتاب…" : "Loading the book pages…") + "</p></div>"
      : b.file
        ? '<div class="reader-frame"><iframe title="' + esc(name) + '" src="' + img(b.file) + '" sandbox="allow-scripts allow-forms allow-modals" allow="fullscreen; autoplay" allowfullscreen></iframe></div>'
        : b.url
          ? '<div class="reader-frame"><iframe title="' + esc(name) + '" src="' + esc(b.url) + '" sandbox="allow-scripts allow-same-origin allow-forms" allow="fullscreen; autoplay" allowfullscreen></iframe></div>'
          : '<div class="reader-locked"><h2>' + (ar ? "الكتاب قيد الإعداد" : "This book is being prepared") + "</h2></div>"
    : '<div class="reader-locked"><h2>' + (ar ? "هذا الكتاب لمن اشتراه" : "This book is for its owners") + "</h2><p>" +
      (ar ? "اشترِ الكتاب ليفتح هنا في مكتبتك." : "Buy the book to read it here, in your library.") + '</p><a class="btn" href="' + base + "/library/" + esc(b.id) + '">' +
      (ar ? "صفحة الكتاب" : "The book's page") + "</a>" +
      (user ? "" : ' <a class="btn secondary" href="/login?next=' + encodeURIComponent(base + "/library/view/" + b.id) + '">' + (ar ? "تسجيل الدخول" : "Sign in") + "</a>") +
      "</div>";
  return {
    title: name,
    description: (b.body || "").slice(0, 155),
    share: img(b.cover),
    html: '<section class="rx rx-book" data-reader>' + '<div class="rx-edge" data-drawer-edge aria-hidden="true"></div>' + drawer + '<main class="rx-main">' + tools + body + "</main></section>",
  };
}
