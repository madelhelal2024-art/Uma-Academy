// Builds the site for MonsterASP.NET (IIS + Node.js) and packs it in one ZIP
// for the control panel's file manager: docs/academy/monsterasp.md.
//   node scripts/monsterasp/package.mjs          a trial, closed to search engines
//   node scripts/monsterasp/package.mjs --live   the real site
// Run it on Windows: the picture library's binaries match the build computer.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const live = process.argv.includes("--live");
const out = join(root, "dist", "monsterasp"), zip = join(root, "dist", "uma-monsterasp.zip");
if (process.platform !== "win32") throw Error("Build this package on Windows");

execFileSync("npm", ["run", "build"], {
  cwd: root, stdio: "inherit", shell: true,
  env: { ...process.env, ACADEMY_BUILD: "server", ACADEMY_LIVE: live ? "1" : "", ACADEMY_LOCAL: "" },
});
// Only this script's own output is replaced.
rmSync(out, { recursive: true, force: true });
rmSync(zip, { force: true });
mkdirSync(out, { recursive: true });
const built = join(root, ".next", "standalone");
if (!existsSync(join(built, "server.js"))) throw Error("The build has no server.js");
// Secrets and test data never travel: the panel holds the settings.
const secret = (p) => /(^|[\\/])\.(env|test-)[^\\/]*$/.test(p);
for (const f of ["server.js", "package.json", "node_modules", ".next"])
  cpSync(join(built, f), join(out, f), { recursive: true, dereference: true, filter: (p) => !secret(p) });
cpSync(join(root, ".next", "static"), join(out, ".next", "static"), { recursive: true });
cpSync(join(root, "public"), join(out, "public"), { recursive: true });
cpSync(join(root, "scripts", "monsterasp", "web.config"), join(out, "web.config"));
const files = readdirSync(out, { recursive: true });
if (files.some(secret)) throw Error("A settings or test file got into the package");
execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-cf", zip, ...readdirSync(out)], { cwd: out });
console.log(`\n${live ? "Live" : "Trial"} package: ${zip} · ${(statSync(zip).size / 1048576).toFixed(1)} MB · ${files.length} files`);
