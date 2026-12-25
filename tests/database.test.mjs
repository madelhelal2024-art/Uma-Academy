import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { record, view, operate, publicRequest, zonedInstant } from "../lib/domain.ts";
const users = ["admin", "student", "teacher", "student", "teacher"].map(
  (role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Test " + i,
    email: "a" + i + "@example.test",
    enabled: true,
    epoch: 1,
  }),
);
const [admin, student, teacher, outsider, other] = users;
let state = { version: 0, users, rows: [] };
const create = (u, k, params) => {
  operate(state, u, { action: "create", kind: k, ...params });
  return state.rows.find((r) => r.kind === k);
};
const c = create(admin, "course", {
  program: "Arabic Language",
  teacher: teacher.id,
  title: "Test course",
});
create(admin, "enrollment", { student: student.id, course: c.id });
const task = create(teacher, "quiz", {
  course: c.id,
  title: "Test quiz",
  body: "test",
});
test("Scope, learner isolation and withdrawal", () => {
  assert.equal(view(state, outsider).rows.length, 0);
  assert.equal(view(state, other).rows.length, 0);
  assert.throws(() =>
    create(other, "assignment", { course: c.id, title: "A", body: "B" }),
  );
  assert.throws(() =>
    create(outsider, "submission", { ref: task.id, body: "B" }),
  );
  assert.throws(() => create(student, "course", { title: "A" }));
  assert.throws(() =>
    create(teacher, "resource", {
      course: c.id,
      title: "A",
      body: "B",
      url: "javascript:alert(1)",
    }),
  );
  let copy = structuredClone(state);
  operate(copy, admin, {
    action: "status",
    id: copy.rows.find((r) => r.kind === "enrollment").id,
    status: "Withdrawn",
  });
  assert(!view(copy, student).rows.some((r) => r.id === task.id));
});
test("Application rules and payment boundaries", () => {
  const data = structuredClone(state),
    p = {
      kind: "placement",
      name: "Applicant",
      email: "demo@example.test",
      country: "Egypt",
      zone: "Africa/Cairo",
      program: "English Language",
      period: "Morning",
    };
  publicRequest(data, p);
  assert.throws(() => publicRequest(data, p));
  assert.throws(() =>
    publicRequest(data, { ...p, zone: "invented", email: "z@example.test" }),
  );
  assert.equal(
    view(data, teacher).rows.some((r) => r.kind === "placement"),
    false,
  );
  assert.throws(() =>
    operate(data, student, {
      action: "status",
      id: data.rows[0].id,
      status: "Closed",
    }),
  );
});
test("RLS and PostgreSQL transactional revision with simulated Supabase roles", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);",
    );
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    for (const u of users)
      await db.query("insert into auth.users values ($1)", [u.id]);
    await db.exec("set role service_role");
    async function commit() {
      return (
        await db.query("select public.academy_commit($1::jsonb) result", [
          JSON.stringify(state),
        ])
      ).rows[0].result;
    }
    assert.equal(await commit(), true);
    assert.equal(await commit(), false);
    const snap = (await db.query("select public.academy_snapshot() x")).rows[0]
      .x;
    assert.equal(snap.version, 1);
    assert.deepEqual(snap.rows, JSON.parse(JSON.stringify(state.rows)));
    await db.exec("reset role;set role anon");
    await assert.rejects(() =>
      db.query("select * from public.academy_records"),
    );
    await assert.rejects(() => db.query("select public.academy_snapshot()"));
    await db.exec("reset role;set role authenticated");
    for (const [u, count] of [
      [student, 4],
      [teacher, 3],
      [outsider, 0],
      [other, 0],
      [admin, state.rows.length],
    ]) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        u.id,
      ]);
      assert.equal(
        (await db.query("select * from public.academy_records")).rows.length,
        count,
        u.role,
      );
      await assert.rejects(() =>
        db.query("delete from public.academy_records"),
      );
      await assert.rejects(() =>
        db.query("select public.academy_commit($1::jsonb)", ["{}"]),
      );
    }
    await db.exec("reset role;set role service_role");
    state.version = 1;
    const quiz = create(teacher, "quiz", {
      title: "Word classes",
      body: "Pick",
      course: c.id,
      questions: [{ prompt: "Noun", options: ["كتاب", "يكتب"], correct: 0 }],
    });
    const grade = create(teacher, "evaluation", {
      course: c.id,
      student: student.id,
      title: "Review",
      score: 81,
    });
    const entry = state.rows.find((r) => r.kind === "enrollment");
    assert(await commit());
    async function readGrades() {
      await db.exec("reset role;set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        teacher.id,
      ]);
      const rows = (
        await db.query(
          "select id from public.academy_records where id in ($1,$2)",
          [grade.id, entry.id],
        )
      ).rows;
      await db.exec("reset role;set role service_role");
      return rows.length;
    }
    assert.equal(await readGrades(), 2);
    await db.exec("reset role;set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      student.id,
    ]);
    const rows = (
      await db.query(
        "select kind,data from public.academy_records where kind in ('quiz','quiz-key')",
      )
    ).rows;
    assert(rows.some((x) => x.data.id === quiz.id));
    assert(
      !JSON.stringify(rows).includes("correct") &&
        !rows.some((x) => x.kind === "quiz-key"),
    );
    await db.exec("reset role;set role service_role");
    state.version = 2;
    operate(state, admin, {
      action: "status",
      id: entry.id,
      status: "Withdrawn",
    });
    assert(await commit());
    assert.equal(await readGrades(), 0);
    state.version = 3;
    state.users[1].enabled = false;
    assert(await commit());
    await db.exec("reset role;set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      student.id,
    ]);
    assert.equal(
      (await db.query("select * from public.academy_records")).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});

