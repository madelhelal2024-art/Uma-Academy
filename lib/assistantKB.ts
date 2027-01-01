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

function entries(s: State): Entry[] {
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
      ar: "تختلف الرسوم حسب البرنامج والمستوى والجدول، ويرسل لك قسم القبول المبلغ الحالي من /contact. تحديد المستوى مجاني. لا تُسترد رسوم المستوى إلا إذا ألغت الأكاديمية الحصص أو غيّرت مواعيدها. التفاصيل في /pricing.",
      en: "Fees depend on the program, the level and the timetable; admissions will send you the current amount from /contact. The placement test is free. Fees for a level are not refunded, unless the academy cancels the classes or changes their schedule. Details are on /pricing.",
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
      ar: "نقدم أربعة برامج حضورية للأطفال والسيدات: اللغة العربية، والقرآن والتجويد (ومعه عربية القرآن)، والدراسات الإسلامية، واللغة الإنجليزية. التفاصيل في /programs.",
      en: "We offer four in-person programmes for children and women: Arabic, Quran & Tajweed (with Quranic Arabic), Islamic Studies and English. Details are on /programs.",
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
      ar: "تحديد المستوى مجاني: أرسل طلبك من صفحة /placement واختر المواعيد المناسبة لك، وسيتواصل معك فريقنا لترتيب جلسة التقييم واقتراح المستوى المناسب.",
      en: "The placement assessment is free: send a request from /placement with the times that suit you, and our team will contact you to arrange it and recommend the right level.",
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
      ar: "مسارات العربية والقرآن للأطفال من 5 إلى 15 سنة: «أبطال القرآن» من 5 إلى 9 سنوات، و«جيل التميز» من 10 إلى 15 سنة. وللسيدات حصص خاصة بهن. المزيد في /children و/women.",
      en: "Our Arabic and Quran tracks for children are for ages 5 to 15: Quran Heroes (5 to 9) and Youth Excellence (10 to 15). Women have classes of their own. More on /children and /women.",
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
      ar: "كل الحصص حضورية في جيت واي مول بالرحاب، في مجموعات حسب العمر والمستوى. لأي ترتيب آخر اسأل قسم القبول من /contact.",
      en: "All classes are in person at Gateway Mall, El Rehab, in groups by age and level. For any other arrangement, ask admissions from /contact.",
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
      ar: "المواعيد صباحية ومسائية بتوقيت مصر، وتُرتَّب مع الأكاديمية، وتظهر حصصك وقاعاتها في منصتك بعد التسجيل.",
      en: "Classes run in the morning and evening, Egypt time, and are arranged with the academy; once you join, your classes and classrooms show in your platform.",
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
      ar: "أكاديمية أمة أكاديمية حضورية متخصصة في تعليم العربية والقرآن والدراسات الإسلامية لغير الناطقين بالعربية، برسالة أن تكون هذه العلوم سهلة وممتعة وفعالة للمتعلمين حول العالم. المزيد في /about.",
      en: "UMA Academy is a specialised in-person academy teaching Arabic, the Qur'an and Islamic Studies to non-native speakers, with the mission of making them accessible, engaging and effective for learners worldwide. More on /about.",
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
) {
  const asked = new Set(words(question));
  if (!asked.size) return null;
  let best: { entry: Entry; score: number } | null = null;
  for (const entry of entries(s)) {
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
