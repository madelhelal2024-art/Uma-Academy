import { test } from "node:test";
import assert from "node:assert/strict";
import { view, operate, record } from "../lib/domain.ts";
import { normalize, prepareQuestions, gradeAnswers } from "../lib/assessment.ts";

function world() {
  const users = [
    "admin",
    "teacher",
    "teacher",
    "student",
    "student",
    "student",
  ].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Test " + i,
    email: "t" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  const [admin, teacher, other, student, second, outsider] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  const create = (u, kind, p) => {
    run(u, { action: "create", kind, ...p });
    return s.rows.find((r) => r.kind === kind);
  };
  const course = create(admin, "course", {
    program: "Arabic Language",
    teacher: teacher.id,
    title: "Assessment course",
  });
  create(admin, "enrollment", { course: course.id, student: student.id });
  return {
    s,
    run,
    create,
    course,
    admin,
    teacher,
    other,
    student,
    second,
    outsider,
  };
}

const mixed = [
  { type: "single", prompt: "Noun", options: ["كتاب", "يكتب"], correct: 0 },
  {
    type: "multiple",
    prompt: "Verbs",
    options: ["ذهب", "قلم", "كتب"],
    correct: [0, 2],
    points: 2,
  },
  { type: "truefalse", prompt: "الشمس كوكب", correct: 1 },
  { type: "short", prompt: "Plural of كتاب", accepted: ["كُتُب"] },
  {
    type: "fill",
    prompt: "ذهب ___ إلى ___",
    accepted: [["الولد"], ["المدرسة", "مدرسة"]],
  },
  {
    type: "matching",
    prompt: "Match",
    pairs: [
      { left: "باب", right: "door" },
      { left: "قلم", right: "pen" },
    ],
  },
  { type: "ordering", prompt: "Order", items: ["أنا", "أحب", "العربية"] },
];

test("Teachers author every question type and learners never receive the key", () => {
  const w = world();
  const quiz = w.create(w.teacher, "quiz", {
    course: w.course.id,
    title: "Unit test",
    body: "Answer all",
    questions: mixed,
    mode: "Unit test",
    pass: 70,
    reveal: true,
  });
  assert.equal(quiz.questions.length, 7);
  assert.equal(quiz.mode, "Unit test");
  assert.equal(quiz.pass, 70);
  for (const q of quiz.questions)
    assert(!("correct" in q) && !("accepted" in q) && !("pairs" in q));
  const learner = view(w.s, w.student).rows;
  assert(learner.some((r) => r.id === quiz.id));
  assert(!learner.some((r) => r.kind === "quiz-key"));
  assert(view(w.s, w.teacher).rows.some((r) => r.kind === "quiz-key"));
  assert.throws(() =>
    w.create(w.other, "quiz", {
      course: w.course.id,
      title: "X",
      body: "Y",
      questions: mixed,
    }),
  );
  assert.throws(() =>
    w.create(w.student, "quiz", {
      course: w.course.id,
      title: "X",
      body: "Y",
      questions: mixed,
    }),
  );
  assert.throws(() =>
    w.create(w.teacher, "quiz", {
      course: w.course.id,
      title: "Bad",
      body: "Y",
      questions: [{ type: "fill", prompt: "no blank", accepted: [["a"]] }],
    }),
  );
});

test("The server grades each type, gives partial credit and ignores Arabic marks", () => {
  const w = world();
  const quiz = w.create(w.teacher, "quiz", {
    course: w.course.id,
    title: "Graded",
    body: "Answer all",
    questions: mixed,
    pass: 60,
    reveal: true,
  });
  const key = w.s.rows.find(
    (r) => r.kind === "quiz-key" && r.ref === quiz.id,
  ).key;
  const matching = key[5];
  const ordering = key[6];
  w.create(w.student, "submission", {
    ref: quiz.id,
    answers: [
      0,
      [2, 0],
      1,
      "كتب",
      ["الولد", "البيت"],
      matching,
      [ordering[1], ordering[0], ordering[2]],
    ],
  });
  const sub = w.s.rows.find((r) => r.kind === "submission");
  // points: 1+2+1+1+0.5+1+(1/3) = 6.83 of 8
  assert.equal(sub.status, "Graded");
  assert.equal(sub.score, 85);
  assert.match(sub.level, /Passed/);
  assert.match(sub.body, /المدرسة/);
  assert.throws(
    () =>
      w.create(w.student, "submission", {
        ref: quiz.id,
        answers: [0, [0], 0, "x", ["a", "b"], matching, ordering],
      }),
    /Already submitted/,
  );
  assert.equal(normalize("الْكِتَابُ"), "الكتاب");
});

