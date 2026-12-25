// Picture descriptions for screen readers and search, in both languages.
// The design's own pictures came with general descriptions ("academy learning
// scene") in English only: here is what each one shows. A description written
// in the Website Studio is always kept.
import dictionary from "./ar.json";

const general = new Set([
  "academy learning scene",
  "Learning space",
  "textbook mockups",
  "stage visual",
  "reading stage",
  "Tajweed level",
  "study track",
  "teacher and learner",
]);
const shown: Record<string, [string, string]> = {
  "/v18/1.webp": ["A family with two children in a live video lesson with their teacher", "أسرة مع طفلين في حصة مرئية مباشرة مع المعلّم"],
  "/v18/7.webp": ["Two male and two female teachers of the academy", "معلّمان ومعلّمتان من الأكاديمية"],
  "/v18/8.webp": ["A laptop showing the academy's logo beside a lantern and books", "حاسوب محمول يعرض شعار الأكاديمية بجوار فانوس وكتب"],
  "/v18/10.webp": ["A laptop with the UMA Academy logo, books and a lantern", "حاسوب محمول عليه شعار أكاديمية أمة وكتب وفانوس"],
  "/v18/11.webp": ["A teacher and two children wearing headphones at a laptop", "معلّم وطفلان يضعون سماعات أمام حاسوب محمول"],
  "/v18/17.webp": ["Covers of Al-Arabiyyah Bayna Yadayk books 1, 2 and 3", "أغلفة كتب العربية بين يديك، الأجزاء 1 و2 و3"],
  "/v18/18.webp": ["Blocks with the letters alif, ba and ta", "مكعبات عليها حروف الألف والباء والتاء"],
  "/v18/19.webp": ["Two books and a cup of pencils", "كتابان وكوب أقلام"],
  "/v18/20.webp": ["A laptop showing the word Arabic in Arabic script", "حاسوب محمول يعرض كلمة العربية"],
  "/v18/21.webp": ["A mosque by the water with mountains behind it", "مسجد على ضفة الماء وخلفه جبال"],
  "/v18/22.webp": ["A globe beside a stack of books", "مجسم للكرة الأرضية بجوار كتب"],
  "/v18/23.webp": ["A teacher and a boy wearing headphones at a laptop, with an open Qur’an", "معلّم وطفل يضعان سماعات أمام حاسوب محمول وبجوارهما مصحف مفتوح"],
  "/v18/24.webp": ["Cards with the letters alif, ba and ta", "بطاقات عليها حروف الألف والباء والتاء"],
  "/v18/25.webp": ["A card with a vowelled Arabic word", "بطاقة عليها كلمة عربية مشكولة"],
  "/v18/26.webp": ["The first verse of Surah Al-Ikhlas", "الآية الأولى من سورة الإخلاص"],
  "/v18/27.webp": ["An open Qur’an on a wooden stand", "مصحف مفتوح على حامل خشبي"],
  "/v18/28.webp": ["A Qur’an with a green and gold cover", "مصحف بغلاف أخضر وذهبي"],
  "/v18/29.webp": ["A teacher and a boy reading the Qur’an together", "معلّم وطفل يقرآن المصحف معًا"],
  "/v18/30.webp": ["A board with vowelled Arabic letters", "لوحة عليها حروف عربية مشكولة"],
  "/v18/31.webp": ["A drawing of the mouth and throat pronouncing a letter", "رسم للفم والحلق عند نطق حرف"],
  "/v18/32.webp": ["Cards with the letters qaf, ra and ghayn", "بطاقات عليها حروف القاف والراء والغين"],
  "/v18/33.webp": ["An open page with recitation marks", "صفحة مفتوحة عليها علامات التلاوة"],
  "/v18/60.webp": ["A teacher and a boy reading together beside a lantern", "معلّم وطفل يقرآن معًا بجوار فانوس"],
  "/v18/61.webp": ["A green dome and minarets seen through an arch, with a book in front", "قبة خضراء ومآذن من خلال قوس وأمامها كتاب"],
  "/v18/62.webp": ["Water running from a tap in a mosque courtyard", "ماء يجري من صنبور في ساحة مسجد"],
  "/v18/63.webp": ["Palm trees beside mud-brick houses in the desert", "نخيل بجوار بيوت طينية في الصحراء"],
  "/v18/64.webp": ["A stack of books beside a lit lantern", "كتب بجوار فانوس مضيء"],
  "/v18/75.webp": ["A laptop with the academy's logo beside books and a lantern", "حاسوب محمول عليه شعار الأكاديمية بجوار كتب وفانوس"],
  "/v18/78.webp": ["A member of the academy team with a headset at a laptop", "إحدى عضوات فريق الأكاديمية تضع سماعة أمام حاسوب محمول"],
};
// The design's other descriptions, in Arabic.
const arabic: Record<string, string> = {
  "Arabic of the Qur’an": "عربية القرآن",
  "online classroom with a teacher and learners in a video call": "حصة أونلاين تجمع معلّمًا ومتعلمين في مكالمة مرئية",
  "Arabic Language program": "برنامج اللغة العربية",
  "Qur’an reading program": "برنامج قراءة القرآن",
  "Tajweed program": "برنامج التجويد",
  "Islamic Studies program": "برنامج الدراسات الإسلامية",
  "Qur’anic Arabic program": "برنامج عربية القرآن",
  "Arabic for Kids learners": "متعلمو العربية من الأطفال",
  "Arabic for Teens learners": "متعلمو العربية من الناشئين",
  "Arabic for Adults learners": "متعلمو العربية من الكبار",
  "live online classroom": "حصة مباشرة أونلاين",
  "Illustrated young Arabic learners with colorful At-Takallum books": "رسم لأطفال يتعلمون العربية ومعهم كتب التكلّم الملونة",
  "Illustrated children practicing Arabic together": "رسم لأطفال يتدربون على العربية معًا",
  "At-Takallum student and exercise book covers": "غلاف كتاب الطالب وكتاب التدريبات من سلسلة التكلّم",
  "Illustrated mosque and palm trees": "رسم لمسجد ونخيل",
  "teen Arabic learners studying together with a laptop and course book": "ناشئون يدرسون العربية معًا بحاسوب محمول وكتاب",
  "covers for levels 1, 2 and 3 of Arabic Between Your Hands for Children": "أغلفة المستويات 1 و2 و3 من العربية بين يدي أولادنا",
  "adult learners studying together with a laptop and course book": "كبار يدرسون معًا بحاسوب محمول وكتاب",
  "covers of three adult Arabic course levels": "أغلفة ثلاثة مستويات من كتب العربية للكبار",
  "learner: Islamic Studies for Kids": "متعلم في الدراسات الإسلامية للأطفال",
  "learner: Islamic Studies for Teens": "متعلم في الدراسات الإسلامية للناشئين",
  "learner: Islamic Studies for Adults": "متعلم في الدراسات الإسلامية للكبار",
  "Mosque architecture at sunset": "مسجد وقت الغروب",
  "open Qur’an on a wooden stand in a warm study setting": "مصحف مفتوح على حامل خشبي في غرفة دراسة",
  "learner: Qur’an for Kids": "متعلم في القرآن للأطفال",
  "learner: Qur’an & Tajweed for Teens": "متعلم في القرآن والتجويد للناشئين",
  "learner: Qur’an & Tajweed for Adults": "متعلم في القرآن والتجويد للكبار",
  "individual learning": "تعلّم فردي",
  "small group learning": "تعلّم في مجموعة صغيرة",
  "world map showing international learning connections": "خريطة العالم وعليها خطوط تصل بين المتعلمين",
  "Mosque skyline at sunset": "أفق فيه مساجد وقت الغروب",
  "online classroom with teacher and learners": "حصة أونلاين مع المعلّم والمتعلمين",
  "live online teaching session": "حصة تعليمية مباشرة أونلاين",
  "Qur’anic Arabic lesson": "درس في عربية القرآن",
  "Live online Arabic class": "حصة عربية مباشرة أونلاين",
  "Islamic books and a lantern": "كتب إسلامية وفانوس",
  "The Qur'an on a stand": "مصحف على حامل",
  "A Qur'anic verse with Tajweed": "آية قرآنية",
};
export function describe(src: string, alt: string, lang: "en" | "ar") {
  if (general.has(alt) && Object.hasOwn(shown, src)) return shown[src][lang === "ar" ? 1 : 0];
  // Pictures that only decorate are passed over by screen readers.
  if (/^Decorative /.test(alt)) return "";
  return lang === "ar"
    ? arabic[alt] || (dictionary as Record<string, string>)[alt] || alt
    : alt;
}
