"use client";
import { Fragment, useContext, useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  PanelLeft,
  ShoppingCart,
  Search,
  Globe,
  Bell,
  LogOut,
  LifeBuoy,
  UserRound,
  Users,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Wallet,
  BarChart3,
  PanelsTopLeft,
  BookMarked,
  Mail,
  GraduationCap,
  Settings,
  ChevronDown,
  Plus,
  RefreshCw,
  Download,
  ArrowUpRight,
  Sun,
  Moon,
  Presentation,
  MessageSquare,
  Clock3,
  ShieldCheck,
  X,
  XCircle,
  Inbox,
  CheckCircle,
  LibraryBig,
  FolderOpen,
  BookOpenCheck,
  Layers3,
  FileBadge,
  MessagesSquare,
  UserPlus,
  Building2,
  Banknote,
  Receipt,
} from "lucide-react";
import {
  pagedKinds,
  heavyKinds,
  programs,
  roomLabel,
  type User,
  type Row,
  type Role,
  PAY_CURRENCY,
  ATTENDANCE,
  came,
} from "../lib/domain";
import { admissions } from "../lib/admission";
import { SETTLED, invoiceState, monthlySummary, slipPaid, statement } from "../lib/accounts";
import { api, skipping } from "./api";
import Needs, { Heavy } from "./Needs";
import dynamic from "next/dynamic";
// Small, and empty for many people: loaded with the page so nothing moves.
import ReadingResults from "./ReadingResults";
import ScheduleCards from "./ScheduleCards";
import Rooms, { RoomTag, dayOf, openRooms, roomText } from "./Rooms";
import { useRows } from "./shared";
import type { QuizPage } from "./QuizAdmin";
import Member from "./Member";
import { classLink, personLink } from "./links";
import PersonFile, { MyPayslips, TeacherInvoices } from "./PersonFile";
import { Payments as PaymentsPage, Subscriptions as SubscriptionsPage } from "./Billing";
import { ClassFile, CourseAttendance, EnrollmentsBoard, RoomCheck } from "./LiveOps";
import { leaveOk } from "./unsaved";
import {
  QuizAuthor,
  QuizKey,
  QuizResponse,
  fromQuiz,
  readAnswers,
  toPayload,
  type EditableQuestion,
} from "./Quiz";
import {
  LangContext,
  activeLocale,
  setActiveLang,
  storageKey,
  translate,
  tx,
  type Lang,
} from "./i18n";

