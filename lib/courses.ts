// The public course catalogue: published courses from the platform, with
// their outline, price and free preview lessons. Lesson content stays inside
// the platform except for lessons marked as a free preview.
import { esc, autoDir } from "./site";
import { priceOf } from "./store";
import { embedUrl } from "./embed";
import {
  bundleOpen,
  enrolled,
  type Row,
  type State,
  type User,
} from "./domain";

type Lang = "en" | "ar";
// Small line icons for the course page (24px grid, stroke follows text colour).
const ICONS: Record<string, string> = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M8 7h6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  level: '<path d="M5 20v-5"/><path d="M12 20V10"/><path d="M19 20V4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  join: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M19 8v6M16 11h6"/>',
  login: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l4-4-4-4M14 12H3"/>',
  play: '<polygon points="7 4 20 12 7 20"/>',
  file: '<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.5"/>',
  live: '<circle cx="12" cy="12" r="3"/><path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4"/>',
  text: '<path d="M5 6h14M5 12h14M5 18h9"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4a3.5 3.5 0 0 1 0 7M18 20a6 6 0 0 0-2.5-5"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>',
};
const icon = (name: string) =>
  '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  (ICONS[name] || "") +
  "</svg>";
const lessonIcon: Record<string, string> = {
  Video: "play", "In class": "live", Quiz: "quiz", Assignment: "file", PDF: "file",
  File: "file", Audio: "play", Article: "text", Text: "text", Link: "globe",
  Interactive: "target", HTML: "target", Presentation: "layers",
};
const img = (id?: string) => (id ? "/api/files/" + encodeURIComponent(id) : "");
const money = (n: number, currency = "USD") =>
  '<bdi dir="ltr">' + esc(n.toFixed(n % 1 ? 2 : 0) + " " + currency) + "</bdi>";
const types: Record<string, [string, string]> = {
  Video: ["Video", "فيديو"],
  PDF: ["PDF", "ملف PDF"],
  "In class": ["In the classroom", "داخل الفصل"],
  Assignment: ["Assignment", "تكليف"],
  Audio: ["Audio", "صوتي"],
  Quiz: ["Quiz", "اختبار"],
  Article: ["Article", "مقال"],
  Text: ["Text", "نص"],
  File: ["Download", "ملف للتحميل"],
  Link: ["Link", "رابط"],
  Interactive: ["Interactive", "محتوى تفاعلي"],
  HTML: ["Interactive", "محتوى تفاعلي"],
  Presentation: ["Slides", "عرض تقديمي"],
};
const levels: Record<string, string> = {
  Beginner: "مبتدئ",
  Intermediate: "متوسط",
  Advanced: "متقدم",
  "All levels": "جميع المستويات",
};
const languages: Record<string, string> = {
  Arabic: "العربية",
  English: "الإنجليزية",
  French: "الفرنسية",
};
const programs: Record<string, string> = {
  "Arabic Language": "اللغة العربية",
  "Holy Qur’an": "القرآن الكريم",
  "Arabic & Qur’an": "اللغة العربية والقرآن الكريم",
  "Islamic Studies": "الدراسات الإسلامية",
  "English Language": "اللغة الإنجليزية",
  "Speaking": "التكلم",
  "Global Adults": "العالمي كبار",
  "Global Children": "العالمي أطفال",
};
const delivery: Record<string, [string, string]> = {
  "In person": [
    "In-person classes with your teacher, shown in your class schedule",
    "حصص حضورية مع المعلم تظهر في جدول حصصك",
  ],
  "Self-paced": [
    "Self-paced lessons you study at your own time",
    "دروس تدرسها بنفسك في الوقت الذي يناسبك",
  ],
  Hybrid: [
    "Self-paced lessons plus in-person classes with your teacher",
    "دروس ذاتية مع حصص حضورية مع المعلم",
  ],
};
const duration = (m: number, ar: boolean) =>
  !m
    ? ""
    : m < 60
      ? m + (ar ? " دقيقة" : " min")
      : Math.floor(m / 60) +
        ":" +
        String(m % 60).padStart(2, "0") +
        (ar ? " ساعة" : " h");
