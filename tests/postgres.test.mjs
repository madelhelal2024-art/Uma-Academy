// The academy on its own PostgreSQL server, without Supabase.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { postgresGateway } from "../lib/postgres.ts";
import { SCHEMA } from "../lib/postgres-schema.ts";
import { hashPassword, verifyPassword } from "../lib/passwords.ts";
import { getFile, putFile, streamFile } from "../lib/files.ts";

async function open() {
  const db = new PGlite();
  const run = async (sql, params) => (params ? (await db.query(sql, params)).rows : ((await db.exec(sql)).at(-1)?.rows ?? []));
  return { db, run, gateway: postgresGateway(run) };
}
const id = () => crypto.randomUUID();
const row = (kind, more = {}) => ({ id: id(), kind, title: "T", status: "Active", author: "a", created: new Date().toISOString(), updated: new Date().toISOString(), ...more });
const change = (version, more = {}) => ({ version, inserts: [], upserts: [], deletes: [], users: [], ...more });
const user = (more = {}) => ({ id: id(), name: "Sara", email: "sara@example.test", role: "student", enabled: true, epoch: 1, ...more });

test("its functions are the migrations' latest, word for word", () => {
  const dir = new URL("../supabase/migrations/", import.meta.url);
  const sql = readdirSync(dir).sort().map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n").replace(/\r\n/g, "\n");
  const bodies = (text) => new Map([...text.matchAll(/create (?:or replace )?function public\.(academy_\w+)\(([\s\S]*?\bas \$\$[\s\S]*?\$\$)/g)].map((m) => [m[1], m[2]]));
  const latest = bodies(sql), here = bodies(SCHEMA.replace(/\r\n/g, "\n"));
  assert.equal(here.size, 9);
  for (const [name, body] of here) assert.equal(body, latest.get(name), name);
});

test("makes its tables once, then keeps rows, users and the revision like Supabase", async () => {
  const { db, run, gateway } = await open();
  const [a, b] = await Promise.all([gateway("snapshot"), gateway("revision")]);
  assert.deepEqual([Number(a.version), a.users, a.rows, Number(b)], [0, [], [], 0]);
  const u = user(), course = row("course"), notice = row("notice", { ref: u.id });
  assert.equal(await gateway("apply", change(0, { users: [u], inserts: [course, notice] })), true);
  // A save made from an older copy is refused.
  assert.equal(await gateway("apply", change(0, { deletes: [course.id] })), false);
  // A second start finds the tables and the data.
  const again = await postgresGateway(run)("snapshot");
  assert.equal(Number(again.version), 1);
  assert.deepEqual(again.users, [u]);
  assert.deepEqual(again.rows, [course]);
  assert.deepEqual(await gateway("events", { recipient: u.id, limit_count: 10 }), [notice]);
  await assert.rejects(gateway("nothing"), /Unknown/);
  await db.close();
});

test("old classes move to the archive once a day, with no scheduler", async () => {
  const { db, run, gateway } = await open();
  const at = (days) => new Date(Date.now() - days * 864e5).toISOString();
  const course = id(), learner = id();
  const old = row("session", { course, teacher: id(), start: at(70), end: at(69.9), status: "Completed" });
  const mark = row("attendance", { course, student: learner, ref: old.id, status: "Present" });
  const recent = row("session", { course, teacher: id(), start: at(61), end: at(60.9), status: "Completed" });
  await gateway("snapshot");
  await gateway("apply", change(0, { inserts: [old, mark, recent] }));
  assert.equal((await gateway("snapshot")).rows.length, 3);
  await run("update academy_private.upkeep set archived_at = now() - interval '21 hours'");
  const kept = (await gateway("snapshot")).rows;
  assert.ok(kept.some((r) => r.id === recent.id) && !kept.some((r) => r.id === old.id));
  assert.equal(kept.filter((r) => r.kind === "tally").length, 2);
  const past = await gateway("history", { courses: [course], learners: null, older_than: at(0), limit_count: 50 });
  assert.deepEqual(past.map((r) => r.id), [old.id, mark.id]);
  await db.close();
});

test("passwords are hashed, checked by account and replaced", async () => {
  const { db, run, gateway } = await open();
  const { id: who } = await gateway("create", { password: "first password 1" });
  const stored = (await run("select hash from academy_private.credentials"))[0].hash;
  assert.match(stored, /^scrypt\$32768\$8\$3\$/);
  assert.ok(!stored.includes("first"));
  assert.equal(await gateway("verify", { id: who, password: "first password 1" }), true);
  assert.equal(await gateway("verify", { id: who, password: "First password 1" }), false);
  assert.equal(await gateway("verify", { id: undefined, password: "first password 1" }), false);
  assert.equal(await gateway("verify", { id: id(), password: "first password 1" }), false);
  assert.equal(await gateway("password", { id: who, password: "short" }), false);
  assert.equal(await gateway("password", { id: who, password: "second password 2" }), true);
  assert.equal(await gateway("verify", { id: who, password: "first password 1" }), false);
  assert.equal(await gateway("verify", { id: who, password: "second password 2" }), true);
  assert.notEqual(await hashPassword("same"), await hashPassword("same"));
  assert.equal(await verifyPassword("anything", undefined), false);
  await db.close();
});

test("request limits and lesson boards", async () => {
  const { db, gateway } = await open();
  const key = "a".repeat(64);
  const hits = [];
  for (let i = 0; i < 3; i++) hits.push(await gateway("rate", { key, cap: 2, window: 60000 }));
  assert.deepEqual(hits, [true, true, false]);
  assert.equal(await gateway("boardWrite", { owner: "t1", student: "", pages: { p1: { text: "ب" } } }), true);
  assert.deepEqual((await gateway("boardRead", { owner: "t1", student: "" })).p1.data, { text: "ب" });
  await gateway("boardWrite", { owner: "t1", student: "", pages: { p1: null } });
  assert.deepEqual(await gateway("boardRead", { owner: "t1", student: "" }), {});
  await db.close();
});

test("files stay whole, are never replaced, and are sent in parts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "academy-files-"));
  process.env.ACADEMY_FILES_DIR = join(dir, "files");
  try {
    const f = id(), text = async (r) => new Response(r.body).text();
    await putFile(f, new TextEncoder().encode("0123456789"));
    await assert.rejects(putFile(f, new TextEncoder().encode("x")), (e) => e.status === 409);
    assert.equal(new TextDecoder().decode(await getFile(f)), "0123456789");
    assert.deepEqual(readdirSync(join(dir, "files")), [f]);
    const whole = await streamFile(f, null);
    assert.deepEqual([whole.status, whole.headers["Content-Length"], await text(whole)], [200, "10", "0123456789"]);
    const part = await streamFile(f, "bytes=2-4");
    assert.deepEqual([part.status, part.headers["Content-Range"], await text(part)], [206, "bytes 2-4/10", "234"]);
    assert.equal(await text(await streamFile(f, "bytes=-3")), "789");
    assert.equal(await text(await streamFile(f, "bytes=8-99")), "89");
    assert.equal((await streamFile(f, "bytes=20-")).status, 416);
    for (const bad of ["../secret", "..", f + "/../x", ""]) await assert.rejects(putFile(bad, new Uint8Array(1)), (e) => e.status === 404);
    await assert.rejects(streamFile(id(), null), (e) => e.status === 404);
  } finally {
    delete process.env.ACADEMY_FILES_DIR;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the database's address, or the connection string a hosting panel shows", async () => {
  const { connection } = await import("../lib/postgres.ts");
  assert.deepEqual(connection(" postgres://a:b@h:5432/d "), { connectionString: "postgres://a:b@h:5432/d" });
  assert.deepEqual(connection("Server=db1.example.net;Port=5432;Database=db1;User Id=db1;Password=a=b@c%;"), { host: "db1.example.net", port: 5432, database: "db1", user: "db1", password: "a=b@c%", ssl: false });
  assert.deepEqual(connection('Host=h; Database=d; Username=u; Password="x;""y"; Ssl Mode=Require'), { host: "h", port: 5432, database: "d", user: "u", password: 'x;"y', ssl: true });
  for (const bad of ["", "h", "Server=h;Database=d;User Id=u"]) assert.throws(() => connection(bad), /DATABASE_URL/);
});
