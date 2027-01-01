import { autoDir } from "./direction";
import model from "./v18.json";
import dictionary from "./ar.json";
import { formatArticle } from "./rich.ts";
import { THEME_BOOT } from "./theme.ts";
import { embedUrl } from "./embed.ts";
import { describe } from "./alts.ts";
import { requestForm } from "./forms.ts";
import { checkTree, cleanTree, layoutHtml, type Node as LayoutNode } from "./layout.ts";
import {
  check,
  safeUrl,
  choice,
  str,
  record,
  richText as richCleaner,
  type State,
  type User,
  BRAND_FONTS,
  type Brand,
  type SiteSettings,
} from "./domain";
export type Locale = "en" | "ar";
export type Style = {
  bg?: string;
  buttonColor?: string;
  buttonBg?: string;
  buttonRadius?: number;
  lineHeight?: number;
  shadow?: string;
  color?: string;
  font?: string;
  pad?: number;
  size?: number;
  radius?: number;
  align?: string;
  hide?: string[];
  audience?: string;
};
export type Block = {
  key: string;
  type: string;
  en: string[];
  ar: string[];
  images: string[];
  alts: string[];
  links: string[];
  style: Style;
  // A section built from rows, columns and elements (type "layout").
  tree?: LayoutNode;
};
type Template = {
  label: string;
  texts: string[];
  // Arabic texts written for this section (instead of the shared
  // dictionary), in the same order as texts.
  ar?: string[];
  links: string[];
  images: string[];
  alts: string[];
  html: string;
};
export type MenuItem = { en: string; ar: string; href: string };
export type Page = {
  slug: string;
  post: boolean;
  byline?: string;
  category?: string;
  arCategory?: string;
  title: string;
  arTitle: string;
  description: string;
  arDescription: string;
  canonical: string;
  share: string;
  // The Arabic version's picture; the English one is "share".
  arShare?: string;
  noindex: boolean;
  nofollow: boolean;
  sitemap: boolean;
  // Blog articles: tags, featured and pinned, comments allowed, a video at
  // the top, the picture's description, search title and focus keyword,
  // waiting for review, and the time a scheduled article goes live.
  tags?: string[];
  featured?: boolean;
  pinned?: boolean;
  comments?: boolean;
  video?: string;
  shareAlt?: string;
  arShareAlt?: string;
  metaTitle?: string;
  arMetaTitle?: string;
  keyword?: string;
  review?: boolean;
  publishAt?: string;
  blocks: Block[];
  menu: MenuItem[];
  rates: number[];
};
export const builtins: Record<string, { cls: string; layers: string[] }> = {
  ...model.pages,
  // The blog lists the real articles; the design's sample cards are left out.
  blog: {
    ...model.pages.blog,
    layers: model.pages.blog.layers.filter((k: string) => k !== "blog-1"),
  },
};
export const templates: Record<string, Template> = model.templates;
// The styles' and scripts' version (next.config.mjs), so browsers keep them
// for a year and still fetch each new release.
export const ASSET_V = process.env.ASSET_V ? "?v=" + process.env.ASSET_V : "";
export const extras: Record<string, string> = {
  layout: "Section",
  text: "Text",
  article: "Article section",
  rich: "Article text",
  split: "Image & text",
  hero: "Hero",
  cta: "Call to action",
  video: "Video",
  faq: "FAQ",
  picture: "Image",
  cards: "Feature cards",
  "uma-0": "Welcome photo",
  "uma-1": "Three strengths",
  "uma-2": "Program cards",
  "uma-3": "Photo and text",
  "uma-18": "Two photos and text",
  "uma-4": "How to join",
  "uma-13": "Choose your path",
  "uma-9": "Mission and vision",
  "uma-10": "Three values",
  "uma-24": "Four skills with icons",
  "uma-26": "Three levels",
  "uma-34": "In the classroom",
  "uma-40": "Admissions steps",
  "uma-44": "Learning materials",
  "uma-47": "Directions and WhatsApp",
  "uma-50": "Questions with photos",
  "uma-22": "Ask about schedules",
  "uma-6": "Banner: ready to join",
  "home-0": "V18 · Welcome",
  "home-1": "V18 · About",
  "home-2": "V18 · Programs",
  "home-4": "V18 · Learning options",
  "home-5": "V18 · Steps",
  "home-6": "V18 · Banner",
  "pricing-3": "Price calculator",
  "pricing-5": "Plan comparison",
  "arabic-1": "Skills grid",
  "about-3": "Academy values",
  "methodology-2": "Learning cycle",
};
export const dict: Record<string, string> = dictionary;
// The main menu, as in the academy's approved design.
const initialMenu = [
  ["Home", "الرئيسية", "/"],
  ["About", "من نحن", "/about"],
  ["Programs", "البرامج", "/programs"],
  ["Academy Life", "الحياة في الأكاديمية", "/academy-life"],
  ["Admissions", "القبول", "/admissions"],
  ["Contact Us", "تواصل معنا", "/contact"],
];
// Menus saved before the order changed follow the new default; a menu the
// administrator edited in Website Studio is kept as it is.
const oldDefault = "/ /about /programs /courses /pricing /blog /bookstore";
// The address a page is served at: the store and course catalogue are the
// two halves of the library.
export function publicPath(slug: string) {
  return slug === "bookstore"
    ? "library"
    : slug === "courses"
      ? "library/courses"
      : slug;
}
export function siteMenu(page: Page) {
  const menu = page.menu || [];
  const chosen =
    menu.map((m) => m.href).join(" ") === oldDefault
      ? initialMenu.map(([en, ar, href]) => ({ en, ar, href }))
      : menu;
  // Courses live in the library now: no separate Courses item, and the
  // old store address points at the library.
  return chosen
    .filter((m) => m.href !== "/courses")
    .map((m) =>
      m.href === "/bookstore"
        ? { ...m, href: "/library", en: "Library", ar: "المكتبة" }
        : m,
    );
}
// The academy's programs, under "Programs" in the header.
const programPages = [
  ["For Children", "للأطفال", "/children"],
  ["For Women", "للسيدات", "/women"],
  ["Arabic Language", "اللغة العربية", "/arabic"],
  ["Quran & Tajweed", "القرآن والتجويد", "/quran-tajweed"],
  ["Islamic Studies", "الدراسات الإسلامية", "/islamic"],
  ["English Language", "اللغة الإنجليزية", "/english"],
  ["Curriculum & Levels", "المنهج والمستويات", "/curriculum"],
];
// Turns the header's Programs link into a dropdown of the programs, keeping
// the link's own label and a first entry for the programs overview page.
export function programsMenu(html: string, lang: "en" | "ar") {
  const base = lang === "ar" ? "/ar" : "";
  return html.replace(
    new RegExp(
      '<a href="' + base + '/programs" ?(aria-current="page")?>([^<]*)</a>',
    ),
    (_, current, label) =>
      '<details class="cats programs-menu"><summary' +
      (current ? ' aria-current="page"' : "") +
      ">" +
      label +
      '</summary><div><a href="' +
      base +
      '/programs">' +
      (lang === "ar" ? "كل البرامج" : "All programs") +
      "</a>" +
      programPages
        .map(
          ([en, ar, href]) =>
            '<a href="' +
            base +
            href +
            '">' +
            esc(lang === "ar" ? ar : en) +
            "</a>",
        )
        .join("") +
      "</div></details>",
  );
}
// A "Categories" menu built from the published courses' categories, each
// opening the course catalogue filtered to it.
export function categoriesMenu(
  cats: { value: string; en: string; ar: string }[],
  lang: "en" | "ar",
) {
  if (!cats.length) return "";
  const base = lang === "ar" ? "/ar" : "";
  return (
    '<details class="cats"><summary>' +
    (lang === "ar" ? "التصنيفات" : "Categories") +
    "</summary><div>" +
    cats
      .map(
        (c) =>
          '<a href="' +
          base +
          "/library/courses?category=" +
          encodeURIComponent(c.value) +
          '">' +
          esc(c[lang]) +
          "</a>",
      )
      .join("") +
    "</div></details>"
  );
}
export function block(type: string, key: string = crypto.randomUUID()): Block {
  if (type === "layout") return { key, type, en: [], ar: [], images: [], alts: [], links: [], style: {}, tree: newSection() };
  let t = templates[type],
    en = t?.texts || ["Section title", "Write your content here."],
    ar = t?.ar ? [...t.ar] : en.map((x) => dict[x] || x);
  if (type === "home-0") ar[4] = "والدراسات الإسلامية";

  let imgs: string[] = [],
    links: string[] = [];
  if (!t) {
    ar = ["عنوان القسم", "اكتب المحتوى هنا."];
    if (["hero", "cta"].includes(type)) {
      en = [...en, "Get started"];
      ar.push("ابدأ الآن");
      links = ["/placement"];
    }
    if (["hero", "split", "picture"].includes(type)) imgs = ["/v18/60.webp"];
    if (type === "video") links = [""];
    if (type === "picture") {
      en = [];
      ar = [];
    }
    if (type === "cards") {
      en = [
        "Benefits",
        "First",
        "Description",
        "Second",
        "Description",
        "Third",
        "Description",
      ];
      ar = [
        "المزايا",
        "الأولى",
        "التفاصيل",
        "الثانية",
        "التفاصيل",
        "الثالثة",
        "التفاصيل",
      ];
    }
  }
  return {
    type,
    key,
    en,
    ar,
    style: {},
    images: t?.images || imgs,
    links: t?.links || links,
    alts: t?.alts || imgs.map(() => ""),
  };
}
// Search descriptions of the built-in pages (English, Arabic), 120–160
// characters, written from what each page says. The Website Studio can still
// replace them per page.
const descriptions: Record<string, [string, string]> = {
  "curriculum": ["UMA Academy's curriculum and levels: a clear path from foundations to independent practice, with the At-Takallum and Al-Alami Arabic book series.", "منهج أكاديمية أمة ومستوياتها: مسار واضح من الأساسيات إلى الممارسة المستقلة، مع سلسلتي التكلم والعالمي لتعليم العربية للأطفال والكبار."],
  "admissions": ["How to join UMA Academy in New Cairo: contact us, choose a program, check your child's level, confirm the group and start in-person classes.", "كيف تنضم إلى أكاديمية أمة في القاهرة الجديدة: تواصل معنا، واختر البرنامج، وحدّد المستوى، وأكّد المجموعة، ثم ابدأ الحصص الحضورية."],
  "academy-life": ["See daily life at UMA Academy in El Rehab: reading together, Quran circles, creative projects, women's classes, teamwork and celebrating progress.", "شاهد الحياة اليومية في أكاديمية أمة بالرحاب: القراءة معًا وحلقات القرآن والمشروعات الإبداعية وحصص السيدات والعمل الجماعي والاحتفال بالتقدّم."],
  "english": ["In-person English classes in New Cairo: build listening, speaking, reading and writing through partner conversations, stories and practical writing.", "حصص إنجليزية حضورية في القاهرة الجديدة: استماع وتحدث وقراءة وكتابة من خلال المحادثات الثنائية والقصص والكتابة العملية في الفصل."],
  "women": ["Women's programs at UMA Academy in New Cairo: in-person Arabic, Quran and Tajweed, Islamic studies and English classes in a supportive community.", "برامج السيدات في أكاديمية أمة بالقاهرة الجديدة: حصص حضورية في العربية والقرآن والتجويد والدراسات الإسلامية والإنجليزية في مجتمع داعم."],
  "children": ["Children's programs at UMA Academy in El Rehab: Arabic, Quran and Tajweed, Islamic studies and English in a warm, international, in-person environment.", "برامج الأطفال في أكاديمية أمة بالرحاب: العربية والقرآن والتجويد والدراسات الإسلامية والإنجليزية في بيئة تعليمية حضورية دولية ودافئة."],
  "home": ["In-person Arabic, Quran and Tajweed, Islamic studies and English classes for children and women from international families in El Rehab, New Cairo.", "حصص حضورية في العربية والقرآن والتجويد والدراسات الإسلامية والإنجليزية للأطفال والسيدات من العائلات الدولية في الرحاب بالقاهرة الجديدة."],
  "about": ["About UMA Academy in New Cairo: our mission, vision and values, and how we work with international families to support each child's learning and faith.", "عن أكاديمية أمة في القاهرة الجديدة: رسالتنا ورؤيتنا وقيمنا، وكيف نعمل مع العائلات الدولية لدعم تعلّم كل طفل ونموه وتقوية إيمانه."],
  "programs": ["Choose a program at UMA Academy: Arabic, Quran and Tajweed, Islamic studies or English, taught in person to children and women in New Cairo, Egypt.", "اختر برنامجك في أكاديمية أمة: العربية أو القرآن والتجويد أو الدراسات الإسلامية أو الإنجليزية، حضوريًا للأطفال والسيدات في القاهرة الجديدة."],
  "arabic": ["Learn Arabic in person in New Cairo, from first letters to everyday conversations: listening, speaking, reading and writing at three clear levels.", "تعلّم العربية حضوريًا في القاهرة الجديدة، من الحروف الأولى إلى المحادثات اليومية: استماع وتحدث وقراءة وكتابة في ثلاثة مستويات واضحة."],
  "quran": ["Learn to read the Quran in person in El Rehab, New Cairo: five steps from the Arabic letters to the Mushaf, for children from age 5 and for women.", "تعلّم قراءة القرآن حضوريًا في الرحاب بالقاهرة الجديدة: خمس خطوات من الحروف العربية إلى المصحف، للأطفال من 5 سنوات وللسيدات."],
  "tajweed": ["In-person Tajweed in New Cairo for students who already read the Quran: recite to your teacher and refine each sound, elongation and stop in four levels.", "تجويد حضوري في القاهرة الجديدة لمن يقرأ من المصحف: اتلُ على المعلمة وحسّن كل صوت ومدّ ووقف في أربعة مستويات متدرجة."],
  "islamic": ["In-person Islamic studies in New Cairo: faith, worship, the Prophet's Seerah and Islamic manners, in a balanced program for children and women.", "دراسات إسلامية حضورية في القاهرة الجديدة: الإيمان والعبادة والسيرة النبوية والآداب الإسلامية، في برنامج متوازن للأطفال والسيدات."],
  "attakallum-kids": ["At-Takallum for Kids at UMA Academy: first Arabic words for ages 5 to 7 through songs, games, pictures and early writing, in person in El Rehab.", "التكلم للأطفال في أكاديمية أمة: أولى الكلمات العربية من 5 إلى 7 سنوات بالأناشيد والألعاب والصور وبدايات الكتابة، حضوريًا في الرحاب."],
  "arabic-teens": ["Arabic for students aged 10 to 15 in New Cairo: discussion, reading, paragraph writing and useful grammar for school and life in Egypt, in person.", "العربية للطلاب من 10 إلى 15 سنة في القاهرة الجديدة: حوار وقراءة وكتابة وقواعد مفيدة للدراسة والحياة في مصر، بحصص حضورية."],
  "arabic-adults": ["Practical Arabic for women living in Egypt: the doctor, the school, the neighbours and home. In-person classes at UMA Academy in El Rehab, New Cairo.", "عربية عملية للسيدات المقيمات في مصر: عند الطبيب وفي المدرسة ومع الجيران وفي البيت. حصص حضورية في أكاديمية أمة بالرحاب."],
  "quran-tajweed": ["Qur'an & Tajweed for all ages: learn to read the Qur'an correctly and beautifully, step by step from the basics, in in-person classes with qualified teachers.", "القرآن والتجويد لجميع الأعمار: تعلّم قراءة القرآن قراءة صحيحة وجميلة خطوة بخطوة من الأساسيات، في حصص حضورية مع معلمين مؤهّلين."],
  "methodology": ["How UMA Academy teaches: what happens in one lesson from start to finish, how teachers correct, and what families can do at home each day.", "كيف تعلّم أكاديمية أمة: ماذا يحدث في الحصة من بدايتها إلى نهايتها، وكيف تصحح المعلمة، وما دور الأسرة في البيت كل يوم."],
  "quranic-arabic": ["Quranic Arabic at UMA Academy: understand the words and sentences of the verses you recite, surah by surah, with four books and an in-person teacher.", "عربية القرآن في أكاديمية أمة: افهم كلمات الآيات التي تتلوها وجملها، سورة بعد سورة، بأربعة كتب ومع معلمة أمامك في الفصل."],
  "pricing": ["What UMA Academy fees depend on, how to ask for the current amount, the steps from your first question to the first class, and the refund rule.", "على ماذا تعتمد رسوم أكاديمية أمة، وكيف تسأل عن المبلغ الحالي، وخطوات الالتحاق من السؤال الأول إلى أول حصة، وقاعدة استرداد الرسوم."],
  "placement": ["Request a free placement test at UMA Academy: a short, friendly meeting in El Rehab where we listen to the learner and suggest the right group.", "اطلب تحديد المستوى مجانًا في أكاديمية أمة: لقاء قصير وودّي في الرحاب نستمع فيه إلى الطالب ونقترح المجموعة المناسبة."],
  "book-class": ["Book an in-person class in Arabic, the Qur'an, Tajweed or Islamic studies: choose the program, day and time that suit you, and our team will confirm with you.", "احجز حصة حضورية في اللغة العربية أو القرآن والتجويد أو الدراسات الإسلامية: اختر البرنامج واليوم والوقت المناسب لك، وسيتواصل معك فريقنا لتأكيد الموعد."],
  "contact": ["Contact UMA Academy admissions: visit us at Gateway Mall, El Rehab, New Cairo, send an inquiry, or ask about programs, levels and current fees.", "تواصل مع قسم القبول في أكاديمية أمة: زرنا في جيت واي مول بالرحاب، القاهرة الجديدة، أو أرسل استفسارك عن البرامج والمستويات والرسوم."],
  "faq": ["Answers about UMA Academy: who can join, where we are in New Cairo, in-person classes, the subjects we teach and how to ask about current fees.", "إجابات عن أكاديمية أمة: من يمكنه الانضمام، وموقعنا في القاهرة الجديدة، والحصص الحضورية، والمواد التي ندرّسها، وكيف تسأل عن الرسوم."],
  "policies": ["UMA Academy's rules for students and parents: conduct, phones, breaks, exams and retakes, discipline steps, fees and refunds, and daily review at home.", "قواعد أكاديمية أمة للطلاب وأولياء الأمور: السلوك والهواتف والاستراحة والامتحانات والإعادة والرسوم والاسترداد والمراجعة اليومية."],
  "blog": ["Articles and learning resources from UMA Academy about learning Arabic, reading the Qur'an, Tajweed and Islamic studies for children and adults.", "مقالات وموارد تعليمية من أكاديمية أمة عن تعلّم اللغة العربية وقراءة القرآن الكريم والتجويد والدراسات الإسلامية للأطفال والكبار."],
  "bookstore": ["The UMA Academy library: PDF and interactive books for learning Arabic and the Qur'an, read inside the platform with your account, with free lessons.", "مكتبة أكاديمية أمة: كتب PDF وكتب تفاعلية لتعلّم العربية والقرآن، تقرؤها داخل المنصة بحسابك، ومنها دروس مجانية تبدأ بها الآن."],
  "courses": ["Self-paced recorded courses from UMA Academy: create a free account, join a course and study Arabic and the Qur'an at your own pace on the platform.", "دورات مسجّلة ذاتية التعلّم من أكاديمية أمة: أنشئ حسابًا مجانيًا، وسجّل في الدورة، وادرس العربية والقرآن بالسرعة التي تناسبك من منصتك."],
  "signup": ["Create your free UMA Academy account: one account for your courses, in-person classes, books and progress, for learners and parents following children.", "أنشئ حسابك المجاني في أكاديمية أمة: حساب واحد لدوراتك وحصصك الحضورية وكتبك ومتابعة تقدّمك، للطلاب ولأولياء الأمور المتابعين لأبنائهم."],
  "privacy": ["How UMA Academy handles personal information: what we collect and why, children's privacy, who can see it, how long we keep it and your choices.", "كيف تتعامل أكاديمية أمة مع البيانات الشخصية: ما نجمعه ولماذا، وخصوصية الأطفال، ومن يطّلع عليها، ومدة الاحتفاظ بها، وحقوقك."],
};
// Search titles of the built-in pages (English, Arabic): the subject first,
// the academy last. Used in the browser tab and search and sharing cards
// only; the page's own heading is unchanged. A title renamed in the Website
// Studio wins.
export const searchTitles: Record<string, [string, string]> = {
  "home": ["Arabic, Quran & Islamic Classes | UMA Academy", "العربية والقرآن في القاهرة الجديدة | أكاديمية أمة"],
  "about": ["About Us: Mission, Vision, Values | UMA Academy", "من نحن: رسالتنا ورؤيتنا وقيمنا | أكاديمية أمة"],
  "programs": ["Arabic, Quran & English Programs | UMA Academy", "برامج العربية والقرآن والإنجليزية | أكاديمية أمة"],
  "arabic": ["Learn Arabic: In-Person Classes | UMA Academy", "تعلّم اللغة العربية بحصص حضورية | أكاديمية أمة"],
  "quran": ["Learn to Read the Quran in New Cairo | UMA Academy", "تعلّم قراءة القرآن في الرحاب | أكاديمية أمة"],
  "tajweed": ["In-Person Tajweed Classes, New Cairo | UMA Academy", "حصص تجويد حضورية في الرحاب | أكاديمية أمة"],
  "islamic": ["In-Person Islamic Studies Classes | UMA Academy", "دروس الدراسات الإسلامية حضوريًا | أكاديمية أمة"],
  "attakallum-kids": ["Arabic for Kids: At-Takallum Program | UMA Academy", "العربية للأطفال: برنامج التكلّم | أكاديمية أمة"],
  "arabic-teens": ["Arabic for Ages 10–15, New Cairo | UMA Academy", "العربية من 10 إلى 15 سنة | أكاديمية أمة"],
  "arabic-adults": ["Arabic for Women Living in Egypt | UMA Academy", "العربية للسيدات المقيمات في مصر | أكاديمية أمة"],
  "quran-tajweed": ["Quran & Tajweed for All Ages | UMA Academy", "القرآن والتجويد لجميع الأعمار | أكاديمية أمة"],
  "methodology": ["How We Teach Arabic and Quran | UMA Academy", "كيف نعلّم العربية والقرآن | أكاديمية أمة"],
  "quranic-arabic": ["Quranic Arabic: Understand the Quran | UMA Academy", "عربية القرآن: افهم لغة القرآن | أكاديمية أمة"],
  "pricing": ["Fees and How to Join | UMA Academy", "الرسوم وخطوات الالتحاق | أكاديمية أمة"],
  "placement": ["Free Arabic & Quran Placement Test | UMA Academy", "اختبار تحديد المستوى مجانًا | أكاديمية أمة"],
  "book-class": ["Book an Arabic or Quran Class | UMA Academy", "احجز حصة حضورية في العربية أو القرآن | أكاديمية أمة"],
  "contact": ["Contact Admissions, New Cairo | UMA Academy", "تواصل مع القبول في القاهرة الجديدة | أكاديمية أمة"],
  "faq": ["Frequently Asked Questions | UMA Academy", "الأسئلة الشائعة | أكاديمية أمة"],
  "policies": ["Academy Policies and Terms | UMA Academy", "سياسات الأكاديمية وشروطها | أكاديمية أمة"],
  "blog": ["Arabic & Quran Learning Blog | UMA Academy", "مدونة تعلّم العربية والقرآن | أكاديمية أمة"],
  "bookstore": ["Arabic & Quran Books Library | UMA Academy", "مكتبة كتب العربية والقرآن | أكاديمية أمة"],
  "courses": ["Recorded Arabic & Quran Courses | UMA Academy", "دورات العربية والقرآن المسجّلة | أكاديمية أمة"],
  "signup": ["Create Your Free Account | UMA Academy", "أنشئ حسابك المجاني | أكاديمية أمة"],
  "children": ["Children's Arabic & Quran Programs | UMA Academy", "برامج العربية والقرآن للأطفال | أكاديمية أمة"],
  "women": ["Women's Arabic & Quran Programs | UMA Academy", "برامج العربية والقرآن للسيدات | أكاديمية أمة"],
  "english": ["In-Person English Classes, New Cairo | UMA Academy", "حصص اللغة الإنجليزية حضوريًا | أكاديمية أمة"],
  "academy-life": ["Academy Life: Classes & Activities | UMA Academy", "الحياة في الأكاديمية: حصص وأنشطة | أكاديمية أمة"],
  "admissions": ["Admissions: How to Join Us | UMA Academy", "القبول والتسجيل: كيف تنضم إلينا | أكاديمية أمة"],
  "curriculum": ["Arabic Curriculum & Levels | UMA Academy", "منهج العربية والمستويات | أكاديمية أمة"],
  "privacy": ["Privacy Policy | UMA Academy", "سياسة الخصوصية | أكاديمية أمة"],
};
// Names of the pages whose address does not spell their title.
const pageTitles: Record<string, [string, string]> = {
  about: ["About Us", "من نحن"],
  programs: ["Our Programs", "برامجنا"],
  children: ["Children’s Programs", "برامج الأطفال"],
  women: ["Women’s Programs", "برامج السيدات"],
  arabic: ["Arabic Language", "اللغة العربية"],
  english: ["English Language", "اللغة الإنجليزية"],
  islamic: ["Islamic Studies", "الدراسات الإسلامية"],
  "quran-tajweed": ["Quran & Tajweed", "القرآن والتجويد"],
  "academy-life": ["Academy Life", "الحياة في الأكاديمية"],
  admissions: ["Admissions", "القبول والتسجيل"],
  curriculum: ["Curriculum & Levels", "المنهج والمستويات"],
  contact: ["Contact Us", "تواصل معنا"],
  faq: ["Frequently Asked Questions", "الأسئلة الشائعة"],
  pricing: ["Fees", "الرسوم"],
  methodology: ["How We Teach", "كيف نعلّم"],
  policies: ["Policies and Terms", "السياسات والشروط"],
  privacy: ["Privacy Policy", "سياسة الخصوصية"],
  "attakallum-kids": ["At-Takallum for Kids", "التكلم للأطفال"],
  "arabic-teens": ["Arabic for Older Students", "العربية للطلاب الأكبر"],
  "arabic-adults": ["Arabic for Adults", "العربية للكبار"],
};
export function initialPage(slug: string, post = false): Page {
  const title =
    slug === "home"
      ? "UMA Academy"
      : slug === "book-class"
      ? "Book an In-Person Class"
      : pageTitles[slug]?.[0] || slug.replaceAll("-", " ").replace(/\b[a-z]/g, (c) => c.toUpperCase());
  const spec = Object.hasOwn(builtins, slug) ? builtins[slug] : null;
  return {
    slug,
    post,
    title,
    arTitle:
      (
        {
          "quranic-arabic": "عربية القرآن",
          islamic: "الدراسات الإسلامية",
          placement: "تحديد المستوى",
          "book-class": "احجز حصة حضورية",
          bookstore: "المكتبة",
          courses: "الدورات",
          signup: "إنشاء حساب",
          blog: "المدونة",
          "quran-tajweed": "القرآن والتجويد",
          arabic: "اللغة العربية",
          home: "أكاديمية أمة",
        } as Record<string, string>
      )[slug] ||
      pageTitles[slug]?.[1] ||
      dict[title] ||
      title,
    description: descriptions[slug]?.[0] || "",
    arDescription: descriptions[slug]?.[1] || "",
    canonical: "",
    share: "",
    noindex: false,
    nofollow: false,
    sitemap: true,
    blocks: (spec?.layers || ["text"]).map((k, i) => block(k, "part" + i)),
    menu: initialMenu.map(([en, ar, href]) => ({ en, ar, href })),
    rates: [12, 11, 10],
  };
}
// A published page that readers may see: a scheduled article only from its
// time on.
export function live(p?: Page, now = Date.now()) {
  return !!p && (!p.publishAt || Date.parse(p.publishAt) <= now);
}
export function published(s: State, slug: string): Page | undefined {
  const pub = s.rows.find((r) => r.kind === "publication" && r.slug === slug)?.page;
  return (
    (live(pub) ? pub : undefined) ||
    (Object.hasOwn(builtins, slug) ? initialPage(slug) : undefined)
  );
}
export function slugify(val: unknown) {
  let v = str(val, 75, true);
  check(
    /^[a-z][a-z0-9-]*$/.test(v) &&
      ![
        "login",
        "lms",
        "api",
        "ar",
        "studio",
        "store",
        "preview",
        "v18",
        "constructor",
        "admin",
        "teacher",
        "student",
      ].includes(v),
    "Use a unique lowercase path",
    400,
  );
  return v;
}
// The languages a page has content in. Posts written in one language only
// are not offered, listed or indexed in the other.
export function pageLangs(p: Page | undefined): Locale[] {
  if (!p?.post) return ["en", "ar"];
  const has = (l: Locale) =>
    p.blocks.some((b) => (b[l] || []).some((t) => String(t || "").trim()));
  const out = (["en", "ar"] as Locale[]).filter(has);
  return out.length ? out : ["en", "ar"];
}
export function validatePage(p: Page) {
  check(
    p && typeof p.slug === "string" && p.slug === p.slug.trim(),
    "Check the page address",
    400,
  );
  slugify(p.slug);
  str(p.title, 120, true);
  str(p.arTitle, 120);
  str(p.description, 500);
  str(p.byline, 90);
  str(p.category, 60);
  str(p.arCategory, 60);
  check(
    typeof p.post === "boolean" &&
      (!p.post || !Object.hasOwn(builtins, p.slug)),
    "Choose a new post path",
    400,
  );
  str(p.arDescription, 500);
  // Article settings.
  check(
    p.tags == null ||
      (Array.isArray(p.tags) && p.tags.length <= 15 && p.tags.every((t) => typeof t === "string" && t.trim().length > 0 && t.length <= 40)),
    "Use up to 15 tags",
    400,
  );
  for (const k of ["featured", "pinned", "comments", "review"] as const)
    check(p[k] == null || typeof p[k] === "boolean", "Invalid setting", 400);
  if (p.video) check(!!embedUrl(p.video), "Use a YouTube or Vimeo link for the video", 400);
  str(p.shareAlt, 200);
  str(p.arShareAlt, 200);
  str(p.metaTitle, 70);
  str(p.arMetaTitle, 70);
  str(p.keyword, 60);
  if (p.publishAt) check(Number.isFinite(Date.parse(p.publishAt)), "Check the publishing time", 400);
  if (p.canonical) {
    safeUrl(p.canonical, false);
    check(!/[?#]/.test(p.canonical), "Invalid canonical URL", 400);
  }
  safeUrl(p.share);
  if (p.arShare) safeUrl(p.arShare);
  check(
    Array.isArray(p.blocks) &&
      p.blocks.length <= 60 &&
      Array.isArray(p.menu) &&
      p.menu.length < 18 &&
      JSON.stringify(p).length < 180000,
    "Page too large",
    400,
  );
  for (let m of p.menu) {
    str(m.en, 45, true);
    str(m.ar, 45, true);
    check(safeUrl(m.href), "Enter a link", 400);
  }
  check(
    Array.isArray(p.rates) &&
      p.rates.length === 3 &&
      p.rates.every((n) => Number.isFinite(n) && n > 0 && n < 10000),
    "Invalid plan rates",
    400,
  );
  const keys = new Set<string>();
  check(
    Array.isArray(p.blocks) &&
      p.blocks.every(
        (b) =>
          typeof b.key === "string" &&
          typeof b.type === "string" &&
          b.style &&
          (!b.style.hide || Array.isArray(b.style.hide)),
      ),
    "Check layers",
    400,
  );
  for (let b of p.blocks) {
    check(
      (Object.hasOwn(templates, b.type) || Object.hasOwn(extras, b.type)) &&
        /^[a-z0-9-]{1,70}$/i.test(b.key) &&
        !keys.has(b.key),
      "Invalid block",
      400,
    );
    keys.add(b.key);
    for (let a of [b.en, b.ar, b.alts]) {
      check(Array.isArray(a));
      // A whole article written in the post editor is one block.
      a.forEach((t) => str(t, b.type === "rich" ? 60000 : 16000));
    }
    for (let a of [b.links, b.images]) {
      check(Array.isArray(a));
      a.forEach((t) => safeUrl(t));
    }
    if (b.type === "header" || b.type === "footer")
      check(p.slug === "layout", "Use the layout editor", 400);
    if (b.type === "layout") {
      check(!!b.tree, "Invalid block", 400);
      checkTree(b.tree!);
    } else check(b.tree == null, "Invalid block", 400);
    const z = b.style;
    if (z.hide)
      for (let target of z.hide)
        choice(target, ["mobile", "tablet", "desktop", "en", "ar"]);
    if (z.audience) choice(z.audience, ["Everyone", "Visitors", "Members"]);
    if (z.font)
      choice(z.font, ["Arial", "Georgia", "Tahoma", "Verdana", "system-ui"]);
    if (z.align) choice(z.align, ["start", "center", "end", "justify"]);
    if (z.shadow) choice(z.shadow, ["Soft", "Raised", "None"]);
    if (z.lineHeight != null)
      check(
        Number.isFinite(z.lineHeight) && z.lineHeight >= 1 && z.lineHeight <= 3,
        "Invalid line height",
        400,
      );
    for (let c of [z.color, z.bg, z.buttonBg, z.buttonColor])
      if (c)
        check(
          typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c),
          "Invalid color",
          400,
        );
    for (let n of [z.size, z.pad, z.radius, z.buttonRadius])
      if (n != null)
        check(Number.isFinite(n) && n >= 0 && n <= 140, "Invalid size", 400);
  }
  for (const singleton of ["pricing-3", "placement-1", "contact-1", "uma-48", "book-class-1"])
    check(
      p.blocks.filter((b) => b.type === singleton).length <= 1,
      "Only one instance of each form or price calculator per page",
      400,
    );
  if (p.slug === "layout")
    check(
      ["header", "footer"].every(
        (k) => p.blocks.filter((b) => b.type === k).length === 1,
      ),
      "The global layout needs a header and footer",
      400,
    );
}
export function savePage(s: State, u: User, p: any) {
  check(u.role === "admin" && u.enabled);
  let page: Page = p.page;
  validatePage(page);
  const slug = page.slug,
    latest = s.rows.find(
      (r) =>
        r.slug === slug && ["draft", "publication", "removed"].includes(r.kind),
    );
  check(
    (latest?.id || "") === (p.base || ""),
    "A newer revision exists. Reopen this page.",
    409,
  );
  // Article text from the post editor keeps only safe formatting.
  page = {
    ...page,
    blocks: page.blocks.map((b) =>
      b.type === "layout" && b.tree
        ? { ...b, tree: cleanTree(b.tree) }
        : b.type === "rich"
        ? {
            ...b,
            en: [str(b.en[0], 200), richCleaner.clean(b.en[1] || "", 60000).html],
            ar: [str(b.ar[0], 200), richCleaner.clean(b.ar[1] || "", 60000).html],
          }
        : b,
    ),
  };
  let kind = choice(p.action, ["draft", "publication", "remove"]);
  if (kind === "remove") {
    check(!Object.hasOwn(builtins, slug), "Built-in page", 400);
    check(latest && latest.kind !== "removed", "Page unavailable", 409);
    for (let r of s.rows)
      if (r.slug === slug && ["publication", "draft"].includes(r.kind))
        r.kind = "revision";
    s.rows.unshift(
      record("removed", latest.title, "Archived", u.id, {
        page: latest.page,
        slug,
      }),
    );
    return;
  }
  for (let r of s.rows)
    if (r.slug === slug && r.kind === "removed") r.kind = "revision";
  if (kind === "publication") {
    check(
      page.blocks.length > 0 &&
        page.blocks.every((b) => b.type !== "video" || b.links[0]),
      "Complete or remove empty blocks",
      400,
    );
    for (let r of s.rows)
      if (r.kind === "publication" && r.slug === slug) r.kind = "revision";
  }
  for (let r of s.rows)
    if (r.kind === "draft" && r.slug === slug) r.kind = "revision";
  let row = record(
    kind,
    page.title,
    kind === "draft" ? (page.review ? "In review" : "Draft") : "Published",
    u.id,
    { page, slug },
  );
  s.rows.unshift(row);
}
// Saved sections: a built section kept to add again on any page (the
// visual editor lists them under "My saved sections").
export function savedSection(s: State, u: User, p: any) {
  check(u.role === "admin" && u.enabled);
  if (p.action === "deleteSection") {
    const i = s.rows.findIndex((r) => r.kind === "savedsection" && r.id === p.id);
    check(i >= 0, "Record not found", 404);
    s.rows.splice(i, 1);
    return;
  }
  check(s.rows.filter((r) => r.kind === "savedsection").length < 100, "Up to 100 saved sections", 409);
  const tree = p.tree as LayoutNode;
  checkTree(tree);
  check(JSON.stringify(tree).length < 120000, "This section is too large to save", 413);
  s.rows.unshift(record("savedsection", str(p.title, 80, true), "Saved", u.id, { tree: cleanTree(tree) } as any));
}
export const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
function url(raw: string, l: Locale) {
  try {
    let u = safeUrl(raw);
    return esc(
      !u
        ? "#"
        : l === "ar" &&
            u.startsWith("/") &&
            !/^\/(login|api|lms|v18)(\/|$)/.test(u)
          ? "/ar" + (u === "/" ? "" : u)
          : u,
    );
  } catch {
    return "#";
  }
}

export { autoDir };
export function richText(src: string, l: Locale) {
  return formatArticle(src, (path) => url(path, l), esc);
}
function image(raw: string) {
  try {
    return esc(safeUrl(raw));
  } catch {
    return "";
  }
}
// The AdSense publisher ID, set once the account exists (ca-pub-…).
export function adsenseClient() {
  const id = process.env.ADSENSE_CLIENT || "";
  return /^ca-pub-\d{10,20}$/.test(id) ? id : "";
}
// One section's HTML, as the site shows it: used by the page renderer and by
// the visual editor, so both always look the same.
export function blockHtml(
  b: Block,
  i: number,
  o: { lang: Locale; layout: Page; slug: string; member: boolean; editing: boolean; selectable: boolean },
) {
  const { lang, layout, slug, member, editing, selectable } = o;
  const rtl = lang === "ar";
    let style = b.style || {},
      hide = style.hide || [];
    if (
      !editing &&
      (hide.includes(lang) ||
        (style.audience === "Members" && !member) ||
        (style.audience === "Visitors" && member))
    )
      return "";
    let t = (i: number) => esc(b[lang][i] ?? b.en[i] ?? ""),
      ln = (i: number) => url(b.links[i], lang),
      img = (i: number) => image(b.images[i]),
      alt = (i: number) => esc(describe(b.images[i] || "", b.alts[i] || "", lang));
    let content = "";
    let menu = siteMenu(layout)
      .map(
        (m) =>
          '<a href="' +
          url(m.href, lang) +
          '" ' +
          (m.href === (slug === "home" ? "/" : "/" + publicPath(slug))
            ? 'aria-current="page"'
            : "") +
          ">" +
          esc(m[lang]) +
          "</a>",
      )
      .join("");
    if (b.type === "layout" && b.tree)
      content = '<div class="lx-wrap">' + layoutHtml(b.tree, lang) + "</div>";
    else if (Object.hasOwn(templates, b.type))
      content = templates[b.type].html.replace(
        /__(?:([TLIA])(\d+)|(NAV|LOCALE|LANG))__/g,
        (_, k, n, tag) =>
          tag === "NAV"
            ? menu
            : tag === "LANG"
              ? rtl
                ? '<abbr title="English" lang="en">E</abbr>'
                : '<abbr title="العربية" lang="ar">ع</abbr>'
              : tag === "LOCALE"
                ? (rtl ? "" : "/ar") +
                  (slug === "home" ? "/" : "/" + esc(publicPath(slug)))
                : b.type === "header" && member && k === "T" && +n === 0
                  ? rtl
                    ? "منصتي"
                    : "My platform"
                  : b.type === "header" && member && k === "L" && +n === 1
                    ? "/lms"
                    : ({ T: t, L: ln, I: img, A: alt } as any)[k](+n),
      );
    else {
      const visual =
        '<img loading="lazy" src="' + img(0) + '" alt="' + alt(0) + '"/>';
      const text =
        "<div><h2>" +
        t(0) +
        '</h2><p class="lead">' +
        t(1) +
        "</p>" +
        (b.links[0] && b.type !== "video"
          ? '<a class="btn" href="' + ln(0) + '">' + t(2) + "</a>"
          : "") +
        "</div>";
      content =
        '<div class="wrap added ' +
        esc(b.type) +
        '">' +
        (b.type === "picture"
          ? visual
          : b.type === "article"
            ? (t(0) ? "<h2>" + t(0) + "</h2>" : "") +
              richText(b[lang][1] ?? b.en[1] ?? "", lang)
            : b.type === "rich"
              ? (t(0) ? "<h2>" + t(0) + "</h2>" : "") +
                // Cleaned when saved; the server cleans again before showing.
                (typeof window === "undefined"
                  ? autoDir(richCleaner.clean(b[lang][1] ?? "", 60000).html)
                  : String(b[lang][1] ?? ""))
            : b.type === "video"
              ? "<h2>" +
                t(0) +
                '</h2><video controls preload="metadata" src="' +
                ln(0) +
                '"></video><p>' +
                t(1) +
                "</p>"
              : b.type === "faq"
                ? "<details><summary>" +
                  t(0) +
                  "</summary>" +
                  t(1) +
                  "</details>"
                : b.type === "cards"
                  ? "<h2>" +
                    t(0) +
                    '</h2><div class="grid">' +
                    [1, 3, 5]
                      .map(
                        (j) =>
                          '<div class="card"><h3>' +
                          t(j) +
                          "</h3><p>" +
                          t(j + 1) +
                          "</p></div>",
                      )
                      .join("") +
                    "</div>"
                  : text + (b.images[0] ? visual : "")) +
        "</div>";
    }
    // The request forms: drawn here, sent in place by public/website.js.
    content = content.replace(
      /(<form\b[^>]*\bid="(placement|contact|booking)-form")[^>]*><\/form>/,
      (_, open, kind) =>
        open + ' data-request method="post" action="/api/academy">' + requestForm(kind, lang) + "</form>",
    );
    let id = "b" + i + "-" + (selectable ? "e" : "v") + "-" + b.key;
    let styles = [
      style.pad != null ? "padding-block:" + style.pad + "px!important" : "",
      style.bg ? "background:" + style.bg + "!important" : "",
      style.shadow
        ? "box-shadow:" +
          (style.shadow === "Soft"
            ? "0 5px 18px #20263c16"
            : style.shadow === "Raised"
              ? "0 12px 42px #20263c29"
              : "none") +
          "!important"
        : "",
      style.radius != null
        ? "border-radius:" + style.radius + "px!important"
        : "",
    ].join(";");
    let typography = [
      style.color ? "color:" + style.color + "!important" : "",
      style.lineHeight ? "line-height:" + style.lineHeight + "!important" : "",
      style.font ? "font-family:" + style.font + "!important" : "",
      style.align ? "text-align:" + style.align + "!important" : "",
      style.size ? "font-size:" + style.size + "px!important" : "",
    ].join(";");
    let css = '[data-part="' + id + '"]';
    const btn = [
      style.buttonBg
        ? "background:" +
          style.buttonBg +
          "!important;border-color:" +
          style.buttonBg +
          "!important"
        : "",
      style.buttonColor ? "color:" + style.buttonColor + "!important" : "",
      style.buttonRadius != null
        ? "border-radius:" + style.buttonRadius + "px!important"
        : "",
    ].join(";");
    let media = [
      "(max-width:600px)",
      "(min-width:601px) and (max-width:1000px)",
      "(min-width:1001px)",
    ]
      .map((m, j) =>
        hide.includes(["mobile", "tablet", "desktop"][j])
          ? "@media " + m + "{" + css + "{display:none!important}}"
          : "",
      )
      .join("");
    let attrs =
      ' data-part="' +
      esc(id) +
      '"' +
      (editing && selectable ? ' data-select="' + i + '"' : "");
    return (
      "<style>" +
      css +
      "{" +
      styles +
      "}" +
      css +
      "," +
      css +
      " :is(h1,h2,h3,p,span,a,li,strong,summary){" +
      typography +
      "}" +
      css +
      " .btn.btn{" +
      btn +
      "}" +
      media +
      "</style>" +
      content.replace(/^<([a-z]+)/, "<$1" + attrs)
    );
  }

export function render(
  page: Page,
  layout: Page,
  lang: Locale,
  member: boolean,
  editing = false,
  more = "",
  dates?: { published: string; updated: string },
) {
  const rtl = lang === "ar",
    slug = page.slug;
  const html = (b: Block, i: number, selectable = false) =>
    blockHtml(b, i, { lang, layout, slug, member, editing, selectable });
  const prefix = layout.blocks
    .map((b, i) =>
      b.type === "footer" ? "" : html(b, i, page.slug === "layout"),
    )
    .join("");
  const footer = layout.blocks
    .map((b, i) =>
      b.type === "footer" ? html(b, i, page.slug === "layout") : "",
    )
    .join("");
  const detail = page.slug === "layout" ? initialPage("home") : page;
  const title = esc((rtl ? page.arTitle : "") || page.title),
    // The document title: the page's search title while its name is the
    // built-in one (the library's two tabs included), else "Name | Academy".
    base = Object.hasOwn(builtins, page.slug) ? initialPage(page.slug) : null,
    named =
      !!base &&
      !page.post &&
      (page.title === base.title || /^Library · /.test(page.title)) &&
      (!rtl || !page.arTitle || page.arTitle === base.arTitle || /^المكتبة · /.test(page.arTitle)),
    brand = rtl ? "أكاديمية أمة" : "UMA Academy",
    seoTitle = esc((rtl ? page.arMetaTitle : page.metaTitle) || ""),
    docTitle = seoTitle
      ? seoTitle
      : named && searchTitles[page.slug]
        ? esc(searchTitles[page.slug][rtl ? 1 : 0])
        : title === "UMA Academy" || title === brand
          ? title
          : title + " | " + brand,
    desc = esc(
      (rtl ? page.arDescription : "") ||
        page.description ||
        page.blocks[0]?.[lang].find((x) => x.length > 45) ||
        "",
    );
  const noindex =
    editing || page.noindex || process.env.ACADEMY_LIVE !== "1";
  const category = rtl ? page.arCategory || page.category : page.category;
  const byline = page.byline?.trim() || "UMA Academy";
  // Each language can have its own picture; Arabic falls back to the English one.
  const picture = (rtl && page.arShare) || page.share;
  const structured = page.post
    ? JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: rtl ? page.arTitle || page.title : page.title,
        inLanguage: lang,
        description: (rtl ? page.arDescription : page.description) || undefined,
        articleSection: category || undefined,
        image: picture || undefined,
        author: {
          "@type": page.byline?.trim() ? "Person" : "Organization",
          name: byline,
        },
        datePublished: dates?.published,
        dateModified: dates?.updated,
        keywords: page.tags?.length ? page.tags.join(", ") : undefined,
        publisher: {
          "@type": "Organization",
          name: "UMA Academy",
          url: "https://www.uma-academy.example",
        },
      }).replace(/</g, "\\u003c")
    : "";
  const intro = page.post
    ? '<div class="wrap article-intro"><a href="' +
      (rtl ? "/ar" : "") +
      '/blog">' +
      (rtl ? "المدونة" : "Blog") +
      "</a>" +
      (category ? " · " + esc(category) : "") +
      "<h1>" +
      title +
      "</h1><p>" +
      esc(byline) +
      (dates
        ? " · " +
          esc(
            new Date(dates.published).toLocaleDateString(
              rtl ? "ar-EG" : "en-GB",
              {
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              },
            ),
          )
        : "") +
      "</p>" +
      (picture
        ? '<img class="article-cover" src="' +
          image(picture) +
          '" alt="' +
          (esc((rtl && page.arShareAlt) || page.shareAlt || "") || title) +
          '"/>'
        : "") +
      // The featured video, under the picture.
      (page.video && embedUrl(page.video)
        ? '<div class="article-video"><iframe src="' +
          esc(embedUrl(page.video)!) +
          '" title="' +
          title +
          '" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>'
        : "") +
      (page.tags?.length
        ? '<p class="article-tags">' +
          page.tags.map((t) => "<span>#" + esc(t) + "</span>").join(" ") +
          "</p>"
        : "") +
      "</div>"
    : "";
  return (
    '<!doctype html><html dir="' +
    (rtl ? "rtl" : "ltr") +
    '" lang="' +
    lang +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    docTitle +
    '</title><meta name="description" content="' +
    desc +
    '"><meta name="robots" content="' +
    (noindex ? "noindex" : "index") +
    "," +
    (noindex || page.nofollow ? "nofollow" : "follow") +
    '"><meta property="og:title" content="' +
    docTitle +
    '"><meta property="og:description" content="' +
    desc +
    '"><meta property="og:type" content="' +
    (page.post ? "article" : "website") +
    '">' +
    // Canonical, language versions, sharing picture and icons are added by
    // lib/seo.ts on public pages; the editor's preview needs none of them.
    // An article's own schema joins the page's one JSON-LD graph (lib/seo.ts);
    // only the editor's preview, which has no graph, shows it alone.
    (structured && editing
      ? '<script type="application/ld+json">' + structured + "</script>"
      : "") +
    (!noindex && adsenseClient()
      ? '<meta name="google-adsense-account" content="' + adsenseClient() + '">'
      : "") +
    '<script>' + THEME_BOOT + '</script>' +
    ["/v18/site.css", "/website.css", "/dark-site.css"]
      .map((f) => '<link rel="stylesheet" href="' + f + ASSET_V + '">')
      .join("") +
    '</head><body data-editor="' +
    editing +
    '" data-rates="' +
    esc(page.rates.join(",")) +
    '">' +
    (editing ? "" : '<a class="skip-link" href="#main">' + (rtl ? "انتقل إلى المحتوى" : "Skip to content") + "</a>") +
    prefix +
    '<main id="main" tabindex="-1"><section class="' +
    (builtins[detail.slug]?.cls || "page") +
    ' active" id="' +
    esc(detail.slug) +
    '">' +
    intro +
    detail.blocks.map((b, i) => html(b, i, page.slug !== "layout")).join("") +
    more +
    "</section></main>" +
    footer +
    '<script src="/website.js' + ASSET_V + '"></script>' +
    (editing ? "" : '<script src="/web-vitals.js' + ASSET_V + '" defer></script><script src="/assistant.js' + ASSET_V + '" defer></script>') +
    (!editing ? '<script src="/v18/motion.js' + ASSET_V + '"></script><script src="/site-motion.js' + ASSET_V + '" defer></script>' : "") +
    "</body></html>"
  );
}