const pick = (ar: boolean, map: Record<string, string>, v?: string) =>
  v ? (ar ? map[v] || v : v) : "";

export function courseList(s: State) {
  return s.rows
    .filter((r) => r.kind === "course" && r.status === "Published")
    .sort(
      (a, b) =>
        (a.program || "").localeCompare(b.program || "") ||
        a.title.localeCompare(b.title),
    );
}
function lessonsOf(s: State, c: Row) {
  return s.rows
    .filter(
      (r) =>
        r.kind === "lesson" && r.course === c.id && r.status === "Published",
    )
    .sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9));
}
function priceTag(c: Row, ar: boolean) {
  const now = priceOf(c);
  if (!now) return ar ? "مجانية" : "Free";
  return now < (c.amount || 0)
    ? money(now, c.currency) + " <s>" + money(c.amount!, c.currency) + "</s>"
    : money(now, c.currency);
}
// What the visitor can do with a course: open it, join it, or buy it.
function action(
  c: Row,
  ar: boolean,
  base: string,
  user?: User,
  joined = false,
) {
  if (joined)
    return (
      '<a class="btn" href="/lms">' +
      (ar ? "افتح الدورة في منصتي" : "Open in my platform") +
      "</a>"
    );
  if (user && user.role !== "student")
    return (
      '<p class="note">' +
      (ar
        ? "التسجيل في الدورات لحسابات الطلاب. أولياء الأمور يطلبون التسجيل لأبنائهم من فريق الأكاديمية."
        : "Course enrolment is for learner accounts. Parents can ask the academy to enrol their children.") +
      "</p>"
    );
  if (!priceOf(c))
    return user
      ? '<button type="button" class="btn" data-join="' +
          esc(c.id) +
          '"' +
          (c.kind === "bundle" ? ' data-kind="bundle"' : "") +
          ">" +
          icon("join") +
          (ar ? "ابدأ الدورة مجانًا" : "Start the course for free") +
          "</button>"
      : '<a class="btn" href="' +
          base +
          (c.kind === "bundle" ? "/signup" : "/signup?course=" + esc(c.id)) +
          '">' +
          icon("join") +
          (ar ? "سجّل الآن مجانًا" : "Enrol now for free") +
          "</a>";
  return (
    '<button type="button" class="btn" data-add="' +
    esc(c.id) +
    '" data-checkout>' +
    icon("join") +
    (ar ? "سجّل الآن" : "Enrol now") +
    "</button>"
  );
}
function facts(s: State, c: Row, ar: boolean) {
  const lessons = lessonsOf(s, c);
  const minutes = lessons.reduce((n, l) => n + (l.minutes || 0), 0);
  const teacher = s.users.find((u) => u.id === c.teacher)?.name;
  return [
    [
      ar ? "التصنيف" : "Category",
      pick(ar, programs, c.program) +
        (c.subcategory ? " › " + c.subcategory : ""),
    ],
    [ar ? "المستوى" : "Level", pick(ar, levels, c.level)],
    [ar ? "لغة الدورة" : "Course language", pick(ar, languages, c.language)],
    [ar ? "المعلم" : "Teacher", teacher || ""],
    [
      ar ? "طريقة الدراسة" : "How you study",
      c.mode ? (delivery[c.mode] || [c.mode, c.mode])[ar ? 1 : 0] : "",
    ],
    [
      ar ? "المحتوى" : "Content",
      (c.units?.length || 0) +
        (ar ? " وحدات · " : " units · ") +
        lessons.length +
        (ar ? " درسًا" : " lessons") +
        (minutes ? " · " + duration(minutes, ar) : ""),
    ],
    [
      ar ? "الشهادة" : "Certificate",
      c.certificate ? (ar ? "شهادة إتمام" : "Certificate of completion") : "",
    ],
  ].filter(([, v]) => v) as [string, string][];
}

