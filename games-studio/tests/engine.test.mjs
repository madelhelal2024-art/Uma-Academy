import test from "node:test";
import assert from "node:assert/strict";
import { session, validate, score, challenge } from "../lib/engine.ts";
import { examples } from "../lib/seed.ts";
import { allowed, norm, crossword, cleanWord } from "../lib/schema.ts";
function setup() {
  const rows = [
    { id: "a", kind: "organizations", org: "a", plan: "Academy" },
    { id: "b", org: "b", kind: "organizations", plan: "Free" },
    ...["teacher", "student", "admin", "super", "other"].map((id) => ({
      id,
      active: true,
      org: id === "other" ? "b" : "a",
      role: id === "other" ? "teacher" : id,
      kind: "profiles",
    })),
  ];
  const run = (u, op, p = {}, time = 100) =>
    session(rows, u, "guest", time).run({ op, ...p });
  const { id } = run("teacher", "save", { content: examples[0] });
  return { rows, run, id };
}
test("Arabic hamza, vowels and shadda", () => {
  assert.equal(norm("مُعَلِّم"), norm("معلم"));
  assert.notEqual(norm("بُ", true), norm("ب", true));
  assert.notEqual(norm("أ"), norm("ا"));
});
test("Different tenant and student cannot inspect author content", () => {
  const { run, id } = setup();
  run("teacher", "save", {
    id,
    version: 1,
    content: { ...examples[1], visibility: "Private" },
  });
  assert.throws(() => run("other", "get", { id }));
  assert.throws(() => run("student", "save", { content: examples[0] }));
  assert.equal(run("student", "home").games.length, 0);
  assert.equal(
    run("teacher", "get", { id, version: 1 }).content.title,
    examples[0].title,
  );
  assert.throws(() =>
    run("teacher", "save", { id, version: 1, content: examples[2] }),
  );
});
test("Invalid media, empty question, impossible grids", () => {
  assert.throws(() => validate({ ...examples[0], questions: [] }, []));
  assert.throws(() =>
    validate(
      {
        ...examples[0],
        questions: examples[0].questions.map((q) => ({
          ...q,
          media: "audio:xx",
        })),
      },
      [],
    ),
  );
  assert.equal(crossword(["abc", "xyz"]), null);
  assert.ok(crossword(examples[0].questions.map((q) => cleanWord(q.answer))));
});
const audio = {
  ...examples[1],
  questions: examples[1].questions.map((q) => ({
    ...q,
    media: "audio:fixture",
  })),
};
const sources = [
  ...examples,
  audio,
  {
    ...examples[0],
    questions: examples[0].questions.map((q) => ({
      ...q,
      media: "image:fixture",
    })),
  },
];
for (const mode of new Set(sources.flatMap((c) => allowed(c.questions))))
  test("Generator and scoring • " + mode, () => {
    const content = sources.find((c) => allowed(c.questions).includes(mode)),
      puzzle = challenge(content, mode);
    assert.equal(puzzle.parts.length, content.questions.length);
    puzzle.key.forEach((answer, i) => {
      const r = { content, puzzle, mode };
      assert.equal(score(r, i, answer, false).points, content.points);
      assert.equal(score(r, i, answer, true).points, 0);
      assert.equal(score(r, i, "__wrong__", false).points, 0);
      if (puzzle.parts[i].choices.length)
        assert.ok(puzzle.parts[i].choices.includes(answer));
    });
  });
test("Room pin, clock, replay, moderation, no client points, hidden keys", () => {
  const { run, id, rows } = setup();
  const room = run("teacher", "host", { id, mode: "team" });
  const pin = room.pin;
  assert.match(pin, /^\d{6}$/);
  const p = run("student", "join", { pin, name: "نور" });
  const h = (action) =>
    run("teacher", "control", { id: room.id, action, round: 0 });
  assert.throws(() =>
    run("student", "control", { id: room.id, action: "start" }),
  );
  h("start");
  const r = run("student", "sync", { id: room.id });
  assert.equal(r.question.answer, undefined);
  assert.ok(!r.puzzle);
  const answer = {
    id: p.id,
    value: r.question.choices[0],
    run: r.signal,
    round: 0,
    points: 1e9,
  };
  assert.throws(() => run("student", "respond", answer, 5000000));
  h("pause");
  assert.throws(() => run("student", "respond", answer));
  h("continue");
  assert.ok(run("student", "respond", answer).roster[0].points <= 100);
  assert.throws(() => run("student", "respond", answer));
  h("end");
  h("restart");
  h("start");
  assert.throws(() => run("student", "respond", answer));
  assert.equal(rows.filter((x) => x.kind === "attempts").length, 1);
});
test("Private classroom, assignment, cap and disallowed account", () => {
  const { run, id } = setup();
  run("teacher", "class", { name: "A", members: ["student"] });
  const classroom = run("teacher", "home").classes[0].id;
  const { pin } = run("teacher", "host", { id, classroom, mode: "live" });
  assert.throws(() => run("", "join", { pin, name: "Guest" }));
  run("teacher", "save", {
    id,
    version: 1,
    content: { ...examples[0], tries: 1 },
  });
  run("teacher", "assign", { id, classroom, mode: "quiz" });
  const task = run("student", "home").tasks[0].id,
    play = () => run("student", "solo", { id, mode: "quiz", task }),
    s = play();
  assert.equal(play().id, s.id);
  s.parts.forEach((x, index) =>
    run("student", "answer", { id: s.id, index, value: x.choices[0] }),
  );
  assert.throws(play);
  run("admin", "disable", { id: "student" });
  assert.throws(() => run("student", "home"));
});
import { notify, sandbox } from "../lib/integrations.ts";
import { createHmac } from "node:crypto";
test("Signed learning hook isolates tenants, excludes names, and skips incomplete configuration", async () => {
  const rows = ["a", "b"].map((org) => ({
    id: "attempt",
    org,
    kind: "attempts",
    game: "activity",
    owner: "learner-id",
    name: "NEVER_SEND",
    points: 1,
    max: 2,
    created: 0,
    context: "page-12",
  }));
  const key = "test".repeat(10);
  assert.deepEqual(await notify(rows, {}), []);
  const result = await notify(
    rows,
    {
      GS_HOOK_URL: "https://example.invalid/results",
      GS_ORIGIN: "https://example.invalid",
      GS_HOOK_ORG: "a",
      GS_HOOK_SECRET: key,
    },
    async (_, request) => {
      const { headers, body } = request;
      assert.ok(!body.includes("NEVER_SEND"));
      assert.ok(body.includes("page-12"));
      assert.equal(
        headers["x-games-signature"],
        createHmac("sha256", key)
          .update(headers["x-games-time"] + "." + body)
          .digest("hex"),
      );
      return new Response("ok");
    },
  );
  assert.deepEqual(result, [true]);
  assert.equal(sandbox.simulate("Academy", "Annual").amount, 0);
});