// The scrolling announcement bar under the header, when the administration
// turned it on: each message once in the page's language, repeated so the
// strip loops without a gap. Visitors can close it for their visit.
export function announcementBar(s: State, lang: Locale) {
  const row = s.rows.find((r) => r.kind === "sitebar" && r.status === "Published");
  const items = (row?.bar?.items || []).filter((x) => (x[lang] || x.en || x.ar).trim());
  if (!row || !items.length) return "";
  const one = items
    .map((x) => {
      const text = esc(x[lang] || (lang === "ar" ? x.ar || x.en : x.en || x.ar));
      return x.href
        ? '<a class="tk-item" href="' + esc(x.href) + '">' + text + "</a>"
        : '<span class="tk-item">' + text + "</span>";
    })
    .join("");
  const speed = row.bar!.speed || 40;
  return (
    '<div class="ala-ticker tone-' +
    esc(row.bar!.tone || "copper") +
    '" role="region" aria-label="' +
    (lang === "ar" ? "إعلانات" : "Announcements") +
    '" data-ticker="' +
    esc(row.updated || row.created) +
    '"><div class="tk-viewport"><div class="tk-track" style="--tk-speed:' +
    // Longer strips move at the same pace, not faster.
    Math.round(speed * Math.max(1, items.length / 3)) +
    's"><div class="tk-row">' +
    one +
    '</div><div class="tk-row" aria-hidden="true">' +
    one.replace(/<a /g, '<a tabindex="-1" ') +
    '</div></div></div><button type="button" class="tk-close" aria-label="' +
    (lang === "ar" ? "إغلاق الإعلانات" : "Close announcements") +
    '">×</button></div>'
  );
}