// Published bundles and learning paths on sale now, in their display order.
export function offerList(s: State) {
  return s.rows
    .filter((r) => r.kind === "bundle" && bundleOpen(s, r))
    .sort(
      (a, b) =>
        (a.position ?? 1e9) - (b.position ?? 1e9) ||
        a.title.localeCompare(b.title),
    );
}
function offers(s: State, ar: boolean, base: string, user?: User) {
  const list = offerList(s);
  if (!list.length) return "";
  const courses = courseList(s);
  return (
    '<section class="offers-pub"><h2>' +
    (ar ? "الباقات ومسارات التعلم" : "Bundles and learning paths") +
    '</h2><div class="store-grid course-grid-pub">' +
    list
      .map((b) => {
        const inside = (b.items || [])
          .map((id) => courses.find((c) => c.id === id))
          .filter(Boolean) as Row[];
        const value = inside.reduce((n, c) => n + priceOf(c), 0);
        const now = priceOf(b);
        const joined =
          !!user &&
          inside.length > 0 &&
          inside.every((c) => enrolled(s, c.id, user.id));
        return (
          '<article class="book-card course-pub offer-pub" id="offer-' +
          esc(b.id) +
          '"><div class="book-cover">' +
          (b.cover
            ? '<img loading="lazy" alt="" src="' + img(b.cover) + '"/>'
            : '<span aria-hidden="true">' +
              (b.mode === "Path" ? "🧭" : "🎁") +
              "</span>") +
          '</div><div class="book-body"><small>' +
          (b.mode === "Path"
            ? (ar ? "مسار تعلم" : "Learning path") +
              (b.level ? " · " + pick(ar, levels, b.level) : "")
            : ar
              ? "باقة"
              : "Bundle") +
          " · " +
          inside.length +
          (ar ? " كورسات" : " courses") +
          "</small><h2>" +
          esc(b.title) +
          "</h2>" +
          (b.summary ? '<p class="summary">' + esc(b.summary) + "</p>" : "") +
          '<ol class="offer-list">' +
          inside
            .map(
              (c) =>
                '<li><a href="' +
                base +
                "/courses/" +
                esc(c.id) +
                '">' +
                esc(c.title) +
                "</a></li>",
            )
            .join("") +
          '</ol><p class="price">' +
          priceTag(b, ar) +
          (value > now && now > 0
            ? ' <small class="save">' +
              (ar ? "توفّر " : "You save ") +
              money(value - now, b.currency) +
              "</small>"
            : "") +
          "</p>" +
          action(b, ar, base, user, joined) +
          "</div></article>"
        );
      })
      .join("") +
    "</div></section>"
  );
}
export function courseCatalogue(s: State, lang: Lang, user?: User) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const list = courseList(s);
  const cats = [...new Set(list.map((c) => c.program).filter(Boolean))];
  const lvls = [...new Set(list.map((c) => c.level).filter(Boolean))];
  const select = (
    id: string,
    label: string,
    all: string,
    items: [string, string][],
  ) =>
    "<label>" +
    label +
    '<select id="' +
    id +
    '"><option value="">' +
    all +
    "</option>" +
    items
      .map(([v, t]) => '<option value="' + esc(v) + '">' + esc(t) + "</option>")
      .join("") +
    "</select></label>";
  return (
    '<section class="wrap store courses" data-store="catalogue">' +
    '<div class="store-bar"><label>' +
    (ar ? "ابحث في الدورات" : "Search courses") +
    '<input type="search" id="store-search"/></label>' +
    select(
      "store-series",
      ar ? "التصنيف" : "Category",
      ar ? "كل التصنيفات" : "All categories",
      cats.map((c) => [c!, pick(ar, programs, c)]),
    ) +
    select(
      "store-level",
      ar ? "المستوى" : "Level",
      ar ? "كل المستويات" : "All levels",
      lvls.map((l) => [l!, pick(ar, levels, l)]),
    ) +
    '<a class="cart-link" href="' +
    base +
    '/library/cart">' +
    (ar ? "السلة" : "Cart") +
    " <b data-cart-count>0</b></a></div>" +
    '<p role="status" id="store-empty" hidden>' +
    (ar ? "لا توجد دورات مطابقة." : "No courses match these filters.") +
    "</p>" +
    offers(s, ar, base, user) +
    '<p role="alert" id="join-error" hidden></p>' +
    '<div class="store-grid course-grid-pub">' +
    list
      .map((c) => {
        const lessons = lessonsOf(s, c);
        const link = base + "/courses/" + esc(c.id);
        return (
          '<article class="book-card course-pub" data-series="' +
          esc(c.program) +
          '" data-level="' +
          esc(c.level) +
          '" data-age="" data-text="' +
          esc(
            (
              c.title +
              " " +
              (c.summary || "") +
              " " +
              (c.subcategory || "")
            ).toLowerCase(),
          ) +
          '">' +
          '<a class="book-cover" href="' +
          link +
          '">' +
          (c.file
            ? '<img loading="lazy" alt="" src="' + img(c.file) + '"/>'
            : '<span aria-hidden="true">🎓</span>') +
          '</a><div class="book-body"><small>' +
          esc(
            [pick(ar, programs, c.program), pick(ar, levels, c.level)]
              .filter(Boolean)
              .join(" · "),
          ) +
          '</small><h2 dir="auto"><a href="' +
          link +
          '">' +
          esc(c.title) +
          "</a></h2>" +
          (c.summary
            ? '<p class="summary" dir="auto">' + esc(c.summary) + "</p>"
            : "") +
          '<p class="meta">' +
          lessons.length +
          (ar ? " درسًا" : " lessons") +
          (c.mode
            ? " · " +
              (delivery[c.mode]
                ? ar
                  ? c.mode === "In person"
                    ? "حصص حضورية"
                    : c.mode === "Hybrid"
                      ? "مدمجة"
                      : "ذاتية"
                  : c.mode
                : c.mode)
            : "") +
          '</p><p class="price">' +
          priceTag(c, ar) +
          "</p>" +
          '<a class="btn secondary" href="' +
          link +
          '">' +
          (ar ? "تفاصيل الدورة" : "Course details") +
          "</a>" +
          "</div></article>"
        );
      })
      .join("") +
    "</div>" +
    (list.length
      ? ""
      : "<p>" +
        (ar ? "لا توجد دورات منشورة بعد." : "No published courses yet.") +
        "</p>") +
    "</section>"
  );
}

