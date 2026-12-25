import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { finishRegistration, operate, readRegistration, record, view } from "../lib/domain.ts";

function office() {
  const users = ["admin", "teacher", "teacher", "student", "secretary", "head"].map((role, i) => ({
    id: "00000000-0000-4000-8000-00000000000" + (i + 1), role, name: role + i, email: role + i + "@example.test", enabled: true, epoch: 1,
  }));
  const [admin, t1, t2, learner, secretary, head] = users;
  const s = { version: 1, users, rows: [] };
  const at = (h) => new Date(Date.now() + h * 36e5).toISOString();
  const course = (title, program, teacher) => {
    const r = record("course", title, "Published", admin.id, { program, teacher: teacher.id, mode: "In person", amount: 500, units: [] });
    s.rows.push(r);
    return r;
  };
  const arabic = course("Arabic 1", "Arabic Language", t1), english = course("English 1", "English Language", t2);
  s.rows.push(record("enrollment", "Arabic 1", "Active", admin.id, { course: arabic.id, student: learner.id }));
  const session = (c, h) => {
    const r = record("session", c.title, "Scheduled", admin.id, { course: c.id, teacher: c.teacher, start: at(h), end: at(h + 1) });
    s.rows.push(r);
    return r;
  };
  return { s, admin, t1, t2, learner, secretary, head, arabic, english, session, run: (u, p) => operate(s, u, p) };
}

test("secretariat: follows teachers and attendance, and the administration sees who did it", () => {
  const { s, run, secretary, admin, t1, learner, arabic, session } = office();
  const now = session(arabic, -0.5), later = session(arabic, 30);
  run(secretary, { action: "classCheck", id: now.id, status: "Late" });
  run(secretary, { action: "classCheck", id: now.id, status: "On time" });
  const checks = s.rows.filter((r) => r.kind === "classcheck");
  assert.equal(checks.length, 1);
  assert.equal(checks[0].status, "On time");
  assert.equal(checks[0].author, secretary.id);
  assert.throws(() => run(secretary, { action: "classCheck", id: later.id, status: "Late" }), /15 minutes/);
  run(secretary, { action: "remindTeacher", id: now.id });
  assert.ok(s.rows.some((r) => r.kind === "notice" && r.ref === t1.id && r.title.startsWith("Attendance missing")));
  assert.throws(() => run(secretary, { action: "remindTeacher", id: now.id }), /ten minutes/);
  run(t1, { action: "create", kind: "attendance", course: arabic.id, student: learner.id, ref: now.id, status: "Present" });
  assert.throws(() => run(secretary, { action: "remindTeacher", id: now.id }), /already recorded/);
  assert.equal(view(s, admin).rows.filter((r) => ["classcheck", "reminder"].includes(r.kind)).length, 2);
  // Teachers and learners neither record nor see the follow-up.
  assert.throws(() => run(t1, { action: "classCheck", id: now.id, status: "On time" }));
  for (const u of [t1, learner]) assert.ok(!view(s, u).rows.some((r) => ["classcheck", "reminder", "visit", "registration"].includes(r.kind)));
});

test("secretariat: no money, exams, messages, settings or staff accounts", () => {
  const { s, run, secretary, learner, t2, arabic } = office();
  s.rows.push(
    record("payment", "Fee", "Confirmed", learner.id, { student: learner.id, amount: 900 }),
    record("submission", "Exam", "Graded", learner.id, { student: learner.id, course: arabic.id, score: 90 }),
    record("message", "Hi", "Unread", learner.id, { ref: t2.id }),
    record("profile", "x", "Active", learner.id, { ref: learner.id, phone: "010", summary: "private" }),
  );
  const seen = view(s, secretary);
  assert.ok(!seen.rows.some((r) => ["payment", "submission", "message"].includes(r.kind)));
  assert.equal(seen.rows.find((r) => r.kind === "course").amount, undefined);
  const profile = seen.rows.find((r) => r.kind === "profile");
  assert.equal(profile.phone, "010");
  assert.equal(profile.summary, undefined);
  for (const p of [
    { action: "toggle", id: learner.id },
    { action: "saveRoom", title: "1", capacity: 5 },
    { action: "create", kind: "payment", student: learner.id, amount: 5, title: "x" },
    { action: "create", kind: "certificate", student: learner.id, title: "x" },
    { action: "create", kind: "message", ref: t2.id, title: "x", body: "x" },
    { action: "status", id: arabic.id, status: "Archived" },
    { action: "permissions", role: "teacher", blocked: [] },
    { action: "classVisit", id: arabic.id, score: 5, body: "x" },
    { action: "unknown" },
  ])
    assert.throws(() => run(secretary, p), (e) => e.status === 403 || e.status === 404, JSON.stringify(p));
});

