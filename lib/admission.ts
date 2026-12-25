// A learner's file, from registration to the group: personal details and
// documents (the secretariat), the level test, the head of department's
// approval of the level, placement in a group, and requests from the family
// to correct details. Where a file stands is worked out from its records,
// never typed in; only leaving (suspended, withdrawn, graduated) is recorded.
import {
  cairoDay,
  check,
  children,
  choice,
  headPrograms,
  operate,
  programs,
  record,
  str,
  type Row,
  type State,
  type User,
} from "./domain.ts";

export const LEVELS = ["Preparatory level", ...Array.from({ length: 12 }, (_, i) => "Level " + (i + 1))];
export const DOC_TYPES = ["Passport or ID", "Birth certificate", "Personal photo", "Residence permit", "Previous certificate", "Other"];
export const STAGES = ["File incomplete", "Waiting for the level test", "Waiting for approval", "Waiting for a group", "Active", "Suspended", "Withdrawn", "Graduated"];
export const FILE_STATES = ["Registered", "Suspended", "Withdrawn", "Graduated"];
export const TEST_MODES = ["Level test", "Without a test"];
// What a family may ask to correct.
export const CHANGE_FIELDS: Record<string, string> = { name: "Full name", phone: "Phone", born: "Date of birth", country: "Nationality", emergency: "Emergency contact", pickup: "Who may collect the child", health: "Health alerts" };
// Children need more: the classes are in person.
export const CHILD_AGE = 18;
const CHILD_FIELDS = ["emergency", "pickup", "health"] as const;
export function isChild(born?: string) {
  if (!born) return false;
  const [y, m, d] = cairoDay(Date.now()).split("-").map(Number), [by, bm, bd] = born.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0) < CHILD_AGE;
}

// The documents every learner's file needs, chosen by the administration.
export const requiredDocs = (rows: Row[]) => rows.find((r) => r.kind === "docrules")?.items || ["Passport or ID", "Personal photo"];
// The documents asked of children besides.
export const childDocs = (rows: Row[]) => rows.find((r) => r.kind === "docrules")?.rules || ["Birth certificate"];

export type Admission = { reg: Row; docs: Row[]; tests: Row[]; groups: string[]; missing: string[]; stage: string };
const newest = (a: Row, b: Row) => b.created.localeCompare(a.created);
export function admissions(rows: Row[], only?: string): Admission[] {
  const by = (kind: string, status?: string) => {
    const m = new Map<string, Row[]>();
    for (const r of rows)
      if (r.kind === kind && r.student && (!only || r.student === only) && (!status || r.status === status))
        m.get(r.student)?.push(r) || m.set(r.student, [r]);
    return m;
  };
  const docs = by("document", "Active"), tests = by("leveltest"), groups = by("enrollment", "Active"), parents = by("guardian", "Active");
  const phones = new Set(rows.filter((r) => r.kind === "profile" && r.phone).map((r) => r.ref));
  const needed = requiredDocs(rows), forChild = childDocs(rows);
  return rows
    .filter((r) => r.kind === "registration" && r.student && (!only || r.student === only))
    .sort(newest)
    .map((reg) => {
      const id = reg.student!;
      const mine = { docs: docs.get(id) || [], tests: (tests.get(id) || []).sort(newest), groups: (groups.get(id) || []).map((r) => r.course!) };
      // A row whose stage the server already worked out: its reader does not
      // receive the records behind it.
      if (reg.stage) return { reg, ...mine, missing: reg.items || [], stage: reg.stage };
      const child = isChild(reg.born);
      const missing = [
        ...(reg.program ? [] : ["Program"]),
        ...(reg.born ? [] : [CHANGE_FIELDS.born]),
        ...(reg.country ? [] : [CHANGE_FIELDS.country]),
        ...(phones.has(id) || (parents.get(id) || []).some((g) => phones.has(g.ref)) ? [] : [CHANGE_FIELDS.phone]),
        ...(child ? CHILD_FIELDS.filter((k) => !reg[k]).map((k) => CHANGE_FIELDS[k]) : []),
        ...[...new Set([...needed, ...(child ? forChild : [])])].filter((t) => !mine.docs.some((d) => d.category === t)),
      ];
      const stage =
        reg.status !== "Registered" ? reg.status
        : mine.groups.length ? "Active"
        : mine.tests.some((t) => t.status === "Submitted") ? "Waiting for approval"
        : reg.level ? "Waiting for a group"
        : missing.length ? "File incomplete"
        : "Waiting for the level test";
      return { reg, ...mine, missing, stage };
    });
}

