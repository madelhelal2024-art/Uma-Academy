import test from "node:test";
import assert from "node:assert/strict";
import { finishRegistration, operate, readRegistration, record, view } from "../lib/domain.ts";
import { admissions, isChild } from "../lib/admission.ts";

const FILES = ["registration", "document", "leveltest", "datachange"];
function setup() {
  const roles = ["admin", "teacher", "student", "parent", "secretary", "head", "head", "student", "accountant", "parent"];
  const users = roles.map((role, i) => ({ id: "00000000-0000-4000-8000-0000000000" + (10 + i), role, name: role + i, email: role + i + "@example.test", enabled: true, epoch: 1 }));
  const [admin, teacher, other, stranger, secretary, head, head2, plain, accountant] = users;
  const s = { version: 1, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  const course = record("course", "Arabic 1", "Published", admin.id, { program: "Arabic Language", teacher: teacher.id, units: [] });
  s.rows.push(course);
  run(admin, { action: "saveDepartment", title: "Arabic", ref: head.id, items: ["Arabic Language"] });
  run(admin, { action: "saveDepartment", title: "English", ref: head2.id, items: ["English Language"] });
  const person = (n) => ({ name: n, email: n + "@example.test", password: "a-long-password", phone: "" });
  const reg = readRegistration(s, secretary, { student: person("kid"), parent: { ...person("mum"), phone: "+20100" }, program: "Arabic Language" });
  const make = (x, role) => (users.push({ id: crypto.randomUUID(), name: x.name, email: x.email, role, enabled: true, epoch: 1 }), users.at(-1));
  const kid = make(reg.student, "student"), mum = make(reg.parent, "parent");
  finishRegistration(s, secretary, reg, { student: kid.id, parent: mum.id });
  const last = (kind) => s.rows.find((r) => r.kind === kind);
  const file = (u, mode = "application/pdf") => (s.rows.unshift(record("file", "scan.pdf", "Private", u.id, { mode, size: 5 })), s.rows[0].id);
  const stage = () => admissions(s.rows, kid.id)[0];
  const notices = (u) => s.rows.filter((r) => r.kind === "notice" && r.ref === u.id).map((r) => r.title);
  const test = (p = {}) => run(secretary, { action: "levelTest", student: kid.id, mode: "Level test", score: 72, level: "Level 2", start: "2026-01-05", ...p });
  const place = (u = secretary) => run(u, { action: "create", kind: "enrollment", course: course.id, student: kid.id });
  return { s, run, admin, teacher, other, stranger, secretary, head, head2, plain, accountant, kid, mum, course, last, file, stage, notices, test, place };
}

test("a file moves by its records: details, documents, test, approval, group", () => {
  const x = setup();
  assert.equal(x.stage().stage, "File incomplete");
  assert.deepEqual(x.stage().missing, ["Date of birth", "Nationality", "Passport or ID", "Personal photo"]); // the parent's phone is enough
  x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Arabic Language", born: "2018-03-04", country: "Indonesia", phone: "" });
  // A child needs who to call, who collects them, health alerts and a birth certificate.
  assert.deepEqual(x.stage().missing, ["Emergency contact", "Who may collect the child", "Health alerts", "Passport or ID", "Personal photo", "Birth certificate"]);
  x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Arabic Language", born: "1990-03-04", country: "Indonesia", phone: "" });
  assert.deepEqual(x.stage().missing, ["Passport or ID", "Personal photo"]);
  x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Arabic Language", born: "2018-03-04", country: "Indonesia", phone: "", emergency: "Aunt +20155", pickup: "Mother", health: "Nuts" });
  for (const category of ["Passport or ID", "Personal photo", "Birth certificate"]) x.run(x.secretary, { action: "docAdd", student: x.kid.id, category, file: x.file(x.secretary) });
  assert.equal(x.stage().stage, "Waiting for the level test");
  assert.throws(() => x.place(), /approves the level first/);
  assert.throws(() => x.test({ score: "" }), /mark/);
  assert.throws(() => x.test({ score: 101 }), /mark/);
  assert.throws(() => x.test({ mode: "Without a test", score: "" }), /why there is no test/);
  x.test({ file: x.file(x.secretary) });
  assert.equal(x.stage().stage, "Waiting for approval");
  assert.throws(() => x.test(), /already waiting/);
  assert.ok(x.notices(x.head).some((t) => t.startsWith("Level to approve")));
  assert.equal(x.notices(x.head2).length, 0);
  // Another department, the secretariat, teachers and families cannot decide.
  const id = x.last("leveltest").id;
  for (const u of [x.head2, x.secretary, x.teacher, x.kid, x.mum, x.accountant])
    assert.throws(() => x.run(u, { action: "levelDecide", id, decision: "Approve", level: "Level 2" }), (e) => e.status === 403);
  assert.throws(() => x.run(x.head, { action: "levelDecide", id, decision: "Approve", level: "Level 3" }), /why the level was changed/);
  assert.throws(() => x.run(x.head, { action: "levelDecide", id, decision: "Return" }), /reason/);
  x.run(x.head, { action: "levelDecide", id, decision: "Return", body: "The writing part is missing" });
  assert.equal(x.stage().stage, "Waiting for the level test");
  x.test();
  x.run(x.head, { action: "levelDecide", id: x.last("leveltest").id, decision: "Approve", level: "Level 3", body: "Reads well" });
  const t = x.last("leveltest");
  assert.deepEqual([t.level, t.approved, t.teacher, !!t.respondedAt], ["Level 2", "Level 3", x.head.id, true]);
  assert.throws(() => x.run(x.head, { action: "levelDecide", id: t.id, decision: "Approve", level: "Level 1", body: "x" }), /already decided/);
  assert.deepEqual([x.stage().reg.level, x.stage().stage], ["Level 3", "Waiting for a group"]);
  assert.ok(x.notices(x.mum).some((n) => n.startsWith("Your level was approved")));
  x.place();
  assert.equal(x.stage().stage, "Active");
});

test("levels of a program without a head reach the administration", () => {
  const x = setup();
  x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Holy Qur’an" });
  x.test();
  assert.ok(x.notices(x.admin).some((t) => t.startsWith("Level to approve")));
  assert.throws(() => x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Speaking" }), /waiting for approval/);
  x.run(x.admin, { action: "levelDecide", id: x.last("leveltest").id, decision: "Approve", level: "Level 2" });
  // Another program needs its own level.
  x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Speaking" });
  assert.equal(x.last("registration").level, undefined);
  assert.throws(() => x.place(), /approves the level first/);
});

test("documents: only the office and the family read them, and only a person's own upload goes in", () => {
  const x = setup();
  const add = (u, p) => x.run(u, { action: "docAdd", student: x.kid.id, category: "Passport or ID", ...p });
  assert.throws(() => add(x.secretary, { file: x.file(x.teacher) }), /Access denied/);
  assert.throws(() => add(x.secretary, { file: x.file(x.secretary, "text/html") }), /PDF or a picture/);
  for (const u of [x.head, x.teacher, x.kid, x.mum, x.accountant]) assert.throws(() => add(u, { file: x.file(u) }), (e) => e.status === 403);
  const first = x.file(x.secretary), second = x.file(x.secretary);
  add(x.secretary, { file: first });
  add(x.secretary, { file: second });
  // What a person may open is what their rows name (see api/files).
  const opens = (u, id) => view(x.s, u).rows.some((r) => r.file === id);
  for (const u of [x.secretary, x.kid, x.mum]) assert.deepEqual([opens(u, first), opens(u, second)], [false, true]);
  for (const u of [x.head, x.head2, x.teacher, x.other, x.stranger, x.accountant]) assert.ok(!opens(u, second));
  x.run(x.secretary, { action: "docRemove", id: x.last("document").id });
  assert.ok(!opens(x.mum, second));
  assert.throws(() => x.run(x.secretary, { action: "docRules", items: [] }), /Access denied/);
  x.run(x.admin, { action: "docRules", items: ["Personal photo"] });
  assert.ok(x.stage().missing.includes("Personal photo") && !x.stage().missing.includes("Passport or ID"));
});

test("a head reads the learners of their programs without personal details; a family without staff notes", () => {
  const x = setup();
  x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Arabic Language", born: "2018-03-04", country: "Indonesia", phone: "+20111" });
  x.test({ body: "note for the head" });
  const seen = (u) => view(x.s, u).rows.filter((r) => FILES.includes(r.kind));
  assert.equal(seen(x.head).length, 2);
  assert.ok(!JSON.stringify(view(x.s, x.head).rows).match(/2018-03-04|Indonesia|\+20111/));
  assert.equal(admissions(view(x.s, x.head).rows)[0].stage, "Waiting for approval");
  for (const u of [x.head2, x.teacher, x.other, x.plain, x.stranger, x.accountant]) assert.equal(seen(u).length, 0);
  for (const u of [x.kid, x.mum]) {
    assert.deepEqual(seen(u).map((r) => r.kind), ["registration"]);
    assert.ok(!JSON.stringify(seen(u)).includes("note for the head"));
  }
});

test("states: suspension frees the seat and reactivation returns the learner to it", () => {
  const x = setup();
  x.test();
  x.run(x.head, { action: "levelDecide", id: x.last("leveltest").id, decision: "Approve", level: "Level 2" });
  x.place();
  const state = (status, body = "why") => x.run(x.secretary, { action: "fileState", id: x.last("registration").id, status, body });
  const active = () => x.s.rows.filter((r) => r.kind === "enrollment" && r.student === x.kid.id && r.status === "Active").length;
  assert.throws(() => state("Suspended", ""));
  state("Suspended");
  assert.deepEqual([x.stage().stage, active()], ["Suspended", 0]);
  assert.throws(() => x.place(), /Reactivate/);
  const e = x.last("enrollment");
  assert.throws(() => x.run(x.secretary, { action: "status", id: e.id, status: "Active" }), /Reactivate/);
  state("Registered");
  assert.deepEqual([x.stage().stage, active()], ["Active", 1]);
  state("Graduated");
  assert.deepEqual([x.stage().stage, active()], ["Graduated", 0]);
  for (const u of [x.head, x.kid, x.mum, x.teacher]) assert.throws(() => x.run(u, { action: "fileState", id: x.last("registration").id, status: "Registered", body: "x" }), (e) => e.status === 403);
});

test("details: the family asks and the secretariat decides", () => {
  const x = setup();
  const ask = (u, changes, more = {}) => x.run(u, { action: "dataRequest", student: x.kid.id, changes, ...more });
  assert.throws(() => ask(x.stranger, { name: "X" }), /Access denied/);
  assert.throws(() => ask(x.teacher, { name: "X" }), /Access denied/);
  assert.throws(() => ask(x.plain, { name: "X" }), /no file/); // a learner asks for themself only
  assert.throws(() => ask(x.mum, { name: "kid" }), /at least one/);
  assert.throws(() => ask(x.mum, { born: "2999-01-01" }), /date of birth/);
  ask(x.mum, { name: "Kid Full Name", phone: "+20122", born: "2018-03-05", email: "evil@example.test" }, { body: "as in the passport" });
  assert.deepEqual(x.last("datachange").changes, { name: "Kid Full Name", phone: "+20122", born: "2018-03-05" });
  assert.throws(() => ask(x.kid, { name: "Again" }), /still waiting/);
  assert.equal(x.kid.name, "kid");
  const decide = (u, decision, body) => x.run(u, { action: "dataDecide", id: x.last("datachange").id, decision, body });
  for (const u of [x.mum, x.kid, x.head, x.teacher]) assert.throws(() => decide(u, "Approve"), (e) => e.status === 403);
  decide(x.secretary, "Approve");
  assert.equal(x.kid.name, "Kid Full Name");
  assert.equal(x.last("registration").born, "2018-03-05");
  assert.ok(x.notices(x.mum).some((n) => n.startsWith("Data change approved")));
  // Settings no longer change what the secretariat keeps.
  x.run(x.kid, { action: "saveProfile", name: "Nickname", phone: "0", city: "Cairo" });
  const profile = x.s.rows.find((r) => r.kind === "profile" && r.ref === x.kid.id);
  assert.deepEqual([x.kid.name, profile.phone, profile.city], ["Kid Full Name", "+20122", "Cairo"]);
  ask(x.kid, { country: "Malaysia" });
  assert.throws(() => decide(x.secretary, "Decline", ""));
  decide(x.secretary, "Decline", "Bring the passport");
  assert.equal(x.last("registration").country, "");
});

test("children: the age turns on the birthday, and health alerts reach only the office, the teachers and the family", () => {
  const now = new Date(), day = (years, days) => new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate() + days)).toISOString().slice(0, 10);
  assert.deepEqual([isChild(day(18, -2)), isChild(day(18, 2)), isChild(undefined)], [false, true, false]);
  const x = setup();
  x.run(x.secretary, { action: "fileSave", id: x.last("registration").id, program: "Arabic Language", born: "2018-03-04", country: "Indonesia", emergency: "Aunt +20155", pickup: "Mother", health: "Nuts" });
  const reads = (u) => JSON.stringify(view(x.s, u).rows).includes("Nuts");
  assert.ok(!reads(x.teacher)); // not their learner yet
  x.place(x.admin);
  for (const u of [x.admin, x.secretary, x.teacher, x.kid, x.mum]) assert.ok(reads(u), u.role);
  for (const u of [x.head, x.head2, x.other, x.stranger, x.accountant, x.plain]) assert.ok(!reads(u), u.role);
  const seen = view(x.s, x.teacher).rows.find((r) => r.kind === "safety");
  assert.deepEqual([seen.student, seen.pickup, seen.born, seen.country], [x.kid.id, "Mother", undefined, undefined]);
  // Who may collect a child changes only through the secretariat.
  x.run(x.mum, { action: "dataRequest", student: x.kid.id, changes: { pickup: "Mother, uncle", health: "Nuts" } });
  assert.deepEqual(x.last("datachange").changes, { pickup: "Mother, uncle" });
  assert.equal(x.last("registration").pickup, "Mother");
  x.run(x.secretary, { action: "dataDecide", id: x.last("datachange").id, decision: "Approve" });
  assert.deepEqual([x.last("registration").pickup, x.last("registration").health], ["Mother, uncle", "Nuts"]);
  // The administration sets the children's documents apart.
  x.run(x.admin, { action: "docRules", items: [], rules: ["Residence permit"] });
  assert.deepEqual(x.stage().missing, ["Residence permit"]);
});
