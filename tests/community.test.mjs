import { test } from "node:test";
import assert from "node:assert/strict";
import { operate, view } from "../lib/domain.ts";

function world() {
  const users = ["admin", "teacher", "student", "student"].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Community " + i,
    email: "c" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  const [admin, teacher, learner, outsider] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  run(admin, {
    action: "create",
    kind: "course",
    program: "Arabic Language",
    teacher: teacher.id,
    title: "Community course",
  });
  const course = s.rows.find((r) => r.kind === "course");
  course.status = "Published";
  run(admin, {
    action: "create",
    kind: "enrollment",
    course: course.id,
    student: learner.id,
  });
  return { s, run, admin, teacher, learner, outsider, course };
}

test("discussions: members ask and reply, outsiders cannot, authors resolve", () => {
  const { s, run, teacher, learner, outsider, course } = world();
  assert.throws(
    () =>
      run(outsider, {
        action: "discuss",
        course: course.id,
        title: "Hi",
        body: "?",
      }),
    /Join the course/,
  );
  run(learner, {
    action: "discuss",
    course: course.id,
    title: "Plural of kitab?",
    body: "Please explain",
  });
  const d = s.rows.find((r) => r.kind === "discussion");
  assert.equal(d.status, "Open");
  run(teacher, { action: "reply", id: d.id, body: "kutub" });
  assert.equal(d.replies.length, 1);
  assert.ok(
    s.rows.some(
      (r) =>
        r.kind === "notice" &&
        r.ref === learner.id &&
        /New reply/.test(r.title),
    ),
  );
  assert.throws(() => run(outsider, { action: "reply", id: d.id, body: "x" }));
  run(learner, { action: "resolveDiscussion", id: d.id, status: "Resolved" });
  assert.equal(d.status, "Resolved");
  // Course members see it and its authors' names; outsiders do not.
  const seen = view(s, learner);
  assert.ok(seen.rows.some((r) => r.id === d.id));
  assert.ok(seen.users.some((x) => x.id === teacher.id));
  assert.ok(!view(s, outsider).rows.some((r) => r.id === d.id));
});

test("reviews: one per enrolled learner, moderated, answered", () => {
  const { s, run, admin, teacher, learner, outsider, course } = world();
  assert.throws(
    () => run(outsider, { action: "review", course: course.id, rating: 5 }),
    /enrolled/,
  );
  assert.throws(
    () => run(learner, { action: "review", course: course.id, rating: 6 }),
    /1 to 5/,
  );
  run(learner, {
    action: "review",
    course: course.id,
    rating: 4,
    body: "Good",
  });
  run(learner, {
    action: "review",
    course: course.id,
    rating: 5,
    body: "Great",
  });
  const reviews = s.rows.filter((r) => r.kind === "review");
  assert.equal(reviews.length, 1);
  assert.equal(reviews[0].rating, 5);
  assert.equal(reviews[0].status, "Pending");
  assert.throws(() =>
    run(teacher, {
      action: "moderateReview",
      id: reviews[0].id,
      status: "Approved",
    }),
  );
  run(admin, {
    action: "moderateReview",
    id: reviews[0].id,
    status: "Approved",
  });
  run(teacher, {
    action: "replyReview",
    id: reviews[0].id,
    response: "Thank you",
  });
  assert.equal(reviews[0].response, "Thank you");
});

test("FAQ: teachers write for their courses, drafts stay with staff", () => {
  const { s, run, admin, teacher, learner, course } = world();
  assert.throws(() =>
    run(teacher, { action: "saveFaq", title: "General?", body: "x" }),
  );
  run(teacher, {
    action: "saveFaq",
    course: course.id,
    title: "Is there a certificate?",
    body: "Yes",
    category: "Certificates",
  });
  run(admin, {
    action: "saveFaq",
    title: "How do I pay?",
    body: "By card",
    category: "Payment",
    status: "Draft",
  });
  assert.throws(() =>
    run(learner, {
      action: "saveFaq",
      course: course.id,
      title: "x",
      body: "y",
    }),
  );
  const titles = view(s, learner)
    .rows.filter((r) => r.kind === "faq")
    .map((r) => r.title);
  assert.deepEqual(titles, ["Is there a certificate?"]);
});
