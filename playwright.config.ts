import { defineConfig } from "@playwright/test";
import { randomBytes } from "node:crypto";
const port = process.env.E2E_PORT || "3215";
const vars: Record<string, string> = {
  ACADEMY_LOCAL: "1",
  ACADEMY_SESSION_SECRET: randomBytes(42).toString("hex"),
  SUPABASE_URL: "",
  ACADEMY_RUN: "spec-" + randomBytes(8).toString("hex"),
};
for (let role of ["ADMIN", "STUDENT", "TEACHER", "SECRETARY", "HEAD", "ACCOUNTANT"])
  vars["PREVIEW_" + role] =
    process.env["PREVIEW_" + role] || randomBytes(24).toString("hex");
Object.assign(process.env, vars);
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 32000,
  // On GitHub a failed test is named on the run's page.
  reporter: process.env.CI ? [["github"], ["line"]] : "line",
  use: {
    actionTimeout: 8000,
    baseURL: "http://127.0.0.1:" + port,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: "npm run start -- -H 127.0.0.1 -p " + port,
    url: "http://127.0.0.1:" + port + "/login",
    env: vars,
    timeout: 35000,
    // SHOW_SERVER=1 prints the server's log, e.g. CSP reports ([csp] lines).
    stdout: process.env.SHOW_SERVER ? "pipe" : "ignore",
  },
});
