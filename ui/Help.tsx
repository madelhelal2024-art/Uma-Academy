"use client";
// The help center: short guides to the platform as it works today, for the
// reader's role, searchable, in Arabic and English.
import { useContext, useState } from "react";
import { BookOpen, Search, LifeBuoy } from "lucide-react";
import { LangContext, tx } from "./i18n";

type Role = "admin" | "teacher" | "student" | "parent" | "secretary" | "head" | "accountant";
type Guide = { roles: Role[]; en: [string, string]; ar: [string, string] };
type Section = { en: string; ar: string; guides: Guide[] };
const all: Role[] = ["admin", "teacher", "student", "parent", "secretary", "head", "accountant"];
const staff: Role[] = ["admin", "teacher"];

const sections: Section[] = [
  {
    en: "Getting started",
    ar: "البداية",
    guides: [
      {
        roles: all,
        en: [
          "Find your way around",
          "The menu on the side groups the pages by topic. Type in “Search menu…” to jump to any page. The language button at the top switches between Arabic and English.",
        ],
        ar: [
          "التنقل في لوحة التحكم",
          "القائمة الجانبية تجمع الصفحات حسب الموضوع. اكتب في «ابحث في القائمة…» للانتقال إلى أي صفحة مباشرة، وزر اللغة في الأعلى يبدّل بين العربية والإنجليزية.",
        ],
      },
      {
        roles: all,
        en: [
          "Complete your profile",
          "Open Settings. The Overview tab shows what is left to complete; Edit profile holds your name, picture, title, phone, city and time zone; Security changes your password.",
        ],
        ar: [
          "أكمل ملفك الشخصي",
          "افتح «الإعدادات». تبويب «نظرة عامة» يعرض ما بقي لإكمال الملف، و«تعديل الملف الشخصي» للاسم والصورة والمسمى والهاتف والمدينة والمنطقة الزمنية، و«الأمان» لتغيير كلمة المرور.",
        ],
      },
      {
        roles: all,
        en: [
          "Sessions and signing in",
          "You stay signed in for seven days on a device. Changing your password signs every other device out.",
        ],
        ar: [
          "تسجيل الدخول والجلسات",
          "يبقى تسجيل دخولك سبعة أيام على الجهاز نفسه، وتغيير كلمة المرور يسجّل الخروج من كل الأجهزة الأخرى.",
        ],
      },
    ],
  },
  {
    en: "Courses",
    ar: "الدورات",
    guides: [
      {
        roles: ["admin"],
        en: [
          "Build a course",
          "Learning Content → Create a new course opens the course wizard: details, media, pricing, units and lessons, then review and publish. A course stays a draft until you publish it.",
        ],
        ar: [
          "بناء دورة",
          "المحتوى التعليمي ← إنشاء دورة جديدة يفتح معالج الدورة: التفاصيل، الوسائط، التسعير، الوحدات والدروس، ثم المراجعة والنشر. تبقى الدورة مسودة حتى تنشرها.",
        ],
      },
      {
        roles: ["admin"],
        en: [
          "Units, lessons and scheduling",
          "Units and lessons manages the outline of every course. Turn on content scheduling in a course to open lessons on a date or a number of days after enrolment.",
        ],
        ar: [
          "الوحدات والدروس والجدولة",
          "صفحة «الوحدات والدروس» لإدارة محتوى كل دورة. فعّل جدولة المحتوى في الدورة لفتح الدروس في تاريخ محدد أو بعد عدد أيام من التسجيل.",
        ],
      },
      {
        roles: ["admin"],
        en: [
          "Bundles and learning paths",
          "Learning Content → Bundles sells two or more courses at one price; Learning paths orders courses from first to last. Buying either enrols the learner in every course.",
        ],
        ar: [
          "الباقات ومسارات التعلم",
          "المحتوى التعليمي ← الباقات لبيع دورتين أو أكثر بسعر واحد، و«مسارات التعلم» لترتيب الدورات من الأولى إلى الأخيرة. الشراء يسجّل الطالب في كل الدورات.",
        ],
      },
      {
        roles: ["admin"],
        en: [
          "Co-instructors and teachers' share",
          "Learning Content → Co-instructors adds teachers who help with a course. There you also set the main teacher's share of the course's sales.",
        ],
        ar: [
          "المعلمون المشاركون ونسبة المعلم",
          "المحتوى التعليمي ← المعلمون المشاركون لإضافة معلمين يساعدون في الدورة، ومنها تحدد نسبة المعلم الرئيسي من مبيعات الدورة.",
        ],
      },
      {
        roles: ["student"],
        en: [
          "Study a course",
          "My learning → Courses lists your courses. Lessons that are scheduled show the date they open. Free courses on the website can be joined in one click.",
        ],
        ar: [
          "دراسة الدورة",
          "تعلّمي ← الدورات تعرض دوراتك. الدروس المجدولة يظهر بجانبها موعد فتحها، والدورات المجانية على الموقع تلتحق بها بضغطة واحدة.",
        ],
      },
      {
        roles: ["student"],
        en: [
          "Read with me, and your points",
          "In a written lesson, press “Read with me” and follow the marked word; choose the speed that suits you. Each finished lesson gives 10 points, and each exam up to 20 by its best result.",
        ],
        ar: [
          "اقرأ معي، ونقاطك",
          "في الدرس المكتوب اضغط «اقرأ معي» وتابع الكلمة المظللة، واختر السرعة المناسبة لك. كل درس مكتمل يعطيك 10 نقاط، وكل اختبار حتى 20 نقطة حسب أفضل نتيجة.",
        ],
      },
      {
        roles: ["admin", "teacher"],
        en: [
          "Show a mistake and its correction",
          "While writing a lesson, press “Mistake and correction” in the editor and write the two sentences. The learner sees the mistake written, struck out, then corrected. Write Qur’anic verses between ﴿ and ﴾ so that reading along leaves them unmarked.",
        ],
        ar: [
          "عرض الخطأ ثم تصحيحه",
          "أثناء كتابة الدرس اضغط «خطأ وتصحيحه» في المحرر واكتب الجملتين. يرى الطالب الخطأ يُكتب ثم يُشطب ثم يظهر الصواب. اكتب الآيات بين ﴿ و﴾ حتى لا تُظلَّل كلماتها في «اقرأ معي».",
        ],
      },
    ],
  },
  {
    en: "Exams and question bank",
    ar: "الاختبارات وبنك الأسئلة",
    guides: [
      {
        roles: ["admin"],
        en: [
          "One bank for each exam",
          "Assessment → Question bank: make a bank for each exam and add its questions. Questions and reading passages have full formatting: font, size, colour and more.",
        ],
        ar: [
          "بنك لكل اختبار",
          "التقييم ← بنك الأسئلة: أنشئ بنكًا لكل اختبار وأضف أسئلته. نص السؤال ونص القراءة فيهما تنسيق كامل: الخط والحجم واللون وغيرها.",
        ],
      },
      {
        roles: ["admin"],
        en: [
          "Attach a bank to its lesson",
          "In a lesson's Questions tab, choose the bank: all its questions are added as the lesson's exam. Use “Update from bank” after you edit the bank.",
        ],
        ar: [
          "إضافة البنك إلى درسه",
          "في تبويب «الأسئلة» داخل الدرس اختر البنك، فتُضاف كل أسئلته اختبارًا للدرس. استخدم «تحديث من البنك» بعد تعديل البنك.",
        ],
      },
      {
        roles: [...staff, "student", "parent"],
        en: [
          "Marks out of 100",
          "Every exam is marked out of 100. The level total adds the points of every question in the exams taken, out of 100. It shows under Reports (staff) and Progress (learners).",
        ],
        ar: [
          "الدرجات من 100",
          "كل اختبار يُقيَّم من 100، والمجموع الكلي للمستوى يجمع درجات كل أسئلة الاختبارات التي أُدّيت من 100. يظهر في «التقارير» للفريق و«التقدم» للطلاب.",
        ],
      },
      {
        roles: staff,
        en: [
          "Mark written answers",
          "Assessment → Quiz attempts lists every attempt. Open one to give points to each essay or short answer; the score and the learner's level update at once.",
        ],
        ar: [
          "تصحيح الإجابات المكتوبة",
          "التقييم ← محاولات الاختبارات تعرض كل المحاولات. افتح أي محاولة لتضع درجة لكل إجابة مقالية أو قصيرة، فتتحدث النتيجة ومستوى الطالب فورًا.",
        ],
      },
      {
        roles: ["admin"],
        en: [
          "Proctor an exam",
          "Assessment → Exam proctoring turns on rules for an exam: tab switching, copying, right click and full screen, and an automatic submit after a number of warnings.",
        ],
        ar: [
          "مراقبة الاختبار",
          "التقييم ← مراقبة الاختبارات لتفعيل قواعد الاختبار: الخروج من الصفحة، والنسخ، والنقر الأيمن، وملء الشاشة، والتسليم التلقائي بعد عدد من التحذيرات.",
        ],
      },
      {
        roles: ["student"],
        en: [
          "Take an exam",
          "Study tools → Quizzes. A proctored exam shows its rules first; leaving the page or copying is recorded. If retakes are allowed, “Retake the quiz” appears after you submit.",
        ],
        ar: [
          "أداء الاختبار",
          "أدوات الدراسة ← الاختبارات. الاختبار المراقَب يعرض قواعده أولًا، ويُسجَّل الخروج من الصفحة أو النسخ. إذا سُمح بالإعادة يظهر زر «إعادة الاختبار» بعد التسليم.",
        ],
      },
    ],
  },
  {
    en: "Community",
    ar: "المجتمع",
    guides: [
      {
        roles: [...staff, "student"],
        en: [
          "Discussions and lesson comments",
          "Ask about a course or one of its lessons under Discussions. Teachers' replies are marked; whoever asked, and the staff, can mark a discussion resolved.",
        ],
        ar: [
          "النقاشات وتعليقات الدروس",
          "اسأل عن الدورة أو عن درس منها في «مناقشات». ردود المعلمين مميزة، ويستطيع صاحب السؤال والفريق تحديد النقاش كمحلول.",
        ],
      },
      {
        roles: [...staff, "student"],
        en: [
          "Reviews",
          "Learners rate their courses from 1 to 5 stars. A review shows on the course page after an administrator approves it, without the learner's name. Staff can reply.",
        ],
        ar: [
          "التقييمات",
          "يقيّم الطلاب دوراتهم من 1 إلى 5 نجوم، ويظهر التقييم في صفحة الدورة بعد اعتماد الإدارة له ودون اسم الطالب، ويستطيع الفريق الرد عليه.",
        ],
      },
      {
        roles: staff,
        en: [
          "Frequently asked questions",
          "FAQ holds questions and answers for a course, or general ones. Published questions show on the course page.",
        ],
        ar: [
          "الأسئلة الشائعة",
          "صفحة «الأسئلة الشائعة» لأسئلة وأجوبة خاصة بدورة أو عامة، والمنشور منها يظهر في صفحة الدورة.",
        ],
      },
    ],
  },
  {
    en: "Store, earnings and payments",
    ar: "المتجر والأرباح والمدفوعات",
    guides: [
      {
        roles: ["admin"],
        en: [
          "Books, coupons and orders",
          "Finance & Commerce holds books, coupons and orders. A paid order through the payment gateway opens its books and courses at once; you can also approve an order by hand.",
        ],
        ar: [
          "الكتب والكوبونات والطلبات",
          "«المالية والمتجر» فيها الكتب والكوبونات والطلبات. الطلب المدفوع عبر بوابة الدفع يفتح كتبه ودوراته فورًا، ويمكنك أيضًا اعتماد الطلب يدويًا.",
        ],
      },
      {
        roles: staff,
        en: [
          "Earnings and payouts",
          "Each approved sale credits the course's main teacher with their share. Teachers ask for a payout under My earnings (minimum 50); administrators approve and mark it paid under Payout requests.",
        ],
        ar: [
          "الأرباح وطلبات السحب",
          "كل بيع معتمد يضيف للمعلم الرئيسي نسبته. يطلب المعلم السحب من «أرباحي» (الحد الأدنى 50)، وتعتمده الإدارة وتحدده كمدفوع من «طلبات السحب».",
        ],
      },
      {
        roles: ["admin"],
        en: [
          "Affiliate links",
          "Finance & Commerce → Affiliate links: each link /go/CODE counts clicks, remembers the visitor for 30 days and records a commission on a paid order.",
        ],
        ar: [
          "روابط التسويق بالعمولة",
          "المالية والمتجر ← روابط التسويق بالعمولة: كل رابط /go/CODE يحسب النقرات ويتذكر الزائر 30 يومًا ويسجل عمولة عند الطلب المدفوع.",
        ],
      },
      {
        roles: ["student", "parent"],
        en: [
          "Buy books and courses",
          "Add books, courses or bundles to the cart on the website and pay. Books open in My library and courses in My learning once the order is approved.",
        ],
        ar: [
          "شراء الكتب والدورات",
          "أضف الكتب أو الدورات أو الباقات إلى السلة في الموقع وادفع. تفتح الكتب في «مكتبتي» والدورات في «تعلّمي» بعد اعتماد الطلب.",
        ],
      },
    ],
  },
  {
    en: "Classes and attendance",
    ar: "الحصص والحضور",
    guides: [
      {
        roles: staff,
        en: [
          "Schedule classes",
          "Class schedule lists the sessions. Add a session with its course, time and classroom; weekly classes can repeat for up to twelve weeks.",
        ],
        ar: [
          "جدولة الحصص",
          "«جدول الحصص» يعرض الحصص. أضف الحصة بدورتها وموعدها ورقم الفصل، ويمكن تكرار الحصص الأسبوعية حتى اثني عشر أسبوعًا.",
        ],
      },
      {
        roles: ["admin", "secretary", "head"],
        en: [
          "Follow the day's classes",
          "Classes and attendance shows each class of the day with its classroom number, teacher, and whether the attendance was taken. The secretariat records whether the teacher came, and can remind a teacher who has not taken the attendance.",
        ],
        ar: [
          "متابعة حصص اليوم",
          "«متابعة الحصص والحضور» تعرض حصص اليوم برقم الفصل والمعلم وهل سُجِّل حضور الطلاب. تسجّل السكرتارية وصول المعلم، ويمكنها تذكير من لم يسجّل الحضور.",
        ],
      },
      {
        roles: ["admin", "secretary"],
        en: [
          "Follow an inquiry",
          "Inquiries holds every family that asked about joining; placement and class requests from the website arrive there too. Record each contact with the next follow-up date. Register opens the registration form with the family's details, and closes the inquiry.",
        ],
        ar: [
          "متابعة استفسار",
          "«الاستفسارات» تجمع كل أسرة سألت عن الالتحاق، وتصل إليها أيضًا طلبات تحديد المستوى وحجز الحصص من الموقع. سجّل كل تواصل مع موعد المتابعة التالية. وزر «تسجيل» يفتح نموذج التسجيل ببيانات الأسرة ثم يغلق الاستفسار.",
        ],
      },
      {
        roles: ["admin", "secretary", "accountant"],
        en: [
          "Reserve a book for a learner",
          "Book reservations offers the fee items of the type Books. Confirming a reservation issues its invoice; hand the books over from the same page. The accountant records the payment.",
        ],
        ar: [
          "حجز كتاب لطالب",
          "«حجوزات الكتب» تعرض بنود الرسوم من نوع الكتب. تأكيد الحجز يصدر فاتورته، ومن الصفحة نفسها يُسجَّل التسليم. ويسجّل المحاسب الدفع.",
        ],
      },
      {
        roles: ["admin", "accountant"],
        en: [
          "Take the attendance from the fingerprint device",
          "Set the working hours and days in the contract of each teacher on a monthly salary. Export the month from the device as Excel (.xlsx) or CSV, upload it in Fingerprint, and match each number with its teacher once. Decide the days without a record, then calculate the payroll: each missed day or late minute costs its share of the month's working time.",
        ],
        ar: [
          "أخذ الحضور من جهاز البصمة",
          "حدّد ساعات العمل وأيامه في عقد كل معلم براتب شهري. صدّر الشهر من الجهاز بصيغة Excel ‏(.xlsx) أو CSV وارفعه من صفحة «البصمة»، واربط كل رقم بمعلمه مرة واحدة. احسم الأيام التي بلا تسجيل، ثم احسب الرواتب: كل يوم غياب أو دقيقة تأخير تُخصم بنصيبها من وقت العمل في الشهر.",
        ],
      },
      {
        roles: ["admin", "accountant"],
        en: [
          "Set up a monthly subscription",
          "In Monthly subscriptions choose a learner or a whole group, the amount and the day it is due. An invoice is issued each month by itself until the subscription is paused, stopped or reaches its last month.",
        ],
        ar: [
          "إعداد اشتراك شهري",
          "من «الاشتراكات الشهرية» اختر طالبًا أو مجموعة كاملة والمبلغ ويوم الاستحقاق. تصدر فاتورة كل شهر تلقائيًا حتى يتوقف الاشتراك مؤقتًا أو نهائيًا أو يصل إلى شهره الأخير.",
        ],
      },
      {
        roles: ["admin", "secretary"],
        en: [
          "Register a student",
          "Register a student creates the learner's and the parent's accounts and links them. In Learner files, upload the documents, record the level test, and for a learner under 18 write the emergency contact, who may collect the child and any health alert. After the head of department approves the level, place the learner in a group with a free seat.",
        ],
        ar: [
          "تسجيل طالب",
          "«تسجيل طالب» ينشئ حساب الطالب وحساب ولي أمره ويربط بينهما. ومن «ملفات الطلاب» ارفع المستندات وسجّل اختبار تحديد المستوى، واكتب لمن هو أقل من 18 سنة رقم الطوارئ ومن يُسمح له باستلامه وأي تنبيه صحي، وبعد اعتماد رئيس القسم للمستوى ضع الطالب في مجموعة فيها مقعد متاح.",
        ],
      },
      {
        roles: ["admin", "teacher", "secretary", "head", "parent"],
        en: [
          "Follow a learner's progress and behaviour",
          "In Learner follow-up the teacher writes the lesson, memorisation, mark, strengths and homework, and the family reads it. A behaviour note stays with the staff until it is shared with the parents. A parent can answer each note once.",
        ],
        ar: [
          "متابعة مستوى الطالب وسلوكه",
          "في «المتابعة الأكاديمية والسلوكية» يكتب المعلم الدرس والحفظ والدرجة ونقاط القوة والواجب، وتقرؤها الأسرة. أما الملاحظة السلوكية فتبقى داخل الأكاديمية حتى تُشارَك مع ولي الأمر. ويمكن لولي الأمر الرد مرة واحدة على كل ملاحظة.",
        ],
      },
      {
        roles: ["admin", "teacher", "secretary", "head"],
        en: [
          "The month's attendance sheet",
          "Monthly attendance fills itself from the attendance taken in class: choose the month, the shift and the group, then export it to Excel. It holds this month and the one before.",
        ],
        ar: [
          "الكشف الشهري للحضور",
          "«الكشف الشهري للحضور» يمتلئ تلقائيًا من الحضور المسجّل في الحصص: اختر الشهر والفترة والمجموعة ثم صدّره إلى Excel. ويعرض الشهر الحالي والشهر السابق.",
        ],
      },
      {
        roles: ["admin", "teacher", "head"],
        en: [
          "The class report",
          "In Learner follow-up, choose Write a class report, then the group and the learner. Marks for the skills make the average by themselves. After saving, the next learner opens with the same lesson and homework. The report closes for changes at 4 pm, or two hours after writing; the head of department or the administration opens it for a day.",
        ],
        ar: [
          "تقرير الحصة",
          "من «المتابعة الأكاديمية والسلوكية» اختر «كتابة تقرير حصة» ثم المجموعة والطالب. درجات المهارات تحسب المتوسط تلقائيًا. وبعد الحفظ يفتح الطالب التالي بنفس الدرس والواجب. يُغلق التعديل الساعة 4 عصرًا أو بعد ساعتين من الكتابة، ويمكن لرئيسة القسم أو الإدارة فتحه لمدة يوم.",
        ],
      },
      {
        roles: ["admin", "head"],
        en: [
          "Follow the teachers",
          "Teachers' follow-up shows each class of the day: whether the teacher came, took the attendance and wrote the reports, with a button to remind them. It also shows each teacher's work over a week or a month, and the learners who need support.",
        ],
        ar: [
          "متابعة المعلمين",
          "«متابعة المعلمين» تعرض كل حصة في اليوم: هل حضر المعلم، وهل سجّل الحضور، وهل كتب التقارير، مع زر للتذكير. وتعرض أداء كل معلم خلال أسبوع أو شهر، والطلاب الذين يحتاجون دعمًا.",
        ],
      },
      {
        roles: ["admin", "teacher", "head"],
        en: [
          "Results and certificates",
          "The teacher enters the group's marks for the month. The head of department or the administration approves them; each pass issues a numbered certificate, and the learner and parents are told at once. When email is set up, the certificate is also emailed. Keep the page open until the sending ends; the rest can be sent later from the same page.",
        ],
        ar: [
          "النتائج والشهادات",
          "يُدخل المعلم درجات المجموعة للشهر، ثم تعتمدها رئيسة القسم أو الإدارة. كل ناجح تصدر له شهادة برقم، ويصل الإشعار للطالب وولي الأمر فورًا. وإذا كانت خدمة البريد مضبوطة تُرسل الشهادة بالبريد أيضًا. اترك الصفحة مفتوحة حتى ينتهي الإرسال، ويمكن إرسال الباقي لاحقًا من الصفحة نفسها.",
        ],
      },
      {
        roles: ["admin", "head"],
        en: [
          "Change a class",
          "In Timetable, choose the day and the class, then another teacher, classroom or time: for this class only, or for it and the later ones. A teacher or classroom that is busy then is marked. Everyone concerned is told.",
        ],
        ar: [
          "تغيير حصة",
          "من «جدول القاعات» اختر اليوم والحصة ثم غيّر المعلم أو القاعة أو الموعد: لهذه الحصة فقط، أو لها ولما بعدها. ويظهر بجوار المعلم أو القاعة إن كان مشغولًا وقتها. ويصل الإشعار لكل من يخصه الأمر.",
        ],
      },
      {
        roles: ["admin", "head"],
        en: [
          "Approve a learner's level",
          "Level approvals lists the tests waiting for you with the mark, the proposed level and the test paper. Approve the level, change it with a reason, or ask for a new test.",
        ],
        ar: [
          "اعتماد مستوى الطالب",
          "«اعتماد المستويات» تعرض الاختبارات التي تنتظرك بالدرجة والمستوى المقترح وورقة الاختبار. اعتمد المستوى، أو غيّره مع ذكر السبب، أو اطلب اختبارًا جديدًا.",
        ],
      },
      {
        roles: ["student", "parent"],
        en: [
          "The learner's file",
          "Learner file shows the approved level, the documents, and what is still missing. To correct a name, phone, date of birth or nationality, send a request; the secretariat answers it.",
        ],
        ar: [
          "ملف الطالب",
          "«ملف الطالب» يعرض المستوى المعتمد والمستندات وما ينقص منها. لتصحيح الاسم أو الهاتف أو تاريخ الميلاد أو الجنسية أرسل طلبًا، وتردّ عليه السكرتارية.",
        ],
      },
      {
        roles: ["student", "parent"],
        en: [
          "Go to a class",
          "Your classes appear in the Class schedule with the classroom number. Parents follow their children's classes, attendance and results.",
        ],
        ar: [
          "حضور الحصة",
          "تظهر حصصك في «جدول الحصص» ومعها رقم الفصل، ويتابع أولياء الأمور حصص أبنائهم وحضورهم ونتائجهم.",
        ],
      },
    ],
  },
];