test("Written answers wait for the teacher, and legacy keys still grade", () => {
  const w = world();
  const quiz = w.create(w.teacher, "quiz", {
    course: w.course.id,
    title: "Essay",
    body: "Write",
    questions: [
      { prompt: "Pick", options: ["أ", "ب"], correct: 1 },
      { type: "essay", prompt: "Describe your day", points: 4 },
    ],
  });
  w.create(w.student, "submission", {
    ref: quiz.id,
    answers: [1, "ذهبت إلى المدرسة"],
  });
  const sub = w.s.rows.find((r) => r.kind === "submission");
  assert.equal(sub.status, "Submitted");
  assert.equal(sub.score, undefined);
  w.run(w.teacher, { action: "grade", id: sub.id, score: 90, level: "Good" });
  assert.equal(w.s.rows.find((r) => r.id === sub.id).status, "Graded");

  const legacy = w.create(w.teacher, "quiz", {
    course: w.course.id,
    title: "Imported",
    body: "Pick",
    questions: [{ prompt: "Noun", options: ["كتاب", "يكتب"], correct: 0 }],
  });
  const keyRow = w.s.rows.find(
    (r) => r.kind === "quiz-key" && r.ref === legacy.id,
  );
  assert.deepEqual(keyRow.correct, [0]);
  delete keyRow.key; // imported drafts only carry `correct`
  w.create(w.student, "submission", { ref: legacy.id, answers: [0] });
  assert.equal(
    w.s.rows.find((r) => r.kind === "submission" && r.ref === legacy.id).score,
    100,
  );
});

test("Time limits, opening dates and quiz edits are enforced on the server", () => {
  const w = world();
  const quiz = w.create(w.teacher, "quiz", {
    course: w.course.id,
    title: "Timed",
    body: "Ten minutes",
    minutes: 10,
    questions: [{ prompt: "Pick", options: ["أ", "ب"], correct: 0 }],
  });
  assert.throws(
    () => w.create(w.student, "submission", { ref: quiz.id, answers: [0] }),
    /Start the quiz/,
  );
  assert.throws(() => w.run(w.outsider, { action: "startQuiz", id: quiz.id }));
  w.run(w.student, { action: "startQuiz", id: quiz.id });
  const attempt = w.s.rows.find((r) => r.kind === "attempt");
  assert(view(w.s, w.student).rows.some((r) => r.id === attempt.id));
  attempt.start = new Date(Date.now() - 13 * 60000).toISOString();
  assert.throws(
    () => w.create(w.student, "submission", { ref: quiz.id, answers: [0] }),
    /Time limit/,
  );

  const later = w.create(w.teacher, "quiz", {
    course: w.course.id,
    title: "Later",
    body: "Opens tomorrow",
    start: new Date(Date.now() + 86400000).toISOString(),
    questions: [{ prompt: "Pick", options: ["أ", "ب"], correct: 0 }],
  });
  assert.throws(
    () => w.create(w.student, "submission", { ref: later.id, answers: [0] }),
    /Not open yet/,
  );

  w.run(w.teacher, {
    action: "editQuiz",
    id: later.id,
    title: "Later",
    body: "Edited",
    questions: [{ type: "truefalse", prompt: "صح؟", correct: 0 }],
  });
  assert.equal(
    w.s.rows.find((r) => r.id === later.id).questions[0].type,
    "truefalse",
  );
  assert.throws(() =>
    w.run(w.other, {
      action: "editQuiz",
      id: later.id,
      title: "X",
      body: "Y",
      questions: mixed,
    }),
  );
  const open = w.create(w.teacher, "quiz", {
    course: w.course.id,
    title: "Answered",
    body: "B",
    questions: [{ prompt: "Pick", options: ["أ", "ب"], correct: 0 }],
  });
  w.create(w.student, "submission", { ref: open.id, answers: [0] });
  assert.throws(
    () =>
      w.run(w.teacher, {
        action: "editQuiz",
        id: open.id,
        title: "X",
        body: "Y",
        questions: mixed,
      }),
    /Responses exist/,
  );
});