test("Permission updates restrict existing sessions, including edits and grades", () => {
  const s = structuredClone(state);
  s.users[1].enabled = true;
  const rule = {
    action: "permissions",
    role: "teacher",
    blocked: ["quiz", "grade", "session"],
  };
  assert.throws(() => operate(s, teacher, rule));
  assert.throws(() => operate(s, admin, { ...rule, role: "admin" }));
  assert.throws(() => operate(s, admin, { ...rule, blocked: ["system"] }));
  operate(s, admin, rule);
  assert.throws(() => operate(s, admin, rule));
  for (const item of [
    {
      action: "create",
      kind: "quiz",
      course: c.id,
      title: "Restricted",
      body: "Test",
    },
    { action: "edit", id: task.id, title: "Restricted", body: "Test" },
    { action: "grade", id: "invalid", score: 100 },
    { action: "reschedule", id: "invalid" },
  ])
    assert.throws(
      () => operate(s, teacher, item),
      (e) => e.status === 403,
    );
  assert.deepEqual(
    view(s, teacher).blocked,
    rule.blocked
      .slice()
      .sort(
        (a, b) =>
          ["session", "quiz", "grade"].indexOf(a) -
          ["session", "quiz", "grade"].indexOf(b),
      ),
  );
  assert(!view(s, teacher).rows.some((r) => r.kind === "permissions"));
  operate(s, admin, { ...rule, base: s.rows[0].id, blocked: [] });
  assert.deepEqual(view(s, teacher).blocked, []);
});

test("A conflict on a later week prevents partial scheduling", () => {
  const s = structuredClone(state);
  const input = {
    action: "create",
    kind: "session",
    course: c.id,
    title: "Reading",
    start: "2027-04-01T14:00Z",
    end: "2027-04-01T15:00Z",
  };
  const next = { start: "2027-04-08T14:00Z", end: "2027-04-08T15:00Z" };
  operate(s, admin, { ...input, ...next });
  const before = structuredClone(s);
  assert.throws(
    () => operate(s, teacher, { ...input, repeats: [next] }),
    (e) => e.status === 409,
  );
  assert.deepEqual(s, before);
  assert.throws(
    () => operate(s, teacher, { ...input, repeats: Array(13).fill(next) }),
    (e) => e.status === 400,
  );
});
test("Schedule requests enforce membership, review authority and duration", () => {
  const [admin, student, teacher, outsider] = users.map((x) => ({
    ...x,
    enabled: true,
  }));
  const course = record("course", "Class", "Published", admin.id, {
    teacher: teacher.id,
  });
  const lesson = record("session", "Demo", "Scheduled", teacher.id, {
    teacher: teacher.id,
    course: course.id,
    start: "2098-04-01T10:00:00.000Z",
    end: "2098-04-01T11:00:00.000Z",
  });
  const s = {
    users: users.map((u) => ({ ...u, enabled: true })),
    version: 0,
    rows: [
      course,
      lesson,
      record("enrollment", "Demo", "Active", admin.id, {
        student: student.id,
        course: course.id,
      }),
    ],
  };
  const p = {
    action: "requestTime",
    id: lesson.id,
    start: "2098-04-02T12:00:00Z",
    body: "Review",
  };
  assert.throws(() => operate(s, outsider, p));
  operate(s, student, p);
  assert.throws(() => operate(s, student, p));
  const ticket = s.rows.find((x) => x.kind === "ticket");
  const decision = { action: "reviewTime", id: ticket.id, approve: true };
  assert.throws(() => operate(s, teacher, decision));
  assert.throws(() =>
    operate(s, admin, { action: "status", id: ticket.id, status: "Resolved" }),
  );
  operate(s, admin, decision);
  assert.equal(lesson.end, "2098-04-02T13:00:00.000Z");
  assert.throws(() => operate(s, admin, decision));
  operate(s, teacher, { ...p, start: "2098-04-03T11:00:00Z" });
  operate(s, admin, {
    ...decision,
    approve: false,
    id: s.rows.find((x) => x.kind === "ticket").id,
  });
  assert.equal(lesson.end, "2098-04-02T13:00:00.000Z");
});