export function Help({ role }: { role: string }) {
  const lang = useContext(LangContext);
  const [q, setQ] = useState("");
  const find = q.trim().toLowerCase();
  const visible = sections
    .map((s) => ({
      ...s,
      guides: s.guides.filter(
        (g) =>
          g.roles.includes(role as Role) &&
          (!find ||
            (g.en.join(" ") + " " + g.ar.join(" "))
              .toLowerCase()
              .includes(find)),
      ),
    }))
    .filter((s) => s.guides.length);
  return (
    <div className="stack help-center">
      <section className="course-hero">
        <div>
          <small className="section-label">{tx("Help center")}</small>
          <h2>{tx("How can we help?")}</h2>
          <p>{tx("Short guides to the platform as it works today.")}</p>
        </div>
        <LifeBuoy className="hero-icon" />
      </section>
      <label className="panel row help-search">
        <Search />
        <input
          type="search"
          aria-label={tx("Search the help center")}
          placeholder={tx("Search the help center")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {!visible.length ? (
        <div className="panel empty-state">
          <BookOpen />
          <p>
            {tx("No guide matches your search. Ask the academy under Support.")}
          </p>
        </div>
      ) : (
        visible.map((s) => (
          <section className="panel stack" key={s.en}>
            <h3>{lang === "ar" ? s.ar : s.en}</h3>
            {s.guides.map((g) => {
              const [title, body] = lang === "ar" ? g.ar : g.en;
              return (
                <details className="faq-item" key={g.en[0]} open={!!find}>
                  <summary>
                    <b>{title}</b>
                  </summary>
                  <p>{body}</p>
                </details>
              );
            })}
          </section>
        ))
      )}
    </div>
  );
}
