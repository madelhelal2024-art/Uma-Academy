// Keys set on the Integrations page: sealed on the server, never shown back.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.ACADEMY_SESSION_SECRET = "s".repeat(48);
const { seal, open, applyIntegrations, secret } = await import("../lib/secrets.ts");
const { operate, view, withoutSealed } = await import("../lib/domain.ts");

test("a sealed key opens only with the server's key, and changes each time", () => {
  const a = seal("sk-test-1234567890");
  const b = seal("sk-test-1234567890");
  assert.notEqual(a, b);
  assert.ok(!a.includes("1234567890"));
  assert.equal(open(a), "sk-test-1234567890");
  assert.equal(open(a.slice(0, -2) + "xx"), null);
  const saved = process.env.ACADEMY_SESSION_SECRET;
  process.env.ACADEMY_SESSION_SECRET = "t".repeat(48);
  assert.equal(open(a), null);
  process.env.ACADEMY_SESSION_SECRET = saved;
});

test("the record keeps only sealed keys, the browser sees only the last four characters", () => {
  const admin = { id: crypto.randomUUID(), role: "admin", name: "A", email: "a@x.test", enabled: true, epoch: 0 };
  const s = { version: 0, rows: [], users: [admin] };
  assert.throws(() => operate(s, admin, { action: "saveIntegrations", public: {}, sealed: { OPENAI_API_KEY: { blob: "sk-plain-key", hint: "-key" } } }));
  operate(s, admin, { action: "saveIntegrations", public: { GA_ID: "G-ABC1234" }, sealed: { OPENAI_API_KEY: { blob: seal("sk-real-key-0000ABCD"), hint: "ABCD" } } });
  applyIntegrations(s);
  assert.equal(secret("OPENAI_API_KEY"), "sk-real-key-0000ABCD");
  assert.equal(secret("GA_ID"), "G-ABC1234");
  const out = JSON.stringify(view(s, admin));
  assert.ok(!out.includes("v1."));
  assert.ok(!out.includes("sk-real-key"));
  assert.match(out, /"hint":"ABCD"/);
  assert.equal(withoutSealed(s.rows[0]).integrations.secrets.OPENAI_API_KEY.blob, undefined);
  assert.throws(() => operate(s, admin, { action: "saveIntegrations", public: { GA_ID: "UA-123" } }));
});