test("Learners cannot read hidden units or unopened quizzes, through the view or RLS", async () => {
  const [admin, student, teacher] = users.map((x) => ({ ...x, enabled: true }));
  const course = record("course", "Units", "Published", admin.id, {
    teacher: teacher.id,
  });
  course.unitHidden = [true, false];
  const lesson = (title, unitIndex, status = "Published") =>
    Object.assign(
      record("lesson", title, status, teacher.id, { course: course.id }),
      { unitIndex },
    );
  const hidden = lesson("Hidden unit", 0),
    open = lesson("Open unit", 1),
    draft = lesson("Draft lesson", 1, "Draft");
  const quiz = (title, props) =>
    record("quiz", title, "Published", teacher.id, {
      course: course.id,
      questions: [{ prompt: "Noun", options: ["كتاب", "يكتب"] }],
      ...props,
    });
  const onHidden = quiz("On hidden lesson", { ref: hidden.id }),
    onDraft = quiz("On draft lesson", { ref: draft.id }),
    future = quiz("Opens later", { start: "2098-01-01T09:00:00.000Z" }),
    past = quiz("Already open", { start: "2020-01-01T09:00:00.000Z" }),
    onOpen = quiz("On open lesson", { ref: open.id });
  const s = {
    version: 0,
    users: users.map((u) => ({ ...u, enabled: true })),
    rows: [
      course,
      hidden,
      open,
      draft,
      onHidden,
      onDraft,
      future,
      past,
      onOpen,
      record("enrollment", "Units", "Active", admin.id, {
        student: student.id,
        course: course.id,
      }),
    ],
  };
  const seen = view(s, student).rows,
    ids = new Set(seen.map((r) => r.id));
  for (const r of [hidden, draft, onHidden, onDraft])
    assert(!ids.has(r.id), r.title);
  for (const r of [open, past, onOpen, future]) assert(ids.has(r.id), r.title);
  assert.equal(seen.find((r) => r.id === future.id).questions, undefined);
  assert.equal(seen.find((r) => r.id === past.id).questions.length, 1);
  assert.equal(
    view(s, teacher).rows.find((r) => r.id === future.id).questions.length,
    1,
  );

  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);",
    );
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    for (const u of users)
      await db.query("insert into auth.users values ($1)", [u.id]);
    await db.exec("set role service_role");
    assert.equal(
      (
        await db.query("select public.academy_commit($1::jsonb) result", [
          JSON.stringify(s),
        ])
      ).rows[0].result,
      true,
    );
    const read = async (u) => {
      await db.exec("reset role;set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        u.id,
      ]);
      const rows = (
        await db.query(
          "select id::text from public.academy_records where kind in ('lesson','quiz')",
        )
      ).rows.map((r) => r.id);
      await db.exec("reset role");
      return new Set(rows);
    };
    const learner = await read(student);
    for (const r of [hidden, draft, onHidden, onDraft, future])
      assert(!learner.has(r.id), "RLS leaks " + r.title);
    for (const r of [open, past, onOpen])
      assert(learner.has(r.id), "RLS hides " + r.title);
    const staff = await read(teacher);
    for (const r of [hidden, onHidden, onDraft, future, past, onOpen])
      assert(staff.has(r.id), "teacher loses " + r.title);
  } finally {
    await db.close();
  }
});

test("Parents follow only linked children, read-only, without private records", async () => {
  const id = () => crypto.randomUUID();
  const mk = (role, name) => ({
    id: id(),
    role,
    name,
    email: name.toLowerCase() + "@example.test",
    enabled: true,
    epoch: 1,
  });
  const admin = mk("admin", "Admin"),
    teacher = mk("teacher", "Teacher"),
    child = mk("student", "Child"),
    other = mk("student", "Other"),
    parent = mk("parent", "Parent"),
    stranger = mk("parent", "Stranger");
  const s = {
    version: 0,
    users: [admin, teacher, child, other, parent, stranger],
    rows: [],
  };
  const course = record("course", "Kids", "Published", admin.id, {
    teacher: teacher.id,
  });
  s.rows.push(course);
  for (const st of [child, other])
    operate(s, admin, {
      action: "create",
      kind: "enrollment",
      course: course.id,
      student: st.id,
    });
  const own = (kind, student, props = {}) => {
    const r = record(kind, kind + " of " + student.name, "Active", admin.id, {
      student: student.id,
      course: course.id,
      ...props,
    });
    s.rows.push(r);
    return r;
  };
  const evalChild = own("evaluation", child, { score: 90 }),
    evalOther = own("evaluation", other, { score: 40 }),
    pay = own("payment", child, { amount: 120 }),
    note = own("note", child),
    quiz = record("quiz", "Quiz", "Published", teacher.id, {
      course: course.id,
      questions: [{ prompt: "Noun", options: ["كتاب", "يكتب"] }],
    });
  s.rows.push(quiz);
  operate(s, teacher, {
    action: "create",
    kind: "message",
    ref: child.id,
    title: "Private",
    body: "For the child",
  });

  // Only an administrator links, only parent to student, never twice.
  const link = {
    action: "create",
    kind: "guardian",
    ref: parent.id,
    student: child.id,
  };
  assert.throws(() => operate(s, teacher, link));
  assert.throws(() => operate(s, admin, { ...link, ref: teacher.id }));
  assert.throws(() => operate(s, admin, { ...link, student: teacher.id }));
  assert.equal(view(s, parent).rows.length, 0);
  operate(s, admin, link);
  assert.throws(
    () => operate(s, admin, link),
    (e) => e.status === 409,
  );

  const seen = view(s, parent),
    ids = new Set(seen.rows.map((r) => r.id));
  for (const r of [course, evalChild, pay, quiz])
    assert(ids.has(r.id), r.title);
  for (const r of [evalOther, note]) assert(!ids.has(r.id), r.title);
  assert(
    !seen.rows.some((r) => ["message", "notice", "note"].includes(r.kind)),
  );
  assert.equal(seen.rows.find((r) => r.id === quiz.id).questions, undefined);
  assert(
    seen.rows.some((r) => r.kind === "guardian" && r.student === child.id),
  );
  assert(!seen.users.some((u) => u.id === other.id));
  assert(seen.users.every((u) => u.email === ""));
  assert.equal(view(s, stranger).rows.length, 0);

  // Parents change nothing.
  for (const p of [
    {
      action: "create",
      kind: "message",
      ref: teacher.id,
      title: "Hi",
      body: "Hi",
    },
    { action: "create", kind: "ticket", title: "Help", body: "Help" },
    { action: "create", kind: "submission", ref: quiz.id, body: "Answer" },
    { action: "read", id: seen.rows[0].id },
  ])
    assert.throws(() => operate(s, parent, p));

  // The community: a parent reads it and takes part, and only there.
  const talk = structuredClone(s);
  operate(talk, parent, { action: "feedPost", body: "<p>Thank you, teachers</p>", program: "Arabic Language" });
  assert(view(talk, parent).rows.some((r) => r.kind === "feedpost" && r.title === "Thank you, teachers"));
  assert.throws(() => operate(talk, parent, { action: "announce", audience: "all", body: "x" }));
  // A parent reads the classroom of the child's class.
  const placed = structuredClone(s);
  placed.rows.push(record("room", "12", "Active", admin.id, { capacity: 20 }));
  assert(view(placed, parent).rows.some((r) => r.kind === "room" && r.title === "12"));

  // Removing the link or disabling the child ends access.
  const copy = structuredClone(s);
  const g = copy.rows.find((r) => r.kind === "guardian");
  operate(copy, admin, { action: "status", id: g.id, status: "Removed" });
  assert.equal(view(copy, parent).rows.length, 0);
  const off = structuredClone(s);
  off.users.find((u) => u.id === child.id).enabled = false;
  assert.equal(view(off, parent).rows.length, 0);

  // RLS: the role is accepted and a parent reads no records directly.
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);",
    );
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    for (const u of s.users)
      await db.query("insert into auth.users values ($1)", [u.id]);
    await db.exec("set role service_role");
    assert.equal(
      (
        await db.query("select public.academy_commit($1::jsonb) result", [
          JSON.stringify(s),
        ])
      ).rows[0].result,
      true,
    );
    await db.exec("reset role;set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      parent.id,
    ]);
    assert.equal(
      (await db.query("select * from public.academy_records")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select role from public.academy_profiles")).rows[0].role,
      "parent",
    );
  } finally {
    await db.close();
  }
});