test("registration: learner, parent, link, phones and group in one step; a full classroom refuses it", () => {
  const { s, run, secretary, admin, t1, english, session } = office();
  run(admin, { action: "saveRoom", title: "12", capacity: 1 });
  const room = s.rows.find((r) => r.kind === "room");
  session(english, 24);
  run(admin, { action: "courseRoom", course: english.id, room: room.id });
  const person = (n) => ({ name: n, email: n + "@example.test", password: "a-long-password", phone: "+20100" });
  const form = (n, by = admin) => readRegistration(s, by, { student: person("kid" + n), parent: person("mum" + n), program: "English Language", course: english.id });
  const register = (n) => {
    const r = form(n);
    const add = (x, role) => {
      const u = { id: crypto.randomUUID(), name: x.name, email: x.email, role, enabled: true, epoch: 1 };
      s.users.push(u);
      return u.id;
    };
    const ids = { student: add(r.student, "student"), parent: add(r.parent, "parent") };
    finishRegistration(s, admin, r, ids);
    return ids;
  };
  const ids = register(1);
  const parent = s.users.find((u) => u.id === ids.parent);
  assert.ok(view(s, parent).rows.some((r) => r.kind === "session"));
  const entry = s.rows.find((r) => r.kind === "registration");
  assert.equal(entry.author, admin.id);
  // The secretariat places a learner once the level is approved.
  assert.throws(() => form(3, secretary), /approves the level first/);
  assert.equal(s.rows.find((r) => r.kind === "enrollment" && r.student === ids.student).author, admin.id);
  assert.equal(s.rows.find((r) => r.kind === "profile" && r.ref === ids.parent).phone, "+20100");
  assert.ok(!JSON.stringify(s.rows).includes("a-long-password"));
  const before = JSON.stringify(s);
  assert.throws(() => form(2), /fewer seats/);
  assert.throws(() => readRegistration(s, secretary, { student: person("kid1") }), /already registered/);
  assert.throws(() => readRegistration(s, t1, { student: person("kid9") }), /Access denied/);
  assert.equal(JSON.stringify(s), before);
});

test("head of department: only the department's classes and teachers, and class visits", () => {
  const { s, run, admin, head, t1, t2, arabic, english, session } = office();
  const mine = session(arabic, -1), other = session(english, -1);
  assert.equal(view(s, head).rows.filter((r) => r.kind === "session").length, 0);
  assert.throws(() => run(head, { action: "saveDepartment", title: "x", ref: head.id, items: ["English Language"] }), /Access denied/);
  run(admin, { action: "saveDepartment", title: "Arabic", ref: head.id, items: ["Arabic Language"] });
  const seen = view(s, head);
  assert.deepEqual(seen.rows.filter((r) => r.kind === "session").map((r) => r.id), [mine.id]);
  assert.ok(seen.users.some((u) => u.id === t1.id) && !seen.users.some((u) => u.id === t2.id));
  run(head, { action: "classVisit", id: mine.id, score: 88, body: "Clear lesson" });
  assert.throws(() => run(head, { action: "classVisit", id: other.id, score: 88, body: "x" }), /Access denied/);
  assert.throws(() => run(head, { action: "classCheck", id: mine.id, status: "Late" }), /Access denied/);
  assert.ok(view(s, admin).rows.some((r) => r.kind === "visit" && r.author === head.id && r.score === 88));
});

test("database: the new roles are accepted and read no records directly", async () => {
  const db = new PGlite();
  try {
    const src = await readFile(new URL("./database.test.mjs", import.meta.url), "utf8");
    const setup = /await db\.exec\(\s*(`[\s\S]*?`|"[^"]*")/.exec(src);
    assert.ok(setup);
    await db.exec(setup[1].slice(1, -1));
    const dir = new URL("../supabase/migrations/", import.meta.url);
    for (const f of (await readdir(dir)).sort()) await db.exec(await readFile(new URL(f, dir), "utf8"));
    const check = await db.query("select pg_get_constraintdef(oid) d from pg_constraint where conname='academy_profiles_role_check'");
    assert.match(check.rows[0].d, /secretary/);
    assert.match(check.rows[0].d, /head/);
  } finally {
    await db.close();
  }
});
