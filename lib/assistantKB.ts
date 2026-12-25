// The assistant's first source: answers written from what the academy has
// published (its pages, plans, courses, library and FAQ). A question that
// matches one of these is answered from here, with no AI service involved;
// only questions that match nothing go to the AI, if one is set up.
import type { State } from "./domain.ts";

type Lang = "en" | "ar";
type Entry = { keys: string[]; ar: string; en: string };

// Arabic and English text reduced to comparable word forms.
export function normalize(text: string) {
  return String(text || "")
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "") // vowel marks, tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
// Filler words carry no meaning for matching.
const filler = new Set(
  (
    "a an the is are am be do does did you your yours we our us i me my it its this that these those of to in on at for with and or " +
    "what which who whom how can could would will should have has had any some there here please tell know want get give " +
    "هل ما ماذا هو هي انا انت انتم نحن في على من الى عن مع او ثم ان كان يكون هذا هذه ذلك التي الذي عندكم عندك لديكم ممكن اريد عايز ابغى ايه اللي ده دي"
  ).split(" "),
);
const words = (t: string) =>
  normalize(t)
    .split(" ")
    .filter((w) => !filler.has(w))
    // Arabic: drop the article and common joined particles for matching.
    .map((w) => w.replace(/^(وال|بال|كال|فال|لل|ال)(?=\p{L}{2,})/u, ""))
    .filter((w) => w.length > 1);

const plans = [
  ["Starter", "البداية", 5, 8],
  ["Standard", "الأساسية", 9, 13],
  ["Premium", "المكثّفة", 14, 40],
] as const;