test("Saving only the changes gives the same stored state as a full commit", async () => {
  const { baseline, delta, empty } = await import("../lib/delta.ts");
  const [admin, student, teacher] = users.map((x) => ({ ...x, enabled: true }));
  const course = record("course", "Delta", "Published", admin.id, {
    teacher: teacher.id,
  });
  const s = {
    version: 0,
    users: users.map((u) => ({ ...u, enabled: true })),
    rows: [course],
  };
  operate(s, admin, {
    action: "create",
    kind: "enrollment",
    course: course.id,
    student: student.id,
  });
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);",
    );
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    for (const u of s.users)
      await db.query("insert into auth.users values ($1)", [u.id]);
    await db.exec("set role service_role");
    const rpc = async (fn, arg) =>
      (
        await db.query(`select public.${fn}($1::jsonb) r`, [
          JSON.stringify(arg),
        ])
      ).rows[0].r;
    // Notices and audit entries are stored apart from the snapshot.
    const shared = (rows) =>
      rows.filter((r) => !["notice", "audit"].includes(r.kind));
    const snapshot = async () =>
      (await db.query("select public.academy_snapshot() x")).rows[0].x;
    assert.equal(await rpc("academy_commit", s), true);

    // A request loads, changes a few things and saves only those.
    const loaded = await snapshot(),
      base = baseline(loaded);
    assert(empty(delta(loaded, base)));
    operate(loaded, teacher, {
      action: "create",
      kind: "session",
      course: course.id,
      title: "Week 1",
      start: "2098-02-01T10:00:00Z",
      end: "2098-02-01T10:45:00Z",
      repeats: [{ start: "2098-02-08T10:00:00Z", end: "2098-02-08T10:45:00Z" }],
    });
    const session = loaded.rows.find((r) => r.kind === "session");
    operate(loaded, admin, {
      action: "status",
      id: session.id,
      status: "Cancelled",
    });
    loaded.users.find((u) => u.id === teacher.id).name = "Renamed Teacher";
    const removed = loaded.rows.findLast((r) => r.kind === "notice");
    loaded.rows.splice(loaded.rows.indexOf(removed), 1);
    const changes = delta(loaded, base);
    assert(changes.inserts.length >= 2 && changes.upserts.length === 0);
    assert.equal(changes.deletes.length, 1);
    assert.equal(changes.users.length, 1);
    assert(
      JSON.stringify(changes).length < JSON.stringify(loaded).length,
      "delta is smaller than the full state",
    );
    assert.equal(await rpc("academy_apply", changes), true);
    const stored = await snapshot();
    assert.equal(stored.version, loaded.version + 1);
    assert.deepEqual(
      stored.rows,
      JSON.parse(JSON.stringify(shared(loaded.rows))),
    );
    assert.equal(
      stored.users.find((u) => u.id === teacher.id).name,
      "Renamed Teacher",
    );

    // An edit to an existing row is an upsert, and a stale save is refused.
    const again = await snapshot(),
      base2 = baseline(again);
    operate(again, admin, {
      action: "edit",
      id: again.rows.find((r) => r.kind === "session").id,
      title: "Renamed class",
      body: "",
    });
    const edit = delta(again, base2);
    assert.equal(edit.upserts.length, 1);
    assert.equal(await rpc("academy_apply", { ...edit, version: 0 }), false);
    assert.equal(await rpc("academy_apply", edit), true);
    assert.deepEqual(
      (await snapshot()).rows,
      JSON.parse(JSON.stringify(shared(again.rows))),
    );
    await db.exec("reset role;set role authenticated");
    await assert.rejects(() =>
      db.query("select public.academy_apply($1::jsonb)", [
        JSON.stringify(edit),
      ]),
    );
  } finally {
    await db.close();
  }
});

