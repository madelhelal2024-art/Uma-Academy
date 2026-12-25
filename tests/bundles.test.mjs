import { test } from "node:test";
import assert from "node:assert/strict";
import { operate, bundleOpen } from "../lib/domain.ts";
import { quote, placeOrder, fulfil } from "../lib/store.ts";

function world() {
  const users = ["admin", "teacher", "student"].map((role, i) => ({
    id: crypto.randomUUID(),
    role,
    name: "Bundle " + i,
    email: "b" + i + "@academy.test",
    enabled: true,
    epoch: 1,
  }));
  const [admin, teacher, student] = users;
  const s = { version: 0, users, rows: [] };
  const run = (u, p) => operate(s, u, p);
  for (const title of ["Level 1", "Level 2", "Level 3"])
    run(admin, {
      action: "create",
      kind: "course",
      program: "Arabic Language",
      teacher: teacher.id,
      title,
    });
  const courses = s.rows.filter((r) => r.kind === "course");
  for (const c of courses) c.status = "Published";
  return { s, run, admin, teacher, student, ids: courses.map((c) => c.id) };
}

test("bundles need two courses, paths one, and only admins save them", () => {
  const { s, run, admin, teacher, ids } = world();
  assert.throws(
    () =>
      run(admin, {
        action: "saveBundle",
        title: "B",
        summary: "S",
        items: [ids[0]],
      }),
    /at least 2/,
  );
  assert.throws(() =>
    run(teacher, {
      action: "saveBundle",
      title: "B",
      summary: "S",
      items: ids,
    }),
  );
  run(admin, {
    action: "saveBundle",
    mode: "Path",
    title: "From zero",
    summary: "Three levels in order",
    items: [ids[2], ids[0]],
    level: "Beginner",
    status: "Published",
  });
  const path = s.rows.find((r) => r.kind === "bundle");
  assert.deepEqual(path.items, [ids[2], ids[0]]);
  assert.equal(path.mode, "Path");
  assert.equal(path.level, "Beginner");
});

test("buying a bundle enrols in every course, within its dates and cap", () => {
  const { s, run, admin, student, ids } = world();
  run(admin, {
    action: "saveBundle",
    title: "All levels",
    summary: "Save with the bundle",
    items: ids,
    amount: 100,
    salePrice: 80,
    maxSales: 1,
    status: "Published",
  });
  const b = s.rows.find((r) => r.kind === "bundle");
  const q = quote(s, student, [b.id]);
  assert.equal(q.total, 80);
  // A course already in the bundle cannot be bought with it.
  assert.throws(() => quote(s, student, [b.id, ids[0]]), /already in/);
  const order = placeOrder(s, student, q);
  fulfil(s, order, "test");
  const enrolled = s.rows
    .filter((r) => r.kind === "enrollment" && r.student === student.id)
    .map((r) => r.course)
    .sort();
  assert.deepEqual(enrolled, [...ids].sort());
  // The cap of one sale is reached; the bundle closes.
  assert.equal(bundleOpen(s, b), false);
  b.maxSales = undefined;
  b.end = new Date(Date.now() - 1000).toISOString();
  assert.equal(bundleOpen(s, b), false);
});

test("a free learning path is joined in one step", () => {
  const { s, run, admin, student, ids } = world();
  run(admin, {
    action: "saveBundle",
    mode: "Path",
    title: "Free path",
    summary: "Free",
    items: ids.slice(0, 2),
    status: "Published",
  });
  const b = s.rows.find((r) => r.kind === "bundle");
  run(student, { action: "joinBundle", bundle: b.id });
  assert.equal(
    s.rows.filter((r) => r.kind === "enrollment" && r.student === student.id)
      .length,
    2,
  );
});