test("Admins enroll many students and reassign teachers with their future sessions", () => {
  const w = world();
  assert.throws(() =>
    w.run(w.teacher, {
      action: "enrollMany",
      course: w.course.id,
      students: [w.second.id],
    }),
  );
  w.run(w.admin, {
    action: "enrollMany",
    course: w.course.id,
    students: [w.student.id, w.second.id, w.outsider.id],
  });
  const active = w.s.rows.filter(
    (r) =>
      r.kind === "enrollment" &&
      r.course === w.course.id &&
      r.status === "Active",
  );
  assert.equal(active.length, 3);
  assert.throws(() =>
    w.run(w.admin, {
      action: "enrollMany",
      course: w.course.id,
      students: [w.teacher.id],
    }),
  );
  const start = new Date(Date.now() + 2 * 86400000);
  const session = w.create(w.teacher, "session", {
    course: w.course.id,
    title: "Class",
    start: start.toISOString(),
    end: new Date(start.getTime() + 3600000).toISOString(),
  });
  assert.throws(() =>
    w.run(w.teacher, {
      action: "assignTeacher",
      course: w.course.id,
      teacher: w.other.id,
    }),
  );
  w.run(w.admin, {
    action: "assignTeacher",
    course: w.course.id,
    teacher: w.other.id,
  });
  assert.equal(w.s.rows.find((r) => r.id === w.course.id).teacher, w.other.id);
  assert.equal(w.s.rows.find((r) => r.id === session.id).teacher, w.other.id);
  assert(view(w.s, w.other).rows.some((r) => r.id === session.id));
  assert(!view(w.s, w.teacher).rows.some((r) => r.id === session.id));

  // A clash in the new teacher's calendar stops the whole change.
  const c2 = record("course", "Other", "Published", w.admin.id, {
    program: "English Language",
    teacher: w.teacher.id,
  });
  w.s.rows.unshift(c2);
  w.s.rows.unshift(
    record("session", "Clash", "Scheduled", w.admin.id, {
      course: c2.id,
      teacher: w.teacher.id,
      start: session.start,
      end: session.end,
    }),
  );
  assert.throws(
    () =>
      w.run(w.admin, {
        action: "assignTeacher",
        course: w.course.id,
        teacher: w.teacher.id,
      }),
    /Teacher already has a session/,
  );
});

test("Course builder keeps lesson types, live times and hidden units", () => {
  const w = world();
  const build = (units, extra = {}) =>
    w.run(w.admin, {
      action: "buildCourse",
      title: "Built",
      teacher: w.teacher.id,
      program: "Holy Qur’an",
      mode: "Hybrid",
      status: "Published",
      units,
      ...extra,
    });
  build([
    {
      title: "U1",
      body: "Introduction",
      lessons: [
        {
          title: "Slides",
          mode: "Presentation",
          status: "Published",
          url: "https://example.test/deck",
        },
        {
          title: "Class",
          mode: "In class",
          status: "Published",
          url: "https://meet.example.test/x",
          start: "2027-01-10T10:00:00Z",
        },
      ],
    },
    {
      title: "U2",
      hidden: true,
      lessons: [
        { title: "Later", mode: "Article", status: "Published", body: "نص" },
      ],
    },
  ]);
  const built = w.s.rows.find(
    (r) => r.kind === "course" && r.title === "Built",
  );
  assert.deepEqual(built.unitHidden, [false, true]);
  assert.deepEqual(built.unitNotes, ["Introduction", ""]);
  w.run(w.admin, {
    action: "enrollMany",
    course: built.id,
    students: [w.student.id],
  });
  const seen = view(w.s, w.student).rows.filter(
    (r) => r.kind === "lesson" && r.course === built.id,
  );
  assert.deepEqual(seen.map((r) => r.title).sort(), ["Class", "Slides"]);
  assert.equal(
    seen.find((r) => r.title === "Class").start,
    "2027-01-10T10:00:00.000Z",
  );
  assert.equal(
    view(w.s, w.teacher).rows.filter(
      (r) => r.kind === "lesson" && r.course === built.id,
    ).length,
    3,
  );
});