test("Notices and audit entries live apart from the snapshot and load per user", async () => {
  const { baseline, delta } = await import("../lib/delta.ts");
  const [admin, student, teacher, outsider] = users.map((x) => ({
    ...x,
    enabled: true,
  }));
  const course = record("course", "Events", "Published", admin.id, {
    teacher: teacher.id,
  });
  const empty = { version: 0, users: [], rows: [] };
  const s = {
    version: 0,
    users: users.map((u) => ({ ...u, enabled: true })),
    rows: [course],
  };
  operate(s, admin, {
    action: "create",
    kind: "enrollment",
    course: course.id,
    student: student.id,
  });
  operate(s, teacher, {
    action: "create",
    kind: "evaluation",
    course: course.id,
    student: student.id,
    title: "Check",
    score: 80,
    body: "Good",
  });
  s.rows.unshift(
    record("audit", "create", "Recorded", teacher.id, { body: "evaluation" }),
  );
  const notices = s.rows.filter((r) => r.kind === "notice");
  assert(notices.length >= 2 && notices.every((n) => n.ref === student.id));
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);",
    );
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    for (const u of s.users)
      await db.query("insert into auth.users values ($1)", [u.id]);
    await db.exec("set role service_role");
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const apply = async (d) =>
      (
        await q("select public.academy_apply($1::jsonb) r", [JSON.stringify(d)])
      )[0].r;
    const events = async (u, audit) =>
      (
        await q("select public.academy_events_for($1, $2, 100) x", [
          u.id,
          audit,
        ])
      )[0].x;
    assert.equal(await apply(delta(s, baseline(empty))), true);
    const snap = (await q("select public.academy_snapshot() x"))[0].x;
    assert(!snap.rows.some((r) => ["notice", "audit"].includes(r.kind)));
    assert.deepEqual(
      snap.rows.map((r) => r.id),
      s.rows
        .filter((r) => !["notice", "audit"].includes(r.kind))
        .map((r) => r.id),
    );
    const mine = await events(student, false);
    assert.equal(mine.length, notices.length);
    assert(mine.every((r) => r.kind === "notice" && r.ref === student.id));
    assert.equal((await events(teacher, false)).length, 0);
    const staff = await events(admin, true);
    assert.equal(staff.filter((r) => r.kind === "audit").length, 1);

    // A request loads the student's notices, marks one read and saves.
    const loaded = snap;
    const base = baseline(loaded);
    for (const r of mine) {
      loaded.rows.push(r);
      base.rows.set(r.id, JSON.stringify(r));
    }
    operate(loaded, student, { action: "read", id: mine[0].id });
    const d = delta(loaded, base);
    assert.equal(d.upserts.length, 1);
    assert.equal(d.inserts.length, 0);
    assert.equal(await apply(d), true);
    const after = await events(student, false);
    assert.equal(after.find((r) => r.id === mine[0].id).status, "Read");
    assert.equal(
      (
        await q(
          "select count(*)::int n from public.academy_records where kind in ('notice','audit')",
        )
      )[0].n,
      0,
    );

    // Direct reads: own notices only; administrators see all events.
    await db.exec("reset role;set role authenticated");
    const direct = async (u) => {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        u.id,
      ]);
      return (await db.query("select kind from public.academy_events")).rows;
    };
    assert.equal((await direct(student)).length, notices.length);
    assert.equal((await direct(teacher)).length, 0);
    assert.equal((await direct(outsider)).length, 0);
    assert.equal((await direct(admin)).length, notices.length + 1);
    await assert.rejects(() =>
      db.query("select public.academy_events_for($1, true, 10)", [admin.id]),
    );
  } finally {
    await db.close();
  }
});

