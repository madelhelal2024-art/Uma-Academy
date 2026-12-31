// "secretary" registers learners and follows whether classes and attendance
// take place; "head" follows the teachers of her department.
export type Role = "admin" | "teacher" | "student" | "parent" | "secretary" | "head" | "accountant";
export type User = {
  id: string;
  role: Role;
  name: string;
  email: string;
  enabled: boolean;
  hash?: string;
  epoch: number;
};
import {
  examModes,
  gradeAnswers,
  prepareQuestions,
  type KeyEntry,
  type Question,
} from "./assessment.ts";
import { resultActions, resultRows, resultsOperate } from "./results.ts";
import { supervisionActions, supervisionOperate } from "./supervision.ts";
import { classChange } from "./timetable.ts";
export type { Question } from "./assessment.ts";
import { cleanItems, type BankItem } from "./bank.ts";
import { embedUrl } from "./embed.ts";
import { admissionActions, admissionOperate, bornOn, learnerFile, mayPlace, officeFiles, safetyFor } from "./admission.ts";
import type { ClockDay, ClockTerms } from "./clock.ts";
import { closeLead, leadStaff, receptionActions, receptionOperate, receptionRows, websiteLead } from "./reception.ts";
import { followActions, followOperate, followRows, learnerNotes } from "./followup.ts";
import { accountActions, accountantView, accountsOperate, contractFor, learnerFees, type PaidPart, type PayLine, type SkippedClass } from "./accounts.ts";
import { fulfil, cleanBookStore, cleanCoupon } from "./store.ts";
export type Row = {
  // A class report (see lib/followup.ts): a mark for each skill, the pages
  // and new words, behaviour in class, the homework's parts, and the changes
  // made after it closed.
  skills?: Record<string, number>;
  studied?: string;
  vocab?: string;
  manner?: string;
  tasks?: Record<string, string>;
  edits?: { by: string; at: string; reason: string }[];
  unlocked?: string;
  // A monthly result's certificate (see lib/results.ts): its number, and
  // when it was emailed.
  number?: string;
  sentAt?: string;
  // The usual teacher of a class someone else covers (see lib/timetable.ts).
  regular?: string;
  id: string;
  kind: string;
  title: string;
  status: string;
  created: string;
  updated: string;
  author: string;
  student?: string;
  teacher?: string;
  course?: string;
  ref?: string;
  // The website's offer popup (see savePopup).
  popup?: PromoPopup;
  // A book exercise's result (its lesson part is "part"): marks got out of.
  got?: number;
  of?: number;
  // Documents shown right under a lesson's first frame (its audio).
  frames?: { url: string; audio?: boolean }[];
  // The website's announcement bar: its messages and colour.
  bar?: { items: { en: string; ar: string; href: string }[]; tone: string; speed: number };
  // The website's one identity: colours, fonts and corners.
  brand?: Brand;
  // The website's settings: contact, social links, search, header and
  // footer, maintenance and extra style.
  settings?: SiteSettings;
  // The Integrations page: public IDs, and secret keys sealed by the server
  // (never sent to the browser; see lib/secrets.ts).
  integrations?: {
    public: Record<string, string>;
    secrets: Record<string, { blob?: string; hint: string; set: boolean; at?: string }>;
  };
  // A catalogue entry's number of lessons.
  lessonCount?: number;
  // A classroom (kind "room"): how many learners it seats, and its branch.
  // Classes name theirs in "room".
  room?: string;
  capacity?: number;
  branch?: string;
  // A quiz built from a question bank keeps the bank it came from.
  bank?: string;
  // Bundles and learning paths: banner image, sales cap.
  banner?: string;
  // Co-instructors, the main teacher's share of sales, earnings, payouts
  // and affiliate links.
  team?: string[];
  share?: number;
  amountShare?: number;
  link?: string;
  clicks?: number;
  conversions?: number;
  rate?: number;
  lines?: { id: string; amount: number }[];
  affiliate?: string;
  // Books that open for every learner enrolled in a course.
  books?: string[];
  // Recorded courses that come with a live course: its learners join them too.
  paired?: string[];
  // Presence (kind "presence", ref = the user): the days the account opened
  // the platform, newest first.
  visits?: string[];
  // A teacher's monthly pay statement (kind "payslip"): the month, the
  // classes counted and the hourly rate used.
  month?: string;
  classes?: PayClass[];
  // Fees (see lib/accounts.ts): a charge's or payment's invoice, due date,
  // plan and scholarship; a plan's installments; a scholarship's percentage.
  invoice?: string;
  due?: string;
  plan?: string;
  grant?: string;
  parts?: number;
  percent?: number;
  // Pay by contract: fines per class, and a statement's parts.
  contract?: string;
  lateFine?: number;
  absentFine?: number;
  absentMode?: string;
  // A learner's file (see lib/admission.ts): date of birth, where the file
  // stands, and the details a family asks to correct.
  born?: string;
  stage?: string;
  approved?: string;
  changes?: Record<string, string>;
  // Who to call, who may collect a child, and health alerts.
  emergency?: string;
  pickup?: string;
  health?: string;
  // An inquiry (see lib/reception.ts): the guardian's name, the learner's
  // age and how they heard of the academy. A book reservation's quantity
  // and, for the secretariat, whether its invoice is paid.
  guardian?: string;
  age?: number;
  source?: string;
  quantity?: number;
  settled?: string;
  // The fingerprint device (see lib/clock.ts): a contract's working hours, a
  // teacher's days of a month, and a statement's days without a record. A
  // contract's fixed monthly allowances.
  clock?: ClockTerms;
  prints?: Record<string, ClockDay>;
  unrecorded?: number;
  allowances?: { title: string; amount: number }[];
  gross?: number;
  short?: number;
  pay?: PayLine[];
  skipped?: SkippedClass[];
  advance?: { id: string; amount: number };
  paidParts?: PaidPart[];
  submitted?: boolean;
  // A payment's receipt number (given when confirmed) and the transfer or
  // transaction reference the learner gave.
  receipt?: string;
  reference?: string;
  // A coupon's limits: the most a percentage takes off, the least a cart
  // must cost.
  cap?: number;
  min?: number;
  // How many times one buyer may use a coupon (none: no limit).
  perLearner?: number;
  // Profile details (row kind "profile", ref = the user).
  phone?: string;
  city?: string;
  photo?: string;
  method?: string;
  details?: string;
  // Discussions, reviews and FAQ.
  replies?: Reply[];
  // Announcements and community posts: pinned to the top; who liked a post.
  pinned?: boolean;
  likes?: string[];
  rating?: number;
  response?: string;
  respondedAt?: string;
  category?: string;
  maxSales?: number;
  body?: string;
  url?: string;
  start?: string;
  end?: string;
  amount?: number;
  hours?: number;
  score?: number;
  file?: string;
  mode?: string;
  // Bytes of an uploaded file.
  size?: number;
  // A large file uploaded straight to storage (administration only).
  direct?: boolean;
  level?: string;
  email?: string;
  country?: string;
  zone?: string;
  period?: string;
  program?: string;
  page?: any;
  slug?: string;
  blocked?: string[];
  questions?: Question[];
  correct?: number[];
  key?: KeyEntry[];
  pass?: number;
  reveal?: boolean;
  shuffle?: boolean;
  exact?: boolean;
  unitNotes?: string[];
  unitHidden?: boolean[];
  series?: string;
  units?: string[];
  unitIndex?: number;
  position?: number;
  minutes?: number;
  titleAr?: string;
  goals?: string;
  language?: string;
  requirements?: string;
  // Course wizard: short summary, audience, preview video, sale price and
  // window, currency, learner features and search details. The cover image is
  // the course's `file`, and its full price its `amount`.
  summary?: string;
  audience?: string;
  video?: string;
  currency?: string;
  salePrice?: number;
  saleStart?: string;
  saleEnd?: string;
  certificate?: boolean;
  discussions?: boolean;
  reviews?: boolean;
  seoTitle?: string;
  seoDescription?: string;
  keywords?: string;
  // Formatted text (cleaned HTML) for course descriptions and lesson content.
  // `body` keeps its plain text for search, cards and older screens.
  rich?: string;
  subcategory?: string;
  // Category rows: the main category's name for a sub-category.
  parent?: string;
  // Lesson builder: media source, thumbnail, free preview, release rule
  // ("now", "date" with `opens`, "days" after enrolment) and attachments.
  provider?: string;
  thumb?: string;
  preview?: boolean;
  release?: string;
  opens?: string;
  days?: number;
  attachments?: string[];
  // Quiz delivery: option shuffling, score and answer display, navigation,
  // attempts. Attempts (submissions) keep raw answers, a mark per question
  // and points. Proctoring rows hold the rules enabled for a quiz.
  shuffleOptions?: boolean;
  showScore?: boolean;
  backNav?: boolean;
  onePerPage?: boolean;
  maxAttempts?: number;
  showAnswers?: string;
  answers?: unknown[];
  marks?: (number | null)[];
  earned?: number;
  points?: number;
  rules?: string[];
  notes?: string;
  flagged?: boolean;
  // Course extras: instructor blog and content protection; `drip` turns on
  // the lessons' release rules. A learner's copy of a lesson not open yet
  // is `locked`, without its content.
  drip?: boolean;
  locked?: boolean;
  blog?: boolean;
  watermark?: boolean;
  noDownload?: boolean;
  // Question bank rows: the bank's questions, keys included (staff only).
  bankItems?: BankItem[];
  // Store: book details, multi-book orders and coupons.
  bookSeries?: string;
  // A part of a series, such as one juz' with its own set of books.
  part?: string;
  // A series volume (format "series"): the books inside it, such as the
  // Student Book and the Workbook. Its lessons are "readlesson" rows whose
  // `ref` is the volume, `unitIndex` the book and `preview` a free lesson.
  pdf?: string;
  shelves?: { en: string; ar: string; about?: string; aboutAr?: string }[];
  // How a book is read: "html" (sandboxed viewer), "pdf" or "link".
  format?: string;
  ageGroup?: string;
  cover?: string;
  previews?: string[];
  bundle?: string;
  items?: string[];
  coupon?: string;
  discount?: number;
  code?: string;
  limit?: number;
  paidVia?: string;
  paidAt?: string;
  session?: string;
  sourceId?: number;
  required?: boolean;
  needsReview?: boolean;
  // Totals of archived sessions and attendance, on `tally` rows.
  completedMinutes?: number;
  scheduledMinutes?: number;
  present?: number;
  marked?: number;
  completedClasses?: number;
  // Set on rows read from the archive; they are history and read-only.
  archived?: boolean;
  // Set on quizzes in the compact administrator view once responses exist.
  answered?: boolean;
};
// Sessions that ended longer ago than this may move to the archive, so new or
// moved sessions must start later than this to be checked for conflicts.
// Two 31-day months and a day of margin: on the 31st, all of last month's
// classes are still here for the payroll. Keep supabase/cron.sql the same.
export const ARCHIVE_DAYS = 63;
function withinArchiveWindow(start: string) {
  check(
    Date.parse(start) >= Date.now() - ARCHIVE_DAYS * 864e5,
    "Choose a date within the last " + ARCHIVE_DAYS + " days or later",
    400,
  );
}
export type State = { version: number; users: User[]; rows: Row[] };
export const currencies = ["USD", "EUR", "GBP", "SAR", "AED", "EGP"];
export const programs = [
  "Arabic Language",
  "Holy Qur’an",
  "Arabic & Qur’an",
  "Islamic Studies",
  "English Language",
  "Speaking",
  "Global Adults",
  "Global Children",
];
// Rich text is cleaned by a server-side cleaner (lib/richtext.ts) installed
// by the server. Without one, only plain text is kept, never raw HTML.
export type RichCleaner = (
  html: unknown,
  max?: number,
) => { html: string; text: string };
export const richText: { clean: RichCleaner } = {
  clean: (html, max = 60000) => {
    const text = String(html ?? "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max);
    const safe = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return { html: text ? "<p>" + safe + "</p>" : "", text };
  },
};
function rich(v: unknown, max = 60000) {
  try {
    return richText.clean(v, max);
  } catch {
    throw new Failure("The formatted text is too long", 400);
  }
}
export class Failure extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
export function check(
  ok: unknown,
  message = "Access denied",
  status = 403,
): asserts ok {
  if (!ok) throw new Failure(message, status);
}
export function str(v: unknown, max = 140, required = false) {
  check(typeof v === "string" || v == null, "Invalid text", 400);
  let t = (v || "").trim();
  check(
    t.length <= max && (!required || t),
    "Check required fields and length",
    400,
  );
  return t;
}
export function choice(v: unknown, items: string[]) {
  check(
    typeof v === "string" && items.includes(v),
    "Select a valid option",
    400,
  );
  return v;
}
export function mail(v: unknown) {
  let t = str(v, 160, true).toLowerCase();
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t), "Invalid email", 400);
  return t;
}
export function safeUrl(v: unknown, internal = true) {
  let u = str(v, 1200);
  if (!u) return "";
  check(!/[\s\\\u0000-\u001f]/.test(u), "Invalid URL", 400);
  if (internal && (/^\/(?!\/)/.test(u) || /^mailto:[\w.+-]+@[\w.-]+$/.test(u)))
    return u;
  let parsed: URL;
  try {
    parsed = new URL(u);
  } catch {
    throw new Failure("Use an HTTPS URL");
  }
  check(
    parsed.protocol === "https:" && !parsed.username && !parsed.password,
    "Use HTTPS without credentials",
    400,
  );
  return parsed.href;
}
function num(v: unknown, max: number, min = 0) {
  let n = Number(v);
  check(
    v != null && v !== "" && Number.isFinite(n) && n >= min && n <= max,
    "Check the numeric value",
    400,
  );
  return n;
}
function date(v: unknown) {
  let dt = new Date(str(v, 50, true));
  check(Number.isFinite(dt.valueOf()), "Invalid date", 400);
  return dt.toISOString();
}
function active(s: State, u: User, c?: string) {
  const course = s.rows.find(
    (r) => r.kind === "course" && r.id === c && r.status === "Published",
  );
  return (
    !!course &&
    (u.role === "teacher"
      ? course.teacher === u.id || !!course.team?.includes(u.id) || covers(s, u.id, c)
      : s.rows.some(
          (r) =>
            r.kind === "enrollment" &&
            r.course === c &&
            r.student === u.id &&
            r.status === "Active",
        ))
  );
}
// A substitute reaches the course's learners from three days before the class
// they cover until two days after it.
export const covers = (s: State, teacher: string, course?: string) => {
  const now = Date.now();
  return s.rows.some(
    (r) =>
      r.kind === "session" && r.course === course && r.teacher === teacher && !!r.regular && r.status !== "Cancelled" &&
      Date.parse(r.start!) < now + 3 * 864e5 && Date.parse(r.end!) > now - 2 * 864e5,
  );
};
export function enrolled(s: State, c?: string, id?: string) {
  return s.rows.some(
    (r) =>
      r.kind === "enrollment" &&
      r.course === c &&
      r.student === id &&
      r.status === "Active",
  );
}
// A bundle or learning path on sale now: published, inside its dates, and
// under its sales cap.
// The smallest payout a teacher can ask for, in the earning's currency.
export const payoutMinimum = 50;
// What a teacher can still withdraw in one currency: available earnings less
// requests that are not rejected or cancelled.
export function available(s: State, teacher: string, currency: string) {
  let n = 0;
  for (const r of s.rows) {
    if (r.teacher !== teacher || (r.currency || "USD") !== currency) continue;
    if (r.kind === "earning" && r.status === "Available") n += r.amount || 0;
    if (r.kind === "payout" && !["Rejected", "Cancelled"].includes(r.status))
      n -= r.amount || 0;
  }
  return Math.round(n * 100) / 100;
}
export const payoutMethods = [
  "Bank card",
  "Bank transfer",
  "PayPal",
  "Wise",
  "Vodafone Cash",
  "InstaPay",
  "Other",
];
export type Reply = { id: string; author: string; body: string; at: string; rich?: boolean };
// The website's offer popup: a large window for offers and discounts.
export type PromoPopup = {
  titleAr: string;
  titleEn: string;
  textAr: string;
  textEn: string;
  image?: string;
  ctaAr: string;
  ctaEn: string;
  href: string;
  code?: string; // a coupon code shown with a copy button
  start?: string; // ISO: shown from
  until?: string; // ISO: shown until (with a countdown)
  size: "large" | "full";
  layout: "side" | "top" | "cover";
  tone: "copper" | "dark" | "gold" | "green";
  delay: number; // seconds after the page opens
  often: "once" | "daily" | "visit" | "always";
  pages: "all" | "home" | "store";
  audience: "everyone" | "visitors" | "members";
};
export const faqCategories = [
  "General",
  "Technical",
  "Content",
  "Payment",
  "Certificates",
];
export function bundleOpen(s: State, b: Row, now = Date.now()) {
  if (b.kind !== "bundle" || b.status !== "Published") return false;
  if (b.start && Date.parse(b.start) > now) return false;
  if (b.end && Date.parse(b.end) <= now) return false;
  if (b.maxSales) {
    const sold = s.rows.filter(
      (r) =>
        r.kind === "order" &&
        r.status === "Approved" &&
        (r.ref === b.id || r.items?.includes(b.id)),
    ).length;
    if (sold >= b.maxSales) return false;
  }
  return true;
}
export function entitled(s: State, id: string, b: Row) {
  return (
    b.kind === "book" &&
    b.status === "Published" &&
    (!b.amount ||
      s.rows.some(
        (c) =>
          c.kind === "course" &&
          !!c.books?.includes(b.id) &&
          enrolled(s, c.id, id),
      ) ||
      s.rows.some(
        (r) =>
          r.student === id &&
          ((r.kind === "order" &&
            (r.ref === b.id || r.items?.includes(b.id)) &&
            r.status === "Approved") ||
            (r.kind === "subscription" &&
              r.status === "Active" &&
              r.mode === "Library" &&
              Date.parse(r.end!) > Date.now() &&
              b.mode === "Included")),
      ))
  );
}
// A lesson of a series volume opens when it is published and free, or for
// whoever is entitled to its volume. Administrators read everything.
export function canRead(s: State, u: User | undefined, lesson: Row) {
  const volume = s.rows.find(
    (r) => r.kind === "book" && r.id === lesson.ref && r.format === "series",
  );
  if (!volume) return false;
  if (u?.role === "admin") return true;
  return (
    lesson.status === "Published" &&
    volume.status === "Published" &&
    (!!lesson.preview || (!!u && entitled(s, u.id, volume)))
  );
}
export const defaultShelves = [
  {
    en: "Student Book",
    ar: "كتاب الطالب",
    about: "Verse meanings, vocabulary and understanding.",
    aboutAr: "معاني الآيات والمفردات والفهم.",
  },
  {
    en: "Workbook",
    ar: "كتاب التدريبات",
    about: "Structured questions to practise and review each lesson.",
    aboutAr: "أسئلة ممنهجة للتدريب على كل درس ومراجعته.",
  },
  {
    en: "Grammar Book",
    ar: "كتاب القواعد",
    about: "The grammar of each verse, explained and practised.",
    aboutAr: "قواعد كل آية بالشرح والتدريب.",
  },
  {
    en: "I'rab Book",
    ar: "كتاب الإعراب",
    about: "The grammatical role of every word.",
    aboutAr: "إعراب كل كلمة ووظيفتها في الجملة.",
  },
];
export const controls = {
  teacher: {
    session: "Schedule and reschedule lessons",
    attendance: "Record attendance and lesson notes",
    lesson: "Write curriculum lessons",
    resource: "Share learning resources and upload files",
    assignment: "Set assignments",
    quiz: "Create quizzes",
    grade: "Grade responses",
    evaluation: "Record academic evaluations",
    announcement: "Send course announcements",
    message: "Send direct messages",
    feedpost: "Post in the community",
  },
  student: {
    feedpost: "Post in the community",
    submission: "Submit assignments and quizzes",
    order: "Request book purchases",
    message: "Send direct messages",
    goal: "Add study goals",
    note: "Write study notes",
    ticket: "Open support requests",
  },
};
function restrictions(s: State, role: Role): string[] {
  return role === "admin"
    ? []
    : s.rows.find((r) => r.kind === "permissions" && r.ref === role)?.blocked ||
        [];
}
export function ensureAllowed(s: State, u: User, action: string) {
  check(
    !restrictions(s, u.role).includes(action),
    "This action has been disabled by the academy.",
    403,
  );
}
export const noSecrets = ({ hash: _hash, epoch: _epoch, ...u }: User) => u;
// Children a parent may follow: active links made by an administrator, to
// enabled learner accounts only.
export function children(s: State, parentId: string): User[] {
  return s.rows
    .filter(
      (r) =>
        r.kind === "guardian" && r.ref === parentId && r.status === "Active",
    )
    .map((r) =>
      s.users.find(
        (x) => x.id === r.student && x.role === "student" && x.enabled,
      ),
    )
    .filter((x): x is User => !!x);
}
// Kinds that grow with every class and are read as lists. Administrators
// load them a page at a time instead of with every view.
export const pagedKinds = [
  "submission",
  "violation",
  "evaluation",
  "assignment",
  "attendance",
];
// The lesson board's recitation error types (PRD Q3).
export const RECITE_ERRORS = ["Memorization", "Vowels", "Tajweed", "Articulation", "Stopping"] as const;
// Learners a teacher may open the lesson board for: those enrolled in the
// teacher's published courses (as main or co-teacher). Admins: all learners.
export function boardLearners(s: State, u: User): User[] {
  if (u.role === "admin") return s.users.filter((x) => x.role === "student" && x.enabled);
  if (u.role !== "teacher") return [];
  const courses = new Set(
    s.rows
      .filter(
        (r) =>
          r.kind === "course" &&
          r.status === "Published" &&
          (r.teacher === u.id || !!r.team?.includes(u.id)),
      )
      .map((r) => r.id),
  );
  const ids = new Set(
    s.rows
      .filter((r) => r.kind === "enrollment" && r.status === "Active" && courses.has(r.course!))
      .map((r) => r.student!),
  );
  return s.users.filter((x) => ids.has(x.id) && x.role === "student" && x.enabled);
}
export function boardTeaches(s: State, u: User, student: string) {
  return boardLearners(s, u).some((x) => x.id === student);
}
// What the board shows for one learner: the teacher's recorded errors and
// the last place. The teacher sees only their own records (admins: all).
// ── Teacher pay ──────────────────────────────────────────────────────────
// One class a teacher gave, as it counts towards a monthly pay statement.
export type PayClass = {
  id: string;
  start: string;
  course: string;
  title: string;
  minutes: number;
  marked: number;
  present: number;
};
export const PAY_CURRENCY = "EGP";
export const PAYMENT_METHODS = [
  "Cash",
  "Bank transfer",
  "InstaPay",
  "Vodafone Cash",
  "PayPal",
  "Card",
  "XPay",
  "Other",
] as const;
// The academy's months follow Cairo time.
export function cairoMonth(iso: string | number) {
  return new Date(iso)
    .toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" })
    .slice(0, 7);
}
export const cairoDay = (iso: string | number) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
// How a learner's attendance is marked. One who came late still came.
export const ATTENDANCE = ["Present", "Late", "Absent", "Excused"];
export const came = (r: Row) => r.status === "Present" || r.status === "Late";
// The academy's two shifts, by the hour a class starts in Cairo.
export const SHIFTS = ["Morning", "Evening"];
export const shiftOf = (start: string) =>
  SHIFTS[Number(new Date(start).toLocaleString("en-US", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" })) < 16 ? 0 : 1];
// A teacher's past classes in a month (not cancelled), with how many
// learners were marked and present. Classes older than the archive window
// are no longer in the live state.
export function teacherClasses(s: State, teacher: string, month: string): PayClass[] {
  const now = Date.now();
  const marks = new Map<string, { marked: number; present: number }>();
  for (const a of s.rows)
    if (a.kind === "attendance" && a.ref) {
      const m = marks.get(a.ref) || { marked: 0, present: 0 };
      m.marked++;
      if (came(a)) m.present++;
      marks.set(a.ref, m);
    }
  const titles = new Map(
    s.rows.filter((r) => r.kind === "course").map((r) => [r.id, r.title]),
  );
  return s.rows
    .filter(
      (r) =>
        r.kind === "session" &&
        r.teacher === teacher &&
        r.status !== "Cancelled" &&
        !!r.start &&
        Date.parse(r.start) < now &&
        cairoMonth(r.start) === month,
    )
    .map((r) => {
      const start = Date.parse(r.start!),
        end = r.end ? Date.parse(r.end) : start + 36e5;
      return {
        id: r.id,
        start: r.start!,
        course: titles.get(r.course!) || "",
        title: r.title,
        minutes: Math.max(0, Math.round((end - start) / 6e4)),
        ...(marks.get(r.id) || { marked: 0, present: 0 }),
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
}
export function payRate(s: State, teacher: string) {
  return s.rows.find((r) => r.kind === "payrate" && r.ref === teacher)?.amount || 0;
}
// What the administrator needs to prepare a teacher's statement for a month.
export function payDraft(s: State, u: User, teacher: string, month: string) {
  check(u?.enabled && u.role === "admin", "Access denied", 403);
  check(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), "Choose a month", 400);
  const t = s.users.find((x) => x.id === teacher && x.role === "teacher");
  check(t, "Account unavailable", 400);
  return {
    classes: teacherClasses(s, teacher, month),
    rate: payRate(s, teacher),
    currency: PAY_CURRENCY,
  };
}
// ── Presence ─────────────────────────────────────────────────────────────
// Records that the account opened the platform today (Cairo date). Returns
// true when that changed the state, at most once a day per account.
export function touchPresence(s: State, u: User) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const r = s.rows.find((x) => x.kind === "presence" && x.ref === u.id);
  if (r?.visits?.[0] === today) return false;
  if (r) {
    r.visits = [today, ...(r.visits || [])].slice(0, 90);
    r.updated = new Date().toISOString();
  } else
    s.rows.unshift(
      record("presence", u.name, "Active", u.id, { ref: u.id, visits: [today] }),
    );
  return true;
}
// ── Administrator dashboard figures ──────────────────────────────────────
// Computed on the server: attendance is not part of the administrator's
// loaded data.
export function adminStats(s: State, u: User) {
  check(u?.enabled && u.role === "admin", "Access denied", 403);
  const now = Date.now(),
    since = now - 30 * 864e5,
    month = cairoMonth(now);
  const revenue: Record<string, { total: number; month: number }> = {};
  for (const r of s.rows) {
    const paid =
      (r.kind === "payment" && r.status === "Confirmed") ||
      (r.kind === "order" && r.status === "Approved");
    if (!paid || !r.amount) continue;
    const c = (r as any).currency || "USD";
    revenue[c] ||= { total: 0, month: 0 };
    revenue[c].total += r.amount;
    if (cairoMonth(r.updated) === month) revenue[c].month += r.amount;
  }
  const students = s.users.filter((x) => x.role === "student");
  const studying = new Set<string>();
  for (const r of s.rows)
    if (
      (r.kind === "enrollment" && r.status === "Active") ||
      (r.kind === "subscription" &&
        r.status === "Active" &&
        (!r.end || Date.parse(r.end) > now))
    )
      studying.add(r.student!);
  const active = students.filter((x) => x.enabled && studying.has(x.id)).length;
  const learnerIds = new Set(students.map((x) => x.id));
  const messages = s.rows.filter(
    (r) =>
      r.kind === "message" &&
      learnerIds.has(r.ref!) &&
      Date.parse(r.created) >= since,
  );
  const held = new Set<string>();
  let present = 0,
    marked = 0;
  for (const a of s.rows)
    if (a.kind === "attendance") {
      if (a.ref) held.add(a.ref);
      if (Date.parse(a.created) >= since) {
        marked++;
        if (came(a)) present++;
      }
    }
  const teachers = s.users
    .filter((x) => x.role === "teacher" && x.enabled)
    .map((t) => {
      const due = s.rows.filter(
        (r) =>
          r.kind === "session" &&
          r.teacher === t.id &&
          r.status !== "Cancelled" &&
          !!r.start &&
          Date.parse(r.start) >= since &&
          Date.parse(r.end || r.start) < now,
      );
      return {
        id: t.id,
        name: t.name,
        due: due.length,
        held: due.filter((r) => r.status === "Completed" || held.has(r.id)).length,
        messages: messages.filter((m) => m.author === t.id).length,
      };
    });
  return {
    revenue,
    students: { total: students.length, active, stopped: students.length - active },
    messages: {
      toStudents: messages.length,
      fromTeachers: messages.filter((m) =>
        s.users.some((x) => x.id === m.author && x.role === "teacher"),
      ).length,
    },
    teachers,
    attendance: { present, marked },
  };
}
export function boardRecord(s: State, u: User, student: string) {
  check(u.role === "admin" || u.role === "teacher", "Access denied", 403);
  const learners = boardLearners(s, u).map((x) => ({ id: x.id, name: x.name }));
  // The teacher's groups: each published course with its active learners.
  const mineIds = new Set(learners.map((x) => x.id));
  const groups = s.rows
    .filter(
      (r) =>
        r.kind === "course" &&
        r.status === "Published" &&
        (u.role === "admin" || r.teacher === u.id || !!r.team?.includes(u.id)),
    )
    .map((c) => ({
      id: c.id,
      title: c.title,
      students: [
        ...new Set(
          s.rows
            .filter((r) => r.kind === "enrollment" && r.status === "Active" && r.course === c.id && mineIds.has(r.student!))
            .map((r) => r.student!),
        ),
      ],
    }))
    .filter((g) => g.students.length);
  if (!student) return { learners, groups, errors: [], place: null };
  check(boardTeaches(s, u, student), "Access denied", 403);
  const mine = (r: Row) => r.student === student && (u.role === "admin" || r.author === u.id);
  const errors = s.rows
    .filter((r) => r.kind === "recitation" && mine(r))
    .map((r) => ({ id: r.id, ref: r.ref!, type: r.title, page: r.position, note: r.body || "", at: r.created }));
  const place = s.rows
    .filter((r) => r.kind === "reciteplace" && mine(r))
    .sort((a, b) => b.updated.localeCompare(a.updated))[0];
  return {
    learners,
    groups,
    errors,
    place: place ? { ref: place.ref!, page: place.position, at: place.updated } : null,
  };
}
// Published courses a learner is not in, as the public catalogue shows them
// (no lessons or content), so they can browse and join inside the portal.
export function catalog(s: State, u: User): Row[] {
  return s.rows
    .filter((c) => c.kind === "course" && c.status === "Published" && !active(s, u, c.id))
    .map((c) => {
      const lessons = courseLessons(s, c.id);
      return {
        id: "cat-" + c.id,
        kind: "catalog",
        ref: c.id,
        title: c.title,
        titleAr: c.titleAr,
        status: c.status,
        created: c.created,
        updated: c.updated,
        author: "",
        summary: c.summary,
        file: c.file,
        program: c.program,
        level: c.level,
        amount: c.amount,
        salePrice: c.salePrice,
        saleStart: c.saleStart,
        saleEnd: c.saleEnd,
        currency: c.currency,
        units: (c.units || []).filter((_, i) => !c.unitHidden?.[i]),
        lessonCount: lessons.length,
        minutes: lessons.reduce((n, l) => n + (l.minutes || 0), 0),
      } as Row;
    });
}
// Administrator view without the paged kinds. Quizzes carry `answered` so
// the portal still knows which ones can no longer be edited.
// Large records an administrator's dashboard asks for only when a page that
// uses them opens: the website's pages with their versions, and the question
// banks. A request names the groups it does not hold yet ("skip").
export const heavyKinds: Record<string, string[]> = {
  site: ["publication", "draft", "revision", "removed"],
  banks: ["bank"],
};
export function compactView(s: State, u: User, skip: string[] = []) {
  const v = view(s, u);
  if (u.role === "student") return { ...v, rows: [...v.rows, ...catalog(s, u)] };
  if (u.role !== "admin") return v;
  const answered = new Set(
    s.rows.filter((r) => r.kind === "submission").map((r) => r.ref),
  );
  const skipped = Object.keys(heavyKinds).filter((g) => skip.includes(g)),
    left = [...pagedKinds, ...skipped.flatMap((g) => heavyKinds[g])];
  return {
    ...v,
    skipped,
    rows: v.rows
      .filter((r) => !left.includes(r.kind))
      .map((r) =>
        r.kind === "quiz" && answered.has(r.id) ? { ...r, answered: true } : r,
      ),
  };
}
// One page of a paged kind for administrators, newest first, filtered by
// status, person, course and a text query on titles, names and courses.
export function listRows(s: State, u: User, p: any) {
  check(u?.enabled && u.role === "admin");
  const kinds = Array.isArray(p.kinds) ? p.kinds : [p.kind];
  check(
    kinds.length >= 1 &&
      kinds.every((k: unknown) => pagedKinds.includes(k as string)),
    "Unknown action",
    400,
  );
  const status = p.status ? str(p.status, 40) : "",
    person = p.person ? str(p.person, 40) : "",
    course = p.course ? str(p.course, 40) : "",
    query = str(p.query, 120).toLowerCase(),
    offset = Math.max(0, Math.floor(Number(p.offset) || 0)),
    limit = Math.min(
      p.export ? 5000 : 100,
      Math.max(1, Math.floor(Number(p.limit) || 100)),
    );
  const names = new Map<string, string>([
    ...s.users.map((x) => [x.id, x.name] as [string, string]),
    ...s.rows
      .filter((r) => r.kind === "course")
      .map((r) => [r.id, r.title] as [string, string]),
  ]);
  const found = s.rows.filter(
    (r) =>
      kinds.includes(r.kind) &&
      (!status || r.status === status) &&
      (!person || r.student === person) &&
      (!course || r.course === course) &&
      (!query ||
        [r.title, r.status, r.body, names.get(r.student!), names.get(r.course!)]
          .join(" ")
          .toLowerCase()
          .includes(query)),
  );
  return { rows: found.slice(offset, offset + limit), total: found.length };
}
// Which archived sessions and attendance a person may read: courses they
// teach, or courses they or their linked children were enrolled in, and only
// those learners' attendance. Administrators read everything.
export function historyScope(
  s: State,
  u: User,
): { courses: string[]; learners: string[] | null } {
  check(u?.enabled);
  const course = (r: Row) => r.kind === "course";
  if (u.role === "admin")
    return { courses: s.rows.filter(course).map((r) => r.id), learners: null };
  if (u.role === "teacher")
    return {
      courses: s.rows
        .filter(
          (r) => course(r) && (r.teacher === u.id || !!r.team?.includes(u.id)),
        )
        .map((r) => r.id),
      learners: null,
    };
  const learners =
    u.role === "student" ? [u.id] : children(s, u.id).map((c) => c.id);
  const courses = new Set(
    s.rows
      .filter((r) => r.kind === "enrollment" && learners.includes(r.student!))
      .map((r) => r.course!),
  );
  return { courses: [...courses], learners };
}
// What a parent sees is what each linked child sees, read-only, without the
// child's private messages, notes, goals, support tickets or quiz questions.
const privateToLearner = [
  // The community is read in full below (not through a child).
  "feedpost",
  "message",
  "notice",
  "note",
  "goal",
  "ticket",
  "file",
  "attempt",
  "quiz-key",
];
function guardianView(s: State, u: User) {
  const rows = new Map<string, Row>(),
    people = new Map<string, ReturnType<typeof noSecrets>>();
  const linked = children(s, u.id);
  for (const link of s.rows)
    if (
      link.kind === "guardian" &&
      link.ref === u.id &&
      link.status === "Active" &&
      linked.some((c) => c.id === link.student)
    )
      rows.set(link.id, link);
  // The parent's own profile.
  for (const r of s.rows)
    if (r.kind === "profile" && r.ref === u.id) rows.set(r.id, r);
  // Announcements to the whole academy or to parents.
  for (const r of s.rows)
    if (r.kind === "announcement" && !r.course && ["all", "parents"].includes(r.audience || "")) rows.set(r.id, r);
  // The parent's own notices, and the community with its writers' names.
  const writers = new Set<string>();
  for (const r of s.rows) {
    if (r.kind === "notice" && r.ref === u.id) rows.set(r.id, r);
    if (r.kind === "feedpost" && r.status === "Published") {
      rows.set(r.id, r);
      writers.add(r.author!);
      for (const x of r.replies || []) writers.add(x.author);
    }
  }
  for (const x of s.users)
    if (writers.has(x.id) && x.enabled && x.id !== u.id) people.set(x.id, { ...noSecrets(x), email: "" });
  for (const child of linked) {
    const seen = view(s, child);
    for (const r of seen.rows)
      if (!privateToLearner.includes(r.kind))
        rows.set(
          r.id,
          r.kind === "quiz" ? { ...r, questions: undefined } : r,
        );
    for (const r of learnerNotes(s, child.id, true)) {
      rows.set(r.id, r);
      const x = s.users.find((y) => y.id === r.author);
      if (x) people.set(x.id, { ...noSecrets(x), email: "" });
    }
    for (const x of seen.users)
      if (x.id !== u.id) people.set(x.id, { ...x, email: "" });
  }
  return {
    users: [...people.values()],
    rows: [...rows.values()],
    me: noSecrets(u),
    blocked: [] as string[],
    version: s.version,
  };
}
// ── The office: the secretariat and the heads of department ───────────────
// Attendance and follow-up reach them for this many days back, and always
// from the start of last month, for the monthly sheet.
export const OFFICE_DAYS = 35;
export const TEACHER_CHECKS = ["On time", "Late", "Absent"];
// The programs a head of department follows, from the departments the
// administration gave them.
export function headPrograms(s: State, head: string) {
  return new Set(
    s.rows
      .filter((r) => r.kind === "department" && r.ref === head && r.status === "Active")
      .flatMap((r) => r.items || []),
  );
}
// Classes, attendance and people, without money, exams, messages or files.
// The secretariat sees the whole academy; a head, only their department.
function officeView(s: State, u: User) {
  const head = u.role === "head";
  const programs = head ? headPrograms(s, u.id) : null;
  const month = new Date(cairoMonth(Date.now()) + "-01T00:00:00Z");
  month.setUTCMonth(month.getUTCMonth() - 1);
  const since = new Date(Math.min(Date.now() - OFFICE_DAYS * 864e5, month.getTime() - 864e5)).toISOString();
  const courses = new Set<string>();
  const rows: Row[] = [];
  for (const r of s.rows)
    if (r.kind === "course" && r.status !== "Draft" && (!programs || programs.has(r.program!))) {
      courses.add(r.id);
      const { id, kind, title, status, created, updated, author, program, level, mode, teacher, team } = r;
      rows.push({ id, kind, title, status, created, updated, author, program, level, mode, teacher, team });
    }
  const people = new Set<string>([u.id]);
  for (const r of s.rows) {
    const inScope = !!r.course && courses.has(r.course);
    if (
      r.kind === "room" ||
      (r.kind === "department" && (!head || r.ref === u.id)) ||
      (r.kind === "notice" && r.ref === u.id) ||
      (r.kind === "announcement" && !r.course && r.audience === "all") ||
      (r.kind === "profile" && r.ref === u.id) ||
      (r.kind === "session" && inScope) ||
      (r.kind === "enrollment" && inScope) ||
      (["attendance", "classcheck", "reminder"].includes(r.kind) && inScope && r.updated >= since) ||
      (head && r.kind === "visit" && r.author === u.id) ||
      (!head && r.kind === "guardian")
    ) {
      rows.push(r);
      for (const id of [r.author, r.teacher, inScope ? r.student : undefined]) if (id) people.add(id);
    } else if (!head && r.kind === "profile") {
      // How to reach learners, parents and teachers, nothing more.
      const { id, kind, title, status, created, updated, author, ref, phone } = r;
      rows.push({ id, kind, title, status, created, updated, author, ref, phone });
    }
  }
  for (const r of [...officeFiles(s, u), ...followRows(s, u), ...resultRows(s, u)]) {
    rows.push(r);
    for (const id of [r.author, r.student, r.teacher]) if (id) people.add(id);
  }
  if (!head) {
    rows.push(...receptionRows(s));
    for (const x of leadStaff(s.users)) people.add(x.id);
  }
  for (const c of rows)
    if (c.kind === "course") for (const id of [c.teacher, ...(c.team || [])]) if (id) people.add(id);
  return {
    users: s.users
      .filter((x) => people.has(x.id) || (!head && ["teacher", "student", "parent"].includes(x.role)))
      .map((x) => ({
        ...noSecrets(x),
        email: x.id === u.id || (!head && ["student", "parent"].includes(x.role)) ? x.email : "",
      })),
    rows,
    me: noSecrets(u),
    blocked: [] as string[],
    version: s.version,
  };
}
// What the office may change. Registration runs the administration's own
// rules, with the secretary as its author; everything else is refused.
function officeOperate(s: State, u: User, p: any): void {
  const now = Date.now();
  const add = (kind: string, title: string, status: string, props: Partial<Row>) => {
    const r = record(kind, title, status, u.id, props);
    s.rows.unshift(r);
    return r;
  };
  const session = () => {
    const r = s.rows.find((x) => x.kind === "session" && x.id === p.id);
    check(r && r.status !== "Cancelled", "Record not found", 404);
    const c = s.rows.find((x) => x.kind === "course" && x.id === r.course);
    check(
      u.role !== "head" || (c && headPrograms(s, u.id).has(c.program!)),
      "Access denied",
      403,
    );
    return r;
  };
  if (p.action === "read") {
    const r = s.rows.find((x) => x.kind === "notice" && x.id === p.id && x.ref === u.id);
    check(r, "Record not found", 404);
    Object.assign(r, { status: "Read", updated: new Date().toISOString() });
    return;
  }
  if (p.action === "classVisit") {
    // A head's visit to a class: a mark and notes, for the administration.
    check(u.role === "head", "Access denied", 403);
    const r = session();
    check(Date.parse(r.start!) <= now, "Record the visit after the class starts", 409);
    const fields = { score: num(p.score, 100), body: str(p.body, 4000, true) };
    const old = s.rows.find((x) => x.kind === "visit" && x.ref === r.id && x.author === u.id);
    if (old) Object.assign(old, fields, { updated: new Date().toISOString() });
    else add("visit", r.title, "Recorded", { ref: r.id, course: r.course, teacher: r.teacher, ...fields });
    return;
  }
  check(u.role === "secretary" || u.role === "admin", "Access denied", 403);
  if (p.action === "classCheck") {
    // Whether the teacher came to the class, once per class.
    const r = session();
    check(Date.parse(r.start!) - 15 * 60000 <= now, "The follow-up opens 15 minutes before the class", 409);
    const status = choice(p.status, TEACHER_CHECKS);
    const old = s.rows.find((x) => x.kind === "classcheck" && x.ref === r.id);
    const fields = { status, body: str(p.body, 500), teacher: r.teacher };
    if (old) Object.assign(old, fields, { author: u.id, updated: new Date().toISOString() });
    else add("classcheck", r.title, status, { ref: r.id, course: r.course, ...fields });
    return;
  }
  if (p.action === "remindTeacher") {
    const r = session();
    check(r.teacher, "No teacher assigned", 409);
    check(Date.parse(r.start!) <= now, "The class has not started yet", 409);
    check(
      !s.rows.some((x) => x.kind === "attendance" && x.ref === r.id),
      "The attendance is already recorded",
      409,
    );
    check(
      !s.rows.some((x) => x.kind === "reminder" && x.ref === r.id && Date.parse(x.created) > now - 10 * 60000),
      "A reminder was sent less than ten minutes ago",
      409,
    );
    add("reminder", r.title, "Sent", { ref: r.id, course: r.course, teacher: r.teacher });
    add("notice", "Attendance missing · " + r.title, "Unread", { ref: r.teacher, body: r.start });
    return;
  }
  const asAdmin: User = { ...u, role: "admin" };
  if (p.action === "create" && (p.kind === "enrollment" || p.kind === "guardian")) {
    const { action, kind, course, student, ref } = p;
    if (kind === "enrollment") mayPlace(s, student);
    return operate(s, asAdmin, { action, kind, course, student, ref });
  }
  if (p.action === "status") {
    const r = s.rows.find((x) => x.id === p.id);
    check(r && ["enrollment", "guardian"].includes(r.kind), "Access denied", 403);
    if (r.kind === "enrollment" && p.status === "Active") mayPlace(s, r.student!);
    return operate(s, asAdmin, { action: "status", id: p.id, status: p.status });
  }
  throw new Failure("Access denied", 403);
}
const officeActions = ["classCheck", "remindTeacher"];
export function view(s: State, u: User) {
  check(u?.enabled);
  if (u.role === "parent") return guardianView(s, u);
  if (u.role === "secretary" || u.role === "head") return officeView(s, u);
  if (u.role === "accountant") return accountantView(s, u);
  let admin = u.role === "admin",
    teacher = u.role === "teacher",
    student = u.role === "student";
  const courses = s.rows
    .filter((r) => r.kind === "course" && active(s, u, r.id))
    .map((r) => r.id);
  const peers = new Set([
    u.id,
    ...s.users.filter((x) => x.role === "admin" && x.enabled).map((x) => x.id),
  ]);
  for (let r of s.rows) {
    if (
      teacher &&
      r.kind === "enrollment" &&
      r.status === "Active" &&
      courses.includes(r.course!)
    )
      peers.add(r.student!);
    if (!teacher && r.kind === "course" && courses.includes(r.id))
      peers.add(r.teacher!);
  }
  const rows = s.rows
    .filter((r) => {
      if (admin) return true;
      if (r.kind === "book") return r.status === "Published";
      if (r.kind === "course") return courses.includes(r.id);
      // Everyone can read where a class is held.
      if (r.kind === "room") return true;
      if (["message", "notice"].includes(r.kind))
        return r.ref === u.id || r.author === u.id;
      if (
        [
          "payment",
          "subscription",
          "certificate",
          "order",
          "note",
          "goal",
          "ticket",
        ].includes(r.kind)
      )
        return r.student === u.id || r.author === u.id;
      if (r.kind === "earning" || r.kind === "payout")
        return r.teacher === u.id;
      // Pay statements: the teacher's own, once approved.
      if (r.kind === "payslip")
        return r.teacher === u.id && r.status !== "Draft" && !(r.contract && r.status === "Submitted");
      if (r.kind === "contract") return r.teacher === u.id;
      // Teachers see their own learners' profiles, for contact and time zone.
      if (r.kind === "profile")
        return (
          r.ref === u.id ||
          (teacher &&
            peers.has(r.ref!) &&
            s.users.some((x) => x.id === r.ref && x.role === "student"))
        );
      if (r.kind === "affiliate" || r.kind === "commission") return false;
      // Archived totals: own, and for teachers those of people they teach.
      if (r.kind === "tally")
        return r.ref === u.id || (teacher && peers.has(r.ref!));
      if (r.kind === "faq" && !r.course) return r.status === "Published";
      // Uploaded files: each person sees their own, in File storage.
      if (r.kind === "file") return r.author === u.id;
      // Lessons of series volumes: listed when not a draft (their files only
      // for those who may read them); reading marks are each reader's own.
      if (r.kind === "readlesson") return r.status !== "Draft";
      if (r.kind === "readmark" || r.kind === "readscore") return r.student === u.id || (teacher && peers.has(r.student!));
      // Lesson board: errors and the last place are seen by the teacher who
      // recorded them and by the learner (and, through view, admins).
      if (r.kind === "recitation" || r.kind === "reciteplace")
        return r.author === u.id || r.student === u.id;
      // A board page sent to a learner: theirs and the sender's.
      if (r.kind === "boardshare") return r.author === u.id || r.student === u.id;
      // Announcements to the academy or a group of people (not a course).
      if (r.kind === "announcement" && !r.course)
        return r.author === u.id || r.audience === "all" || r.audience === u.role + "s";
      // The community feed: every learner and member of staff.
      if (r.kind === "feedpost") return r.status === "Published";
      if (!courses.includes(r.course!)) return false;
      if (r.kind === "quiz-key") return teacher;
      if (r.kind === "discussion") return true;
      if (r.kind === "review")
        return teacher || r.status === "Approved" || r.student === u.id;
      if (r.kind === "faq") return teacher || r.status === "Published";
      if (r.kind === "enrollment")
        return r.status === "Active" && (teacher || r.student === u.id);
      if (
        [
          "submission",
          "attendance",
          "evaluation",
          "attempt",
          "violation",
          "lessondone",
        ].includes(r.kind)
      )
        return teacher
          ? peers.has(r.student!) && enrolled(s, r.course, r.student)
          : r.student === u.id;
      return (
        [
          "lesson",
          "resource",
          "assignment",
          "quiz",
          "session",
          "announcement",
          "proctor",
        ].includes(r.kind) &&
        (teacher || (r.status !== "Draft" && !hiddenUnit(s, r)))
      );
    })
    .map((r) =>
      // Proctoring notes are for staff only.
      r.kind === "proctor" && !admin && !teacher ? { ...r, notes: "" } : r,
    )
    .map((r) =>
      // A learner's profile, as a teacher sees it: how to reach them.
      r.kind === "profile" && r.ref !== u.id && !admin
        ? ({
            id: r.id,
            kind: r.kind,
            ref: r.ref,
            title: r.title,
            status: r.status,
            created: r.created,
            updated: r.updated,
            author: r.author,
            phone: r.phone,
            zone: r.zone,
            country: r.country,
          } as Row)
        : r,
    )
    .map((r) => {
      // Scheduled lessons stay closed to learners until they open.
      if (!admin && !teacher && (r.kind === "lesson" || r.kind === "quiz")) {
        const lesson =
          r.kind === "lesson"
            ? r
            : s.rows.find((x) => x.kind === "lesson" && x.id === r.ref);
        const opens = lesson && opening(s, lesson, u.id);
        if (opens && r.kind === "quiz") return { ...r, questions: undefined };
        if (opens)
          return {
            ...r,
            body: "",
            rich: "",
            url: "",
            file: "",
            frames: [],
            attachments: [],
            locked: true,
            opens,
          };
      }
      return r;
    })
    .map((r) =>
      r.kind === "readlesson" && !canRead(s, u, r)
        ? { ...r, file: "", pdf: "" }
        : r.kind === "book" && !admin && !entitled(s, u.id, r)
        ? { ...r, url: "", file: "" }
        : // A learner sees that a quiz exists, not its questions, before it opens.
          r.kind === "quiz" &&
            !admin &&
            !teacher &&
            r.start &&
            Date.parse(r.start) > Date.now()
          ? { ...r, questions: undefined }
          : r,
    )
    .map(withoutSealed)
    .concat(
      student ? [...learnerFees(s.rows, u.id), ...learnerFile(s, u.id), ...learnerNotes(s, u.id), ...resultRows(s, u)]
      : teacher ? [...followRows(s, u), ...resultRows(s, u), ...safetyFor(s, peers)]
      : [],
    );
  // People who wrote in a course's discussions or reviews are named there.
  const named = new Set(peers);
  for (const r of rows)
    // So are the people who post or comment in the community, and senders
    // of announcements.
    if (r.kind === "discussion" || r.kind === "review" || r.kind === "feedpost" || r.kind === "announcement" || r.kind === "progress" || r.kind === "behavior") {
      named.add(r.author);
      for (const x of r.replies || []) named.add(x.author);
    }
  return {
    users: s.users
      .filter((x) => admin || (named.has(x.id) && x.enabled))
      .map((x) => ({
        ...noSecrets(x),
        email: admin || x.id === u.id ? x.email : "",
      })),
    rows,
    me: noSecrets(u),
    blocked: restrictions(s, u.role),
    version: s.version,
  };
}
// When a scheduled lesson opens for a learner, if it is not open yet: on its
// date, or a number of days after the learner's enrolment. Only courses with
// content scheduling turned on use these rules.
// The lessons of a course a learner has completed: those they marked
// complete, and those whose quiz or assignment they handed in (work done
// before marking existed counts too). Drafts and hidden units are left out.
export function courseLessons(s: State, course: string) {
  const c = s.rows.find((r) => r.kind === "course" && r.id === course);
  return s.rows.filter(
    (r) =>
      r.kind === "lesson" &&
      r.course === course &&
      r.status !== "Draft" &&
      !(r.unitIndex != null && c?.unitHidden?.[r.unitIndex]),
  );
}
export function lessonsDone(s: State, course: string, student: string) {
  const done = new Set(
    s.rows
      .filter((r) => r.kind === "lessondone" && r.course === course && r.student === student)
      .map((r) => r.ref!),
  );
  const handedIn = new Set(
    s.rows.filter((r) => r.kind === "submission" && r.student === student).map((r) => r.ref),
  );
  for (const r of s.rows)
    if (
      (r.kind === "quiz" || r.kind === "assignment") &&
      r.course === course &&
      r.ref &&
      handedIn.has(r.id)
    )
      done.add(r.ref);
  return done;
}
export function opening(s: State, lesson: Row, student: string) {
  const c = s.rows.find((x) => x.kind === "course" && x.id === lesson.course);
  if (!c?.drip) return "";
  let at = 0;
  if (lesson.release === "date" && lesson.opens) at = Date.parse(lesson.opens);
  if (lesson.release === "days" && lesson.days) {
    const e = s.rows.find(
      (x) =>
        x.kind === "enrollment" &&
        x.course === c.id &&
        x.student === student &&
        x.status === "Active",
    );
    if (e) at = Date.parse(e.created) + lesson.days * 864e5;
  }
  return at > Date.now() ? new Date(at).toISOString() : "";
}
// A lesson in a hidden unit, and a quiz linked to such a lesson, stay with staff.
function hiddenUnit(s: State, r: Row): boolean {
  const lesson =
    r.kind === "lesson"
      ? r
      : r.ref
        ? s.rows.find((x) => x.kind === "lesson" && x.id === r.ref)
        : undefined;
  if (!lesson || lesson.unitIndex == null) return false;
  const c = s.rows.find((x) => x.kind === "course" && x.id === lesson.course);
  return (
    !!c?.unitHidden?.[lesson.unitIndex] ||
    (r !== lesson && lesson.status === "Draft")
  );
}
export function record(
  kind: string,
  title: string,
  status: string,
  author: string,
  props: Partial<Row> = {},
): Row {
  const now = new Date().toISOString();
  return {
    kind,
    title,
    status,
    author,
    created: now,
    updated: now,
    id: crypto.randomUUID(),
    ...props,
  };
}
// The moment a clock in the given time zone shows this date and time.
export function zonedInstant(date: string, time: string, zone: string) {
  check(
    /^\d{4}-\d{2}-\d{2}$/.test(date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
    "Choose a day and a time",
    400,
  );
  const wall = Date.parse(date + "T" + time + ":00Z");
  check(
    Number.isFinite(wall) && new Date(wall).toISOString().startsWith(date),
    "Choose a day and a time",
    400,
  );
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
  } catch {
    throw new Failure("Invalid time zone");
  }
  const offset = (at: number) => {
    const v = Object.fromEntries(
      format.formatToParts(at).map((x) => [x.type, Number(x.value)]),
    );
    return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - at;
  };
  // Twice, so a day when the clocks change comes out right.
  return new Date(wall - offset(wall - offset(wall)));
}
export function publicRequest(s: State, p: any) {
  choice(p.kind, ["contact", "placement", "booking"]);
  const email = mail(p.email),
    title = str(p.name, 100, true),
    program = choice(p.program, programs);
  check(!p.website, "Invalid field", 400);
  check(
    !s.rows.some(
      (r) =>
        r.kind === p.kind &&
        r.email === email &&
        Date.now() - Date.parse(r.created) < 60000,
    ),
    "Please wait a minute before sending another request.",
    429,
  );
  if (p.kind === "contact")
    s.rows.unshift(
      record("contact", title, "New", "visitor", {
        email,
        program,
        body: str(p.body, 3000, true),
      }),
    );
  else if (p.kind === "booking") {
    // A class at a day and time the visitor chose, in the zone the form sends.
    const zone = str(p.zone, 80, true),
      start = zonedInstant(str(p.date, 10, true), str(p.time, 5, true), zone),
      wait = start.getTime() - Date.now(),
      phone = str(p.phone, 30);
    check(wait > 0, "Choose a time in the future", 400);
    check(wait < 91 * 86400000, "Choose a day within the next 90 days", 400);
    check(!phone || /^\+?[\d\s()-]{7,30}$/.test(phone), "Check the phone number", 400);
    const owner = placementOwner(s);
    s.rows.unshift(
      record("booking", title, "New", "visitor", {
        email,
        program,
        zone,
        start: start.toISOString(),
        audience: choice(p.learner, ["Child", "Adult"]),
        ...(phone ? { phone } : {}),
        body: str(p.body, 1000),
        ...(owner ? { teacher: owner.id } : {}),
      }),
    );
    if (owner)
      s.rows.unshift(
        record("notice", "New class booking · " + title, "Unread", "visitor", {
          ref: owner.id,
          body: program + " · " + zone,
        }),
      );
  } else {
    const zone = str(p.zone, 80, true);
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
    } catch {
      throw new Failure("Invalid time zone");
    }
    // The administrator in charge of placement tests (the academy director)
    // gets each request in their name, with a notice.
    const owner = placementOwner(s);
    s.rows.unshift(
      record("placement", title, "New", "visitor", {
        email,
        program,
        zone,
        country: str(p.country, 80, true),
        period: choice(p.period, ["Morning", "Evening"]),
        ...(owner ? { teacher: owner.id } : {}),
      }),
    );
    if (owner)
      s.rows.unshift(
        record("notice", "New placement request · " + title, "Unread", "visitor", {
          ref: owner.id,
          body: program + " · " + str(p.country, 80),
        }),
      );
  }
  const made = s.rows.find((r) => r.kind === p.kind);
  if (p.kind !== "contact" && made) websiteLead(s, made);
}
// Who receives placement requests: the chosen administrator, if still active.
export function placementOwner(s: State) {
  const id = s.rows.find((r) => r.kind === "setting" && r.title === "Placement owner")?.ref;
  return s.users.find((u) => u.id === id && u.enabled && u.role === "admin");
}
export function operate(s: State, u: User, p: any): void {
  check(u?.enabled);
  // A learner's file: each action there checks who may take it.
  if (admissionActions.includes(p?.action)) return admissionOperate(s, u, p);
  if (receptionActions.includes(p?.action)) return receptionOperate(s, u, p);
  if (followActions.includes(p?.action)) return followOperate(s, u, p);
  if (resultActions.includes(p?.action)) return resultsOperate(s, u, p);
  if (supervisionActions.includes(p?.action)) return supervisionOperate(s, u, p);
  if (p?.action === "classChange") return classChange(s, u, p);
  // Parents follow their children's learning and change nothing, except
  // their part in the community and reading their own notices.
  check(u.role !== "parent" || ["feedPost", "feedLike", "feedComment", "feedUncomment", "feedRemove", "read"].includes(p?.action));
  // The office works through its own short list; the administration may do
  // the secretariat's follow-up too. Profiles are saved below by everyone.
  if (
    ((u.role === "secretary" || u.role === "head") && p?.action !== "saveProfile") ||
    (u.role === "admin" && officeActions.includes(p?.action))
  )
    return officeOperate(s, u, p);
  if (
    (u.role === "accountant" && p?.action !== "saveProfile") ||
    (u.role === "admin" && accountActions.includes(p?.action))
  )
    return accountsOperate(s, u, p);
  let admin = u.role === "admin",
    teacher = u.role === "teacher",
    student = u.role === "student";
  const byHour = (id: string, month: string) =>
    check(!contractFor(s.rows, id, month), "This teacher is paid by contract, from the payroll page", 409);
  const find = (id: string, kind?: string) => {
    let r = s.rows.find((x) => x.id === id && (!kind || x.kind === kind));
    check(r, "Record not found", 404);
    return r;
  };
  const account = (id: string, role?: Role) => {
    const x = s.users.find(
      (x) => x.id === id && x.enabled && (!role || x.role === role),
    );
    check(x, "Account unavailable", 400);
    return x;
  };
  const add = (
    kind: string,
    title: string,
    status: string,
    props: Partial<Row>,
  ) => {
    const r = record(kind, title, status, u.id, props);
    s.rows.unshift(r);
    return r;
  };
  const patch = (r: Row, changes: Partial<Row>) =>
    Object.assign(r, changes, { updated: new Date().toISOString() });
  // A classroom that is open for classes, or none.
  const classroom = (id: unknown) => {
    if (!id) return undefined;
    const r = find(String(id), "room");
    check(r.status === "Active", "This classroom is closed", 409);
    return r;
  };
  const notify = (id: string, title: string, body = "") =>
    add("notice", title, "Unread", { ref: id, body });
  // A course that offers a certificate issues it once, when the learner has
  // completed every lesson.
  const certify = (course: string | undefined, student: string) => {
    const c = s.rows.find((r) => r.kind === "course" && r.id === course);
    if (!c?.certificate) return;
    if (s.rows.some((r) => r.kind === "certificate" && r.course === c.id && r.student === student))
      return;
    const all = courseLessons(s, c.id);
    if (!all.length) return;
    const done = lessonsDone(s, c.id, student);
    if (all.some((l) => !done.has(l.id))) return;
    add("certificate", c.title, "Issued", {
      student,
      course: c.id,
      body: "Certificate of completion",
    });
    notify(student, "Certificate · " + c.title, "You completed the course.");
  };
  const body = () => str(p.body, 8000),
    title = () => str(p.title, 160, true),
    url = () => safeUrl(p.url, false);
  const media = () => {
    if (!p.file) return "";
    ensureAllowed(s, u, "resource");
    let item = find(p.file, "file");
    check(item.author === u.id || admin);
    return item.id;
  };
  const attach = (id: unknown, keep?: string) => {
    check(typeof id === "string", "Invalid file", 400);
    if (id === keep) return id;
    const item = find(id, "file");
    check(item.author === u.id || admin);
    return item.id;
  };
  if (p.action === "fileFolder") {
    // Move a file into a level folder ("" for the top of the folder).
    const f = find(p.id, "file");
    check(admin || (f.author === u.id && u.role === "teacher"));
    patch(f, { level: str(p.level, 90) || undefined });
    return;
  }
  if (p.action === "discardFile") {
    const f = find(p.id, "file");
    check(admin || (f.author === u.id && u.role === "teacher"));
    // A file still used by a lesson, book, page or other record stays.
    // The action log and notices only mention it.
    const used = s.rows.some(
      (r) =>
        r.id !== f.id &&
        !["audit", "notice"].includes(r.kind) &&
        JSON.stringify(r).includes(f.id),
    );
    check(!used, "This file is in use and cannot be deleted", 409);
    s.rows.splice(s.rows.indexOf(f), 1);
    return;
  }
  if (p.action === "assignTeacher") {
    check(admin);
    const c = find(p.course, "course"),
      next = account(p.teacher, "teacher").id;
    if (c.teacher === next) return;
    moveSessions(s, c, next);
    patch(c, { teacher: next });
    notify(next, "Course assigned · " + c.title);
    return;
  }
  if (p.action === "enrollMany") {
    check(admin);
    check(
      Array.isArray(p.students) &&
        p.students.length >= 1 &&
        p.students.length <= 200,
      "Choose 1 to 200 students",
      400,
    );
    const ids = [...new Set(p.students as unknown[])];
    for (const id of ids)
      if (!enrolled(s, p.course, id as string))
        operate(s, u, {
          action: "create",
          kind: "enrollment",
          course: p.course,
          student: id,
        });
    return;
  }
  if (p.action === "startQuiz") {
    check(student);
    const a = find(p.id, "quiz");
    check(
      a.status === "Published" && active(s, u, a.course) && !hiddenUnit(s, a),
    );
    check(!a.start || Date.parse(a.start) <= Date.now(), "Not open yet", 409);
    check(!a.end || Date.parse(a.end) > Date.now(), "Due date passed", 409);
    const lessonOf = s.rows.find((x) => x.kind === "lesson" && x.id === a.ref);
    check(
      !lessonOf || !opening(s, lessonOf, u.id),
      "This lesson is not open yet",
      409,
    );
    const { left, limit } = attemptsLeft(s, a, u.id);
    check(
      left > 0,
      limit === 1 ? "Already submitted" : "No attempts left",
      409,
    );
    // A new attempt starts only when no attempt is open.
    if (
      !s.rows.some(
        (x) =>
          x.kind === "attempt" &&
          x.ref === a.id &&
          x.student === u.id &&
          x.status !== "Finished",
      )
    )
      add("attempt", a.title, "Started", {
        ref: a.id,
        course: a.course,
        student: u.id,
        start: new Date().toISOString(),
      });
    return;
  }
  if (p.action === "editQuiz") {
    const a = find(p.id, "quiz");
    check(admin || (teacher && active(s, u, a.course)));
    ensureAllowed(s, u, "quiz");
    check(
      !s.rows.some((x) => x.kind === "submission" && x.ref === a.id),
      "Responses exist. Create a new quiz instead.",
      409,
    );
    const { questions, key } = prepareQuestions(p.questions);
    patch(a, {
      title: title(),
      body: str(p.body, 8000, true),
      questions,
      needsReview: false,
      ...quizSettings(p),
    });
    const old = s.rows.find((r) => r.kind === "quiz-key" && r.ref === a.id);
    const keyProps = { key, correct: legacyKey(questions, key) };
    if (old) patch(old, keyProps);
    else
      add("quiz-key", a.title, "Private", {
        ref: a.id,
        course: a.course,
        ...keyProps,
      });
    return;
  }
  if (p.action === "buildCourse") {
    // Building and publishing courses is for administrators only.
    check(admin);
    const old = p.id ? find(p.id, "course") : undefined;
    check(
      !old || p.updated === old.updated,
      "Course changed. Refresh before editing.",
      409,
    );
    const status = choice(p.status, ["Draft", "Published"]);
    const paid = p.amount != null && p.amount !== "" && Number(p.amount) > 0;
    const amount = paid ? num(p.amount, 100000, 0.01) : 0;
    const salePrice =
      paid && p.salePrice != null && p.salePrice !== ""
        ? num(p.salePrice, 100000, 0)
        : undefined;
    check(
      salePrice == null || salePrice < amount,
      "The sale price must be lower than the full price.",
      400,
    );
    const saleStart =
        salePrice != null && p.saleStart ? date(p.saleStart) : undefined,
      saleEnd = salePrice != null && p.saleEnd ? date(p.saleEnd) : undefined;
    check(
      !saleStart || !saleEnd || saleStart < saleEnd,
      "The sale must end after it starts.",
      400,
    );
    const described = p.rich ? rich(p.rich) : null;
    const program = str(p.program, 120, true);
    check(
      programs.includes(program) ||
        s.rows.some(
          (r) => r.kind === "category" && !r.parent && r.title === program,
        ),
      "Choose a category from the list",
      400,
    );
    const subcategory = str(p.subcategory, 120);
    check(
      !subcategory ||
        s.rows.some(
          (r) =>
            r.kind === "category" &&
            r.title === subcategory &&
            r.parent === program,
        ),
      "Choose a sub-category of the main category",
      400,
    );
    const fields = {
      title: str(p.title, 300, true),
      body: described ? described.text.slice(0, 8000) : body(),
      rich: described?.html || "",
      subcategory,
      titleAr: str(p.titleAr, 160),
      summary: str(p.summary, 500),
      goals: str(p.goals, 1500),
      language: str(p.language, 80),
      requirements: str(p.requirements, 2000),
      audience: str(p.audience, 1500),
      // A draft may wait for its instructor; publishing needs one.
      teacher: p.teacher ? account(p.teacher, "teacher").id : old?.teacher,
      program,
      level: str(p.level, 90),
      mode: choice(p.mode, ["In person", "Self-paced", "Hybrid"]),
      file: p.cover ? attach(p.cover, old?.file) : "",
      video: safeUrl(p.video, false),
      amount,
      currency: choice(p.currency || "USD", currencies),
      salePrice,
      saleStart,
      saleEnd,
      certificate: p.certificate === true,
      discussions: p.discussions === true,
      reviews: p.reviews === true,
      blog: p.blog === true,
      drip: p.drip === true,
      watermark: p.watermark === true,
      noDownload: p.noDownload === true,
      seoTitle: str(p.seoTitle, 200),
      seoDescription: str(p.seoDescription, 500),
      keywords: str(p.keywords, 300),
      status,
    };
    // A teacher is optional: recorded courses need none; classes name
    // their own teacher.
    check(Array.isArray(p.units), "Invalid units", 400);
    const previous = s.rows.filter(
      (r) => old && r.kind === "lesson" && r.course === old.id,
    );
    const pending = new Set(previous.map((r) => r.id));
    const units: string[] = [],
      unitNotes: string[] = [],
      unitHidden: boolean[] = [];
    const lessons: {
      existing?: Row;
      props: Partial<Row> & { title: string; status: string };
    }[] = [];
    for (const unit of p.units) {
      const unitIndex = units.length;
      units.push(str(unit.title, 160, true));
      unitNotes.push(str(unit.body, 2000));
      unitHidden.push(unit.hidden === true);
      check(Array.isArray(unit.lessons), "Invalid lessons", 400);
      for (const l of unit.lessons) {
        const existing = previous.find((x) => x.id === l.id);
        check(
          !l.id ||
            (existing &&
              pending.delete(l.id) &&
              l.updated === existing.updated),
          "Lesson changed. Refresh before editing.",
          409,
        );
        const mode = choice(l.mode, lessonModes);
        const url = safeUrl(l.url, false);
        const content = l.rich ? rich(l.rich) : null;
        const body = content ? content.text.slice(0, 8000) : str(l.body, 8000);
        const about = l.summary ? rich(l.summary, 20000) : null;
        check(
          !about || about.text.length <= 5000,
          "The lesson description is longer than 5000 characters",
          400,
        );
        const release = choice(l.release || "now", ["now", "date", "days"]);
        check(
          l.attachments == null ||
            (Array.isArray(l.attachments) && l.attachments.length <= 20),
          "Attach up to 20 files",
          400,
        );
        const attachments = (l.attachments || []).map((f: unknown) =>
          attach(
            f,
            existing?.attachments?.find((x) => x === f),
          ),
        );
        const visibility = choice(l.status, ["Published", "Draft"]);
        const file = l.file ? attach(l.file, existing?.file) : "";
        const start = l.start ? date(l.start) : undefined;
        check(
          status === "Draft" ||
            visibility === "Draft" ||
            (["Text", "Article"].includes(mode)
              ? !!body || !!content?.html
              : ["In class", "Quiz", "Assignment"].includes(mode)
                ? true
                : !!url || !!file),
          "Add lesson text or a media link before publishing.",
          400,
        );
        lessons.push({
          existing,
          props: {
            title: str(l.title, 160, true),
            body,
            rich: content?.html || "",
            summary: about?.html || "",
            provider: str(l.provider, 40),
            thumb: l.thumb ? attach(l.thumb, existing?.thumb) : "",
            preview: l.preview === true,
            release,
            opens: release === "date" && l.opens ? date(l.opens) : undefined,
            days: release === "days" ? num(l.days ?? 0, 3650) : undefined,
            attachments,
            url,
            unitIndex,
            position: lessons.length,
            status: visibility,
            mode,
            minutes: num(l.minutes ?? 0, 1440),
            required: l.required === true,
            file,
            start,
          },
        });
      }
    }
    check(
      !pending.size,
      "Existing lessons must be retained. Hide them instead.",
      409,
    );
    const teacherChange =
      !!old && !!fields.teacher && old.teacher !== fields.teacher;
    if (teacherChange) moveSessions(s, old!, fields.teacher!);
    const c = old
      ? patch(old, { ...fields, units, unitNotes, unitHidden })
      : add("course", fields.title, status, {
          ...fields,
          units,
          unitNotes,
          unitHidden,
        });
    if (teacherChange) notify(fields.teacher!, "Course assigned · " + c.title);
    for (const { existing, props } of lessons) {
      if (existing) patch(existing, props);
      else add("lesson", props.title, props.status, { ...props, course: c.id });
    }
    if (Array.isArray(p.visibleQuizzes)) {
      const links = new Map(previous.map((l) => [l.id, l]));
      for (const quiz of s.rows) {
        if (
          quiz.kind !== "quiz" ||
          quiz.course !== c.id ||
          !quiz.ref ||
          !links.has(quiz.ref)
        )
          continue;
        const enabled = p.visibleQuizzes.includes(quiz.id);
        check(
          !enabled ||
            (!quiz.needsReview &&
              quiz.questions?.length &&
              links.get(quiz.ref)?.status === "Published"),
          "Review the quiz and make its lesson visible before enabling it.",
          400,
        );
        patch(quiz, { status: enabled ? "Published" : "Draft" });
      }
    }
    if (p.student) {
      check(status === "Published", "Publish before enrollment.", 400);
      operate(s, u, {
        action: "create",
        kind: "enrollment",
        course: c.id,
        student: p.student,
      });
    }
    return;
  }
  if (p.action === "saveBook") {
    check(admin);
    const old = p.id ? find(p.id, "book") : undefined;
    check(
      !old || p.updated === old.updated,
      "Book changed. Refresh before editing.",
      409,
    );
    const image = (id: unknown) => {
      const f = find(String(id), "file");
      check(/^image\//.test(f.mode || ""), "Choose an image", 400);
      return f.id;
    };
    // A series volume holds lessons in several books instead of one file.
    const series = p.series === true || (old?.format === "series" && p.series !== false);
    const file =
      p.file && !p.pack?.length && !series ? attach(p.file, old?.file) : "";
    if (file)
      check(
        ["application/pdf", "text/html"].includes(find(file).mode || ""),
        "Upload the book as an HTML or PDF file",
        400,
      );
    const link = url();
    // A series package sells several books together at its own price.
    check(
      p.pack == null || (Array.isArray(p.pack) && p.pack.length <= 20),
      "A package holds up to 20 books",
      400,
    );
    const pack: string[] = [...new Set((p.pack || []) as unknown[])].map(
      (id) => {
        const item = find(String(id), "book");
        check(
          item.format !== "pack",
          "A package cannot contain a package",
          400,
        );
        check(item.id !== old?.id, "A package cannot contain itself", 400);
        return item.id;
      },
    );
    check(
      !pack.length || pack.length >= 2,
      "Choose at least two books for the package",
      400,
    );
    check(
      series || !!pack.length || !!file || !!link,
      "Upload the book or give an interactive link",
      400,
    );
    check(!series || !pack.length, "A series volume cannot be a package", 400);
    const shelves = series
      ? (() => {
          const list = Array.isArray(p.shelves) ? p.shelves : defaultShelves;
          check(
            list.length >= 1 && list.length <= 8,
            "A volume holds one to eight books",
            400,
          );
          return list.map((x: any) => ({
            en: str(x?.en, 80, true),
            ar: str(x?.ar, 80, true),
            about: str(x?.about, 200),
            aboutAr: str(x?.aboutAr, 200),
          }));
        })()
      : undefined;
    const paid = p.amount != null && p.amount !== "" && Number(p.amount) > 0;
    const amount = paid ? num(p.amount, 100000, 0.01) : 0;
    const salePrice =
      paid && p.salePrice != null && p.salePrice !== ""
        ? num(p.salePrice, 100000, 0)
        : undefined;
    check(
      salePrice == null || salePrice < amount,
      "The sale price must be lower than the full price.",
      400,
    );
    const bundle = p.bundle ? find(String(p.bundle), "course").id : "";
    const fields = {
      title: title(),
      body: body(),
      level: str(p.level, 90),
      file,
      url: pack.length || series ? "" : link,
      amount,
      salePrice,
      saleStart:
        salePrice != null && p.saleStart ? date(p.saleStart) : undefined,
      saleEnd: salePrice != null && p.saleEnd ? date(p.saleEnd) : undefined,
      mode: choice(p.mode || "Purchase", ["Purchase", "Included"]),
      // A volume can be announced before its lessons are ready.
      status: choice(
        p.status || "Published",
        series
          ? ["Published", "Coming soon", "Draft", "Archived"]
          : ["Published", "Draft", "Archived"],
      ),
      format: series
        ? "series"
        : pack.length
        ? "pack"
        : file
          ? find(file).mode === "text/html"
            ? "html"
            : "pdf"
          : "link",
      items: pack.length ? pack : undefined,
      shelves,
      position:
        p.position == null || p.position === ""
          ? undefined
          : num(p.position, 999, 0),
      video: safeUrl(p.video, false),
      bundle,
      ...cleanBookStore(p, image),
    };
    if (old) patch(old, fields);
    else add("book", fields.title, fields.status, fields);
    return;
  }
  if (p.action === "deleteBook") {
    // A book nobody has bought leaves the library with its lessons and
    // reading marks; one with orders is archived instead, so its buyers keep
    // their record.
    check(admin);
    const book = find(p.id, "book");
    check(
      !s.rows.some(
        (r) =>
          r.kind === "order" &&
          (r.ref === book.id || r.items?.includes(book.id)),
      ),
      "This book has orders. Archive it instead.",
      409,
    );
    check(
      !s.rows.some((r) => r.kind === "book" && r.items?.includes(book.id)),
      "Remove this book from its package first.",
      409,
    );
    const lessons = new Set(
      s.rows.filter((r) => r.kind === "readlesson" && r.ref === book.id).map((r) => r.id),
    );
    for (let i = s.rows.length - 1; i >= 0; i--) {
      const r = s.rows[i];
      if (
        r === book ||
        lessons.has(r.id) ||
        (r.kind === "readmark" && lessons.has(r.ref!))
      )
        s.rows.splice(i, 1);
    }
    return;
  }
  if (p.action === "saveReadLesson") {
    // A lesson in one of a series volume's books: an interactive HTML file,
    // free as a preview or open to the volume's owners, or announced as
    // coming soon.
    check(admin);
    const old = p.id ? find(p.id, "readlesson") : undefined;
    const volume = find(p.book || old?.ref, "book");
    check(volume.format === "series", "Choose a series volume", 400);
    const shelf = num(p.shelf ?? old?.unitIndex ?? 0, 7, 0);
    check(
      Number.isInteger(shelf) && shelf < (volume.shelves || []).length,
      "Choose one of the volume's books",
      400,
    );
    const status = choice(p.status || "Published", [
      "Published",
      "Coming soon",
      "Draft",
    ]);
    const lessonFile = p.file ? attach(p.file, old?.file) : "";
    check(
      !lessonFile || find(lessonFile).mode === "text/html",
      "Upload the lesson as an HTML file",
      400,
    );
    check(
      status !== "Published" || !!lessonFile,
      "Upload the lesson file before publishing it",
      400,
    );
    // The lesson's printed pages (PDF), for the reader's Book view.
    const pages = p.pdf ? attach(p.pdf, old?.pdf) : "";
    check(
      !pages || find(pages).mode === "application/pdf",
      "Upload the book pages as a PDF file",
      400,
    );
    // A picture of the lesson (the surah) for the book's list.
    const cover = p.cover ? attach(p.cover, old?.cover) : "";
    check(
      !cover || /^image\//.test(find(cover).mode || ""),
      "Choose an image",
      400,
    );
    const fields = {
      title: str(p.title, 160, true),
      titleAr: str(p.titleAr, 160),
      body: str(p.body, 300),
      cover: cover || undefined,
      pdf: pages || undefined,
      ref: volume.id,
      unitIndex: shelf,
      position:
        p.position == null || p.position === ""
          ? (old?.position ?? 1)
          : num(p.position, 999, 0),
      preview: !!p.preview,
      file: lessonFile || undefined,
    };
    if (old) patch(old, { ...fields, status });
    else add("readlesson", fields.title, status, fields);
    return;
  }
  if (p.action === "deleteReadLesson") {
    check(admin);
    const lesson = find(p.id, "readlesson");
    s.rows = s.rows.filter(
      (r) =>
        r.id !== lesson.id && !(r.kind === "readmark" && r.ref === lesson.id),
    );
    return;
  }
  if (p.action === "lessonDone") {
    // A learner marks a course lesson complete, or not complete again. Only
    // lessons of a course they study, open to them now, can be marked.
    check(student);
    const lesson = find(p.id, "lesson");
    check(
      lesson.status !== "Draft" &&
        active(s, u, lesson.course) &&
        !hiddenUnit(s, lesson) &&
        !opening(s, lesson, u.id),
      "This lesson is not open for you",
      403,
    );
    const mark = s.rows.find(
      (r) => r.kind === "lessondone" && r.ref === lesson.id && r.student === u.id,
    );
    if (p.done === false) {
      if (mark) s.rows.splice(s.rows.indexOf(mark), 1);
    } else if (!mark)
      add("lessondone", lesson.title, "Done", {
        student: u.id,
        course: lesson.course,
        ref: lesson.id,
      });
    if (p.done !== false) certify(lesson.course, u.id);
    return;
  }
  // A learner's result in an exercise of a lesson (its latest try).
  if (p.action === "readScore") {
    check(student, "Access denied", 403);
    const lesson = find(p.id, "readlesson");
    check(canRead(s, u, lesson), "This lesson is not open for you", 403);
    const part = str(p.part, 20, true).replace(/[^\w-]/g, "");
    const of = num(p.of, 500, 1);
    const got = Math.min(of, num(p.got, 500, 0));
    const fields = { student: u.id, ref: lesson.id, part, got, of, score: Math.round((got * 100) / of) };
    const old = s.rows.find((r) => r.kind === "readscore" && r.ref === lesson.id && r.student === u.id && r.part === part);
    if (old) patch(old, fields);
    else add("readscore", lesson.title, "Done", fields);
    return;
  }
  if (p.action === "readDone") {
    // A reader marks a lesson complete, or not complete again.
    const lesson = find(p.id, "readlesson");
    check(canRead(s, u, lesson), "This lesson is not open for you", 403);
    const mark = s.rows.find(
      (r) => r.kind === "readmark" && r.ref === lesson.id && r.student === u.id,
    );
    if (p.done === false) {
      if (mark) s.rows.splice(s.rows.indexOf(mark), 1);
    } else if (!mark)
      add("readmark", lesson.title, "Done", {
        student: u.id,
        ref: lesson.id,
      });
    return;
  }
  if (p.action === "saveCoupon") {
    check(admin);
    const old = p.id ? find(p.id, "coupon") : undefined;
    const fields = cleanCoupon(p);
    check(
      !s.rows.some(
        (r) =>
          r.kind === "coupon" && r.code === fields.code && r.id !== old?.id,
      ),
      "This code already exists.",
      409,
    );
    if (old) patch(old, { ...fields, title: fields.code });
    else add("coupon", fields.code, fields.status, fields);
    return;
  }
  if (p.action === "gradeAttempt") {
    // Mark a quiz attempt question by question: written answers, or any
    // automatic mark the teacher overrides.
    const r = find(p.id, "submission");
    const quiz = find(r.ref!, "quiz");
    check(admin || (teacher && active(s, u, r.course)));
    check(
      Array.isArray(r.marks) && quiz.questions?.length === r.marks.length,
      "This attempt has no question-by-question record",
      409,
    );
    check(p.points && typeof p.points === "object", "Enter the marks", 400);
    const marks = [...r.marks];
    for (const [k, v] of Object.entries(p.points)) {
      const i = Number(k);
      check(
        Number.isInteger(i) && i >= 0 && i < marks.length,
        "Invalid question",
        400,
      );
      const full = quiz.questions[i].points ?? 1;
      marks[i] = num(v, full, 0) / full;
    }
    const earned =
      Math.round(
        marks.reduce(
          (n: number, m, i) => n + (m ?? 0) * (quiz.questions![i].points ?? 1),
          0,
        ) * 100,
      ) / 100;
    const total =
      r.points || quiz.questions.reduce((n, q) => n + (q.points ?? 1), 0);
    const score = total ? Math.round((earned * 100) / total) : 0;
    const done = marks.every((m) => m != null);
    const verdict =
      quiz.pass == null || !done
        ? ""
        : score >= quiz.pass
          ? " · Passed"
          : " · Not passed";
    patch(r, {
      marks,
      earned,
      score: done ? score : undefined,
      status: done ? "Graded" : "Submitted",
      level: earned + "/" + total + " points" + verdict,
    });
    if (done)
      notify(
        r.student!,
        "Quiz result · " + quiz.title,
        score + "/100" + verdict,
      );
    return;
  }
  if (p.action === "saveProctor") {
    // Proctoring rules for one quiz: browser lockdown and what a violation does.
    check(admin);
    const quiz = find(p.quiz, "quiz");
    const allowed = ["tab", "copy", "rightClick", "fullscreen", "autoEnd"];
    check(
      Array.isArray(p.rules) &&
        p.rules.every((x: unknown) => allowed.includes(x as string)),
      "Choose valid rules",
      400,
    );
    const fields = {
      ref: quiz.id,
      course: quiz.course,
      rules: [...new Set(p.rules as string[])],
      limit: num(p.limit ?? 3, 20, 1),
      body: str(p.body, 500),
      notes: str(p.notes, 2000),
      status: p.enabled === false ? "Off" : "Active",
    };
    const old = s.rows.find((r) => r.kind === "proctor" && r.ref === quiz.id);
    if (old) patch(old, fields);
    else add("proctor", quiz.title, fields.status, fields);
    return;
  }
  if (p.action === "violation") {
    // A learner's browser reports a proctoring rule broken during a quiz.
    check(student);
    const quiz = find(p.quiz, "quiz");
    check(active(s, u, quiz.course), "Access denied", 403);
    const rule = s.rows.find(
      (r) => r.kind === "proctor" && r.ref === quiz.id && r.status === "Active",
    );
    check(rule, "This quiz is not proctored", 409);
    const type = choice(p.type, ["tab", "copy", "rightClick", "fullscreen"]);
    check(
      s.rows.filter(
        (r) =>
          r.kind === "violation" && r.ref === quiz.id && r.student === u.id,
      ).length < 300,
      "Too many events",
      429,
    );
    add("violation", quiz.title, type === "rightClick" ? "Note" : "Warning", {
      ref: quiz.id,
      course: quiz.course,
      student: u.id,
      mode: type,
    });
    return;
  }
  if (p.action === "saveBundle") {
    // Bundles sell two or more courses together; learning paths order
    // courses into one journey. Buying either enrols in every course.
    check(admin);
    const old = p.id ? find(p.id, "bundle") : undefined;
    const mode = choice(p.mode || old?.mode || "Bundle", ["Bundle", "Path"]);
    check(
      Array.isArray(p.items) && p.items.length <= 20,
      "Choose up to 20 courses",
      400,
    );
    const items: string[] = [...new Set(p.items as unknown[])].map(
      (id) => find(String(id), "course").id,
    );
    check(
      items.length >= (mode === "Bundle" ? 2 : 1),
      mode === "Bundle"
        ? "Select at least 2 courses to create a bundle."
        : "Select at least one course.",
      400,
    );
    const image = (id: unknown) => {
      const f = find(String(id), "file");
      check(/^image\//.test(f.mode || ""), "Choose an image", 400);
      return f.id;
    };
    const paid = p.amount != null && p.amount !== "" && Number(p.amount) > 0;
    const amount = paid ? num(p.amount, 100000, 0.01) : 0;
    const salePrice =
      paid && p.salePrice != null && p.salePrice !== ""
        ? num(p.salePrice, 100000, 0)
        : undefined;
    check(
      salePrice == null || salePrice < amount,
      "The sale price must be lower than the full price.",
      400,
    );
    const start = p.start ? date(p.start) : undefined;
    const end = p.end ? date(p.end) : undefined;
    check(
      !start || !end || Date.parse(end) > Date.parse(start),
      "The end date must come after the start date.",
      400,
    );
    const fields = {
      title: str(p.title, 300, true),
      summary: str(p.summary, 500, true),
      rich: p.rich ? rich(p.rich).html : "",
      mode,
      items,
      level:
        mode === "Path" && p.level
          ? choice(p.level, [
              "Beginner",
              "Intermediate",
              "Advanced",
              "All levels",
            ])
          : undefined,
      cover: p.cover ? image(p.cover) : "",
      banner: p.banner ? image(p.banner) : "",
      amount,
      currency: choice(p.currency || "USD", currencies),
      salePrice,
      start,
      end,
      maxSales:
        p.maxSales == null || p.maxSales === ""
          ? undefined
          : num(p.maxSales, 100000, 1),
      position:
        p.position == null || p.position === ""
          ? undefined
          : num(p.position, 999, 0),
      status: choice(p.status || "Draft", ["Published", "Draft"]),
    };
    if (old) patch(old, fields);
    else add("bundle", fields.title, fields.status, fields);
    return;
  }
  if (p.action === "joinBundle") {
    // A learner joins a free bundle or learning path: every course opens.
    check(u.role === "student", "Sign in with a learner account to join.", 403);
    const b = find(p.bundle, "bundle");
    check(bundleOpen(s, b), "This offer is not available now.", 409);
    check(!b.amount, "This offer is paid. Add it to your cart.", 409);
    for (const id of b.items || []) {
      const c = s.rows.find(
        (x) => x.kind === "course" && x.id === id && x.status === "Published",
      );
      if (c && !enrolled(s, c.id, u.id)) {
        roomFor(s, c.id, u.id);
        add("enrollment", c.title, "Active", { student: u.id, course: c.id });
      }
    }
    return;
  }
  if (p.action === "planGroup") {
    // A group in one step: the course (existing, or a new in-person one), its
    // teacher, its classroom, its learners, its books and its classes.
    check(admin);
    const teacherId = account(p.teacher, "teacher").id;
    let c: Row;
    if (p.course) c = find(p.course, "course");
    else {
      const program = str(p.program, 120, true);
      check(
        programs.includes(program) ||
          s.rows.some(
            (r) => r.kind === "category" && !r.parent && r.title === program,
          ),
        "Choose a category from the list",
        400,
      );
      c = add("course", str(p.title, 300, true), "Published", {
        program,
        mode: "In person",
        teacher: teacherId,
        summary: str(p.summary, 500),
        units: [],
      });
    }
    check(c.status === "Published", "Publish the course first", 409);
    // The class teacher teaches the course: as its teacher, or with it.
    if (!c.teacher) patch(c, { teacher: teacherId });
    else if (c.teacher !== teacherId && !c.team?.includes(teacherId))
      patch(c, { team: [...(c.team || []), teacherId] });
    if (c.mode === "Self-paced") patch(c, { mode: "Hybrid" });
    check(
      p.books == null || (Array.isArray(p.books) && p.books.length <= 50),
      "Choose up to 50 books",
      400,
    );
    const books = [...new Set((p.books || []) as unknown[])].map(
      (id) => find(String(id), "book").id,
    );
    if (books.length)
      patch(c, { books: [...new Set([...(c.books || []), ...books])] });
    check(
      p.paired == null || (Array.isArray(p.paired) && p.paired.length <= 10),
      "Choose up to 10 recorded courses",
      400,
    );
    const paired = [...new Set((p.paired || []) as unknown[])]
      .map((id) => find(String(id), "course"))
      .filter((x) => x.id !== c.id);
    if (paired.length)
      patch(c, {
        paired: [...new Set([...(c.paired || []), ...paired.map((x) => x.id)])],
      });
    check(
      Array.isArray(p.students) && p.students.length <= 300,
      "Choose up to 300 learners",
      400,
    );
    const learners = [...new Set(p.students as unknown[])].map(
      (id) => account(String(id), "student").id,
    );
    check(
      Array.isArray(p.slots) && p.slots.length >= 1 && p.slots.length <= 104,
      "Generate between 1 and 104 classes",
      400,
    );
    const name = str(p.name || "Class", 120, true);
    const room = classroom(p.room);
    const plan: Row[] = [];
    (p.slots as any[]).forEach((slot, i) => {
      const start = date(slot?.start),
        end = date(slot?.end);
      withinArchiveWindow(start);
      const r = record("session", name + " " + (i + 1), "Scheduled", u.id, {
        course: c.id,
        teacher: teacherId,
        start,
        end,
        room: room?.id,
        body: str(p.body, 2000),
        mode: "Group",
        series: plan[0]?.series || crypto.randomUUID(),
      });
      conflicts(s, r);
      check(!plan.some((x) => overlap(x, r)), "The new classes overlap", 409);
      plan.push(r);
    });
    // Learners must be free for every class, theirs or new.
    const roster = [
      ...new Set([
        ...learners,
        ...s.rows
          .filter(
            (r) =>
              r.kind === "enrollment" &&
              r.course === c.id &&
              r.status === "Active",
          )
          .map((r) => r.student!),
      ]),
    ];
    for (const id of roster) for (const r of plan) studentConflict(s, r, id);
    seats(room, roster.length);
    s.rows.unshift(...plan);
    for (const id of learners)
      if (!enrolled(s, c.id, id)) {
        add("enrollment", c.title, "Active", { student: id, course: c.id });
        notify(id, "Enrolled · " + c.title);
      }
    // The group's learners join its recorded courses as well.
    for (const course of paired)
      for (const id of roster)
        if (!enrolled(s, course.id, id)) {
          add("enrollment", course.title, "Active", {
            student: id,
            course: course.id,
          });
          notify(id, "Enrolled · " + course.title);
        }
    const about = [plan.length, name, room && roomLabel(room)].filter(Boolean).join(" · ");
    for (const id of roster)
      notify(id, "New classes · " + c.title, about);
    notify(teacherId, "New classes · " + c.title, about);
    return;
  }
  if (p.action === "saveRoom") {
    // The administration keeps the list of classrooms.
    check(admin, "Access denied", 403);
    const old = p.id ? find(p.id, "room") : undefined;
    const fields = {
      title: str(p.title, 80, true),
      branch: str(p.branch, 80),
      capacity: Math.round(num(p.capacity, 1000, 1)),
      body: str(p.body, 500),
      status: choice(p.status || "Active", ["Active", "Closed"]),
    };
    check(
      !s.rows.some(
        (x) =>
          x.kind === "room" &&
          x.id !== old?.id &&
          x.title === fields.title &&
          (x.branch || "") === fields.branch,
      ),
      "This branch already has a classroom with this name",
      409,
    );
    if (!old) {
      add("room", fields.title, fields.status, fields);
      return;
    }
    const booked = upcoming(s).filter((x) => x.room === old.id);
    check(
      fields.status === "Active" || !booked.length,
      "Move this classroom's upcoming classes first",
      409,
    );
    for (const course of new Set(booked.map((x) => x.course!)))
      seats(fields, enrolledCount(s, course));
    patch(old, fields);
    return;
  }
  if (p.action === "saveDepartment") {
    // A department: its programs, and the head who follows their teachers.
    check(admin, "Access denied", 403);
    const old = p.id ? find(p.id, "department") : undefined;
    check(
      Array.isArray(p.items) && p.items.length >= 1 && p.items.length <= 50,
      "Choose the department's programs",
      400,
    );
    const known = new Set([
      ...programs,
      ...s.rows.filter((r) => r.kind === "category" && !r.parent).map((r) => r.title),
    ]);
    const items = [...new Set((p.items as unknown[]).map(String))];
    check(items.every((x) => known.has(x)), "Choose a category from the list", 400);
    const fields = {
      title: str(p.title, 80, true),
      ref: account(p.ref, "head").id,
      items,
      status: choice(p.status || "Active", ["Active", "Closed"]),
    };
    if (old) patch(old, fields);
    else add("department", fields.title, fields.status, fields);
    return;
  }
  if (p.action === "courseRoom") {
    // One classroom for every upcoming class of a course; a teacher sets it
    // for the classes they teach. Nothing changes unless all of them fit.
    ensureAllowed(s, u, "session");
    const c = find(p.course, "course");
    check(admin || (teacher && active(s, u, c.id)), "Access denied", 403);
    const room = classroom(p.room);
    check(room, "Choose a classroom", 400);
    const classes = upcoming(s).filter(
      (x) => x.course === c.id && (admin || !x.teacher || x.teacher === u.id),
    );
    check(classes.length, "No upcoming classes in this course", 409);
    for (const x of classes) roomConflict(s, { ...x, room: room!.id }, x.id);
    for (const x of classes) patch(x, { room: room!.id });
    for (const e of s.rows.filter(
      (x) => x.kind === "enrollment" && x.course === c.id && x.status === "Active",
    ))
      notify(e.student!, "Classroom · " + c.title, roomLabel(room!));
    return;
  }
  if (p.action === "saveProfile") {
    // Each person keeps their own profile; the name is the account's name.
    // A learner with a file asks the secretariat to correct name and phone.
    const own = s.users.find((x) => x.id === u.id);
    const filed = student && s.rows.some((r) => r.kind === "registration" && r.student === u.id);
    if (filed)
      p = { ...p, name: own?.name || u.name, phone: s.rows.find((r) => r.kind === "profile" && r.ref === u.id)?.phone };
    u.name = str(p.name, 90, true);
    if (own) own.name = u.name;
    const photo = p.photo ? find(String(p.photo), "file") : undefined;
    check(
      !photo ||
        (/^image\//.test(photo.mode || "") && (photo.author === u.id || admin)),
      "Choose one of your own pictures",
      400,
    );
    const described = p.rich ? rich(p.rich, 20000) : null;
    // The short bio may come formatted (bold, font, size); its text is kept
    // too, for lists and search.
    const short = p.summaryRich ? rich(p.summaryRich, 6000) : null;
    check(!short || short.text.length <= 1000, "The short bio is too long", 400);
    const fields = {
      ref: u.id,
      title: str(p.title, 120),
      summary: short ? short.text : str(p.summary, 1000),
      summaryRich: short?.text ? short.html : "",
      rich: described?.html || "",
      phone: str(p.phone, 40),
      country: str(p.country, 80),
      city: str(p.city, 80),
      zone: str(p.zone, 60),
      language: p.language === "en" ? "en" : "ar",
      photo: photo?.id || "",
      // How a teacher wants to be paid; only they and administrators see it.
      method: teacher && p.method ? choice(p.method, payoutMethods) : undefined,
      // The account the money goes to, field by field.
      payTo: teacher && p.payTo
        ? {
            holder: str(p.payTo.holder, 120),
            number: str(p.payTo.number, 80).replace(/[^\w+@.\- ]/g, ""),
            bank: str(p.payTo.bank, 120),
          }
        : undefined,
      details: teacher ? str(p.details, 500) : undefined,
    };
    const old = s.rows.find((r) => r.kind === "profile" && r.ref === u.id);
    if (old) patch(old, fields);
    else add("profile", u.name, "Active", fields);
    return;
  }
  if (p.action === "saveTeam") {
    // The teaching team of a course: co-instructors teach it like the main
    // teacher; the main teacher earns a share of its sales.
    check(admin);
    const c = find(p.course, "course");
    check(
      Array.isArray(p.team) && p.team.length <= 10,
      "Choose up to 10 co-instructors",
      400,
    );
    const team = [...new Set(p.team as unknown[])].map((id) => {
      const t = s.users.find(
        (x) => x.id === id && x.role === "teacher" && x.enabled,
      );
      check(t, "Choose active teachers", 400);
      return t!.id;
    });
    check(
      !team.includes(c.teacher!),
      "The main teacher is already on the team",
      400,
    );
    const share = p.share == null || p.share === "" ? 0 : num(p.share, 100, 0);
    patch(c, { team, share });
    for (const id of team.filter((x) => !(c.team || []).includes(x)))
      notify(id, "You were added to a course · " + c.title);
    return;
  }
  if (p.action === "requestPayout") {
    // A teacher asks to be paid part of their available earnings.
    check(teacher, "Access denied", 403);
    const currency = choice(p.currency || "USD", currencies);
    const left = available(s, u.id, currency);
    const amount = num(p.amount, 1000000, 0.01);
    check(
      amount >= payoutMinimum,
      "The minimum payout is " + payoutMinimum + " " + currency,
      400,
    );
    check(
      amount <= left + 1e-9,
      "The amount is more than your available balance",
      400,
    );
    add("payout", "Payout · " + amount + " " + currency, "Pending", {
      teacher: u.id,
      amount,
      currency,
      body: str(p.body, 500),
    });
    for (const a of s.users.filter((x) => x.role === "admin" && x.enabled))
      notify(a.id, "Payout request · " + u.name, amount + " " + currency);
    return;
  }
  if (p.action === "payoutStatus") {
    const r = find(p.id, "payout");
    const status = choice(p.status, [
      "Approved",
      "Processing",
      "Completed",
      "Rejected",
      "Cancelled",
    ]);
    // Teachers may cancel their own pending request; the rest is for admins.
    check(
      admin ||
        (r.teacher === u.id &&
          status === "Cancelled" &&
          r.status === "Pending"),
      "Access denied",
      403,
    );
    check(
      !["Completed", "Rejected", "Cancelled"].includes(r.status),
      "This request is closed",
      409,
    );
    patch(r, { status, body: p.body != null ? str(p.body, 500) : r.body });
    notify(
      r.teacher!,
      "Payout request · " + status,
      r.amount + " " + r.currency,
    );
    return;
  }
  if (p.action === "saveAffiliate") {
    check(admin);
    const old = p.id ? find(p.id, "affiliate") : undefined;
    const code = str(p.code, 40, true)
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "");
    check(code.length >= 3, "The code needs 3 or more letters or digits", 400);
    check(
      !s.rows.some(
        (r) => r.kind === "affiliate" && r.code === code && r.id !== old?.id,
      ),
      "This code is already used",
      409,
    );
    const course = p.course ? find(p.course, "course").id : undefined;
    const fields = {
      title: str(p.title, 120, true),
      email: p.email ? mail(p.email) : undefined,
      code,
      course,
      rate: num(p.rate ?? 10, 90, 0),
      status: choice(p.status || "Enabled", ["Enabled", "Disabled"]),
      body: str(p.body, 500),
    };
    if (old) patch(old, fields);
    else
      add("affiliate", fields.title, fields.status, {
        ...fields,
        clicks: 0,
        conversions: 0,
      });
    return;
  }
  if (p.action === "commissionStatus") {
    check(admin);
    const r = find(p.id, "commission");
    patch(r, {
      status: choice(p.status, ["Pending", "Approved", "Paid", "Rejected"]),
    });
    return;
  }
  if (p.action === "discuss") {
    // A question or comment in a course, or on one of its lessons.
    const c = find(p.course, "course");
    check(admin || active(s, u, c.id), "Join the course to take part.", 403);
    const lesson = p.lesson ? find(p.lesson, "lesson") : undefined;
    check(
      !lesson || lesson.course === c.id,
      "Choose a lesson of this course",
      400,
    );
    add("discussion", str(p.title, 200, true), "Open", {
      course: c.id,
      ref: lesson?.id,
      body: str(p.body, 5000, true),
      replies: [],
    });
    if (!teacher && c.teacher)
      notify(c.teacher, "New discussion · " + c.title, str(p.title, 200));
    return;
  }
  if (p.action === "reply") {
    const d = find(p.id, "discussion");
    check(
      admin || active(s, u, d.course),
      "Join the course to take part.",
      403,
    );
    const replies = d.replies || [];
    check(
      replies.length < 200,
      "This discussion is full. Start a new one.",
      409,
    );
    patch(d, {
      replies: [
        ...replies,
        {
          id: crypto.randomUUID(),
          author: u.id,
          body: str(p.body, 5000, true),
          at: new Date().toISOString(),
        },
      ],
    });
    // The person who asked hears about replies; staff hear about learners'.
    if (d.author !== u.id) notify(d.author, "New reply · " + d.title);
    const c = find(d.course!, "course");
    if (!admin && !teacher && c.teacher && c.teacher !== d.author)
      notify(c.teacher, "New reply · " + d.title);
    return;
  }
  if (p.action === "resolveDiscussion") {
    const d = find(p.id, "discussion");
    check(
      admin || d.author === u.id || (teacher && active(s, u, d.course)),
      "Access denied",
      403,
    );
    patch(d, { status: choice(p.status, ["Open", "Resolved"]) });
    return;
  }
  if (p.action === "review") {
    // One review per learner and course; editing it sends it back to review.
    const c = find(p.course, "course");
    check(
      u.role === "student" && enrolled(s, c.id, u.id),
      "Only learners enrolled in the course can review it.",
      403,
    );
    const rating = Number(p.rating);
    check(
      Number.isInteger(rating) && rating >= 1 && rating <= 5,
      "Choose 1 to 5 stars",
      400,
    );
    const fields = { rating, body: str(p.body, 2000) };
    const old = s.rows.find(
      (r) => r.kind === "review" && r.course === c.id && r.student === u.id,
    );
    if (old) patch(old, { ...fields, status: "Pending" });
    else
      add("review", c.title, "Pending", {
        ...fields,
        course: c.id,
        student: u.id,
      });
    if (c.teacher) notify(c.teacher, "New review · " + c.title, rating + "/5");
    return;
  }
  if (p.action === "moderateReview") {
    check(admin);
    const r = find(p.id, "review");
    patch(r, { status: choice(p.status, ["Pending", "Approved", "Hidden"]) });
    return;
  }
  if (p.action === "replyReview") {
    const r = find(p.id, "review");
    check(admin || (teacher && active(s, u, r.course)), "Access denied", 403);
    const response = str(p.response, 2000);
    patch(r, {
      response,
      respondedAt: response ? new Date().toISOString() : undefined,
    });
    if (response) notify(r.student!, "Reply to your review · " + r.title);
    return;
  }
  if (p.action === "saveFaq") {
    // Questions and answers for a course, or general ones (administrators).
    const course = p.course ? find(p.course, "course").id : undefined;
    check(
      admin || (teacher && !!course && active(s, u, course)),
      "Access denied",
      403,
    );
    const old = p.id ? find(p.id, "faq") : undefined;
    check(
      !old || admin || (teacher && active(s, u, old.course)),
      "Access denied",
      403,
    );
    const fields = {
      title: str(p.title, 300, true),
      body: str(p.body, 5000, true),
      course,
      category: choice(p.category || "General", faqCategories),
      position:
        p.position == null || p.position === ""
          ? undefined
          : num(p.position, 999, 0),
      status: choice(p.status || "Published", ["Published", "Draft"]),
    };
    if (old) patch(old, fields);
    else add("faq", fields.title, fields.status, fields);
    return;
  }
  if (p.action === "joinCourse") {
    // A learner joins a free published course from the public catalogue.
    // Paid courses are bought through the cart instead.
    check(u.role === "student", "Sign in with a learner account to join.", 403);
    const c = find(p.course, "course");
    check(c.status === "Published", "Course unavailable", 409);
    check(!c.amount, "This course is paid. Add it to your cart.", 409);
    if (enrolled(s, c.id, u.id)) return;
    for (const r of s.rows.filter(
      (x) =>
        x.kind === "session" && x.course === c.id && x.status === "Scheduled",
    ))
      studentConflict(s, r, u.id);
    roomFor(s, c.id, u.id);
    add("enrollment", c.title, "Active", { student: u.id, course: c.id });
    if (c.teacher) notify(c.teacher, "New learner · " + c.title, u.name);
    return;
  }
  if (p.action === "setPlacementOwner") {
    // Placement requests go to one administrator (or to all, when empty).
    check(admin);
    const id = str(p.user, 60);
    if (id) account(id, "admin");
    const row = s.rows.find((r) => r.kind === "setting" && r.title === "Placement owner");
    if (row) patch(row, { ref: id || undefined });
    else add("setting", "Placement owner", "Active", { ref: id || undefined });
    return;
  }
  // One last place per teacher and learner, updated in place.
  const placeAt = (student: string, ref: string, page: number) => {
    const changes = { ref, position: page >= 1 && page <= 604 ? page : undefined };
    const row = s.rows.find(
      (r) => r.kind === "reciteplace" && r.author === u.id && r.student === student,
    );
    if (row) patch(row, changes);
    else add("reciteplace", "Last place", "Active", { student, teacher: u.id, ...changes });
  };
  if (p.action === "recite") {
    // A recitation error on one word of a verse, for one learner.
    check(admin || teacher, "Access denied", 403);
    const learner = account(p.student, "student");
    check(boardTeaches(s, u, learner.id), "Access denied", 403);
    const ref = String(p.ref || "");
    const m = /^(\d{1,3}):(\d{1,3}):(\d{1,3})$/.exec(ref);
    check(m && +m[1] >= 1 && +m[1] <= 114 && +m[2] >= 1 && +m[3] >= 1, "Invalid word", 400);
    const category = choice(p.category, RECITE_ERRORS as unknown as string[]);
    const page = Math.trunc(Number(p.page));
    add("recitation", category, "Recorded", {
      student: learner.id,
      teacher: u.id,
      ref,
      position: page >= 1 && page <= 604 ? page : undefined,
      body: str(p.body, 300),
    });
    // An error on a verse means the learner reached it: that is their place.
    placeAt(learner.id, m![1] + ":" + m![2], page);
    return;
  }
  if (p.action === "boardSend") {
    // The board as a picture, sent to the learners the teacher chose (a
    // group, less anyone left out). Each learner gets their own copy.
    check(admin || teacher, "Access denied", 403);
    const file = find(p.file, "file");
    check(file.author === u.id && /^image\/(png|jpeg)$/.test(file.mode || ""), "Invalid picture", 400);
    check(Array.isArray(p.students) && p.students.length >= 1 && p.students.length <= 300, "Choose at least one learner", 400);
    const ids = [...new Set(p.students.map((x: unknown) => String(x)))] as string[];
    for (const id of ids) check(boardTeaches(s, u, account(id, "student").id), "Access denied", 403);
    const course = p.course ? find(p.course, "course") : undefined;
    if (course) check(admin || course.teacher === u.id || !!course.team?.includes(u.id), "Access denied", 403);
    const title = str(p.title, 120) || "Board";
    const note = str(p.body, 500);
    for (const id of ids)
      add("boardshare", title, "Sent", { student: id, teacher: u.id, file: file.id, course: course?.id, body: note });
    return;
  }
  // ── Announcements: formatted text, a picture or video, to the academy, a
  // group of people (administrators), or one course (its teachers).
  if (p.action === "announce") {
    check(admin || teacher, "Access denied", 403);
    ensureAllowed(s, u, "announcement");
    const audience = choice(p.audience || "course", ["course", "all", "students", "teachers", "parents"]);
    let course: Row | undefined;
    if (audience === "course") {
      course = find(p.course, "course");
      check(admin || active(s, u, course.id), "Access denied", 403);
    } else check(admin, "Only administrators can announce to the whole academy", 403);
    const html = richText.clean(p.body, 30000);
    const video = str(p.video, 300);
    if (video) check(!!embedUrl(video) || /^\/api\/files\/[A-Za-z0-9_-]{1,80}$/.test(video), "Use a YouTube or Vimeo link, or an uploaded video", 400);
    check(html.text.trim().length > 0 || !!video, "Write the announcement", 400);
    const fields = {
      body: html.html,
      course: course?.id,
      audience: audience === "course" ? undefined : audience,
      video: video || undefined,
      pinned: !!p.pinned,
    };
    if (p.id) {
      const r = find(p.id, "announcement");
      check(admin || r.author === u.id, "Access denied", 403);
      patch(r, { title: title(), ...fields });
    } else add("announcement", title(), "Published", fields);
    return;
  }
  if (p.action === "unannounce") {
    const r = find(p.id, "announcement");
    check(admin || r.author === u.id, "Access denied", 403);
    s.rows.splice(s.rows.indexOf(r), 1);
    return;
  }
  // ── The community feed: posts, likes and comments for learners and staff.
  const feedPost = () => {
    const r = find(p.id, "feedpost");
    check(r.status === "Published", "This post was removed", 404);
    return r;
  };
  if (p.action === "feedPost") {
    ensureAllowed(s, u, "feedpost");
    const today = new Date().toISOString().slice(0, 10);
    check(
      admin || s.rows.filter((r) => r.kind === "feedpost" && r.author === u.id && r.created.startsWith(today)).length < 20,
      "You have reached today's limit of posts",
      429,
    );
    // Formatted text (font, size, colour, alignment) from the editor.
    const { html, text: plain } = rich(p.body, 20000);
    check(plain.length <= 3000, "The post is too long", 400);
    const body = plain ? html : "";
    const video = str(p.video, 300);
    if (video) check(!!embedUrl(video), "Use a YouTube or Vimeo link", 400);
    let file: string | undefined;
    if (p.file) {
      const f = find(p.file, "file");
      check(f.author === u.id && /^image\//.test(f.mode || ""), "Invalid picture", 400);
      file = f.id;
    }
    check(plain.length > 0 || !!file || !!video, "Write something to post", 400);
    // Each community is one of the academy's programs; the level is typed.
    const program = choice(p.program, programs);
    const level = str(p.level, 60).trim() || undefined;
    add("feedpost", plain.slice(0, 80) || "Post", "Published", { body, file, video: video || undefined, likes: [], replies: [], mode: body ? "rich" : undefined, program, level });
    // A post by the administration or a teacher is a notice to the staff
    // and to the learners studying in that program.
    if (admin || teacher) {
      const inProgram = new Set(
        s.rows
          .filter((e) => e.kind === "enrollment" && e.status === "Active" && s.rows.some((c) => c.kind === "course" && c.id === e.course && c.program === program))
          .map((e) => e.student),
      );
      for (const x of s.users)
        if (x.enabled && x.id !== u.id && x.role !== "parent" && (x.role !== "student" || inProgram.has(x.id)))
          notify(x.id, "New post in the community", (u.name + " · " + program + (level ? " · " + level : "") + ": " + plain).slice(0, 160));
    }
    return;
  }
  if (p.action === "feedLike") {
    const r = feedPost();
    const likes = r.likes || [];
    patch(r, { likes: likes.includes(u.id) ? likes.filter((x) => x !== u.id) : [...likes, u.id] });
    return;
  }
  if (p.action === "feedComment") {
    ensureAllowed(s, u, "feedpost");
    const r = feedPost();
    const replies = r.replies || [];
    check(replies.length < 300, "This post has too many comments", 409);
    const { html, text: plain } = rich(p.body, 8000);
    check(plain.length > 0, "Write a comment", 400);
    check(plain.length <= 1500, "The comment is too long", 400);
    patch(r, { replies: [...replies, { id: crypto.randomUUID(), author: u.id, body: html, rich: true, at: new Date().toISOString() }] });
    // The post's author and everyone who commented before hear of it.
    const told = new Set([r.author, ...replies.map((x) => x.author)]);
    told.delete(u.id);
    for (const id of told) notify(id, id === r.author ? "New comment on your post" : "New comment on a post you commented on", (u.name + ": " + plain).slice(0, 140));
    return;
  }
  if (p.action === "feedUncomment") {
    const r = feedPost();
    const c = (r.replies || []).find((x) => x.id === p.comment);
    check(c && (admin || c.author === u.id), "Access denied", 403);
    patch(r, { replies: r.replies!.filter((x) => x.id !== p.comment) });
    return;
  }
  if (p.action === "feedRemove") {
    const r = feedPost();
    check(admin || r.author === u.id, "Access denied", 403);
    s.rows.splice(s.rows.indexOf(r), 1);
    return;
  }
  if (p.action === "feedPin") {
    check(admin, "Access denied", 403);
    const r = feedPost();
    patch(r, { pinned: !r.pinned });
    return;
  }
  if (p.action === "unrecite") {
    const r = find(p.id, "recitation");
    check(admin || r.author === u.id, "Access denied", 403);
    s.rows.splice(s.rows.indexOf(r), 1);
    return;
  }
  if (p.action === "recitePlace") {
    // Where the learner stopped, to start the next class there.
    check(admin || teacher, "Access denied", 403);
    const learner = account(p.student, "student");
    check(boardTeaches(s, u, learner.id), "Access denied", 403);
    const ref = String(p.ref || "");
    const m = /^(\d{1,3}):(\d{1,3})$/.exec(ref);
    check(m && +m[1] >= 1 && +m[1] <= 114 && +m[2] >= 1, "Invalid verse", 400);
    placeAt(learner.id, ref, Math.trunc(Number(p.page)));
    return;
  }
  if (p.action === "saveIntegrations") {
    // The route seals new secret keys before this runs; plain keys are refused.
    check(admin);
    const row = s.rows.find((r) => r.kind === "integrations");
    const old = row?.integrations || { public: {}, secrets: {} };
    const pub = p.public || {};
    const id = (k: string, re: RegExp, label: string) => {
      const v = str(pub[k], 200).trim();
      check(!v || re.test(v), label, 400);
      return v;
    };
    const next = {
      public: {
        EMAIL_FROM: id("EMAIL_FROM", /^([^<>"]{1,80}\s)?<?[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>?$/, "Check the sender address"),
        EMAIL_REPLY_TO: id("EMAIL_REPLY_TO", /^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Check the reply address"),
        AI_PROVIDER: id("AI_PROVIDER", /^(claude|gemini|openai)$/, "Choose the AI provider"),
        GA_ID: id("GA_ID", /^G-[A-Z0-9]{4,14}$/, "Check the Google Analytics ID (G-…)"),
        PIXEL_ID: id("PIXEL_ID", /^\d{8,20}$/, "Check the Meta Pixel ID (digits)"),
        ADSENSE_ID: id("ADSENSE_ID", /^ca-pub-\d{10,20}$/, "Check the AdSense ID (ca-pub-…)"),
        PAYPAL_CLIENT_ID: id("PAYPAL_CLIENT_ID", /^[A-Za-z0-9_-]{20,120}$/, "Check the PayPal client ID"),
        PAYPAL_ENV: id("PAYPAL_ENV", /^(sandbox|live)$/, "Choose PayPal's mode"),
      },
      secrets: { ...old.secrets },
    };
    for (const [k, v] of Object.entries((p.sealed || {}) as Record<string, any>)) {
      check(SECRET_KEYS.includes(k), "Unknown key", 400);
      if (v === null) delete next.secrets[k];
      else {
        check(typeof v?.blob === "string" && v.blob.startsWith("v1.") && v.blob.length < 2000, "Keys must be sealed by the server", 400);
        next.secrets[k] = { blob: v.blob, hint: str(v.hint, 4), set: true, at: new Date().toISOString() };
      }
    }
    if (row) patch(row, { integrations: next });
    else add("integrations", "Integrations", "Active", { integrations: next });
    return;
  }
  if (p.action === "saveSiteSettings") {
    check(admin);
    const v = p.settings || {};
    const link = (x: unknown) => {
      const u = str(x, 300).trim();
      if (!u) return "";
      check(/^https:\/\/[^\s"'<>]+$/.test(u), "Use a full https:// link", 400);
      return u;
    };
    const token = (x: unknown) => {
      const t = str(x, 100).trim();
      check(!t || /^[\w-]{10,100}$/.test(t), "Check the verification code", 400);
      return t;
    };
    const settings: SiteSettings = {
      whatsapp: str(v.whatsapp, 20).replace(/[^\d]/g, ""),
      phone: str(v.phone, 30).trim(),
      email: str(v.email, 120).trim(),
      address: str(v.address, 200).trim(),
      arAddress: str(v.arAddress, 200).trim(),
      social: Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, link(v.social?.[n])]).filter(([, u]) => u)),
      google: token(v.google),
      bing: token(v.bing),
      shareImage: str(v.shareImage, 300).trim(),
      sticky: v.sticky !== false,
      footer: choice(v.footer || "standard", ["standard", "simple"]),
      mode: choice(v.mode || "device", ["device", "light", "dark"]),
      maintenance: !!v.maintenance,
      maintenanceText: str(v.maintenanceText, 400),
      arMaintenanceText: str(v.arMaintenanceText, 400),
      css: str(v.css, 20000).replace(/</g, ""),
    };
    check(!settings.whatsapp || settings.whatsapp.length >= 8, "Check the WhatsApp number (with the country code)", 400);
    check(!settings.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email), "Check the email address", 400);
    if (settings.shareImage) safeUrl(settings.shareImage);
    const row = s.rows.find((r) => r.kind === "sitesettings");
    if (row) patch(row, { status: "Published", settings });
    else add("sitesettings", "Website settings", "Published", { settings });
    return;
  }
  if (p.action === "saveBrand") {
    // The website's identity, applied to every page at once.
    check(admin);
    const hex = (v: unknown, name: string) => {
      const x = String(v || "").trim().toLowerCase();
      check(/^#[0-9a-f]{6}$/.test(x), "Choose a colour for " + name, 400);
      return x;
    };
    const b = p.brand || {};
    const brand: Brand = {
      primary: hex(b.primary, "the main colour"),
      secondary: hex(b.secondary, "the second colour"),
      text: hex(b.text, "the text"),
      soft: hex(b.soft, "the soft background"),
      dark: hex(b.dark, "the footer"),
      arFont: choice(b.arFont || "Arial", BRAND_FONTS),
      enFont: choice(b.enFont || "Arial", BRAND_FONTS),
      radius: choice(b.radius || "soft", ["sharp", "soft", "round"]),
    };
    const row = s.rows.find((r) => r.kind === "sitebrand");
    if (p.reset) {
      if (row) patch(row, { status: "Draft" });
      return;
    }
    if (row) patch(row, { status: "Published", brand });
    else add("sitebrand", "Website identity", "Published", { brand });
    return;
  }
  if (p.action === "savePopup") {
    // The website's offer popup: on or off, what it says and when it shows.
    check(admin);
    const q = p.popup || {};
    const when = (v: unknown, label: string) => {
      const t = str(v, 40);
      if (!t) return undefined;
      check(!isNaN(Date.parse(t)), label, 400);
      return new Date(t).toISOString();
    };
    const popup: PromoPopup = {
      titleAr: str(q.titleAr, 120),
      titleEn: str(q.titleEn, 120),
      textAr: str(q.textAr, 600),
      textEn: str(q.textEn, 600),
      image: q.image ? safeUrl(q.image) || undefined : undefined,
      ctaAr: str(q.ctaAr, 40),
      ctaEn: str(q.ctaEn, 40),
      href: safeUrl(q.href) || "",
      code: str(q.code, 40) || undefined,
      start: when(q.start, "Check the start date"),
      until: when(q.until, "Check the end date"),
      size: choice(q.size || "large", ["large", "full"]) as PromoPopup["size"],
      layout: choice(q.layout || "side", ["side", "top", "cover"]) as PromoPopup["layout"],
      tone: choice(q.tone || "copper", ["copper", "dark", "gold", "green"]) as PromoPopup["tone"],
      delay: Math.min(60, Math.max(0, Math.round(Number(q.delay) || 0))),
      often: choice(q.often || "once", ["once", "daily", "visit", "always"]) as PromoPopup["often"],
      pages: choice(q.pages || "all", ["all", "home", "store"]) as PromoPopup["pages"],
      audience: choice(q.audience || "everyone", ["everyone", "visitors", "members"]) as PromoPopup["audience"],
    };
    check(!p.enabled || popup.titleAr || popup.titleEn, "Write the offer's title", 400);
    check(!popup.code || /^[\w-]{2,40}$/.test(popup.code), "Use letters, digits and dashes in the code", 400);
    check(!popup.start || !popup.until || popup.start < popup.until, "The end comes after the start", 400);
    const row = s.rows.find((r) => r.kind === "sitepopup");
    if (row) patch(row, { status: p.enabled ? "Published" : "Draft", popup });
    else add("sitepopup", "Offer popup", p.enabled ? "Published" : "Draft", { popup });
    return;
  }
  if (p.action === "saveSitebar") {
    // The scrolling announcement bar under the website's header.
    check(admin);
    const items = (Array.isArray(p.items) ? p.items : [])
      .slice(0, 12)
      .map((x: any) => ({
        en: str(x?.en, 160),
        ar: str(x?.ar, 160),
        href: safeUrl(x?.href),
      }))
      .filter((x: { en: string; ar: string }) => x.en || x.ar);
    check(!p.enabled || items.length, "Add at least one message", 400);
    const bar = {
      items,
      tone: choice(p.tone || "copper", ["copper", "dark", "gold", "green"]),
      speed: Math.min(120, Math.max(15, Math.round(Number(p.speed) || 40))),
    };
    const row = s.rows.find((r) => r.kind === "sitebar");
    if (row) patch(row, { status: p.enabled ? "Published" : "Draft", bar });
    else add("sitebar", "Announcement bar", p.enabled ? "Published" : "Draft", { bar });
    return;
  }
  if (p.action === "saveCategory") {
    // Course categories: custom main categories, and sub-categories of any
    // main category (stored with the main category's name as `parent`).
    check(admin);
    const name = str(p.title, 120, true);
    const parent = str(p.parent, 120);
    const mains = [
      ...programs,
      ...s.rows
        .filter((r) => r.kind === "category" && !r.parent)
        .map((r) => r.title),
    ];
    check(!parent || mains.includes(parent), "Choose the main category", 400);
    check(
      parent
        ? !s.rows.some(
            (r) =>
              r.kind === "category" && r.parent === parent && r.title === name,
          )
        : !mains.includes(name),
      "This category already exists",
      409,
    );
    add("category", name, "Active", { parent: parent || undefined });
    return;
  }
  if (p.action === "saveBank") {
    check(admin);
    const old = p.id ? find(p.id, "bank") : undefined;
    check(
      !old || p.updated === old.updated,
      "Bank changed. Refresh before editing.",
      409,
    );
    const fields = {
      title: title(),
      body: str(p.body, 2000),
      program: choice(p.program, programs),
      level: str(p.level, 90),
      status: choice(p.status || "Active", ["Active", "Archived"]),
    };
    const bankItems =
      p.items === undefined ? old?.bankItems || [] : cleanItems(p.items);
    if (old) patch(old, { ...fields, bankItems });
    else add("bank", fields.title, fields.status, { ...fields, bankItems });
    return;
  }
  // Payments recorded by the administration: what was paid for (program,
  // level, plan, hours and period), how, and the receipt. Confirming one
  // gives it the next receipt number and opens the learner's class hours.
  const confirmPayment = (r: Row) => {
    const year = new Date().getFullYear();
    const used = s.rows.filter(
      (x) => x.kind === "payment" && x.receipt?.startsWith("UMA-" + year + "-"),
    ).length;
    r.receipt = "UMA-" + year + "-" + String(used + 1).padStart(5, "0");
    r.paidAt ||= new Date().toISOString();
    if (r.hours && r.end) {
      const sub = add("subscription", r.title, "Active", {
        student: r.student,
        hours: r.hours,
        start: r.start,
        end: r.end,
        mode: "Classes",
        program: r.program,
        level: r.level,
        ref: r.id,
        body: "Receipt " + r.receipt,
      });
      r.ref = sub.id;
    }
    notify(r.student!, "Payment confirmed · " + r.receipt, r.title);
  };
  if (p.action === "recordPayment") {
    check(admin);
    const learner = account(p.student, "student");
    const hours = num(p.hours ?? 0, 500);
    const start = p.start ? date(p.start) : new Date().toISOString();
    const months = Math.max(1, Math.min(24, Math.round(Number(p.months) || 1)));
    const end = new Date(Date.parse(start) + months * 30 * 864e5).toISOString();
    const program = p.program ? choice(p.program, programs) : undefined;
    const level = str(p.level, 60);
    const plan = str(p.plan, 60);
    const label = [
      program,
      level,
      plan,
      hours ? hours + " h" : "",
    ].filter(Boolean).join(" · ");
    const r = add("payment", str(p.title, 160) || label || "Payment", "Pending", {
      student: learner.id,
      amount: num(p.amount, 999999, 0.01),
      currency: choice(p.currency || "USD", currencies),
      program,
      level,
      mode: plan,
      hours: hours || undefined,
      start,
      end: hours ? end : undefined,
      method: choice(p.method || "Cash", PAYMENT_METHODS as unknown as string[]),
      reference: str(p.reference, 80),
      paidAt: p.paidAt ? date(p.paidAt) : undefined,
      body: str(p.body, 1000),
    });
    if (p.status === "Confirmed") {
      r.status = "Confirmed";
      confirmPayment(r);
    }
    return;
  }
  if (p.action === "paymentStatus") {
    check(admin);
    const r = find(p.id, "payment");
    const next = choice(p.status, ["Confirmed", "Refunded", "Cancelled"]);
    // A payment confirmed before receipts existed can be given one.
    if (r.status === "Confirmed" && next === "Confirmed" && !r.receipt) {
      confirmPayment(r);
      return;
    }
    check(
      (r.status === "Pending" && ["Confirmed", "Cancelled"].includes(next)) ||
        (r.status === "Confirmed" && next === "Refunded"),
      "This change is not allowed for the payment's status",
      400,
    );
    patch(r, { status: next });
    if (next === "Confirmed") confirmPayment(r);
    if (next === "Refunded") {
      const sub = s.rows.find((x) => x.kind === "subscription" && x.id === r.ref);
      if (sub && sub.status === "Active") patch(sub, { status: "Cancelled" });
    }
    return;
  }
  // Teacher pay: the hourly rate, then a statement per month that the
  // administrator prepares from the classes given, approves and sends.
  if (p.action === "payRate") {
    check(admin);
    const t = account(p.teacher, "teacher");
    const amount = num(p.amount, 100000);
    const old = s.rows.find((r) => r.kind === "payrate" && r.ref === t.id);
    if (old) patch(old, { amount });
    else add("payrate", t.name, "Active", { ref: t.id, amount });
    return;
  }
  if (p.action === "payPrepare") {
    check(admin);
    const t = account(p.teacher, "teacher");
    const month = str(p.month, 7, true);
    byHour(t.id, month);
    const { classes, rate } = payDraft(s, u, t.id, month);
    check(cairoMonth(Date.now()) >= month, "Choose a month that has started", 400);
    const chosen = new Set(
      Array.isArray(p.classes) ? p.classes.map((x: unknown) => String(x)) : [],
    );
    const counted = classes.filter((c) => chosen.has(c.id));
    check(counted.length, "Choose at least one class", 400);
    check(rate > 0, "Set the hourly rate first", 400);
    const minutes = counted.reduce((n, c) => n + c.minutes, 0);
    const hours = Math.round((minutes / 60) * 100) / 100;
    const props = {
      teacher: t.id,
      month,
      classes: counted,
      hours,
      rate,
      amount: Math.round(hours * rate * 100) / 100,
      body: str(p.body, 1000),
    };
    const old = s.rows.find(
      (r) => r.kind === "payslip" && r.teacher === t.id && r.month === month,
    );
    check(!old || ["Draft", "Submitted"].includes(old.status), "This month's statement was already approved", 400);
    if (old) patch(old, props);
    else add("payslip", t.name + " · " + month, "Draft", props);
    return;
  }
  // A teacher sends the month's invoice: every class they gave that month,
  // at their hourly rate. It reaches the administrators to approve and pay.
  if (p.action === "payInvoice") {
    check(teacher, "Access denied", 403);
    const month = str(p.month, 7, true);
    check(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), "Choose a month", 400);
    check(cairoMonth(Date.now()) >= month, "Choose a month that has started", 400);
    byHour(u.id, month);
    const classes = teacherClasses(s, u.id, month);
    check(classes.length, "No classes in this month", 400);
    const rate = payRate(s, u.id);
    check(rate > 0, "Your hourly rate is not set yet; ask the administration", 400);
    const minutes = classes.reduce((n, c) => n + c.minutes, 0);
    const hours = Math.round((minutes / 60) * 100) / 100;
    const old = s.rows.find((r) => r.kind === "payslip" && r.teacher === u.id && r.month === month);
    check(!old || ["Draft", "Submitted"].includes(old.status), "This month's statement was already approved", 400);
    const props = { teacher: u.id, month, classes, hours, rate, amount: Math.round(hours * rate * 100) / 100, body: str(p.body, 1000), submitted: true };
    if (old) patch(old, { ...props, status: "Submitted" });
    else add("payslip", u.name + " · " + month, "Submitted", props);
    for (const a of s.users.filter((x) => x.role === "admin" && x.enabled))
      notify(a.id, "Teacher invoice · " + u.name, month + " · " + hours + " h · " + props.amount + " " + PAY_CURRENCY);
    return;
  }
  // The administration pays an approved statement.
  if (p.action === "payPaid") {
    check(admin);
    const r = find(p.id, "payslip");
    check(!r.contract, "This teacher is paid by contract, from the payroll page", 409);
    check(r.status === "Approved", "Approve the statement first", 400);
    patch(r, { status: "Paid", paidAt: new Date().toISOString(), response: str(p.note, 300) });
    notify(r.teacher!, "Pay statement · Paid", r.month + " · " + r.amount + " " + PAY_CURRENCY + (p.note ? " · " + str(p.note, 300) : ""));
    return;
  }
  if (p.action === "payApprove" || p.action === "payDiscard") {
    check(admin);
    const r = find(p.id, "payslip");
    check(!r.contract, "This teacher is paid by contract, from the payroll page", 409);
    check(["Draft", "Submitted"].includes(r.status), "This statement was already approved", 400);
    if (p.action === "payDiscard") {
      s.rows.splice(s.rows.indexOf(r), 1);
      return;
    }
    patch(r, { status: "Approved", respondedAt: new Date().toISOString() });
    notify(
      r.teacher!,
      "Pay statement · " + r.month,
      r.hours + " h · " + r.amount + " " + PAY_CURRENCY,
    );
    return;
  }
  if (p.action === "rename") {
    check(admin);
    const target = s.users.find((x) => x.id === p.id);
    check(target, "Profile not found", 404);
    target.name = str(p.name, 90, true);
    return;
  }
  if (p.action === "permissions") {
    check(admin);
    const role = choice(p.role, [
      "teacher",
      "student",
    ]) as keyof typeof controls;
    const old = s.rows.find((r) => r.kind === "permissions" && r.ref === role);
    check(
      (old?.id || "") === (p.base || ""),
      "Permissions changed. Refresh to review them.",
      409,
    );
    const keys = Object.keys(controls[role]);
    check(
      Array.isArray(p.blocked) && p.blocked.length <= keys.length,
      "Invalid permissions",
      400,
    );
    const blocked = keys.filter((key) => p.blocked.includes(key));
    check(blocked.length === p.blocked.length, "Check permissions", 400);
    if (old) patch(old, { kind: "prior-permissions", status: "Previous" });
    add("permissions", role + " permissions", "Current", {
      ref: role,
      blocked,
    });
    return;
  }
  if (p.action === "create") ensureAllowed(s, u, p.kind);
  if (p.action === "reschedule") ensureAllowed(s, u, "session");
  if (p.action === "grade") ensureAllowed(s, u, "grade");
  // A teacher's evaluation of a learner (score and comment): its author or
  // the course's teacher may correct it, and administrators.
  if (p.action === "editEvaluation") {
    const r = find(p.id, "evaluation");
    check(
      admin || (teacher && (r.author === u.id || active(s, u, r.course))),
      "Access denied",
      403,
    );
    patch(r, {
      score: num(p.score, 100),
      body: body(),
      ...(p.title ? { title: title() } : {}),
    });
    return;
  }
  if (p.action === "edit") {
    const r = find(p.id);
    ensureAllowed(s, u, r.kind);
    const learning = [
      "lesson",
      "assignment",
      "quiz",
      "resource",
      "announcement",
    ];
    check(
      (admin && ["course", "book"].includes(r.kind)) ||
        ((learning.includes(r.kind) || r.kind === "session") &&
          (admin || (teacher && active(s, u, r.course)))),
    );
    patch(r, {
      title: title(),
      body: str(p.body, 8000, learning.includes(r.kind)),
    });
    return;
  }
  if (p.action === "toggle") {
    check(admin && p.id !== u.id);
    let x = s.users.find((x) => x.id === p.id);
    check(x);
    x.enabled = !x.enabled;
    x.epoch++;
    return;
  }
  if (p.action === "read") {
    let r = find(p.id);
    check(["notice", "message"].includes(r.kind) && r.ref === u.id);
    patch(r, { status: "Read" });
    return;
  }
  if (p.action === "grade") {
    let r = find(p.id, "submission");
    check(
      admin ||
        (teacher && active(s, u, r.course) && enrolled(s, r.course, r.student)),
    );
    patch(r, {
      status: "Graded",
      score: num(p.score, 100),
      level: str(p.level, 2000),
    });
    notify(r.student!, "Feedback · " + r.title, r.score + "/100");
    return;
  }
  if (p.action === "status") {
    check(admin);
    let r = find(p.id);
    const choices: Record<string, string[]> = {
      placement: ["New", "Contacted", "Assessed", "Closed"],
      booking: ["New", "Contacted", "Confirmed", "Closed"],
      contact: ["New", "Replied", "Closed"],
      course: ["Published", "Draft", "Archived"],
      quiz: ["Published", "Draft"],
      book: ["Published", "Coming soon", "Draft", "Archived"],
      enrollment: ["Active", "Withdrawn"],
      guardian: ["Active", "Removed"],
      session: ["Scheduled", "Completed", "Cancelled"],
      subscription: ["Active", "Cancelled"],
      ticket: ["New", "In progress", "Resolved"],
      order: ["Approved", "Rejected", "Revoked"],
    };
    check(r.mode !== "Schedule request");
    const status = choice(p.status, choices[r.kind] || []);
    if (["placement", "booking", "ticket"].includes(r.kind))
      r.level = str(p.level, 1200);
    if (r.kind === "session" && status !== "Cancelled") conflicts(s, r, r.id);
    if (r.kind === "enrollment" && status === "Active") {
      check(
        !s.rows.some(
          (x) =>
            x.id !== r.id &&
            x.kind === "enrollment" &&
            x.course === r.course &&
            x.student === r.student &&
            x.status === "Active",
        ),
        "Already enrolled",
        409,
      );
      for (let event of s.rows.filter(
        (x) =>
          x.kind === "session" &&
          x.course === r.course &&
          x.status === "Scheduled",
      ))
        studentConflict(s, event, r.student!);
      roomFor(s, r.course!, r.student!);
    }
    if (r.kind === "guardian" && status === "Active")
      check(
        !s.rows.some(
          (x) =>
            x.id !== r.id &&
            x.kind === "guardian" &&
            x.ref === r.ref &&
            x.student === r.student &&
            x.status === "Active",
        ),
        "Already linked",
        409,
      );
    if (r.student && r.kind !== "guardian" && status !== r.status)
      notify(
        r.student,
        r.title + " · " + status,
        r.kind === "ticket" ? r.level : "",
      );
    if (r.kind === "order" && status === "Approved") {
      fulfil(s, r, "Manual approval");
      return;
    }
    patch(r, { status });
    return;
  }
  if (p.action === "requestTime") {
    ensureAllowed(s, u, student ? "ticket" : "session");
    const r = find(p.id, "session"),
      start = date(p.start);
    check(
      !admin &&
        active(s, u, r.course) &&
        r.status === "Scheduled" &&
        Date.parse(r.start!) > Date.now(),
    );
    check(
      Date.parse(start) > Date.now() && start !== r.start,
      "Choose a different future start",
      400,
    );
    check(
      !s.rows.some(
        (x) =>
          x.kind === "ticket" &&
          x.ref === r.id &&
          x.author === u.id &&
          x.status === "New",
      ),
      "Already requested",
      409,
    );
    const end = new Date(
      Date.parse(start) + Date.parse(r.end!) - Date.parse(r.start!),
    ).toISOString();
    conflicts(s, { ...r, start, end }, r.id);
    add("ticket", "Move · " + r.title, "New", {
      mode: "Schedule request",
      ref: r.id,
      student: student ? u.id : undefined,
      teacher: teacher ? u.id : undefined,
      start,
      end,
      period: r.start,
      body: str(p.body, 500, true),
    });
    return;
  }
  if (p.action === "reviewTime") {
    check(admin);
    const x = find(p.id, "ticket");
    check(x.mode === "Schedule request" && x.status === "New");
    const approved = p.approve === true;
    if (approved) {
      const r = find(x.ref!, "session");
      check(
        r.status === "Scheduled" &&
          r.start === x.period &&
          Date.parse(x.start!) > Date.now() &&
          Date.parse(r.start!) > Date.now() &&
          active(s, account(x.author), r.course) &&
          Date.parse(r.end!) - Date.parse(r.start!) ===
            Date.parse(x.end!) - Date.parse(x.start!),
        "Schedule changed. Decline and request again.",
        409,
      );
      operate(s, u, {
        action: "reschedule",
        id: r.id,
        start: x.start,
        end: x.end,
      });
      notify(r.teacher!, "New time · " + r.title, x.start!);
    }
    patch(x, { status: approved ? "Approved" : "Declined" });
    notify(x.author, x.status + " · " + x.title, x.start!);
    return;
  }
  if (p.action === "reschedule") {
    let r = find(p.id, "session");
    check(admin || (teacher && active(s, u, r.course)));
    let next = {
      ...r,
      status: "Scheduled",
      start: date(p.start),
      end: date(p.end),
      room: p.room ? classroom(p.room)!.id : r.room,
    };
    withinArchiveWindow(next.start);
    conflicts(s, next, r.id);
    patch(r, next);
    for (const e of s.rows.filter(
      (x) =>
        x.kind === "enrollment" &&
        x.status === "Active" &&
        x.course === r.course,
    ))
      notify(
        e.student!,
        "Rescheduled · " + r.title,
        [next.start!, r.room && roomLabel(find(r.room, "room"))].filter(Boolean).join(" · "),
      );
    return;
  }
  check(p.action === "create", "Unknown action", 400);
  const k = str(p.kind, 35, true);
  if (k === "message") {
    let recipient = account(p.ref);
    check(
      view(s, u).users.some((a) => a.id === recipient.id) &&
        recipient.id !== u.id,
    );
    add(k, title(), "Unread", {
      body: str(p.body, 5000, true),
      ref: recipient.id,
    });
    return;
  }
  if (k === "guardian") {
    check(admin);
    const parent = account(p.ref, "parent"),
      child = account(p.student, "student");
    check(
      !s.rows.some(
        (x) =>
          x.kind === "guardian" &&
          x.ref === parent.id &&
          x.student === child.id &&
          x.status === "Active",
      ),
      "Already linked",
      409,
    );
    add(k, child.name, "Active", { ref: parent.id, student: child.id });
    return;
  }
  if (["ticket", "note", "goal"].includes(k)) {
    check(student);
    add(k, title(), "New", { student: u.id, body: body() });
    return;
  }
  if (k === "order") {
    check(student);
    let b = find(p.ref, "book");
    check(
      b.status === "Published" &&
        !entitled(s, u.id, b) &&
        !s.rows.some(
          (x) =>
            x.kind === "order" &&
            x.student === u.id &&
            x.ref === b.id &&
            x.status === "Pending",
        ),
      "Order already exists or unavailable",
      409,
    );
    add(k, b.title, "Pending", { student: u.id, ref: b.id, amount: b.amount });
    return;
  }
  if (k === "submission") {
    check(student);
    let a = find(p.ref);
    check(
      ["assignment", "quiz"].includes(a.kind) &&
        a.status === "Published" &&
        active(s, u, a.course),
    );
    check(!a.end || Date.parse(a.end) > Date.now(), "Due date passed", 409);
    const scheduled = s.rows.find((x) => x.kind === "lesson" && x.id === a.ref);
    check(
      !scheduled || !opening(s, scheduled, u.id),
      "This lesson is not open yet",
      409,
    );
    if (a.kind === "quiz") {
      const { left, limit } = attemptsLeft(s, a, u.id);
      check(
        left > 0,
        limit === 1 ? "Already submitted" : "No attempts left",
        409,
      );
    } else
      check(
        !s.rows.some(
          (x) => x.kind === k && x.ref === a.id && x.student === u.id,
        ),
        "Already submitted",
        409,
      );
    check(!hiddenUnit(s, a), "Access denied", 403);
    check(!a.start || Date.parse(a.start) <= Date.now(), "Not open yet", 409);
    if (a.kind === "quiz" && a.questions?.length) {
      if (a.minutes) {
        const started = s.rows.find(
          (x) =>
            x.kind === "attempt" &&
            x.ref === a.id &&
            x.student === u.id &&
            x.status !== "Finished",
        );
        check(started, "Start the quiz first", 409);
        check(
          Date.now() <= Date.parse(started.start!) + (a.minutes + 2) * 60000,
          "Time limit passed",
          409,
        );
        patch(started, { status: "Finished" });
      }
      const keyRow = s.rows.find(
        (r) => r.kind === "quiz-key" && r.ref === a.id,
      );
      const result = gradeAnswers(
        a.questions,
        (keyRow?.key ?? keyRow?.correct) as KeyEntry[],
        p.answers,
        { ignoreMarks: !a.exact, reveal: !!a.reveal },
      );
      const verdict =
        a.pass == null || result.manual
          ? ""
          : result.score >= a.pass
            ? " · Passed"
            : " · Not passed";
      const level = result.manual
        ? "Auto-graded " +
          result.earned +
          " of " +
          result.automatic +
          " points · written answers need review"
        : result.correctCount +
          " of " +
          a.questions.length +
          " correct · " +
          result.earned +
          "/" +
          result.total +
          " points" +
          verdict;
      // Violations recorded during this attempt flag it for review.
      const open = s.rows
        .filter(
          (x) => x.kind === "attempt" && x.ref === a.id && x.student === u.id,
        )
        .sort((x, y) => y.created.localeCompare(x.created))[0];
      if (open && open.status !== "Finished")
        patch(open, { status: "Finished" });
      const flagged = s.rows.some(
        (x) =>
          x.kind === "violation" &&
          x.ref === a.id &&
          x.student === u.id &&
          !x.archived &&
          (!open || x.created >= open.created),
      );
      add(k, a.title, result.manual ? "Submitted" : "Graded", {
        ref: a.id,
        course: a.course,
        body: result.body,
        student: u.id,
        score: result.manual ? undefined : result.score,
        level,
        answers: p.answers,
        marks: result.marks,
        earned: result.earned,
        points: result.total,
        flagged: flagged || undefined,
      });
      if (!result.manual)
        notify(
          u.id,
          "Quiz result · " + a.title,
          result.score + "/100" + verdict,
        );
      notify(
        find(a.course!, "course").teacher!,
        (result.manual ? "Quiz needs grading · " : "Quiz completed · ") +
          a.title,
      );
      certify(a.course, u.id);
      return;
    }
    add(k, a.title, "Submitted", {
      ref: a.id,
      course: a.course,
      body: str(p.body, 8000, true),
      student: u.id,
    });
    notify(find(a.course!, "course").teacher!, "Submission · " + a.title);
    certify(a.course, u.id);
    return;
  }
  if (k === "course") {
    check(admin);
    add(k, title(), "Published", {
      body: body(),
      program: choice(p.program, programs),
      teacher: account(p.teacher, "teacher").id,
    });
    return;
  }
  if (k === "book") {
    check(admin);
    let file = media(),
      link = url();
    check(!!file || !!link, "Upload a PDF or provide an interactive link", 400);
    if (file) check(find(file).mode === "application/pdf", "Upload a PDF", 400);
    add(k, title(), "Published", {
      body: body(),
      file,
      url: link,
      amount: num(p.amount, 99999),
      mode: choice(p.mode, ["Purchase", "Included"]),
    });
    return;
  }
  if (["payment", "subscription", "certificate"].includes(k)) {
    check(admin);
    let student = account(p.student, "student").id;
    let extra =
      k === "subscription"
        ? {
            end: date(p.end),
            hours: num(p.hours, 10000),
            mode: choice(p.mode, ["Classes", "Library"]),
          }
        : k === "payment"
          ? { amount: num(p.amount, 999999, 0.01) }
          : {};
    add(
      k,
      title(),
      k === "payment" ? "Pending" : k === "subscription" ? "Active" : "Issued",
      { student, body: body(), ...extra },
    );
    notify(student, title());
    return;
  }
  const c = find(p.course, "course"),
    course = c.id;
  check(admin || (teacher && active(s, u, course)));
  check(
    c.status === "Published" ||
      (admin && ["quiz", "assignment"].includes(k) && !!p.lesson),
    "Course unavailable",
    409,
  );
  if (k === "enrollment") {
    check(admin);
    let id = account(p.student, "student").id;
    check(!enrolled(s, course, id), "Already enrolled", 409);
    for (let r of s.rows.filter(
      (x) =>
        x.kind === "session" && x.course === course && x.status === "Scheduled",
    ))
      studentConflict(s, r, id);
    roomFor(s, course, id);
    add(k, c.title, "Active", { student: id, course });
    notify(id, "Enrolled · " + c.title);
    return;
  }
  if (k === "session") {
    const repeats = p.repeats ?? [];
    check(
      Array.isArray(repeats) && repeats.length <= 11,
      "Choose up to twelve weeks",
      400,
    );
    const slots = [{ start: p.start, end: p.end }, ...repeats],
      series = slots.length > 1 ? crypto.randomUUID() : undefined;
    const room = classroom(p.room);
    const plan: Row[] = [];
    for (const slot of slots) {
      const start = date(slot?.start),
        end = date(slot?.end);
      withinArchiveWindow(start);
      const last = plan.at(-1);
      if (last) {
        const hours = (Date.parse(start) - Date.parse(last.start!)) / 3600000;
        check(hours >= 166 && hours <= 170, "Use weekly intervals", 400);
      }
      const r = record(k, title(), "Scheduled", u.id, {
        course,
        teacher: c.teacher,
        start,
        end,
        room: room?.id,
        body: body(),
        mode: p.mode
          ? choice(p.mode, ["Group", "Individual", "Trial"])
          : undefined,
        series,
      });
      conflicts(s, r);
      check(!plan.some((x) => overlap(x, r)), "The new sessions overlap", 409);
      plan.push(r);
    }
    s.rows.unshift(...plan);
    for (const e of s.rows.filter(
      (r) =>
        r.kind === "enrollment" && r.course === course && r.status === "Active",
    )) {
      notify(
        e.student!,
        "New class · " + title(),
        slots.length +
          " session" +
          (slots.length === 1 ? "" : "s") +
          " · " +
          c.title +
          (room ? " · " + roomLabel(room) : ""),
      );
    }
    return;
  }
  if (k === "attendance" || k === "evaluation") {
    let id = account(p.student, "student").id;
    check(enrolled(s, course, id));
    if (k === "evaluation") {
      add(k, title(), "Reviewed", {
        course,
        student: id,
        score: num(p.score, 100),
        body: body(),
      });
      notify(id, "Evaluation · " + title());
      return;
    }
    let a = find(p.ref, "session");
    check(a.course === course && a.status !== "Cancelled");
    let props = {
      student: id,
      course,
      ref: a.id,
      body: body(),
      status: choice(p.status, ATTENDANCE),
    };
    let old = s.rows.find(
      (x) => x.kind === k && x.student === id && x.ref === a.id,
    );
    if (old) patch(old, props);
    else add(k, a.title, props.status, props);
    return;
  }
  if (k === "quiz" && p.questions !== undefined) {
    const { questions, key } = prepareQuestions(p.questions);
    const lesson = p.lesson ? find(p.lesson, "lesson") : undefined;
    check(
      !lesson || lesson.course === course,
      "Choose a lesson from this course",
      400,
    );
    const quiz = add("quiz", title(), "Published", {
      course,
      body: str(p.body, 8000, true),
      questions,
      ref: lesson?.id,
      bank:
        typeof p.bank === "string" &&
        s.rows.some((x) => x.kind === "bank" && x.id === p.bank)
          ? p.bank
          : undefined,
      ...quizSettings(p),
    });
    // Keep keys in an independent record outside student RLS and API views.
    add("quiz-key", quiz.title, "Private", {
      ref: quiz.id,
      course,
      key,
      correct: legacyKey(questions, key),
    });
    return;
  }
  if (
    ["lesson", "assignment", "quiz", "resource", "announcement"].includes(k)
  ) {
    // An assignment can belong to an assignment lesson, with its top mark.
    const lesson =
      k === "assignment" && p.lesson ? find(p.lesson, "lesson") : undefined;
    check(
      !lesson || lesson.course === course,
      "Choose a lesson from this course",
      400,
    );
    add(k, title(), "Published", {
      course,
      body: str(p.body, 8000, true),
      url: url(),
      file: media(),
      end: p.end ? date(p.end) : undefined,
      ...(lesson
        ? { ref: lesson.id, score: num(p.score ?? 100, 1000, 1) }
        : {}),
    });
    return;
  }
  throw new Failure("Unsupported operation");
}
export const lessonModes = [
  "Text",
  "Article",
  "Video",
  "Audio",
  "PDF",
  "Presentation",
  "File",
  "Link",
  "Interactive",
  "In class",
  "HTML",
  "Quiz",
  "Assignment",
];
function quizSettings(p: any): Partial<Row> {
  const minutes =
    p.minutes == null || p.minutes === "" ? 0 : num(p.minutes, 600);
  const pass = p.pass == null || p.pass === "" ? undefined : num(p.pass, 100);
  return {
    mode: p.mode ? choice(p.mode, examModes) : "Quiz",
    minutes,
    pass,
    // Correct answers show immediately, after the due date, or never.
    reveal: p.showAnswers ? p.showAnswers === "immediately" : p.reveal === true,
    showAnswers: p.showAnswers
      ? choice(p.showAnswers, ["immediately", "after", "never"])
      : p.reveal === true
        ? "immediately"
        : "never",
    shuffle: p.shuffle === true,
    shuffleOptions:
      p.shuffleOptions == null ? p.shuffle === true : p.shuffleOptions === true,
    showScore: p.showScore !== false,
    backNav: p.backNav !== false,
    onePerPage: p.onePerPage === true,
    maxAttempts:
      p.maxAttempts == null || p.maxAttempts === ""
        ? 1
        : num(p.maxAttempts, 50, 0),
    exact: p.exact === true,
    start: p.start ? date(p.start) : undefined,
    end: p.end ? date(p.end) : undefined,
  };
}
// How many attempts a learner has used on a quiz, and whether one is open.
function attemptsLeft(s: State, quiz: Row, student: string) {
  const used = s.rows.filter(
    (x) =>
      x.kind === "submission" && x.ref === quiz.id && x.student === student,
  ).length;
  const limit = quiz.maxAttempts ?? 1;
  return { used, left: limit === 0 ? Infinity : limit - used, limit };
}
// Older quizzes and imports read `correct`; keep it filled when every question is single choice.
function legacyKey(questions: Question[], key: KeyEntry[]) {
  return questions.every((q) => (q.type ?? "single") === "single")
    ? (key as number[])
    : undefined;
}
// Hand a course to another teacher, with its future lessons, refusing overlaps.
function moveSessions(s: State, c: Row, teacher: string) {
  const now = new Date().toISOString();
  for (const r of s.rows) {
    if (
      r.kind !== "session" ||
      r.course !== c.id ||
      r.status !== "Scheduled" ||
      r.start! < now
    )
      continue;
    const moved = { ...r, teacher };
    conflicts(s, moved, r.id);
    r.teacher = teacher;
  }
}
export function overlap(a: Row, b: Row) {
  return a.start! < b.end! && a.end! > b.start!;
}
function studentConflict(s: State, event: Row, id: string) {
  check(
    !s.rows.some(
      (x) =>
        x.id !== event.id &&
        x.kind === "session" &&
        x.status !== "Cancelled" &&
        overlap(event, x) &&
        enrolled(s, x.course, id),
    ),
    "Student already has a session at this time",
    409,
  );
}
export function conflicts(s: State, event: Row, except?: string) {
  check(event.end! > event.start!, "End must follow start", 400);
  check(
    !s.rows.some(
      (x) =>
        x.id !== except &&
        x.kind === "session" &&
        x.status !== "Cancelled" &&
        x.teacher === event.teacher &&
        overlap(event, x),
    ),
    "Teacher already has a session at this time",
    409,
  );
  roomConflict(s, event, except);
  for (let r of s.rows.filter(
    (x) =>
      x.kind === "enrollment" &&
      x.status === "Active" &&
      x.course === event.course,
  ))
    studentConflict(s, event, r.student!);
}
// A classroom holds one class at a time, and no more learners than its seats.
function roomConflict(s: State, event: Row, except?: string) {
  if (!event.room) return;
  check(
    !s.rows.some(
      (x) =>
        x.id !== except &&
        x.kind === "session" &&
        x.status !== "Cancelled" &&
        x.room === event.room &&
        overlap(event, x),
    ),
    "This classroom already has a class at this time",
    409,
  );
  seats(
    s.rows.find((x) => x.kind === "room" && x.id === event.room),
    enrolledCount(s, event.course!),
  );
}
function seats(room: { capacity?: number } | undefined, learners: number) {
  check(
    !room?.capacity || learners <= room.capacity,
    "The classroom has fewer seats than the course's learners",
    409,
  );
}
const enrolledCount = (s: State, course: string) =>
  new Set(
    s.rows
      .filter((x) => x.kind === "enrollment" && x.course === course && x.status === "Active")
      .map((x) => x.student),
  ).size;
const upcoming = (s: State) => {
  const now = Date.now();
  return s.rows.filter(
    (x) =>
      x.kind === "session" &&
      x.status === "Scheduled" &&
      Date.parse(x.end || x.start!) > now,
  );
};
// One more learner must find a seat in each classroom the course still uses.
function roomFor(s: State, course: string, student: string) {
  if (enrolled(s, course, student)) return;
  const used = new Set(upcoming(s).filter((x) => x.course === course).map((x) => x.room));
  for (const room of s.rows)
    if (room.kind === "room" && used.has(room.id)) seats(room, enrolledCount(s, course) + 1);
}
// A classroom's title is its number, as written on its door.
export const roomLabel = (r: Pick<Row, "title" | "branch">) =>
  r.title + (r.branch ? " · " + r.branch : "");
// Registers a learner in one step: checks everything on a copy first, so a
// refused registration never leaves an account behind.
export type Registration = {
  student: { name: string; email: string; password: string; phone: string };
  parent?: { id?: string; name: string; email: string; password: string; phone: string };
  course?: string;
  about: { program: string; born?: string; country: string };
  // The inquiry it came from.
  lead?: string;
};
export function readRegistration(s: State, u: User, p: any): Registration {
  check(u?.enabled && (u.role === "admin" || u.role === "secretary"), "Access denied", 403);
  const person = (x: any) => {
    const out = {
      name: str(x?.name, 90, true),
      email: mail(x?.email),
      password: str(x?.password, 128, true),
      phone: str(x?.phone, 40),
    };
    check(out.password.length >= 12, "At least 12 characters required", 400);
    check(!s.users.some((y) => y.email === out.email), "Email already registered", 409);
    return out;
  };
  const student = person(p.student);
  let parent: Registration["parent"];
  if (p.parent?.id) {
    const x = s.users.find((y) => y.id === p.parent.id && y.role === "parent" && y.enabled);
    check(x, "Account unavailable", 400);
    parent = { id: x.id, name: x.name, email: x.email, password: "", phone: "" };
  } else if (p.parent) {
    parent = person(p.parent);
    check(parent.email !== student.email, "The learner and the parent need different emails", 400);
  }
  const about = { program: choice(p.program, programs), born: bornOn(p.born), country: str(p.country, 80) };
  const course = p.course ? String(p.course) : undefined;
  if (course) {
    // The secretariat places a learner after the level is approved.
    check(u.role === "admin", "The head of department approves the level first", 409);
    // The group must have a seat; a new learner has no other classes.
    const c = s.rows.find((r) => r.kind === "course" && r.id === course);
    check(c?.status === "Published", "Course unavailable", 409);
    roomFor(s, course, "new");
  }
  return { student, parent, course, about, lead: p.lead ? String(p.lead) : undefined };
}
export function finishRegistration(
  s: State,
  u: User,
  r: Registration,
  ids: { student: string; parent?: string },
) {
  const phone = (id: string, x: { name: string; phone: string }) => {
    if (x.phone)
      s.rows.unshift(record("profile", "", "Active", id, { ref: id, phone: x.phone }));
  };
  phone(ids.student, r.student);
  if (r.parent && !r.parent.id && ids.parent) phone(ids.parent, r.parent);
  if (ids.parent)
    operate(s, u, { action: "create", kind: "guardian", ref: ids.parent, student: ids.student });
  if (r.course)
    operate(s, u, { action: "create", kind: "enrollment", course: r.course, student: ids.student });
  s.rows.unshift(
    record("registration", r.student.name, "Registered", u.id, {
      student: ids.student,
      ref: ids.parent,
      course: r.course,
      ...r.about,
    }),
  );
  closeLead(s, r.lead, ids.student);
}

// The website's identity. Fonts are ones every device already has, so pages
// load nothing extra.
export type Brand = {
  primary: string;
  secondary: string;
  text: string;
  soft: string;
  dark: string;
  arFont: string;
  enFont: string;
  radius: string;
};
export const BRAND_FONTS = ["Arial", "Tahoma", "Segoe UI", "Verdana", "Trebuchet MS", "Georgia", "Times New Roman"];
// The approved identity (the design's own colours).
export const BRAND_DEFAULT: Brand = {
  primary: "#104d3a",
  secondary: "#135b44",
  text: "#303245",
  soft: "#edf2de",
  dark: "#373846",
  arFont: "Arial",
  enFont: "Arial",
  radius: "soft",
};

export const SOCIAL_NETWORKS = ["facebook", "instagram", "youtube", "x", "tiktok", "linkedin", "telegram"];
export type SiteSettings = {
  whatsapp: string;
  phone: string;
  email: string;
  address: string;
  arAddress: string;
  social: Record<string, string>;
  google: string;
  bing: string;
  shareImage: string;
  sticky: boolean;
  footer: string;
  mode: string;
  maintenance: boolean;
  maintenanceText: string;
  arMaintenanceText: string;
  css: string;
};
export function siteSettings(s: State): SiteSettings | undefined {
  return s.rows.find((r) => r.kind === "sitesettings" && r.status === "Published")?.settings;
}

export const SECRET_KEYS = ["RESEND_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY", "XPAY_SECRET_KEY", "XPAY_WEBHOOK_SECRET", "PAYPAL_CLIENT_SECRET", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"];

// The Integrations record as the browser sees it: whether each key is set and
// its last four characters, never the sealed key itself.
export function withoutSealed(r: Row): Row {
  if (r.kind !== "integrations" || !r.integrations) return r;
  return {
    ...r,
    integrations: {
      public: r.integrations.public,
      secrets: Object.fromEntries(
        Object.entries(r.integrations.secrets || {}).map(([k, v]) => [k, { hint: v.hint, set: !!v.set, at: v.at }]),
      ),
    },
  };
}