test("Only administrators build courses; prices and sales are checked", () => {
  const w = world();
  const lesson = (t) => ({
    title: t,
    mode: "Text",
    status: "Published",
    body: "Notes " + t,
  });
  const base = {
    action: "buildCourse",
    title: "Wizard course",
    program: "Arabic Language",
    mode: "Self-paced",
    teacher: w.teacher.id,
    summary: "A first course in everyday Arabic.",
    audience: "Adult beginners",
    units: [{ title: "U1", lessons: [lesson("A"), lesson("B"), lesson("C")] }],
  };
  // Teachers and students cannot build or publish courses.
  assert.throws(() => w.run(w.teacher, { ...base, status: "Draft" }));
  assert.throws(() => w.run(w.student, { ...base, status: "Draft" }));
  // The sale price must be lower than the price.
  assert.throws(
    () =>
      w.run(w.admin, {
        ...base,
        status: "Published",
        amount: "50",
        salePrice: "60",
      }),
    /lower/,
  );
  assert.throws(
    () => w.run(w.admin, { ...base, status: "Review" }),
    /valid option/,
  );
  w.run(w.admin, {
    ...base,
    status: "Published",
    amount: "120",
    currency: "USD",
    salePrice: "90",
    certificate: true,
  });
  const c = w.s.rows.find(
    (r) => r.kind === "course" && r.title === "Wizard course",
  );
  assert.equal(c.status, "Published");
  assert.equal(c.amount, 120);
  assert.equal(c.salePrice, 90);
  assert.equal(c.summary, "A first course in everyday Arabic.");
  assert.equal(c.certificate, true);
  // The assigned teacher sees the published course; a free course stores no price.
  assert.ok(view(w.s, w.teacher).rows.some((r) => r.id === c.id));
  w.run(w.admin, { ...base, title: "Free course", status: "Draft" });
  assert.equal(w.s.rows.find((r) => r.title === "Free course").amount, 0);
  assert.ok(!view(w.s, w.teacher).rows.some((r) => r.title === "Free course"));
});

test("Article text is escaped, links stay inside the academy, and one language fills both", async () => {
  const { formatArticle } = await import("../lib/rich.ts");
  const { tidyArticle, keepLinks } = await import("../lib/article.ts");
  const esc = (v) =>
    String(v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  const html = formatArticle(
    'Intro <script>alert(1)</script> **bold**\n\n- one\n- two\n\n1. first\n\n### Sub\nSee [programs](/programs) and [x](javascript:alert(1)) [y](/p" onmouseover="z)',
    (p) => "/ar" + p,
    esc,
  );
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("<strong>bold</strong>"));
  assert.ok(html.includes("<ul><li>one</li><li>two</li></ul>"));
  assert.ok(html.includes("<ol><li>first</li></ol>"));
  assert.ok(html.includes("<h3>Sub</h3>"));
  assert.ok(html.includes('<a href="/ar/programs">programs</a>'));
  assert.ok(!html.includes('javascript:alert(1)"'));
  assert.ok(!html.includes('href="/ar/p"'));
  assert.equal(
    keepLinks("[a](/pricing) [b](https://evil.test) [c](/unknown)"),
    "[a](/pricing) b c",
  );
  const a = tidyArticle(
    {
      slug: "Letters At Home!",
      title_ar: "الحروف في البيت",
      sections: [
        {
          heading_ar: "مقدمة",
          body_ar: "نص [برامجنا](/programs)",
          heading_en: "",
          body_en: "",
        },
      ],
      faq: [{ q_ar: "سؤال؟", a_ar: "جواب.", q_en: "", a_en: "" }],
    },
    "ar",
  );
  assert.equal(a.slug, "letters-at-home");
  assert.deepEqual(a.sections[0].en, a.sections[0].ar);
  assert.equal(a.title, "الحروف في البيت");
  assert.equal(a.faq.length, 1);
});

