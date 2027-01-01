// The website's request forms (placement test, contact, in-person class booking).
// The server draws them, so they work before the page's script runs and
// without it: a plain post goes to /api/academy, which sends the visitor back
// to the page with the result. public/website.js sends them in place.
export type RequestKind = "placement" | "contact" | "booking";
export const requestPages: Record<RequestKind, string> = {
  placement: "/placement",
  contact: "/contact",
  booking: "/book-class",
};
export const formMessages = {
  sent: {
    booking: ["We received your request. Our team will contact you to confirm the time.", "استلمنا طلبك، وسيتواصل معك فريقنا لتأكيد الموعد."],
    other: ["Request saved in the academy inbox.", "تم استلام الطلب في لوحة الإدارة."],
  },
  error: ["We could not send your request. Check the details and try again.", "تعذر الإرسال. راجع البيانات وحاول مرة أخرى."],
};
const programs: [string, string][] = [
  ["Arabic Language", "اللغة العربية"],
  ["Holy Qur’an", "القرآن الكريم"],
  ["Arabic & Qur’an", "اللغة العربية والقرآن الكريم"],
  ["Islamic Studies", "الدراسات الإسلامية"],
  ["English Language", "اللغة الإنجليزية"],
  ["Speaking", "التكلم"],
  ["Global Adults", "العالمي كبار"],
  ["Global Children", "العالمي أطفال"],
];
// Classes are at the academy in Egypt, so requested times are in its time.
export const ACADEMY_ZONE = "Africa/Cairo";
export function requestForm(kind: RequestKind, lang: "en" | "ar") {
  const ar = lang === "ar",
    t = (en: string, arabic: string) => (ar ? arabic : en),
    // Every field of the inquiry form is required, and marked so.
    label = (title: string) =>
      kind === "contact" ? "<span>" + title + ' <span class="req" aria-hidden="true">*</span></span>' : title;
  const field = (name: string, title: string, more: string) =>
    "<label>" + label(title) + '<input name="' + name + '" ' + more + "></label>";
  const options = (name: string, title: string, items: [string, string][], empty = "") =>
    "<label>" +
    label(title) +
    '<select required name="' +
    name +
    '">' +
    (empty ? '<option value="">' + empty + "</option>" : "") +
    items.map(([v, l]) => '<option value="' + v.replace("&", "&amp;") + '">' + l.replace("&", "&amp;") + "</option>").join("") +
    "</select></label>";
  const program = options("program", t("Program", "البرنامج"), programs.map(([en, arabic]) => [en, t(en, arabic)]));
  return (
    Object.entries({ action: "request", kind, lang, website: "", ...(kind === "contact" ? {} : { zone: ACADEMY_ZONE }) })
      .map(([k, v]) => '<input type="hidden" name="' + k + '" value="' + v + '">')
      .join("") +
    field("name", kind === "contact" ? t("Full name", "الاسم بالكامل") : t("Learner or guardian name", "اسم الطالب أو ولي الأمر"), 'type="text" required maxlength="100" autocomplete="name"') +
    field("email", t("Email", "البريد الإلكتروني"), 'type="email" required maxlength="100" autocomplete="email"') +
    (kind === "contact"
      ? options("program", t("Program of interest", "البرنامج المطلوب"), programs.map(([en, arabic]) => [en, t(en, arabic)]), t("Select a program", "اختر البرنامج")) +
        "<label>" +
        label(t("Message", "الرسالة")) +
        '<textarea required maxlength="3000" rows="4" name="body" placeholder="' +
        t("Write your message here…", "اكتب رسالتك هنا…") +
        '"></textarea></label>'
      : kind === "placement"
        ? field("country", t("Country", "البلد"), 'type="text" required maxlength="80" autocomplete="country-name"') +
          program +
          options("period", t("Preferred time", "الفترة المفضلة"), [
            ["Morning", t("Morning", "صباحًا")],
            ["Evening", t("Evening", "مساءً")],
          ])
        : field("phone", t("Phone or WhatsApp (optional)", "الهاتف أو واتساب (اختياري)"), 'type="tel" maxlength="30" dir="ltr" autocomplete="tel"') +
          options("learner", t("Who is learning?", "من سيتعلّم؟"), [
            ["Child", t("A child", "طفل")],
            ["Adult", t("An adult", "شخص بالغ")],
          ]) +
          program +
          field("date", t("Day", "اليوم"), 'type="date" required') +
          field("time", t("Time", "الوقت"), 'type="time" required') +
          '<label class="ala-span">' +
          t("Notes (optional)", "ملاحظات (اختياري)") +
          '<textarea name="body" maxlength="1000"></textarea></label>') +
    '<div class="ala-span"><p class="muted">' +
    (kind === "booking"
      ? t("We use these details only to arrange your class.", "نستخدم هذه البيانات لترتيب حصتك فقط.")
      : t("We use these details only to answer your request.", "نستخدم هذه البيانات للرد على طلبك فقط.")) +
    t(' <a href="/privacy">Privacy Policy</a>', ' <a href="/ar/privacy">سياسة الخصوصية</a>') +
    '</p><button class="btn" type="submit">' +
    (kind === "booking" ? t("Book my in-person class", "احجز حصتي الحضورية") : kind === "contact" ? t("Send inquiry", "أرسل الاستفسار") : t("Send request", "إرسال الطلب")) +
    '</button><p role="status"></p></div>'
  );
}
