// Transactional email through Resend's HTTP API. Without RESEND_API_KEY and
// EMAIL_FROM nothing is sent: the message is logged with its recipient and
// subject only, never its links.
import { secret } from "./secrets.ts";
// Keys from the Integrations page win over the environment.
const env = new Proxy({} as Record<string, string | undefined>, { get: (_, k: string) => secret(k) });

export type Mail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  // Files sent with the message, base64-encoded.
  attachments?: { filename: string; content: string }[];
};

export function mailConfigured() {
  return !!(env.RESEND_API_KEY && env.EMAIL_FROM);
}

export async function sendMail(m: Mail): Promise<boolean> {
  if (!mailConfigured()) {
    // No address in the logs: only that this message had no way out.
    console.info("[mail:log]", m.subject);
    // Local development only: print the body so links can be followed.
    if (env.ACADEMY_MAIL_LOG_BODY === "1" && !env.VERCEL)
      console.info("[mail:body]", m.text);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [m.to],
        subject: m.subject,
        html: m.html,
        text: m.text,
        ...(m.attachments?.length ? { attachments: m.attachments } : {}),
        // Replies to automated mail reach the academy inbox.
        ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error("[mail] Resend refused", res.status, m.subject);
    return res.ok;
  } catch (e) {
    console.error("[mail] send failed", m.subject, String(e));
    return false;
  }
}

const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

// One message, Arabic first, then English, in the academy's colours.
function layout(
  ar: string[],
  en: string[],
  action?: { url: string; ar: string; en: string },
) {
  const block = (lines: string[], dir: "rtl" | "ltr") =>
    `<div dir="${dir}" style="text-align:${dir === "rtl" ? "right" : "left"};margin:0 0 18px">` +
    lines
      .map((l) => `<p style="margin:0 0 10px;line-height:1.7">${l}</p>`)
      .join("") +
    "</div>";
  const button = action
    ? `<p style="text-align:center;margin:22px 0"><a href="${esc(action.url)}" style="background:#104d3a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;display:inline-block;font-weight:bold">${esc(action.ar)} · ${esc(action.en)}</a></p>` +
      `<p dir="ltr" style="font-size:12px;color:#6b7280;word-break:break-all">${esc(action.url)}</p>`
    : "";
  return (
    `<div style="font-family:Tahoma,Arial,sans-serif;background:#f6f3ee;padding:24px">` +
    `<div style="max-width:560px;margin:auto;background:#fff;border-radius:14px;padding:26px;color:#2f3640">` +
    `<p style="margin:0 0 18px;font-weight:bold;color:#104d3a">أكاديمية أمة · UMA Academy</p>` +
    block(ar, "rtl") +
    block(en, "ltr") +
    button +
    `</div></div>`
  );
}
const plain = (ar: string[], en: string[], url?: string) =>
  [...ar, "", ...en, ...(url ? ["", url] : [])]
    .join("\n")
    .replace(/<[^>]+>/g, "");

export function resetMail(
  to: string,
  name: string,
  url: string,
  minutes: number,
): Mail {
  const ar = [
      `مرحبًا ${esc(name)}،`,
      `وصلنا طلب لتغيير كلمة المرور لحسابك. الرابط صالح لمدة ${minutes} دقيقة ويُستخدم مرة واحدة.`,
      "إن لم تطلب ذلك فتجاهل هذه الرسالة، وستبقى كلمة المرور كما هي.",
    ],
    en = [
      `Hello ${esc(name)},`,
      `We received a request to change your password. The link works once, for ${minutes} minutes.`,
      "If you did not ask for this, ignore this email and your password stays the same.",
    ];
  return {
    to,
    subject: "تغيير كلمة المرور · Reset your password",
    html: layout(ar, en, {
      url,
      ar: "تعيين كلمة مرور جديدة",
      en: "Set a new password",
    }),
    text: plain(ar, en, url),
  };
}

export function welcomeMail(
  to: string,
  name: string,
  url: string,
  days: number,
): Mail {
  const ar = [
      `مرحبًا ${esc(name)}،`,
      "تم إنشاء حسابك في منصة أكاديمية أمة.",
      `اختر كلمة مرور خاصة بك من الرابط التالي، وهو صالح لمدة ${days} أيام ويُستخدم مرة واحدة.`,
    ],
    en = [
      `Hello ${esc(name)},`,
      "Your UMA Academy account is ready.",
      `Choose your own password with the link below. It works once, for ${days} days.`,
    ];
  return {
    to,
    subject: "حسابك جاهز · Your academy account is ready",
    html: layout(ar, en, {
      url,
      ar: "اختيار كلمة المرور",
      en: "Choose your password",
    }),
    text: plain(ar, en, url),
  };
}

