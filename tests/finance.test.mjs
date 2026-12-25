import { test } from "node:test";
import assert from "node:assert/strict";
import { operate, view, available } from "../lib/domain.ts";
import { quote, placeOrder, fulfil } from "../lib/store.ts";

function world() {
  const users = ["admin", "teacher", "teacher", "student"].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Finance " + i,
    email: "f" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  const [admin, main, helper, learner] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  for (const [title, amount] of [
    ["Level A", 100],
    ["Level B", 300],
  ]) {
    run(admin, {
      action: "create",
      kind: "course",
      program: "Arabic Language",
      teacher: main.id,
      title,
    });
    const c = s.rows.find((r) => r.kind === "course" && r.title === title);
    c.status = "Published";
    c.amount = amount;
  }
  const [a, b] = ["Level A", "Level B"].map((t) =>
    s.rows.find((r) => r.kind === "course" && r.title === t),
  );
  return { s, run, admin, main, helper, learner, a, b };
}

test("co-instructors teach the course; only admins set the team", () => {
  const { s, run, admin, main, helper, a } = world();
  assert.throws(() =>
    run(main, { action: "saveTeam", course: a.id, team: [helper.id] }),
  );
  assert.throws(
    () => run(admin, { action: "saveTeam", course: a.id, team: [main.id] }),
    /already on the team/,
  );
  run(admin, {
    action: "saveTeam",
    course: a.id,
    team: [helper.id],
    share: 40,
  });
  assert.deepEqual(a.team, [helper.id]);
  assert.ok(view(s, helper).rows.some((r) => r.id === a.id));
  run(helper, {
    action: "create",
    kind: "announcement",
    course: a.id,
    title: "Hello",
    body: "Class",
  });
});

test("sales: the teacher's share after discounts, bundles split by price", () => {
  const { s, run, admin, main, learner, a, b } = world();
  run(admin, { action: "saveTeam", course: a.id, team: [], share: 50 });
  run(admin, { action: "saveTeam", course: b.id, team: [], share: 50 });
  run(admin, {
    action: "saveBundle",
    title: "A and B",
    summary: "Both",
    items: [a.id, b.id],
    amount: 200,
    status: "Published",
  });
  const bundle = s.rows.find((r) => r.kind === "bundle");
  const order = placeOrder(s, learner, quote(s, learner, [bundle.id]));
  fulfil(s, order, "test");
  const earned = s.rows.filter((r) => r.kind === "earning");
  // 200 split 1:3 by course price, then 50% each: 25 and 75.
  assert.deepEqual(
    earned.map((r) => r.amount).sort((x, y) => x - y),
    [25, 75],
  );
  assert.equal(available(s, main.id, "USD"), 100);
  // The teacher sees their own earnings; the learner does not.
  assert.equal(
    view(s, main).rows.filter((r) => r.kind === "earning").length,
    2,
  );
  assert.equal(
    view(s, learner).rows.filter((r) => r.kind === "earning").length,
    0,
  );
});

test("payouts: minimum, balance, cancel and admin decisions", () => {
  const { s, run, admin, main, learner, a } = world();
  run(admin, { action: "saveTeam", course: a.id, team: [], share: 80 });
  fulfil(s, placeOrder(s, learner, quote(s, learner, [a.id])), "test");
  assert.equal(available(s, main.id, "USD"), 80);
  assert.throws(
    () => run(main, { action: "requestPayout", amount: 20 }),
    /minimum/,
  );
  assert.throws(
    () => run(main, { action: "requestPayout", amount: 90 }),
    /available/,
  );
  run(main, { action: "requestPayout", amount: 60 });
  const req = s.rows.find((r) => r.kind === "payout");
  assert.equal(available(s, main.id, "USD"), 20);
  assert.throws(() =>
    run(main, { action: "payoutStatus", id: req.id, status: "Completed" }),
  );
  run(main, { action: "payoutStatus", id: req.id, status: "Cancelled" });
  assert.equal(available(s, main.id, "USD"), 80);
  assert.throws(
    () =>
      run(admin, { action: "payoutStatus", id: req.id, status: "Completed" }),
    /closed/,
  );
});

