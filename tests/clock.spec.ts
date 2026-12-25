import { test, expect, type Page } from "@playwright/test";
const base = "http://127.0.0.1:" + (process.env.E2E_PORT || 3215);
const act = async (page: Page, p: any, expected = 200) => {
  const post = () => page.request.post("/api/academy", { headers: { Origin: base, "X-Academy": "1" }, data: p });
  let r = await post();
  // An open page may save at the same moment; the server asks to try again.
  for (let i = 0; i < 3 && r.status() === 409 && expected !== 409; i++) r = await post();
  const d = await r.json();
  expect(r.status(), JSON.stringify(d.error)).toBe(expected);
  return d;
};
const sign = async (page: Page, email: string, password: string) => {
  await page.goto("/login");
  await page.evaluate(() => localStorage.setItem("ala-lms-lang", "en"));
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(password);
  const enter = () => page.getByRole("button", { name: "Sign in", exact: true }).click();
  await enter();
  // The per-account limit (10 sign-ins a minute) is real: wait it out once.
  const limited = page.getByRole("alert").filter({ hasText: "Too many" });
  await expect(limited.or(page.locator("aside nav")).first()).toBeVisible({ timeout: 10000 });
  if (await limited.isVisible()) {
    test.info().setTimeout(test.info().timeout + 75000);
    await page.waitForTimeout(61000);
    await enter();
  }
  await expect(page).toHaveURL(/\/lms\//);
  await page.waitForLoadState("networkidle");
};
const staff = (page: Page, role: string) => sign(page, role + "@academy.test", process.env["PREVIEW_" + role.toUpperCase()]!);
const open = async (page: Page, role: string, name: string) => {
  await page.goto("about:blank");
  await page.goto("/lms/" + role + "#" + encodeURIComponent(name));
};

test("Fingerprint: the device's file sets the monthly salary's deductions", async ({ browser }) => {
  test.setTimeout(90_000);
  const tab = async () => (await browser.newContext({ baseURL: base, viewport: { width: 1360, height: 900 } })).newPage();
  const [admin, acc] = [await tab(), await tab()];
  await staff(admin, "admin");
  await act(admin, { action: "account", name: "Clock teacher", email: "clock-teacher@example.test", password: "Clock-teacher-2026", role: "teacher" });
  // Last month, whose days are all over.
  const [y, m] = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }).split("-").map(Number);
  const month = new Date(Date.UTC(y, m - 2, 15)).toISOString().slice(0, 7);
  const days = Array.from({ length: new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate() }, (_, i) => month + "-" + String(i + 1).padStart(2, "0"))
    .filter((d) => new Date(d).getUTCDay() !== 5);

  await open(admin, "admin", "Teacher contracts");
  await admin.getByRole("button", { name: "New contract" }).click();
  await admin.locator("form select").first().selectOption({ label: "Clock teacher" });
  await admin.getByLabel("Pay basis").selectOption("Monthly salary");
  await admin.getByLabel("Amount (per class, hour or month)").fill("6000");
  await admin.getByLabel("Transport allowance").fill("300");
  await admin.getByLabel("Arrives at").fill("08:00");
  await admin.getByLabel("Leaves at").fill("14:00");
  await expect(admin.getByRole("checkbox", { name: "Friday" })).not.toBeChecked();
  await admin.getByLabel("From month").fill(month);
  await admin.getByRole("button", { name: "Save", exact: true }).click();
  await expect(admin.locator("table tr", { hasText: "Clock teacher" })).toContainText("08:00–14:00");

  // A CSV as devices export it: late on the first day, one day missing.
  const csv = ["AC-No.,Name,Date,Clock In,Clock Out", ...days.slice(0, -1).map((d, i) => ["41", "C. Teacher", d, i ? "08:00" : "09:00", "14:00"].join(","))].join("\r\n");
  await staff(acc, "accountant");
  await open(acc, "accountant", "Fingerprint");
  await acc.locator("input[type=file]").setInputFiles({ name: "device.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(acc.getByRole("heading", { name: "Check the file before saving" })).toBeVisible();
  await acc.getByLabel(/^Teacher · 41/).selectOption({ label: "Clock teacher" });
  await acc.getByRole("button", { name: /^Save the days/ }).click();
  await expect(acc.getByRole("heading", { name: "Check the file before saving" })).toHaveCount(0);
  const row = acc.locator("table tr", { hasText: "Clock teacher" });
  await expect(row).toContainText("60");
  // The missing day is decided here.
  await acc.getByRole("button", { name: "Days · Clock teacher" }).click();
  await acc.locator("table tr", { hasText: "No record" }).getByRole("button").click();
  await acc.locator("form").getByLabel(/^Status/).selectOption("Absent");
  await acc.locator("form").getByLabel("Reason").fill("Did not come");
  await acc.getByRole("button", { name: "Save", exact: true }).click();
  await expect(acc.locator("table tr", { hasText: "Did not come" })).toContainText("Absent");

  // 6,000 + 300 − one day and one hour of the month's working time.
  await act(acc, { action: "payrollPrepare", month });
  const pay = Math.round((6300 - Math.round((6000 / days.length) * 100) / 100 - Math.round((6000 / days.length / 6) * 100) / 100) * 100) / 100;
  await open(acc, "accountant", "Payroll");
  await acc.getByLabel("Month", { exact: true }).fill(month);
  await expect(acc.locator("table tr", { hasText: "Clock teacher" }).first()).toContainText(pay.toLocaleString("en-US"));
});
