// Monthly results and level certificates. A teacher records each learner's
// mark out of 100 for a month (kind "result"); the head of department or the
// administration approves it, and a passing result issues its certificate
// (kind "certificate" with a number) at once. The learner and the parents see
// approved results only.
import { LEVELS } from "./admission.ts";
import { cairoDay, check, choice, enrolled, headPrograms, record, str, type Row, type State, type User } from "./domain.ts";

export const GRADES = ["Excellent", "Very good", "Good", "Pass"];
// The least mark for each grade; the last is the pass mark.
export const DEFAULT_SCALE = [90, 80, 70, 60];
export const scaleOf = (rows: Row[]) => (rows.find((r) => r.kind === "gradescale")?.marks as number[] | undefined) || DEFAULT_SCALE;
export const gradeOf = (score: number, scale = DEFAULT_SCALE) => GRADES[scale.findIndex((m) => score >= m)] || "Did not pass";
export const isLevelCertificate = (r: Row) => r.kind === "certificate" && !!r.number;
export const resultActions = ["resultsSave", "resultsApprove", "resultReopen", "gradeScale"];

const teaches = (s: State, u: User, course?: string) =>
  s.rows.some((r) => r.kind === "course" && r.id === course && (r.teacher === u.id || !!r.team?.includes(u.id)));
export function resultRows(s: State, u: User): Row[] {
  const list = s.rows.filter((r) => r.kind === "result" || isLevelCertificate(r));
  const scale = s.rows.filter((r) => r.kind === "gradescale");
  if (u.role === "teacher") {
    const mine = new Set(s.rows.filter((r) => r.kind === "course" && teaches(s, u, r.id)).map((r) => r.id));
    // A teacher never authors a certificate, so none is listed twice.
    return [...list.filter((r) => mine.has(r.course!)), ...scale];
  }
  if (u.role === "head") {
    const mine = headPrograms(s, u.id);
    return [...list.filter((r) => mine.has(r.program!)), ...scale];
  }
  // Certificates reach a learner with their other certificates.
  if (u.role === "student")
    return list
      .filter((r) => r.kind === "result" && r.student === u.id && r.status === "Approved")
      .map((r) => ({ ...r, edits: undefined }));
  return [];
}
export const familyOf = (s: State, student: string) =>
  s.rows.filter((r) => r.kind === "guardian" && r.student === student && r.status === "Active").map((r) => r.ref!);
// Who may approve, send and follow a program's results.
export const mayApprove = (s: State, u: User, program?: string) =>
  u.role === "admin" || (u.role === "head" && headPrograms(s, u.id).has(program!));