test("Question banks: admin only, hidden from teachers and learners, every question checked", async () => {
  const w = world();
  const items = [
    { type: "single", prompt: "جمع كتاب؟", options: ["كتب", "كاتب", "مكتبة"], correct: 0, difficulty: "Easy", bloom: "Remember", tags: "مفردات, جمع", explanation: "كتب جمع تكسير." },
    { type: "truefalse", prompt: "الشمس كوكب", correct: 1, points: 2 },
    { type: "fill", prompt: "أنا ___ طالب", accepted: [["أيضًا", "ايضا"]], passage: "نص قصير" },
    { type: "matching", prompt: "صل", pairs: [{ left: "قلم", right: "pen" }, { left: "باب", right: "door" }] },
  ];
  const base = { action: "saveBank", title: "Unit one", program: "Arabic Language", items };
  assert.throws(() => w.run(w.teacher, base));
  assert.throws(() => w.run(w.student, base));
  w.run(w.admin, base);
  const bank = w.s.rows.find((r) => r.kind === "bank");
  assert.equal(bank.bankItems.length, 4);
  assert.deepEqual(bank.bankItems[0].tags, ["مفردات", "جمع"]);
  assert.equal(bank.bankItems[0].difficulty, "Easy");
  assert.equal(bank.bankItems[2].passage, "نص قصير");
  assert.ok(bank.bankItems.every((q) => /^[a-z0-9-]{8,40}$/i.test(q.id)));
  // Banks hold keys, so nobody but administrators reads them.
  for (const u of [w.teacher, w.other, w.student])
    assert.ok(!view(w.s, u).rows.some((r) => r.kind === "bank"));
  // A broken question is refused with its number; nothing changes.
  assert.throws(
    () => w.run(w.admin, { ...base, id: bank.id, updated: bank.updated, items: [...items, { type: "single", prompt: "x", options: ["a", "a"], correct: 0 }] }),
    /Question 5/,
  );
  assert.equal(w.s.rows.find((r) => r.kind === "bank").bankItems.length, 4);
  // Editing the bank details keeps its questions.
  w.run(w.admin, { action: "saveBank", id: bank.id, updated: bank.updated, title: "Unit 1", program: "Arabic Language", status: "Archived" });
  const after = w.s.rows.find((r) => r.kind === "bank");
  assert.equal(after.title, "Unit 1");
  assert.equal(after.status, "Archived");
  assert.equal(after.bankItems.length, 4);
  assert.throws(() => w.run(w.admin, { action: "saveBank", id: bank.id, updated: "stale", title: "x", program: "Arabic Language" }), /changed/);
});

