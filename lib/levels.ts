import type { Row } from "./domain.ts";

export type LevelPart = { quiz: Row; mark: number | null };
// A learner's mark out of 100 for each exam of a course, and for the level
// as a whole: every question's points count once, so the total is the sum of
// earned points over the sum of possible points, scaled to 100. Each exam's
// latest marked attempt counts; exams not yet taken are listed but left out.
export function levelResult(rows: Row[], course: string, student: string) {
  const quizzes = rows.filter(
    (r) =>
      r.kind === "quiz" &&
      r.course === course &&
      !r.archived &&
      r.status !== "Draft",
  );
  let earned = 0;
  let points = 0;
  const parts: LevelPart[] = quizzes.map((quiz) => {
    const last = rows
      .filter(
        (x) =>
          x.kind === "submission" &&
          x.ref === quiz.id &&
          x.student === student &&
          !x.archived &&
          x.status === "Graded",
      )
      .sort((a, b) => b.created.localeCompare(a.created))[0];
    if (!last) return { quiz, mark: null };
    const total = last.points || 100;
    const got = last.points ? last.earned || 0 : last.score || 0;
    earned += got;
    points += total;
    return { quiz, mark: Math.round((got * 100) / total) };
  });
  return {
    total: points ? Math.round((earned * 1000) / points) / 10 : null,
    taken: parts.filter((x) => x.mark != null).length,
    count: quizzes.length,
    parts,
  };
}
