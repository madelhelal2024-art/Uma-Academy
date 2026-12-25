import { bridge } from "../lib/link.ts";
import { examples } from "../lib/seed.ts";
import { allowed } from "../lib/schema.ts";
const { rows, v } = await bridge("read");
if (rows.length || v !== 0)
  throw Error("Only an empty studio can be initialized");
const id = () => crypto.randomUUID(),
  org = id(),
  second = id();
const passwords = JSON.parse(process.env.GS_FIXTURES);
const add = (kind, body) => {
  const row = { id: id(), org, kind, created: Date.now(), ...body };
  rows.push(row);
  return row;
};
add("organizations", {
  id: org,
  name: "UMA",
  plan: "Academy",
  color: "#104c39",
});
add("organizations", {
  id: second,
  org: second,
  name: "Practice lab",
  plan: "Free",
  color: "#3b6870",
});
for (const [i, role] of [
  "super",
  "admin",
  "teacher",
  "student",
  "teacher",
].entries()) {
  const email = (i === 4 ? "lab" : role) + "@studio.test";
  const uid = await bridge("provision", { email, password: passwords[i] });
  add("profiles", {
    id: uid,
    org: i === 4 ? second : org,
    email,
    role,
    name: [
      "Studio Lead",
      "Academy Lead",
      "Demo Teacher",
      "Demo Learner",
      "Lab Teacher",
    ][i],
    active: true,
  });
}
const people = rows.filter((x) => x.kind === "profiles");
const owner = people[2].id;
add("classrooms", { owner, name: "Arabic • A1", members: [people[3].id] });
for (const [i, content] of examples.entries()) {
  const game = add("games", {
    owner,
    content,
    version: 1,
    featured: i === 0,
    plays: 0,
  });
  add("game_versions", { owner, game: game.id, content, version: 1 });
  console.log(i, allowed(content.questions).length);
}
console.log("saved", await bridge("commit", { expected: v, changes: rows }));