test("Bank CSV round trip, exam papers and AI question checks", async () => {
  const { toCsv, fromCsv, examPaper, scaleMarks } = await import("../ui/bankTools.ts");
  const { cleanItems } = await import("../lib/bank.ts");
  const { toBankItems } = await import("../lib/questionsAI.ts");
  const items = cleanItems([
    { type: "single", prompt: "=SUM(1,2) جمع \"كتاب\"؟", options: ["كتب", "كاتب, x"], correct: 0, tags: ["a"], explanation: "سطر\nثان" },
    { type: "multiple", prompt: "اختر", options: ["a", "b", "c"], correct: [0, 2] },
    { type: "truefalse", prompt: "صح؟", correct: 0 },
    { type: "short", prompt: "مفرد أقلام", accepted: ["قلم", "قلمٌ"] },
    { type: "fill", prompt: "أنا ___ و ___", accepted: [["a"], ["b", "c"]] },
    { type: "matching", prompt: "صل", pairs: [{ left: "x", right: "1 = 2" }, { left: "y", right: "z" }] },
    { type: "ordering", prompt: "رتب", items: ["1", "2", "3"] },
    { type: "essay", prompt: "اكتب فقرة" },
  ]);
  const csv = toCsv(items);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes("'=SUM"), "formulas are neutralised");
  const back = cleanItems(fromCsv(csv));
  const strip = (q) => ({ ...q, id: "" });
  assert.deepEqual(back.map(strip), items.map(strip));
  assert.deepEqual(scaleMarks([1, 1, 2], 20), [5, 5, 10]);
  const html = examPaper(items, {
    title: "Test <b>", school: "S", subject: "", grade: "", date: "", duration: "", total: 40, versions: 2,
    shuffleQuestions: true, shuffleAnswers: true, answerKey: true, bubbleSheet: true, hints: false,
    template: "formal", accent: "red;}", dir: "rtl", labels: { version: "نموذج", key: "نموذج الإجابة", sheet: "ورقة الإجابة" },
  }, 42);
  assert.ok(!html.includes("Test <b>") && html.includes("Test &lt;b&gt;"));
  assert.equal((html.match(/class="page key"/g) || []).length, 2);
  assert.equal((html.match(/class="page bubbles"/g) || []).length, 2);
  assert.ok(html.includes("#104f3b"), "an unsafe colour falls back to the brand colour");
  const ai = toBankItems({ questions: [
    { type: "single", prompt: "ok?", options: ["a", "b"], correct_index: 1, correct_indexes: [], accepted: [], blanks: [], explanation: "", hint: "", difficulty: "Easy", bloom: "Remember" },
    { type: "single", prompt: "bad", options: ["a", "a"], correct_index: 0, correct_indexes: [], accepted: [], blanks: [], explanation: "", hint: "", difficulty: "Easy", bloom: "Remember" },
    { type: "fill", prompt: "no blank", options: [], correct_index: -1, correct_indexes: [], accepted: [], blanks: [["x"]], explanation: "", hint: "", difficulty: "Hard", bloom: "Apply" },
  ] }, ["tag"]);
  assert.equal(ai.length, 1);
  assert.equal(ai[0].correct, 1);
  assert.deepEqual(ai[0].tags, ["tag"]);
});

test("Store: prices, coupons, fulfilment once, bundles and the reading right", async () => {
  const { quote, placeOrder, fulfil, fail, couponUses } = await import("../lib/store.ts");
  const { entitled } = await import("../lib/domain.ts");
  const w = world();
  const file = record("file", "book.html", "Private", w.admin.id, { mode: "text/html" });
  const cover = record("file", "cover.png", "Private", w.admin.id, { mode: "image/png" });
  w.s.rows.push(file, cover);
  const book = (title, extra) => {
    w.run(w.admin, { action: "saveBook", title, body: "Desc", file: file.id, amount: "10", currency: "USD", cover: cover.id, ageGroup: "5–7", bookSeries: "Letters", ...extra });
    return w.s.rows.find((r) => r.kind === "book" && r.title === title);
  };
  // Only administrators edit the catalogue; a book needs HTML or PDF content.
  assert.throws(() => w.run(w.teacher, { action: "saveBook", title: "x", file: file.id }));
  assert.throws(() => w.run(w.admin, { action: "saveBook", title: "x", file: cover.id }), /HTML or PDF/);
  const a = book("Book A", { bundle: w.course.id });
  const b = book("Book B", { amount: "20", salePrice: "15" });
  const egp = book("Book E", { currency: "EGP" });
  assert.equal(a.cover, cover.id);
  assert.equal(a.bookSeries, "Letters");
  w.run(w.admin, { action: "saveCoupon", code: "welcome10", mode: "Percent", amount: "10", limit: "1" });
  assert.throws(() => w.run(w.admin, { action: "saveCoupon", code: "WELCOME10", mode: "Amount", amount: "5" }), /already exists/);
  const learner = w.second;
  let q = quote(w.s, learner, [a.id, b.id, a.id], "welcome10");
  assert.equal(q.subtotal, 25); // 10 + sale price 15, duplicates once
  assert.equal(q.discount, 2.5);
  assert.equal(q.total, 22.5);
  assert.throws(() => quote(w.s, learner, [a.id, egp.id]), /different currencies/);
  assert.throws(() => quote(w.s, learner, [a.id], "NOPE"), /not valid/);
  // Before payment the book is masked; after fulfilment it opens.
  const order = placeOrder(w.s, learner, q);
  assert.ok(!entitled(w.s, learner.id, a));
  const masked = view(w.s, learner).rows.find((r) => r.id === a.id);
  assert.equal(masked.file, "");
  assert.equal(fulfil(w.s, order, "XPay"), true);
  assert.equal(fulfil(w.s, order, "XPay"), false, "a retried webhook changes nothing");
  assert.ok(entitled(w.s, learner.id, a) && entitled(w.s, learner.id, b));
  assert.equal(view(w.s, learner).rows.find((r) => r.id === a.id).file, file.id);
  // The bundled course enrolled the buyer, once.
  assert.equal(w.s.rows.filter((r) => r.kind === "enrollment" && r.course === w.course.id && r.student === learner.id).length, 1);
  // The coupon is used up, and a closed order cannot be paid later.
  assert.equal(couponUses(w.s, q.coupon.id), 1);
  assert.throws(() => quote(w.s, w.outsider, [b.id], "WELCOME10"), /used up/);
  assert.throws(() => quote(w.s, learner, [a.id]), /already own/);
  const other = placeOrder(w.s, w.outsider, quote(w.s, w.outsider, [b.id]));
  assert.equal(fail(other), true);
  assert.throws(() => fulfil(w.s, other, "XPay"), /closed/);
  // An administrator approving a pending order fulfils it the same way.
  const manual = placeOrder(w.s, w.outsider, quote(w.s, w.outsider, [a.id]));
  w.run(w.admin, { action: "status", id: manual.id, status: "Approved" });
  assert.equal(manual.status, "Approved");
  assert.ok(entitled(w.s, w.outsider.id, a));
});