test("affiliate links: commission on paid orders for the linked course only", () => {
  const { s, run, admin, learner, a, b } = world();
  run(admin, {
    action: "saveAffiliate",
    title: "Partner",
    code: "partner-1",
    rate: 10,
    course: a.id,
  });
  const link = s.rows.find((r) => r.kind === "affiliate");
  assert.equal(link.code, "PARTNER-1");
  assert.throws(
    () =>
      run(admin, { action: "saveAffiliate", title: "Copy", code: "PARTNER-1" }),
    /already/,
  );
  // Another course in the cart: no credit.
  const other = placeOrder(s, learner, quote(s, learner, [b.id]), "partner-1");
  assert.equal(other.affiliate, undefined);
  const order = placeOrder(s, learner, quote(s, learner, [a.id]), "partner-1");
  fulfil(s, order, "test");
  const c = s.rows.find((r) => r.kind === "commission");
  assert.equal(c.amount, 10);
  assert.equal(link.conversions, 1);
  assert.ok(
    !view(s, learner).rows.some(
      (r) => r.kind === "affiliate" || r.kind === "commission",
    ),
  );
});

test("profiles: own details, payout method for teachers, private to the owner", () => {
  const { s, run, admin, main, learner } = world();
  run(main, {
    action: "saveProfile",
    name: "Ustadh Main",
    title: "Arabic teacher",
    summary: "Teaching Arabic for ten years.",
    city: "Cairo",
    method: "InstaPay",
    details: "main@instapay",
  });
  run(learner, {
    action: "saveProfile",
    name: "Learner",
    method: "PayPal",
    details: "x",
  });
  const mine = s.rows.find((r) => r.kind === "profile" && r.ref === main.id);
  assert.equal(mine.method, "InstaPay");
  assert.equal(s.users.find((u) => u.id === main.id).name, "Ustadh Main");
  // Learners keep no payout details.
  const theirs = s.rows.find(
    (r) => r.kind === "profile" && r.ref === learner.id,
  );
  assert.equal(theirs.method, undefined);
  assert.ok(view(s, admin).rows.some((r) => r.id === mine.id));
  assert.ok(!view(s, learner).rows.some((r) => r.id === mine.id));
});

test("groups: teacher, learners, generated classes and included books", () => {
  const { s, run, admin, main, helper, learner, a } = world();
  const hour = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const slots = [0, 1, 2].map((w) => ({
    start: hour(24 + w * 168),
    end: hour(25 + w * 168),
  }));
  // A book that the course includes, closed to learners until they join.
  run(admin, {
    action: "saveBook",
    title: "Interactive reader",
    url: "https://example.com/reader",
    amount: 20,
    status: "Published",
  });
  const book = s.rows.find((r) => r.kind === "book");
  assert.throws(() =>
    run(main, {
      action: "planGroup",
      teacher: main.id,
      title: "x",
      program: "Arabic Language",
      students: [],
      slots,
    }),
  );
  // A new live course with its teacher and one learner.
  run(admin, {
    action: "planGroup",
    teacher: helper.id,
    title: "Live Arabic group",
    program: "Arabic Language",
    students: [learner.id],
    slots,
    name: "Live class",
    books: [book.id],
  });
  const live = s.rows.find(
    (r) => r.kind === "course" && r.title === "Live Arabic group",
  );
  assert.equal(live.teacher, helper.id);
  const classes = s.rows.filter(
    (r) => r.kind === "session" && r.course === live.id,
  );
  assert.equal(classes.length, 3);
  assert.equal(classes.map((r) => r.title).sort()[0], "Live class 1");
  assert.ok(
    s.rows.some(
      (r) =>
        r.kind === "enrollment" &&
        r.course === live.id &&
        r.student === learner.id,
    ),
  );
  // The learner reads the included book; the same times cannot be taken twice.
  assert.equal(
    view(s, learner).rows.find((r) => r.id === book.id).url,
    "https://example.com/reader",
  );
  assert.throws(
    () =>
      run(admin, {
        action: "planGroup",
        course: live.id,
        teacher: helper.id,
        students: [],
        slots,
      }),
    /already/,
  );
  // A recorded course gets live classes: its teacher stays, the class teacher joins the team.
  run(admin, {
    action: "planGroup",
    course: a.id,
    teacher: helper.id,
    students: [],
    slots: [{ start: hour(30), end: hour(31) }],
  });
  assert.equal(a.teacher, main.id);
  assert.deepEqual(a.team, [helper.id]);
});