function entries(s: State, rates: number[]): Entry[] {
  const list: Entry[] = [
    {
      keys: [
        "سعر",
        "اسعار",
        "اسعاركم",
        "تكلفه",
        "كم",
        "بكام",
        "فلوس",
        "اشتراك",
        "رسوم",
        "خطه",
        "خطط",
        "باقه",
        "باقات",
        "ساعه",
        "price",
        "prices",
        "pricing",
        "cost",
        "fee",
        "fees",
        "plan",
        "plans",
        "hour",
        "hourly",
        "much",
        "subscription",
      ],
      ar:
        "خطط الدراسة الشهرية بالساعة:\n" +
        plans
          .map(
            ([, n, a, b], i) =>
              `- ${n}: من ${a} إلى ${b} ساعة شهريًا، ${rates[i]} دولار للساعة`,
          )
          .join("\n") +
        `\nمثال: ${plans[0][2]} ساعات في خطة البداية = ${plans[0][2] * rates[0]} دولار شهريًا. التفاصيل والمقارنة في صفحة /pricing.`,
      en:
        "Monthly plans, priced by the hour:\n" +
        plans
          .map(
            ([n, , a, b], i) =>
              `- ${n}: ${a} to ${b} hours a month, $${rates[i]} per hour`,
          )
          .join("\n") +
        `\nFor example, ${plans[0][2]} hours on the Starter plan = $${plans[0][2] * rates[0]} a month. Details and a comparison are on /pricing.`,
    },
    {
      keys: [
        "برامج",
        "برنامج",
        "تدرسون",
        "تعلمون",
        "تقدمون",
        "مواد",
        "تخصص",
        "programs",
        "programmes",
        "program",
        "offer",
        "teach",
        "subjects",
      ],
      ar: "نقدم أربعة برامج: اللغة العربية لغير الناطقين بها، والدراسات الإسلامية (العقيدة والسيرة والعبادات والقيم)، وعربية القرآن (فهم لغة القرآن بالمفردات والقواعد)، والقرآن والتجويد (التلاوة والحفظ وأحكام التجويد). التفاصيل في /programs.",
      en: "We offer four programmes: Arabic for non-native speakers, Islamic Studies (faith, Seerah, worship and values), Qur'anic Arabic (understanding the language of the Qur'an through vocabulary and grammar), and Qur'an & Tajweed (recitation, memorisation and Tajweed rules). Details are on /programs.",
    },
    {
      keys: [
        "تحديد",
        "مستوى",
        "مستواي",
        "اختبار",
        "تجريبيه",
        "تجربه",
        "مجانا",
        "مجاني",
        "placement",
        "level",
        "trial",
        "free",
        "assessment",
        "test",
      ],
      ar: "تحديد المستوى مجاني: أرسل طلبك من صفحة /placement واختر المواعيد المناسبة لك بتوقيتك، وسيتواصل معك فريقنا لترتيب جلسة التقييم واقتراح المستوى المناسب.",
      en: "The placement assessment is free: send a request from /placement with the times that suit you in your time zone, and our team will contact you to arrange it and recommend the right level.",
    },
    {
      keys: [
        "اطفال",
        "طفل",
        "ابني",
        "بنتي",
        "صغار",
        "كبار",
        "اعمار",
        "عمر",
        "سن",
        "مراهقين",
        "kids",
        "children",
        "child",
        "son",
        "daughter",
        "teens",
        "adults",
        "age",
        "ages",
      ],
      ar: "برامجنا لكل الأعمار والمستويات: الأطفال والمراهقون والكبار، بمعلمين ومعلمات مؤهلين ومنهج متدرج خطوة بخطوة.",
      en: "Our programmes are for all ages and levels: children, teens and adults, with qualified male and female teachers and a structured step-by-step curriculum.",
    },
    {
      keys: [
        "فردي",
        "فرديه",
        "مجموعه",
        "مجموعات",
        "جماعي",
        "خاص",
        "حصص",
        "حصه",
        "دروس",
        "درس",
        "مباشر",
        "اونلاين",
        "زوم",
        "individual",
        "private",
        "group",
        "groups",
        "live",
        "online",
        "zoom",
        "classes",
        "class",
      ],
      ar: "الحصص مباشرة وتفاعلية عبر الإنترنت، فردية أو في مجموعات صغيرة، مع معلمين ومعلمات. الفردي يعطيك خطة مخصصة واهتمامًا كاملًا، والمجموعات الصغيرة تضيف أنشطة جماعية وتدريبًا مع الزملاء. المقارنة في /pricing.",
      en: "Classes are live and interactive online, one-to-one or in small groups, with male and female teachers. One-to-one gives you a personal plan and the teacher's full attention; small groups add group activities and practice with classmates. See the comparison on /pricing.",
    },
    {
      keys: [
        "مواعيد",
        "موعد",
        "وقت",
        "اوقات",
        "جدول",
        "توقيت",
        "متى",
        "schedule",
        "time",
        "times",
        "timing",
        "when",
        "timezone",
      ],
      ar: "المواعيد مرنة وتُرتَّب مع الأكاديمية بما يناسب توقيت بلدك، وتظهر حصصك بتوقيتك في منصتك بعد التسجيل.",
      en: "Scheduling is flexible and arranged with the academy to suit your time zone; once you join, your classes show in your own time in your platform.",
    },
    {
      keys: [
        "سجل",
        "اسجل",
        "تسجيل",
        "اشترك",
        "انضم",
        "ابدا",
        "ابدأ",
        "حساب",
        "join",
        "register",
        "enrol",
        "enroll",
        "sign",
        "signup",
        "start",
        "account",
      ],
      ar: "للبدء: اطلب تحديد المستوى مجانًا من /placement، أو أنشئ حسابك من /signup واختر دورة من /library/courses. فريقنا يرتب معك خطة التعلم.",
      en: "To start: request a free placement test on /placement, or create your account on /signup and choose a course on /library/courses. Our team will arrange your learning plan with you.",
    },
    {
      keys: [
        "تواصل",
        "اتصال",
        "واتساب",
        "واتس",
        "رقم",
        "هاتف",
        "ايميل",
        "بريد",
        "contact",
        "whatsapp",
        "phone",
        "number",
        "email",
        "call",
        "reach",
      ],
      ar: "راسلنا من صفحة /contact وسيرد عليك فريق الأكاديمية.",
      en: "Write to us through /contact and the academy's team will reply.",
    },
    {
      keys: [
        "معلم",
        "معلمين",
        "معلمه",
        "معلمات",
        "مدرس",
        "شيخ",
        "teacher",
        "teachers",
        "tutor",
        "female",
        "male",
        "sister",
        "brother",
      ],
      ar: "لدينا معلمون ومعلمات مؤهلون، ويمكنك طلب معلمة أو معلم بحسب ما يناسبك عند ترتيب خطتك.",
      en: "We have qualified male and female teachers; you can ask for a male or female teacher when your plan is arranged.",
    },
    {
      keys: [
        "انتم",
        "اكاديميه",
        "عنكم",
        "رسالتكم",
        "رسالتها",
        "who",
        "about",
        "academy",
        "mission",
      ],
      ar: "أكاديمية أمة أكاديمية متخصصة عبر الإنترنت لتعليم العربية والقرآن والدراسات الإسلامية لغير الناطقين بالعربية، برسالة أن تكون هذه العلوم سهلة وممتعة وفعالة للمتعلمين حول العالم. المزيد في /about.",
      en: "UMA Academy is a specialised online academy teaching Arabic, the Qur'an and Islamic Studies to non-native speakers, with the mission of making them accessible, engaging and effective for learners worldwide. More on /about.",
    },
  ];
  const courses = s.rows.filter(
    (r) => r.kind === "course" && r.status === "Published",
  );
  if (courses.length)
    list.push({
      keys: [
        "دوره",
        "دورات",
        "كورس",
        "كورسات",
        "مسجله",
        "مسجل",
        "course",
        "courses",
        "recorded",
        "self",
        "paced",
      ],
      ar:
        "الدورات المتاحة:\n" +
        courses
          .slice(0, 12)
          .map(
            (c) =>
              `- ${c.title}: ${c.amount ? (c.salePrice || c.amount) + " " + (c.currency || "USD") : "مجانية"}`,
          )
          .join("\n") +
        "\nكلها في /library/courses.",
      en:
        "Available courses:\n" +
        courses
          .slice(0, 12)
          .map(
            (c) =>
              `- ${c.title}: ${c.amount ? (c.salePrice || c.amount) + " " + (c.currency || "USD") : "free"}`,
          )
          .join("\n") +
        "\nAll of them are on /library/courses.",
    });
  const books = s.rows.filter(
    (r) => r.kind === "book" && r.status === "Published",
  );
  if (books.length)
    list.push({
      keys: [
        "كتاب",
        "كتب",
        "مكتبه",
        "pdf",
        "تفاعلي",
        "book",
        "books",
        "library",
        "interactive",
      ],
      ar:
        "كتب المكتبة:\n" +
        books
          .slice(0, 12)
          .map(
            (b) =>
              `- ${b.title}: ${b.amount ? b.amount + " " + (b.currency || "USD") : "مجاني"}`,
          )
          .join("\n") +
        "\nتصفحها في /library.",
      en:
        "Library books:\n" +
        books
          .slice(0, 12)
          .map(
            (b) =>
              `- ${b.title}: ${b.amount ? b.amount + " " + (b.currency || "USD") : "free"}`,
          )
          .join("\n") +
        "\nBrowse them on /library.",
    });
  // The academy's own FAQ, matched on the question's words.
  for (const f of s.rows.filter(
    (r) => r.kind === "faq" && !r.course && r.status === "Published",
  ))
    list.push({
      keys: words(f.title),
      ar: String(f.body || ""),
      en: String(f.body || ""),
    });
  return list;
}

// The stored answer for a question, or nothing when none fits well enough.
export function storedAnswer(
  s: State,
  question: string,
  lang: Lang,
  rates: number[],
) {
  const asked = new Set(words(question));
  if (!asked.size) return null;
  let best: { entry: Entry; score: number } | null = null;
  for (const entry of entries(s, rates)) {
    const keys = new Set(entry.keys.map((k) => words(k)[0] || normalize(k)));
    let score = 0;
    for (const w of asked)
      for (const k of keys)
        if (
          w === k ||
          // A question word may add an ending to a key (plural, pronoun),
          // or drop a short one, but not be a mere prefix of it.
          (k.length > 3 && w.startsWith(k) && w.length - k.length <= 3) ||
          (w.length > 3 && k.startsWith(w) && k.length - w.length <= 2)
        ) {
          score++;
          break;
        }
    if (score && (!best || score > best.score)) best = { entry, score };
  }
  // Short questions need one matching word; long ones need two.
  if (!best || best.score < (asked.size <= 6 ? 1 : 2)) return null;
  return lang === "ar" ? best.entry.ar : best.entry.en;
}