test("Old sessions and attendance move to the archive with running totals", async () => {
  const { baseline, delta } = await import("../lib/delta.ts");
  const [admin, s1, teacher, s2] = users.map((x) => ({ ...x, enabled: true }));
  // One clock reading, so a class lasts exactly its minutes on a slow machine.
  const day = 864e5,
    now = Date.now(),
    at = (days, minutes = 0) =>
      new Date(now + days * day + minutes * 60e3).toISOString();
  const courseA = record("course", "A", "Published", admin.id, {
    teacher: teacher.id,
  });
  const courseB = record("course", "B", "Published", admin.id, {
    teacher: teacher.id,
  });
  const session = (c, days, minutes, status) =>
    record("session", "Class", status, teacher.id, {
      course: c.id,
      teacher: teacher.id,
      start: at(days),
      end: at(days, minutes),
    });
  const old1 = session(courseA, -90, 45, "Completed"),
    old2 = session(courseA, -80, 30, "Scheduled"),
    recent = session(courseA, -10, 45, "Completed"),
    future = session(courseA, 5, 45, "Scheduled"),
    kept = session(courseB, -90, 45, "Completed");
  const attend = (ses, st, status) =>
    record("attendance", "Class", status, teacher.id, {
      course: ses.course,
      ref: ses.id,
      student: st.id,
    });
  const subscription = Object.assign(
    record("subscription", "Monthly", "Active", admin.id, {
      student: s2.id,
      mode: "Classes",
      hours: 8,
      end: at(30),
    }),
    { created: at(-100) },
  );
  const s = {
    version: 0,
    users: users.map((u) => ({ ...u, enabled: true })),
    rows: [
      courseA,
      courseB,
      record("enrollment", "A", "Active", admin.id, {
        course: courseA.id,
        student: s1.id,
      }),
      record("enrollment", "B", "Active", admin.id, {
        course: courseB.id,
        student: s2.id,
      }),
      subscription,
      old1,
      old2,
      recent,
      future,
      kept,
      attend(old1, s1, "Present"),
      attend(old2, s1, "Absent"),
      attend(recent, s1, "Present"),
      attend(kept, s2, "Present"),
    ],
  };
  assert.throws(
    () =>
      operate(structuredClone(s), teacher, {
        action: "create",
        kind: "session",
        course: courseA.id,
        title: "Backdated",
        start: at(-90),
        end: at(-90, 45),
      }),
    (e) => e.status === 400,
  );
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);",
    );
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    for (const u of s.users)
      await db.query("insert into auth.users values ($1)", [u.id]);
    await db.exec("set role service_role");
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const snapshot = async () =>
      (await q("select public.academy_snapshot() x"))[0].x;
    assert.equal(
      (
        await q("select public.academy_apply($1::jsonb) r", [
          JSON.stringify(
            delta(s, baseline({ version: 0, users: [], rows: [] })),
          ),
        ])
      )[0].r,
      true,
    );
    const before = (await snapshot()).version;
    await assert.rejects(() => q("select public.academy_archive_old(10)"));
    const moved = (await q("select public.academy_archive_old(60) x"))[0].x;
    assert.deepEqual(moved, { sessions: 2, attendance: 2 });
    const snap = await snapshot();
    assert.equal(snap.version, before + 1);
    const ids = new Set(snap.rows.map((r) => r.id));
    for (const r of [old1, old2])
      assert(!ids.has(r.id), "archived " + r.status);
    for (const r of [recent, future, kept])
      assert(ids.has(r.id), "kept " + r.start);
    assert.equal(
      (await q("select count(*)::int n from public.academy_archive"))[0].n,
      4,
    );
    const tally = (id) =>
      snap.rows.find((r) => r.kind === "tally" && r.ref === id);
    assert.equal(Number(tally(teacher.id).completedMinutes), 45);
    assert.equal(Number(tally(teacher.id).scheduledMinutes), 30);
    assert.equal(tally(teacher.id).completedClasses, 1);
    assert.equal(tally(s1.id).present, 1);
    assert.equal(tally(s1.id).marked, 2);
    assert.equal(tally(s2.id), undefined, "subscription keeps course B");

    // Running again moves nothing and leaves totals unchanged.
    assert.deepEqual(
      (await q("select public.academy_archive_old(60) x"))[0].x,
      {
        sessions: 0,
        attendance: 0,
      },
    );
    const again = await snapshot();
    assert.deepEqual(
      again.rows.filter((r) => r.kind === "tally"),
      snap.rows.filter((r) => r.kind === "tally"),
    );

    // A later run adds to the existing totals.
    const more = await snapshot(),
      moreBase = baseline(more);
    const old3 = session(courseA, -70, 60, "Completed");
    more.rows.unshift(old3, attend(old3, s1, "Present"));
    assert.equal(
      (
        await q("select public.academy_apply($1::jsonb) r", [
          JSON.stringify(delta(more, moreBase)),
        ])
      )[0].r,
      true,
    );
    assert.deepEqual(
      (await q("select public.academy_archive_old(60) x"))[0].x,
      {
        sessions: 1,
        attendance: 1,
      },
    );
    const added = await snapshot();
    const total = (id) =>
      added.rows.find((r) => r.kind === "tally" && r.ref === id);
    assert.equal(Number(total(teacher.id).completedMinutes), 105);
    assert.equal(total(teacher.id).completedClasses, 2);
    assert.equal(total(s1.id).present, 2);
    assert.equal(total(s1.id).marked, 3);

    // Totals are visible to their owner and, for learners, to their teacher.
    const ref = (u) =>
      new Set(
        view(again, u)
          .rows.filter((r) => r.kind === "tally")
          .map((r) => r.ref),
      );
    assert.deepEqual([...ref(s1)], [s1.id]);
    assert(ref(teacher).has(teacher.id) && ref(teacher).has(s1.id));
    assert.equal(ref(s2).size, 0);
    await db.exec("reset role;set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      s1.id,
    ]);
    await assert.rejects(() =>
      db.query("select * from public.academy_archive"),
    );
    await assert.rejects(() =>
      db.query("select public.academy_archive_old(60)"),
    );
  } finally {
    await db.close();
  }
});