test("classrooms: one classroom for every upcoming class; no clash, no more learners than seats", () => {
  const { s, run, admin, main, helper, learner, a } = world();
  const hour = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const room = (title, capacity = 10) => {
    run(admin, { action: "saveRoom", title, capacity });
    return s.rows.find((r) => r.kind === "room" && r.title === title);
  };
  assert.throws(() => run(main, { action: "saveRoom", title: "9", capacity: 5 }), /Access denied/);
  const one = room("12"), two = room("14");
  assert.throws(() => room("12"), /already has a classroom/);
  const slots = [1, 2, 3].map((d) => ({ start: hour(24 * d), end: hour(24 * d + 1) }));
  run(admin, { action: "planGroup", teacher: helper.id, title: "Evening group", program: "Arabic Language", students: [learner.id], slots, room: one.id });
  const c = s.rows.find((r) => r.kind === "course" && r.title === "Evening group");
  const classes = () => s.rows.filter((r) => r.kind === "session" && r.course === c.id);
  assert.ok(classes().every((x) => x.room === one.id));
  // Another teacher, the same classroom and time: refused; another classroom: fine.
  const other = { action: "create", kind: "session", course: a.id, title: "Other", ...slots[0] };
  assert.throws(() => run(admin, { ...other, room: one.id }), /classroom already has a class/);
  run(admin, { ...other, room: two.id });
  // Moving the whole group is all or nothing.
  assert.throws(() => run(helper, { action: "courseRoom", course: c.id, room: two.id }), /classroom already has a class/);
  assert.ok(classes().every((x) => x.room === one.id));
  const three = room("16", 1);
  assert.throws(() => run(main, { action: "courseRoom", course: c.id, room: three.id }));
  run(helper, { action: "courseRoom", course: c.id, room: three.id });
  assert.ok(classes().every((x) => x.room === three.id));
  // One seat, already taken.
  const extra = { id: crypto.randomUUID(), name: "Extra", email: "extra@example.test", role: "student", enabled: true, epoch: 1 };
  s.users.push(extra);
  assert.throws(() => run(admin, { action: "create", kind: "enrollment", course: c.id, student: extra.id }), /fewer seats/);
  // A classroom in use cannot be closed; the learner reads where to go.
  assert.throws(() => run(admin, { action: "saveRoom", id: three.id, title: "16", capacity: 1, status: "Closed" }), /upcoming classes first/);
  assert.ok(view(s, learner).rows.some((r) => r.kind === "room" && r.title === "16"));
  assert.ok(s.rows.some((r) => r.kind === "notice" && r.ref === learner.id && r.title.startsWith("Classroom · ") && r.body === "16"));
});

test("teachers see how to reach their learners, nothing more", () => {
  const { s, run, admin, main, helper, learner } = world();
  const hour = (h) => new Date(Date.now() + h * 3600000).toISOString();
  run(admin, { action: "planGroup", teacher: helper.id, title: "Evening group", program: "Arabic Language", students: [learner.id], slots: [{ start: hour(24), end: hour(25) }] });
  run(learner, { action: "saveProfile", name: learner.name, phone: "+20 100 000 0000", zone: "Africa/Cairo", city: "Cairo", summary: "Private note" });
  const seen = view(s, helper).rows.find((r) => r.kind === "profile" && r.ref === learner.id);
  assert.equal(seen.phone, "+20 100 000 0000");
  assert.equal(seen.city, undefined);
  assert.equal(seen.summary, undefined);
  // A teacher of another course does not see it.
  assert.ok(!view(s, main).rows.some((r) => r.kind === "profile" && r.ref === learner.id));
});

test("groups can come with recorded courses: their learners join those too", () => {
  const { s, run, admin, helper, learner, a } = world();
  const hour = (h) => new Date(Date.now() + h * 3600000).toISOString();
  assert.throws(() =>
    run(admin, {
      action: "planGroup",
      teacher: helper.id,
      title: "x",
      program: "Arabic Language",
      students: [],
      slots: [{ start: hour(40), end: hour(41) }],
      paired: Array.from({ length: 11 }, () => a.id),
    }),
  );
  run(admin, {
    action: "planGroup",
    teacher: helper.id,
    title: "Live with recordings",
    program: "Arabic Language",
    students: [learner.id],
    slots: [{ start: hour(40), end: hour(41) }],
    paired: [a.id],
  });
  const live = s.rows.find((r) => r.kind === "course" && r.title === "Live with recordings");
  assert.deepEqual(live.paired, [a.id]);
  assert.ok(
    s.rows.some(
      (r) => r.kind === "enrollment" && r.course === a.id && r.student === learner.id && r.status === "Active",
    ),
  );
});