// What each reader receives. The secretariat works on the whole file; a head
// reads the learners of their programs and the tests, without documents or
// personal details; a learner, and the parents, read the learner's own.
const slim = (a: Admission, more: Partial<Row> = {}): Row => {
  const { id, kind, title, status, created, updated, student, program, level } = a.reg;
  return { id, kind, title, status, created, updated, author: "", student, program, level, stage: a.stage, ...more };
};
export const FILE_KINDS = ["registration", "document", "leveltest", "datachange", "docrules"];
export function officeFiles(s: State, u: User): Row[] {
  if (u.role !== "head")
    return s.rows.filter((r) => FILE_KINDS.includes(r.kind) && (r.kind !== "document" || r.status === "Active"));
  const mine = headPrograms(s, u.id);
  return [
    ...admissions(s.rows).filter((a) => mine.has(a.reg.program!)).map((a) => slim(a)),
    ...s.rows.filter((r) => r.kind === "leveltest" && mine.has(r.program!)),
  ];
}
const safety = ({ emergency, pickup, health }: Row) => ({ emergency, pickup, health });
// What a teacher needs in the classroom about their own learners: health
// alerts, who to call and who may collect the child.
export const safetyFor = (s: State, learners: Set<string>): Row[] =>
  s.rows
    .filter((r) => r.kind === "registration" && learners.has(r.student!) && (r.emergency || r.pickup || r.health))
    .map((r) => ({ id: r.id, kind: "safety", title: "", status: "Active", created: r.created, updated: r.updated, author: "", student: r.student, ...safety(r) }));
export function learnerFile(s: State, student: string): Row[] {
  const [a] = admissions(s.rows, student);
  if (!a) return [];
  return [
    slim(a, { born: a.reg.born, country: a.reg.country, ...safety(a.reg), items: a.missing }),
    ...a.docs.map(({ id, kind, title, status, created, updated, student, category, file }) => ({ id, kind, title, status, created, updated, author: "", student, category, file })),
    ...s.rows
      .filter((r) => r.kind === "datachange" && r.student === student)
      .map(({ id, kind, title, status, created, updated, student, changes, body, response }) => ({ id, kind, title, status, created, updated, author: "", student, changes, body, response })),
  ];
}

export const bornOn = (v: unknown) => {
  const d = str(v, 10);
  if (!d) return undefined;
  check(
    /^(19|20)\d{2}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d && Date.parse(d) < Date.now(),
    "Enter a valid date of birth",
    400,
  );
  return d;
};
// Whether the secretariat may place this learner in a group now.
export function mayPlace(s: State, student: string) {
  const reg = s.rows.find((r) => r.kind === "registration" && r.student === student);
  if (!reg) return;
  check(reg.status === "Registered", "This learner has left or is suspended. Reactivate the file first.", 409);
  check(
    reg.level || s.rows.some((r) => r.kind === "enrollment" && r.student === student),
    "The head of department approves the level first",
    409,
  );
}