test("Archived history is read within each person's scope, page by page", async () => {
  const { baseline, delta } = await import("../lib/delta.ts");
  const { historyScope } = await import("../lib/domain.ts");
  const id = () => crypto.randomUUID();
  const mk = (role, name) => ({
    id: id(),
    role,
    name,
    email: name + "@example.test",
    enabled: true,
    epoch: 1,
  });
  const admin = mk("admin", "a"),
    teacher = mk("teacher", "t"),
    other = mk("teacher", "o"),
    kid = mk("student", "k"),
    peer = mk("student", "p"),
    loner = mk("student", "l"),
    parent = mk("parent", "m");
  const day = 864e5,
    at = (d, m = 0) => new Date(Date.now() + d * day + m * 60e3).toISOString();
  const c1 = record("course", "C1", "Published", admin.id, {
      teacher: teacher.id,
    }),
    c2 = record("course", "C2", "Published", admin.id, { teacher: other.id });
  const rows = [c1, c2];
  for (const [c, st] of [
    [c1, kid],
    [c1, peer],
    [c2, peer],
  ])
    rows.push(
      record("enrollment", c.title, "Active", admin.id, {
        course: c.id,
        student: st.id,
      }),
    );
  rows.push(
    record("guardian", "k", "Active", admin.id, {
      ref: parent.id,
      student: kid.id,
    }),
  );
  const sessions = [];
  for (let i = 0; i < 5; i++) {
    const ses = record("session", "Old " + i, "Completed", teacher.id, {
      course: c1.id,
      teacher: teacher.id,
      start: at(-100 - i),
      end: at(-100 - i, 45),
    });
    sessions.push(ses);
    rows.push(ses);
    for (const st of [kid, peer])
      rows.push(
        record("attendance", ses.title, "Present", teacher.id, {
          course: c1.id,
          ref: ses.id,
          student: st.id,
        }),
      );
  }
  const s = {
    version: 0,
    users: [admin, teacher, other, kid, peer, loner, parent],
    rows,
  };

  const scope = (u) => historyScope(s, u);
  assert.deepEqual(scope(kid), { courses: [c1.id], learners: [kid.id] });
  assert.deepEqual(scope(parent), { courses: [c1.id], learners: [kid.id] });
  assert.deepEqual(scope(loner), { courses: [], learners: [loner.id] });
  assert.deepEqual(scope(teacher), { courses: [c1.id], learners: null });
  assert.deepEqual(scope(other), { courses: [c2.id], learners: null });
  assert.equal(scope(admin).learners, null);
  assert.deepEqual(scope(admin).courses.sort(), [c1.id, c2.id].sort());

  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);",
    );
    for (const file of readdirSync("supabase/migrations").sort())
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
    for (const u of s.users)
      await db.query("insert into auth.users values ($1)", [u.id]);
    await db.exec("set role service_role");
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    await q("select public.academy_apply($1::jsonb)", [
      JSON.stringify(delta(s, baseline({ version: 0, users: [], rows: [] }))),
    ]);
    assert.deepEqual(
      (await q("select public.academy_archive_old(60) x"))[0].x,
      {
        sessions: 5,
        attendance: 10,
      },
    );
    const read = async (sc, before, limit) =>
      (
        await q("select public.academy_archive_read($1, $2, $3, $4) x", [
          sc.courses,
          sc.learners,
          before ?? new Date().toISOString(),
          limit,
        ])
      )[0].x;
    const mine = await read(scope(kid), null, 200);
    const mineSessions = mine.filter((r) => r.kind === "session");
    assert.equal(mineSessions.length, 5);
    assert.deepEqual(
      mineSessions.map((r) => r.id),
      sessions.map((r) => r.id),
      "newest first",
    );
    const att = mine.filter((r) => r.kind === "attendance");
    assert.equal(att.length, 5);
    assert(
      att.every((r) => r.student === kid.id),
      "only the learner's own attendance",
    );
    assert.equal(
      (await read(scope(parent), null, 200)).filter(
        (r) => r.kind === "attendance",
      ).length,
      5,
    );
    assert.equal(
      (await read(scope(teacher), null, 200)).filter(
        (r) => r.kind === "attendance",
      ).length,
      10,
    );
    assert.equal((await read(scope(other), null, 200)).length, 0);
    assert.equal((await read(scope(loner), null, 200)).length, 0);
    // Paging: two at a time, each page older than the last.
    const p1 = (await read(scope(kid), null, 2)).filter(
      (r) => r.kind === "session",
    );
    const p2 = (await read(scope(kid), p1.at(-1).start, 2)).filter(
      (r) => r.kind === "session",
    );
    assert.deepEqual(
      [...p1, ...p2].map((r) => r.id),
      sessions.slice(0, 4).map((r) => r.id),
    );
    await db.exec("reset role;set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      kid.id,
    ]);
    await assert.rejects(() =>
      db.query("select public.academy_archive_read($1, null, now(), 10)", [
        [c1.id],
      ]),
    );
  } finally {
    await db.close();
  }
});

test("Administrators get a compact view and page through large lists", async () => {
  const { compactView, listRows, pagedKinds } =
    await import("../lib/domain.ts");
  const [admin, s1, teacher, s2] = users.map((x) => ({ ...x, enabled: true }));
  const course = record("course", "Paged", "Published", admin.id, {
      teacher: teacher.id,
    }),
    other = record("course", "Other", "Published", admin.id, {
      teacher: teacher.id,
    });
  const s = {
    version: 3,
    users: users.map((u) => ({ ...u, enabled: true })),
    rows: [course, other],
  };
  const quiz = record("quiz", "Q", "Published", teacher.id, {
      course: course.id,
    }),
    untouched = record("quiz", "Q2", "Published", teacher.id, {
      course: course.id,
    });
  s.rows.push(quiz, untouched);
  for (let i = 0; i < 150; i++)
    s.rows.unshift(
      record(
        "submission",
        "Answer " + i,
        i % 3 ? "Graded" : "Submitted",
        s1.id,
        {
          course: i % 2 ? course.id : other.id,
          student: i % 5 ? s1.id : s2.id,
          ref: quiz.id,
          body: i === 42 ? "needle in the answer" : "text",
        },
      ),
    );
  s.rows.unshift(
    record("attendance", "Class", "Present", teacher.id, {
      course: course.id,
      student: s1.id,
    }),
  );
  // Compact view: no paged kinds for administrators, quizzes marked answered.
  const v = compactView(s, admin);
  assert(!v.rows.some((r) => pagedKinds.includes(r.kind)));
  assert.equal(v.rows.find((r) => r.id === quiz.id).answered, true);
  assert.equal(v.rows.find((r) => r.id === untouched.id).answered, undefined);
  assert.deepEqual(
    compactView(s, teacher),
    view(s, teacher),
    "others unchanged",
  );
  // Paging, newest first, with totals.
  const page1 = listRows(s, admin, { kind: "submission" });
  assert.equal(page1.total, 150);
  assert.equal(page1.rows.length, 100);
  assert.equal(page1.rows[0].title, "Answer 149");
  const page2 = listRows(s, admin, { kind: "submission", offset: 100 });
  assert.equal(page2.rows.length, 50);
  assert.equal(page2.rows.at(-1).title, "Answer 0");
  // Filters.
  assert.equal(
    listRows(s, admin, { kind: "submission", status: "Submitted" }).total,
    50,
  );
  assert.equal(
    listRows(s, admin, { kind: "submission", person: s2.id }).total,
    30,
  );
  assert.equal(
    listRows(s, admin, { kind: "submission", course: course.id }).total,
    75,
  );
  assert.equal(
    listRows(s, admin, { kind: "submission", query: "NEEDLE" }).total,
    1,
  );
  assert.equal(
    listRows(s, admin, { kind: "submission", query: "paged" }).total,
    75,
    "course name",
  );
  assert.equal(
    listRows(s, admin, {
      kinds: pagedKinds,
      person: s1.id,
      export: true,
      limit: 5000,
    }).total,
    121,
  );
  assert.equal(
    listRows(s, admin, { kind: "submission", limit: 5000 }).rows.length,
    100,
    "normal pages stay at 100",
  );
  assert.equal(
    listRows(s, admin, { kind: "submission", export: true, limit: 5000 }).rows
      .length,
    150,
  );
  // Only administrators, only paged kinds.
  assert.throws(() => listRows(s, teacher, { kind: "submission" }));
  assert.throws(() => listRows(s, s1, { kind: "submission" }));
  assert.throws(
    () => listRows(s, admin, { kind: "course" }),
    (e) => e.status === 400,
  );
});

