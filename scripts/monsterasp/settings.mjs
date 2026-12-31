// Prints the settings to add in MonsterASP.NET's panel (Scripting →
// Environment variables), with new random keys. Nothing is written to disk.
//   node scripts/monsterasp/settings.mjs https://name.runasp.net owner@example.com
import { randomBytes } from "node:crypto";
const [address = "", email = ""] = process.argv.slice(2);
const site = address.replace(/\/+$/, "");
if (!/^https:\/\/[a-z0-9.-]+$/i.test(site) || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error("Usage: node scripts/monsterasp/settings.mjs https://YOUR-SITE.runasp.net YOUR@EMAIL");
  process.exit(1);
}
const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
// Bytes past the last whole round of letters are left out: all equally likely.
const password = [...randomBytes(200)].filter((b) => b < 256 - (256 % letters.length)).slice(0, 20).map((b) => letters[b % letters.length]).join("");
const settings = {
  ACADEMY_SITE_URL: site,
  DATABASE_URL: "(paste the connection string from the database's Overview page, Local access)",
  ACADEMY_SESSION_SECRET: randomBytes(48).toString("hex"),
  INTEGRATIONS_KEY: randomBytes(32).toString("hex"),
  ACADEMY_FIRST_ADMIN: email,
  ACADEMY_FIRST_PASSWORD: password,
};
for (const [name, value] of Object.entries(settings)) console.log("\nName:  " + name + "\nValue: " + value);
console.log("\nKeep INTEGRATIONS_KEY in a safe place. Never send these values to anyone.");