// The offer popup, when turned on and in its dates, on the pages and for the
// people it is meant for. It starts hidden; the website's script opens it
// after its delay and remembers, per offer, when the visitor closed it.
// preview: an administrator's "see it on the site" (shown at once, even off).
export function promoPopup(s: State, lang: Locale, slug: string, member: boolean, preview = false) {
  const row = s.rows.find((r) => r.kind === "sitepopup");
  const q = row?.popup;
  if (!row || !q || (!preview && row.status !== "Published")) return "";
  const now = Date.now();
  if (!preview) {
    if (q.start && Date.parse(q.start) > now) return "";
    if (q.until && Date.parse(q.until) <= now) return "";
    if (q.pages === "home" && slug !== "home") return "";
    if (q.pages === "store" && !/^(library|bookstore|courses|pricing|programs)(\/|$)/.test(slug)) return "";
    if (q.audience === "visitors" && member) return "";
    if (q.audience === "members" && !member) return "";
  }
  const ar = lang === "ar";
  const title = esc((ar ? q.titleAr || q.titleEn : q.titleEn || q.titleAr) || "");
  const text = esc((ar ? q.textAr || q.textEn : q.textEn || q.textAr) || "");
  const cta = esc((ar ? q.ctaAr || q.ctaEn : q.ctaEn || q.ctaAr) || (ar ? "استفد من العرض" : "Get the offer"));
  const href = q.href ? esc(ar && q.href.startsWith("/") && !/^\/(ar|lms|login|api)(\/|$)/.test(q.href) ? "/ar" + (q.href === "/" ? "" : q.href) : q.href) : "";
  const img = q.image && /^(\/|https:\/\/)/.test(q.image) ? esc(q.image) : "";
  let left = q.until ? Math.max(0, Math.floor((Date.parse(q.until) - now) / 1000)) : 0;
  const unit = (k: string, v: number, a: string, e: string) => '<span><b data-u="' + k + '">' + v + "</b><small>" + (ar ? a : e) + "</small></span>";
  const timer = q.until
    ? '<div class="lx-countdown promo-timer" data-until="' + esc(q.until) + '">' +
      unit("d", Math.floor(left / 86400), "يوم", "days") +
      unit("h", Math.floor((left % 86400) / 3600), "ساعة", "hours") +
      unit("m", Math.floor((left % 3600) / 60), "دقيقة", "min") +
      unit("s", left % 60, "ثانية", "sec") +
      "</div>"
    : "";
  left = 0;
  return (
    '<div class="ala-promo size-' + q.size + " layout-" + q.layout + " tone-" + q.tone + '" role="dialog" aria-modal="true" aria-labelledby="promo-title" hidden' +
    ' data-promo="' + esc(row.id + ":" + (row.updated || row.created)) + '" data-delay="' + (preview ? 0 : q.delay) + '" data-often="' + (preview ? "always" : q.often) + '">' +
    '<div class="promo-scrim" data-promo-close></div>' +
    '<div class="promo-box"' + (q.layout === "cover" && img ? ' style="background-image:url(' + img + ')"' : "") + ">" +
    '<button type="button" class="promo-x" data-promo-close aria-label="' + (ar ? "إغلاق" : "Close") + '">×</button>' +
    (img && q.layout !== "cover" ? '<div class="promo-img"><img src="' + img + '" alt=""/></div>' : "") +
    '<div class="promo-body">' +
    '<h2 id="promo-title">' + title + "</h2>" +
    (text ? "<p>" + text.replace(/\n/g, "<br>") + "</p>" : "") +
    timer +
    (q.code
      ? '<div class="promo-code"><span>' + (ar ? "كود الخصم" : "Discount code") + '</span><b dir="ltr">' + esc(q.code) +
        '</b><button type="button" data-promo-copy="' + esc(q.code) + '" data-done="' + (ar ? "نُسخ ✓" : "Copied ✓") + '">' + (ar ? "نسخ" : "Copy") + "</button></div>"
      : "") +
    (href ? '<a class="btn promo-cta" href="' + href + '">' + cta + "</a>" : "") +
    '<button type="button" class="promo-later" data-promo-close>' + (ar ? "ليس الآن" : "Not now") + "</button>" +
    "</div></div></div>"
  );
}