test("Academy emails escape user text and stay silent without a provider", async () => {
  const mail = await import("../lib/mail.ts");
  delete process.env.RESEND_API_KEY;
  assert.equal(mail.mailConfigured(), false);
  const evil = '<script>alert(1)</script>"&';
  const m = mail.placementConfirmation(
    "x@example.test",
    evil,
    "Arabic Language",
    "ar",
  );
  assert(!m.html.includes("<script>") && m.html.includes("&lt;script&gt;"));
  assert(m.subject.startsWith("استلمنا"));
  const r = mail.resetMail(
    "x@example.test",
    "Sara",
    "https://academy.example/reset?token=a.b",
    60,
  );
  assert(
    r.html.includes("https://academy.example/reset?token=a.b") &&
      r.text.includes("60"),
  );
  assert(r.html.includes('dir="rtl"') && r.html.includes('dir="ltr"'));
  const alert = mail.academyAlert("inbox@example.test", "placement", [
    ["Name", evil],
    ["Country", ""],
  ]);
  assert(!alert.html.includes("<script>") && !alert.text.includes("Country"));
  assert.equal(await mail.sendMail(r), false, "nothing is sent without a key");
});

test("Live class booking: the visitor's own clock, limits, privacy and status", () => {
  // Cairo is UTC+2 in winter and UTC+3 in summer; New York changes on 14 March 2027.
  const at = (d, t, z) => zonedInstant(d, t, z).toISOString();
  assert.equal(at("2027-01-10", "18:00", "Africa/Cairo"), "2027-01-10T16:00:00.000Z");
  assert.equal(at("2027-07-10", "18:00", "Africa/Cairo"), "2027-07-10T15:00:00.000Z");
  assert.equal(at("2027-03-14", "01:30", "America/New_York"), "2027-03-14T06:30:00.000Z");
  assert.equal(at("2027-03-14", "03:30", "America/New_York"), "2027-03-14T07:30:00.000Z");
  assert.equal(at("2027-01-10", "00:15", "Asia/Kolkata"), "2027-01-09T18:45:00.000Z");
  for (const bad of [["2027-02-31", "10:00", "UTC"], ["2027-01-10", "25:00", "UTC"], ["2027-01-10", "10:00", "invented"]])
    assert.throws(() => at(...bad));
  const data = structuredClone(state),
    day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10),
    p = {
      kind: "booking",
      name: "Booker",
      email: "booker@example.test",
      learner: "Child",
      program: "Arabic Language",
      zone: "Africa/Cairo",
      date: day(3),
      time: "18:00",
    };
  publicRequest(data, p);
  const row = data.rows.find((r) => r.kind === "booking");
  assert.equal(row.start, zonedInstant(p.date, p.time, p.zone).toISOString());
  assert.equal(row.audience, "Child");
  assert.throws(() => publicRequest(data, p), (e) => e.status === 429);
  const refuse = (more) =>
    assert.throws(() => publicRequest(data, { ...p, email: "z@example.test", ...more }));
  refuse({ date: day(-2) });
  refuse({ date: day(120) });
  refuse({ learner: "Other" });
  refuse({ phone: "<b>1</b>" });
  refuse({ website: "spam" });
  for (const u of [teacher, student, outsider].map((x) => ({ ...x, enabled: true })))
    assert(!view(data, u).rows.some((r) => r.kind === "booking"));
  assert(view(data, admin).rows.some((r) => r.id === row.id));
  assert.throws(() => operate(data, { ...teacher, enabled: true }, { action: "status", id: row.id, status: "Confirmed" }));
  operate(data, admin, { action: "status", id: row.id, status: "Confirmed", level: "Agreed" });
  assert.equal(data.rows.find((r) => r.id === row.id).status, "Confirmed");
});
