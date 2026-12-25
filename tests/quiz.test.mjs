import { test } from "node:test";
import assert from "node:assert/strict";
import { view, operate } from "../lib/domain.ts";

function world(settings = {}) {
  const users = ["admin", "teacher", "student"].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Quiz " + i,
    email: "q" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  const [admin, teacher, student] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  run(admin, {
    action: "create",
    kind: "course",
    program: "Arabic Language",
    teacher: teacher.id,
    title: "Quiz course",
  });
  const course = s.rows.find((r) => r.kind === "course");
  run(admin, {
    action: "create",
    kind: "enrollment",
    course: course.id,
    student: student.id,
  });
  run(teacher, {
    action: "create",
    kind: "quiz",
    course: course.id,
    title: "Settings quiz",
    body: "Answer",
    questions: [
      {
        type: "single",
        prompt: "Hello?",
        options: ["مرحبا", "شكرا"],
        correct: 0,
      },
      { type: "essay", prompt: "Write a sentence", points: 2 },
    ],
    ...settings,
  });
  const quiz = s.rows.find((r) => r.kind === "quiz");
  return { s, run, admin, teacher, student, course, quiz };
}

test("quiz settings are stored and attempts follow the limit", () => {
  const { s, run, student, quiz } = world({
    maxAttempts: 2,
    showAnswers: "after",
    onePerPage: true,
    backNav: false,
    shuffleOptions: true,
  });
  assert.equal(quiz.maxAttempts, 2);
  assert.equal(quiz.showAnswers, "after");
  assert.equal(quiz.reveal, false);
  assert.equal(quiz.onePerPage, true);
  assert.equal(quiz.backNav, false);
  assert.equal(quiz.shuffleOptions, true);
  const answer = (a) =>
    run(student, {
      action: "create",
      kind: "submission",
      ref: quiz.id,
      answers: [a, "جملة"],
    });
  answer(0);
  answer(1);
  assert.throws(() => answer(0), /No attempts left/);
  const tries = s.rows.filter((r) => r.kind === "submission");
  assert.equal(tries.length, 2);
  const first = tries.find((r) => r.answers[0] === 0);
  assert.deepEqual(first.marks, [1, null]);
  assert.equal(first.earned, 1);
  assert.equal(first.points, 3);
  assert.equal(first.status, "Submitted");
});

test("teachers mark written answers question by question", () => {
  const { s, run, teacher, student, quiz } = world({ pass: 60 });
  run(student, {
    action: "create",
    kind: "submission",
    ref: quiz.id,
    answers: [0, "جملة"],
  });
  const attempt = s.rows.find((r) => r.kind === "submission");
  assert.throws(() =>
    run(student, { action: "gradeAttempt", id: attempt.id, points: { 1: 2 } }),
  );
  assert.throws(
    () =>
      run(teacher, {
        action: "gradeAttempt",
        id: attempt.id,
        points: { 1: 5 },
      }),
    /numeric/,
  );
  run(teacher, { action: "gradeAttempt", id: attempt.id, points: { 1: 1 } });
  assert.equal(attempt.status, "Graded");
  assert.equal(attempt.earned, 2);
  assert.equal(attempt.score, 67);
  assert.match(attempt.level, /Passed/);
});

test("proctoring rules, violations and flagged attempts", () => {
  const { s, run, admin, teacher, student, quiz } = world();
  assert.throws(
    () => run(student, { action: "violation", quiz: quiz.id, type: "tab" }),
    /not proctored/,
  );
  assert.throws(() =>
    run(teacher, { action: "saveProctor", quiz: quiz.id, rules: ["tab"] }),
  );
  run(admin, {
    action: "saveProctor",
    quiz: quiz.id,
    rules: ["tab", "copy", "autoEnd"],
    limit: 2,
    body: "Stay on the page",
    notes: "Staff only",
  });
  const rule = s.rows.find((r) => r.kind === "proctor");
  assert.deepEqual(rule.rules, ["tab", "copy", "autoEnd"]);
  assert.throws(
    () =>
      run(admin, { action: "saveProctor", quiz: quiz.id, rules: ["camera"] }),
    /valid rules/,
  );
  const seen = view(s, student).rows.find((r) => r.kind === "proctor");
  assert.equal(seen.body, "Stay on the page");
  assert.equal(seen.notes, "");
  run(student, { action: "violation", quiz: quiz.id, type: "tab" });
  assert.throws(() =>
    run(student, { action: "violation", quiz: quiz.id, type: "camera" }),
  );
  run(student, {
    action: "create",
    kind: "submission",
    ref: quiz.id,
    answers: [0, "جملة"],
  });
  assert.equal(s.rows.find((r) => r.kind === "submission").flagged, true);
});

test("questions keep their formatting, passage, recording and picture", async () => {
  const { prepareQuestions } = await import("../lib/assessment.ts");
  const { questions } = prepareQuestions([
    {
      type: "single",
      prompt: "Hello?",
      html: '<p style="color:red">Hello?</p>',
      passage: "<p>A short reading text.</p>",
      audio: "/api/files/0123456789abcdef",
      image: "https://example.com/picture.png",
      options: ["مرحبا", "شكرا"],
      correct: 0,
    },
    { type: "truefalse", prompt: "Plain", correct: 0 },
  ]);
  assert.ok(questions[0].html.includes("Hello?"));
  assert.ok(questions[0].passage.includes("A short reading text."));
  assert.equal(questions[0].audio, "/api/files/0123456789abcdef");
  assert.equal(questions[0].image, "https://example.com/picture.png");
  // Plain questions carry nothing extra; unsafe links are refused.
  assert.equal(questions[1].html, undefined);
  assert.throws(
    () =>
      prepareQuestions([
        {
          type: "truefalse",
          prompt: "x",
          correct: 0,
          image: "javascript:alert(1)",
        },
      ]),
    /HTTPS/,
  );
});
