import { test } from "node:test";
import assert from "node:assert/strict";
import { levelResult } from "../lib/levels.ts";

const row = (x) => ({
  archived: false,
  status: "Published",
  created: "2026-01-01",
  ...x,
});
test("level total adds every question's points, out of 100", () => {
  const rows = [
    row({ id: "q1", kind: "quiz", course: "c" }),
    row({ id: "q2", kind: "quiz", course: "c" }),
    row({ id: "q3", kind: "quiz", course: "c" }),
    // Lesson 1 exam: 8 of 10 points.
    row({
      id: "s1",
      kind: "submission",
      ref: "q1",
      course: "c",
      student: "u",
      status: "Graded",
      earned: 8,
      points: 10,
      score: 80,
    }),
    // Lesson 2 exam: first try 1/30, retake 15/30 counts.
    row({
      id: "s2",
      kind: "submission",
      ref: "q2",
      course: "c",
      student: "u",
      status: "Graded",
      earned: 1,
      points: 30,
      created: "2026-01-02",
    }),
    row({
      id: "s3",
      kind: "submission",
      ref: "q2",
      course: "c",
      student: "u",
      status: "Graded",
      earned: 15,
      points: 30,
      created: "2026-01-03",
    }),
    // Waiting for marking: left out.
    row({
      id: "s4",
      kind: "submission",
      ref: "q3",
      course: "c",
      student: "u",
      status: "Submitted",
    }),
  ];
  const r = levelResult(rows, "c", "u");
  assert.deepEqual(
    r.parts.map((x) => x.mark),
    [80, 50, null],
  );
  assert.equal(r.total, 57.5); // (8 + 15) / (10 + 30) × 100
  assert.equal(r.taken, 2);
  assert.equal(r.count, 3);
  assert.equal(levelResult(rows, "c", "other").total, null);
});