export function placementConfirmation(
  to: string,
  name: string,
  program: string,
  lang: "ar" | "en",
): Mail {
  const ar = [
      `مرحبًا ${esc(name)}،`,
      `استلمنا طلب تحديد المستوى لبرنامج «${esc(program)}».`,
      "سيتواصل معك فريق الأكاديمية لترتيب موعد تحديد المستوى في الوقت المناسب لك.",
    ],
    en = [
      `Hello ${esc(name)},`,
      `We received your placement request for ${esc(program)}.`,
      "Our team will contact you to arrange the assessment at a time that suits you.",
    ];
  return {
    to,
    subject:
      lang === "ar"
        ? "استلمنا طلبك · We received your request"
        : "We received your request · استلمنا طلبك",
    html: layout(ar, en),
    text: plain(ar, en),
  };
}

export function bookingConfirmation(
  to: string,
  name: string,
  program: string,
  when: { ar: string; en: string; zone: string },
  lang: "ar" | "en",
): Mail {
  const ar = [
      `مرحبًا ${esc(name)}،`,
      `استلمنا طلب حجز حصة حضورية في برنامج «${esc(program)}».`,
      `الموعد الذي اخترته: ${esc(when.ar)} (${esc(when.zone)}).`,
      "الموعد غير مؤكد بعد. سيتواصل معك فريق الأكاديمية لتأكيده.",
    ],
    en = [
      `Hello ${esc(name)},`,
      `We received your request for an in-person class in ${esc(program)}.`,
      `The time you chose: ${esc(when.en)} (${esc(when.zone)}).`,
      "This time is not confirmed yet. Our team will contact you to confirm it.",
    ];
  return {
    to,
    subject:
      lang === "ar"
        ? "استلمنا طلب الحجز · We received your booking request"
        : "We received your booking request · استلمنا طلب الحجز",
    html: layout(ar, en),
    text: plain(ar, en),
  };
}