export function resultsOperate(s: State, u: User, p: any): void {
  const now = () => new Date().toISOString();
  const patch = (r: Row, changes: Partial<Row>) => Object.assign(r, changes, { updated: now() });
  const tell = (ids: string[], title: string, body = "") => {
    for (const id of new Set(ids)) if (id !== u.id) s.rows.unshift(record("notice", title, "Unread", u.id, { ref: id, body }));
  };
  const find = (id: unknown) => {
    const r = s.rows.find((x) => x.kind === "result" && x.id === id);
    check(r, "Record not found", 404);
    return r;
  };

  if (p.action === "gradeScale") {
    check(u.role === "admin", "Access denied", 403);
    const marks = Array.isArray(p.marks) ? p.marks.map(Number) : [];
    check(
      marks.length === GRADES.length && marks.every((m: number, i: number) => m > 0 && m <= 100 && (!i || m < marks[i - 1])),
      "Write four marks from the highest to the lowest",
      400,
    );
    const old = s.rows.find((r) => r.kind === "gradescale");
    if (old) patch(old, { marks });
    else s.rows.unshift(record("gradescale", "Grade scale", "Active", u.id, { marks }));
    return;
  }

  if (p.action === "resultsSave") {
    // A group's marks for a month, all of them or none.
    const c = s.rows.find((r) => r.kind === "course" && r.id === p.course);
    check(c, "Record not found", 404);
    check((u.role === "teacher" && teaches(s, u, c.id)) || mayApprove(s, u, c.program), "Access denied", 403);
    const month = str(p.month, 7, true);
    check(/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) && month <= cairoDay(Date.now()).slice(0, 7), "Choose this month or an earlier one", 400);
    check(Array.isArray(p.marks) && p.marks.length >= 1 && p.marks.length <= 300, "Write at least one mark", 400);
    const seen = new Set<string>();
    const plan = (p.marks as any[]).map((m) => {
      const student = String(m?.student);
      check(!seen.has(student) && enrolled(s, c.id, student), "This learner is not in this course", 409);
      seen.add(student);
      const score = m.score === "" || m.score == null ? undefined : Number(m.score);
      check(score === undefined || (score >= 0 && score <= 100), "Enter a mark from 0 to 100", 400);
      const old = s.rows.find((r) => r.kind === "result" && r.course === c.id && r.student === student && r.month === month);
      const fields = { score: score === undefined ? undefined : Math.round(score * 10) / 10, level: choice(m.level, LEVELS), body: str(m.body, 500) };
      const same = !!old && old.score === fields.score && old.level === fields.level && (old.body || "") === fields.body;
      check(!old || same || old.status !== "Approved", "An approved result is changed by the administration only", 409);
      return { student, old, fields, same };
    });
    for (const { student, old, fields, same } of plan) {
      if (same) continue;
      if (old) patch(old, { ...fields, status: "Recorded" });
      else if (fields.score !== undefined || fields.body)
        s.rows.unshift(
          record("result", s.users.find((x) => x.id === student)?.name || "", "Recorded", u.id, {
            student, course: c.id, program: c.program, teacher: c.teacher, month, ...fields,
          }),
        );
    }
    return;
  }

  if (p.action === "resultsApprove") {
    check(Array.isArray(p.ids) && p.ids.length >= 1 && p.ids.length <= 300, "Choose at least one result", 400);
    const list = [...new Set(p.ids as unknown[])].map(find);
    const scale = scaleOf(s.rows);
    for (const r of list) {
      check(mayApprove(s, u, r.program), "Access denied", 403);
      check(r.status !== "Approved", "This result is already approved", 409);
      check(r.score !== undefined, "Write the mark first", 409);
    }
    for (const r of list) {
      const grade = gradeOf(r.score!, scale),
        passed = r.score! >= scale[scale.length - 1];
      patch(r, { status: "Approved", category: grade, approved: u.id, respondedAt: now() });
      const people = [r.student!, ...familyOf(s, r.student!)];
      if (!passed) {
        tell(people, "Monthly result · " + r.title, r.month);
        continue;
      }
      const number = "UMA-" + cairoDay(Date.now()).replaceAll("-", "") + "-" + crypto.randomUUID().replaceAll("-", "").slice(-12).toUpperCase();
      s.rows.unshift(
        record("certificate", r.title, "Issued", u.id, {
          number, ref: r.id, student: r.student, course: r.course, program: r.program, level: r.level, month: r.month,
          score: r.score, category: grade, start: cairoDay(Date.now()), body: "Level certificate",
        }),
      );
      tell(people, "Certificate · " + r.title, number);
    }
    return;
  }

  // Reopening takes the certificate back; its number is never used again.
  check(u.role === "admin", "Access denied", 403);
  const r = find(p.id);
  check(r.status === "Approved", "This result is not approved yet", 409);
  const reason = str(p.reason, 300, true);
  patch(r, { status: "Recorded", category: undefined, approved: undefined, edits: [...(r.edits || []), { by: u.id, at: now(), reason }] });
  for (const c of s.rows) if (isLevelCertificate(c) && c.ref === r.id && c.status === "Issued") patch(c, { status: "Cancelled" });
}

// Marks pasted from the academy's old sheet: a learner in each line, with the
// level in words ("الرابع"), the program ("برنامج القرآن الكريم") and the mark.
export const plainName = (v: string) =>
  v.normalize("NFKC").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim().toLowerCase();
const LEVEL_WORDS = ["تمهيدي", "اول", "ثاني", "ثالث", "رابع", "خامس", "سادس", "سابع", "ثامن", "تاسع", "عاشر", "حادي عشر", "ثاني عشر"];
export function readLevel(v: string) {
  if (LEVELS.includes(v.trim())) return v.trim();
  const t = plainName(v).replace(/^(المستوي|مستوي|level) ?/, "").replace(/^ال/, "");
  const i = /^\d+$/.test(t) ? Number(t) : LEVEL_WORDS.indexOf(t);
  return LEVELS[i];
}
const PROGRAM_WORDS: [RegExp, string][] = [
  [/عربيه.*قران|قران.*عربيه/, "Arabic & Qur’an"],
  [/قران/, "Holy Qur’an"],
  [/انجليزيه/, "English Language"],
  [/عربيه/, "Arabic Language"],
  [/تكلم/, "Speaking"],
  [/عالمي.*كبار/, "Global Adults"],
  [/عالمي.*(اطفال|صغار)/, "Global Children"],
  [/اسلامي/, "Islamic Studies"],
];
export type Pasted = { name: string; level: string; program: string; score: number };
export function readPasted(text: string): Pasted[] {
  return text.slice(0, 200000).split(/\r?\n/).flatMap((line) => {
    const cells = line.split("\t").map((x) => x.trim());
    const at = cells.findIndex((x) => !!x && !!readLevel(x) && !/^\d+$/.test(x));
    if (at < 1) return [];
    const program = cells.slice(at + 1).map((x) => PROGRAM_WORDS.find(([w]) => w.test(plainName(x)))?.[1]).find(Boolean);
    const mark = cells.slice(at + 1).map((x) => x.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace("٫", ".")).find((x) => /^\d+(\.\d+)?$/.test(x));
    const score = Number(mark);
    return program && mark && score <= 100 && cells[at - 1] ? [{ name: cells[at - 1], level: readLevel(cells[at])!, program, score }] : [];
  });
}