// Approved reviews on a course page: the average, the count and the latest
// ten, each with the instructor's reply when there is one.
function reviewsBlock(s: State, c: Row, ar: boolean) {
  const list = s.rows
    .filter(
      (r) =>
        r.kind === "review" && r.course === c.id && r.status === "Approved",
    )
    .sort((a, b) => b.created.localeCompare(a.created));
  if (!list.length) return "";
  const average = list.reduce((n, r) => n + (r.rating || 0), 0) / list.length;
  const stars = (n: number) =>
    '<span class="stars" aria-label="' +
    n +
    '/5">' +
    "★".repeat(Math.round(n)) +
    "☆".repeat(5 - Math.round(n)) +
    "</span>";
  // Many learners are children: reviews show no names on the public site.
  return (
    '<section class="course-block reviews"><h2>' +
    (ar ? "تقييمات الطلاب" : "Learner reviews") +
    '</h2><p class="rating-summary"><b>' +
    average.toFixed(1) +
    "</b> " +
    stars(average) +
    " <small>(" +
    list.length +
    (ar ? " تقييمًا" : list.length === 1 ? " review" : " reviews") +
    ")</small></p>" +
    list
      .slice(0, 10)
      .map(
        (r) =>
          '<article class="review"><header><b>' +
          (ar ? "طالب" : "Learner") +
          "</b> " +
          stars(r.rating || 0) +
          "</header>" +
          (r.body ? '<p dir="auto">' + esc(r.body) + "</p>" : "") +
          (r.response
            ? '<blockquote dir="auto"><b>' +
              (ar ? "رد المعلم" : "Instructor reply") +
              ":</b> " +
              esc(r.response) +
              "</blockquote>"
            : "") +
          "</article>",
      )
      .join("") +
    "</section>"
  );
}
// The course's published questions and answers.
function faqBlock(s: State, c: Row, ar: boolean) {
  const list = s.rows
    .filter(
      (r) => r.kind === "faq" && r.course === c.id && r.status === "Published",
    )
    .sort((a, b) => (a.position ?? 1e9) - (b.position ?? 1e9));
  if (!list.length) return "";
  return (
    '<section class="course-block faq"><h2>' +
    (ar ? "الأسئلة الشائعة" : "Frequently asked questions") +
    "</h2>" +
    list
      .map(
        (r) =>
          '<details><summary dir="auto">' +
          esc(r.title) +
          '</summary><p dir="auto" class="pre">' +
          esc(r.body) +
          "</p></details>",
      )
      .join("") +
    "</section>"
  );
}
export function coursePage(s: State, lang: Lang, id: string, user?: User) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const c = courseList(s).find((x) => x.id === id);
  if (!c) return null;
  const joined = !!user && enrolled(s, c.id, user.id);
  const lessons = lessonsOf(s, c);
  const list = (v?: string) =>
    (v || "")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
  const block = (name: string, title: string, inner: string, cls = "") =>
    '<section class="cx-block ' + cls + '"><h2>' + icon(name) + "<span>" + title + "</span></h2>" + inner + "</section>";
  const section = (name: string, title: string, items: string[]) =>
    items.length
      ? block(
          name,
          title,
          '<ul class="ticks">' +
            items.map((x) => '<li dir="auto">' + icon("check") + "<span>" + esc(x) + "</span></li>").join("") +
            "</ul>",
        )
      : "";
  const units = (
    c.units?.length ? c.units : [ar ? "محتوى الدورة" : "Course content"]
  )
    .map((title, i) => ({
      title,
      hidden: !!c.unitHidden?.[i],
      lessons: lessons.filter(
        (l) => (l.unitIndex ?? 0) === i || (!c.units?.length && i === 0),
      ),
    }))
    .filter((u) => !u.hidden && u.lessons.length);
  const totalMinutes = lessons.reduce((n, l) => n + (l.minutes || 0), 0);
  const outline = units
    .map((u, i) => {
      const mins = u.lessons.reduce((n, l) => n + (l.minutes || 0), 0);
      return (
        '<details class="unit"' +
        (i === 0 ? " open" : "") +
        '><summary><span class="u-num">' +
        (i + 1) +
        '</span><span class="u-title" dir="auto">' +
        esc(u.title) +
        '</span><small>' +
        u.lessons.length +
        (ar ? " دروس" : u.lessons.length === 1 ? " lesson" : " lessons") +
        (mins ? " · " + duration(mins, ar) : "") +
        '</small><span class="u-caret" aria-hidden="true"></span></summary><ol>' +
        u.lessons
          .map((l) => {
            const mode = l.mode || "Text";
            const kind = (types[mode] || types.Text)[ar ? 1 : 0];
            const head =
              '<span class="l-icon">' +
              icon(lessonIcon[mode] || "text") +
              '</span><span class="l-title" dir="auto">' +
              esc(l.title) +
              '</span><small class="l-meta">' +
              esc(kind) +
              (l.minutes ? " · " + duration(l.minutes, ar) : "") +
              "</small>";
            if (!l.preview)
              return (
                '<li class="l-row">' +
                head +
                (joined
                  ? ""
                  : '<span class="lock" title="' +
                    (ar ? "للمسجّلين" : "For enrolled learners") +
                    '">' +
                    icon("lock") +
                    "</span>") +
                "</li>"
              );
            const frame = embedUrl(l.url);
            return (
              '<li class="l-row free"><details><summary>' +
              head +
              ' <span class="free-tag">' +
              (ar ? "معاينة مجانية" : "Free preview") +
              "</span></summary>" +
              '<div class="l-preview">' +
              autoDir(l.summary || "") +
              (frame
                ? '<div class="video-frame"><iframe loading="lazy" title="' +
                  esc(l.title) +
                  '" src="' +
                  esc(frame) +
                  '" allow="fullscreen; encrypted-media" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"></iframe></div>'
                : l.mode === "Video" && l.url
                  ? '<div class="video-frame"><video controls preload="metadata" src="' +
                    esc(l.url) +
                    '"></video></div>'
                  : "") +
              autoDir(l.rich || (l.body ? '<p class="pre">' + esc(l.body) + "</p>" : "")) +
              "</div></details></li>"
            );
          })
          .join("") +
        "</ol></details>"
      );
    })
    .join("");
  const video = embedUrl(c.video);
  const teacher = s.users.find((u) => u.id === c.teacher)?.name;
  // The side card's facts, each with its icon.
  const side: [string, string, string][] = (
    [
      ["clock", ar ? "المدة" : "Duration", totalMinutes ? duration(totalMinutes, ar) : ""],
      ["book", ar ? "الدروس" : "Lessons", lessons.length ? String(lessons.length) : ""],
      ["layers", ar ? "الوحدات" : "Units", units.length ? String(units.length) : ""],
      ["level", ar ? "المستوى" : "Level", pick(ar, levels, c.level)],
      ["globe", ar ? "لغة الدورة" : "Language", pick(ar, languages, c.language)],
      ["user", ar ? "المعلم" : "Teacher", teacher || ""],
      ["calendar", ar ? "طريقة الدراسة" : "Format", c.mode ? (c.mode === "Self-paced" ? (ar ? "ذاتية" : "Self-paced") : c.mode === "Hybrid" ? (ar ? "حضوري وذاتي" : "Hybrid") : ar ? "حضوري" : "In person") : ""],
      ["award", ar ? "الشهادة" : "Certificate", c.certificate ? (ar ? "شهادة إتمام" : "Included") : ""],
    ] as [string, string, string][]
  ).filter(([, , v]) => v);
  const login = user
    ? ""
    : '<a class="btn secondary" href="/login?next=' +
      encodeURIComponent(base + "/courses/" + c.id) +
      '">' +
      icon("login") +
      (ar ? "تسجيل الدخول" : "Log in") +
      "</a>";
  const about = c.rich || c.body;
  const html =
    '<div class="cx"><section class="wrap cx-wrap course-page" data-store="product">' +
    '<p class="crumbs"><a href="' +
    base +
    '/library/courses">' +
    (ar ? "الدورات" : "Courses") +
    "</a> › " +
    '<span dir="auto">' +
    esc(c.title) +
    '</span> <a class="cart-link" href="' +
    base +
    '/library/cart">' +
    (ar ? "السلة" : "Cart") +
    " <b data-cart-count>0</b></a></p>" +
    '<header class="cx-head"><h1 dir="auto">' +
    esc(c.title) +
    "</h1>" +
    (c.summary ? '<p class="lead" dir="auto">' + esc(c.summary) + "</p>" : "") +
    '<div class="cx-tags">' +
    [pick(ar, programs, c.program), pick(ar, levels, c.level), teacher || ""]
      .filter(Boolean)
      .map((x) => "<span>" + esc(x) + "</span>")
      .join("") +
    "</div></header>" +
    '<div class="cx-grid"><div class="cx-main">' +
    (about
      ? block("info", ar ? "عن الدورة" : "About the course", '<div class="rich-body">' + autoDir(c.rich || '<p class="pre">' + esc(c.body) + "</p>") + "</div>")
      : "") +
    section("target", ar ? "ما سيتعلمه الطالب" : "What you will learn", list(c.goals)) +
    (units.length
      ? block(
          "list",
          ar ? "محتوى الدورة" : "Course content",
          '<p class="cx-sum">' +
            units.length +
            (ar ? " وحدات · " : units.length === 1 ? " unit · " : " units · ") +
            lessons.length +
            (ar ? " درسًا" : lessons.length === 1 ? " lesson" : " lessons") +
            (totalMinutes ? " · " + duration(totalMinutes, ar) : "") +
            '</p><div class="outline">' +
            outline +
            "</div>",
        )
      : "") +
    section("route", ar ? "المتطلبات" : "Requirements", list(c.requirements)) +
    section("people", ar ? "لمن هذه الدورة" : "Who this course is for", list(c.audience)) +
    reviewsBlock(s, c, ar) +
    faqBlock(s, c, ar) +
    block(
      "route",
      ar ? "كيف تدرس بعد التسجيل؟" : "How it works after you enrol",
      "<ol class=\"how-steps\">" +
        (ar
          ? "<li>تجد الدورة في <b>منصتي ← الدورات</b> بدروسها واختباراتها.</li>" +
            (c.mode !== "Self-paced"
              ? "<li>الحصص الحضورية تظهر في <b>جدول الحصص</b> ومعها رقم القاعة.</li>"
              : "") +
            "<li>الواجبات والاختبارات ونتائجك ومتابعة تقدّمك في <b>أدوات الدراسة</b>.</li><li>الكتب التي تشتريها من المتجر تفتح في <b>مكتبتي</b>.</li>"
          : "<li>Find the course in <b>My platform → Courses</b> with its lessons and quizzes.</li>" +
            (c.mode !== "Self-paced"
              ? "<li>In-person classes appear in your <b>Class schedule</b> with the classroom.</li>"
              : "") +
            "<li>Assignments, quizzes, results and progress are under <b>Study tools</b>.</li><li>Books you buy in the store open in <b>My library</b>.</li>") +
        "</ol>",
      "how",
    ) +
    '</div><aside class="cx-side"><div class="cx-card">' +
    (video
      ? '<div class="video-frame"><iframe title="' +
        esc(c.title) +
        '" src="' +
        esc(video) +
        '" allow="fullscreen; encrypted-media" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"></iframe></div>'
      : c.file
        ? '<img class="cx-cover" alt="" src="' + img(c.file) + '"/>'
        : "") +
    '<div class="cx-buy"><p class="price">' +
    priceTag(c, ar) +
    '</p><div class="cx-actions">' +
    action(c, ar, base, user, joined) +
    login +
    '</div><p role="alert" id="join-error" hidden></p><ul class="cx-facts">' +
    side
      .map(
        ([n, k, v]) =>
          "<li>" + icon(n) + "<span>" + esc(k) + '</span><b dir="auto">' + esc(v) + "</b></li>",
      )
      .join("") +
    "</ul></div></div></aside></div></section></div>";
  // What the page shows about the course, for search engines.
  const price = priceOf(c);
  const schema = {
    "@type": "Course",
    name: c.title,
    description: (c.summary || c.seoDescription || c.title).slice(0, 500),
    ...(c.file ? { image: img(c.file) } : {}),
    inLanguage: ["en", "ar"],
    ...(c.level ? { educationalLevel: c.level } : {}),
    provider: { "@id": "__ORIGIN__/#organization" },
    offers: {
      "@type": "Offer",
      category: price ? "Paid" : "Free",
      price: price.toFixed(2),
      priceCurrency: c.currency || "USD",
      availability: "https://schema.org/InStock",
    },
    hasCourseInstance: {
      "@type": "CourseInstance",
      courseMode: c.mode === "Self-paced" ? "Online" : "Onsite",
      ...(teacher ? { instructor: { "@type": "Person", name: teacher } } : {}),
    },
  };
  return {
    title: c.seoTitle || c.title,
    description: (c.seoDescription || c.summary || c.body || "").slice(0, 155),
    share: img(c.file),
    html,
    schema,
  };
}

// Categories of the published courses, for the website's Categories menu.
export function courseCategories(s: State) {
  return [
    ...new Set(
      courseList(s)
        .map((c) => c.program)
        .filter(Boolean) as string[],
    ),
  ].map((value) => ({
    value,
    en: value,
    ar: pick(true, programs, value),
  }));
}

// The two halves of the website's library, at the top of each.
export function libraryTabs(lang: Lang, current: "books" | "courses") {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const tab = (key: string, href: string, label: string) =>
    '<a href="' +
    base +
    href +
    '"' +
    (key === current ? ' aria-current="page"' : "") +
    ">" +
    label +
    "</a>";
  return (
    '<nav class="wrap library-tabs" aria-label="' +
    (ar ? "أقسام المكتبة" : "Library sections") +
    '">' +
    tab("books", "/library", ar ? "📚 الكتب" : "📚 Books") +
    tab(
      "courses",
      "/library/courses",
      ar ? "🎓 الدورات" : "🎓 Courses",
    ) +
    "</nav>"
  );
}