// The identity's style for every page, after the design's own sheets. Nothing
// is added while the approved identity is in use.
export function brandStyle(s: State, lang: Locale) {
  const row = s.rows.find((r) => r.kind === "sitebrand" && r.status === "Published");
  return row?.brand ? brandCss(row.brand, lang) : "";
}
export function brandCss(b: Brand, lang: Locale) {
  const hex = (v: string) => (/^#[0-9a-f]{6}$/i.test(v) ? v : "#000000");
  const font = (v: string) => (BRAND_FONTS.includes(v) ? '"' + v + '"' : "Arial");
  const r = ({ sharp: "6px", soft: "20px", round: "28px" } as Record<string, string>)[b.radius] || "20px";
  const btn = ({ sharp: "4px", soft: "9px", round: "999px" } as Record<string, string>)[b.radius] || "9px";
  // Light pages only: the dark theme keeps its own readable colours.
  const L = "html:not([data-theme=dark]) ";
  return (
    '<style id="brand">html:not([data-theme=dark]){--accent:' + hex(b.primary) + ";--copper:" + hex(b.secondary) +
    ";--ink:" + hex(b.text) + ";--cream:" + hex(b.soft) + ";--r:" + r + "}" +
    L + "body{font-family:" + font(lang === "ar" ? b.arFont : b.enFont) + ",Arial,sans-serif}" +
    L + "footer," + L + ".top," + L + ".banner{background:" + hex(b.dark) + "!important}" +
    L + "footer h3{color:color-mix(in srgb," + hex(b.secondary) + " 45%,#fff)}" +
    L + ".btn{border-radius:" + btn + "}" +
    L + ".btn:not(.secondary){background:linear-gradient(180deg,var(--copper),var(--accent));box-shadow:0 2px 6px color-mix(in srgb,var(--accent) 12%,transparent)}" +
    L + ".btn:not(.secondary):hover{background:color-mix(in srgb,var(--accent) 82%,#000)}" +
    L + ".btn.secondary{color:var(--accent);border-color:var(--copper);background:#fff}" +
    L + ".links a[aria-current=page]{background:color-mix(in srgb,var(--copper) 22%,#fff)}</style>"
  );
}

// The website's settings on every page: header and footer style, extra
// style, the visitors' default mode, and the social links in the footer.
const socialNames: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  youtube: "YouTube",
  x: "X",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
  telegram: "Telegram",
};
export function settingsStyle(st?: SiteSettings) {
  if (!st) return "";
  const rules = [
    st.sticky === false ? ".header{position:relative!important}" : "",
    st.footer === "simple" ? "footer .footer-grid>div:not(:first-child){display:none}footer .footer-grid{grid-template-columns:1fr}" : "",
    st.css ? st.css.replace(/</g, "") : "",
  ].join("");
  return rules ? '<style id="site-settings">' + rules + "</style>" : "";
}
export function socialRow(st: SiteSettings | undefined, lang: Locale) {
  const list = Object.entries(st?.social || {}).filter(([n, u]) => socialNames[n] && /^https:\/\//.test(u));
  if (!list.length) return "";
  return (
    '<nav class="social-links" aria-label="' +
    (lang === "ar" ? "حساباتنا على مواقع التواصل" : "Our social media") +
    '">' +
    list
      .map(([n, u]) => '<a href="' + esc(u) + '" target="_blank" rel="noopener me">' + esc(socialNames[n]) + "</a>")
      .join("") +
    "</nav>"
  );
}
// The visitors' default mode when they have not chosen one.
export function themeDefault(html: string, st?: SiteSettings) {
  if (!st || st.mode === "device" || !st.mode) return html;
  return html.replace(
    "t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'",
    "t='" + (st.mode === "dark" ? "dark" : "light") + "'",
  );
}
// The page visitors see while the site is under maintenance.
export function maintenancePage(st: SiteSettings, lang: Locale, fallback = "") {
  const ar = lang === "ar";
  const text = (ar ? st.arMaintenanceText : st.maintenanceText) || (ar ? "نعمل على تحسين الموقع وسنعود قريبًا." : "We are improving the website and will be back soon.");
  return (
    '<!doctype html><html lang="' + lang + '" dir="' + (ar ? "rtl" : "ltr") +
    '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>' +
    (ar ? "أكاديمية أمة" : "UMA Academy") +
    '</title><link rel="stylesheet" href="/v18/site.css"><link rel="stylesheet" href="/website.css"></head><body><main class="maintenance"><img src="/v18/logo.png" alt="' +
    (ar ? "أكاديمية أمة" : "UMA Academy") +
    '" width="226" height="50"/><h1>' + (ar ? "الموقع تحت الصيانة" : "Under maintenance") + "</h1><p>" + esc(text) + "</p>" +
    (st.whatsapp || fallback ? '<a class="btn" href="https://wa.me/' + esc(st.whatsapp || fallback) + '">' + (ar ? "تواصل معنا على واتساب" : "Message us on WhatsApp") + "</a>" : "") +
    '<p><a href="/login">' + (ar ? "دخول المنصة" : "Platform sign-in") + "</a></p></main></body></html>"
  );
}

// Google Analytics, Meta Pixel and AdSense on the website's pages, from the
// Integrations page. Each ID is checked again here before use.
export function analyticsTags(ids: { ga?: string; pixel?: string; adsense?: string }, nonce: string) {
  const n = nonce ? ' nonce="' + nonce + '"' : "";
  const ga = ids.ga && /^G-[A-Z0-9]{4,14}$/.test(ids.ga) ? ids.ga : "";
  const px = ids.pixel && /^\d{8,20}$/.test(ids.pixel) ? ids.pixel : "";
  const ad = ids.adsense && /^ca-pub-\d{10,20}$/.test(ids.adsense) ? ids.adsense : "";
  return (
    (ga
      ? '<script async src="https://www.googletagmanager.com/gtag/js?id=' + ga + '"' + n + "></script><script" + n +
        ">window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','" + ga + "');</script>"
      : "") +
    (px
      ? "<script" + n +
        ">!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','" +
        px + "');fbq('track','PageView');</script>"
      : "") +
    (ad
      ? '<meta name="google-adsense-account" content="' + ad + '"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + ad + '" crossorigin="anonymous"' + n + "></script>"
      : "")
  );
}

// A new section: one row, one column, a heading and a paragraph.
export function newSection(cols = 1): LayoutNode {
  const id = () => "n" + crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  return {
    id: id(),
    kind: "section",
    span: "wide",
    look: { p: [48, 0, 48, 0] },
    children: [
      {
        id: id(),
        kind: "row",
        look: {},
        children: Array.from({ length: cols }, (_, i) => ({
          id: id(),
          kind: "col" as const,
          look: {},
          children: i
            ? []
            : [
                { id: id(), kind: "el" as const, el: "heading" as const, level: 2, ar: "عنوان القسم", en: "Section title", look: {} },
                { id: id(), kind: "el" as const, el: "paragraph" as const, ar: "اكتب المحتوى هنا.", en: "Write your content here.", look: {} },
              ],
        })),
      },
    ],
  };
}