export function academyAlert(
  to: string,
  kind: "placement" | "contact" | "booking",
  details: [string, unknown][],
): Mail {
  const rows = details.filter(([, v]) => v != null && v !== "");
  const lines = rows.map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`);
  const title =
    kind === "placement"
      ? "طلب تحديد مستوى جديد"
      : kind === "booking"
        ? "طلب حجز حصة حضورية"
        : "رسالة تواصل جديدة";
  const titleEn =
    kind === "placement"
      ? "New placement request"
      : kind === "booking"
        ? "New in-person class booking"
        : "New contact message";
  return {
    to,
    subject: `${title} · ${titleEn}`,
    html: layout([`<b>${title}</b>`], [`<b>${titleEn}</b>`, ...lines]),
    text: [title, titleEn, "", ...rows.map(([k, v]) => `${k}: ${v}`)].join(
      "\n",
    ),
  };
}

// Receipt for a store order once it is paid or approved.
export function storeReceipt(
  to: string,
  name: string,
  o: {
    id: string;
    titles: string[];
    amount: number;
    currency: string;
    discount?: number;
    via: string;
  },
  libraryUrl: string,
): Mail {
  const total = o.amount.toFixed(2) + " " + o.currency;
  const list = o.titles.map((t) => "• " + esc(t)).join("<br>");
  const ref = o.id.slice(0, 8).toUpperCase();
  return {
    to,
    subject: "إيصال طلبك · Your receipt " + ref,
    html: layout(
      [
        `مرحبًا ${esc(name)}،`,
        "تم تأكيد طلبك، والكتب جاهزة في مكتبتك على المنصة.",
        list,
        `الإجمالي: <b>${esc(total)}</b>` +
          (o.discount ? ` (خصم ${esc(o.discount.toFixed(2))})` : ""),
        `رقم الطلب: ${esc(ref)}`,
      ],
      [
        `Hello ${esc(name)},`,
        "Your order is confirmed and the books are in your library.",
        list,
        `Total: <b>${esc(total)}</b>` +
          (o.discount ? ` (discount ${esc(o.discount.toFixed(2))})` : ""),
        `Order: ${esc(ref)} · ${esc(o.via)}`,
      ],
      { url: libraryUrl, ar: "افتح مكتبتي", en: "Open my library" },
    ),
    text:
      `Order ${ref} confirmed. ${o.titles.join(", ")}. Total ${total}.` +
      ` Open your library: ${libraryUrl}`,
  };
}

// A teacher's approved monthly pay statement, with the PDF attached.
export function certificateMail(
  to: string,
  name: string,
  learner: string,
  c: { level: [string, string]; program: [string, string]; score: number; number: string },
  pdf: string,
  url: string,
): Mail {
  const ar = [
      `مرحبًا ${esc(name)}،`,
      `يسرّ أكاديمية أمة تهنئة ${esc(learner)} باجتياز ${esc(c.level[0])} في برنامج «${esc(c.program[0])}» بنسبة ${c.score}%.`,
      `الشهادة مرفقة بهذه الرسالة، ورقمها ${esc(c.number)}. وتجدونها أيضًا في صفحة الشهادات على المنصة.`,
    ],
    en = [
      `Hello ${esc(name)},`,
      `UMA Academy congratulates ${esc(learner)} on passing ${esc(c.level[1])} of ${esc(c.program[1])} with ${c.score}%.`,
      `The certificate is attached; its number is ${esc(c.number)}. It is also on the Certificates page of the platform.`,
    ];
  return {
    to,
    subject: "شهادة اجتياز مستوى · Level certificate",
    html: layout(ar, en, { url, ar: "فتح المنصة", en: "Open the platform" }),
    text: plain(ar, en, url),
    attachments: [{ filename: c.number + ".pdf", content: pdf }],
  };
}

export function payslipMail(
  to: string,
  name: string,
  month: string,
  hours: number,
  amount: number,
  currency: string,
  pdf: string,
  url: string,
): Mail {
  const ar = [
      `مرحبًا ${esc(name)}،`,
      `مرفق كشف مستحقاتك عن شهر <bdi dir="ltr">${esc(month)}</bdi>.`,
      `عدد الساعات: <bdi dir="ltr">${esc(hours)}</bdi> · المستحق: <bdi dir="ltr">${esc(amount)} ${esc(currency)}</bdi>`,
      "تجد الكشف أيضًا في المنصة، في صفحة أرباحي.",
    ],
    en = [
      `Hello ${esc(name)},`,
      `Your pay statement for ${esc(month)} is attached.`,
      `Hours: ${esc(hours)} · Amount due: ${esc(amount)} ${esc(currency)}`,
      "You can also find it on the platform, under My earnings.",
    ];
  return {
    to,
    subject: `كشف المستحقات ${month} · Pay statement ${month}`,
    html: layout(ar, en, { url, ar: "فتح المنصة", en: "Open the platform" }),
    text: plain(ar, en, url),
    attachments: [{ filename: `pay-statement-${month}.pdf`, content: pdf }],
  };
}

// A payment receipt, with the PDF attached, to the learner or a parent.
export function receiptMail(
  to: string,
  name: string,
  learner: string,
  r: { receipt?: string; title: string; amount?: number; currency?: string },
  pdf: string,
  url: string,
): Mail {
  const amount = `${r.amount ?? 0} ${r.currency || "USD"}`;
  const ar = [
      `مرحبًا ${esc(name)}،`,
      `مرفق إيصال الدفع رقم <bdi dir="ltr">${esc(r.receipt)}</bdi> للطالب ${esc(learner)}.`,
      `البيان: ${esc(r.title)} · المبلغ: <bdi dir="ltr">${esc(amount)}</bdi>`,
      "شكرًا لثقتكم في أكاديمية أمة.",
    ],
    en = [
      `Hello ${esc(name)},`,
      `Attached is receipt ${esc(r.receipt)} for ${esc(learner)}.`,
      `Paid for: ${esc(r.title)} · Amount: ${esc(amount)}`,
      "Thank you for learning with UMA Academy.",
    ];
  return {
    to,
    subject: `إيصال الدفع ${r.receipt} · Payment receipt ${r.receipt}`,
    html: layout(ar, en, { url, ar: "فتح المنصة", en: "Open the platform" }),
    text: plain(ar, en, url),
    attachments: [{ filename: `receipt-${r.receipt}.pdf`, content: pdf }],
  };
}
