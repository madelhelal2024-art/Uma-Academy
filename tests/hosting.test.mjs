// Running outside Vercel (docs/academy/monsterasp.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clientIp } from "../lib/client-ip.ts";

const ip = (h, vercel = false) => clientIp(new Headers(h), vercel);

test("request limits use the address the web server saw, not one the visitor sent", () => {
  assert.equal(ip({ "x-forwarded-for": "41.33.1.2:50514" }), "41.33.1.2");
  assert.equal(ip({ "x-forwarded-for": "9.9.9.9, 41.33.1.2:50999", "x-real-ip": "8.8.8.8" }), "41.33.1.2");
  assert.equal(ip({ "x-forwarded-for": "[2001:db8::1]:443" }), "2001:db8::1");
  assert.equal(ip({ "x-forwarded-for": "2001:db8::1" }), "2001:db8::1");
  assert.equal(ip({ "x-real-ip": "8.8.8.8" }), "local");
  assert.equal(ip({ "x-real-ip": "41.33.1.2", "x-forwarded-for": "9.9.9.9" }, true), "41.33.1.2");
});

test("the IIS file starts the server on the port IIS gives, with no secrets in it", () => {
  const xml = readFileSync(new URL("../scripts/monsterasp/web.config", import.meta.url), "utf8");
  assert.ok(xml.startsWith("<"));
  assert.match(xml, /name="PORT" value="%HTTP_PLATFORM_PORT%"/);
  assert.deepEqual([...xml.matchAll(/environmentVariable name="(\w+)"/g)].map((m) => m[1]), ["PORT", "HOSTNAME", "NODE_ENV"]);
});