test("XPay signatures: valid, tampered, stale and malformed", async () => {
  const { verifySignature, sign, minor } = await import("../lib/xpay.ts");
  const body = JSON.stringify({ id: "evt_1", type: "checkout.session.completed" });
  const now = Date.now(), t = Math.floor(now / 1000);
  assert.ok(verifySignature(body, sign(body, "whsec_x", t), "whsec_x", now));
  assert.ok(!verifySignature(body + " ", sign(body, "whsec_x", t), "whsec_x", now));
  assert.ok(!verifySignature(body, sign(body, "whsec_y", t), "whsec_x", now));
  assert.ok(!verifySignature(body, sign(body, "whsec_x", t - 301), "whsec_x", now));
  assert.ok(!verifySignature(body, "v1=abc", "whsec_x", now));
  assert.ok(!verifySignature(body, null, "whsec_x", now));
  assert.equal(minor(14.99), 1499);
  assert.equal(minor(0.1 + 0.2), 30);
});

test("Course from a PDF: the proposal is cleaned and exams become bank questions", async () => {
  const { tidyPdfCourse, pdfBrief } = await import("../lib/pdfCourse.ts");
  const out = tidyPdfCourse({
    title: "  Book  ",
    units: [
      {
        title: "Unit 1",
        objectives: ["Reads the letters", ""],
        lessons: [
          { title: "Alif", mode: "Bogus", minutes: 999, objectives: ["x"], notes: "n", pages: "3-4" },
          { title: "", mode: "Text" },
        ],
        exam: [
          { type: "single", prompt: "Which letter?", options: ["ا", "ب"], correct_index: 0, explanation: "e" },
          { type: "single", prompt: "Broken", options: ["one"], correct_index: 5 },
        ],
      },
      { title: "", lessons: [] },
    ],
  });
  assert.equal(out.title, "Book");
  assert.equal(out.units.length, 1);
  const u = out.units[0];
  assert.deepEqual(u.objectives, ["Reads the letters"]);
  assert.equal(u.lessons.length, 1);
  assert.equal(u.lessons[0].mode, "Text");
  assert.equal(u.lessons[0].minutes, 240);
  assert.equal(u.lessons[0].pages, "3-4");
  // A question that breaks the bank's rules is left out.
  assert.equal(u.exam.length, 1);
  assert.equal(tidyPdfCourse({ units: [{ title: "U", lessons: [], exam: [{ type: "truefalse", prompt: "p", correct_index: 0 }] }] }, false).units[0].exam.length, 0);
  const b = pdfBrief({ level: "Z9", questions: 99, learners: "adults" });
  assert.equal(b.level, "A1");
  assert.equal(b.questions, 15);
  assert.equal(b.learners, "adults");
});

