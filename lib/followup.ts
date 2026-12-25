// Following a learner between classes. A progress note (kind "progress"):
// the lesson, what was memorised, a mark, strengths, what to improve and the
// homework; the learner and the parents read it. A behaviour note (kind
// "behavior"): what happened, what was done and when to look again; it stays
// with the staff until it is shared with the parents. A parent may answer
// each note once.
import {
  cairoDay,
  check,
  children,
  choice,
  enrolled,
  headPrograms,
  record,
  str,
  type Row,
  type State,
  type User,
} from "./domain.ts";

export const HOMEWORK_STATES = ["Not given", "Complete", "Partly done", "Not done"];
export const BEHAVIOR_TYPES = ["Positive", "Needs follow-up"];
export const BEHAVIOR_STATES = ["Open", "Being followed", "Closed"];
export const FOLLOW_KINDS = ["progress", "behavior"];
export const followActions = ["progressSave", "behaviorSave", "behaviorFollow", "followReply"];

const teaches = (s: State, u: User, course?: string) =>
  u.role === "teacher" && s.rows.some((r) => r.kind === "course" && r.id === course && (r.teacher === u.id || !!r.team?.includes(u.id)));
// Which notes the staff read: a teacher, those of the courses they teach,
// for learners still in them; a head, their department's; the secretariat,
// behaviour only, as it contacts the parents.
export function followRows(s: State, u: User): Row[] {
  const notes = s.rows.filter((r) => FOLLOW_KINDS.includes(r.kind));
  if (u.role === "secretary") return notes.filter((r) => r.kind === "behavior");
  if (u.role === "teacher") return notes.filter((r) => teaches(s, u, r.course) && enrolled(s, r.course, r.student));
  if (u.role === "head") {
    const mine = headPrograms(s, u.id);
    const courses = new Set(s.rows.filter((r) => r.kind === "course" && mine.has(r.program!)).map((r) => r.id));
    return notes.filter((r) => courses.has(r.course!));
  }
  return [];
}
// A learner reads their progress notes; parents also the shared behaviour.
export const learnerNotes = (s: State, student: string, parent = false) =>
  s.rows.filter((r) => r.student === student && (r.kind === "progress" || (parent && r.kind === "behavior" && r.audience === "parents")));

export function followOperate(s: State, u: User, p: any): void {
  const now = () => new Date().toISOString();
  const patch = (r: Row, changes: Partial<Row>) => Object.assign(r, changes, { updated: now() });
  const find = (kinds: string[]) => {
    const r = s.rows.find((x) => x.id === p.id && kinds.includes(x.kind));
    check(r, "Record not found", 404);
    return r;
  };
  const tell = (ids: (string | undefined)[], title: string) => {
    for (const id of new Set(ids)) if (id && id !== u.id) s.rows.unshift(record("notice", title, "Unread", u.id, { ref: id, body: "" }));
  };
  const parents = (student?: string) => s.rows.filter((r) => r.kind === "guardian" && r.student === student && r.status === "Active").map((r) => r.ref);
  const nameOf = (id?: string) => s.users.find((x) => x.id === id)?.name || "";
  const day = (v: unknown, required: boolean) => {
    const d = str(v, 10, required);
    check(!d || (/^20\d{2}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d), "Choose a date", 400);
    return d || undefined;
  };

  if (p.action === "followReply") {
    const r = find(FOLLOW_KINDS);
    const theirs = u.role === "parent" && children(s, u.id).some((c) => c.id === r.student);
    check(theirs && (r.kind === "progress" || r.audience === "parents"), "Access denied", 403);
    check(!r.response, "This note was already answered", 409);
    patch(r, { response: str(p.body, 1000, true), respondedAt: now(), ref: u.id });
    tell([r.author], "Parent's answer · " + nameOf(r.student));
    return;
  }
  if (p.action === "behaviorFollow") {
    const r = find(["behavior"]);
    check(u.role === "admin" || followRows(s, u).includes(r), "Access denied", 403);
    const share = p.share === true && r.audience !== "parents";
    check(!share || parents(r.student).length, "No parent is linked to this learner", 409);
    const status = choice(p.status, BEHAVIOR_STATES);
    patch(r, {
      status,
      notes: str(p.notes, 1000),
      due: status === "Closed" ? undefined : day(p.due, false),
      ...(share ? { audience: "parents" } : {}),
    });
    if (share) tell(parents(r.student), "Behaviour note · " + nameOf(r.student));
    return;
  }

  // New notes: the teacher of one of the learner's courses, or the
  // administration.
  const progress = p.action === "progressSave";
  const old = progress && p.id ? find(["progress"]) : undefined;
  const course = old?.course || String(p.course),
    student = old?.student || String(p.student);
  check(u.role === "admin" || teaches(s, u, course), "Access denied", 403);
  check(enrolled(s, course, student), "This learner is not in this course", 409);
  const start = day(p.start, true)!;
  check(start <= cairoDay(now()), "Choose today or an earlier date", 400);
  if (progress) {
    const score = p.score === "" || p.score == null ? undefined : Number(p.score);
    check(score === undefined || (score >= 0 && score <= 100), "Enter a mark from 0 to 100", 400);
    const fields = {
      title: str(p.title, 160, true),
      start,
      category: str(p.category, 160),
      score,
      body: str(p.body, 1000),
      notes: str(p.notes, 1000),
      goals: str(p.goals, 500),
      mode: choice(p.mode, HOMEWORK_STATES),
    };
    check(score !== undefined || fields.category || fields.body || fields.notes || fields.goals, "Write a mark or a note", 400);
    if (old) {
      patch(old, fields);
      return;
    }
    s.rows.unshift(record("progress", fields.title, "Recorded", u.id, { ...fields, course, student }));
    tell([student, ...parents(student)], "Progress note · " + nameOf(student));
    return;
  }
  const mode = choice(p.mode, BEHAVIOR_TYPES),
    share = p.share === true;
  check(!share || parents(student).length, "No parent is linked to this learner", 409);
  const good = mode === BEHAVIOR_TYPES[0];
  s.rows.unshift(
    record("behavior", nameOf(student), good ? "Closed" : "Open", u.id, {
      course,
      student,
      start,
      mode,
      body: str(p.body, 1000, true),
      notes: str(p.notes, 1000),
      due: good ? undefined : day(p.due, false),
      audience: share ? "parents" : undefined,
    }),
  );
  if (share) tell(parents(student), "Behaviour note · " + nameOf(student));
  // A case to follow reaches the secretariat, which contacts the family.
  if (!good) tell(s.users.filter((x) => x.role === "secretary" && x.enabled).map((x) => x.id), "Behaviour to follow · " + nameOf(student));
}