export const admissionActions = ["fileOpen", "fileSave", "fileState", "docAdd", "docRemove", "docRules", "levelTest", "levelDecide", "dataRequest", "dataDecide"];
export function admissionOperate(s: State, u: User, p: any): void {
  const admin = u.role === "admin",
    desk = admin || u.role === "secretary",
    now = () => new Date().toISOString();
  const add = (kind: string, title: string, status: string, props: Partial<Row>) => {
    const r = record(kind, title, status, u.id, props);
    s.rows.unshift(r);
    return r;
  };
  const patch = (r: Row, changes: Partial<Row>) => Object.assign(r, changes, { updated: now() });
  const find = (id: unknown, kind: string) => {
    const r = s.rows.find((x) => x.kind === kind && x.id === id);
    check(r, "Record not found", 404);
    return r;
  };
  const fileFor = (student: unknown) => {
    const r = s.rows.find((x) => x.kind === "registration" && x.student === student && student);
    check(r, "This learner has no file yet", 404);
    return r;
  };
  const tell = (ids: Iterable<string>, title: string, body = "") => {
    for (const id of new Set(ids)) if (id !== u.id) add("notice", title, "Unread", { ref: id, body });
  };
  const staff = (role: string) => s.users.filter((x) => x.role === role && x.enabled).map((x) => x.id);
  const family = (student: string) => [
    student,
    ...s.rows.filter((r) => r.kind === "guardian" && r.student === student && r.status === "Active").map((r) => r.ref!),
  ];
  // Those who approve a program's levels: its heads, or the administration
  // when no head follows it.
  const deciders = (program: string) => {
    const heads = staff("head").filter((id) => headPrograms(s, id).has(program));
    return heads.length ? heads : staff("admin");
  };
  const own = (id: unknown) => {
    const f = find(id, "file");
    check(f.author === u.id, "Access denied", 403);
    check(f.mode === "application/pdf" || f.mode?.startsWith("image/"), "Choose a PDF or a picture", 400);
    return f;
  };
  const setPhone = (id: string, phone: string) => {
    const r = s.rows.find((x) => x.kind === "profile" && x.ref === id);
    if (r) patch(r, { phone });
    else if (phone) s.rows.unshift(record("profile", "", "Active", id, { ref: id, phone }));
  };

  const kept = (x: any) => ({ emergency: str(x.emergency, 160), pickup: str(x.pickup, 500), health: str(x.health, 500) });

  if (p.action === "dataRequest") {
    // The learner, or a parent of theirs, asks; the secretariat decides.
    const student = u.role === "parent" ? String(p.student) : u.id;
    check(u.role === "student" || (u.role === "parent" && children(s, u.id).some((c) => c.id === student)), "Access denied", 403);
    const reg = fileFor(student);
    check(!s.rows.some((r) => r.kind === "datachange" && r.student === student && r.status === "New"), "An earlier request is still waiting", 409);
    const x = p.changes || {};
    const asked: Record<string, string | undefined> = { name: str(x.name, 90), phone: str(x.phone, 40), born: bornOn(x.born), country: str(x.country, 80), ...kept(x) };
    const phone = s.rows.find((r) => r.kind === "profile" && r.ref === student)?.phone;
    const held: Record<string, string | undefined> = { name: s.users.find((y) => y.id === student)?.name, phone, born: reg.born, country: reg.country, ...safety(reg) };
    const changes = Object.fromEntries(Object.entries(asked).filter(([k, v]) => v && v !== held[k])) as Record<string, string>;
    check(Object.keys(changes).length, "Write at least one detail to correct", 400);
    add("datachange", reg.title, "New", { student, changes, body: str(p.body, 500) });
    tell(staff("secretary").length ? staff("secretary") : staff("admin"), "Data change request · " + reg.title);
    return;
  }

  if (p.action === "levelDecide") {
    // An academic decision, kept with its author and date.
    const t = find(p.id, "leveltest");
    check(admin || (u.role === "head" && headPrograms(s, u.id).has(t.program!)), "Access denied", 403);
    check(t.status === "Submitted", "This level was already decided", 409);
    const reg = fileFor(t.student);
    const note = str(p.body, 1000);
    if (choice(p.decision, ["Approve", "Return"]) === "Return") {
      check(note, "Write the reason", 400);
      patch(t, { status: "Returned", response: note, teacher: u.id, respondedAt: now() });
      tell([t.author], "New level test needed · " + reg.title, note);
      return;
    }
    const level = choice(p.level, LEVELS);
    check(level === t.level || note, "Write why the level was changed", 400);
    patch(t, { status: "Approved", approved: level, response: note, teacher: u.id, respondedAt: now() });
    patch(reg, { level });
    tell([t.author], "Level approved · " + reg.title, level);
    tell(family(reg.student!), "Your level was approved · " + reg.title, level);
    return;
  }

  check(desk, "Access denied", 403);
  switch (p.action) {
    // A file for a learner whose account was made another way.
    case "fileOpen": {
      const x = s.users.find((y) => y.id === p.student && y.role === "student");
      check(x, "Account unavailable", 400);
      check(!s.rows.some((r) => r.kind === "registration" && r.student === x.id), "This learner already has a file", 409);
      add("registration", x.name, "Registered", {
        student: x.id,
        ref: s.rows.find((r) => r.kind === "guardian" && r.student === x.id && r.status === "Active")?.ref,
      });
      return;
    }
    case "fileSave": {
      const reg = find(p.id, "registration");
      const program = choice(p.program, programs);
      if (program !== reg.program) {
        check(!s.rows.some((r) => r.kind === "leveltest" && r.student === reg.student && r.status === "Submitted"), "A level is waiting for approval in the present program", 409);
        // A level belongs to its program: another program needs its own.
        patch(reg, { program, level: undefined });
      }
      patch(reg, { born: bornOn(p.born), country: str(p.country, 80), ...kept(p) });
      setPhone(reg.student!, str(p.phone, 40));
      return;
    }
    case "docAdd": {
      const reg = fileFor(p.student),
        category = choice(p.category, DOC_TYPES),
        f = own(p.file);
      // A new copy takes the place of the old one, which only the
      // administration keeps.
      if (category !== "Other")
        for (const r of s.rows)
          if (r.kind === "document" && r.student === reg.student && r.category === category && r.status === "Active") patch(r, { status: "Replaced" });
      add("document", str(p.title, 120) || f.title, "Active", { student: reg.student, category, file: f.id });
      return;
    }
    case "docRemove": {
      const r = find(p.id, "document");
      check(r.status === "Active", "Record not found", 404);
      patch(r, { status: "Removed" });
      return;
    }
    case "docRules": {
      check(admin, "Access denied", 403);
      check(Array.isArray(p.items), "Choose from the list", 400);
      const items = [...new Set((p.items as unknown[]).map((x) => choice(x, DOC_TYPES)))];
      check(p.rules == null || Array.isArray(p.rules), "Choose from the list", 400);
      const rules = p.rules ? [...new Set((p.rules as unknown[]).map((x) => choice(x, DOC_TYPES)))] : childDocs(s.rows);
      const old = s.rows.find((r) => r.kind === "docrules");
      if (old) patch(old, { items, rules });
      else add("docrules", "Required documents", "Active", { items, rules });
      return;
    }
    case "levelTest": {
      const reg = fileFor(p.student);
      check(reg.status === "Registered", "This learner has left or is suspended. Reactivate the file first.", 409);
      check(reg.program, "Choose the learner's program first", 409);
      check(!s.rows.some((r) => r.kind === "leveltest" && r.student === reg.student && r.status === "Submitted"), "A level is already waiting for approval", 409);
      const mode = choice(p.mode, TEST_MODES),
        test = mode === TEST_MODES[0],
        score = Number(p.score),
        start = str(p.start, 10, true),
        body = str(p.body, 1000);
      check(!test || (p.score !== "" && p.score != null && score >= 0 && score <= 100), "Enter a mark from 0 to 100", 400);
      check(/^20\d{2}-\d{2}-\d{2}$/.test(start) && Date.parse(start) <= Date.now() + 864e5, "Choose a date", 400);
      check(test || body, "Write why there is no test", 400);
      add("leveltest", reg.title, "Submitted", {
        student: reg.student,
        program: reg.program,
        mode,
        level: choice(p.level, LEVELS),
        score: test ? Math.round(score * 10) / 10 : undefined,
        start,
        body,
        file: p.file ? own(p.file).id : undefined,
      });
      tell(deciders(reg.program), "Level to approve · " + reg.title);
      return;
    }
    case "fileState": {
      const reg = find(p.id, "registration"),
        status = choice(p.status, FILE_STATES),
        body = str(p.body, 500, true);
      check(status !== reg.status, "The file is already in this state", 409);
      const asAdmin: User = { ...u, role: "admin" };
      const set = (id: string, to: string) => operate(s, asAdmin, { action: "status", id, status: to });
      if (status === "Registered") {
        // Back from a suspension: the same groups, if they still have seats.
        const back = reg.status === "Suspended" ? reg.items || [] : [];
        for (const id of back) if (s.rows.some((r) => r.id === id && r.kind === "enrollment" && r.status === "Withdrawn")) set(id, "Active");
        patch(reg, { status, body, items: undefined });
        return;
      }
      const groups = s.rows.filter((r) => r.kind === "enrollment" && r.student === reg.student && r.status === "Active").map((r) => r.id);
      for (const id of groups) set(id, "Withdrawn");
      patch(reg, { status, body, items: status === "Suspended" ? groups : undefined });
      return;
    }
    case "dataDecide": {
      const r = find(p.id, "datachange");
      check(r.status === "New", "This request was already answered", 409);
      const reg = fileFor(r.student),
        yes = choice(p.decision, ["Approve", "Decline"]) === "Approve",
        response = str(p.body, 500, !yes);
      if (yes) {
        const { name, phone, born, country, ...rest } = r.changes || {};
        const x = s.users.find((y) => y.id === r.student);
        if (name && x) {
          x.name = name;
          patch(reg, { title: name });
        }
        if (phone) setPhone(reg.student!, phone);
        patch(reg, { born: born || reg.born, country: country || reg.country, ...rest });
      }
      patch(r, { status: yes ? "Approved" : "Declined", response, teacher: u.id, respondedAt: now() });
      tell([r.author], (yes ? "Data change approved · " : "Data change declined · ") + reg.title, response);
      return;
    }
  }
}