test("AI providers: the chosen one first, then the others with keys", async () => {
  const { providers } = await import("../lib/llm.ts");
  const keep = { ...process.env };
  try {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.GEMINI_API_KEY = "g";
    process.env.OPENAI_API_KEY = "o";
    process.env.AI_PROVIDER = "openai";
    assert.deepEqual(providers(), ["openai", "gemini"]);
    process.env.AI_PROVIDER = "claude";
    assert.deepEqual(providers(), ["gemini", "openai"]);
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    assert.deepEqual(providers(), []);
  } finally {
    process.env = keep;
  }
});

test("Website assistant: stored answers come first and match the question", async () => {
  const { storedAnswer, normalize } = await import("../lib/assistantKB.ts");
  const s = {
    rows: [
      { kind: "course", status: "Published", title: "Tajweed Level 1", amount: 0 },
      { kind: "book", status: "Published", title: "Juz' Amma reader", amount: 10, currency: "USD" },
      { kind: "faq", status: "Published", title: "Do you give certificates?", body: "Yes, at the end of each level." },
    ],
  };
  const ask = (q, l = "ar") => storedAnswer(s, q, l) || "";
  assert.equal(normalize("الأَسْعَار"), "الاسعار");
  assert.match(ask("كم سعر الحصة؟"), /قسم القبول/);
  assert.doesNotMatch(ask("كم سعر الحصة؟") + ask("How much does it cost?", "en"), /دولار|\$/);
  assert.match(ask("ما هي الأسعار"), /\/pricing/);
  assert.match(ask("How much does it cost?", "en"), /admissions/);
  assert.match(ask("عايز احجز اختبار تحديد المستوى"), /\/placement/);
  assert.match(ask("هل عندكم دروس للأطفال؟"), /للأطفال من 5 إلى 15/);
  assert.match(ask("رقم الواتساب"), /\/contact/);
  assert.match(ask("ايه البرامج اللي بتقدموها"), /أربعة برامج/);
  assert.match(ask("What courses do you have?", "en"), /Tajweed Level 1: free/);
  assert.match(ask("عندكم كتب؟"), /Juz' Amma reader: 10 USD/);
  assert.match(ask("Do you give certificates?", "en"), /end of each level/);
  // Nothing stored fits: the AI (or WhatsApp) handles it.
  assert.equal(ask("ما رأيك في الطقس اليوم في لندن"), "");
});

test("drag-into-the-blank questions: the bank holds every word, grading is automatic", () => {
  const { questions, key } = prepareQuestions([
    { type: "wordbank", prompt: "ذهب أحمد ___ المدرسة ___ الصباح", answers: ["إلى", "في"], distractors: ["على", "من"], points: 2 },
  ]);
  const q = questions[0];
  assert.equal(q.options.length, 4);
  assert.deepEqual([...q.options].sort(), ["إلى", "على", "في", "من"].sort());
  assert.deepEqual(key[0], ["إلى", "في"]);
  const at = (w) => q.options.indexOf(w);
  const right = gradeAnswers(questions, key, [[at("إلى"), at("في")]]);
  assert.equal(right.score, 100);
  const half = gradeAnswers(questions, key, [[at("إلى"), at("من")]]);
  assert.equal(half.earned, 1);
  // Each word once; every blank filled; only words from the bank.
  assert.throws(() => gradeAnswers(questions, key, [[at("إلى"), at("إلى")]]), /once/);
  assert.throws(() => gradeAnswers(questions, key, [[at("إلى")]]), /blank/);
  assert.throws(() => gradeAnswers(questions, key, [[0, 9]]));
  // The learner's copy has no key.
  assert.equal(JSON.stringify(q).includes("answers"), false);
});

test("drag-into-the-blank questions need a word for every blank", () => {
  assert.throws(() => prepareQuestions([{ type: "wordbank", prompt: "a ___ b ___", answers: ["x"] }]), /every blank/);
  assert.throws(() => prepareQuestions([{ type: "wordbank", prompt: "no blank", answers: [] }]), /___/);
  assert.throws(
    () => prepareQuestions([{ type: "wordbank", prompt: "a ___", answers: ["x"], distractors: Array(9).fill("y") }]),
    /8 extra/,
  );
});
