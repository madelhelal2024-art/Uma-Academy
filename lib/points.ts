import type { Row } from "./domain.ts";
// A learner's points, worked out from what is already recorded: each lesson
// finished, and each exam by its best result, so repeating an exam to
// collect points gives nothing. Nothing is stored.
export const LESSON_POINTS = 10,
  EXAM_POINTS = 20;
export function points(rows: Row[], student: string, course?: string) {
  const mine = rows.filter((r) => r.student === student && (!course || r.course === course));
  const lessons = new Set(mine.filter((r) => r.kind === "lessondone").map((r) => r.ref));
  const exams = new Set(rows.filter((r) => r.kind === "quiz").map((r) => r.id));
  const best = new Map<string, number>();
  for (const r of mine)
    if (r.kind === "submission" && exams.has(r.ref!) && r.score != null)
      best.set(r.ref!, Math.max(best.get(r.ref!) || 0, Math.min(100, Math.max(0, r.score))));
  return lessons.size * LESSON_POINTS + [...best.values()].reduce((n, s) => n + Math.round((s * EXAM_POINTS) / 100), 0);
}
