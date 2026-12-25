import { sandbox } from "./integrations.ts";
import { randomInt, randomUUID } from "node:crypto";
import {
  allowed,
  cleanWord,
  crossword,
  limits,
  live,
  norm,
  type Content,
  type Question,
  type Row,
} from "./schema.ts";
export class Issue extends Error {
  status: number;
  constructor(s: string, status = 400) {
    super(s);
    this.status = status;
  }
}
export function check(
  v: unknown,
  s = "Access denied",
  status = 403,
): asserts v {
  if (!v) throw new Issue(s, status);
}
export const str = (x: unknown, size = 120, required = false) => {
  check(
    typeof x === "string" &&
      x.trim().length <= size &&
      (!required || x.trim()) &&
      !/[\u0000-\u0008\u202a-\u202e]/.test(x),
    "Check text fields",
    400,
  );
  return x.trim();
};
const choice = (s: string, list: string[]) => {
  check(list.includes(s), "Invalid option", 400);
  return s;
};
const num = (n: number, max: number) => {
  check(Number.isInteger(n) && n >= 1 && n <= max, "Check numeric range", 400);
  return n;
};
const shuffle = <T>(items: T[]) => {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    let j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export function validate(c: Content, media: string[]) {
  check(
    c &&
      Array.isArray(c.questions) &&
      c.questions.length >= 2 &&
      c.questions.length <= 30,
    "Use 2–30 questions",
    400,
  );
  const list = (x: string[]) => {
    check(Array.isArray(x) && x.length <= 6, "Up to six alternatives", 400);
    return x.map((v) => str(v, 120, true));
  };
  const questions = c.questions.map((x) => {
    check(
      x && (!x.media || media.includes(x.media)),
      "Choose a file from your library",
      400,
    );
    return {
      prompt: str(x.prompt, 260, true),
      answer: str(x.answer, 120, true),
      wrong: list(x.wrong),
      accept: list(x.accept),
      hint: str(x.hint),
      group: str(x.group, 42),
      feedback: str(x.feedback, 200),
      media: x.media || "",
    };
  });
  check(
    new Set(questions.map((x) => norm(x.answer, !!c.strict))).size >= 2,
    "Use at least two distinct answers",
    400,
  );
  return {
    title: str(c.title, 88, true),
    level: str(c.level, 24, true),
    subject: str(c.subject, 48, true),
    age: str(c.age, 24, true),
    seconds: num(c.seconds, 600),
    points: num(c.points, 1000),
    tries: num(c.tries, 50),
    strict: !!c.strict,
    visibility: choice(c.visibility, ["Public", "Academy", "Private"]),
    questions,
  };
}
const right = (q: Question, text: string, strict: boolean) =>
  [q.answer, ...q.accept].some((x) => norm(x, strict) === norm(text, strict));
function options(c: Content, q: Question) {
  const seen = new Set<string>();
  const alt = [...q.wrong, ...shuffle(c.questions.map((x) => x.answer))].filter(
    (x) => {
      let k = norm(x, c.strict);
      if (seen.has(k) || right(q, x, c.strict)) return false;
      seen.add(k);
      return true;
    },
  );
  return shuffle([q.answer, ...alt.slice(0, 3)]);
}
export function challenge(c: Content, m: string) {
  check(allowed(c.questions).includes(m), "Incompatible template", 400);
  const questions = c.questions;
  const order = shuffle(questions.map((_, i) => i)),
    key: string[] = [],
    parts: any[] = [],
    extra: any = {};
  if (m === "cross") {
    const grid = crossword(questions.map((x) => cleanWord(x.answer)))!;
    extra.cells = Object.entries(grid.map).map(([pos, x]) => ({
      pos,
      links: x.links,
    }));
    extra.starts = grid.starts;
  }
  if (m === "search") {
    const letters = [..."بتجحخدرزسشصطظعغفقكلمنهوي"],
      size = Math.max(
        6,
        ...questions.map((q) => cleanWord(q.answer).length),
        questions.length,
      );
    const lines = shuffle(Array.from({ length: size }, (_, i) => i));
    const cells = Array.from(
      { length: size * size },
      () => letters[randomInt(letters.length)],
    );
    const horizontal = !!randomInt(2);
    questions.forEach((q, i) => {
      let w = cleanWord(q.answer),
        a = randomInt(size - w.length + 1);
      [...w].forEach((x, k) => {
        cells[
          horizontal ? lines[i] * size + a + k : (a + k) * size + lines[i]
        ] = x;
      });
    });
    extra.grid = { size, cells };
  }
  if (["match", "memory"].includes(m))
    extra.choices = shuffle(questions.map((q) => q.answer));
  if (m === "groups")
    extra.choices = shuffle([...new Set(questions.map((q) => q.group))]);
  for (const q of questions) {
    let word = q.answer,
      answer = word,
      choices = options(c, q),
      prompt = q.prompt,
      tiles: string[] = [];
    if (m === "truth") {
      const claim = randomInt(2) ? word : choices.find((x) => x !== word)!;
      prompt += " • " + claim;
      choices = ["✓", "✕"];
      answer = claim === word ? "✓" : "✕";
    }
    if (["spell", "sentence", "missing", "blanks"].includes(m)) {
      const spaced = ["sentence", "blanks"].includes(m),
        tokens = spaced
          ? word.split(/\s+/)
          : Array.from(
              new Intl.Segmenter("ar", { granularity: "grapheme" }).segment(
                word,
              ),
              (s) => s.segment,
            );
      if (["missing", "blanks"].includes(m)) {
        const idx = randomInt(tokens.length);
        answer = tokens[idx];
        tokens[idx] = "___";
        prompt += " • " + tokens.join(spaced ? " " : "");
        choices = shuffle(
          [
            ...new Set([
              answer,
              ...tokens.filter((t) => t !== "___"),
              ...(spaced
                ? questions.map((x) => x.answer.split(" ")[0])
                : ["ت", "ج", "م"]),
            ]),
          ].slice(0, 5),
        );
      } else tiles = shuffle(tokens);
    }
    if (m === "picture") prompt = "◈";
    if (m === "battle") choices = [];
    if (m === "finish") {
      const words = word.trim().split(/\s+/);
      answer = words.pop()!;
      prompt = prompt + " • " + words.join(" ") + " ___";
      choices = [];
    }
    if (m === "groups") answer = q.group;
    if (m === "cross" || m === "search") answer = cleanWord(word);
    if (["listen", "write"].includes(m)) {
      prompt = "♪";
    }
    if (
      [
        "cross",
        "search",
        "write",
        "spell",
        "sentence",
        "groups",
        "match",
        "memory",
      ].includes(m)
    )
      choices = [];
    key.push(answer);
    parts.push({
      prompt,
      choices,
      tiles,
      hint: q.hint,
      media: q.media,
      ...(m === "cards" || m === "random" ? { back: word } : {}),
    });
  }
  return { key, parts, order, extra };
}
const nextIdx = (r: Row) => r.puzzle.order[r.round];
export function score(r: Row, i: number, value: string, late: boolean) {
  const q = r.content.questions[i],
    m = r.mode;
  const ok =
    !late &&
    (["cross", "search"].includes(m)
      ? cleanWord(value) === r.puzzle.key[i]
      : ["truth", "groups", "missing", "blanks", "finish"].includes(m)
        ? norm(value, r.content.strict) ===
          norm(r.puzzle.key[i], r.content.strict)
        : right(q, value, r.content.strict));
  return {
    ok,
    points: ok ? r.content.points : 0,
    answer: r.puzzle.key[i],
    feedback: q.feedback,
  };
}
const id = () => randomUUID();
export function session(
  rows: Row[],
  account: string,
  guest: string,
  now = Date.now(),
) {
  const me = rows.find(
    (x) => x.id === account && x.kind === "profiles" && x.active,
  );
  check(!account || me, "Sign in again", 401);
  const who = me?.id || guest,
    org = me?.org,
    root = me?.role === "super",
    admin = root || me?.role === "admin",
    teacher = admin || me?.role === "teacher";
  const own = (x: Row) => x.owner === who,
    inside = (x: Row) => x.org === org,
    canEdit = (x: Row) => teacher && (root || (inside(x) && (admin || own(x))));
  const all = (k: string) => rows.filter((r) => r.kind === k),
    find = (k: string, key: string) => {
      const r = all(k).find((x) => x.id === key);
      check(r, "Unavailable", 404);
      return r;
    };
  const orgRow = (o: string) => find("organizations", o);
  const cap = (o: string) => limits[orgRow(o).plan];
  const groupMember = (r: Row) => inside(r) && r.members.includes(who);
  const assigned = (g: Row) =>
    all("assignments").some(
      (x) =>
        x.game === g.id &&
        !x.closed &&
        groupMember(find("classrooms", x.classroom)),
    );
  const visible = (g: Row) =>
    !g.archived &&
    (g.content.visibility === "Public" ||
      canEdit(g) ||
      (inside(g) && (g.content.visibility === "Academy" || assigned(g))));
  const changes = new Set<Row>();
  const edit = (x: Row) => {
    changes.add(x);
    return x;
  };
  const add = (kind: string, props: any, tenant = org) => {
    const x = {
      id: id(),
      owner: who,
      org: tenant,
      kind,
      created: now,
      ...props,
    };
    rows.push(x);
    return edit(x);
  };
  const roomView = (r: Row) => {
    const host = own(r),
      player = r.players.find((p: any) => p.user === who && !p.removed);
    check(host || player, "Join the room first");
    const i = nextIdx(r),
      active = r.stage === "playing",
      done = r.stage === "finished",
      current = r.puzzle.parts[i];
    const roster = r.players
      .filter((x: any) => !x.removed)
      .map(({ id, name, team, points, last }: any) => ({
        id,
        name,
        team,
        points,
        answered: last === r.round,
      }))
      .sort((a: any, b: any) => b.points - a.points);
    return {
      id: r.id,
      pin: r.pin,
      signal: r.signal,
      host,
      player: player?.id,
      title: r.content.title,
      mode: r.mode,
      stage: r.stage,
      roster,
      round: r.round,
      total: r.puzzle.parts.length,
      until: r.until,
      now,
      question: active ? current : null,
      answered: player?.last === r.round,
      correct: done ? player?.correct : undefined,
      held: r.held,
    };
  };
  const soloView = (r: Row) => ({
    id: r.id,
    title: r.content.title,
    mode: r.mode,
    parts: r.puzzle.parts,
    order: r.puzzle.order,
    extra: r.puzzle.extra,
    points: r.points,
    done: r.done,
    until: r.until,
    now,
    results: r.results,
  });
  function home() {
    const entries = all("games")
      .filter(visible)
      .sort((a, b) => b.created - a.created)
      .map((g) => {
        const { questions, ...meta } = g.content;
        return {
          id: g.id,
          ...meta,
          count: questions.length,
          featured: g.featured,
          plays: g.plays,
          version: g.version,
          canEdit: canEdit(g),
          mine: own(g),
          modes: allowed(questions).filter(
            (m) =>
              !orgRow(g.org).disabled?.includes(m) &&
              (!org || !orgRow(org).disabled?.includes(m)),
          ),
          taskOnly: !canEdit(g) && g.content.visibility === "Private",
          fav: all("favorites").some(
            (x) => own(x) && x.game === g.id && x.active,
          ),
        };
      });
    return {
      me,
      org: org && orgRow(org),
      orgs: root ? all("organizations") : [],
      games: entries,
      users: all("profiles")
        .filter(
          (x) =>
            root || (inside(x) && (admin || (teacher && x.role === "student"))),
        )
        .map(({ name, id, email, role, active, org }) => ({
          name,
          id,
          email: admin ? email : undefined,
          role,
          active,
          org,
        })),
      classes: all("classrooms")
        .filter((x) => canEdit(x) || groupMember(x))
        .map((x) => (teacher ? x : { id: x.id, name: x.name })),
      tasks: all("assignments").filter(
        (x) => canEdit(x) || groupMember(find("classrooms", x.classroom)),
      ),
      rooms: all("game_rooms")
        .filter(own)
        .map((r) => ({
          id: r.id,
          title: r.content.title,
          pin: r.pin,
          stage: r.stage,
        })),
      bank: all("question_banks").filter(own),
      media: all("media_assets").filter(own),
      results: all("attempts")
        .filter(
          (x) =>
            own(x) ||
            (admin && (root || inside(x))) ||
            (teacher && inside(x) && x.teacher === who),
        )
        .sort((a, b) => b.created - a.created)
        .slice(0, 200),
      bills: admin ? all("invoices").filter((x) => inside(x) || root) : [],
      logs: admin
        ? all("audit_logs")
            .filter((x) => inside(x) || root)
            .slice(-40)
            .reverse()
        : [],
    };
  }
  function run(p: any): any {
    const op = p.op;
    if (op === "home") return home();
    if (op === "favorite") {
      check(me);
      check(visible(find("games", p.id)));
      const old = all("favorites").find((x) => own(x) && x.game === p.id);
      if (old) edit(old).active = !old.active;
      else add("favorites", { game: p.id, active: true });
    } else if (op === "get" || op === "copy") {
      const g = find("games", p.id);
      check(teacher && visible(g) && (op === "copy" || canEdit(g)));
      const versions =
        op === "get" ? all("game_versions").filter((x) => x.game === g.id) : [];
      const c = p.version
        ? versions.find((x) => x.version === p.version)?.content
        : g.content;
      check(c);
      return {
        content:
          op === "get"
            ? c
            : {
                ...c,
                title: c.title.slice(0, 78) + " • Copy",
                visibility: "Private",
                questions: c.questions.map((q: Question) => ({
                  ...q,
                  media: "",
                })),
              },
        versions: versions.map((x) => x.version),
        version: g.version,
      };
    } else if (op === "save" || op === "bank") {
      check(teacher);
      const g = p.id ? find("games", p.id) : null;
      check(!g || canEdit(g));
      const content = validate(p.content, [
        ...all("media_assets")
          .filter(own)
          .map((x) => x.ref),
        ...(g?.content.questions.map((x: Question) => x.media) || []),
      ]);
      if (op === "bank") {
        add("question_banks", { content });
        return { saved: true };
      }
      check(
        !g || g.version === p.version,
        "This activity changed. Reopen it.",
        409,
      );
      check(
        g ||
          all("games").filter((x) => inside(x) && !x.archived).length <
            cap(org!)[0],
        "Game quota reached",
      );
      const game = g ? edit(g) : add("games", { version: 0, plays: 0 });
      game.content = content;
      game.version++;
      add(
        "game_versions",
        { game: game.id, content, version: game.version },
        game.org,
      );
      return { id: game.id };
    } else if (op === "feature" || op === "archive") {
      const g = find("games", p.id);
      check(op === "feature" ? root : canEdit(g));
      if (op === "feature") edit(g).featured = !g.featured;
      else edit(g).archived = true;
    } else if (op === "class") {
      check(
        teacher &&
          Array.isArray(p.members) &&
          p.members.length &&
          p.members.every((v: string) =>
            all("profiles").some(
              (x) => inside(x) && x.role === "student" && x.id === v,
            ),
          ),
      );
      add("classrooms", {
        name: str(p.name, 60, true),
        members: [...new Set(p.members)],
      });
    } else if (op === "assign") {
      const g = find("games", p.id),
        cl = find("classrooms", p.classroom);
      check(
        teacher &&
          inside(g) &&
          inside(cl) &&
          canEdit(cl) &&
          canEdit(g) &&
          visible(g),
      );
      const m = choice(p.mode, allowed(g.content.questions));
      check(!live.includes(m) && !orgRow(g.org).disabled?.includes(m));
      add("assignments", {
        game: g.id,
        title: g.content.title,
        mode: m,
        classroom: cl.id,
        tries: g.content.tries,
      });
    } else if (op === "close") {
      const x = find("assignments", p.id);
      check(canEdit(x));
      edit(x).closed = true;
    } else if (op === "organization") {
      check(root);
      const o = id();
      add(
        "organizations",
        { name: str(p.name, 64, true), id: o, color: "#104c39", plan: "Free" },
        o,
      );
    } else if (op === "settings") {
      const x = orgRow(p.org);
      check(root || (admin && inside(x)));
      check(/^#[0-9a-f]{6}$/i.test(p.color), "Invalid color", 400);
      edit(x).color = p.color;
      x.name = str(p.name, 64, true);
      if (root) {
        x.plan = choice(p.plan, Object.keys(limits));
        check(
          Array.isArray(p.disabled) &&
            p.disabled.every((t: any) => typeof t === "string"),
        );
        x.disabled = p.disabled;
      }
    } else if (op === "sandbox") {
      check(admin);
      const plan = choice(p.plan, Object.keys(limits)),
        cycle = choice(p.cycle, ["Monthly", "Annual"]);
      const record = sandbox.simulate(plan, cycle);
      const bill = add("invoices", record);
      add("payment_transactions", { invoice: bill.id, ...record });
      return { id: bill.id };
    } else if (op === "disable") {
      const u = find("profiles", p.id);
      check(
        admin &&
          u.id !== who &&
          u.role !== "super" &&
          (root || (inside(u) && ["student", "teacher"].includes(u.role))),
      );
      edit(u).active = !u.active;
      u.epoch = (u.epoch || 0) + 1;
    } else if (op === "account") {
      const tenant = root ? p.org : org;
      check(admin && tenant);
      orgRow(tenant);
      const role = choice(
        p.role,
        root ? ["teacher", "student", "admin"] : ["teacher", "student"],
      );
      const email = str(p.email, 120, true).toLowerCase();
      check(
        /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email) &&
          !all("profiles").some((u) => u.email === email),
        "Invalid or existing email",
        409,
      );
      check(
        role !== "student" ||
          all("profiles").filter(
            (x) => x.org === tenant && x.role === "student",
          ).length < cap(tenant)[1],
        "Student quota reached",
      );
      const row = add(
        "profiles",
        { name: str(p.name, 52, true), active: true, role, email },
        tenant,
      );
      return row;
    } else if (op === "asset") {
      check(teacher && p.verified);
      check(
        all("media_assets")
          .filter(inside)
          .reduce((a, x) => a + x.bytes, 0) +
          p.bytes <=
          cap(org!)[3] * 1000000,
        "Storage quota reached",
      );
      const ref = p.type.split("/")[0] + ":" + p.id;
      add("media_assets", {
        id: p.id,
        bytes: p.bytes,
        ref,
        type: p.type,
        name: str(p.name, 128, true),
      });
      return { ref };
    } else if (op === "file") {
      const x = find("media_assets", p.id);
      check(
        own(x) ||
          all("games").some(
            (g) =>
              visible(g) &&
              g.content.questions.some((q: Question) => q.media === x.ref),
          ) ||
          all("game_rooms").some(
            (r) =>
              r.players.some((a: any) => a.user === who && !a.removed) &&
              r.content.questions.some((q: Question) => q.media === x.ref),
          ),
      );
      return x.type;
    } else if (op === "solo" || op === "host") {
      const g = find("games", p.id);
      check(visible(g));
      const c = g.content;
      const mode = choice(p.mode, allowed(c.questions));
      check(
        !orgRow(g.org).disabled?.includes(mode) &&
          (!org || !orgRow(org).disabled?.includes(mode)),
      );
      const puzzle = challenge(c, mode);
      const data = { game: g.id, content: c, puzzle, mode, teacher: g.owner };
      if (op === "host") {
        check(teacher && live.includes(mode));
        if (p.classroom)
          check(
            canEdit(find("classrooms", p.classroom)) &&
              inside(find("classrooms", p.classroom)),
          );
        let pin: string;
        do {
          pin = String(randomInt(100000, 1000000));
        } while (all("game_rooms").some((x) => x.pin === pin));
        return roomView(
          add("game_rooms", {
            ...data,
            pin,
            signal: id(),
            players: [],
            stage: "lobby",
            round: -1,
            classroom: p.classroom || null,
          }),
        );
      }
      check(!live.includes(mode));
      if (!canEdit(g) && g.content.visibility === "Private")
        check(p.task, "Open the assigned activity from Classes");
      let task: string | null = null;
      if (p.task) {
        const a = find("assignments", p.task);
        check(
          !a.closed &&
            a.game === g.id &&
            a.mode === mode &&
            groupMember(find("classrooms", a.classroom)),
        );
        task = a.id;
        const prior = all("game_sessions").filter(
          (x) => own(x) && x.task === task,
        );
        const open = prior.find((x) => !x.done);
        if (open) return soloView(open);
        check(prior.length < a.tries, "Attempt limit reached");
      }
      edit(g).plays++;
      return soloView(
        add(
          "game_sessions",
          {
            ...data,
            task,
            context: p.context || "",
            points: 0,
            results: {},
            done: false,
            until: now + c.seconds * c.questions.length * 1000,
          },
          org || g.org,
        ),
      );
    } else if (op === "answer" || op === "resume") {
      const r = find("game_sessions", p.id);
      check(own(r));
      if (r.task)
        check(!find("assignments", r.task).closed, "Assignment closed");
      if (op === "resume") return soloView(r);
      check(!r.done, "Already finished", 409);
      const idx = p.index;
      check(
        Number.isInteger(idx) &&
          idx >= 0 &&
          idx < r.puzzle.parts.length &&
          !r.results[idx],
        "Invalid or repeated question",
        409,
      );
      const expired = now >= r.until;
      const result = score(r, idx, str(p.value, 260), expired);
      edit(r).results[idx] = result;
      r.points += result.points;
      if (expired || Object.keys(r.results).length === r.puzzle.parts.length) {
        r.done = true;
        const result = add(
          "attempts",
          {
            teacher: r.teacher,
            game: r.game,
            title: r.content.title,
            mode: r.mode,
            task: r.task,
            context: r.context,
            name: me?.name || "Guest",
            points: r.points,
            max: r.content.points * r.content.questions.length,
            session: r.id,
          },
          r.org,
        );
        if (r.task)
          add(
            "assignment_submissions",
            { task: r.task, attempt: result.id },
            r.org,
          );
      }
      return soloView(r);
    } else if (op === "join") {
      const r = all("game_rooms").find((x) => x.pin === p.pin);
      check(r && r.stage !== "finished", "Check the PIN", 404);
      if (r.classroom)
        check(
          groupMember(find("classrooms", r.classroom)),
          "Class members only",
        );
      if (own(r) || r.players.some((x: any) => x.user === who))
        return roomView(r);
      check(
        r.stage === "lobby" &&
          r.players.filter((x: any) => !x.removed).length < cap(r.org)[2],
        "Room closed or full",
      );
      const name = str(p.name, 18, true);
      check(
        /^[\p{L}\p{M} _-]{2,18}$/u.test(name) &&
          !r.players.some((x: any) => norm(x.name) === norm(name)),
        "Use a unique nickname with letters only",
        400,
      );
      edit(r).players.push({
        id: id(),
        name,
        user: who,
        team: r.players.length % 2,
        points: 0,
        last: -1,
        correct: 0,
      });
      return roomView(r);
    } else if (["sync", "control", "respond"].includes(op)) {
      const r = find("game_rooms", p.id);
      if (op === "sync") return roomView(r);
      const players = r.players.filter((x: any) => !x.removed);
      if (op === "respond") {
        const x = players.find((a: any) => a.user === who);
        check(
          x &&
            r.stage === "playing" &&
            p.round === r.round &&
            p.run === r.signal &&
            x.last !== r.round &&
            now < r.until,
          "Round closed or already answered",
          409,
        );
        const i = nextIdx(r),
          value = str(p.value, 140, true);
        check(r.mode === "battle" || r.puzzle.parts[i].choices.includes(value));
        const res = score(r, i, value, false);
        const points = r.mode === "fast" && r.winner ? 0 : res.points;
        if (res.ok) {
          r.winner = true;
          x.correct++;
        }
        x.last = r.round;
        x.points += points;
        add(
          "player_answers",
          { run: r.signal, room: r.id, round: r.round, points, value },
          r.org,
        );
      } else {
        check(own(r) && teacher);
        const action = p.action;
        if (["remove", "switch"].includes(action)) {
          const player = players.find((x: any) => x.id === p.player);
          check(player && r.stage === "lobby");
          if (action === "remove") player.removed = true;
          else player.team = 1 - player.team;
        } else if (action === "restart") {
          check(r.stage === "finished");
          r.stage = "lobby";
          r.round = -1;
          r.signal = id();
          r.puzzle = challenge(r.content, r.mode);
          players.forEach((x: any) =>
            Object.assign(x, { points: 0, correct: 0, last: -1 }),
          );
        } else if (action === "pause") {
          check(r.stage === "playing" && r.until > now);
          r.held = r.until - now;
          r.stage = "paused";
        } else if (action === "continue") {
          check(r.stage === "paused");
          r.until = now + r.held;
          r.stage = "playing";
        } else {
          check(
            (action === "start" && r.stage === "lobby" && players.length) ||
              (action === "next" &&
                r.stage === "playing" &&
                p.round === r.round) ||
              (action === "end" && ["paused", "playing"].includes(r.stage)),
            "Invalid transition",
            409,
          );
          if (action === "end" || r.round + 1 >= r.puzzle.parts.length) {
            r.stage = "finished";
            for (const x of players)
              add(
                "attempts",
                {
                  teacher: who,
                  game: r.game,
                  title: r.content.title,
                  mode: r.mode,
                  name: x.name,
                  owner: x.user,
                  points: x.points,
                  max: r.content.points * r.puzzle.parts.length,
                  room: r.id,
                  run: r.signal,
                },
                r.org,
              );
          } else {
            r.stage = "playing";
            r.round++;
            r.winner = false;
            r.until = now + r.content.seconds * 1000;
          }
        }
      }
      edit(r);
      return roomView(r);
    } else throw new Issue("Unknown operation");
    return { saved: true };
  }
  return {
    run,
    me,
    changes,
    audit(op: string) {
      if (
        changes.size &&
        me &&
        !["respond", "answer", "solo", "join", "favorite"].includes(op)
      )
        add("audit_logs", { op, name: me.name });
    },
  };
}