// Each page of the dashboard loads its code when it is first opened, so the
// dashboard itself starts fast (less JavaScript to run before it responds).
const Loading = () => (
  <div className="panel page-loading" role="status" aria-live="polite">
    <span className="spinner" aria-hidden="true" />
  </div>
);
const later = <T,>(load: () => Promise<T>) => dynamic(load as any, { loading: Loading, ssr: false }) as T;
const ReportsPage = later(() => import("./Reports").then((m) => m.default));
const SharedBoards = later(() => import("./SharedBoards").then((m) => m.default));
const PromoAdmin = later(() => import("./PromoAdmin").then((m) => m.default));
const AnnouncementsPage = later(() => import("./Announcements").then((m) => m.default));
const FeedPage = later(() => import("./Feed").then((m) => m.default));
// The Reports & Analytics pages, each opening its tab.
const reportPages: Record<string, "overview" | "financial" | "learners" | "teachers" | "courses" | "export"> = {
  "Reports overview": "overview",
  "Financial reports": "financial",
  "Student reports": "learners",
  "Teacher reports": "teachers",
  "Course analytics": "courses",
  "Export centre": "export",
};
const Integrations = later(() => import("./Integrations").then((m) => m.default));
const MenuEditor = later(() => import("./MenuEditor").then((m) => m.default));
const SiteSettings = later(() => import("./SiteSettings").then((m) => m.default));
const BrandStudio = later(() => import("./BrandStudio").then((m) => m.default));
const CourseBuilder = later(() => import("./CourseBuilder").then((m) => m.default));
const Outline = later(() => import("./CourseBuilder").then((m) => m.Outline));
const HtmlLesson = later(() => import("./CourseBuilder").then((m) => m.HtmlLesson));
const CourseGallery = later(() => import("./CourseGallery").then((m) => m.default));
const CourseDetails = later(() => import("./CourseAdmin").then((m) => m.CourseDetails));
const LessonsManager = later(() => import("./CourseAdmin").then((m) => m.LessonsManager));
const UnitsManager = later(() => import("./CourseAdmin").then((m) => m.UnitsManager));
const AttemptsManager = later(() => import("./QuizAdmin").then((m) => m.AttemptsManager));
const ProctoringManager = later(() => import("./QuizAdmin").then((m) => m.ProctoringManager));
const QuizView = later(() => import("./QuizAdmin").then((m) => m.QuizView));
const QuizzesManager = later(() => import("./QuizAdmin").then((m) => m.QuizzesManager));
const LevelResults = later(() => import("./QuizAdmin").then((m) => m.LevelResults));
const LevelCards = later(() => import("./QuizAdmin").then((m) => m.LevelCards));
const QuestionBank = later(() => import("./QuestionBank").then((m) => m.default));
const MyCourses = later(() => import("./Learn").then((m) => m.MyCourses));
const CoursePlayer = later(() => import("./Learn").then((m) => m.CoursePlayer));
const SiteBar = later(() => import("./SiteBar").then((m) => m.SiteBar));
const BooksAdmin = later(() => import("./StoreAdmin").then((m) => m.BooksAdmin));
const CouponsAdmin = later(() => import("./StoreAdmin").then((m) => m.CouponsAdmin));
const OffersManager = later(() => import("./OfferAdmin").then((m) => m.OffersManager));
const Discussions = later(() => import("./Community").then((m) => m.Discussions));
const Reviews = later(() => import("./Community").then((m) => m.Reviews));
const Faq = later(() => import("./Community").then((m) => m.Faq));
const TeamManager = later(() => import("./Finance").then((m) => m.TeamManager));
const Earnings = later(() => import("./Finance").then((m) => m.Earnings));
const Payouts = later(() => import("./Finance").then((m) => m.Payouts));
const Affiliates = later(() => import("./Finance").then((m) => m.Affiliates));
const Profile = later(() => import("./Profile").then((m) => m.Profile));
const Help = later(() => import("./Help").then((m) => m.Help));
const LiveSessions = later(() => import("./Sessions").then((m) => m.LiveSessions));
const DayBoard = later(() => import("./Office").then((m) => m.DayBoard));
const RegisterStudent = later(() => import("./Office").then((m) => m.RegisterStudent));
const SecretariatWork = later(() => import("./Office").then((m) => m.SecretariatWork));
const Departments = later(() => import("./Office").then((m) => m.Departments));
const HeadTeachers = later(() => import("./Office").then((m) => m.HeadTeachers));
const accounts = () => import("./Accounts");
const AccountHome = later(() => accounts().then((m) => m.AccountHome));
const MyInvoices = later(() => accounts().then((m) => m.MyInvoices));
const admission = () => import("./Admission");
const filePages: Record<string, { roles: Role[]; Page: any }> = {
  "Learner files": { roles: ["admin", "secretary"], Page: later(() => admission().then((m) => m.LearnerFiles)) },
  "Data change requests": { roles: ["admin", "secretary"], Page: later(() => admission().then((m) => m.DataRequests)) },
  "Level approvals": { roles: ["admin", "head"], Page: later(() => admission().then((m) => m.LevelApprovals)) },
  "Learner follow-up": { roles: ["admin", "teacher", "secretary", "head", "parent"], Page: later(() => import("./Followup").then((m) => m.default)) },
  "Results and certificates": { roles: ["admin", "teacher", "head"], Page: later(() => import("./Results").then((m) => m.default)) },
  "My results": { roles: ["student", "parent"], Page: later(() => import("./Results").then((m) => m.FamilyResults)) },
  "Teachers' follow-up": { roles: ["admin", "head"], Page: later(() => import("./Supervision").then((m) => m.default)) },
  Timetable: { roles: ["admin", "head", "secretary", "teacher"], Page: later(() => import("./Timetable").then((m) => m.default)) },
  "My follow-up": { roles: ["student"], Page: later(() => import("./Followup").then((m) => m.default)) },
  "Monthly attendance": { roles: ["admin", "teacher", "secretary", "head"], Page: later(() => import("./Sheet").then((m) => m.default)) },
  Inquiries: { roles: ["admin", "secretary"], Page: later(() => import("./Reception").then((m) => m.Inquiries)) },
  "Book reservations": { roles: ["admin", "secretary", "accountant"], Page: later(() => import("./Reception").then((m) => m.BookOrders)) },
  "Learner file": { roles: ["student", "parent"], Page: later(() => admission().then((m) => m.MyFile)) },
};
const CertificateButton = later(() => import("./Results").then((m) => m.CertificateButton));
const accountPages: Record<string, any> = {
  "Student fees": later(() => accounts().then((m) => m.StudentFees)),
  Invoices: later(() => accounts().then((m) => m.Invoices)),
  "Monthly subscriptions": later(() => accounts().then((m) => m.Subscriptions)),
  "Overdue fees": later(() => accounts().then((m) => m.OverdueFees)),
  Payroll: later(() => accounts().then((m) => m.Payroll)),
  Fingerprint: later(() => import("./Clock").then((m) => m.default)),
  "Extras and deductions": later(() => accounts().then((m) => m.Adjustments)),
  Advances: later(() => accounts().then((m) => m.Advances)),
  "Teacher contracts": later(() => accounts().then((m) => m.Contracts)),
  "Fee items": later(() => accounts().then((m) => m.FeeItems)),
  "Fee plans": later(() => accounts().then((m) => m.FeePlans)),
  Scholarships: later(() => accounts().then((m) => m.Scholarships)),
};
const HeadVisits = later(() => import("./Office").then((m) => m.HeadVisits));
const LiveCourses = later(() => import("./LiveCourses").then((m) => m.LiveCourses));
const FileStorage = later(() => import("./Storage").then((m) => m.FileStorage));
const TeacherClasses = later(() => import("./Classes").then((m) => m.TeacherClasses));
const StudentClasses = later(() => import("./Classes").then((m) => m.StudentClasses));
const TeacherMonitor = later(() => import("./Classes").then((m) => m.TeacherMonitor));
const SessionRoster = later(() => import("./Classes").then((m) => m.SessionRoster));
const Builder = later(() => import("./Builder").then((m) => m.default));
const LessonBoard = later(() => import("../board/ui/Board").then((m) => m.default));
const Calendar = later(() => import("./Calendar").then((m) => m.default));
const WeekCalendar = later(() => import("./WeekCalendar").then((m) => m.default));
const ChildReport = later(() => import("./ChildReport").then((m) => m.default));
const MyShelf = later(() => import("./MyShelf").then((m) => m.default));
const Permissions = later(() => import("./Permissions").then((m) => m.default));
type Data = {
  rows: Row[];
  users: Omit<User, "epoch">[];
  me: Omit<User, "epoch">;
  version: number;
  blocked: string[];
  // Groups of large records not loaded yet (administrators).
  skipped?: string[];
  // Whether the academy can send emails.
  mail?: boolean;
};
type Section = [string, any, string[]];
// Where a notice leads: the page it is about, from its kind of title (so
// notices sent before this existed lead there too). The first page of the
// list that the reader's menu has is used.
const NOTICE_PAGES: [RegExp, string[], string][] = [
  [/^Inquiry to follow/i, ["Inquiries"], "Open the inquiries"],
  [/^Invoice issued/i, ["Invoices"], "Open the invoices"],
  [/^New class booking/i, ["Class bookings"], "Open the class bookings"],
  [/· (Absent|Late|Present|Excused)$/i, ["Attendance"], "Open the attendance"],
  [/^(Class link|New classes?|Classroom|Rescheduled|New time|Enrolled|Scheduled|Cancelled)\b/i, ["Class schedule"], "Open the class schedule"],
  [/^(Progress note|Behaviour note|Behaviour to follow|Parent's answer)/i, ["Learner follow-up", "My follow-up"], "Open the follow-up"],
  [/^Level to approve/i, ["Level approvals"], "Open the level approvals"],
  [/^(Level approved|New level test needed)/i, ["Learner files", "Level approvals"], "Open the learner files"],
  [/^(Your level was approved|Data change (approved|declined))/i, ["Learner file"], "Open the file"],
  [/^Data change request/i, ["Data change requests"], "Open the requests"],
  [/^Pay statement returned/i, ["Payroll"], "Open the payroll"],
  [/^Payroll/i, ["Payroll"], "Open the payroll"],
  [/^Advance paid/i, ["Earnings"], "Open your earnings"],
  [/^Advance/i, ["Advances"], "Open the advances"],
  [/^Pay statement/i, ["Earnings"], "Open your earnings"],
  [/^Teacher invoice/i, ["Payout requests"], "Open the teacher invoices"],
  [/^(Course assigned|You were added to a course|New learner)\b/i, ["Courses", "My courses", "Groups", "Enrollments"], "Open the course"],
  [/^Reports missing/i, ["Learner follow-up"], "Open the follow-up"],
  [/^Report opened/i, ["Learner follow-up"], "Open the follow-up"],
  [/^Class change/i, ["Timetable", "Class schedule"], "Open the class schedule"],
  [/^(Certificate|Monthly result)/i, ["My results", "Certificates"], "Open your certificates"],
  [/community|on your post|on a post/i, ["Community feed"], "Open the community"],
  [/^Payment confirmed/i, ["Payments"], "Open your payments"],
  [/^Feedback/i, ["Evaluations"], "Open the evaluation"],
  [/^Submission/i, ["Submissions"], "Open the submissions"],
  [/^(New discussion|New reply)/i, ["Discussions"], "Open the discussion"],
  [/^(New review|Reply to your review)/i, ["Reviews"], "Open the reviews"],
  [/^Payout request/i, ["Earnings", "Payments"], "Open the payout requests"],
  [/^Attendance missing/i, ["Class schedule"], "Open the class schedule"],
  [/^(Absence|Absent|Attendance)/i, ["Attendance"], "Open the attendance"],
  [/^(Quiz completed|Quiz needs grading)/i, ["Quiz attempts", "Reports", "Quizzes"], "Open the exam attempts"],
  [/^(Quiz result|Exam|Result)/i, ["Quizzes", "Courses"], "Open the exam"],
];
const officeTail: Section = [
  "Communication",
  MessageSquare,
  ["Notifications", "Help center", "Settings"],
];
const nav: Record<Role, Section[]> = {
  // The secretariat registers learners and follows classes and attendance.
  secretary: [
    ["Student registration", UserPlus, ["Inquiries", "Register a student", "Learner files", "Data change requests", "Enrollments", "Guardian links"]],
    ["Daily follow-up", ClipboardCheck, ["Classes and attendance", "Timetable", "Monthly attendance", "Learner follow-up", "Classrooms today", "Class schedule", "Book reservations"]],
    officeTail,
  ],
  // A head of department follows the teachers of their department.
  head: [
    ["My department", Building2, ["Teachers' follow-up", "Department teachers", "Class visits", "Timetable", "Classes and attendance", "Monthly attendance", "Learner follow-up", "Results and certificates", "Level approvals", "Class schedule"]],
    officeTail,
  ],
  // The accountant: learners' fees and teachers' pay by contract.
  accountant: [
    ["Fees", Receipt, ["Student fees", "Invoices", "Monthly subscriptions", "Overdue fees", "Book reservations"]],
    ["Salaries", Banknote, ["Payroll", "Fingerprint", "Extras and deductions", "Advances", "Teacher contracts"]],
    ["Fees setup", Settings, ["Fee items", "Fee plans", "Scholarships"]],
    officeTail,
  ],
  admin: [
    [
      "Supervision",
      ClipboardCheck,
      ["Teachers' follow-up", "Timetable", "Classes and attendance", "Monthly attendance", "Learner follow-up", "Results and certificates", "Classrooms", "Inquiries", "Register a student", "Learner files", "Level approvals", "Data change requests", "Secretariat work", "Departments"],
    ],
    [
      "People Management",
      Users,
      ["Users", "Students", "Instructors", "Parents", "Guardian links"],
    ],
    [
      "Site Builder",
      PanelsTopLeft,
      ["Website Studio", "Design & appearance", "Menus & navigation", "Site settings", "Blog posts", "Announcement bar", "Offer popup", "Placement requests", "Class bookings", "Contact inbox"],
    ],
    [
      "Learning Content",
      BookOpen,
      [
        "All courses",
        "Create a new course",
        "Published courses",
        "Drafts",
        "Units and lessons",
        "Co-instructors",
        "Bundles",
        "Learning paths",
        "Resources",
        "Certificates",
        "Lesson board",
      ],
    ],
    ["Library", LibraryBig, ["Books", "Add a book"]],
    ["File storage", FolderOpen, ["Administration files", "Teachers' files"]],
    [
      "Enrollments & Progress",
      Layers3,
      [
        "Enrollments",
        "Groups",
        "Teacher monitoring",
        "Class schedule",
        "Session statistics",
        "Attendance",
        "Evaluations",
      ],
    ],
    [
      "Assessment",
      ClipboardCheck,
      [
        "Assignments",
        "Quizzes",
        "Question bank",
        "Quiz attempts",
        "Exam proctoring",
        "Submissions",
      ],
    ],
    [
      "Communication",
      MessageSquare,
      ["Announcements", "Messages", "Notifications", "Support", "Help center"],
    ],
    [
      "Community",
      MessagesSquare,
      ["Community feed", "Discussions", "Lesson comments", "Reviews", "FAQ"],
    ],
    [
      "Finance & Commerce",
      Wallet,
      [
        "Subscriptions",
        "Payments",
        "Coupons",
        "Orders",
        "Earnings",
        "Payout requests",
        "Affiliate links",
      ],
    ],
    ["Fees", Receipt, ["Student fees", "Invoices", "Monthly subscriptions", "Overdue fees", "Book reservations"]],
    ["Salaries", Banknote, ["Payroll", "Fingerprint", "Extras and deductions", "Advances", "Teacher contracts"]],
    ["Fees setup", Settings, ["Fee items", "Fee plans", "Scholarships"]],
    [
      "Reports & Analytics",
      BarChart3,
      ["Reports overview", "Financial reports", "Student reports", "Teacher reports", "Course analytics", "Export centre", "Reports", "Audit log"],
    ],
    ["Platform Settings", Settings, ["Roles & Permissions", "Integrations", "Settings"]],
  ],
  teacher: [
    [
      "Courses & Content",
      BookOpen,
      // A teacher opens a course as the learner sees it (no separate curriculum page).
      ["Courses", "Resources", "Lesson board"],
    ],
    [
      "My classes",
      CalendarDays,
      ["Timetable", "Class schedule", "Session statistics", "Attendance", "Monthly attendance", "Learner follow-up", "Results and certificates"],
    ],
    ["File storage", FolderOpen, ["My files"]],
    ["My earnings", Wallet, ["Earnings"]],
    [
      "Students & Progress",
      Users,
      [
        "Students",
        "Assignments",
        "Quizzes",
        "Submissions",
        "Evaluations",
        "Reports",
      ],
    ],
    [
      "Communication",
      Mail,
      [
        "Announcements",
        "Community feed",
        "Messages",
        "Discussions",
        "Reviews",
        "FAQ",
        "Notifications",
        "Support",
        "Help center",
        "Settings",
      ],
    ],
  ],
  student: [
    [
      "My courses",
      GraduationCap,
      [
        "Courses",
        "Courses in progress",
        "Completed courses",
        "Recommended for you",
        "Browse courses",
      ],
    ],
    [
      "My learning",
      CalendarDays,
      [
        "Curriculum",
        "Class schedule",
        "Lesson board",
        "Attendance",
        "Learner file",
        "My follow-up",
        "My results",
        "Resources",
        "Certificates",
      ],
    ],
    [
      "Study tools",
      BookOpenCheck,
      [
        "Assignments",
        "Quizzes",
        "Submissions",
        "Evaluations",
        "Progress",
        "Notes",
        "Goals",
      ],
    ],
    ["My books", LibraryBig, ["My library", "Books", "Orders"]],
    ["Fees and payments", Wallet, ["Invoices", "Subscriptions", "Payments"]],
    [
      "Communication",
      MessageSquare,
      [
        "Announcements",
        "Community feed",
        "Messages",
        "Discussions",
        "Reviews",
        "FAQ",
        "Notifications",
        "Support",
        "Help center",
        "Settings",
      ],
    ],
  ],
  // A parent follows each child (schedule, attendance, grades, progress,
  // certificates, shared boards), not the course content.
  parent: [
    [
      "My children",
      Users,
      [
        "Children",
        "Learner file",
        "Learner follow-up",
        "My results",
        "Class schedule",
        "Attendance",
        "Assignments",
        "Evaluations",
        "Progress",
        "Certificates",
        "Lesson board",
      ],
    ],
    ["Fees and payments", Wallet, ["Invoices", "Subscriptions", "Payments"]],
    [
      "Communication",
      MessageSquare,
      ["Announcements", "Community feed", "Notifications", "Help center", "Settings"],
    ],
  ],
};
// A course page to open once navigation to All courses has happened.
let pendingView: { mode: "details" | "units"; id: string } | null = null;
// Administrator menu shortcuts that open the Courses page in a given state.
const courseViews: Record<string, string> = {
  "All courses": "",
  "Create a new course": "new",
  "Published courses": "Published",
  Drafts: "Draft",
};
const kinds: Record<string, string> = {
  "Placement requests": "placement",
  "Class bookings": "booking",
  "Contact inbox": "contact",
  Courses: "course",
  Curriculum: "lesson",
  Enrollments: "enrollment",
  "Class schedule": "session",
  Attendance: "attendance",
  Assignments: "assignment",
  Quizzes: "quiz",
  Submissions: "submission",
  Resources: "resource",
  Evaluations: "evaluation",
  Announcements: "announcement",
  Messages: "message",
  Notifications: "notice",
  Subscriptions: "subscription",
  Payments: "payment",
  Certificates: "certificate",
  Books: "book",
  "My library": "book",
  "Guardian links": "guardian",
  Children: "guardian",
  Orders: "order",
  "Audit log": "audit",
  Support: "ticket",
  Notes: "note",
  Goals: "goal",
};
// A booked time as the clock of the person who booked shows it.
const inZone = (r: Row) =>
  r.start
    ? new Date(r.start).toLocaleString(activeLocale(), {
        timeZone: r.zone,
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
const statuses: Record<string, string[]> = {
  placement: ["New", "Contacted", "Assessed", "Closed"],
  booking: ["New", "Contacted", "Confirmed", "Closed"],
  contact: ["New", "Replied", "Closed"],
  course: ["Published", "Draft", "Archived"],
  book: ["Published", "Coming soon", "Draft", "Archived"],
  enrollment: ["Active", "Withdrawn"],
  guardian: ["Active", "Removed"],
  session: ["Scheduled", "Completed", "Cancelled"],
  subscription: ["Active", "Cancelled"],
  ticket: ["New", "In progress", "Resolved"],
  order: ["Approved", "Rejected", "Revoked"],
  payment: ["Pending", "Confirmed", "Refunded"],
  quiz: ["Published", "Draft"],
};
// Status choices for administrator lists loaded a page at a time.
const pagedStatuses: Record<string, string[]> = {
  attendance: ATTENDANCE,
  submission: ["Submitted", "Graded"],
  evaluation: ["Reviewed"],
  assignment: ["Published", "Draft"],
};
const descriptors: Record<string, string> = {
  course: "title program teacher body?",
  lesson: "course title body url?",
  resource: "course title body url? file?",
  enrollment: "course student",
  guardian: "ref student",
  session: "course title start end room? body?",
  attendance: "course ref student status body?",
  assignment: "course title body end? url?",
  quiz: "course title body end?",
  editQuiz: "title body end?",
  evaluation: "course student title score body",
  book: "title body amount mode file? url?",
  payment: "student title amount body?",
  subscription: "student title mode hours end body?",
  certificate: "student title body",
  message: "ref title body",
  announcement: "course title body",
  submission: "body",
  grade: "score level",
  account: "name email role password course?",
  ticket: "title body",
  note: "title body",
  goal: "title body",
  reschedule: "start end room?",
  requestTime: "start body",
  edit: "title body?",
};
const labels: Record<string, string> = {
  title: "Title",
  name: "Full name",
  start: "Starts",
  end: "Ends",
  body: "Details",
  url: "HTTPS link",
  hours: "Hours",
  score: "Score out of 100",
  status: "Attendance",
  file: "Upload file · up to 4 MB",
  amount: "Amount in USD",
  email: "Email address",
  password: "Initial password · 12+ characters",
  role: "Role",
  course: "Course",
  program: "Program",
  teacher: "Instructor",
  student: "Student",
  level: "Feedback",
  mode: "Access",
};
const dt = (s?: string) =>
  s
    ? new Date(s).toLocaleString(activeLocale(), {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "";
function csv(rows: Row[], name: string) {
  let keys = [
    "kind",
    "title",
    "status",
    "created",
    "student",
    "teacher",
    "course",
    "start",
    "end",
    "score",
    "hours",
    "amount",
    "program",
    "country",
    "period",
    "zone",
    "email",
    "level",
  ] as const;
  const clean = (v: any) =>
    '"' +
    String(v ?? "")
      .replace(/^[\s]*[=+\-@]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const blob = new Blob(
    [
      "\uFEFF" +
        [
          keys.join(","),
          ...rows.map((r) => keys.map((k) => clean(r[k])).join(",")),
        ].join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function Form({
  action,
  record: r,
  data,
  send,
  busy,
  role,
}: {
  action: string;
  record?: Row;
  data: Data;
  send: (p: any) => Promise<unknown>;
  busy: boolean;
  role?: string;
}) {
  const [questions, writeQuestions] = useState<EditableQuestion[]>(() =>
    action === "editQuiz" && r
      ? fromQuiz(
          r,
          data.rows.find((x) => x.kind === "quiz-key" && x.ref === r.id),
        )
      : [],
  );
  const lang = useContext(LangContext);
  const timed = action === "submission" && !!r?.minutes;
  const [started, begin] = useState<string | undefined>(
    () =>
      data.rows.find(
        (x) =>
          x.kind === "attempt" && x.ref === r?.id && x.student === data.me.id,
      )?.start,
  );
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    if (!timed || !started) return;
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [timed, started]);
  const left =
    timed && started
      ? Math.max(0, Date.parse(started) + r!.minutes! * 60000 - now)
      : 0;
  // Proctored quizzes: the learner accepts the rules, then the browser
  // reports tab switches, copying, right clicks and leaving full screen.
  const proctor =
    action === "submission" && r?.kind === "quiz"
      ? data.rows.find(
          (x) =>
            x.kind === "proctor" && x.ref === r.id && x.status === "Active",
        )
      : undefined;
  const rules = proctor?.rules || [];
  const [agreed, agree] = useState(false);
  const [warnings, warn] = useState(0);
  const [notice, say] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!proctor || !agreed) return;
    const report = (type: string) => {
      api({ action: "violation", quiz: r!.id, type }).catch(() => {});
      if (type === "rightClick") return say(tx("Right click is not allowed."));
      warn((n) => n + 1);
      say(
        tx(
          type === "tab"
            ? "You left the quiz page. This was recorded."
            : type === "copy"
              ? "Copying and pasting are not allowed. This was recorded."
              : "You left full screen. This was recorded.",
        ),
      );
    };
    const onHide = () =>
      document.hidden && rules.includes("tab") && report("tab");
    const onCopy = (e: Event) => {
      if (!rules.includes("copy")) return;
      e.preventDefault();
      report("copy");
    };
    const onMenu = (e: Event) => {
      if (!rules.includes("rightClick")) return;
      e.preventDefault();
      report("rightClick");
    };
    const onScreen = () =>
      rules.includes("fullscreen") &&
      !document.fullscreenElement &&
      report("fullscreen");
    document.addEventListener("visibilitychange", onHide);
    for (const k of ["copy", "cut", "paste"])
      document.addEventListener(k, onCopy);
    document.addEventListener("contextmenu", onMenu);
    document.addEventListener("fullscreenchange", onScreen);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      for (const k of ["copy", "cut", "paste"])
        document.removeEventListener(k, onCopy);
      document.removeEventListener("contextmenu", onMenu);
      document.removeEventListener("fullscreenchange", onScreen);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- the rules belong to the proctor record; listening again on every data refresh is not needed
  }, [proctor?.id, agreed]);
  useEffect(() => {
    // Too many warnings end the attempt: it is submitted as it stands.
    if (
      proctor &&
      rules.includes("autoEnd") &&
      warnings >= (proctor.limit || 3) &&
      formRef.current
    ) {
      formRef.current.noValidate = true;
      formRef.current.requestSubmit();
    }
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- checked once for each new warning, so the attempt is submitted once
  }, [warnings]);
  useEffect(
    () => () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
    [],
  );
  const [course, pick] = useState(""),
    [fileId, file] = useState(""),
    [upload, uploading] = useState(false),
    [error, err] = useState("");
  const users = data.users.filter((x) => x.enabled),
    by = (k: string) => data.rows.filter((x) => x.kind === k);
  const opts = (v: string[]) => v.map((x) => [x, x]);
  const spec: Record<string, string[][]> = {
    role: opts(["teacher", "student", "parent", "secretary", "head", "accountant", "admin"]),
    room: openRooms(data.rows).map((x) => [
      x.id,
      tx("Classroom") + " " + roomLabel(x) + " (" + x.capacity + " " + tx("seats") + ")",
    ]),
    program: opts(programs),
    status: opts(ATTENDANCE),
    mode: opts(
      action === "book" ? ["Purchase", "Included"] : ["Classes", "Library"],
    ),
    course: by("course")
      .filter((x) => x.status === "Published")
      .map((x) => [x.id, x.title]),
    teacher: users
      .filter((x) => x.role === "teacher")
      .map((x) => [x.id, x.name]),
    student: users
      .filter(
        (x) =>
          x.role === "student" &&
          (!["attendance", "evaluation"].includes(action) ||
            by("enrollment").some(
              (y) =>
                y.student === x.id &&
                y.course === course &&
                y.status === "Active",
            )),
      )
      .map((x) => [x.id, x.name]),
    ref:
      action === "guardian"
        ? users.filter((x) => x.role === "parent").map((x) => [x.id, x.name])
        : action === "message"
          ? users.filter((x) => x.id !== data.me.id).map((x) => [x.id, x.name])
          : by("session")
              .filter(
                (x) =>
                  x.course === course &&
                  x.status !== "Cancelled" &&
                  !x.archived,
              )
              .map((x) => [x.id, x.title + " · " + dt(x.start)]),
  };
  const localDate = (t?: string) => {
    if (!t) return "";
    const d = new Date(t);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };
  if (action === "status") spec.status = opts(statuses[r!.kind]);
  const fields =
    action === "status"
      ? "status" + (["ticket", "placement", "booking"].includes(r!.kind) ? " level?" : "")
      : descriptors[action];
  return (
    <form
      ref={formRef}
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        let body: any = Object.fromEntries(formData);
        if (["quiz", "editQuiz"].includes(action)) {
          for (const k of ["reveal", "shuffle", "exact"])
            body[k] = body[k] === "on";
          if (questions.length || action === "editQuiz")
            body.questions = questions.map(toPayload);
          else
            for (const k of [
              "mode",
              "minutes",
              "pass",
              "start",
              "reveal",
              "shuffle",
              "exact",
            ])
              delete body[k];
        }
        if (action === "submission" && r?.questions?.length)
          body.answers = readAnswers(r.questions, formData);
        if (action === "session" && body.weeks) {
          const repeat = (value: string, n: number) => {
            const d = new Date(value);
            d.setDate(d.getDate() + n * 7);
            return d.toISOString();
          };
          body.repeats = Array.from(
            { length: Math.max(0, Math.min(12, Number(body.weeks)) - 1) },
            (_, i) => ({
              start: repeat(body.start, i + 1),
              end: repeat(body.end, i + 1),
            }),
          );
          delete body.weeks;
        }
        for (let k of ["start", "end"])
          if (body[k]) body[k] = new Date(body[k]).toISOString();
        await send({
          ...body,
          action: [
            "account",
            "grade",
            "requestTime",
            "reschedule",
            "status",
            "edit",
            "editQuiz",
          ].includes(action)
            ? action
            : "create",
          kind: action,
          id: r?.id,
          ...(action === "submission" ? { ref: r?.id } : {}),
          file: fileId,
        });
      }}
    >
      {action === "submission" && <p dir="auto">{r?.body}</p>}
      {proctor && !agreed ? (
        <div className="box stack proctor-intro">
          <h3>{tx("This exam is proctored")}</h3>
          {proctor.body && <p dir="auto">{proctor.body}</p>}
          <ul>
            {rules.includes("tab") && (
              <li>{tx("Do not leave the exam page or switch tabs.")}</li>
            )}
            {rules.includes("copy") && (
              <li>{tx("Copying and pasting are blocked.")}</li>
            )}
            {rules.includes("rightClick") && (
              <li>{tx("Right click is blocked.")}</li>
            )}
            {rules.includes("fullscreen") && (
              <li>{tx("The exam runs in full screen.")}</li>
            )}
            {rules.includes("autoEnd") && (
              <li>
                {tx("The exam is submitted automatically after")}{" "}
                {proctor.limit || 3} {tx("warnings")}.
              </li>
            )}
          </ul>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (rules.includes("fullscreen"))
                document.documentElement.requestFullscreen?.().catch(() => {});
              agree(true);
            }}
          >
            {tx("I agree, start the exam")}
          </button>
        </div>
      ) : timed && !started ? (
        <div className="box">
          <p>
            {translate(
              lang,
              "This quiz is timed. The timer starts when you press Start quiz.",
            )}{" "}
            {r!.minutes} {translate(lang, "minutes")}
          </p>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              err("");
              try {
                const next = await api({ action: "startQuiz", id: r!.id });
                begin(
                  next.rows.find(
                    (x: Row) =>
                      x.kind === "attempt" &&
                      x.ref === r!.id &&
                      x.student === data.me.id,
                  )?.start,
                );
              } catch (e: any) {
                err(tx(e.message));
              }
            }}
          >
            {translate(lang, "Start quiz")}
          </button>
        </div>
      ) : action === "submission" && r?.questions?.length ? (
        <>
          {timed && (
            <p className="tag" role="timer" aria-live="off">
              {translate(lang, "Time left")}: {Math.floor(left / 60000)}:
              {String(Math.floor(left / 1000) % 60).padStart(2, "0")}
            </p>
          )}
          {proctor && (
            <p className="tag" role="status">
              {tx("Warnings")}: {warnings}
              {rules.includes("autoEnd") ? " / " + (proctor.limit || 3) : ""}
            </p>
          )}
          {notice && (
            <p className="notice warn" role="alert">
              {notice}
            </p>
          )}
          <QuizResponse
            questions={r.questions}
            shuffle={!!r.shuffle}
            shuffleOptions={r.shuffleOptions ?? !!r.shuffle}
            onePerPage={!!r.onePerPage}
            backNav={r.backNav !== false}
            seed={r.id + data.me.id}
          />
        </>
      ) : (
        fields.split(" ").map((field) => {
          const k = field.replace("?", ""),
            required =
              !field.endsWith("?") ||
              (action === "edit" &&
                k === "body" &&
                [
                  "lesson",
                  "assignment",
                  "quiz",
                  "resource",
                  "announcement",
                ].includes(r?.kind || ""));
          const title =
            k === "ref"
              ? action === "message"
                ? "Recipient"
                : "Session"
              : k === "status" && action === "status"
                ? "Status"
                : k === "level" && action === "status"
                  ? "Assessment or follow-up notes"
                  : k === "body" && action === "submission"
                    ? "Your answer"
                    : k === "body" && ["assignment", "quiz"].includes(action)
                      ? "Questions and instructions"
                      : k === "end" && ["assignment", "quiz"].includes(action)
                        ? "Due date"
                        : k === "url" && action === "book"
                          ? "Interactive book URL"
                          : labels[k];
          return (
            <label key={k}>
              {tx(title)}
              {!required ? tx(" (optional)") : ""}
              {spec[k] ? (
                <select
                  name={k}
                  required={required}
                  defaultValue={
                    k === "ref" && action === "message" && r
                      ? r.id
                      : k === "role"
                        ? role || ""
                        : k === "status" && r
                          ? r.status
                          : k === "room"
                            ? r?.room || ""
                            : ""
                  }
                  onChange={(e) => {
                    if (k === "course") pick(e.target.value);
                  }}
                >
                  <option value="">
                    {spec[k].length ? tx("Choose…") : tx("No matching records")}
                  </option>
                  {spec[k].map(([v, l]) => (
                    <option key={v} value={v}>
                      {tx(l)}
                    </option>
                  ))}
                </select>
              ) : k === "body" || k === "level" ? (
                <textarea
                  name={k}
                  dir="auto"
                  rows={4}
                  required={required}
                  defaultValue={
                    k === "level"
                      ? r?.level
                      : ["edit", "editQuiz"].includes(action)
                        ? r?.body
                        : ""
                  }
                />
              ) : k === "file" ? (
                <input
                  type="file"
                  accept={
                    action === "book"
                      ? "application/pdf"
                      : "image/jpeg,image/webp,image/png,application/pdf"
                  }
                  onChange={async (e) => {
                    let chosen = e.target.files?.[0];
                    file("");
                    if (!chosen) return;
                    let form = new FormData();
                    form.append("file", chosen);
                    uploading(true);
                    err("");
                    try {
                      file((await api(form)).fileId);
                    } catch (e: any) {
                      err(tx(e.message));
                    } finally {
                      uploading(false);
                    }
                  }}
                />
              ) : (
                <input
                  name={k}
                  required={required}
                  type={
                    ["start", "end"].includes(k)
                      ? "datetime-local"
                      : ["amount", "hours", "score"].includes(k)
                        ? "number"
                        : ["password", "email", "url"].includes(k)
                          ? k
                          : "text"
                  }
                  step={
                    ["amount", "hours", "score"].includes(k)
                      ? "0.01"
                      : undefined
                  }
                  autoComplete={k === "password" ? "new-password" : "off"}
                  minLength={k === "password" ? 12 : undefined}
                  min="0"
                  max={k === "score" ? 100 : undefined}
                  defaultValue={
                    (action === "reschedule" &&
                      (k === "start" || k === "end")) ||
                    (action === "editQuiz" && k === "end")
                      ? localDate(r?.[k])
                      : k === "score"
                        ? r?.score
                        : ["edit", "editQuiz"].includes(action) && k === "title"
                          ? r?.title
                          : undefined
                  }
                />
              )}
            </label>
          );
        })
      )}
      {["quiz", "editQuiz"].includes(action) && (
        <QuizAuthor
          items={questions}
          onChange={writeQuestions}
          quiz={action === "editQuiz" ? r : undefined}
        />
      )}
      {action === "session" && (
        <label>
          {tx("Class format")}
          <select name="mode">
            <option value="">{tx("Unspecified")}</option>
            <option value="Individual">{tx("Individual")}</option>
            <option value="Group">{tx("Group")}</option>
            <option value="Trial">{tx("Trial")}</option>
          </select>
        </label>
      )}
      {action === "requestTime" && (
        <p>
          {tx("Propose a start in")}{" "}
          {Intl.DateTimeFormat().resolvedOptions().timeZone}
          {tx(
            ". Duration stays unchanged. Explain your request below. Track it in Support.",
          )}
        </p>
      )}
      {action === "session" && (
        <label>
          {tx("Weekly sessions")}
          <select name="weeks" defaultValue="1">
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i ? String(i + 1) + " " + tx("weeks") : tx("One session")}
              </option>
            ))}
          </select>
          <small>
            {tx(
              "If any class conflicts, the whole series is left unscheduled.",
            )}
          </small>
        </label>
      )}
      {fields.includes("end") && (
        <small>
          {tx("Time zone ·")} {Intl.DateTimeFormat().resolvedOptions().timeZone}
        </small>
      )}
      {error && <p role="alert">{error}</p>}
      {fileId && <small>{tx("File uploaded")}</small>}
      {!(timed && !started) && (
        <button
          className="primary"
          disabled={busy || upload || (timed && left <= 0)}
        >
          {upload ? tx("Uploading…") : busy ? tx("Saving…") : tx("Save")}
        </button>
      )}
    </form>
  );
}
// On phones, dashboard tables show one card per row: each cell carries its
// column title. Tables inside written content and editors are left alone.
// Date fields: the browser draws their placeholder in the phone's language,
// whatever language the dashboard is in. Outside editing they show the date
// as yyyy-mm-dd (or that hint when empty); focusing opens the date picker.
function useDateFields() {
  useEffect(() => {
    let frame = 0;
    const plain = (input: HTMLInputElement) => {
      if (document.activeElement === input) return;
      input.type = "text";
      input.placeholder = "yyyy-mm-dd";
      input.inputMode = "none";
    };
    const prepare = () => {
      frame = 0;
      document
        .querySelectorAll<HTMLInputElement>('input[type="date"]:not([data-date-field])')
        .forEach((input) => {
          input.dataset.dateField = "1";
          input.addEventListener("focus", () => {
            input.type = "date";
            try {
              input.showPicker?.();
            } catch {
              // Some browsers only open the picker on a direct tap.
            }
          });
          input.addEventListener("blur", () => plain(input));
          plain(input);
        });
    };
    const watch = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(prepare);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    prepare();
    return () => {
      watch.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
}
function useStackedTables() {
  useEffect(() => {
    let frame = 0;
    const label = () => {
      frame = 0;
      document
        .querySelectorAll<HTMLTableElement>(".content table")
        .forEach((table) => {
          if (
            table.closest(
              "[contenteditable], .rich, .rich-view, .post-editor, .lesson-preview",
            )
          )
            return;
          const heads = [...table.querySelectorAll("thead th")].map((th) =>
            (th.textContent || "").trim(),
          );
          if (!heads.length) return;
          table.classList.add("stack-table");
          table.querySelectorAll("tbody tr").forEach((tr) =>
            [...tr.children].forEach((td, i) => {
              if (heads[i] && td.getAttribute("data-label") !== heads[i])
                td.setAttribute("data-label", heads[i]);
            }),
          );
        });
    };
    const watch = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(label);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    label();
    return () => {
      watch.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
}
export default function Portal({
  initial,
  preview = true,
  lang: startLang = "en",
  open = "",
}: {
  initial: Data;
  preview?: boolean;
  // The language the server chose from cookies (see app/lms/[role]/page.tsx).
  lang?: Lang;
  // The person or class the address asks for (ui/links.ts), drawn at once.
  open?: string;
}) {
  useStackedTables();
  useDateFields();
  const [building, build] = useState<Row | null | undefined>();
  const [lang, speak] = useState<Lang>(startLang);
  // Light or dark, as set on <html> by the theme script (lib/theme.ts).
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.getAttribute("data-theme") === "dark"), []);
  useEffect(() => {
    // The dashboard speaks the language chosen here; otherwise the language
    // last used on the website, then the browser's, and Arabic for staff.
    const chosen = localStorage.getItem(storageKey),
      site = localStorage.getItem("ala-site-lang");
    const ar =
      chosen === "ar" ||
      (!chosen &&
        (site === "ar" ||
          (!site &&
            (navigator.language.startsWith("ar") ||
              ["admin", "teacher"].includes(initial.me.role)))));
    // Browsers that kept a choice only in storage: follow it, and keep it
    // in a cookie so the next visit opens in it straight away.
    if ((ar ? "ar" : "en") !== startLang) speak(ar ? "ar" : "en");
    if (chosen === "ar" || chosen === "en") document.cookie = "ala-lang=" + chosen + "; path=/; max-age=31536000; samesite=lax";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  setActiveLang(lang);
  const tr = (text: string) => translate(lang, text);
  const [d, setData] = useState(initial),
    [page, setPage] = useState(
      open.startsWith("person/") ? "Person file" : open.startsWith("class/") ? "Class file" : "Dashboard",
    ),
    // An administrator's open course: its details or its unit management.
    [quizView, viewQuiz] = useState<{ id: string; page: QuizPage } | null>(
      null,
    ),
    [courseView, viewCourse] = useState<{
      mode: "details" | "units";
      id: string;
    } | null>(null),
    [shortcut, setShortcut] = useState(""),
    [courseStatus, setCourseStatus] = useState(""),
    [hide, collapse] = useState(false),
    [mobile, toggle] = useState(false),
    [menu, group] = useState(""),
    [find, search] = useState(""),
    [query, filter] = useState(""),
    [peopleType, peopleFilter] = useState(""),
    [memberId, selectMember] = useState(open.startsWith("person/") ? open.slice(7) : ""),
    [classId, selectClass] = useState(open.startsWith("class/") ? open.slice(6) : ""),
    [status, limit] = useState(""),
    [modal, dialog] = useState(""),
    [item, focus] = useState<Row>(),
    [error, err] = useState(""),
    [busy, wait] = useState(false),
    [loaded, mount] = useState(false),
    [childId, pickChild] = useState(""),
    [older, keepOlder] = useState<Row[]>([]),
    [olderDone, finishOlder] = useState(false),
    // Administrators load large lists from the server a page at a time.
    [pagedRows, setPagedRows] = useState<{
      key: string;
      rows: Row[];
      total: number;
    }>({ key: "", rows: [], total: 0 }),
    [personRows, setPersonRows] = useState<Row[]>([]);
  // An answer asked for before a group of large records arrived leaves it
  // out: the records already here are kept.
  const update = (next: Data) =>
    setData((old) => {
      const late = (next.skipped || []).filter((g) => !(old.skipped || []).includes(g));
      if (!late.length) return next;
      const kept = late.flatMap((g) => heavyKinds[g]);
      return {
        ...next,
        skipped: next.skipped!.filter((g) => !late.includes(g)),
        rows: [...next.rows, ...old.rows.filter((r) => kept.includes(r.kind))],
      };
    });
  useEffect(() => {
    for (const g of initial.skipped || []) skipping.add(g);
    return () => skipping.clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const heavy = {
    skipped: d.skipped || [],
    fetchGroup: async (group: string) => {
      skipping.delete(group);
      try {
        update(await api());
      } catch (e) {
        skipping.add(group);
        throw e;
      }
    },
  };
  const { me, users } = d,
    // Archived history loaded on request; kept apart so refreshes keep it.
    rows = older.length ? [...d.rows, ...older] : d.rows,
    // The signed-in person's own photo, in the top bar and the sidebar.
    myPhotoId = d.rows.find((r) => r.kind === "profile" && r.ref === me.id)?.photo,
    myPhoto = myPhotoId ? "/api/files/" + myPhotoId : "",
    admin = me.role === "admin",
    teacher = me.role === "teacher",
    student = me.role === "student",
    parent = me.role === "parent",
    secretary = me.role === "secretary",
    head = me.role === "head",
    accountant = me.role === "accountant",
    office = secretary || head || accountant,
    staff = admin || teacher,
    sections = nav[me.role];
  const person = users.find((x) => x.id === memberId);
  // Items in the website's cart (kept in this browser), for the top bar.
  const [cartCount, setCartCount] = useState(0);
  useEffect(() => {
    const read = () => {
      try {
        const v = JSON.parse(localStorage.getItem("ala-cart") || "[]");
        setCartCount(Array.isArray(v) ? v.length : 0);
      } catch {
        setCartCount(0);
      }
    };
    read();
    addEventListener("storage", read);
    addEventListener("focus", read);
    return () => {
      removeEventListener("storage", read);
      removeEventListener("focus", read);
    };
  }, []);
  // The course a learner is studying, and the lesson open in it.
  const [studying, setStudying] = useState<{
    course: string;
    lesson?: string;
    // Staff looking at the learner's view of a course.
    preview?: boolean;
  } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // A parent with several children can focus on one of them.
  const kids = rows.filter((x) => x.kind === "guardian"),
    childCourses = new Set(
      rows
        .filter(
          (x) =>
            x.kind === "enrollment" &&
            x.student === childId &&
            x.status === "Active",
        )
        .map((x) => x.course),
    ),
    forChild = (x: Row) =>
      !parent ||
      !childId ||
      (x.kind === "tally"
        ? x.ref === childId
        : x.kind === "guardian" || x.student
          ? x.student === childId
          : x.kind === "course"
            ? childCourses.has(x.id)
            : !x.course || childCourses.has(x.course));
  const by = (k: string) => rows.filter((x) => x.kind === k && forChild(x)),
    name = (id?: string) => users.find((x) => x.id === id)?.name || "",
    course = (id?: string) => rows.find((x) => x.id === id)?.title || "";
  const today = loaded ? Date.now() : 0;
  const tests = by("submission"),
    attend = by("attendance").filter((r) => !r.archived),
    present = attend.filter(came);
  const subscriptions = by("subscription").filter(
    (x) =>
      x.status === "Active" &&
      Date.parse(x.end!) > today &&
      x.mode === "Classes",
  );
  const spent = present.reduce((v, r) => {
    let s = rows.find((x) => x.id === r.ref);
    return (
      v +
      (s &&
      s.status !== "Cancelled" &&
      subscriptions.some(
        (x) =>
          x.student === r.student && x.created <= s.start! && x.end! >= s.end!,
      )
        ? (Date.parse(s.end!) - Date.parse(s.start!)) / 36e5
        : 0)
    );
  }, 0);
  const remaining = Math.max(
    0,
    subscriptions.reduce((v, r) => v + Number(r.hours || 0), 0) - spent,
  );
  // Classes attended (with earlier tallies) and their hours.
  const attendedCount =
    present.length +
    by("tally")
      .filter((t) => (student ? t.ref === me.id : parent))
      .reduce((n, t) => n + (t.present || 0), 0);
  const hoursAttended = present.reduce((v, r) => {
    const x = rows.find((y) => y.id === r.ref);
    return v + (x?.start && x.end ? (Date.parse(x.end) - Date.parse(x.start)) / 36e5 : 0);
  }, 0);
  // Kept apart per currency: fees are in pounds, older payments may not be.
  const sums = new Map<string, number>();
  for (const x of by("payment"))
    if (x.status === "Confirmed") sums.set(x.currency || "USD", (sums.get(x.currency || "USD") || 0) + (x.amount || 0));
  const income = [...sums].map(([c, n]) => (c === "USD" ? "$" + n.toFixed(2) : Math.round(n).toLocaleString("en-US") + " " + tx(c))).join(" · ");
  const upcoming = by("session")
    .filter((x) => x.status === "Scheduled" && Date.parse(x.end!) >= today)
    .sort((a, b) => a.start!.localeCompare(b.start!));
  const pending = by("placement").filter((r) => r.status === "New");
  const newBookings = by("booking").filter((r) => r.status === "New");
  // The header's notifications and account menus; one open at a time, closed
  // by a click elsewhere or Escape.
  const [headerMenu, openMenu] = useState<"" | "alerts" | "account">("");
  useEffect(() => {
    if (!headerMenu) return;
    const close = () => openMenu("");
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("click", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", key);
    };
  }, [headerMenu]);
  // A notice opened from the bell or the list: its card, with where it leads.
  const [openNotice, setOpenNotice] = useState<Row | null>(null);
  const myPages = new Set(nav[me.role].flatMap((x) => x[2]));
  const noticeGoes = (n: Row) => {
    for (const [re, pages, label] of NOTICE_PAGES)
      if (re.test(n.title)) {
        const page = pages.find((x) => myPages.has(x));
        if (page) return { page, label };
      }
    return null;
  };
  const alerts = by("notice").filter(
    (x) => x.ref === me.id && x.status === "Unread",
  );
  const feeRows = new Map<string, Row[]>();
  if (accountant)
    for (const r of rows)
      if (["charge", "invoice", "payment"].includes(r.kind) && r.student)
        feeRows.get(r.student)?.push(r) || feeRows.set(r.student, [r]);
  // The day's classes, for the office's first figures.
  const todays = by("session").filter(
    (x) => x.status !== "Cancelled" && !x.archived && x.start && dayOf(new Date(x.start)) === dayOf(new Date(today)),
  );
  const unmarked = todays.filter(
    (x) =>
      Date.parse(x.start!) <= today &&
      !attend.some((a) => a.ref === x.id) &&
      rows.some((e) => e.kind === "enrollment" && e.course === x.course && e.status === "Active"),
  );
  // Fees by learner, for the accountant's first figures.
  const fees = accountant
    ? users.filter((x) => x.role === "student").map((x) => statement(feeRows.get(x.id) || [], x.id))
    : [];
  const egp = (n: number) => Math.round(n).toLocaleString("en-US") + " " + tx(PAY_CURRENCY);
  // What waits for the head, or for the secretariat, in the learners' files.
  const desk: [string, number, string] | null = head
    ? ["Levels waiting for your approval", by("leveltest").filter((r) => r.status === "Submitted").length, "Level approvals"]
    : secretary
      ? ["Learners waiting for a group", admissions(rows).filter((a) => a.stage === "Waiting for a group").length, "Learner files"]
      : null;
  // Late invoices, for the learner and the parents.
  const overdue =
    student || parent ? by("invoice").reduce((n, r) => { const x = invoiceState(rows, r); return n + (x.late ? x.left : 0); }, 0) : 0;
  const stats: [string, string | number, any, string][] = accountant
    ? [
        ["Left to collect", egp(fees.reduce((n, x) => n + x.left, 0)), Receipt, "Student fees"],
        ["Overdue", egp(fees.reduce((n, x) => n + x.late, 0)), Clock3, "Overdue fees"],
        ["Collected this month", egp(monthlySummary(rows, 1)[0].collected), Wallet, "Invoices"],
        ["Salaries to pay", egp(by("payslip").filter((x) => x.contract && SETTLED.includes(x.status)).reduce((n, x) => n + x.amount! - slipPaid(x), 0)), Banknote, "Payroll"],
      ]
    : office
    ? [
        ["Classes today", todays.length, CalendarDays, "Classes and attendance"],
        ["Attendance not taken", unmarked.length, ClipboardCheck, "Classes and attendance"],
        secretary
          ? ["Students registered", by("registration").length, UserPlus, "Register a student"]
          : ["Teachers", users.filter((x) => x.role === "teacher").length, Users, "Department teachers"],
        secretary
          ? ["Enrollments", by("enrollment").filter((x) => x.status === "Active").length, GraduationCap, "Enrollments"]
          : ["Class visits", by("visit").length, FileBadge, "Class visits"],
      ]
    : admin
    ? [
        ["Total users", users.length, Users, "Users"],
        ["Total courses", by("course").length, BookOpen, "Courses"],
        ["Confirmed payments", income || "0 " + tx(PAY_CURRENCY), Wallet, "Payments"],
        [
          "Enrollments",
          by("enrollment").filter((x) => x.status === "Active").length,
          GraduationCap,
          "Enrollments",
        ],
      ]
    : teacher
      ? [
          ["My courses", by("course").length, BookOpen, "Courses"],
          [
            "Students",
            users.filter((x) => x.role === "student").length,
            Users,
            "Students",
          ],
          [
            "Upcoming sessions",
            upcoming.length,
            CalendarDays,
            "Class schedule",
          ],
          [
            "To grade",
            tests.filter((r) => r.status === "Submitted").length,
            ClipboardCheck,
            "Submissions",
          ],
        ]
      : parent
        ? [
            ["Sessions attended", attendedCount, CheckCircle, "Attendance"],
            ["Absences", attend.filter((r) => r.status === "Absent").length, XCircle, "Attendance"],
            ["Hours attended", hoursAttended.toFixed(1), Clock3, "Attendance"],
            ["Remaining hours", remaining.toFixed(1), Clock3, "Subscriptions"],
            ["Certificates", by("certificate").length, FileBadge, "Certificates"],
            ["Assignments", by("assignment").length, ClipboardCheck, "Assignments"],
          ]
        : [
          ["Enrolled courses", by("course").length, BookOpen, "Courses"],
          [
            "Sessions attended",
            present.length +
              by("tally")
                .filter((t) => (student ? t.ref === me.id : parent))
                .reduce((n, t) => n + (t.present || 0), 0),
            CheckCircle,
            "Attendance",
          ],
          ["Remaining hours", remaining.toFixed(1), Clock3, "Subscriptions"],
          ["Certificates", by("certificate").length, FileBadge, "Certificates"],
        ];
  const kind = kinds[page];
  const AccountPage = accountPages[page];
  const FilePage = filePages[page]?.Page;
  const allowed = (action: string) => !d.blocked.includes(action);
  // Only administrators build courses; teachers see theirs read-only.
  const author = admin;
  const canBuild = () => admin;
  // Attempts and violations load on demand for the exam pages.
  const examPage = ["Quizzes", "Quiz attempts", "Reports"].includes(page);
  const quizAttempts = useRows("submission", rows, admin, examPage);
  const violationLog = useRows(
    "violation",
    rows,
    admin,
    page === "Exam proctoring",
  );
  const attendanceLog = useRows(
    "attendance",
    rows,
    admin,
    ["Session statistics", "Attendance", "Class file", "Classes and attendance", "Monthly attendance", "Secretariat work", "Teachers' follow-up"].includes(page),
  );
  const canAdd =
    !parent &&
    // Payments, class hours and announcements have their own page and form.
    !["payment", "subscription", "announcement"].includes(kind) &&
    allowed(kind) &&
    !!descriptors[kind] &&
    (!office || (secretary && ["enrollment", "guardian"].includes(kind))) &&
    (kind === "message" ||
      (student
        ? ["note", "goal", "ticket"].includes(kind)
        : teacher
          ? [
              "announcement",
              "resource",
              "session",
              "attendance",
              "assignment",
              "quiz",
              "evaluation",
              "lesson",
            ].includes(kind)
          : kind !== "ticket"));
  const people = ["Users", "Students", "Instructors", "Parents"].includes(page);
  const peopleRole =
    page === "Students"
      ? "student"
      : page === "Instructors"
        ? "teacher"
        : page === "Parents"
          ? "parent"
          : "";
  const match = (v: string) => v.toLowerCase().includes(query.toLowerCase());
  let list = by(kind).filter(
    (r) =>
      (page !== "My library" || r.file || r.url || r.format === "series") &&
      (!status || r.status === status) &&
      match(
        [
          r.title,
          r.status,
          r.program,
          r.body,
          r.email,
          name(r.student),
          name(r.teacher),
          course(r.course),
          r.country,
        ].join(" "),
      ),
  );
  const pagedMode = admin && pagedKinds.includes(kind),
    pagedKey = [kind, query, status, d.version].join("|");
  if (pagedMode)
    list = [
      ...(pagedRows.key === pagedKey ? pagedRows.rows : []),
      ...list.filter((r) => r.archived),
    ];
  if (kind === "notice") list = list.filter((r) => r.ref === me.id);
  // A learner's Quizzes page holds the general exams; a lesson's quiz is
  // taken inside the level's curriculum.
  if (kind === "quiz" && student && page === "Quizzes") list = list.filter((r) => !r.ref);
  if (kind === "session") list.sort((a, b) => a.start!.localeCompare(b.start!));
  const show = (m: string, x?: Row) => {
    dialog(m);
    focus(x);
    err("");
  };
  useEffect(() => {
    if (!pagedMode) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const { rows: page, total } = await api({
          action: "list",
          kind,
          query,
          status,
          offset: 0,
        });
        if (live) setPagedRows({ key: pagedKey, rows: page, total });
      } catch (e: any) {
        if (live) err(tx(e.message));
      }
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- pagedKey stands for the list, the search and the status
  }, [pagedMode, pagedKey]);
  // The administrator's dashboard figures, computed on the server.
  const [figures, setFigures] = useState<any>(null);
  useEffect(() => {
    if (!admin || page !== "Dashboard") return;
    let live = true;
    api({ action: "adminStats" })
      .then((f) => live && setFigures(f))
      .catch(() => live && setFigures(null));
    return () => {
      live = false;
    };
  }, [admin, page, d.version]);
  useEffect(() => {
    if (!admin || !memberId) return setPersonRows([]);
    let live = true;
    api({
      action: "list",
      kinds: pagedKinds,
      person: memberId,
      export: true,
      limit: 5000,
    })
      .then(({ rows: found }) => live && setPersonRows(found))
      .catch(() => live && setPersonRows([]));
    return () => {
      live = false;
    };
  }, [admin, memberId, d.version]);
  async function loadMore() {
    if (busy) return;
    wait(true);
    try {
      const { rows: more, total } = await api({
        action: "list",
        kind,
        query,
        status,
        offset: pagedRows.rows.length,
      });
      setPagedRows((x) => ({ ...x, rows: [...x.rows, ...more], total }));
    } catch (e: any) {
      err(tx(e.message));
    } finally {
      wait(false);
    }
  }
  async function exportAll() {
    if (!pagedMode) return csv(list, page);
    wait(true);
    try {
      const { rows: all } = await api({
        action: "list",
        kind,
        query,
        status,
        export: true,
        limit: 5000,
      });
      csv(all, page);
    } catch (e: any) {
      err(tx(e.message));
    } finally {
      wait(false);
    }
  }
  // The page the address names is drawn now: take the loading sign away.
  useEffect(() => {
    if (loaded) document.documentElement.removeAttribute("data-opening");
  }, [loaded]);
  // Each page has its own title in the browser tab (and in history). While
  // the page is still opening, the title would name the wrong one.
  useEffect(() => {
    if (document.documentElement.hasAttribute("data-opening")) return;
    const name = tx(page) + " · " + tx("UMA Academy");
    document.title = name;
    // On first load the page's own head is applied after this: set it again.
    const later = setTimeout(() => (document.title = name), 300);
    return () => clearTimeout(later);
  }, [page, loaded]);
  useEffect(() => {
    mount(true);
    function route() {
      let label = "";
      try {
        label = decodeURIComponent(location.hash.slice(1));
      } catch {}
      // Moved on from the page the tab was opened for: forget its ?open=.
      if (location.search && new URLSearchParams(location.search).get("open") !== label)
        history.replaceState(history.state, "", location.pathname + location.hash);
      // A class's own page (staff), opened in its own tab.
      if (label.startsWith("class/")) {
        selectClass(label.slice(6));
        setShortcut("");
        setPage("Class file");
        group("");
        toggle(false);
        dialog("");
        err("");
        window.scrollTo(0, 0);
        return;
      }
      // A person's full file (administrators), opened in its own tab.
      if (label.startsWith("person/")) {
        selectMember(label.slice(7));
        setShortcut("");
        setPage("Person file");
        group("");
        toggle(false);
        dialog("");
        err("");
        window.scrollTo(0, 0);
        return;
      }
      // The lesson board replaced the Teaching Studio; old links open it.
      if (label === "Teaching Studio") label = "Lesson board";
      // The administrator menu lists courses as shortcuts; older links to
      // Courses open All courses.
      if (
        label === "Courses" &&
        sections.some((a) => a[2].includes("All courses"))
      )
        label = "All courses";
      let g = sections.find((a) => a[2].includes(label));
      build(undefined);
      viewCourse(pendingView);
      pendingView = null;
      viewQuiz(null);
      const view =
        g && Object.hasOwn(courseViews, label) ? courseViews[label] : null;
      setShortcut(view == null ? "" : label);
      setCourseStatus(view && view !== "new" ? view : "");
      setPage(g ? (view == null ? label : "Courses") : "Dashboard");
      if (view === "new") build(null);
      setStudying((x) => (x?.preview ? null : x));
      group(g?.[0] || "");
      toggle(false);
      dialog("");
      filter("");
      limit("");
      peopleFilter("");
      err("");
      window.scrollTo(0, 0);
    }
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        collapse(false);
        toggle(true);
        setTimeout(() => input.current?.focus(), 80);
      }
      if (e.key === "Escape") {
        if (!leaveOk()) return;
        dialog("");
        toggle(false);
      }
    }
    route();
    addEventListener("hashchange", route);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("hashchange", route);
      removeEventListener("keydown", key);
    };
  }, [sections]);
  function go(label: string) {
    // An editor with unsaved changes asks before the page changes.
    if (!leaveOk()) return;
    location.hash = encodeURIComponent(label);
    toggle(false);
    search("");
  }
  // Load the next page of archived sessions and attendance, oldest first.
  async function loadOlder() {
    if (busy) return;
    wait(true);
    err("");
    try {
      const starts = older
        .filter((x) => x.kind === "session")
        .map((x) => x.start!)
        .sort();
      const { rows: page } = await api({
        action: "history",
        before: starts[0],
      });
      const sessions = page.filter((x: Row) => x.kind === "session");
      keepOlder((o) => [
        ...o,
        ...page.filter((x: Row) => !o.some((y) => y.id === x.id)),
      ]);
      if (sessions.length < 200) finishOlder(true);
    } catch (e: any) {
      err(tx(e.message));
    } finally {
      wait(false);
    }
  }
  // Resolves true once the change is saved, false when it was refused.
  async function send(p?: any): Promise<boolean> {
    if (busy) return false;
    wait(true);
    err("");
    try {
      // keepOpen: save without closing the open details (attendance).
      const keep = !!p?.keepOpen;
      const data = await api(
        p && !(p instanceof FormData) ? { ...p, keepOpen: undefined } : p,
      );
      if (p?.action === "logout") {
        location.assign("/login");
        return true;
      }
      update(data);
      if (p?.action === "buildCourse") {
        try {
          localStorage.removeItem("course-draft:" + (p.id || "new"));
        } catch {}
        if (p.stay) {
          // "Save as draft" keeps the builder open on the saved course.
          const saved = ((data?.rows || []) as Row[])
            .filter(
              (r) =>
                r.kind === "course" &&
                (p.id ? r.id === p.id : r.title === p.title.trim()),
            )
            .sort((a, b) => b.updated.localeCompare(a.updated))[0];
          build(saved || undefined);
        } else {
          build(undefined);
          filter("");
          limit("");
        }
      }
      if (!keep) dialog("");
      return true;
    } catch (e: any) {
      err(tx(e.message));
      return false;
    } finally {
      wait(false);
    }
  }
  function details(r: Row) {
    // A quiz may allow several attempts (0 means no limit).
    const used = tests.filter(
      (x) => x.ref === r.id && x.student === me.id,
    ).length;
    const limit = r.kind === "quiz" ? (r.maxAttempts ?? 1) : 1;
    const delivered = used > 0 && limit !== 0 && used >= limit;
    return (
      <div className="stack">
        <div className="row">
          <span className="tag">{r.kind}</span>
          <span className={"tag " + r.status}>{tx(r.status)}</span>
        </div>
        {r.kind === "course" && (
          <Outline
            course={r}
            lessons={by("lesson").filter((l) => l.course === r.id)}
          />
        )}
        {r.body && (
          <p className="pre" dir="auto">
            {r.body}
          </p>
        )}
        {r.kind === "lesson" && r.mode === "HTML" && r.file && (
          <HtmlLesson file={r.file} />
        )}
        {r.kind === "book" && r.format === "series" && (
          <a
            className="button primary"
            href={"/library/" + r.id}
            target="_blank"
            rel="noreferrer"
          >
            {tx("Open the books")} <ArrowUpRight />
          </a>
        )}
        {r.kind === "book" && (r.file || r.url) && r.format !== "series" && r.format !== "pack" && (
          // The book opens in its reader, an app of its own in a new tab.
          <a className="button primary" href={"/library/view/" + r.id} target="_blank" rel="noreferrer">
            {tx("Open the book")} <ArrowUpRight />
          </a>
        )}
        {r.questions?.length ? (
          <p>
            {r.questions.length} {tx("questions ·")} {r.mode || tx("Quiz")}
            {r.minutes ? " · " + r.minutes + " min" : ""}
            {r.pass != null ? " · pass " + r.pass + "%" : ""}{" "}
            {tx("· Automatic grading")}
          </p>
        ) : null}
        {r.questions?.length && staff ? (
          <QuizKey
            quiz={r}
            keyRow={by("quiz-key").find((x) => x.ref === r.id)}
          />
        ) : null}
        {[
          ["Student", name(r.student)],
          ["Instructor", name(r.teacher)],
          ["Course", course(r.course)],
          ["Email", r.email],
          ["Program", r.program],
          ["Country", r.country],
          ["Time zone", r.zone],
          ["Preferred time", r.kind === "booking" ? inZone(r) : r.period],
          ["Phone", r.kind === "booking" ? r.phone : ""],
          ["Who is learning", r.kind === "booking" ? tx(r.audience || "") : ""],
          ["Classroom", r.kind === "session" ? roomText(rows, r.room) || tx("No classroom yet") : ""],
          ["Start", dt(r.start)],
          ["End", dt(r.end)],
          ["Amount", r.amount != null ? "$" + r.amount : ""],
          ["Hours", r.hours],
          ["Access", r.mode],
          ["Score", r.score != null ? r.score + "/100" : ""],
          ["Feedback", r.level],
          ["From", name(r.author)],
          ["Created", dt(r.created)],
        ].map(([k, v]) =>
          v != null && v !== "" ? (
            <div className="pair" key={k}>
              <small>{tx(String(k))}</small>
              <b dir="auto">{v}</b>
            </div>
          ) : null,
        )}
        {r.kind === "evaluation" && (teacher || admin) && (
          <form
            className="stack evaluation-edit"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ok = await send({
                action: "editEvaluation",
                id: r.id,
                score: Number(f.get("score")),
                body: String(f.get("body") || ""),
              });
              if (ok) dialog("");
            }}
          >
            <h4>{tx("Edit the evaluation")}</h4>
            <label>
              {tx("Score")}
              <input name="score" type="number" min={0} max={100} required defaultValue={r.score} />
            </label>
            <label>
              {tx("Comment")}
              <textarea name="body" dir="auto" rows={3} maxLength={8000} defaultValue={r.body} />
            </label>
            <button className="primary" disabled={busy}>
              {tx("Save")}
            </button>
          </form>
        )}
        {r.kind === "session" && admin && (
          <a className="button" href={classLink(r.id)} target="_blank" rel="noreferrer">
            {tx("Open the class page")}
          </a>
        )}
        {r.kind === "session" && !r.archived && (teacher || admin) && (
          <SessionRoster
            session={r}
            rows={rows}
            users={users}
            busy={busy}
            send={send}
          />
        )}
        {r.series && (
          <small>
            {tx(
              "This class belongs to a weekly series. Changes apply to this date only.",
            )}
          </small>
        )}
        <div className="row">
          {r.url && r.kind !== "session" && r.status !== "Cancelled" && (
            <a className="button primary" href={r.url} target="_blank" rel="noreferrer">
              {tx("Open link")} <ArrowUpRight />
            </a>
          )}
          {r.file && r.kind !== "book" && (
            <a
              className="button primary"
              href={"/api/files/" + r.file}
              target="_blank"
              rel="noreferrer"
            >
              {tx("Open file")}
            </a>
          )}
          {r.archived ? (
            <small>{tx("Archived history · read-only")}</small>
          ) : (
            <>
              {allowed(r.kind) &&
                ((admin && ["course", "book"].includes(r.kind)) ||
                  (staff &&
                    [
                      "lesson",
                      "assignment",
                      "quiz",
                      "resource",
                      "announcement",
                      "session",
                    ].includes(r.kind))) && (
                  <button onClick={() => show("edit", r)}>
                    {tx("Edit details")}
                  </button>
                )}
              {r.kind === "session" &&
                (student || teacher) &&
                r.status === "Scheduled" &&
                Date.parse(r.start!) > today &&
                allowed(student ? "ticket" : "session") && (
                  <button onClick={() => show("requestTime", r)}>
                    {tx("Request new time")}
                  </button>
                )}
              {admin && r.mode === "Schedule request" && r.status === "New" && (
                <div className="stack">
                  <p>
                    {tx(
                      "Approval moves this session for all enrolled learners.",
                    )}
                  </p>
                  <button
                    onClick={() =>
                      send({ action: "reviewTime", id: r.id, approve: true })
                    }
                  >
                    {tx("Approve new time")}
                  </button>
                  <button
                    onClick={() =>
                      send({ action: "reviewTime", id: r.id, approve: false })
                    }
                  >
                    {tx("Decline request")}
                  </button>
                </div>
              )}
              {admin && r.mode !== "Schedule request" && statuses[r.kind] && (
                <button onClick={() => show("status", r)}>
                  {tx("Update status")}
                </button>
              )}
              {r.kind === "session" && staff && allowed("session") && (
                <button onClick={() => show("reschedule", r)}>
                  {tx("Reschedule")}
                </button>
              )}
              {r.kind === "quiz" &&
                staff &&
                allowed("quiz") &&
                !r.answered &&
                !tests.some((x) => x.ref === r.id) && (
                  <button onClick={() => show("editQuiz", r)}>
                    {translate(lang, "Edit questions")}
                  </button>
                )}
              {["assignment", "quiz"].includes(r.kind) &&
                student &&
                allowed("submission") &&
                (delivered ? (
                  <b>{tx("Submitted")}</b>
                ) : (
                  <button
                    className="primary"
                    onClick={() => show("submission", r)}
                  >
                    {used ? tx("Retake the quiz") : tx("Submit answer")}
                  </button>
                ))}
              {r.kind === "submission" && staff && allowed("grade") && (
                <button className="primary" onClick={() => show("grade", r)}>
                  {tx("Grade")}
                </button>
              )}
              {r.kind === "book" &&
                student &&
                allowed("order") &&
                !r.file &&
                !r.url &&
                (by("order").some(
                  (x) => x.ref === r.id && x.status === "Pending",
                ) ? (
                  <span>{tx("Awaiting approval")}</span>
                ) : (
                  <button
                    className="primary"
                    onClick={() =>
                      send({ action: "create", kind: "order", ref: r.id })
                    }
                  >
                    {tx("Request purchase · manual approval")}
                  </button>
                ))}
              {["message", "notice"].includes(r.kind) &&
                r.ref === me.id &&
                r.status === "Unread" && (
                  <button onClick={() => send({ action: "read", id: r.id })}>
                    {tx("Mark as read")}
                  </button>
                )}
              {((student &&
                ["assignment", "quiz"].includes(r.kind) &&
                !allowed("submission")) ||
                (student &&
                  r.kind === "book" &&
                  !r.url &&
                  !r.file &&
                  !allowed("order"))) && (
                <small>
                  {tx("This action is currently disabled by the academy.")}
                </small>
              )}
            </>
          )}
          {r.kind === "certificate" && (
            r.number ? r.status === "Issued" && <CertificateButton c={r} name={name(r.student)} /> : <button onClick={() => window.print()}>
              {tx("Print certificate")}
            </button>
          )}
          {r.email && (
            <a className="button" href={"mailto:" + r.email}>
              {tx("Email")}
            </a>
          )}
        </div>
      </div>
    );
  }
  const metrics = (
    <div className="metrics">
      {stats.map(([label, v, Icon, dest]) => (
        <button key={label} onClick={() => go(dest)}>
          <i>
            <Icon />
          </i>
          <span>
            <small>{tx(label)}</small>
            <strong suppressHydrationWarning>{v}</strong>
          </span>
          <ArrowUpRight />
        </button>
      ))}
    </div>
  );
  function queue(title: string, items: Row[], dest: string, empty: string) {
    return (
      <section className="panel">
        <div className="row between">
          <h2>{tx(title)}</h2>
          <button className="plain" onClick={() => go(dest)}>
            {tx("View all")} <ArrowUpRight />
          </button>
        </div>
        {!items.length ? (
          <div className="empty">
            <Inbox />
            <p>{tx(empty)}</p>
          </div>
        ) : (
          items.slice(0, 5).map((x) => (
            <button
              className="entry"
              key={x.id}
              onClick={() => show("details", x)}
            >
              <span>
                {x.kind === "session" ? rows.find((c) => c.kind === "course" && c.id === x.course)?.title || x.title : x.title}
                {/* The device's own time: known once the page is in the browser. */}
                <small>{x.start ? (loaded ? dt(x.start) : "\u00a0") : tx(x.program || x.kind)}</small>
              </span>
              {x.kind === "session" ? <RoomTag rows={rows} id={x.room} /> : <span className="tag">{tx(x.status)}</span>}
            </button>
          ))
        )}
      </section>
    );
  }
  const dashboard = (
    <div className="stack">
      <section className="banner">
        <div className="row">
          <i>
            <Sun />
          </i>
          <div>
            <span>{tx("WELCOME BACK")}</span>
            <h2>{me.name}</h2>
            <p>
              {admin
                ? tx("Academy administration")
                : office
                ? tx(accountant ? "Learners' fees and teachers' pay" : secretary ? "Student registration and daily follow-up" : "Your department's teachers and classes")
                : teacher
                  ? tx("Your courses and class activity")
                  : parent
                    ? tx("Your children's learning")
                    : tx("Your learning dashboard")}
            </p>
          </div>
        </div>
        {office ? (
        <div className="row">
          {(accountant ? ["Student fees", "Payroll"] : secretary ? ["Register a student", "Classes and attendance"] : ["Class visits", "Department teachers"]).map((x) => (
            <button key={x} onClick={() => go(x)}>
              {tx(x)} <ArrowUpRight />
            </button>
          ))}
        </div>
        ) : (
        <div className="row">
          <button
            onClick={() =>
              go(
                admin
                  ? "Classes and attendance"
                  : teacher
                    ? "Lesson board"
                    : parent
                      ? "Children"
                      : "My library",
              )
            }
          >
            {admin ? (
              <ClipboardCheck />
            ) : teacher ? (
              <Presentation />
            ) : (
              <BookMarked />
            )}
            {admin
              ? tx("Classes and attendance")
              : teacher
                ? tx("Lesson board")
                : parent
                  ? tx("My children")
                  : tx("My library")}
          </button>
          <button onClick={() => go(staff ? "Reports" : "Progress")}>
            <BarChart3 /> {staff ? tx("Reports") : tx("Progress")}
          </button>
        </div>
        )}
      </section>
      {metrics}
      {admin && figures && <AdminFigures f={figures} go={go} />}
      {admin && !figures && (
        // Its place is kept while the figures load, so nothing below jumps.
        <section className="panel stack figures-wait" aria-busy="true">
          <div className="row between">
            <h2>{tx("Quick figures")}</h2>
            <small>{tx("Last 30 days, unless stated")}</small>
          </div>
          <div className="figures">
            {Array.from({ length: 7 }, (_, i) => (
              <button key={i} type="button" disabled tabIndex={-1} aria-hidden="true">
                <small>&nbsp;</small>
                <strong>&nbsp;</strong>
                <span>&nbsp;</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {overdue > 0 && (
        <p className="notice-line">
          <Receipt /> {tx("Overdue fees")}: <bdi>{egp(overdue)}</bdi>
          <button type="button" onClick={() => go("Invoices")}>{tx("See the invoices")}</button>
        </p>
      )}
      {!!desk?.[1] && (
        <p className="notice-line">
          <ClipboardCheck /> {tx(desk[0])}: <b>{desk[1]}</b>
          <button type="button" onClick={() => go(desk[2])}>{tx("Open the list")}</button>
        </p>
      )}
      {accountant ? (
        <AccountHome rows={rows} go={go} />
      ) : office ? (
        <DayBoard rows={rows} users={users} attendance={attend} busy={busy} send={send} act={secretary} home />
      ) : (
      <>
      <div className="columns">
        {queue(
          admin
            ? "Placement requests"
            : teacher
              ? "Waiting for review"
              : "Upcoming sessions",
          admin
            ? pending
            : teacher
              ? tests.filter((r) => r.status === "Submitted")
              : upcoming,
          admin
            ? "Placement requests"
            : teacher
              ? "Submissions"
              : "Class schedule",
          admin
            ? "No new requests"
            : teacher
              ? "No work awaiting review"
              : "No upcoming classes",
        )}
        {queue(
          staff
            ? "Upcoming sessions"
            : parent
              ? "Assignments"
              : "My assignments",
          staff ? upcoming : by("assignment"),
          staff ? "Class schedule" : "Assignments",
          staff ? "No sessions scheduled" : "No assignments yet",
        )}
      </div>
      <div className="panel">
        <h2>{tx("Quick actions")}</h2>
        <div className="row">
          {(admin
            ? [
                "Users",
                "Courses",
                "Enrollments",
                "Class schedule",
                "Contact inbox",
              ]
            : teacher
              ? ["Class schedule", "Attendance", "Assignments", "Messages"]
              : parent
                ? ["Children", "Class schedule", "Attendance", "Payments"]
                : ["Courses", "Attendance", "Books", "Messages"]
          ).map((x) => (
            <button key={x} onClick={() => go(x)}>
              {tx(x)}
              <ArrowUpRight />
            </button>
          ))}
        </div>
      </div>
      </>
      )}
    </div>
  );
  const reports = (
    <div className="stack">
      <ReadingResults rows={rows} users={users} staff={staff} />
      {teacher ? (
        // A teacher's results: a card per level, opening its learners' marks.
        <LevelCards rows={rows} attempts={quizAttempts.rows} users={users} me={me} openAttempt={(a) => show("details", a)} />
      ) : (
        <LevelResults
          rows={rows}
          attempts={quizAttempts.rows}
          users={users}
          me={me}
          staff={staff}
        />
      )}
      {staff && (
        <section className="panel stack">
          <h2>{tx("Teaching hours")}</h2>
          {users
            .filter((x) => x.role === "teacher")
            .map((t) => (
              <div className="pair" key={t.id}>
                <b>{t.name}</b>
                {["Completed", "Scheduled"].map((status) => (
                  <span key={status}>
                    {tx(status)} ·{" "}
                    {(
                      by("session")
                        .filter(
                          (x) =>
                            x.teacher === t.id &&
                            x.status === status &&
                            !x.archived,
                        )
                        .reduce(
                          (n, x) =>
                            n + Date.parse(x.end!) - Date.parse(x.start!),
                          0,
                        ) /
                        3600000 +
                      by("tally")
                        .filter((x) => x.ref === t.id)
                        .reduce(
                          (n, x) =>
                            n +
                            ((status === "Completed"
                              ? x.completedMinutes
                              : x.scheduledMinutes) || 0) /
                              60,
                          0,
                        )
                    ).toFixed(2)}{" "}
                    {tx("h")}
                  </span>
                ))}
              </div>
            ))}
        </section>
      )}
      {metrics}
      <div className="panel">
        <div className="row between">
          <h2>{tx("Course activity")}</h2>
          <button
            onClick={() =>
              csv(
                rows.filter((x) =>
                  ["attendance", "submission", "evaluation"].includes(x.kind),
                ),
                "learning-report",
              )
            }
          >
            <Download />
            {tx("Export CSV")}
          </button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{tx("Course")}</th>
                <th>{tx("Enrolled")}</th>
                <th>{tx("Attended / marked")}</th>
                <th>{tx("Submissions")}</th>
                <th>{tx("Average score")}</th>
              </tr>
            </thead>
            <tbody>
              {by("course").map((c) => {
                let all = rows.filter((x) => x.course === c.id),
                  scores = all.filter((x) => x.score != null);
                return (
                  <tr key={c.id}>
                    <td>{c.title}</td>
                    <td>
                      {
                        all.filter(
                          (x) =>
                            x.kind === "enrollment" && x.status === "Active",
                        ).length
                      }
                    </td>
                    <td>
                      {
                        all.filter(
                          (x) =>
                            x.kind === "attendance" && came(x),
                        ).length
                      }{" "}
                      / {all.filter((x) => x.kind === "attendance").length}
                    </td>
                    <td>{all.filter((x) => x.kind === "submission").length}</td>
                    <td>
                      {scores.length
                        ? (
                            scores.reduce((v, x) => v + x.score!, 0) /
                            scores.length
                          ).toFixed(1) + "%"
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
  const directory = users.filter(
    (x) =>
      (!peopleRole || x.role === peopleRole) &&
      (!peopleType || x.role === peopleType) &&
      (!status || (x.enabled ? "Active" : "Disabled") === status) &&
      match(x.name + x.email),
  );
  const table = (
    <div className="scroll">
      {people ? (
        <table>
          <thead>
            <tr>
              <th>{tx("Name")}</th>
              {admin && <th>{tx("Email")}</th>}
              <th>{tx("Role")}</th>
              <th>{tx("Status")}</th>
              <th>{tx("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {directory.map((x) => (
              <tr key={x.id}>
                <td>{x.name}</td>
                {admin && <td>{x.email}</td>}
                <td>{x.role}</td>
                <td>
                  <span className="tag">
                    {x.enabled ? tx("Active") : tx("Disabled")}
                  </span>
                </td>
                <td>
                  <div className="row">
                    {admin ? (
                      <a
                        className="button"
                        href={personLink(x.id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {tx("Open file")}
                      </a>
                    ) : (
                      <button
                        onClick={() => {
                          selectMember(x.id);
                          show("profile");
                        }}
                      >
                        {tx("View profile")}
                      </button>
                    )}
                    {admin && x.id !== me.id && (
                      <button
                        disabled={busy}
                        onClick={() => send({ action: "toggle", id: x.id })}
                      >
                        {x.enabled ? tx("Disable") : tx("Enable")}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : list.length ? (
        <>
          <table>
            <thead>
              <tr>
                <th>{["placement", "booking"].includes(kind) ? tx("Learner") : tx("Title")}</th>
                <th>
                  {["placement", "booking"].includes(kind)
                    ? tx("Program & local time")
                    : tx("Details")}
                </th>
                <th>{tx("Status")}</th>
                <th>{["session", "booking"].includes(kind) ? tx("Starts") : tx("Updated")}</th>
                <th>{tx("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td dir="auto">
                    <b>{r.title}</b>
                    <small>{r.email || name(r.student) || r.program}</small>
                  </td>
                  <td>
                    {r.kind === "placement"
                      ? r.program + " · " + r.period + " · " + r.zone
                      : r.kind === "booking"
                      ? r.program + " · " + inZone(r) + " · " + r.zone
                      : r.kind === "guardian"
                        ? tx("Parent") + " · " + (name(r.ref) || me.name)
                        : r.amount != null
                          ? "$" + r.amount
                          : r.score != null
                            ? r.score + "/100"
                            : course(r.course) ||
                              name(r.teacher) ||
                              name(r.author) ||
                              r.kind}
                  </td>
                  <td>
                    <span className={"tag " + r.status}>{tx(r.status)}</span>
                  </td>
                  <td>{loaded ? dt(r.start || r.updated) : ""}</td>
                  <td>
                    <button
                      onClick={() => {
                        if (r.kind !== "notice") return show("details", r);
                        if (r.status === "Unread") send({ action: "read", id: r.id });
                        setOpenNotice(r);
                      }}
                    >
                      {tx("View")}
                    </button>
                    {admin && r.kind === "course" && (
                      <button
                        onClick={() => {
                          err("");
                          build(r);
                          window.scrollTo(0, 0);
                        }}
                      >
                        {tx("Build")}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pagedMode && (
            <div className="row between">
              <small>
                {pagedRows.rows.length} / {pagedRows.total}
              </small>
              {pagedRows.rows.length < pagedRows.total && (
                <button disabled={busy} onClick={loadMore}>
                  {tx("Load more")}
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="empty">
          <Inbox />
          <p>{tx("Nothing to show yet")}</p>
          {me.role === "student" &&
            ["Courses", "Curriculum", "Class schedule"].includes(page) && (
              <p>
                {tx("You are not enrolled in a course yet.")}{" "}
                <a
                  className="button primary"
                  href={(lang === "ar" ? "/ar" : "") + "/library/courses"}
                >
                  {tx("Browse courses")}
                </a>
              </p>
            )}
          {me.role === "student" && ["My library", "Books"].includes(page) && (
            <p>
              <a
                className="button primary"
                href={(lang === "ar" ? "/ar" : "") + "/library"}
              >
                {tx("Visit the library")}
              </a>
            </p>
          )}
        </div>
      )}
    </div>
  );
  return (
    <LangContext.Provider value={lang}>
      <Heavy.Provider value={heavy}>
      <div
        className={"shell " + (hide ? "hide " : "") + (mobile ? "mobile" : "")}
        dir={lang === "ar" ? "rtl" : "ltr"}
        lang={lang}
      >
        <button
          type="button"
          className="skip-link"
          onClick={() => document.getElementById("content")?.focus()}
        >
          {tx("Skip to content")}
        </button>
        {mobile && (
          <button
            className="scrim"
            onClick={() => toggle(false)}
            aria-label={tx("Close menu")}
          />
        )}
        <aside className="sidebar" aria-label={tx("Menu")}>
          <a href="/" className="logo" target="_blank" rel="noreferrer">
            <img src="/brand/mark-arch.webp" width={58} height={54} alt="" />
            <span className="logo-name">{tx("UMA Academy")}</span>
          </a>
          <div className="search">
            <Search />
            <input
              value={find}
              ref={input}
              onChange={(e) => search(e.target.value)}
              placeholder={tx("Search menu…")}
            />
            <kbd>⌘ K</kbd>
          </div>
          <nav aria-label={tx("Main menu")}>
            <button
              className={page === "Dashboard" ? "active" : ""}
              onClick={() => go("Dashboard")}
            >
              <LayoutDashboard />
              {tr("Dashboard")}
            </button>
            {sections.map(([label, Icon, groupPages], i) => {
              const items = groupPages.filter((x) => matchMenu(x, label, find));
              if (!items.length) return null;
              let open = !!find || menu === label;
              return (
                <Fragment key={label}>
                  {i === 0 && (
                    <h4>
                      {admin || office
                        ? tx("Academy operations")
                        : teacher
                          ? tx("Courses & content")
                          : parent
                            ? tx("Following your children")
                            : tx("My learning")}
                    </h4>
                  )}
                  {i === 5 && <h4>{tx("Engagement & reports")}</h4>}
                <div className={"nav-group" + (open ? " open" : "")}>
                  <button
                    aria-expanded={open}
                    className={groupPages.includes(page) ? "active" : ""}
                    onClick={() => group(open ? "" : label)}
                  >
                    <Icon />
                    {tr(label)}
                    <ChevronDown className={open ? "turn" : ""} />
                  </button>
                  {open &&
                    items.map((v) => (
                      <button
                        key={v}
                        className={
                          "sub " +
                          ((shortcut ? shortcut === v : page === v)
                            ? "active"
                            : "")
                        }
                        onClick={() => go(v)}
                      >
                        {tr(v)}
                        {v === "Create a new course" && (
                          <span className="wizard-badge">{tx("Wizard")}</span>
                        )}
                        {v === "Placement requests" && pending.length > 0 && (
                          <b>{pending.length}</b>
                        )}
                        {v === "Class bookings" && newBookings.length > 0 && (
                          <b>{newBookings.length}</b>
                        )}
                      </button>
                    ))}
                </div>
                </Fragment>
              );
            })}
          </nav>
          {["student", "parent"].includes(me.role) && (
            <div className="site-links">
              <a
                href={(lang === "ar" ? "/ar" : "") + "/library/courses"}
                target="_blank"
                rel="noreferrer"
              >
                <GraduationCap /> {tx("Browse courses")}
              </a>
            </div>
          )}
        </aside>
        <div className="workspace">
          <header className="toolbar">
            <button
              className="icon"
              aria-label={tx("Toggle navigation")}
              onClick={() =>
                innerWidth <= 880 ? toggle(!mobile) : collapse(!hide)
              }
            >
              <PanelLeft />
            </button>
            {preview && (
              <span className="tag">{tx("Preview · test data only")}</span>
            )}
            <div className="row">
              {parent && kids.length > 1 && (
                <select
                  aria-label={tx("Child")}
                  value={childId}
                  onChange={(e) => pickChild(e.target.value)}
                >
                  <option value="">{tx("All children")}</option>
                  {kids.map((k) => (
                    <option key={k.id} value={k.student}>
                      {name(k.student) || k.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                className="icon theme-toggle"
                aria-label={tr("Dark mode")}
                aria-pressed={dark}
                title={tr(dark ? "Light mode" : "Dark mode")}
                onClick={() => {
                  const next = dark ? "light" : "dark";
                  document.documentElement.setAttribute("data-theme", next);
                  try {
                    localStorage.setItem("ala-theme", next);
                  } catch {}
                  setDark(!dark);
                }}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              {/* The lesson board in one tap, for teachers and administrators. */}
              {(d.me.role === "teacher" || d.me.role === "admin") && (
                <button
                  className={"icon board-open" + (page === "Lesson board" ? " on" : "")}
                  aria-label={tr("Lesson board")}
                  title={tr("Lesson board")}
                  aria-current={page === "Lesson board" ? "page" : undefined}
                  // The board opens in its own tab, beside the dashboard.
                  onClick={() => window.open("/board", "_blank", "noopener")}
                >
                  <Presentation />
                </button>
              )}
              <button
                className="lang"
                aria-label={tr("Language")}
                onClick={() => {
                  const next = lang === "ar" ? "en" : "ar";
                  localStorage.setItem(storageKey, next);
                  document.cookie = "ala-lang=" + next + "; path=/; max-age=31536000; samesite=lax";
                  speak(next);
                }}
              >
                <abbr
                  className="lang-letter"
                  title={lang === "ar" ? "English" : "العربية"}
                >
                  {lang === "ar" ? "E" : "ع"}
                </abbr>
              </button>
              <a
                href="/"
                className="icon"
                title={tx("Visit website")}
                target="_blank"
                rel="noreferrer"
              >
                <Globe />
              </a>
              <a
                href={lang === "ar" ? "/ar/library" : "/library"}
                className="icon"
                title={tx("Library")}
                aria-label={tx("Library")}
                target="_blank"
                rel="noreferrer"
              >
                <LibraryBig />
              </a>
              {!staff && !office && (
                <a
                  href={(lang === "ar" ? "/ar" : "") + "/library/cart"}
                  className="icon cart-icon"
                  title={tx("Cart")}
                  aria-label={tx("Cart") + (cartCount ? " · " + cartCount : "")}
                >
                  <ShoppingCart />
                  {!!cartCount && <b>{cartCount}</b>}
                </a>
              )}
              <button
                title={tx("Refresh")}
                className="icon refresh-btn"
                onClick={() => send()}
                disabled={busy}
              >
                <RefreshCw />
              </button>
              <div className="dropdown-wrap">
                <button
                  title={tx("Notifications")}
                  className="icon"
                  aria-haspopup="true"
                  aria-expanded={headerMenu === "alerts"}
                  onClick={(e) => {
                    e.stopPropagation();
                    openMenu(headerMenu === "alerts" ? "" : "alerts");
                  }}
                >
                  <Bell />
                  {!!alerts.length && <b>{alerts.length}</b>}
                </button>
                {headerMenu === "alerts" && (
                  <div
                    className="dropdown alerts-menu"
                    role="menu"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <header className="row between">
                      <b>{tx("Notifications")}</b>
                      <small>
                        {alerts.length} {tx("unread")}
                      </small>
                    </header>
                    {!by("notice").filter((x) => x.ref === me.id).length ? (
                      <p className="empty">{tx("No notifications yet")}</p>
                    ) : (
                      by("notice")
                        .filter((x) => x.ref === me.id)
                        .slice(0, 8)
                        .map((n) => (
                          <button
                            key={n.id}
                            role="menuitem"
                            className={
                              "alert-item" +
                              (n.status === "Unread" ? " unread" : "")
                            }
                            onClick={() => {
                              if (n.status === "Unread") send({ action: "read", id: n.id });
                              openMenu("");
                              setOpenNotice(n);
                            }}
                          >
                            <span dir="auto">{n.title}</span>
                            {n.body && <small dir="auto">{n.body}</small>}
                            <small>{dt(n.created)}</small>
                          </button>
                        ))
                    )}
                    <button
                      className="plain see-all"
                      onClick={() => {
                        openMenu("");
                        go("Notifications");
                      }}
                    >
                      {tx("View all notifications")}
                    </button>
                  </div>
                )}
              </div>
              <div className="dropdown-wrap">
                <button
                  className="avatar"
                  title={tx("Account")}
                  aria-haspopup="true"
                  aria-expanded={headerMenu === "account"}
                  onClick={(e) => {
                    e.stopPropagation();
                    openMenu(headerMenu === "account" ? "" : "account");
                  }}
                >
                  {myPhoto ? <img src={myPhoto} alt="" /> : me.name[0]}
                </button>
                {headerMenu === "account" && (
                  <div
                    className="dropdown account-menu"
                    role="menu"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <header>
                      <b>{me.name}</b>
                      <small>
                        <bdi>{me.email}</bdi> · {tx(me.role)}
                      </small>
                    </header>
                    {(
                      [
                        ["Settings", "My profile", UserRound],
                        ["Notifications", "Notifications", Bell],
                        ["Help center", "Help center", LifeBuoy],
                      ] as [string, string, any][]
                    ).map(([target, label, Icon]) => (
                      <button
                        key={target}
                        role="menuitem"
                        onClick={() => {
                          openMenu("");
                          go(target);
                        }}
                      >
                        <Icon /> {tx(label)}
                      </button>
                    ))}
                    <button
                      role="menuitem"
                      className="danger"
                      onClick={() => send({ action: "logout" })}
                    >
                      <LogOut /> {tx("Sign out")}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>
          <main className="content" id="content" tabIndex={-1}>
            <div className="crumb">
              <i>
                <LayoutDashboard />
              </i>
              <h1>{tr(shortcut || page)}</h1>
              <small>
                {tx("Home")} / {tr(shortcut || page)}
              </small>
              {["Attendance", "Class schedule"].includes(page) && (
                <button disabled={busy || olderDone} onClick={loadOlder}>
                  {olderDone
                    ? tx("No older history")
                    : tx("Show older history")}
                </button>
              )}
              {author &&
                page === "Courses" &&
                building === undefined &&
                !(canAdd && admin) && (
                  <button className="primary" onClick={() => build(null)}>
                    <Plus />
                    {tx("Create a new course")}
                  </button>
                )}
              {canAdd && building === undefined && (
                <button
                  className="primary"
                  onClick={() =>
                    author && kind === "course" ? build(null) : show(kind)
                  }
                >
                  <Plus />
                  {kind === "course"
                    ? tx("Create a new course")
                    : kind === "message"
                      ? tx("New message")
                      : kind === "attendance"
                        ? tx("Record attendance")
                        : tx("Add " + kind)}
                </button>
              )}
              {people && admin && (
                <button className="primary" onClick={() => show("account")}>
                  <Plus />
                  {tx("Add user")}
                </button>
              )}
            </div>
            {error && !modal && <p role="alert">{error}</p>}
            {page === "Class schedule" && teacher && (
              <TeacherClasses
                rows={rows}
                users={users}
                me={me}
                busy={busy}
                send={send}
              />
            )}
            {page === "Class schedule" && student && (
              <StudentClasses rows={rows} />
            )}
            {studying?.preview &&
            rows.some((r) => r.kind === "course" && r.id === studying.course) ? (
              <CoursePlayer
                key={"preview-" + studying.course}
                course={rows.find((r) => r.kind === "course" && r.id === studying.course)!}
                rows={rows}
                me={me}
                lessonId={studying.lesson}
                busy={busy}
                send={send}
                preview
                open={(lesson) => setStudying({ ...studying, lesson })}
                back={() => {
                  setStudying(null);
                  if (innerWidth > 880) collapse(false);
                }}
                goTo={(label) => {
                  setStudying(null);
                  collapse(false);
                  go(label);
                }}
              />
            ) : author && page === "Courses" && building !== undefined ? (
              <CourseBuilder
                key={(building?.id || "new") + (building?.updated || "")}
                me={me.id}
                admin={admin}
                course={building}
                users={users}
                rows={rows}
                busy={busy}
                send={send}
                cancel={() => {
                  build(undefined);
                  err("");
                }}
              />
            ) : page === "Dashboard" ? (
              dashboard
            ) : admin && Object.hasOwn(reportPages, page) ? (
              <ReportsPage initial={reportPages[page]} />
            ) : page === "Integrations" && admin ? (
              <Integrations rows={rows} update={update} />
            ) : page === "Menus & navigation" && admin ? (
              <Needs group="site">
                <MenuEditor rows={rows} update={update} />
              </Needs>
            ) : page === "Site settings" && admin ? (
              <SiteSettings rows={rows} update={update} go={go} />
            ) : page === "Design & appearance" && admin ? (
              <BrandStudio rows={rows} update={update} />
            ) : page === "Offer popup" && admin ? (
              <PromoAdmin rows={rows as any} busy={busy} send={send} />
            ) : page === "Announcement bar" && admin ? (
              <SiteBar rows={rows} busy={busy} send={send} />
            ) : page === "Website Studio" || page === "Blog posts" ? (
              <Needs group="site">
                <Builder
                  key={page}
                  posts={page === "Blog posts"}
                  rows={rows}
                  update={update}
                />
              </Needs>
            ) : page === "Invoices" && (student || parent) ? (
              <MyInvoices rows={rows.filter(forChild)} users={users} />
            ) : page === "Payments" ? (
              <PaymentsPage rows={rows} users={d.users} me={me} busy={busy} send={send} />
            ) : page === "Subscriptions" ? (
              <SubscriptionsPage rows={rows} users={d.users} me={me} />
            ) : page === "Person file" && admin ? (
              (() => {
                const who = d.users.find((x) => x.id === memberId);
                return who ? (
                  <PersonFile
                    person={who}
                    users={d.users}
                    rows={[...rows, ...personRows]}
                    busy={busy}
                    send={send}
                    show={(r) => show("details", r)}
                    message={
                      who.id !== me.id && who.enabled
                        ? () =>
                            show("message", {
                              id: who.id,
                              kind: "recipient",
                              title: who.name,
                              author: "",
                              created: "",
                              updated: "",
                              status: "",
                            })
                        : undefined
                    }
                  />
                ) : (
                  <p className="empty">{tx("Account not found")}</p>
                );
              })()
            ) : page === "Announcements" ? (
              <AnnouncementsPage rows={rows as any} users={users as any} me={me as any} busy={busy} send={send} />
            ) : page === "Community feed" ? (
              <FeedPage rows={rows as any} users={users as any} me={me as any} busy={busy} send={send} />
            ) : page === "Lesson board" && (me.role === "student" || parent) ? (
              <SharedBoards rows={rows as any} users={users as any} />
            ) : page === "Lesson board" && (teacher || admin) ? (
              <LessonBoard lang={lang} user={me.id} embedded />
            ) : page === "Reports" || page === "Progress" ? (
              reports
            ) : (page === "Administration files" && admin) ||
              (page === "Teachers' files" && admin) ||
              (page === "My files" && teacher) ? (
              <FileStorage
                key={page}
                root={
                  page === "Administration files"
                    ? "admin"
                    : page === "Teachers' files"
                      ? "teachers"
                      : "mine"
                }
                rows={rows}
                users={users}
                me={me}
                busy={busy}
                send={send}
              />
            ) : page === "Teacher monitoring" && admin ? (
              <div className="stack">
                <TeacherMonitor rows={rows} users={users} />
                <RoomCheck rows={rows} users={users} />
              </div>
            ) : page === "Class file" && staff ? (
              <ClassFile id={classId} rows={rows} attendance={attendanceLog.rows} users={d.users} />
            ) : page === "Attendance" && admin ? (
              <div className="stack">
                <CourseAttendance rows={rows} attendance={attendanceLog.rows} users={d.users} />
                <details className="panel">
                  <summary>{tx("All attendance records")}</summary>
                  {table}
                </details>
              </div>
            ) : page === "Enrollments" && admin ? (
              <div className="stack">
                <EnrollmentsBoard rows={rows} users={d.users} />
                <details className="panel">
                  <summary>{tx("Manage enrolment records")}</summary>
                  {table}
                </details>
              </div>
            ) : page === "Groups" && admin ? (
              <LiveCourses rows={rows} users={users} busy={busy} send={send} />
            ) : page === "Session statistics" && staff ? (
              <LiveSessions
                rows={rows}
                attendance={attendanceLog.rows}
                users={users}
                me={me}
              />
            ) : filePages[page]?.roles.includes(me.role as Role) ? (
              <FilePage rows={rows.filter(parent ? forChild : () => true)} users={users} me={me} busy={busy} send={send} attendance={attendanceLog.rows} mail={d.mail} />
            ) : accountPages[page] && (admin || accountant) ? (
              <AccountPage rows={rows} users={users} me={me} busy={busy} send={send} />
            ) : page === "Classes and attendance" && (admin || (office && !accountant)) ? (
              <DayBoard rows={rows} users={users} attendance={attendanceLog.rows} busy={busy} send={send} act={admin || secretary} />
            ) : page === "Classrooms" && admin ? (
              <Rooms rows={rows} users={users} busy={busy} send={send} />
            ) : page === "Classrooms today" && secretary ? (
              <Rooms rows={rows} users={users} busy={busy} />
            ) : page === "Register a student" && (admin || secretary) ? (
              <RegisterStudent rows={rows} users={users} admin={admin} busy={busy} send={send} />
            ) : page === "Secretariat work" && admin ? (
              <SecretariatWork rows={rows} users={users} attendance={attendanceLog.rows} />
            ) : page === "Departments" && admin ? (
              <Departments rows={rows} users={users} busy={busy} send={send} />
            ) : page === "Department teachers" && head ? (
              <HeadTeachers rows={rows} users={users} attendance={attend} />
            ) : page === "Class visits" && head ? (
              <HeadVisits rows={rows} users={users} me={me} busy={busy} send={send} />
            ) : page === "Help center" ? (
              <Help role={me.role} />
            ) : page === "Settings" ? (
              <Profile rows={rows} me={me} busy={busy} send={send} go={go} />
            ) : page === "Roles & Permissions" ? (
              <div className="panel stack">
                <h2>
                  <ShieldCheck /> {tx("Account access")}
                </h2>
                {sectionsForRoles.map(([k, v]) => (
                  <div className="pair" key={k}>
                    <b>
                      {tx(k)} ·{" "}
                      {users.filter((x) => x.role === k && x.enabled).length}
                    </b>
                    <span>{tx(v)}</span>
                  </div>
                ))}
                <button onClick={() => go("Users")}>
                  {tx("Manage active accounts")}
                </button>
                <div className="columns permission-grid">
                  {(["teacher", "student"] as const).map((role) => {
                    const rule = by("permissions").find((x) => x.ref === role);
                    return (
                      <Permissions
                        key={rule?.id || role}
                        role={role}
                        rule={rule}
                        send={send}
                        busy={busy}
                      />
                    );
                  })}
                </div>
              </div>
            ) : (page === "Books" || page === "Add a book") && admin ? (
              <BooksAdmin
                key={page}
                rows={rows}
                busy={busy}
                send={send}
                start={page === "Add a book"}
              />
            ) : page === "Co-instructors" && admin ? (
              <TeamManager
                rows={rows}
                users={users}
                me={me}
                busy={busy}
                send={send}
              />
            ) : page === "Earnings" && (admin || teacher) ? (
              <div className="stack">
                {teacher && <MyPayslips rows={rows} me={me} busy={busy} send={send} />}
                <Earnings
                  rows={rows}
                  users={users}
                  me={me}
                  busy={busy}
                  send={send}
                />
              </div>
            ) : page === "Payout requests" && admin ? (
              <div className="stack">
              <TeacherInvoices rows={rows} users={users} busy={busy} send={send} />
              <Payouts
                rows={rows}
                users={users}
                me={me}
                busy={busy}
                send={send}
              />
              </div>
            ) : page === "Affiliate links" && admin ? (
              <Affiliates
                rows={rows}
                users={users}
                me={me}
                busy={busy}
                send={send}
              />
            ) : page === "Discussions" || page === "Lesson comments" ? (
              <Discussions
                key={page}
                lessonsOnly={page === "Lesson comments"}
                rows={rows}
                users={users}
                me={me}
                busy={busy}
                send={send}
              />
            ) : page === "Reviews" ? (
              <Reviews
                rows={rows}
                users={users}
                me={me}
                busy={busy}
                send={send}
              />
            ) : page === "FAQ" ? (
              <Faq rows={rows} users={users} me={me} busy={busy} send={send} />
            ) : (page === "Bundles" || page === "Learning paths") && admin ? (
              <OffersManager
                key={page}
                mode={page === "Bundles" ? "Bundle" : "Path"}
                rows={rows}
                busy={busy}
                send={send}
              />
            ) : page === "Coupons" && admin ? (
              <CouponsAdmin rows={rows} busy={busy} send={send} />
            ) : page === "Question bank" && admin ? (
              <Needs group="banks">
                <QuestionBank rows={rows} busy={busy} send={send} />
              </Needs>
            ) : page === "Quizzes" && admin ? (
              quizView &&
              rows.some((r) => r.kind === "quiz" && r.id === quizView.id) ? (
                <QuizView
                  quiz={rows.find(
                    (r) => r.kind === "quiz" && r.id === quizView.id,
                  )!}
                  page={quizView.page}
                  go={(p) => viewQuiz({ id: quizView.id, page: p })}
                  back={() => viewQuiz(null)}
                  rows={rows}
                  attempts={quizAttempts.rows}
                  users={users}
                  busy={busy}
                  send={send}
                  reload={quizAttempts.reload}
                />
              ) : (
                <QuizzesManager
                  rows={rows}
                  attempts={quizAttempts.rows}
                  open={(q, p) => viewQuiz({ id: q.id, page: p })}
                  create={() => show("quiz")}
                />
              )
            ) : page === "Quiz attempts" && admin ? (
              <AttemptsManager
                rows={rows}
                attempts={quizAttempts.rows}
                users={users}
                busy={busy}
                send={send}
                reload={quizAttempts.reload}
              />
            ) : page === "Exam proctoring" && admin ? (
              <ProctoringManager
                rows={rows}
                violations={violationLog.rows}
                users={users}
                busy={busy}
                send={send}
              />
            ) : page === "Units and lessons" && admin ? (
              <LessonsManager
                rows={rows}
                busy={busy}
                send={send}
                openCourse={(c) => {
                  pendingView = { mode: "units", id: c.id };
                  go("All courses");
                }}
              />
            ) : page === "Courses" &&
              admin &&
              courseView &&
              rows.some(
                (r) => r.kind === "course" && r.id === courseView.id,
              ) ? (
              (() => {
                const c = rows.find(
                  (r) => r.kind === "course" && r.id === courseView.id,
                )!;
                return courseView.mode === "units" ? (
                  <UnitsManager
                    course={c}
                    rows={rows}
                    busy={busy}
                    send={send}
                    back={() => viewCourse({ mode: "details", id: c.id })}
                    view={() => viewCourse({ mode: "details", id: c.id })}
                  />
                ) : (
                  <CourseDetails
                    course={c}
                    rows={rows}
                    users={users}
                    busy={busy}
                    send={send}
                    back={() => viewCourse(null)}
                    edit={() => {
                      err("");
                      build(c);
                      window.scrollTo(0, 0);
                    }}
                    units={() => viewCourse({ mode: "units", id: c.id })}
                    announce={() => go("Announcements")}
                    study={() => {
                      setStudying({ course: c.id, preview: true });
                      if (innerWidth > 880) collapse(true);
                      window.scrollTo(0, 0);
                    }}
                  />
                );
              })()
            ) : [
                "Courses",
                "Curriculum",
                "Courses in progress",
                "Completed courses",
                "Recommended for you",
                "Browse courses",
              ].includes(page) && student ? (
              studying &&
              rows.some((r) => r.kind === "course" && r.id === studying.course) ? (
                <CoursePlayer
                  key={studying.course}
                  course={rows.find((r) => r.kind === "course" && r.id === studying.course)!}
                  rows={rows}
                  me={me}
                  lessonId={studying.lesson}
                  busy={busy}
                  send={send}
                  take={(r) => show("submission", r)}
                  open={(lesson) => setStudying({ ...studying, lesson })}
                  back={() => {
                    setStudying(null);
                    if (innerWidth > 880) collapse(false);
                  }}
                  goTo={(label) => {
                    setStudying(null);
                    collapse(false);
                    go(label);
                  }}
                />
              ) : (
                <MyCourses
                  key={page}
                  initial={
                    (
                      {
                        "Courses in progress": "In progress",
                        "Completed courses": "Completed",
                        "Recommended for you": "Recommended",
                        "Browse courses": "Browse",
                      } as Record<string, string>
                    )[page] || "All"
                  }
                  goTo={go}
                  send={send}
                  rows={rows}
                  users={users}
                  me={me}
                  study={(course, lesson) => {
                    setStudying({ course, lesson });
                    if (innerWidth > 880) collapse(true);
                  }}
                />
              )
            ) : page === "Courses" && staff ? (
              <CourseGallery
                study={(r) => {
                  setStudying({ course: r.id, preview: true });
                  if (innerWidth > 880) collapse(true);
                  window.scrollTo(0, 0);
                }}
                key={courseStatus}
                initialStatus={courseStatus}
                create={admin ? () => go("Create a new course") : undefined}
                rows={rows}
                canEdit={canBuild}
                open={admin ? (r) => viewCourse({ mode: "details", id: r.id }) : undefined}
                edit={(r) => {
                  err("");
                  build(r);
                  window.scrollTo(0, 0);
                }}
              />
            ) : (
              <div className="panel stack">
                {page === "Placement requests" && admin && (
                  // Who receives new placement requests (the academy director).
                  <div className="row placement-owner">
                    <label className="row">
                      <b>{tx("Placement requests go to")}</b>
                      <select
                        aria-label={tx("Placement requests go to")}
                        disabled={busy}
                        value={
                          rows.find((r) => r.kind === "setting" && r.title === "Placement owner")?.ref || ""
                        }
                        onChange={(e) => send({ action: "setPlacementOwner", user: e.target.value })}
                      >
                        <option value="">{tx("All administrators")}</option>
                        {users
                          .filter((u) => u.role === "admin" && u.enabled)
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} · {u.email}
                            </option>
                          ))}
                      </select>
                    </label>
                    <small className="muted">
                      {tx("They get a notice and an email for each new request.")}
                    </small>
                  </div>
                )}
                <div className="row">
                  <div className="search">
                    <Search />
                    <input
                      placeholder={"Search " + page.toLowerCase()}
                      value={query}
                      onChange={(e) => filter(e.target.value)}
                    />
                  </div>
                  {people && admin && (
                    <>
                      {!peopleRole && (
                        <select
                          aria-label={tx("Filter role")}
                          value={peopleType}
                          onChange={(e) => peopleFilter(e.target.value)}
                        >
                          <option value="">{tx("All roles")}</option>
                          <option value="student">{tx("Student")}</option>
                          <option value="teacher">{tx("Instructor")}</option>
                          <option value="parent">{tx("Parent")}</option>
                          <option value="secretary">{tx("Secretary")}</option>
                          <option value="head">{tx("Head of department")}</option>
                          <option value="accountant">{tx("Accountant")}</option>
                          <option value="admin">{tx("Administrator")}</option>
                        </select>
                      )}
                      <select
                        aria-label={tx("Account status")}
                        value={status}
                        onChange={(e) => limit(e.target.value)}
                      >
                        <option value="">{tx("All statuses")}</option>
                        <option value="Active">{tx("Active")}</option>
                        <option value="Disabled">{tx("Disabled")}</option>
                      </select>
                      <button
                        disabled={!directory.length}
                        onClick={() =>
                          csv(
                            directory.map((x) => ({
                              kind: x.role,
                              title: x.name,
                              status: x.enabled ? "Active" : "Disabled",
                              email: x.email,
                              id: x.id,
                              author: "",
                              created: "",
                              updated: "",
                            })),
                            page,
                          )
                        }
                      >
                        <Download />
                        {tx("Export CSV")}
                      </button>
                    </>
                  )}
                  {!people && (
                    <>
                      <select
                        aria-label={tx("Filter status")}
                        value={status}
                        onChange={(e) => limit(e.target.value)}
                      >
                        <option value="">{tx("All statuses")}</option>
                        {[
                          ...new Set(
                            [
                              ...(pagedMode ? pagedStatuses[kind] || [] : []),
                              ...list.map((x) => x.status),
                            ].filter(Boolean),
                          ),
                        ].map((x) => (
                          <option key={x} value={x}>
                            {tx(x)}
                          </option>
                        ))}
                      </select>
                      <button
                        disabled={!list.length || busy}
                        onClick={exportAll}
                      >
                        <Download />
                        {tx("Export CSV")}
                      </button>
                    </>
                  )}
                </div>
                {kind === "subscription" && student && (
                  <b>
                    {tx("Remaining class hours ·")} {remaining.toFixed(1)}
                  </b>
                )}
                {kind === "order" && (
                  <small>
                    {tx("Manual verification only. No card is charged here.")}
                  </small>
                )}
                {kind === "guardian" && parent &&
                  (childId ? [childId] : [...new Set(kids.map((k) => k.student!))]).map((id) => (
                    <ChildReport key={id} child={id} rows={rows as any} users={users as any} go={go} open={(r) => show("details", r)} />
                  ))}
                {kind === "session" && page === "Class schedule" && <ScheduleCards rows={rows as any} users={users as any} staff={staff} busy={busy} send={send} open={(r) => show("details", r)} />}
                {kind === "session" && page === "Class schedule" && <WeekCalendar rows={rows as any} users={users as any} open={(r) => show("details", r)} showTeacherFilter={admin || office} />}
                {kind === "book" && page === "My library" && (student || parent) && <MyShelf books={list} />}
                {kind === "book" && page === "My library" && (student || parent) ? null : kind === "session" && loaded ? (
                  <Calendar sessions={list} place={(r) => roomText(rows, r.room)} show={(r) => show("details", r)}>
                    {table}
                  </Calendar>
                ) : (
                  table
                )}
              </div>
            )}
          </main>
        </div>
        {openNotice && (
          <div className="shade" onClick={() => setOpenNotice(null)}>
            <section className="dialog notice-card" role="dialog" aria-modal="true" aria-labelledby="notice-card-title" onClick={(e) => e.stopPropagation()}>
              <header className="row between">
                <span className="notice-card-ic">
                  <Bell />
                </span>
                <button type="button" className="icon" aria-label={tx("Close")} onClick={() => setOpenNotice(null)}>
                  <X />
                </button>
              </header>
              <h2 id="notice-card-title" dir="auto">{tx(openNotice.title.split(" · ")[0])}{openNotice.title.includes(" · ") ? " · " + openNotice.title.split(" · ").slice(1).join(" · ") : ""}</h2>
              {openNotice.body && <p dir="auto">{openNotice.body.split(" · ").map((x) => /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(x) ? dt(x) : /^\d+ classes$/.test(x) ? parseInt(x) + " " + tx("classes") : tx(x)).join(" · ")}</p>}
              <small className="muted">{dt(openNotice.created)}</small>
              <div className="row">
                {noticeGoes(openNotice) ? (
                  <button
                    type="button"
                    className="primary"
                    onClick={() => {
                      const g = noticeGoes(openNotice)!;
                      setOpenNotice(null);
                      go(g.page);
                    }}
                  >
                    {tx(noticeGoes(openNotice)!.label)} <ArrowUpRight />
                  </button>
                ) : (
                  <small className="muted">{tx("This notice is for your information; nothing to do.")}</small>
                )}
                <button type="button" onClick={() => setOpenNotice(null)}>
                  {tx("Close")}
                </button>
              </div>
            </section>
          </div>
        )}
        {modal && (
          <div className="shade" onClick={() => leaveOk() && dialog("")}>
            <section
              className={
                "dialog " + (item?.kind === "certificate" ? "certificate" : "")
              }
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="row between">
                <h2>
                  {modal === "details"
                    ? item?.title
                    : modal === "status"
                      ? tx("Update status")
                      : modal === "account"
                        ? tx("New account")
                        : modal === "grade"
                          ? tx("Grade submission")
                          : modal === "submission"
                            ? tx("Submit answer")
                            : modal === "editQuiz"
                              ? translate(lang, "Edit questions")
                              : lang === "ar"
                                ? tx("Add " + modal)
                                : modal[0].toUpperCase() + modal.slice(1)}
                </h2>
                <button
                  className="icon"
                  aria-label={tx("Close")}
                  onClick={() => leaveOk() && dialog("")}
                >
                  <X />
                </button>
              </div>
              {item?.kind === "certificate" && (
                <img
                  width="85"
                  src="/v18/logo.png"
                  alt={tx("UMA Academy")}
                />
              )}
              {error && <p role="alert">{error}</p>}
              {modal === "profile" && person ? (
                <Member
                  person={person}
                  admin={admin}
                  rows={admin ? [...rows, ...personRows] : rows}
                  show={(r) => show("details", r)}
                  busy={busy}
                  send={send}
                  message={
                    allowed("message") && person.id !== me.id && person.enabled
                      ? () =>
                          show("message", {
                            id: person.id,
                            kind: "recipient",
                            title: person.name,
                            author: "",
                            created: "",
                            updated: "",
                            status: "",
                          })
                      : undefined
                  }
                />
              ) : modal === "details" && item ? (
                details(item)
              ) : (
                <Form
                  key={modal}
                  action={modal}
                  record={item}
                  data={d}
                  send={send}
                  busy={busy}
                  role={peopleRole}
                />
              )}
            </section>
          </div>
        )}
      </div>
      </Heavy.Provider>
    </LangContext.Provider>
  );
}
function matchMenu(x: string, l: string, v: string) {
  // Match the English label and the label in the active interface language.
  return (x + l + tx(x) + tx(l)).toLowerCase().includes(v.toLowerCase());
}
const sectionsForRoles = [
  ["admin", "People, billing, publication and course administration"],
  ["teacher", "Assigned courses, enrolled learners, grading and attendance"],
  ["student", "Own enrollments, submissions, progress and library"],
  ["secretary", "Registering learners and their files, classes, attendance and teachers' arrival; no money, exams or messages"],
  ["accountant", "Learners' fees, invoices and payments, and teachers' pay by contract; no marks, exams or messages"],
  ["head", "The teachers and classes of their department, learners' levels, monthly results, class visits, and changes to the timetable"],
  [
    "parent",
    "Linked children's schedule, attendance, results and billing, read-only",
  ],
];

// The administrator's quick figures: money, learners, contact with learners
// and whether teachers held their classes (the last 30 days).
function AdminFigures({ f, go }: { f: any; go: (page: string) => void }) {
  const money = Object.entries(f.revenue as Record<string, { total: number; month: number }>);
  const due = f.teachers.reduce((n: number, t: any) => n + t.due, 0),
    held = f.teachers.reduce((n: number, t: any) => n + t.held, 0);
  const contacted = f.teachers.filter((t: any) => t.messages > 0).length;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + "%" : "—");
  const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const tiles: [string, string, string, string][] = [
    [
      "Revenue this month",
      money.length ? money.map(([c, v]) => fmt(v.month) + " " + c).join(" + ") : "0",
      money.length ? tx("Total") + ": " + money.map(([c, v]) => fmt(v.total) + " " + c).join(" + ") : "",
      "Payments",
    ],
    ["Active students", String(f.students.active), tx("of") + " " + f.students.total, "Students"],
    ["Stopped students", String(f.students.stopped), tx("No active course or subscription"), "Students"],
    ["Messages to students", String(f.messages.toStudents), f.messages.fromTeachers + " " + tx("from teachers") + " · 30 " + tx("days"), "Messages"],
    ["Teachers in contact", contacted + " / " + f.teachers.length, tx("Sent a message to a student · 30 days"), "Teacher monitoring"],
    ["Classes held by teachers", pct(held, due), held + " / " + due + " · " + tx("Missed") + " " + (due - held), "Session statistics"],
    ["Student attendance", pct(f.attendance.present, f.attendance.marked), f.attendance.present + " / " + f.attendance.marked + " · 30 " + tx("days"), "Attendance"],
  ];
  return (
    <section className="panel stack">
      <div className="row between">
        <h2>{tx("Quick figures")}</h2>
        <small>{tx("Last 30 days, unless stated")}</small>
      </div>
      <div className="figures">
        {tiles.map(([k, v, sub, dest]) => (
          <button key={k} onClick={() => go(dest)}>
            <small>{tx(k)}</small>
            <strong dir="ltr">{v}</strong>
            <span>{sub}</span>
          </button>
        ))}
      </div>
      {!!f.teachers.length && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{tx("Teacher")}</th>
                <th>{tx("Classes due")}</th>
                <th>{tx("Held")}</th>
                <th>{tx("Missed")}</th>
                <th>{tx("Rate")}</th>
                <th>{tx("Messages to students")}</th>
              </tr>
            </thead>
            <tbody>
              {f.teachers.map((t: any) => (
                <tr key={t.id}>
                  <td>
                    <a href={personLink(t.id)} target="_blank" rel="noreferrer" dir="auto">
                      {t.name}
                    </a>
                  </td>
                  <td>{t.due}</td>
                  <td>{t.held}</td>
                  <td>{t.due - t.held}</td>
                  <td>
                    <span className={"tag " + (t.due && t.held / t.due < 0.8 ? "off" : "ok")}>{pct(t.held, t.due)}</span>
                  </td>
                  <td>{t.messages}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
