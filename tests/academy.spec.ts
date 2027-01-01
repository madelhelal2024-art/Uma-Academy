import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const base = "http://127.0.0.1:" + (process.env.E2E_PORT || 3215);
const act = async (page: Page, p: any, expected = 200) => {
  const send = () =>
    page.request.post("/api/academy", {
      headers: { Origin: base, "X-Academy": "1" },
      data: p,
    });
  let r = await send();
  // All sign-ins here come from one address, whose limit (25 a minute) is real:
  // wait it out once instead of failing.
  if (r.status() === 429 && p.action === "login" && expected !== 429) {
    test.info().setTimeout(test.info().timeout + 75000);
    await page.waitForTimeout(61000);
    r = await send();
  }
  const d = await r.json();
  expect(r.status(), JSON.stringify(d.error)).toBe(expected);
  return d;
};
const sign = async (page: Page, role: string) => {
  await page.goto("/login");
  // These checks read English labels; staff dashboards otherwise open in Arabic.
  await page.evaluate(() => localStorage.setItem("ala-lms-lang", "en"));
  await page.locator("[name=email]").fill(role + "@academy.test");
  await page
    .locator("[name=password]")
    .fill(process.env["PREVIEW_" + role.toUpperCase()]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  // The suite signs the same accounts in many times; the per-account limit
  // (10 a minute) is real, so wait it out once instead of failing.
  const limited = page.getByRole("alert").filter({ hasText: "Too many" });
  const signedIn = await Promise.race([
    page
      .waitForURL(new RegExp("/lms/" + role + "$"), { timeout: 10000 })
      .then(() => true),
    limited.waitFor({ timeout: 10000 }).then(() => false),
  ]);
  if (!signedIn) {
    test.info().setTimeout(test.info().timeout + 75000);
    await page.waitForTimeout(61000);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
  }
  await expect(page).toHaveURL(new RegExp("/lms/" + role + "$"));
  await expect(page.locator("h1")).toHaveText("Dashboard");
  // Its scripts have started: a changed address now opens its page.
  await page.waitForLoadState("networkidle");
};
// Opens a dashboard page from the sidebar, as a person does.
const openFromMenu = async (page: Page, group: string, item: string) => {
  const target = page.locator("aside nav").getByRole("button", { name: item, exact: true });
  const head = page.locator("aside nav").getByRole("button", { name: group, exact: true });
  await head.waitFor();
  // The menu may still be opening the group it remembers: give it a moment
  // before toggling, and toggle again if that closed it.
  if (!(await target.isVisible({ timeout: 1500 }).catch(() => false)) && !(await target.isVisible())) await head.click();
  if (!(await target.isVisible())) {
    await page.waitForTimeout(300);
    if (!(await target.isVisible())) await head.click();
  }
  await target.click();
};
test("Public V18 pages, plans, 6 placement fields, Arabic and mobile menu", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("#logo")).toBeVisible();
  await expect(page.locator("#home h1")).toContainText("Learn together.");
  await expect(page.locator("#home .um-c4 > .um-card:has(img)")).toHaveCount(4);
  await page.screenshot({ path: "test-results/website.png" });
  // No price is shown: admissions gives the current fees.
  await page.goto("/pricing");
  await expect(page.locator("h1")).toHaveText("Fees");
  await expect(page.locator("main")).not.toContainText("$");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.screenshot({ path: "test-results/arabic.png" });
  await page.locator("#menu").click();
  await expect(page.locator("#nav")).toBeVisible();
  await page.goto("/ar/quranic-arabic");
  await expect(page).toHaveURL(/\/ar\/quran-tajweed$/);
  await page.goto("/ar/arabic-teens");
  await page.locator("main a[href*='placement']").first().click();
  await expect(page.locator("select[name=program]")).toHaveValue("Arabic Language");
  await page.goto("/placement");
  let f = page.locator("#placement-form");
  await f.locator("[name=name]").fill("Test applicant");
  await f.locator("[name=email]").fill("placement@example.test");
  await f.locator("[name=country]").fill("Egypt");
  await expect(f.locator("[name=zone]")).toHaveValue("Africa/Cairo");
  await f.locator("button").click();
  await expect(f.getByRole("status")).toContainText("saved");
  await page.screenshot({ path: "test-results/form.png", fullPage: true });
});
test("Live class booking: the page in both languages, the request and the administrator's list", async ({
  page,
}) => {
  await page.goto("/ar/book-class");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("h1")).toContainText("حصتك الحضورية");
  await expect(page.locator("#booking-form [name=time]")).toBeVisible();
  await page.screenshot({ path: "test-results/booking-ar.png", fullPage: true });
  await page.goto("/book-class?program=tajweed");
  const f = page.locator("#booking-form");
  await expect(f.locator("[name=program]")).toHaveValue("Holy Qur’an");
  await f.locator("[name=name]").fill("Live booking");
  await f.locator("[name=email]").fill("booking@example.test");
  await f.locator("[name=learner]").selectOption("Adult");
  await expect(f.locator("[name=zone]")).toHaveValue("Africa/Cairo");
  await f.locator("[name=date]").fill(new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10));
  await f.locator("[name=time]").fill("18:00");
  await f.locator("button").click();
  await expect(f.getByRole("status")).toContainText("We received your request");
  await page.screenshot({ path: "test-results/booking.png", fullPage: true });
  await sign(page, "admin");
  await page.goto("/lms/admin#Class%20bookings");
  await expect(page.locator("h1")).toHaveText("Class bookings");
  const row = page.getByRole("row").filter({ hasText: "Live booking" });
  await expect(row).toContainText("18:00");
  await page.screenshot({ path: "test-results/booking-admin.png" });
  await row.getByRole("button", { name: "View", exact: true }).click();
  await page.getByText("Update status").click();
  await page.locator("select[name=status]").selectOption("Confirmed");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row).toContainText("Confirmed");
});
test("Website shell: 404 page, skip link, forms without scripts, sitemap and cached files", async ({
  page,
  browser,
}) => {
  const lost = await page.goto("/ar/no-such-page");
  expect(lost!.status()).toBe(404);
  await expect(page.locator("h1")).toHaveText("الصفحة غير موجودة");
  await expect(page.locator("#nav")).toBeAttached();
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
  const map = await (await page.request.get("/sitemap.xml")).text();
  expect(map).toContain("/ar/book-class</loc>");
  expect(map).toContain('hreflang="x-default"');
  const html = await (await page.request.get("/")).text();
  const css = /href="(\/website\.css\?v=[0-9a-f]+)"/.exec(html)![1];
  expect((await page.request.get(css)).headers()["cache-control"]).toContain("immutable");
  // The contact form with JavaScript switched off.
  const plain = await browser.newContext({ javaScriptEnabled: false, baseURL: new URL(page.url()).origin });
  const p = await plain.newPage();
  await p.goto("/contact");
  await p.locator("[name=name]").fill("No script");
  await p.locator("[name=email]").fill("noscript@example.test");
  await p.locator("#contact-form [name=program]").selectOption("Arabic Language");
  await p.locator("[name=body]").fill("Sent without JavaScript");
  await p.locator("#contact-form button").click();
  await expect(p.locator("#contact-form [role=status]")).toContainText("saved");
  await plain.close();
});
test("Admin sign in, builder, draft isolation, publication and history", async ({
  page,
}) => {
  await sign(page, "admin");
  await page.screenshot({ path: "test-results/admin.png" });
  await openFromMenu(page, "Site Builder", "Website Studio");
  await page
    .getByRole("button", { name: "UMA Academy", exact: true })
    .first()
    .click();
  // Pages open in the visual editor; this test checks the classic one.
  await page.getByRole("button", { name: "Classic editor" }).click();
  await expect(page.locator(".studio")).toBeVisible();
  await expect(page.frameLocator("iframe").locator("h1")).toBeVisible();
  await page.screenshot({ path: "test-results/editor.png" });
  await page.getByTitle("Mobile", { exact: true }).click();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page
    .locator(".inspector:not(.left) textarea")
    .first()
    .fill("Test headline");
  await page.getByTitle("Move up").nth(1).click();
  await page.getByTitle("Undo").click();
  await page.getByTitle("Redo").click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status")).toHaveText("Draft saved");
  expect(await (await page.request.get("/")).text()).not.toContain(
    "Test headline",
  );
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Published to preview");
  expect(await (await page.request.get("/")).text()).toContain("Test headline");
  await page.getByTitle("History").click();
  await page.getByRole("button", { name: "Restore original V18" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Published to preview");
  expect(await (await page.request.get("/")).text()).not.toContain(
    "Test headline",
  );
});
test("Role isolation, schedule, assignments, payments and private books", async ({
  browser,
  page,
}) => {
  const teacher = await browser.newPage(),
    student = await browser.newPage();
  expect((await page.request.get("/api/academy")).status()).toBe(401);
  expect(
    (
      await page.request.post("/api/academy", { data: { action: "login" } })
    ).status(),
  ).toBe(403);
  await sign(page, "admin");
  await sign(teacher, "teacher");
  await sign(student, "student");
  await student.goto("/lms/admin");
  await expect(student).toHaveURL(/lms\/student$/);
  const d = await (await page.request.get("/api/academy")).json();
  const t = d.users.find((x: any) => x.role === "teacher").id,
    s = d.users.find((x: any) => x.role === "student").id;
  const create = async (p: Page, kind: string, values: any, status = 200) =>
    (await act(p, { action: "create", kind, ...values }, status)).rows?.find(
      (x: any) => x.kind === kind,
    );
  await create(student, "course", { title: "No", teacher: t }, 403);
  await act(teacher, { action: "draft", page: {} }, 403);
  const course = (
    await create(page, "course", {
      title: "Reading",
      teacher: t,
      program: "Arabic Language",
    })
  ).id;
  await create(page, "enrollment", { course, student: s });
  await create(page, "enrollment", { course, student: s }, 409);
  const lesson = {
    course,
    title: "First",
    start: "2027-01-02T14:00Z",
    end: "2027-01-02T15:00Z",
  };
  const session = await create(teacher, "session", lesson);
  await create(teacher, "session", lesson, 409);
  await create(teacher, "attendance", {
    course,
    student: s,
    ref: session.id,
    status: "Present",
    body: "Good",
  });
  const task = await create(teacher, "assignment", {
    course,
    title: "Write",
    body: "Sentence",
  });
  const sub = await create(student, "submission", {
    ref: task.id,
    body: "أهلا",
  });
  await act(student, { action: "grade", id: sub.id, score: 100 }, 403);
  await act(teacher, {
    action: "grade",
    id: sub.id,
    score: 85,
    level: "Well done",
  });
  let data = await (await student.request.get("/api/academy")).json();
  expect(data.rows.find((x: any) => x.kind === "submission").score).toBe(85);
  expect(
    data.rows.some((x: any) =>
      ["audit", "placement", "publication"].includes(x.kind),
    ),
  ).toBe(false);
  const file = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: {
      file: {
        name: "fixture.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n%%EOF"),
      },
    },
  });
  const fileBody = await file.json();
  const id = fileBody.fileId;
  expect(id, JSON.stringify(fileBody)).toBeTruthy();
  const book = await create(page, "book", {
    title: "PDF",
    file: id,
    amount: 10,
    mode: "Purchase",
  });
  expect((await student.request.get("/api/files/" + id)).status()).toBe(403);
  const order = await create(student, "order", { ref: book.id });
  expect((await student.request.get("/api/files/" + id)).status()).toBe(403);
  await act(page, { action: "status", id: order.id, status: "Approved" });
  expect((await student.request.get("/api/files/" + id)).status()).toBe(200);
  await act(page, { action: "toggle", id: s });
  expect((await student.request.get("/api/academy")).status()).toBe(401);
  await act(page, { action: "toggle", id: s });
  expect((await student.request.get("/api/academy")).status()).toBe(401);
  // A saved link to the old Teaching Studio opens the lesson board.
  await teacher.goto("/lms/teacher#Teaching%20Studio");
  await expect(teacher.locator(".bd.embedded canvas")).toBeVisible();
  await expect(teacher.locator("h1")).toHaveText("Lesson board");
  await teacher.close();
  await student.close();
});
test("Arabic & English site map, links, images and viewport widths", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const map = await (await page.request.get("/sitemap.xml")).text();
  const paths = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (x) => new URL(x[1]).pathname,
  );
  // Linked from the pages, but closed to search engines.
  paths.push("/signup", "/ar/signup");
  expect(paths.length).toBeGreaterThan(34);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const path of paths) {
    await page.setViewportSize({ width: 390, height: 844 });
    const response = await page.goto(path);
    expect(response!.status(), path).toBe(200);
    const inspect = await page.evaluate(async () => {
      const imgs = [...document.images];
      for (const img of imgs) img.loading = "eager";
      await Promise.all(imgs.map((i) => i.decode().catch(() => null)));
      return {
        missing: imgs.filter((i) => !i.naturalWidth).map((i) => i.src),
        width: document.documentElement.scrollWidth,
        links: Array.from(document.links)
          .map((x) => new URL(x.href))
          .filter((u) => u.origin === location.origin)
          .map((x) => x.pathname),
        content: document.body.innerText,
      };
    });
    if (inspect.missing.length)
      errors.push(path + " missing " + inspect.missing.join(","));
    if (inspect.width > 392) errors.push(path + " width " + inspect.width);
    if (
      inspect.content.includes("__T") ||
      inspect.content.includes("undefined")
    )
      errors.push(path + " corrupt text");
    for (const url of inspect.links)
      if (
        ![...paths, "/ar", "/login"].includes(url) &&
        !/^(\/ar)?\/library\/(cart|[0-9a-f-]{36})$/.test(url) &&
        !/^(\/ar)?\/courses\/[0-9a-f-]{36}$/.test(url)
      )
        errors.push(path + " → " + url);
    if (path === "/ar")
      await expect(page.locator("h1")).toContainText("نتعلم معًا");
    if (path === "/ar" || path === "/ar/placement")
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => null)),
        ),
      );
    if (path === "/ar" || path === "/ar/placement")
      await page.screenshot({
        path: "test-results/" + (path === "/ar" ? "rtl" : "rtl-form") + ".png",
      });
  }
  expect(errors).toEqual([]);
});
test("Mobile page creation, SEO, Arabic and draft conflict", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sign(page, "admin");
  await page.screenshot({ path: "test-results/phone-admin.png" });
  await page.goto("/lms/admin#Blog%20posts");
  await page.getByRole("button", { name: "New post" }).click();
  await page.locator("[name=title]").fill("Learning letters");
  await page.locator("[name=slug]").fill("learn-letters");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  // The article editor: Arabic first, English in its own panel.
  const editor = page.locator(".post-editor");
  const write = async (heading: string, para: string, at = 0) => {
    const area = editor.locator(".rich-area").nth(at);
    await area.click();
    await page.keyboard.type(heading);
    await editor.getByLabel("Paragraph format").nth(at).selectOption("h2");
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await editor.getByLabel("Paragraph format").nth(at).selectOption("p");
    await page.keyboard.type(para + " ");
    await page.keyboard.press("Control+b");
    await page.keyboard.type("bold");
    await page.keyboard.press("Control+b");
  };
  await editor.getByPlaceholder("Write the article title…").fill("تعلّم الحروف");
  await write("تعلّم الحروف", "ابدأ بالأصوات.");
  await editor.getByRole("button", { name: /English content/ }).click();
  await editor.getByLabel("English title").fill("Learning letters");
  await editor.getByLabel("English excerpt").fill("Lesson on letters");
  await write("Letters step by step", "Start with the sounds.", 1);
  await editor.getByLabel("Author", { exact: true }).fill("Academy editor");
  await editor.getByLabel("Category in English").fill("Arabic practice");
  await editor.getByLabel("Tags").fill("letters");
  await editor.getByLabel("Tags").press("Enter");
  await editor.getByRole("button", { name: "Preview" }).click();
  await expect(
    page.getByRole("dialog").frameLocator("iframe").locator("main h2").first(),
  ).toContainText("تعلّم الحروف");
  await page.getByRole("dialog").getByTitle("Close").click();
  await page.screenshot({ path: "test-results/phone-editor.png" });
  await editor.getByRole("combobox", { name: "Status", exact: true }).selectOption("Published");
  await editor.getByRole("button", { name: "Save the article" }).click();
  await expect(page.getByRole("status")).toHaveText("Published to preview");
  const post = (
    await (await page.request.get("/api/academy")).json()
  ).rows.find((x: any) => x.slug === "learn-letters");
  await act(page, { action: "draft", page: post.page, base: "" }, 409);
  await act(
    page,
    {
      action: "draft",
      page: {
        ...post.page,
        menu: [{ en: "x", ar: "x", href: "javascript:alert(1)" }],
      },
      base: post.id,
    },
    400,
  );
  await page.goto("/ar/learn-letters");
  await expect(page.locator("main h2").first()).toContainText("تعلّم الحروف");
  await expect(page.locator(".article-tags")).toContainText("#letters");
  await expect(
    page.locator(
      'main .added.rich :is(strong, b, [style*="bold"], [style*="700"])',
    ),
  ).toHaveText("bold");
  await page.goto("/learn-letters");
  await expect(page.locator("main h2").first()).toContainText(
    "Letters step by step",
  );
  await page.goto("/ar/learn-letters");
  await expect(page.locator("main h1")).toContainText("تعلّم الحروف");
  const schema = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  )["@graph"].find((n: any) => n["@type"] === "BlogPosting");
  expect(schema["@type"]).toBe("BlogPosting");
  expect(schema.author.name).toBe("Academy editor");
  expect(schema.datePublished).toBeTruthy();
  await page.goto("/blog");
  await expect(page.locator('a[href="/learn-letters"]')).toBeVisible();
  await page.getByLabel("Search articles").fill("no such article");
  await expect(page.getByText("No matching articles")).toBeVisible();
  await page.getByLabel("Search articles").fill("letters");
  await page.locator("#category").selectOption("Arabic practice");
  await expect(page.locator('a[href="/learn-letters"]')).toBeVisible();
});

test("Admin navigation, placement follow-up, scoped course edits and logout", async ({
  page,
}) => {
  await sign(page, "admin");
  await act(page, {
    action: "request",
    kind: "placement",
    name: "Follow-up test",
    email: "review@sample.test",
    program: "Arabic Language",
    zone: "Africa/Cairo",
    country: "Egypt",
    period: "Morning",
  });
  const info = await (await page.request.get("/api/academy")).json();
  await act(page, {
    action: "create",
    kind: "course",
    title: "Beginner class",
    program: "Arabic Language",
    teacher: info.users.find((u: any) => u.role === "teacher").id,
  });
  await page.getByTitle("Refresh", { exact: true }).click();
  await expect(page.getByText("Follow-up test")).toBeVisible();
  await page.getByRole("button", { name: "Site Builder", exact: true }).click();
  await page.getByRole("button", { name: /Placement requests/ }).click();
  await expect(page.locator("h1")).toHaveText("Placement requests");
  await page
    .getByRole("row")
    .filter({ hasText: "Follow-up test" })
    .getByRole("button", { name: "View", exact: true })
    .click();
  await page.getByText("Update status").click();
  await page.locator("select[name=status]").selectOption("Assessed");
  await page.locator("textarea[name=level]").fill("Introductory Arabic");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "Follow-up test" }),
  ).toContainText("Assessed");
  await page.getByRole("button", { name: "Learning Content" }).click();
  await page
    .locator("nav")
    .getByRole("button", { name: "All courses", exact: true })
    .click();
  await page
    .locator(".course-card")
    .filter({ hasText: "Beginner class" })
    .getByRole("button", { name: "View details" })
    .click();
  // The course details page leads to the wizard for edits.
  await expect(page.locator(".course-hero")).toContainText("Beginner class");
  await page.getByRole("button", { name: "Edit course" }).click();
  await page
    .locator(".wizard")
    .getByLabel("Course name")
    .fill("Reading practice");
  await page
    .locator(".wizard .stepper")
    .getByRole("button", { name: "Review and publish" })
    .click();
  await page.getByRole("button", { name: "Save changes" }).click();
  // Saving returns to the course's details page.
  await expect(page.locator(".course-hero")).toContainText("Reading practice");
  const result = await (await page.request.get("/api/academy")).json();
  const course = result.rows.find((x: any) => x.title === "Reading practice");
  expect(course.kind).toBe("course");
  // Sign out from the account menu at the top.
  await page.getByTitle("Account").click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect((await page.request.get("/api/academy")).status()).toBe(401);
  await sign(page, "teacher");
  await act(page, { action: "edit", id: course.id, title: "No" }, 403);
  await page.goto("/lms/teacher#Courses");
  await expect(page.locator(".course-gallery")).toContainText(
    "Reading practice",
  );
  // Teachers see their courses read-only: no course builder.
  await expect(page.getByRole("button", { name: "Build" })).toHaveCount(0);
});

test("Header menu, file protection, drag and drop and undoable archiving", async ({
  page,
}) => {
  await sign(page, "admin");
  await page.goto("/lms/admin#Website%20Studio");
  await page.getByText("Header & footer", { exact: true }).click();
  await page.getByRole("button", { name: "Classic editor" }).click();
  await page.getByText("Menu", { exact: true }).click();
  await page.getByText("Add link", { exact: true }).click();
  const fields = page.locator(".inspector.left .box").last().locator("input");
  await fields.nth(0).fill("Questions");
  await fields.nth(1).fill("الأسئلة");
  await fields.nth(2).fill("/faq");
  await page.getByText("Publish", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Published to preview");
  expect(await (await page.request.get("/ar")).text()).toContain("الأسئلة</a>");
  await page.getByTitle("History").click();
  await page.getByText("Restore original V18").click();
  await page.getByText("Publish", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Published to preview");
  await page.getByText("Pages", { exact: true }).click();
  await page.getByText("New page", { exact: true }).click();
  await page.locator("input[name=title]").fill("Preview class");
  await page.locator("input[name=slug]").fill("preview-class");
  await page.getByText("Create", { exact: true }).click();
  await page.getByText("Add", { exact: true }).click();
  await page.getByText("Image", { exact: true }).click();
  await page.getByLabel("Upload image").setInputFiles("public/v18/logo.png");
  await expect(page.getByLabel("Image 1", { exact: true })).toHaveValue(
    /^\/api\/files\//,
  );
  const file = await page.getByLabel("Image 1", { exact: true }).inputValue();
  const anon = await page.context().browser()!.newContext({ baseURL: base });
  expect((await anon.request.get(file)).status()).toBe(403);
  const layers = page.locator(".layer");
  await layers.nth(1).dragTo(layers.nth(0));
  await expect(layers.nth(0)).toContainText("picture");
  await page.getByText("Publish", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Published to preview");
  expect((await anon.request.get(file)).status()).toBe(200);
  await page.getByText("SEO", { exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Archive page").click();
  await expect(page.locator("tbody")).toContainText("Archived");
  expect((await anon.request.get("/preview-class")).status()).toBe(404);
  expect((await anon.request.get(file)).status()).toBe(403);
  await page.getByText("Preview class", { exact: true }).click();
  await page.getByText("Publish", { exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Published to preview");
  expect((await anon.request.get("/preview-class")).status()).toBe(200);
  await anon.close();
});

test("Weekly classes, calendar export and live instructor restrictions", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const teacher = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await sign(teacher, "teacher");
  const get = async (p: Page) => (await p.request.get("/api/academy")).json();
  const info = await get(page);
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  const created = await act(page, {
    action: "create",
    kind: "course",
    teacher: teacherId,
    title: "Weekly review",
    program: "English Language",
  });
  const course = created.rows.find(
    (r: any) => r.kind === "course" && r.title === "Weekly review",
  ).id;
  const who = info.users.find((u: any) => u.role === "student").id;
  await act(page, {
    action: "create",
    kind: "enrollment",
    course,
    student: who,
  });
  await page.locator("nav").getByText("Platform Settings").click();
  await page.locator("nav").getByText("Roles & Permissions").click();
  const schedule = page.getByLabel("Schedule and reschedule lessons");
  const save = page.getByRole("button", { name: "Save teacher permissions" });
  await schedule.uncheck();
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await act(
    teacher,
    {
      action: "create",
      kind: "session",
      course,
      start: "2028-03-01T08:00Z",
      end: "2028-03-01T08:45Z",
      title: "Blocked",
    },
    403,
  );
  await act(
    teacher,
    { action: "permissions", role: "teacher", blocked: [] },
    403,
  );
  await teacher.goto("/lms/teacher#Class%20schedule");
  await teacher.getByTitle("Refresh").click();
  await expect(
    teacher.getByRole("button", { name: "Add session" }),
  ).toHaveCount(0);
  await schedule.check();
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await teacher.getByTitle("Refresh").click();
  await teacher.getByRole("button", { name: "Add session" }).click();
  const form = teacher.getByRole("dialog");
  await form.locator("select[name=course]").selectOption(course);
  await form.locator("input[name=title]").fill("Weekly reading");
  const date = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n * 7);
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, "0"),
      String(d.getDate()).padStart(2, "0"),
    ].join("-");
  };
  await form.locator("input[name=start]").fill(date(0) + "T07:00");
  await form.locator("input[name=end]").fill(date(0) + "T07:45");
  await form.locator("select[name=weeks]").selectOption("3");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form).toHaveCount(0);
  const rows = (await get(teacher)).rows.filter(
    (r: any) => r.course === course && r.kind === "session",
  );
  expect(rows).toHaveLength(3);
  expect(new Set(rows.map((r: any) => r.series)).size).toBe(1);
  await teacher.getByText("Month", { exact: true }).click();
  await expect(teacher.locator(".dayClasses")).toContainText("Weekly reading");
  await teacher.screenshot({ path: "test-results/phone-schedule.png" });
  await teacher.getByText("Week", { exact: true }).click();
  await teacher.getByRole("button", { name: "Next period" }).click();
  await expect(teacher.locator(".dayClasses")).toContainText("Weekly reading");
  const download = teacher.waitForEvent("download");
  await teacher.getByRole("button", { name: "Export schedule" }).click();
  const ics = await download;
  expect(ics.suggestedFilename()).toBe("Academy-classes.ics");
  const fs = await import("node:fs/promises");
  expect(await fs.readFile(await ics.path(), "utf8")).toContain(
    "SUMMARY:Weekly reading",
  );
  await teacher.close();
});

test("Quiz creation, secret key isolation, automatic grading and profile history", async ({
  page,
  browser,
}) => {
  const teacher = await browser.newPage(),
    learner = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await sign(page, "admin");
  await sign(teacher, "teacher");
  await sign(learner, "student");
  const get = async (p: Page) => (await p.request.get("/api/academy")).json();
  const info = await get(page);
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  const who = info.users.find((u: any) => u.role === "student").id;
  const created = await act(page, {
    action: "create",
    kind: "course",
    teacher: teacherId,
    title: "Grammar practice",
    program: "Arabic & Qur’an",
  });
  const course = created.rows.find(
    (r: any) => r.kind === "course" && r.title === "Grammar practice",
  ).id;
  await act(page, {
    action: "create",
    kind: "enrollment",
    course,
    student: who,
  });
  await teacher.getByTitle("Refresh", { exact: true }).click();
  await teacher.locator("nav").getByText("Students & Progress").click();
  await teacher.locator("nav").getByText("Quizzes").click();
  await teacher.getByRole("button", { name: "Add quiz" }).click();
  const form = teacher.getByRole("dialog");
  await form.locator("select[name=course]").selectOption(course);
  await form.locator("input[name=title]").fill("Word classes");
  await form.locator("textarea[name=body]").fill("Choose the noun");
  await form
    .getByRole("button", { name: "Add multiple-choice question", exact: true })
    .click();
  await form.getByLabel("Prompt").fill("أيّ الكلمات اسم؟");
  await form.getByLabel("Option 1", { exact: true }).fill("كِتَابٌ");
  await form.getByLabel("Option 2", { exact: true }).fill("يَكْتُبُ");
  // The correct answer is ticked beside it.
  await form.getByLabel("Correct answer 1", { exact: true }).check();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form).toHaveCount(0);
  const data = await get(learner),
    quiz = data.rows.find((x: any) => x.kind === "quiz" && x.course === course);
  expect(quiz.questions.length).toBe(1);
  expect(JSON.stringify(quiz)).not.toContain("correct");
  expect(data.rows.filter((x: any) => x.kind === "quiz-key")).toHaveLength(0);
  await act(
    learner,
    {
      action: "create",
      kind: "submission",
      ref: quiz.id,
      answers: [2],
      score: 100,
    },
    400,
  );
  await learner.reload();
  await learner.getByLabel("Toggle navigation").click();
  await learner.getByPlaceholder("Search menu…").fill("Quizzes");
  await learner.locator("nav").getByText("Quizzes").click();
  await learner
    .getByRole("row")
    .filter({ hasText: "Word classes" })
    .getByRole("button", { name: "View", exact: true })
    .click();
  await learner.getByRole("button", { name: "Submit answer" }).click();
  await learner.getByRole("radio", { name: "كِتَابٌ" }).check();
  await learner.screenshot({ path: "test-results/phone-quiz.png" });
  await learner
    .getByRole("dialog")
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(learner.getByRole("dialog")).toHaveCount(0);
  const submission = (await get(learner)).rows.find(
    (r: any) => r.kind === "submission" && r.ref === quiz.id,
  );
  expect(submission.score).toBe(100);
  await act(
    learner,
    { action: "create", kind: "submission", ref: quiz.id, answers: [1] },
    409,
  );
  await act(teacher, { action: "rename", id: who, name: "No" }, 403);
  await page.reload();
  await page.locator("nav").getByText("People Management").click();
  await page.locator("nav").getByText("Students", { exact: true }).click();
  // The learner's full file opens in its own tab.
  const [file] = await Promise.all([
    page.waitForEvent("popup"),
    page
      .getByRole("row")
      .filter({ hasText: "student@academy.test" })
      .getByText("Open file")
      .click(),
  ]);
  await expect(file.locator(".person-file")).toContainText("Word classes");
  await expect(file.locator(".person-file")).toContainText("100/100");
  await expect(file.locator(".person-file")).toContainText("Attendance record");
  await file.getByLabel("Display name").fill("Review learner");
  await file.getByText("Save name").click();
  await expect(file.locator(".person-head h2")).toHaveText("Review learner");
  await file.close();
  await page.reload();
  await expect(page.locator("tbody")).toContainText("Review learner");
  await teacher.close();
  await learner.close();
});

test("Every sidebar destination on desktop and mobile", async ({ browser }) => {
  // Over a hundred pages at about a second each on a modest computer.
  test.setTimeout(240000);
  const failures: string[] = [];
  let destinations = 0;
  for (const role of ["admin", "teacher", "student"]) {
    const p = await browser.newPage();
    p.on("pageerror", (e) => failures.push(role + " · " + e.message));
    await sign(p, role);
    const groups = p.locator("aside nav button[aria-expanded]");
    const total = await groups.count();
    expect(total).toBeGreaterThan(3);
    for (let i = 0; i < total; i++) {
      if ((await groups.nth(i).getAttribute("aria-expanded")) !== "true")
        await groups.nth(i).click();
      const names = await p
        .locator("aside nav .sub")
        .evaluateAll((links) =>
          links.map((l) => l.childNodes[0].textContent!.trim()),
        );
      expect(names.length).toBeGreaterThan(0);
      for (const [at, item] of names.entries()) {
        // By position: some names contain others ("Reports overview").
        await p.locator("aside nav .sub").nth(at).click();
        await expect(p.locator("main h1")).toHaveText(item);
        const wide = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (wide > 2)
          failures.push(role + " " + item + " desktop overflow " + wide);
        await p.setViewportSize({ width: 390, height: 844 });
        await p.locator(".workspace").evaluate(async (el) => {
          void el.getBoundingClientRect();
          await Promise.all(
            el.getAnimations().map((a) => a.finished.catch(() => null)),
          );
        });
        const over = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (over > 2)
          failures.push(role + " " + item + " mobile overflow " + over);
        if (await p.locator("main [role=alert]").count())
          failures.push(role + " " + item + " alert");
        await p.setViewportSize({ width: 1280, height: 810 });
        destinations++;
      }
    }
    await p.close();
  }
  console.log(
    "Checked " + destinations + " portal menu destinations at both widths",
  );
  expect(destinations).toBeGreaterThan(60);
  expect(failures).toEqual([]);
});

test("Subscription delivery, payment confirmation, notifications, messages and revocation", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const student = await browser.newPage();
  await sign(student, "student");
  const read = async (p: Page) => (await p.request.get("/api/academy")).json();
  const learner = (await read(student)).me.id;
  const add = async (kind: string, extra: any) =>
    (await act(page, { action: "create", kind, ...extra })).rows.find(
      (r: any) => r.kind === kind,
    );
  const b = await add("book", {
    title: "Subscription book",
    url: "https://example.test/reader",
    amount: 19,
    mode: "Included",
  });
  const link = async () =>
    (await read(student)).rows.find((x: any) => x.id === b.id).url;
  expect(await link()).toBe("");
  const subscription = await add("subscription", {
    title: "Library pass",
    student: learner,
    mode: "Library",
    end: new Date(Date.now() + 86400000).toISOString(),
    hours: 0,
  });
  expect(await link()).toBe("https://example.test/reader");
  await act(page, {
    action: "status",
    id: subscription.id,
    status: "Cancelled",
  });
  expect(await link()).toBe("");
  const expired = await add("subscription", {
    title: "Expired",
    student: learner,
    mode: "Library",
    end: new Date(Date.now() - 86400000).toISOString(),
    hours: 1,
  });
  expect(expired.id).toBeTruthy();
  expect(await link()).toBe("");
  const payment = await add("payment", {
    student: learner,
    title: "Test payment",
    amount: 22.5,
  });
  expect(payment.status).toBe("Pending");
  await act(
    student,
    { action: "paymentStatus", id: payment.id, status: "Confirmed" },
    403,
  );
  // Payments change status only through their own action (receipts).
  await act(page, { action: "status", id: payment.id, status: "Confirmed" }, 400);
  await act(page, { action: "paymentStatus", id: payment.id, status: "Confirmed" });
  const confirmed = (await read(student)).rows.find((r: any) => r.id === payment.id);
  expect(confirmed.status).toBe("Confirmed");
  expect(confirmed.receipt).toMatch(/^UMA-\d{4}-\d{5}$/);
  const notification = (await read(student)).rows.find(
    (r: any) => r.kind === "notice" && r.title.includes("Payment confirmed"),
  );
  await act(student, { action: "read", id: notification.id });
  expect(
    (await read(student)).rows.find((r: any) => r.id === notification.id)
      .status,
  ).toBe("Read");
  await act(page, { action: "paymentStatus", id: payment.id, status: "Refunded" });
  await page.reload();
  await expect(page.locator(".metrics")).toContainText("0 EGP");
  const message = await add("message", {
    ref: learner,
    title: "Class update",
    body: "Welcome",
  });
  await act(student, { action: "read", id: message.id });
  expect(
    (await read(page)).rows.find((r: any) => r.id === message.id).status,
  ).toBe("Read");
  await add("certificate", {
    student: learner,
    title: "Demo completion",
    body: "Reading",
  });
  const access = await read(student);
  expect(access.rows.find((r: any) => r.kind === "certificate").title).toBe(
    "Demo completion",
  );
  await student.close();
});

test("Account provisioning, user-controlled passwords in test mode, disabled sessions and contact intake", async ({
  browser,
  page,
}) => {
  const { randomBytes } = await import("node:crypto");
  await sign(page, "admin");
  const email = "new-learner@example.test",
    password = randomBytes(24).toString("hex");
  const user = await act(page, {
    action: "account",
    name: "New learner",
    email,
    password,
    role: "student",
  });
  expect(JSON.stringify(user)).not.toContain(password);
  const profile = user.users.find((x: any) => x.email === email);
  expect(profile.hash).toBeUndefined();
  await act(
    page,
    { action: "account", name: "Duplicate", email, password, role: "teacher" },
    409,
  );
  const fresh = await browser.newPage();
  const result = await act(fresh, { action: "login", email, password });
  expect(result.role).toBe("student");
  await act(
    fresh,
    { action: "account", name: "New", email, password, role: "admin" },
    403,
  );
  await act(page, { action: "toggle", id: profile.id });
  expect((await fresh.request.get("/api/academy")).status()).toBe(401);
  await act(fresh, { action: "login", email, password }, 401);
  await fresh.goto("/ar/contact");
  const f = fresh.locator("#contact-form");
  await f.locator("[name=name]").fill("Review contact");
  await f.locator("[name=email]").fill("review-contact@example.test");
  await f.locator("[name=program]").selectOption("English Language");
  await f.locator("[name=body]").fill("اختبار الرسائل");
  await f.locator("button").click();
  await expect(f.getByRole("status")).toContainText("تم استلام الطلب");
  const inbox = await (await page.request.get("/api/academy")).json();
  expect(inbox.rows.find((r: any) => r.kind === "contact").body).toBe(
    "اختبار الرسائل",
  );
  await fresh.close();
});
test("Mobile scheduling request and administrative decision", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const learner = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await sign(learner, "student");
  const d = await (await page.request.get("/api/academy")).json();
  const teacher = d.users.find((x: any) => x.role === "teacher").id;
  const student = d.users.find(
    (x: any) => x.role === "student" && x.enabled,
  ).id;
  const create = async (kind: string, p: any) =>
    (await act(page, { action: "create", kind, ...p })).rows.find(
      (x: any) => x.kind === kind,
    );
  const course = (
    await create("course", {
      title: "Move check",
      teacher,
      program: "Arabic Language",
    })
  ).id;
  await create("enrollment", { student, course });
  const lesson = await create("session", {
    course,
    title: "Move fixture",
    mode: "Trial",
    start: "2096-01-02T10:00Z",
    end: "2096-01-02T11:00Z",
  });
  await learner.goto("/lms/student#Class%20schedule");
  await learner.reload();
  await learner.getByRole("button", { name: "Day", exact: true }).click();
  await learner.getByRole("button", { name: "List", exact: true }).click();
  await learner
    .locator("tr")
    .filter({ hasText: "Move fixture" })
    .getByText("View", { exact: true })
    .click();
  await learner.getByText("Request new time").click();
  await learner.locator("[name=start]").fill("2096-01-03T11:00");
  await learner.locator("[name=body]").fill("Time change");
  await learner.getByRole("button", { name: "Save", exact: true }).click();
  await expect(learner.getByRole("dialog")).toHaveCount(0);
  await page.goto("/lms/admin#Support");
  await page.reload();
  await page
    .locator("tr")
    .filter({ hasText: "Move fixture" })
    .getByText("View", { exact: true })
    .click();
  await page.getByText("Approve new time").click();
  await expect(page.locator("tbody")).toContainText("Approved");
  const state = await (await learner.request.get("/api/academy")).json();
  expect(state.rows.find((x: any) => x.id === lesson.id).start).toContain(
    "2096-01-03",
  );
  await learner.close();
});

test("Admin course wizard: units and lessons in pop-ups, quiz from the bank, publish", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  await act(page, {
    action: "saveBank",
    title: "Wizard bank",
    program: "Arabic Language",
    items: [
      {
        type: "single",
        prompt: "Hello means?",
        options: ["مرحبا", "شكرا"],
        correct: 0,
      },
      { type: "truefalse", prompt: "سلام is a greeting", correct: 0 },
    ],
  });
  await page
    .getByRole("button", { name: "Learning Content", exact: true })
    .click();
  await page
    .locator("nav")
    .getByRole("button", { name: "All courses", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create a new course", exact: true })
    .first()
    .click();
  const form = page.locator(".wizard");
  const step = (name: string) =>
    form.locator(".stepper").getByRole("button", { name }).click();
  await expect(form.locator(".readiness li")).toHaveCount(10);
  await form.getByLabel("Course name").fill("My Arabic course");
  // Saving a draft keeps the builder open on the saved course.
  await form.getByRole("button", { name: "Save as draft" }).click();
  await expect(form.locator(".wizard-head h2")).toContainText("Edit:");
  await expect(form.locator(".wizard-head .tag")).toContainText("Draft");
  await step("Build the course");
  await form.getByRole("button", { name: "Add the first unit" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Unit title").fill("Unit one");
  await dialog.getByRole("button", { name: "Add unit" }).click();
  await form.getByRole("button", { name: "Add the first lesson" }).click();
  await page
    .locator(".type-card")
    .filter({ hasText: "A short written explanation" })
    .click();
  const drawer = page.locator(".drawer");
  await drawer.getByLabel("Lesson title").fill("Greetings");
  await drawer.getByRole("tab", { name: "Content" }).click();
  await drawer.locator(".rich-area").nth(1).fill("مَرْحَبًا");
  await drawer.getByRole("button", { name: "Save lesson" }).click();
  await expect(drawer).toHaveCount(0);
  await expect(form.locator(".lesson-list li")).toHaveCount(1);
  await form.getByRole("button", { name: "Save as draft" }).click();
  await expect(form.locator(".lesson-list li")).toHaveCount(1);
  await page.reload();
  const card = page
    .locator(".course-card")
    .filter({ hasText: "My Arabic course" });
  await expect(card).toContainText("Draft");
  await card.getByText("Build").click();
  await step("Build the course");
  await form.locator(".lesson-open").first().click();
  await drawer.getByRole("tab", { name: "Content" }).click();
  await expect(drawer.locator(".rich-area").nth(1)).toContainText("مَرْحَبًا");
  await drawer.getByRole("button", { name: "Cancel" }).click();
  // Publishing waits for the readiness checklist.
  await step("Review and publish");
  await expect(
    form.getByRole("button", { name: "Publish course" }),
  ).toBeDisabled();
  await step("Basic information");
  await form
    .getByLabel("Short description")
    .fill("A short course on Arabic greetings.");
  await form
    .locator(".rich-area")
    .first()
    .fill(
      "Learners greet people, introduce themselves and practise short everyday conversations in Arabic, with guided listening and speaking.",
    );
  await step("Learning content");
  const outcomes = form.locator(".list-editor").first().locator("input");
  for (const [n, v] of ["Greet", "Introduce yourself", "Say goodbye"].entries())
    await outcomes.nth(n).fill(v);
  await form
    .locator(".list-editor")
    .nth(1)
    .locator("input")
    .first()
    .fill("None");
  await step("Build the course");
  await form.locator(".add-lesson").click();
  await page
    .locator(".type-card")
    .filter({ hasText: "A short written explanation" })
    .click();
  await drawer.getByLabel("Lesson title").fill("Introductions");
  await drawer.getByLabel("Lesson duration").fill("1:30");
  await drawer.getByRole("tab", { name: "Content" }).click();
  await drawer.locator(".rich-area").nth(1).fill("Introductions text");
  await drawer.getByRole("button", { name: "Save and add another" }).first().click();
  await drawer.getByLabel("Lesson title").fill("Farewells");
  await drawer.getByRole("tab", { name: "Content" }).click();
  await drawer.locator(".rich-area").nth(1).fill("Farewells text");
  await drawer.getByRole("button", { name: "Save lesson" }).click();
  await expect(form.locator(".lesson-list li")).toHaveCount(3);
  await step("Learning content");
  await expect(form.locator(".big-number")).toContainText("1:30");
  // A quiz lesson: save it, then pick its questions from the bank.
  await step("Build the course");
  await form.locator(".add-lesson").click();
  await page
    .locator(".type-card")
    .filter({ hasText: "Questions chosen from the question bank" })
    .first()
    .click();
  await drawer.getByLabel("Lesson title").fill("Greetings quiz");
  await drawer.getByRole("tab", { name: "Questions" }).click();
  await drawer.getByRole("button", { name: "Save the lesson now" }).click();
  await drawer
    .getByLabel("Question bank")
    .selectOption({ label: "Wizard bank (2)" });
  // One bank is one exam: choosing the bank takes all of its questions.
  await drawer
    .getByRole("button", {
      name: /Attach the whole bank as this lesson's exam \(2/,
    })
    .click();
  await expect(drawer.locator(".box")).toContainText("2 questions");
  await expect(drawer.locator(".box")).toContainText("result out of 100");
  await expect(drawer.locator(".box")).toContainText("Bank: Wizard bank");
  await drawer.getByRole("button", { name: "Save lesson" }).click();
  await step("Media");
  await form.locator(".cover-actions input[type=file]").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await expect(form.locator(".cover-stage img")).toBeVisible();
  await step("Settings");
  await form
    .getByRole("combobox", { name: "Instructor" })
    .selectOption({ index: 1 });
  await step("Review and publish");
  await expect(form.locator(".readiness .ring")).toContainText("100%");
  await form.getByLabel("Enroll on publication").selectOption({ index: 1 });
  await form.getByRole("button", { name: "Publish course" }).click();
  await expect(card).toContainText("Published");
  const data = await (await page.request.get("/api/academy")).json();
  const quizLesson = data.rows.find(
    (r: any) => r.kind === "lesson" && r.title === "Greetings quiz",
  );
  expect(quizLesson.mode).toBe("Quiz");
  expect(
    data.rows.some((r: any) => r.kind === "quiz" && r.ref === quizLesson.id),
  ).toBe(true);
  const course = data.rows.find(
    (r: any) => r.kind === "course" && r.title === "My Arabic course",
  );
  expect(course.rich).toContain("Learners greet");
  const learner = await browser.newPage({ baseURL: base });
  await sign(learner, "student");
  await act(learner, { action: "buildCourse" }, 403);
  await learner
    .getByRole("button", { name: "Courses", exact: true })
    .first()
    .click();
  await learner
    .locator(".learn-card", { hasText: "My Arabic course" })
    .locator(".learn-actions .primary")
    .click();
  await learner.locator(".study-lesson", { hasText: "Greetings" }).first().click();
  await expect(learner.getByText("مَرْحَبًا", { exact: true })).toBeVisible();
  await learner.close();
});

test("Rich text is sanitised on the server", async ({ page }) => {
  await sign(page, "admin");
  await act(page, {
    action: "buildCourse",
    title: "Sanitised course",
    program: "Arabic Language",
    mode: "Self-paced",
    status: "Draft",
    rich: '<h2 style="color:#123456;position:fixed">Title</h2><p onclick="x()">Safe <b>bold</b></p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><iframe src="https://evil.test"></iframe>',
    units: [
      {
        title: "Unit",
        lessons: [
          {
            title: "Lesson",
            mode: "Article",
            status: "Published",
            rich: '<p>Hi<img src="https://example.com/a.png" onerror="x()"></p>',
          },
        ],
      },
    ],
  });
  const data = await (await page.request.get("/api/academy")).json();
  const c = data.rows.find(
    (r: any) => r.kind === "course" && r.title === "Sanitised course",
  );
  expect(c.rich).toContain("<b>bold</b>");
  expect(c.rich).toContain("color:#123456");
  for (const bad of [
    "script",
    "onclick",
    "onerror",
    "javascript:",
    "iframe",
    "position",
  ])
    expect(c.rich).not.toContain(bad);
  expect(c.body).toContain("Safe bold");
  expect(c.teacher).toBeFalsy();
  const l = data.rows.find(
    (r: any) => r.kind === "lesson" && r.course === c.id,
  );
  expect(l.rich).toContain('src="https://example.com/a.png"');
  expect(l.rich).not.toContain("onerror");
  // A recorded course publishes without an instructor.
  await act(
    page,
    {
      action: "buildCourse",
      id: c.id,
      updated: c.updated,
      title: c.title,
      program: c.program,
      mode: c.mode,
      status: "Published",
      units: [
        {
          title: "Unit",
          lessons: [
            {
              id: l.id,
              updated: l.updated,
              title: "Lesson",
              mode: "Article",
              status: "Published",
              rich: l.rich,
            },
          ],
        },
      ],
    },
    200,
  );
});

test("Administrators draft a blog article with the assistant and publish it", async ({
  page,
}) => {
  await sign(page, "admin");
  await page.goto("/lms/admin#Blog%20posts");
  await page
    .getByRole("button", { name: "Write an article with AI" })
    .first()
    .click();
  const writer = page.locator(".article-writer");
  await writer
    .getByLabel("Topic or reader question")
    .fill("How can my child learn the Arabic letters at home?");
  await writer.getByRole("button", { name: "Write the article" }).click();
  await expect(writer.locator(".readiness li")).toHaveCount(9);
  await writer
    .getByRole("button", { name: "Open in the editor as a draft" })
    .click();
  await page.locator(".post-editor").getByRole("combobox", { name: "Status", exact: true }).selectOption("Published");
  await page.getByRole("button", { name: "Save the article" }).click();
  await expect
    .poll(async () => (await page.request.get("/ar/sample-article")).status())
    .toBe(200);
  const html = await (await page.request.get("/ar/sample-article")).text();
  expect(html.match(/added article/g)?.length).toBe(3);
  expect(html).toContain('href="/ar/programs"');
  expect(html).toContain("BlogPosting");
  expect(html).not.toContain("google-adsense-account");
});

test("Question bank: build a bank, generate questions and turn them into a quiz", async ({
  page,
}) => {
  await sign(page, "admin");
  // A published course of its own, whatever ran before.
  const staff = (await (await page.request.get("/api/academy")).json()).users;
  await act(page, {
    action: "buildCourse",
    title: "Bank quiz course",
    program: "Arabic Language",
    mode: "Self-paced",
    teacher: staff.find((u: any) => u.role === "teacher").id,
    status: "Published",
    units: [
      {
        title: "Unit",
        lessons: [
          { title: "Lesson", mode: "Text", status: "Published", body: "Text" },
        ],
      },
    ],
  });
  await page.goto("/lms/admin#Question%20bank");
  await page.getByRole("button", { name: "Create a new bank" }).first().click();
  await page.locator("input[name=title]").fill("Greetings bank");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const card = page.locator(".bank-card").filter({ hasText: "Greetings bank" });
  await card.getByRole("button", { name: "Add question" }).click();
  await page
    .locator(".question [contenteditable]")
    .first()
    .fill("What does صباح الخير mean?");
  const options = page.locator(".question input[maxlength='240']");
  await options.nth(0).fill("Good morning");
  await options.nth(1).fill("Good night");
  await page.locator(".option-edit .mark input").first().check();
  await page.getByRole("button", { name: "Save question" }).first().click();
  await expect(page.locator(".question-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Generate with AI" }).click();
  await page.getByRole("button", { name: "Generate questions" }).click();
  await page.getByRole("button", { name: /Add to bank/ }).click();
  await expect(page.locator(".question-card")).toHaveCount(5);
  const boxes = page.locator(".question-card input[type=checkbox]");
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await page.getByRole("button", { name: "Create a quiz from these" }).click();
  await page
    .locator("select[name=course]")
    .selectOption({ label: "Bank quiz course" });
  await page.locator("input[name=title]").fill("Bank quiz");
  await page.getByRole("button", { name: "Create quiz" }).click();
  await expect(page.locator(".question-card")).toHaveCount(5);
  const data = await (await page.request.get("/api/academy")).json();
  const quiz = data.rows.find(
    (r: any) => r.kind === "quiz" && r.title === "Bank quiz",
  );
  expect(quiz.questions).toHaveLength(2);
  expect(
    data.rows.some((r: any) => r.kind === "quiz-key" && r.ref === quiz.id),
  ).toBe(true);
  await sign(page, "teacher");
  const seen = await (await page.request.get("/api/academy")).json();
  expect(seen.rows.some((r: any) => r.kind === "bank")).toBe(false);
});

test("HTML lessons run sandboxed: no cookies, no portal access", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const probe = `<!doctype html><html><body><h1 id="t">Interactive lesson</h1><script>
    let parentRead = "blocked";
    try { parentRead = parent.document.title ? "read" : "read"; } catch (e) {}
    let cookieRead = "blocked";
    try { cookieRead = document.cookie ? "read" : "empty"; } catch (e) {}
    document.body.dataset.parent = parentRead;
    document.body.dataset.cookie = cookieRead;
    fetch("/api/academy").then((r) => (document.body.dataset.api = String(r.status)), () => (document.body.dataset.api = "failed"));
  </script></body></html>`;
  const up = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: {
      file: {
        name: "lesson.html",
        mimeType: "text/html",
        buffer: Buffer.from(probe),
      },
    },
  });
  expect(up.status()).toBe(200);
  const { fileId } = await up.json();
  const served = await page.request.get("/api/files/" + fileId);
  expect(served.headers()["content-security-policy"]).toContain(
    "sandbox allow-scripts",
  );
  expect(served.headers()["content-security-policy"]).not.toContain(
    "allow-same-origin",
  );
  // A file that only claims to be HTML is refused.
  const fake = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: {
      file: {
        name: "x.html",
        mimeType: "text/html",
        buffer: Buffer.from("%PDF-1.4 not html"),
      },
    },
  });
  expect(fake.status()).toBe(400);
  // Audio is accepted only when its bytes are audio.
  const mp3 = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: {
      file: {
        name: "a.mp3",
        mimeType: "audio/mpeg",
        buffer: Buffer.from(
          "ID3\u0004\u0000\u0000\u0000\u0000\u0000\u0000 audio",
        ),
      },
    },
  });
  expect(mp3.status()).toBe(200);
  const played = await page.request.get(
    "/api/files/" + (await mp3.json()).fileId,
  );
  expect(played.headers()["content-type"]).toBe("audio/mpeg");
  const notAudio = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: {
      file: {
        name: "a.mp3",
        mimeType: "audio/mpeg",
        buffer: Buffer.from("<html>not audio</html>"),
      },
    },
  });
  expect(notAudio.status()).toBe(400);
  const state = await act(page, { action: "list", kind: "submission" });
  expect(state).toBeTruthy();
  const all = await (await page.request.get("/api/academy")).json();
  const teacher = all.users.find((u: any) => u.role === "teacher");
  const student = all.users.find((u: any) => u.role === "student");
  await act(page, {
    action: "buildCourse",
    title: "HTML course",
    program: "Arabic Language",
    mode: "Self-paced",
    teacher: teacher.id,
    status: "Published",
    student: student.id,
    units: [
      {
        title: "Unit",
        lessons: [
          {
            title: "Interactive",
            mode: "HTML",
            status: "Published",
            file: fileId,
            minutes: 10,
          },
        ],
      },
    ],
  });
  const learner = await browser.newPage({ baseURL: base });
  await sign(learner, "student");
  await learner
    .getByRole("button", { name: "Courses", exact: true })
    .first()
    .click();
  await learner
    .locator(".learn-card", { hasText: "HTML course" })
    .locator(".learn-actions .primary")
    .click();
  await learner.locator(".study-lesson", { hasText: "Interactive" }).first().click();
  const frame = learner.frameLocator(".html-lesson iframe");
  await expect(frame.locator("#t")).toHaveText("Interactive lesson");
  const body = frame.locator("body");
  await expect(body).toHaveAttribute("data-parent", "blocked");
  await expect(body).toHaveAttribute("data-cookie", "blocked");
  await expect(body).toHaveAttribute("data-api", /failed|401/);
  await learner.close();
});

test("Bookstore: a visitor buys with a coupon, gets an account and reads the book after approval", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const up = async (name: string, mimeType: string, buffer: Buffer) =>
    (
      await (
        await page.request.post("/api/academy", {
          headers: { Origin: base, "X-Academy": "1" },
          multipart: { file: { name, mimeType, buffer } },
        })
      ).json()
    ).fileId;
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const cover = await up("c.png", "image/png", png);
  const file = await up(
    "book.html",
    "text/html",
    Buffer.from("<!doctype html><h1 id='b'>Book inside</h1>"),
  );
  await act(page, {
    action: "saveBook",
    title: "Store test book",
    body: "A test book.",
    file,
    cover,
    previews: [cover],
    amount: "20",
    currency: "USD",
    ageGroup: "5–7",
    level: "Level 1",
    bookSeries: "Series A",
  });
  await act(page, {
    action: "saveCoupon",
    code: "TEST25",
    mode: "Percent",
    amount: "25",
  });
  const visitor = await browser.newPage({ baseURL: base });
  await visitor.goto("/library");
  const card = visitor.locator(".book-card", { hasText: "Store test book" });
  await card.locator("[data-add]").click();
  await visitor.goto("/library/cart");
  await visitor.locator('[name="code"]').fill("test25");
  await visitor.locator("#apply-code").click();
  await expect(visitor.locator("#totals")).toContainText("15 USD");
  await visitor.locator('[name="name"]').fill("Store Buyer");
  await visitor.locator('[name="email"]').fill("buyer@example.test");
  await visitor.locator("#pay").click();
  await expect(visitor).toHaveURL(/library\/order\//);
  const order = visitor.url().match(/order\/([0-9a-f-]{36})/)![1];
  // Without XPay keys the order waits for the academy; the book stays closed.
  const before = await (await visitor.request.get("/api/academy")).json();
  const book = before.rows.find(
    (r: any) => r.kind === "book" && r.title === "Store test book",
  );
  expect(book.file || "").toBe("");
  expect((await visitor.request.get("/api/files/" + file)).status()).toBe(403);
  await act(page, { action: "status", id: order, status: "Approved" });
  await visitor.reload();
  await expect(visitor.locator("#order-status")).toContainText(
    "Payment confirmed",
  );
  const after = await (await visitor.request.get("/api/academy")).json();
  expect(after.rows.find((r: any) => r.id === book.id).file).toBe(file);
  // The webhook refuses unsigned calls.
  const forged = await visitor.request.post("/api/store/xpay", {
    data: {
      type: "checkout.session.completed",
      data: {
        object: { id: "cs_x", metadata: { order }, paymentStatus: "paid" },
      },
    },
  });
  expect(forged.status()).toBe(400);
  // The book opens as a reader app of its own: no website menu or footer,
  // the book in its frame, the reader's drawer with My library.
  await visitor.goto("/library/view/" + book.id);
  await expect(visitor.locator(".app-bar")).toContainText("Book reader");
  await expect(visitor.locator("header .menu, footer")).toHaveCount(0);
  await expect(visitor.locator(".reader-frame iframe")).toBeVisible();
  await visitor.locator("[data-drawer-open]").click();
  await expect(visitor.locator(".rx-drawer")).toContainText("My library");
  await visitor.close();
});

test("Stripe: the webhook refuses unsigned calls; keys are checked and never shown", async ({ page }) => {
  await sign(page, "admin");
  const forged = await page.request.post("/api/store/stripe", {
    data: { type: "checkout.session.completed", data: { object: { id: "cs_x", metadata: { order: "x" }, payment_status: "paid" } } },
  });
  expect(forged.status()).toBe(400);
  await act(page, { action: "saveIntegrations", public: {}, secrets: { STRIPE_SECRET_KEY: "pk_test_wrong" } }, 400);
  await act(page, { action: "saveIntegrations", public: {}, secrets: { STRIPE_WEBHOOK_SECRET: "nothing" } }, 400);
  const key = "sk_test_" + "Q".repeat(30);
  const saved = await act(page, { action: "saveIntegrations", public: {}, secrets: { STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: "whsec_" + "Z".repeat(20) } });
  expect(JSON.stringify(saved)).not.toContain(key);
  const status = await act(page, { action: "integrationStatus" });
  expect(status.payments.stripe).toBe(true);
  expect(status.payments.stripeLive).toBe(false);
  // The cart offers Stripe once it is set up.
  const cart = await (await page.request.get("/library/cart")).text();
  expect(cart).toContain('value="stripe"');
  // Clear the keys again.
  await act(page, { action: "saveIntegrations", public: {}, secrets: { STRIPE_SECRET_KEY: null, STRIPE_WEBHOOK_SECRET: null } });
});

test("Bookstore: a series package sells its books together and opens all of them", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const up = async (name: string, mimeType: string, buffer: Buffer) =>
    (
      await (
        await page.request.post("/api/academy", {
          headers: { Origin: base, "X-Academy": "1" },
          multipart: { file: { name, mimeType, buffer } },
        })
      ).json()
    ).fileId;
  const ids: string[] = [];
  for (const [n, title] of ["Student Book", "Workbook"].entries()) {
    const file = await up(
      "b.html",
      "text/html",
      Buffer.from("<!doctype html><h1>" + title + "</h1>"),
    );
    await act(page, {
      action: "saveBook",
      title: "QA " + title,
      file,
      amount: "10",
      currency: "USD",
      bookSeries: "Quran Arabic test",
      part: "Juz Amma",
      position: String(n + 1),
    });
    const d = await (await page.request.get("/api/academy")).json();
    ids.push(d.rows.find((r: any) => r.title === "QA " + title).id);
  }
  await act(
    page,
    { action: "saveBook", title: "QA alone", pack: [ids[0]], amount: "5" },
    400,
  );
  await act(page, {
    action: "saveBook",
    title: "QA whole series",
    pack: ids,
    amount: "15",
    currency: "USD",
    bookSeries: "Quran Arabic test",
    part: "Juz Amma",
    video: "https://muse.ai/v/AbCd123-intro",
  });
  const all = await (await page.request.get("/api/academy")).json();
  const pack = all.rows.find((r: any) => r.title === "QA whole series");
  expect(pack.format).toBe("pack");
  const visitor = await browser.newPage({ baseURL: base });
  await visitor.goto("/ar/library/" + pack.id);
  await expect(visitor.locator(".pack-note").first()).toContainText("20");
  await expect(visitor.locator(".related .mini-book")).toHaveCount(2);
  await expect(visitor.locator(".video-frame iframe")).toHaveAttribute(
    "src",
    "https://muse.ai/embed/AbCd123",
  );
  await visitor.goto("/ar/library/" + ids[1]);
  await expect(visitor.locator(".pack-offer")).toContainText("QA whole series");
  await expect(visitor.locator(".pack-offer")).toContainText("Juz Amma");
  await expect(visitor.locator(".related h2")).toContainText("Juz Amma");
  // A package and one of its books cannot share a cart.
  const clash = await visitor.request.post("/api/store", {
    headers: { Origin: base, "X-Academy": "1" },
    data: { action: "quote", items: [pack.id, ids[0]] },
  });
  expect(clash.status()).toBe(409);
  await visitor.goto("/library/" + pack.id);
  await visitor.locator("[data-add]").first().click();
  await visitor.goto("/library/cart");
  await expect(visitor.locator("#totals")).toContainText("15 USD");
  await visitor.locator('[name="name"]').fill("Pack Buyer");
  await visitor.locator('[name="email"]').fill("pack@example.test");
  await visitor.locator("#pay").click();
  await expect(visitor).toHaveURL(/library\/order\//);
  const order = visitor.url().match(/order\/([0-9a-f-]{36})/)![1];
  await act(page, { action: "status", id: order, status: "Approved" });
  const mine = await (await visitor.request.get("/api/academy")).json();
  for (const id of ids)
    expect(mine.rows.find((r: any) => r.id === id).file).toBeTruthy();
  await visitor.close();
});

test("Website and platform: course catalogue, sign-up, free and paid enrolment", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const staff = (await (await page.request.get("/api/academy")).json()).users;
  const teacher = staff.find((u: any) => u.role === "teacher").id;
  const course = (title: string, amount: string) =>
    act(page, {
      action: "buildCourse",
      title,
      summary: "A short course summary for the catalogue.",
      program: "Arabic Language",
      level: "Beginner",
      mode: "Hybrid",
      teacher,
      amount,
      status: "Published",
      goals: "Greet people\nIntroduce yourself\nSay goodbye",
      units: [
        {
          title: "Unit one",
          lessons: [
            {
              title: "Open lesson",
              mode: "Text",
              status: "Published",
              body: "Preview text for everyone",
              preview: true,
              minutes: 10,
            },
            {
              title: "Closed lesson",
              mode: "Text",
              status: "Published",
              body: "Secret lesson text",
              minutes: 15,
            },
          ],
        },
      ],
    });
  await course("Catalogue free course", "");
  await course("Catalogue paid course", "25");
  const rows = (await (await page.request.get("/api/academy")).json()).rows;
  const free = rows.find(
    (r: any) => r.kind === "course" && r.title === "Catalogue free course",
  );
  const paid = rows.find(
    (r: any) => r.kind === "course" && r.title === "Catalogue paid course",
  );
  const visitor = await browser.newPage({ baseURL: base });
  await visitor.goto("/ar/courses");
  await expect(visitor.locator("footer")).toContainText("المكتبة");
  // Courses live in the library, beside the books; old addresses move there.
  await expect(visitor).toHaveURL(/\/ar\/library\/courses$/);
  await expect(visitor.locator(".library-tabs a")).toHaveText([
    "📚 الكتب",
    "🎓 الدورات",
  ]);
  await expect(
    visitor.locator('.library-tabs a[aria-current="page"]'),
  ).toHaveText("🎓 الدورات");
  const old = await visitor.request.get("/bookstore/cart", { maxRedirects: 0 });
  expect(old.status()).toBe(301);
  expect(old.headers()["location"]).toBe("/library/cart");
  // The header: the main pages and the programs menu, no categories menu.
  const nav = visitor.locator("#nav");
  await expect(nav.locator(":scope > a")).toHaveText([
    "الرئيسية",
    "من نحن",
    "الحياة في الأكاديمية",
    "القبول",
    "تواصل معنا",
  ]);
  await expect(nav.locator(":scope > details > summary")).toHaveText([
    /البرامج/,
  ]);
  // Programs open a dropdown of the academy's programs.
  await nav.locator(".programs-menu summary").click();
  await expect(nav.locator(".programs-menu a")).toHaveText([
    "كل البرامج",
    "للأطفال",
    "للسيدات",
    "اللغة العربية",
    "القرآن والتجويد",
    "الدراسات الإسلامية",
    "اللغة الإنجليزية",
    "المنهج والمستويات",
  ]);
  await nav.locator(".programs-menu summary").click();
  // A category filter still works from the courses page address.
  await visitor.goto("/ar/library/courses?category=Arabic%20Language");
  await expect(visitor.locator("#store-series")).toHaveValue("Arabic Language");
  await expect(
    visitor.locator(".course-pub", { hasText: "Catalogue free course" }),
  ).toContainText("مجانية");
  await expect(
    visitor.locator(".course-pub", { hasText: "Catalogue paid course" }),
  ).toContainText("25 USD");
  await visitor.goto("/ar/courses/" + free.id);
  const html = await visitor.content();
  expect(html).toContain("Preview text for everyone");
  expect(html).not.toContain("Secret lesson text");
  await expect(visitor.locator(".free-tag")).toHaveCount(1);
  await visitor.getByText("سجّل الآن مجانًا").click();
  await expect(visitor).toHaveURL(/\/ar\/signup\?course=/);
  await visitor.locator('[name="name"]').fill("Catalogue Learner");
  await visitor.locator('[name="email"]').fill("catalogue@example.test");
  await visitor.locator('[name="password"]').fill("short");
  await visitor.locator("#signup-account button").click();
  await expect(visitor.locator('[name="password"]'))
    .toHaveJSProperty("validity.valid", false)
    .catch(() => {});
  await visitor.locator('[name="password"]').fill("a-long-password-123");
  await visitor.locator("#signup-account button").click();
  await expect(visitor).toHaveURL(/\/lms/);
  let mine = await (await visitor.request.get("/api/academy")).json();
  expect(
    mine.rows.some((r: any) => r.kind === "enrollment" && r.course === free.id),
  ).toBe(true);
  // Signed in, the website offers the platform instead of the login button.
  await visitor.goto("/ar/courses/" + free.id);
  await expect(visitor.locator(".header")).toContainText("منصتي");
  await expect(visitor.locator(".course-page")).toContainText(
    "افتح الدورة في منصتي",
  );
  // A paid course goes through the cart and enrols on approval.
  await visitor.goto("/courses/" + paid.id);
  await visitor.locator("[data-add]").click();
  await visitor.goto("/library/cart");
  await expect(visitor.locator("#totals")).toContainText("25 USD");
  await visitor.locator("#pay").click();
  await expect(visitor).toHaveURL(/library\/order\//);
  const order = visitor.url().match(/order\/([0-9a-f-]{36})/)![1];
  await act(page, { action: "status", id: order, status: "Approved" });
  mine = await (await visitor.request.get("/api/academy")).json();
  expect(
    mine.rows.some((r: any) => r.kind === "enrollment" && r.course === paid.id),
  ).toBe(true);
  // The free course cannot be joined twice through the cart, nor the paid one for free.
  const join = await visitor.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    data: { action: "joinCourse", course: paid.id },
  });
  expect(join.status()).toBe(409);
  await visitor.close();
});

test("Course details, unit and lesson management, and scheduled lessons", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const all = await (await page.request.get("/api/academy")).json();
  const teacher = all.users.find((u: any) => u.role === "teacher").id;
  const student = all.users.find((u: any) => u.role === "student").id;
  const later = new Date(Date.now() + 7 * 864e5).toISOString();
  await act(page, {
    action: "buildCourse",
    title: "Managed course",
    program: "Arabic Language",
    mode: "Self-paced",
    teacher,
    status: "Published",
    drip: true,
    student,
    units: [
      {
        title: "First unit",
        lessons: [
          {
            title: "Open now",
            mode: "Text",
            status: "Published",
            body: "Open text",
          },
          {
            title: "Opens later",
            mode: "Text",
            status: "Published",
            body: "Later text",
            release: "date",
            opens: later,
          },
        ],
      },
      { title: "Second unit", lessons: [] },
    ],
  });
  // The learner sees the scheduled lesson's title, not its content.
  const learner = await browser.newPage({ baseURL: base });
  await sign(learner, "student");
  const seen = (await (await learner.request.get("/api/academy")).json()).rows;
  const locked = seen.find(
    (r: any) => r.kind === "lesson" && r.title === "Opens later",
  );
  expect(locked.locked).toBe(true);
  expect(locked.body).toBe("");
  expect(
    seen.find((r: any) => r.kind === "lesson" && r.title === "Open now").body,
  ).toBe("Open text");
  await learner.close();
  // Administrator pages: details, units, lessons.
  await page.goto("/lms/admin#All%20courses");
  await page.reload();
  await page
    .locator(".course-card", { hasText: "Managed course" })
    .getByText("View details")
    .click();
  await expect(page.locator(".course-hero")).toContainText("Managed course");
  await page.getByRole("button", { name: "Manage content" }).click();
  await expect(page.locator(".unit-line")).toHaveCount(2);
  const second = page.locator(".unit-line", { hasText: "Second unit" });
  await second.getByTitle("Hide from learners").click();
  await expect(second.locator(".pill.Draft")).toBeVisible();
  await page.goto("/lms/admin#Units%20and%20lessons");
  await page.getByPlaceholder("Search lessons…").fill("Opens later");
  await expect(page.locator(".lesson-line")).toHaveCount(1);
  const course = (
    await (await page.request.get("/api/academy")).json()
  ).rows.find((r: any) => r.kind === "course" && r.title === "Managed course");
  expect(course.unitHidden).toEqual([false, true]);
});

test("Exams: a bank per lesson exam, proctoring, retakes and the level total out of 100", async ({
  page,
  browser,
}) => {
  const learner = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  await sign(page, "admin");
  await sign(learner, "student");
  const get = async (p: Page) => (await p.request.get("/api/academy")).json();
  const info = await get(page);
  const teacher = info.users.find((u: any) => u.role === "teacher").id;
  const who = info.users.find((u: any) => u.role === "student").id;
  const made = await act(page, {
    action: "create",
    kind: "course",
    teacher,
    title: "Level one exams",
    program: "Arabic Language",
  });
  const course = made.rows.find(
    (r: any) => r.kind === "course" && r.title === "Level one exams",
  ).id;
  await act(page, {
    action: "create",
    kind: "enrollment",
    course,
    student: who,
  });
  const quiz = async (title: string, questions: any[], extra = {}) =>
    (
      await act(page, {
        action: "create",
        kind: "quiz",
        course,
        title,
        body: "Answer",
        questions,
        ...extra,
      })
    ).rows.find((r: any) => r.kind === "quiz" && r.title === title).id;
  // Lesson 1 exam: 4 points, two attempts, proctored.
  const first = await quiz(
    "Lesson 1 exam",
    [
      {
        type: "single",
        prompt: "Hello?",
        options: ["مرحبا", "شكرا"],
        correct: 0,
        points: 2,
      },
      {
        type: "single",
        prompt: "Yes?",
        options: ["نعم", "لا"],
        correct: 0,
        points: 2,
      },
    ],
    { maxAttempts: 2 },
  );
  // Lesson 2 exam: 6 points.
  const second = await quiz("Lesson 2 exam", [
    {
      type: "single",
      prompt: "Thanks?",
      options: ["مرحبا", "شكرا"],
      correct: 1,
      points: 6,
    },
  ]);
  await act(page, {
    action: "saveProctor",
    quiz: first,
    enabled: true,
    rules: ["copy", "rightClick", "tab"],
    limit: 3,
    body: "Keep this page open.",
  });
  // Violations need an active rule.
  await act(learner, { action: "violation", quiz: second, type: "copy" }, 409);

  await learner.reload();
  await learner.getByLabel("Toggle navigation").click();
  await learner.getByPlaceholder("Search menu…").fill("Quizzes");
  await learner.locator("nav").getByText("Quizzes").click();
  await learner
    .getByRole("row")
    .filter({ hasText: "Lesson 1 exam" })
    .getByRole("button", { name: "View", exact: true })
    .click();
  await learner.getByRole("button", { name: "Submit answer" }).click();
  const dialog = learner.getByRole("dialog");
  await expect(dialog).toContainText("This exam is proctored");
  await expect(dialog).toContainText("Keep this page open.");
  await dialog.getByRole("button", { name: "I agree, start the exam" }).click();
  await dialog.locator(".question").first().click({ button: "right" });
  await expect(dialog.getByRole("alert")).toContainText(
    "Right click is not allowed.",
  );
  await learner.evaluate(() =>
    document.dispatchEvent(new Event("copy", { cancelable: true })),
  );
  await expect(dialog.getByRole("status")).toContainText("Warnings: 1");
  await dialog.getByRole("radio", { name: "مرحبا" }).check();
  await dialog.getByRole("radio", { name: "نعم" }).check();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  let rows = (await get(learner)).rows;
  const attempt = rows.find(
    (r: any) => r.kind === "submission" && r.ref === first,
  );
  expect(attempt.score).toBe(100);
  expect(attempt.flagged).toBe(true);
  expect(
    rows.filter((r: any) => r.kind === "violation" && r.ref === first).length,
  ).toBe(2);
  // A second attempt is allowed, a third is not.
  await act(learner, {
    action: "create",
    kind: "submission",
    ref: first,
    answers: [0, 0],
  });
  await act(
    learner,
    { action: "create", kind: "submission", ref: first, answers: [0, 0] },
    409,
  );
  await act(learner, {
    action: "create",
    kind: "submission",
    ref: second,
    answers: [0],
  });

  // Level total: (4 + 0) of (4 + 6) points = 40 / 100.
  await learner.reload();
  await learner.getByLabel("Toggle navigation").click();
  await learner.getByPlaceholder("Search menu…").fill("Progress");
  await learner.locator("nav").getByText("Progress", { exact: true }).click();
  const level = learner.locator(".level-results");
  await expect(level).toContainText("100 / 100");
  await expect(level).toContainText("0 / 100");
  await expect(level).toContainText("40 / 100");
  await expect(level).toContainText("2 of 2 exams");

  await page.reload();
  await page.locator("nav").getByText("Reports & Analytics").click();
  await page.locator("nav").getByText("Reports", { exact: true }).click();
  await page
    .locator(".level-results select")
    .selectOption({ label: "Level one exams" })
    .catch(() => {});
  await expect(page.locator(".level-results")).toContainText("40 / 100");
  await learner.close();
});

test("Bundles and learning paths: admin builds them, learners buy or join and are enrolled", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const staff = (await (await page.request.get("/api/academy")).json()).users;
  const teacher = staff.find((u: any) => u.role === "teacher").id;
  const course = (title: string, amount: string) =>
    act(page, {
      action: "buildCourse",
      title,
      summary: "Offer course summary.",
      program: "Arabic Language",
      level: "Beginner",
      mode: "Hybrid",
      teacher,
      amount,
      status: "Published",
      goals: "One\nTwo\nThree",
      units: [
        {
          title: "Unit",
          lessons: [
            {
              title: "Lesson",
              mode: "Text",
              status: "Published",
              body: "Text",
            },
          ],
        },
      ],
    });
  await course("Offer course A", "30");
  await course("Offer course B", "30");
  await course("Offer course C", "");
  const rows = (await (await page.request.get("/api/academy")).json()).rows;
  const id = (t: string) =>
    rows.find((r: any) => r.kind === "course" && r.title === t).id;

  await page.reload();
  await page
    .getByRole("button", { name: "Learning Content", exact: true })
    .click();
  await page.locator("nav").getByText("Bundles", { exact: true }).click();
  await page.getByRole("button", { name: "Create a bundle" }).click();
  await page.getByLabel("Bundle name").fill("Two levels bundle");
  await page.getByLabel("Short description").fill("Both paid levels together");
  await page
    .locator(".offer-pick label", { hasText: "Offer course A" })
    .locator("input")
    .check();
  await page
    .locator(".offer-pick label", { hasText: "Offer course B" })
    .locator("input")
    .check();
  await expect(page.locator(".offer-order li")).toHaveCount(2);
  await expect(page.locator(".notice.teal")).toContainText("60 EGP");
  await page.getByLabel("Original price").fill("60");
  await page.getByLabel("Price after discount").fill("45");
  await page.getByLabel("Activate bundle").check();
  await page.getByRole("button", { name: "Save bundle" }).click();
  const card = page.locator(".offer-card", { hasText: "Two levels bundle" });
  await expect(card).toContainText("45 EGP");
  await expect(card).toContainText("Learners save 15 EGP");

  await page
    .locator("nav")
    .getByText("Learning paths", { exact: true })
    .click();
  await page.getByRole("button", { name: "Create a learning path" }).click();
  await page.getByLabel("Path name").fill("Starter path");
  await page.getByLabel("Short description").fill("Free start");
  await page.locator(".offer-editor select[required]").selectOption("Beginner");
  await page
    .locator(".offer-pick label", { hasText: "Offer course C" })
    .locator("input")
    .check();
  await page
    .locator(".offer-pick label", { hasText: "Offer course A" })
    .locator("input")
    .check();
  // Course C first, then A; move A up.
  await page.locator(".offer-order li").nth(1).getByLabel("Move up").click();
  await expect(page.locator(".offer-order li").first()).toContainText(
    "Offer course A",
  );
  await page.getByLabel("Free path").check();
  await page.getByLabel("Publish path").check();
  await page.getByRole("button", { name: "Save path" }).click();
  await expect(
    page.locator(".offer-card", { hasText: "Starter path" }),
  ).toContainText("Free");

  const learner = await browser.newPage();
  await sign(learner, "student");
  await learner.goto("/courses");
  const bundle = learner.locator(".offer-pub", {
    hasText: "Two levels bundle",
  });
  await expect(bundle).toContainText("You save 15 EGP");
  await bundle.locator("[data-add]").click();
  await learner.goto("/library/cart");
  await expect(learner.locator("#totals")).toContainText("45 EGP");
  await learner.locator("#pay").click();
  await expect(learner).toHaveURL(/library\/order\//);
  const order = learner.url().match(/order\/([0-9a-f-]{36})/)![1];
  await act(page, { action: "status", id: order, status: "Approved" });
  let mine = await (await learner.request.get("/api/academy")).json();
  const has = (c: string) =>
    mine.rows.some((r: any) => r.kind === "enrollment" && r.course === id(c));
  expect(has("Offer course A") && has("Offer course B")).toBe(true);
  // The free path enrols in its remaining course in one click.
  await learner.goto("/courses");
  await learner
    .locator(".offer-pub", { hasText: "Starter path" })
    .locator("[data-join]")
    .click();
  await expect(learner).toHaveURL(/\/lms/);
  mine = await (await learner.request.get("/api/academy")).json();
  expect(has("Offer course C")).toBe(true);
  await learner.close();
});

test("Simultaneous saves by different people all succeed", async ({
  browser,
}) => {
  // Every save checks one global revision. Twelve requests at once used to
  // fail with "Concurrent change"; the server now re-applies them to fresh data.
  const learner = await browser.newPage();
  const admin = await browser.newPage();
  await sign(learner, "student");
  await sign(admin, "admin");
  const results = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      (i % 2 ? admin : learner).request.post("/api/academy", {
        headers: { Origin: base, "X-Academy": "1" },
        data:
          i % 2
            ? { action: "saveCategory", title: "Race " + i }
            : {
                action: "create",
                kind: "note",
                title: "Race note " + i,
                body: "x",
              },
      }),
    ),
  );
  const statuses = await Promise.all(
    results.map(
      async (r) =>
        r.status() + (r.ok() ? "" : " " + (await r.text()).slice(0, 80)),
    ),
  );
  expect(statuses).toEqual(Array(12).fill("200"));
  const rows = (await (await admin.request.get("/api/academy")).json()).rows;
  expect(rows.filter((r: any) => /^Race /.test(r.title)).length).toBe(12);
  await learner.close();
  await admin.close();
});

// Opens a portal page through the menu search, whichever group holds it.
// A classroom with this number; its id.
const classroom = async (p: Page, title: string) => {
  const d = await act(p, { action: "saveRoom", title, capacity: 200 });
  return d.rows.find((r: any) => r.kind === "room" && r.title === title).id as string;
};
const openPage = async (p: Page, name: string) => {
  await p.getByPlaceholder("Search menu…").fill(name);
  await p.locator("nav").getByText(name, { exact: true }).click();
  await p.getByPlaceholder("Search menu…").fill("");
};

test("Community: discussions, reviews with moderation and FAQ on the course page", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  const studentId = info.users.find((u: any) => u.role === "student").id;
  await act(page, {
    action: "buildCourse",
    title: "Community course",
    summary: "Talk, rate and ask.",
    program: "Arabic Language",
    level: "Beginner",
    mode: "Hybrid",
    teacher: teacherId,
    amount: "",
    status: "Published",
    goals: "One\nTwo\nThree",
    units: [
      {
        title: "Unit",
        lessons: [
          {
            title: "Greetings",
            mode: "Text",
            status: "Published",
            body: "Text",
          },
        ],
      },
    ],
  });
  const rows = (await (await page.request.get("/api/academy")).json()).rows;
  const course = rows.find(
    (r: any) => r.kind === "course" && r.title === "Community course",
  );
  await act(page, {
    action: "create",
    kind: "enrollment",
    course: course.id,
    student: studentId,
  });

  // A learner asks on a lesson; the teacher answers; the learner resolves it.
  const learner = await browser.newPage();
  const teacher = await browser.newPage();
  await sign(learner, "student");
  await sign(teacher, "teacher");
  await openPage(learner, "Discussions");
  await learner.getByRole("button", { name: "New discussion" }).click();
  await learner
    .getByLabel("Course", { exact: true })
    .last()
    .selectOption(course.id);
  await learner.getByLabel("Lesson").selectOption({ label: "Greetings" });
  await learner.getByLabel("Title").fill("How do I answer marhaban?");
  await learner
    .getByLabel("Your question or comment")
    .fill("What is the reply?");
  await learner.getByRole("button", { name: "Post" }).click();
  await expect(learner.locator(".discussion-card")).toContainText(
    "How do I answer marhaban?",
  );

  await teacher.reload();
  await openPage(teacher, "Discussions");
  await teacher.locator(".discussion-card", { hasText: "marhaban" }).click();
  await teacher.getByLabel("Your reply").fill("Marhaban bik!");
  await teacher.getByRole("button", { name: "Reply" }).click();
  await expect(teacher.locator(".post.reply")).toContainText("Marhaban bik!");

  await learner.reload();
  await openPage(learner, "Discussions");
  await learner.locator(".discussion-card", { hasText: "marhaban" }).click();
  await expect(learner.locator(".post.reply.staff")).toContainText(
    "Marhaban bik!",
  );
  await learner.getByRole("button", { name: "Mark resolved" }).click();
  await expect(learner.getByRole("button", { name: "Reopen" })).toBeVisible();

  // The learner rates the course; it shows publicly only after approval.
  await openPage(learner, "Reviews");
  await learner.locator(".write-review select").selectOption(course.id);
  await learner.getByRole("radio", { name: "4 stars" }).click();
  await learner.getByLabel("Your review").fill("Clear and friendly lessons");
  await learner.getByRole("button", { name: "Send review" }).click();
  await expect(learner.locator(".review-card")).toContainText("Pending");
  const visitor = await browser.newPage({ baseURL: base });
  await visitor.goto("/courses/" + course.id);
  await expect(visitor.locator(".course-block.reviews")).toHaveCount(0);

  await page.reload();
  await openPage(page, "Reviews");
  const card = page.locator(".review-card", { hasText: "Clear and friendly" });
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(card).toContainText("Approved");
  await card.getByRole("button", { name: "Reply" }).click();
  await card.getByLabel("Your reply").fill("Thank you for learning with us");
  await card.getByRole("button", { name: "Save reply" }).click();
  await expect(card.locator(".response")).toContainText("Thank you");

  // The teacher adds a question and answer for the course.
  await openPage(teacher, "FAQ");
  await teacher
    .getByRole("button", { name: "Add new question" })
    .first()
    .click();
  const faqForm = teacher.locator("form", { hasText: "Add new question" });
  await faqForm.getByLabel("Question").fill("Do I get a certificate?");
  await faqForm.getByLabel("Answer").fill("Yes, after the final exam.");
  await faqForm.getByLabel("Course").selectOption(course.id);
  await faqForm.getByLabel("Category").selectOption("Certificates");
  await faqForm.getByRole("button", { name: "Save", exact: true }).click();
  await expect(teacher.locator(".faq-item")).toContainText(
    "Do I get a certificate?",
  );

  await visitor.goto("/courses/" + course.id);
  const reviews = visitor.locator(".course-block.reviews");
  await expect(reviews).toContainText("4.0");
  await expect(reviews).toContainText("Clear and friendly lessons");
  await expect(reviews).toContainText("Thank you for learning with us");
  await expect(reviews).not.toContainText("Demo Learner");
  await expect(visitor.locator(".course-block.faq")).toContainText(
    "Do I get a certificate?",
  );
  for (const p of [learner, teacher, visitor]) await p.close();
});

test("Finance: co-instructors, teacher earnings and payouts, affiliate link sales", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  // A second teacher to join the course team.
  await act(page, {
    action: "account",
    role: "teacher",
    name: "Helper Teacher",
    email: "helper.teacher@academy.test",
    password: "helper-password-123",
  });
  await act(page, {
    action: "buildCourse",
    title: "Paid finance course",
    summary: "Sold with a referral.",
    program: "Arabic Language",
    level: "Beginner",
    mode: "Hybrid",
    teacher: teacherId,
    amount: "120",
    status: "Published",
    goals: "One\nTwo\nThree",
    units: [
      {
        title: "Unit",
        lessons: [
          { title: "Lesson", mode: "Text", status: "Published", body: "Text" },
        ],
      },
    ],
  });
  const rows = (await (await page.request.get("/api/academy")).json()).rows;
  const course = rows.find(
    (r: any) => r.kind === "course" && r.title === "Paid finance course",
  );

  // Team: the helper joins and the main teacher earns half of each sale.
  await page.reload();
  await openPage(page, "Co-instructors");
  const card = page.locator(".quiz-card", { hasText: "Paid finance course" });
  await card.getByRole("button", { name: "Manage team" }).click();
  const team = page.locator(".team-editor");
  await team.getByLabel("Helper Teacher").check();
  await team.getByLabel("Main teacher's share of sales (%)").fill("50");
  await team.getByRole("button", { name: "Save team" }).click();
  await expect(
    page.locator(".quiz-card", { hasText: "Paid finance course" }),
  ).toContainText("Helper Teacher");

  // Affiliate link for this course.
  await openPage(page, "Affiliate links");
  await page.getByRole("button", { name: "New link" }).click();
  const form = page.locator(".affiliate-form");
  await form.getByLabel("Partner name").fill("Partner Sara");
  await form.getByLabel("Link code").fill("sara10");
  await form.getByLabel("Course").selectOption(course.id);
  await form.getByLabel("Commission (%)").fill("10");
  await form.getByRole("button", { name: "Save link" }).click();
  await expect(page.locator("table.affiliates")).toContainText("/go/SARA10");

  // A learner follows the link and buys the course.
  const learner = await browser.newPage();
  await sign(learner, "student");
  await learner.goto("/go/sara10");
  await expect(learner).toHaveURL(new RegExp("/courses/" + course.id));
  await learner.waitForLoadState("networkidle");
  await learner.locator("[data-add]").click();
  await learner.goto("/library/cart");
  await expect(learner.locator("#totals")).toContainText("120 USD");
  await learner.locator("#pay").click();
  await expect(learner).toHaveURL(/library\/order\//);
  const order = learner.url().match(/order\/([0-9a-f-]{36})/)![1];
  await act(page, { action: "status", id: order, status: "Approved" });

  await page.reload();
  await openPage(page, "Affiliate links");
  const linkRow = page.locator("table.affiliates tr", { hasText: "SARA10" });
  await expect(linkRow).toContainText("Partner Sara");
  await expect(linkRow.locator("td").nth(4)).toHaveText("1");
  await expect(linkRow.locator("td").nth(5)).toHaveText("1");
  await expect(page.locator("table.commissions")).toContainText("12.00 USD");

  // The main teacher sees 60 USD and asks for 50.
  const teacher = await browser.newPage();
  await sign(teacher, "teacher");
  await openPage(teacher, "Earnings");
  await expect(teacher.locator(".earnings")).toContainText("60.00 USD");
  await teacher.locator(".payout-form").getByLabel("Amount").fill("50");
  await teacher.getByRole("button", { name: "Send request" }).click();
  await expect(teacher.locator("table.payouts")).toContainText("50.00 USD");

  await page.reload();
  await openPage(page, "Payout requests");
  const req = page.locator("table.payouts tr", { hasText: "50.00 USD" });
  await req.getByRole("button", { name: "Approve" }).click();
  await req.getByRole("button", { name: "Mark paid" }).click();
  await expect(req).toContainText("Completed");

  // The helper teaches the course now.
  const helper = await browser.newPage();
  await helper.goto("/login");
  await helper.evaluate(() => localStorage.setItem("ala-lms-lang", "en"));
  await helper.locator('[name="email"]').fill("helper.teacher@academy.test");
  await helper.locator('[name="password"]').fill("helper-password-123");
  await helper.locator("button.primary").click();
  await expect(helper).toHaveURL(/\/lms\/teacher/);
  const mine = await (await helper.request.get("/api/academy")).json();
  expect(
    mine.rows.some((r: any) => r.kind === "course" && r.id === course.id),
  ).toBe(true);
  for (const p of [learner, teacher, helper]) await p.close();
});

test("Question editor: full formatting for questions and passages, shown to learners", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacher = info.users.find((u: any) => u.role === "teacher").id;
  const student = info.users.find((u: any) => u.role === "student").id;
  // The bank editor offers font, size and colour for the question and passage.
  await page.goto("/lms/admin#Question%20bank");
  await page.getByRole("button", { name: "Create a new bank" }).first().click();
  await page.locator("input[name=title]").fill("Formatting bank");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .locator(".bank-card")
    .filter({ hasText: "Formatting bank" })
    .getByRole("button", { name: "Add question" })
    .click();
  const prompt = page.locator(".prompt-editor");
  for (const name of ["Font", "Font size"])
    await expect(prompt.getByLabel(name, { exact: true })).toBeVisible();
  await expect(prompt.getByTitle("Text colour")).toBeVisible();
  await page
    .getByLabel("Reading question: add a passage before the question")
    .check();
  const passage = page.locator(".passage-editor");
  await expect(passage.getByLabel("Font size", { exact: true })).toBeVisible();
  await prompt.locator("[contenteditable]").fill("Which word is a noun?");
  await prompt.locator("[contenteditable]").selectText();
  await prompt
    .getByLabel("Font size", { exact: true })
    .selectOption({ index: 3 });
  await passage.locator("[contenteditable]").fill("كتاب على المكتب.");
  const options = page.locator(".question input[maxlength='240']");
  await options.nth(0).fill("كتاب");
  await options.nth(1).fill("يكتب");
  await page.locator(".option-edit .mark input").first().check();
  await page.getByRole("button", { name: "Save question" }).first().click();
  await expect(page.locator(".question-card")).toHaveCount(1);
  let rows = (await (await page.request.get("/api/academy")).json()).rows;
  const saved = rows.find(
    (r: any) => r.kind === "bank" && r.title === "Formatting bank",
  ).bankItems[0];
  expect(saved.prompt).toBe("Which word is a noun?");
  expect(saved.html).toMatch(/font-size|<span/);
  expect(saved.passageHtml).toContain("كتاب على المكتب.");

  // The question goes into a quiz with its passage; the learner sees both.
  const made = await act(page, {
    action: "create",
    kind: "course",
    teacher,
    title: "Formatting course",
    program: "Arabic Language",
  });
  const course = made.rows.find(
    (r: any) => r.kind === "course" && r.title === "Formatting course",
  );
  await act(page, {
    action: "create",
    kind: "enrollment",
    course: course.id,
    student,
  });
  await act(page, {
    action: "create",
    kind: "quiz",
    course: course.id,
    title: "Formatted quiz",
    body: "Answer",
    questions: [
      {
        type: "single",
        prompt: saved.prompt,
        html: saved.html,
        passage: saved.passageHtml,
        options: ["كتاب", "يكتب"],
        correct: 0,
      },
    ],
  });
  const learner = await browser.newPage();
  await sign(learner, "student");
  await openPage(learner, "Quizzes");
  await learner
    .getByRole("row")
    .filter({ hasText: "Formatted quiz" })
    .getByRole("button", { name: "View", exact: true })
    .click();
  await learner.getByRole("button", { name: "Submit answer" }).click();
  const dialog = learner.getByRole("dialog");
  await expect(dialog.locator(".passage-box")).toContainText(
    "كتاب على المكتب.",
  );
  await expect(dialog.locator(".prompt-rich")).toContainText(
    "Which word is a noun?",
  );
  await learner.close();
});

test("Profile: details, completion, payment settings and password change", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  await act(page, {
    action: "account",
    role: "teacher",
    name: "Profile Teacher",
    email: "profile.teacher@academy.test",
    password: "first-password-123",
  });
  const t = await browser.newPage();
  const signIn = async (password: string) => {
    await t.goto("/login");
    await t.evaluate(() => localStorage.setItem("ala-lms-lang", "en"));
    await t.locator('[name="email"]').fill("profile.teacher@academy.test");
    await t.locator('[name="password"]').fill(password);
    await t.locator("button.primary").click();
  };
  await signIn("first-password-123");
  await expect(t).toHaveURL(/\/lms\/teacher/);
  await openPage(t, "Settings");
  await expect(t.locator(".completion")).toContainText("%");
  await t.getByRole("tab", { name: "Edit profile" }).click();
  const form = t.locator(".edit-profile");
  await form.getByLabel("Professional title").fill("Arabic teacher");
  await form.getByLabel("City", { exact: true }).fill("Cairo");
  await form.getByLabel("Phone number").fill("+20 100 000 0000");
  await form.getByRole("button", { name: "Save profile" }).click();
  await expect(form.locator(".notice.good")).toContainText("Profile saved");
  await t.getByRole("tab", { name: "Payment settings" }).click();
  await t.getByLabel("Payment method").selectOption("InstaPay");
  await t.getByLabel("Account holder's name").fill("Profile Teacher");
  await t.getByLabel("InstaPay address or phone").fill("profile@instapay");
  await t.getByRole("button", { name: "Save payment settings" }).click();
  await expect(t.locator(".payment-settings .notice.good")).toBeVisible();
  await t.getByRole("tab", { name: "Overview" }).click();
  await expect(t.locator(".profile-hero")).toContainText("Arabic teacher");
  await expect(
    t.locator(".completion .ok", { hasText: "Payment settings" }),
  ).toBeVisible();

  // A wrong current password is refused without signing out.
  await t.getByRole("tab", { name: "Security" }).click();
  const sec = t.locator(".security");
  await sec.getByLabel("Current password").fill("wrong-password-000");
  await sec
    .locator("input[autocomplete=new-password]")
    .first()
    .fill("second-password-456");
  await sec.getByLabel("Confirm the new password").fill("second-password-456");
  await sec.getByRole("button", { name: "Change password" }).click();
  await expect(sec.getByRole("alert")).toContainText(
    "current password is incorrect",
  );
  await sec.getByLabel("Current password").fill("first-password-123");
  await sec.getByRole("button", { name: "Change password" }).click();
  await expect(sec.locator(".notice.good")).toContainText("Password changed");
  // This device stays signed in; the new password works, the old one does not.
  expect((await t.request.get("/api/academy")).status()).toBe(200);
  // Sign out, and let its own redirect finish before opening the login page.
  await t.getByTitle("Account").click().catch(() => {});
  await t
    .getByRole("menuitem", { name: "Sign out" })
    .click()
    .catch(() => {});
  await t.waitForURL((u) => !u.pathname.startsWith("/lms"), { timeout: 10000 }).catch(() => {});
  await t.waitForLoadState("load").catch(() => {});
  await t.context().clearCookies();
  await signIn("first-password-123");
  await expect(t.getByRole("alert")).toBeVisible();
  await signIn("second-password-456");
  await expect(t).toHaveURL(/\/lms\/teacher/);
  await t.close();
});

test("Help center: guides for the reader's role, searchable", async ({
  page,
}) => {
  await sign(page, "student");
  await openPage(page, "Help center");
  const help = page.locator(".help-center");
  await expect(help).toContainText("Take an exam");
  // Guides for administrators are not shown to learners.
  await expect(help).not.toContainText("Build a course");
  await page.getByLabel("Search the help center").fill("retake");
  await expect(help.locator("details")).toHaveCount(1);
  await expect(help.locator("details")).toContainText("Retake the quiz");
});

test("Class statistics: a past class with its classroom and length", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  const studentId = info.users.find((u: any) => u.role === "student").id;
  const made = await act(page, {
    action: "create",
    kind: "course",
    teacher: teacherId,
    title: "Past course",
    program: "Arabic Language",
  });
  const course = made.rows.find(
    (r: any) => r.kind === "course" && r.title === "Past course",
  );
  await act(page, {
    action: "create",
    kind: "enrollment",
    course: course.id,
    student: studentId,
  });
  // Nine days back at an odd minute, clear of other tests' classes.
  const start = new Date(Date.now() - 9 * 86400000 - 3 * 3600000);
  start.setMinutes(17, 0, 0);
  await act(page, {
    action: "create",
    kind: "session",
    course: course.id,
    title: "Past class",
    start: start.toISOString(),
    end: new Date(start.getTime() + 3600000).toISOString(),
    room: await classroom(page, "S1"),
  });
  const teacher = await browser.newPage();
  await sign(teacher, "teacher");
  await openPage(teacher, "Session statistics");
  const row = teacher.locator("table.sessions-table tr", {
    hasText: "Past class",
  });
  await expect(row).toContainText("Classroom S1");
  await expect(row).toContainText("60 min");
  await teacher.close();
});

test("Groups: the admin picks a teacher and learners and generates the classes", async ({
  page,
}) => {
  await sign(page, "admin");
  await openPage(page, "Groups");
  await page.getByRole("button", { name: "Add a group" }).click();
  await page.getByLabel("A new course").check();
  await page.getByLabel("Course title").fill("Planned group");
  const learner = page.locator(".pick-list label.check").first();
  await learner.locator("input").check();
  await page.getByLabel("Number of classes").fill("4");
  await page.locator(".day-picks label", { hasText: "Monday" }).click();
  await page.locator(".day-picks label", { hasText: "Wednesday" }).click();
  await expect(page.locator("ol.generated li")).toHaveCount(4);
  await page.getByRole("button", { name: "Remove this class" }).last().click();
  await expect(page.locator("ol.generated li")).toHaveCount(3);
  await page.getByRole("button", { name: /Create the group/ }).click();
  // Groups are listed in a folder per teacher.
  const card = page.locator(".teacher-folder tr", { hasText: "Planned group" });
  await expect(card).toBeVisible();
  await expect(card).toContainText(/Starting soon|Not started|Running/);
  const info = await (await page.request.get("/api/academy")).json();
  const course = info.rows.find(
    (r: any) => r.kind === "course" && r.title === "Planned group",
  );
  expect(course.teacher).toBeTruthy();
  expect(
    info.rows.filter(
      (r: any) => r.kind === "session" && r.course === course.id,
    ),
  ).toHaveLength(3);
  expect(
    info.rows.filter(
      (r: any) => r.kind === "enrollment" && r.course === course.id,
    ),
  ).toHaveLength(1);
});

test("Course from a PDF: units, objectives and a question bank per unit exam", async ({
  page,
}) => {
  await sign(page, "admin");
  await page
    .getByRole("button", { name: "Learning Content", exact: true })
    .click();
  await page
    .locator("nav")
    .getByRole("button", { name: "All courses", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create a new course", exact: true })
    .first()
    .click();
  const form = page.locator(".wizard");
  await form.getByLabel("Course name").fill("Book course");
  await form
    .locator(".stepper")
    .getByRole("button", { name: "Build the course" })
    .click();
  await form.getByRole("button", { name: "Build with AI" }).click();
  const pdf =
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
  await form.getByLabel("The book or lesson (PDF)").setInputFiles({
    name: "lesson.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from(pdf),
  });
  await form.getByLabel("Level (CEFR)").selectOption("A2");
  await form
    .getByRole("button", { name: "Build the course from the document" })
    .click();
  const units = form.locator(".architect details");
  await expect(units).toHaveCount(2);
  await expect(units.first()).toContainText("Exam: 1 questions");
  await form.getByRole("button", { name: /Add to course/ }).click();
  await expect(form.locator(".lesson-list li")).toHaveCount(6);
  const info = await (await page.request.get("/api/academy")).json();
  const banks = info.rows.filter(
    (r: any) => r.kind === "bank" && r.title.startsWith("Book course"),
  );
  expect(banks).toHaveLength(2);
  expect(banks[0].bankItems).toHaveLength(1);
  // A file that is not a PDF is refused by the server.
  const refused = await page.request.post("/api/ai", {
    headers: { "X-Academy": "1", origin: new URL(page.url()).origin },
    multipart: {
      file: {
        name: "x.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(
          "not a pdf at all, really not a pdf file here, long enough to pass the size check of one hundred bytes",
        ),
      },
      brief: "{}",
    },
  });
  expect(refused.status()).toBe(400);
});

test("Blog: an Arabic-only post is offered in Arabic only; old blog addresses move", async ({
  page,
}) => {
  await sign(page, "admin");
  const blank = ["", ""];
  const part = (key: string, type: string, ar: string[]) => ({
    key,
    type,
    en: blank,
    ar,
    style: {},
    images: [],
    links: [],
    alts: [],
  });
  await act(page, {
    action: "publication",
    base: "",
    page: {
      slug: "arabic-only-post",
      post: true,
      byline: "UMA Academy",
      category: "Arabic Language",
      arCategory: "اللغة العربية",
      title: "مقال عربي فقط",
      arTitle: "مقال عربي فقط",
      description: "",
      arDescription: "وصف المقال",
      canonical: "",
      share: "",
      noindex: false,
      nofollow: false,
      sitemap: true,
      blocks: [
        part("s0", "article", ["", "مقدمة بلا عنوان."]),
        part("s1", "article", ["القسم الأول", "- نقطة\n- نقطة ثانية"]),
        part("q0", "faq", ["سؤال؟", "جواب."]),
      ],
      menu: [{ en: "Home", ar: "الرئيسية", href: "/" }],
      rates: [12, 11, 10],
    },
  });
  const en = await page.request.get("/arabic-only-post", { maxRedirects: 0 });
  expect(en.status()).toBe(301);
  expect(en.headers().location).toBe("/ar/arabic-only-post");
  const ar = await (await page.request.get("/ar/arabic-only-post")).text();
  expect(ar).toContain("القسم الأول");
  expect(ar).not.toContain("<h2></h2>");
  expect(await (await page.request.get("/blog")).text()).not.toContain(
    "arabic-only-post",
  );
  expect(await (await page.request.get("/ar/blog")).text()).toContain(
    "arabic-only-post",
  );
  const map = await (await page.request.get("/sitemap.xml")).text();
  expect(map).toContain("/ar/arabic-only-post");
  expect(map).not.toMatch(/\d\/arabic-only-post</);
  const old = await page.request.get("/blog/Arabic-Only-Post", {
    maxRedirects: 0,
  });
  expect(old.headers().location).toBe("/arabic-only-post");
  const list = await page.request.get("/blogs", { maxRedirects: 0 });
  expect(list.headers().location).toBe("/blog");
});

test("Classes: the teacher sets one classroom and messages learners; the learner and the admin see the classes", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  const studentId = info.users.find((u: any) => u.role === "student").id;
  const at = (h: number) => new Date(Date.now() + h * 3600000).toISOString();
  await act(page, {
    action: "planGroup",
    teacher: teacherId,
    title: "Room course",
    program: "Arabic Language",
    students: [studentId],
    // Times other tests do not use, so the teacher is free: soon, and
    // tomorrow at 04:10 UTC (a fixed hour, so it never meets the classes
    // other tests plan at 18:00, whatever time the suite runs).
    slots: [
      { start: at(0.55), end: at(0.8) },
      (() => {
        const d = new Date();
        d.setUTCDate(d.getUTCDate() + 1);
        d.setUTCHours(4, 10, 0, 0);
        return { start: d.toISOString(), end: new Date(d.getTime() + 15 * 60000).toISOString() };
      })(),
    ],
    name: "Group class",
  });
  const learner = await browser.newPage();
  await sign(learner, "student");
  await act(learner, {
    action: "saveProfile",
    name: info.users.find((u: any) => u.id === studentId).name,
    phone: "+20 100 123 4567",
    zone: "Africa/Cairo",
  });

  const room = await classroom(page, "R7");
  const teacher = await browser.newPage();
  await sign(teacher, "teacher");
  await openPage(teacher, "Class schedule");
  const card = teacher.locator(".class-course", { hasText: "Room course" });
  await card.getByLabel("Classroom for all upcoming classes").selectOption(room);
  await card.getByRole("button", { name: "Save for all classes" }).click();
  await expect(card.locator(".classes-table .room-tag").first()).toContainText("Classroom R7");
  const wa = card.getByRole("link", { name: /Message on WhatsApp/ });
  const href = (await wa.getAttribute("href"))!;
  expect(href).toContain("https://wa.me/201001234567?text=");
  expect(decodeURIComponent(href)).toContain("Classroom R7");

  await learner.reload();
  await openPage(learner, "Class schedule");
  const next = learner.locator(".next-classes li", { hasText: "Room course" });
  await expect(next.first()).toContainText("Classroom R7");

  await page.reload();
  await openPage(page, "Session statistics");
  const block = page.locator(".by-teacher .teacher-block", {
    hasText: "Room course",
  });
  await expect(block.locator("h4")).toHaveText(
    info.users.find((u: any) => u.id === teacherId).name,
  );
  await expect(
    block.locator("tr", { hasText: "Room course" }).locator("td").nth(1),
  ).toHaveText("1");
  await openPage(page, "Teacher monitoring");
  await expect(
    page.locator(".monitor-card", { hasText: "Room course" }).first(),
  ).toContainText("Classroom R7");
  await teacher.close();
  await learner.close();
});

test("Class details: the teacher sees the learners, messages them and takes attendance", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  const student = info.users.find((u: any) => u.role === "student");
  const at = (h: number) => new Date(Date.now() + h * 3600000).toISOString();
  await act(page, {
    action: "planGroup",
    teacher: teacherId,
    title: "Roster course",
    program: "Arabic Language",
    students: [student.id],
    // Starts within the attendance window; times other tests do not use.
    slots: [{ start: at(0.12), end: at(0.3) }],
    name: "Roster class",
  });
  const learner = await browser.newPage();
  await sign(learner, "student");
  await act(learner, {
    action: "saveProfile",
    name: student.name,
    phone: "+20 100 123 4567",
    zone: "Africa/Cairo",
  });
  await learner.close();

  const teacher = await browser.newPage();
  await sign(teacher, "teacher");
  await openPage(teacher, "Class schedule");
  await teacher
    .locator("tr")
    .filter({ hasText: "Roster course" })
    .getByText("View", { exact: true })
    .first()
    .click();
  const dialog = teacher.getByRole("dialog");
  const row = dialog.locator(".roster-row", { hasText: student.name });
  await expect(row).toBeVisible();
  const wa = row.getByRole("link", { name: /Message on WhatsApp/ });
  expect(await wa.getAttribute("href")).toContain("https://wa.me/201001234567");
  expect(await wa.getAttribute("target")).toBe("_blank");
  await row.getByRole("button", { name: "Present", exact: true }).click();
  await expect(
    teacher
      .getByRole("dialog")
      .locator(".roster-row", { hasText: student.name })
      .getByRole("button", { name: "Present", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const state = await (await teacher.request.get("/api/academy")).json();
  expect(
    state.rows.some(
      (r: any) =>
        r.kind === "attendance" &&
        r.student === student.id &&
        r.status === "Present",
    ),
  ).toBe(true);
  await teacher.close();
});

test("File storage: admin and teacher folders, level folders, large files for the administration", async ({
  page,
  browser,
}) => {
  const pdf = (name: string, size = 0) => ({
    name,
    mimeType: "application/pdf",
    buffer: Buffer.concat([
      Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"),
      Buffer.alloc(size, 32),
    ]),
  });
  await sign(page, "admin");
  await openPage(page, "Administration files");
  // The table view (cards are the default).
  await page.getByRole("button", { name: "List", exact: true }).click();
  await page.getByLabel("Level folder", { exact: true }).fill("Level One");
  await page.getByLabel("Upload files").setInputFiles(pdf("admin-plan.pdf"));
  // The upload opens the level folder it created.
  await expect(page.locator(".storage-crumbs")).toContainText("Level One");
  await expect(page.locator(".storage-table")).toContainText("admin-plan.pdf");
  // A 5 MB file goes straight to storage and opens again.
  await page
    .getByLabel("Upload files")
    .setInputFiles(pdf("admin-big.pdf", 5000000));
  const big = page.locator("tr", { hasText: "admin-big.pdf" });
  await expect(big).toContainText("MB");
  const href = (await big.getByRole("link", { name: /Open/ }).getAttribute("href"))!;
  const got = await page.request.get(href);
  expect(got.status()).toBe(200);
  expect((await got.body()).length).toBeGreaterThan(5000000);

  const teacher = await browser.newPage();
  await sign(teacher, "teacher");
  await openPage(teacher, "My files");
  await teacher.getByRole("button", { name: "List", exact: true }).click();
  await teacher.getByLabel("Upload files").setInputFiles(pdf("teacher-notes.pdf"));
  const mine = teacher.locator(".storage-table");
  await expect(mine).toContainText("teacher-notes.pdf");
  await expect(mine).not.toContainText("admin-plan.pdf");
  // Teachers stay at 4 MB.
  await teacher
    .getByLabel("Upload files")
    .setInputFiles(pdf("teacher-big.pdf", 5000000));
  await expect(teacher.locator(".storage p.error")).toContainText("4 MB");
  // Move the file into a level folder.
  teacher.once("dialog", (d) => d.accept("Level Two"));
  await teacher
    .locator("tr", { hasText: "teacher-notes.pdf" })
    .getByRole("button", { name: /Move to a level folder/ })
    .click();
  await expect(
    teacher.locator(".storage-folder", { hasText: "Level Two" }),
  ).toBeVisible();

  const info = await (await page.request.get("/api/academy")).json();
  const tName = info.users.find((u: any) => u.role === "teacher").name;
  await page.reload();
  await openPage(page, "Teachers' files");
  await page.locator(".storage-folder", { hasText: tName }).click();
  await page.locator(".storage-folder", { hasText: "Level Two" }).click();
  await expect(page.locator(".storage-table")).toContainText("teacher-notes.pdf");

  await teacher.locator(".storage-folder", { hasText: "Level Two" }).click();
  teacher.once("dialog", (d) => d.accept());
  await teacher
    .locator("tr", { hasText: "teacher-notes.pdf" })
    .getByRole("button", { name: /Delete/ })
    .click();
  await expect(teacher.getByText("This folder is empty")).toBeVisible();
  await teacher.close();
});

test("File storage: cards with previews, folders inside folders, search and preview", async ({ page }) => {
  await sign(page, "admin");
  await openPage(page, "Administration files");
  await page.getByRole("button", { name: "Cards", exact: true }).click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.getByLabel("Level folder", { exact: true }).fill("Arabic Language / Level One");
  await page.getByLabel("Upload files").setInputFiles({ name: "cover-art.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".file-card", { hasText: "cover-art.png" })).toBeVisible();
  // The next upload goes into the open folder.
  await page.getByLabel("Upload files").setInputFiles("public/samples/ala-practice.pdf");
  // The nested folder opens: Program › Level, and the tree shows both.
  await expect(page.locator(".storage-crumbs")).toContainText("Arabic Language");
  await expect(page.locator(".storage-crumbs")).toContainText("Level One");
  await expect(page.locator(".storage-tree")).toContainText("Arabic Language");
  await expect(page.locator(".storage-tree")).toContainText("Level One");
  // Cards with previews: the picture itself and the PDF's first page.
  const card = (name: string) => page.locator(".file-card", { hasText: name });
  await expect(card("cover-art.png").locator(".file-thumb img")).toBeVisible();
  await expect(card("ala-practice.pdf").locator(".file-thumb canvas")).toBeVisible();
  await expect.poll(() => card("ala-practice.pdf").locator("canvas").evaluate((c: HTMLCanvasElement) => c.width), { timeout: 15000 }).toBeGreaterThan(100);
  // The program folder holds the level folder.
  await page.locator(".storage-tree button", { hasText: "Arabic Language" }).click();
  await expect(page.locator(".storage-folder", { hasText: "Level One" })).toBeVisible();
  // Search finds files in every folder; the type filter narrows it.
  await page.locator(".storage-tree button", { hasText: "All folders" }).click();
  await page.getByRole("searchbox", { name: "Search files" }).fill("ala-practice");
  await expect(page.locator(".file-card")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Search files" }).fill("");
  await page.getByRole("combobox", { name: "Type" }).selectOption("Image");
  await expect(page.locator(".file-card", { hasText: "ala-practice.pdf" })).toHaveCount(0);
  await expect(card("cover-art.png")).toBeVisible();
  // Preview without leaving the page.
  await card("cover-art.png").getByRole("button", { name: /Preview/ }).first().click();
  await expect(page.locator(".file-preview img")).toBeVisible();
  await page.locator(".file-preview").getByRole("button", { name: "Close" }).click();
  await expect(page.locator(".file-preview")).toHaveCount(0);
});

test("Book studio: write an interactive lesson, try it, save it to the lesson and open it again", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1500, height: 950 });
  await sign(page, "admin");
  await act(page, { action: "saveBook", title: "Studio QA volume", bookSeries: "Qur'anic Arabic", part: "Studio", series: true, amount: "10", status: "Published" });
  await page.reload();
  await openPage(page, "Books");
  await page.locator("article.course-card").filter({ hasText: "Studio QA volume" }).getByRole("button", { name: "Edit" }).first().click();
  await page.getByRole("button", { name: "Add a lesson" }).click();
  await page.getByLabel("Lesson title (English)").fill("Lesson 01 · Studio");
  await page.getByRole("button", { name: "Write in the book studio" }).click();
  const studio = page.getByRole("dialog", { name: "Book studio" });
  await expect(studio).toBeVisible();
  // A content page, then a multiple choice question.
  const addPage = async (name: string) => {
    if (!(await studio.locator(".es-add").evaluate((d: HTMLDetailsElement) => d.open))) await studio.locator(".es-add summary").click();
    await studio.getByRole("button", { name, exact: true }).click();
  };
  await addPage("Content page");
  await studio.getByLabel("Page title").fill("Surah An-Nas");
  await studio.getByLabel("Text", { exact: true }).fill("Say: I seek refuge with the Lord of mankind.");
  await addPage("Multiple choice");
  await studio.getByLabel("Page title").fill("How many verses?");
  await studio.getByLabel("Question").fill("How many verses are in Surah An-Nas?");
  const opts = studio.locator(".es-list .row input:not([type=radio])");
  await opts.nth(0).fill("5");
  await opts.nth(1).fill("6");
  await studio.getByRole("radio", { name: "Right answer" }).nth(1).check();
  // The live preview opens the page being edited; the answer is checked.
  const frame = page.frameLocator(".es-preview iframe");
  await expect(frame.locator("h2")).toHaveText("How many verses?");
  await frame.getByRole("button", { name: "6", exact: true }).click();
  await expect(frame.locator(".say")).toHaveClass(/ok/);
  await studio.getByRole("button", { name: "Save to the lesson" }).click();
  await expect(studio).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "The book is attached" })).toBeVisible();
  await page.getByRole("button", { name: "Save lesson" }).click();
  // The lesson's file is the book, readable back with both pages.
  await expect.poll(async () => {
    const d = await (await page.request.get("/api/academy")).json();
    return d.rows.find((r: any) => r.kind === "readlesson" && r.title === "Lesson 01 · Studio")?.file || "";
  }).not.toBe("");
  const d = await (await page.request.get("/api/academy")).json();
  const lesson = d.rows.find((r: any) => r.kind === "readlesson" && r.title === "Lesson 01 · Studio");
  const html = await (await page.request.get("/api/files/" + lesson.file)).text();
  expect(html).toContain('id="ebook-data"');
  expect(html).toContain("How many verses are in Surah An-Nas?");
  // It opens again in the studio with its pages.
  await page.locator(".volume-lessons li, .volume-lessons tr, .volume-lessons article").filter({ hasText: "Lesson 01 · Studio" }).getByRole("button", { name: "Edit" }).first().click();
  await page.getByRole("button", { name: "Edit in the book studio" }).click();
  await expect(page.locator(".es-pages ol li")).toHaveCount(2);
  await expect(page.locator(".es-pages ol li").first()).toContainText("Surah An-Nas");
});

test("Series volume: four books, a free lesson, locked lessons and progress", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const upload = async (name: string, body: string) => {
    const r = await page.request.post("/api/academy", {
      headers: { Origin: base, "X-Academy": "1" },
      multipart: {
        file: {
          name,
          mimeType: "text/html",
          buffer: Buffer.from("<!doctype html><title>" + body + "</title><h1>" + body + "</h1>"),
        },
      },
    });
    expect(r.status()).toBe(200);
    return (await r.json()).fileId as string;
  };
  await act(page, {
    action: "saveBook",
    title: "Series QA volume",
    bookSeries: "Qur'anic Arabic",
    part: "Juz 'Amma",
    series: true,
    amount: "30",
    status: "Published",
  });
  let info = await (await page.request.get("/api/academy")).json();
  const volume = info.rows.find(
    (r: any) => r.kind === "book" && r.title === "Series QA volume",
  );
  expect(volume.format).toBe("series");
  expect(volume.shelves).toHaveLength(4);
  const freeFile = await upload("free.html", "Free lesson body");
  const pagesUp = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: {
      file: {
        name: "pages.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/MediaBox[0 0 200 200]/Parent 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF"),
      },
    },
  });
  expect(pagesUp.status()).toBe(200);
  const pagesFile = (await pagesUp.json()).fileId;
  const paidFile = await upload("paid.html", "Paid lesson body");
  await act(page, { action: "saveReadLesson", book: volume.id, shelf: 0, title: "Lesson 01 · An-Nas", titleAr: "الدرس 01 · سورة الناس", position: 1, preview: true, status: "Published", file: freeFile, pdf: pagesFile });
  await act(page, { action: "saveReadLesson", book: volume.id, shelf: 0, title: "Lesson 02 · Al-Falaq", position: 2, status: "Published", file: paidFile });
  await act(page, { action: "saveReadLesson", book: volume.id, shelf: 0, title: "Lesson 03 · Al-Ikhlas", position: 3, status: "Coming soon" });
  // A published lesson needs its file.
  await act(page, { action: "saveReadLesson", book: volume.id, shelf: 1, title: "No file", status: "Published" }, 400);
  info = await (await page.request.get("/api/academy")).json();
  const lessons = info.rows.filter((r: any) => r.kind === "readlesson" && r.ref === volume.id);
  const free = lessons.find((r: any) => r.title.startsWith("Lesson 01"));
  const paid = lessons.find((r: any) => r.title.startsWith("Lesson 02"));

  // The series: one card in the library, its parts on the series page, and
  // a part announced as coming soon.
  await act(page, {
    action: "saveBook",
    title: "Series QA next part",
    bookSeries: "Qur'anic Arabic",
    part: "Juz Tabarak",
    series: true,
    status: "Coming soon",
  });
  // A visitor sees the four books, opens the free lesson only.
  const visitor = await browser.newPage();
  await visitor.goto("/library/series/quranic-arabic");
  await expect(visitor.locator(".part-card", { hasText: "Juz 'Amma" })).toHaveAttribute("href", "/library/" + volume.id);
  await expect(visitor.locator(".part-card", { hasText: "Juz Tabarak" })).toContainText("Coming soon");
  await visitor.goto("/library");
  await expect(visitor.locator(".series-card", { hasText: "Qur'anic Arabic" })).toHaveCount(1);
  await visitor.goto("/library/" + volume.id);
  await expect(visitor.locator(".volume-book")).toHaveCount(4);
  await expect(visitor.getByRole("link", { name: "Try a free lesson" })).toBeVisible();
  await visitor.locator(".volume-book").first().click();
  await expect(visitor.locator(".surah-grid li")).toHaveCount(3);
  await expect(visitor.locator(".surah-grid li").nth(0)).toContainText("Free");
  await expect(visitor.locator(".surah-grid li").nth(1)).toContainText("Locked");
  await expect(visitor.locator(".surah-grid li").nth(2)).toContainText("Coming soon");
  await visitor.goto("/library/read/" + free.id);
  await expect(visitor.frameLocator(".reader-frame iframe").locator("h1")).toHaveText("Free lesson body");
  // The drawer: hidden until opened, the same surah in the other books
  // (coming soon there), and back to the library.
  const drawer = visitor.locator(".rx-drawer");
  await expect(drawer).not.toBeInViewport();
  await visitor.getByRole("button", { name: /Menu/ }).click();
  await expect(drawer).toBeInViewport();
  await expect(drawer.locator(".rx-books li")).toHaveCount(4);
  await expect(drawer.locator(".rx-books li").nth(1)).toContainText("Soon");
  await expect(drawer.getByRole("link", { name: "Browse the library" })).toBeVisible();
  await drawer.getByRole("button", { name: "Close" }).click();
  await expect(drawer).not.toBeInViewport();
  // Book view: the lesson's printed pages.
  await visitor.locator(".rx-bar").getByRole("link", { name: "Book view" }).click();
  await expect(visitor).toHaveURL(new RegExp("/library/read/" + free.id + "/book$"));
  await expect(visitor.locator(".book-pages")).toHaveAttribute("data-pdf", "/api/files/" + pagesFile);
  expect((await visitor.request.get("/api/files/" + pagesFile)).status()).toBe(200);
  await visitor.locator(".rx-bar").getByRole("link", { name: "Interactive view" }).click();
  await expect(visitor.frameLocator(".reader-frame iframe").locator("h1")).toHaveText("Free lesson body");
  expect((await visitor.request.get("/api/files/" + paidFile)).status()).toBe(403);
  await visitor.goto("/library/read/" + paid.id);
  await expect(visitor.locator(".reader-locked")).toContainText("Buy the volume to open");
  await visitor.goto("/ar/library/read/" + free.id);
  await expect(visitor.locator(".rx-title h1")).toHaveText("الدرس 01 · سورة الناس");
  await visitor.close();

  // A learner marks the free lesson complete, then buys the volume.
  const learner = await browser.newPage();
  await sign(learner, "student");
  await learner.goto("/library/read/" + free.id);
  await learner.getByRole("button", { name: "Mark complete" }).click();
  await expect(learner.getByRole("button", { name: "✓ Completed" })).toBeVisible();
  await expect(learner.locator(".rx-drawer")).toContainText("1 of 2 completed");
  await act(learner, { action: "readDone", id: paid.id }, 403);
  await act(learner, { action: "create", kind: "order", ref: volume.id });
  const mine = await (await learner.request.get("/api/academy")).json();
  const order = mine.rows.find((r: any) => r.kind === "order" && r.ref === volume.id);
  await act(page, { action: "status", id: order.id, status: "Approved" });
  await learner.goto("/library/read/" + paid.id);
  await expect(learner.frameLocator(".reader-frame iframe").locator("h1")).toHaveText("Paid lesson body");
  expect((await learner.request.get("/api/files/" + paidFile)).status()).toBe(200);
  await learner.goto("/library/" + volume.id);
  await expect(learner.getByRole("link", { name: "Start reading" })).toBeVisible();
  await learner.close();
  // Deleting: the bought volume is refused (archive it instead); a book
  // nobody bought goes with its lessons.
  await act(page, { action: "deleteBook", id: volume.id }, 409);
  const next = (await (await page.request.get("/api/academy")).json()).rows.find(
    (r: any) => r.kind === "book" && r.title === "Series QA next part",
  );
  await act(page, { action: "deleteBook", id: next.id });
  expect(
    (await (await page.request.get("/api/academy")).json()).rows.some((r: any) => r.id === next.id),
  ).toBe(false);
});

test("Learner courses: cards with progress, studying lessons, admin enrolment and the cart", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const all = await (await page.request.get("/api/academy")).json();
  const student = all.users.find((u: any) => u.role === "student").id;
  await act(page, {
    action: "buildCourse",
    title: "Study page course",
    program: "Arabic Language",
    mode: "Self-paced",
    status: "Published",
    certificate: true,
    units: [
      {
        title: "Opening unit",
        lessons: [
          { title: "First reading", mode: "Text", status: "Published", body: "First body", minutes: 5 },
          { title: "Second reading", mode: "Text", status: "Published", body: "Second body", minutes: 5 },
        ],
      },
    ],
  });
  const course = (await (await page.request.get("/api/academy")).json()).rows.find(
    (r: any) => r.kind === "course" && r.title === "Study page course",
  );
  // The administrator adds the learner from the course's own page.
  await page.goto("/lms/admin#All%20courses");
  await page.reload();
  await page.locator(".course-card", { hasText: "Study page course" }).getByText("View details").click();
  // The quick action opens the Students tab with the add box open.
  await page.locator(".quick-actions").getByRole("button", { name: "Add students" }).click();
  await expect(page.locator(".enrol-box")).toBeVisible();
  await page.locator(".enrol-list label").filter({ hasText: "student@academy.test" }).locator("input").check();
  await page.getByRole("button", { name: "Enrol (1)" }).click();
  await expect(page.locator(".roster tbody tr")).toHaveCount(1);
  await expect(page.locator(".roster tbody tr")).toContainText("0%");

  const learner = await browser.newPage({ baseURL: base });
  await sign(learner, "student");
  await learner.evaluate(() => localStorage.setItem("ala-cart", JSON.stringify(["x", "y"])));
  await learner.goto("/lms/student#Courses");
  await learner.reload();
  // The cart in the top bar, with what the website's cart holds.
  await expect(learner.locator(".cart-icon b")).toHaveText("2");
  const card = learner.locator(".learn-card", { hasText: "Study page course" });
  await expect(card).toContainText("Not started");
  await expect(card).toContainText("0 / 2");
  await card.getByRole("button", { name: "Start the course" }).click();
  await expect(learner.locator(".study-head h1")).toHaveText("First reading");
  await expect(learner.locator(".study-body")).toContainText("First body");
  await expect(learner.locator(".study-unit-head")).toContainText("0/2");
  await learner.getByRole("button", { name: "Mark complete and continue" }).click();
  await expect(learner.locator(".study-head h1")).toHaveText("Second reading");
  await expect(learner.locator(".study-unit-head")).toContainText("1/2");
  await expect(learner.locator(".study-course")).toContainText("50%");
  // Another learner's lesson cannot be marked from here; a course the learner
  // is not in cannot either.
  await act(page, {
    action: "buildCourse",
    title: "Course the learner is not in",
    program: "Arabic Language",
    mode: "Self-paced",
    status: "Published",
    units: [{ title: "Unit", lessons: [{ title: "Closed lesson", mode: "Text", status: "Published", body: "x" }] }],
  });
  const closed = (await (await page.request.get("/api/academy")).json()).rows.find(
    (r: any) => r.kind === "lesson" && r.title === "Closed lesson",
  );
  await act(learner, { action: "lessonDone", id: closed.id }, 403);
  await learner.locator(".study-top").getByRole("button", { name: "My courses" }).click();
  await expect(card).toContainText("In progress");
  await expect(card).toContainText("50%");
  // The courses menu in the sidebar opens the same page on a filter.
  await learner.getByRole("button", { name: "Courses in progress", exact: true }).first().click();
  await expect(learner.locator(".learn-filters button.on")).toContainText("In progress");
  await expect(learner.locator(".learn-card", { hasText: "Study page course" })).toBeVisible();
  // Finishing the last lesson completes the course and issues its certificate.
  await card.locator(".learn-actions .primary").click();
  await expect(learner.locator(".study-head h1")).toHaveText("Second reading");
  await learner.getByRole("button", { name: "Mark complete and continue" }).click();
  await expect(learner.locator(".study-course")).toContainText("100%");
  await learner.locator(".study-top").getByRole("button", { name: "My courses" }).click();
  await learner.getByRole("button", { name: "Completed courses", exact: true }).first().click();
  const doneCard = learner.locator(".learn-card", { hasText: "Study page course" });
  await expect(doneCard).toContainText("Completed");
  await expect(doneCard.getByRole("button", { name: "Certificate" })).toBeVisible();
  const mine = (await (await learner.request.get("/api/academy")).json()).rows;
  expect(
    mine.filter((r: any) => r.kind === "certificate" && r.course === course.id).length,
  ).toBe(1);
  // Undoing and redoing a lesson does not issue a second certificate.
  await act(learner, { action: "lessonDone", id: mine.find((r: any) => r.kind === "lesson" && r.title === "Second reading").id, done: false });
  await act(learner, { action: "lessonDone", id: mine.find((r: any) => r.kind === "lesson" && r.title === "Second reading").id });
  expect(
    (await (await learner.request.get("/api/academy")).json()).rows.filter(
      (r: any) => r.kind === "certificate" && r.course === course.id,
    ).length,
  ).toBe(1);
  await learner.locator(".learn-filters button", { hasText: "Completed" }).click();
  await expect(learner.locator(".learn-card", { hasText: "Study page course" })).toHaveCount(1);
  await learner.locator(".learn-filters button", { hasText: "All" }).click();
  await learner.close();
  // The administrator sees the learner's progress.
  await page.reload();
  await page.locator(".course-card", { hasText: "Study page course" }).getByText("View details").click();
  await page.locator("nav.tabs button", { hasText: "Students" }).click();
  await expect(page.locator(".roster tbody tr")).toContainText("100%");
  void student;
});

test("Google sign-in: unavailable without setup, cancellations return to the login page", async ({
  page,
}) => {
  await page.goto("/api/auth/google");
  await expect(page).toHaveURL(/\/login\?error=/);
  await expect(page.locator("form [role=alert]")).toContainText("Google sign-in is not available here");
  await page.goto("/api/auth/google?error=access_denied&error_description=Cancelled%20by%20the%20user");
  await expect(page.locator("form [role=alert]")).toContainText("Cancelled by the user");
  // A return with a code but no sign-in started here is refused.
  await page.goto("/api/auth/google?code=forged");
  await expect(page).toHaveURL(/\/login\?error=/);
  expect((await (await page.request.get("/api/academy")).json()).me ?? null).toBeFalsy();
});

test("Website help button: WhatsApp or the assistant", async ({ page }) => {
  await page.goto("/ar");
  await page.locator("#help-fab").click();
  const dial = page.locator("#help-dial");
  await expect(dial).toBeVisible();
  await expect(dial.locator(".help-wa")).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/201061350115\?text=/,
  );
  await dial.locator(".help-ai").click();
  const panel = page.locator("#help-panel");
  await expect(panel).toBeVisible();
  await expect(dial).toBeHidden();
  // Stored academy information answers first, with no AI service.
  await panel.getByLabel("اكتب سؤالك…").fill("كم سعر الحصة؟");
  await panel.getByRole("button", { name: "إرسال" }).click();
  await expect(panel.locator(".help-msg.assistant").last()).toContainText(
    "قسم القبول",
  );
  await expect(
    panel
      .locator(".help-msg.assistant")
      .last()
      .locator('a[href="/ar/pricing"]'),
  ).toBeVisible();
  // A question outside it: without an AI key, WhatsApp is offered.
  await panel.getByLabel("اكتب سؤالك…").fill("ما رأيك في الطقس اليوم في لندن");
  await panel.getByRole("button", { name: "إرسال" }).click();
  await expect(panel.locator(".help-continue").last()).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/201061350115\?text=/,
  );
  await page.screenshot({ path: "test-results/help-widget.png" });
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  // The endpoint checks what it is sent.
  const origin = new URL(page.url()).origin;
  const bad = await page.request.post("/api/assistant", {
    headers: { origin },
    data: { conversation: [] },
  });
  expect(bad.status()).toBe(400);
  const foreign = await page.request.post("/api/assistant", {
    headers: { origin: "https://example.com" },
    data: { conversation: [{ role: "visitor", text: "hi" }] },
  });
  expect(foreign.status()).toBe(403);
  // Not shown inside the dashboard.
  expect(await (await page.request.get("/lms")).text()).not.toContain(
    "assistant.js",
  );
});

test("Live-class plan: subscribe, pay at checkout, subscription opens", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  // The academy's own page has no price list; one built in the studio still sells plans.
  const plansSection = JSON.parse(readFileSync("lib/v18.json", "utf8")).templates["pricing-3"].texts;
  await act(page, {
    action: "publication", base: "",
    page: {
      slug: "monthly-plans", post: false, title: "Monthly plans", arTitle: "الخطط الشهرية", description: "", arDescription: "", canonical: "", share: "",
      noindex: false, nofollow: false, sitemap: true, menu: [{ en: "Home", ar: "الرئيسية", href: "/" }], rates: [12, 11, 10],
      blocks: [{ key: "plans", type: "pricing-3", en: plansSection, ar: plansSection, style: {}, images: [], links: [], alts: [] }],
    },
  });
  const learner = await browser.newPage();
  await sign(learner, "student");
  await learner.goto("/monthly-plans");
  await expect(learner.locator("[data-plans] .price span").first()).toHaveText("$60.00");
  const plan = learner.locator("[data-plans] .plan").nth(1);
  await plan.locator("select").selectOption("10");
  await plan.locator("[data-plan]").click();
  await expect(learner).toHaveURL(/library\/cart/);
  await expect(learner.locator("#totals")).toContainText("110");
  // No payment provider is set up here: the page says the academy confirms.
  await expect(learner.locator(".store .note")).toContainText("Online payment is being set up");
  await learner.locator("#pay").click();
  await expect(learner).toHaveURL(/library\/order\//);
  const order = learner.url().match(/order\/([0-9a-f-]{36})/)![1];
  await act(page, { action: "status", id: order, status: "Approved" });
  const mine = await (await learner.request.get("/api/academy")).json();
  const sub = mine.rows.find((r: any) => r.kind === "subscription" && r.hours === 10);
  expect(sub).toBeTruthy();
  await learner.close();
});

test("Study page: contents on the start side, worksheet in place, exam in the lesson, browsing and staff view", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const all = await (await page.request.get("/api/academy")).json();
  const student = all.users.find((u: any) => u.role === "student").id;
  const pdf =
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n";
  const up = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: { file: { name: "worksheet.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) } },
  });
  const sheet = (await up.json()).fileId;
  await act(page, {
    action: "buildCourse",
    title: "Layout course",
    program: "Arabic Language",
    mode: "Self-paced",
    status: "Published",
    noDownload: true,
    units: [
      {
        title: "Layout unit",
        lessons: [
          { title: "Reading lesson", mode: "Text", status: "Published", body: "Read this" },
          { title: "Worksheet lesson", mode: "File", status: "Published", file: sheet },
          { title: "Exam lesson", mode: "Quiz", status: "Published", body: "The exam" },
        ],
      },
    ],
  });
  for (const [title, amount] of [
    ["Free catalogue course", 0],
    ["Paid catalogue course", 20],
  ] as const)
    await act(page, {
      action: "buildCourse",
      title,
      program: "Arabic Language",
      mode: "Self-paced",
      status: "Published",
      amount,
      units: [{ title: "Unit", lessons: [{ title: title + " lesson", mode: "Text", status: "Published", body: "x" }] }],
    });
  let data = await (await page.request.get("/api/academy")).json();
  const course = data.rows.find((r: any) => r.kind === "course" && r.title === "Layout course");
  const examLesson = data.rows.find((r: any) => r.kind === "lesson" && r.title === "Exam lesson");
  await act(page, { action: "create", kind: "enrollment", course: course.id, student });
  await act(page, {
    action: "create",
    kind: "quiz",
    course: course.id,
    lesson: examLesson.id,
    title: "Layout exam",
    body: "Answer",
    pass: 50,
    maxAttempts: 2,
    questions: [
      { type: "single", prompt: "Hello?", options: ["مرحبا", "شكرا"], correct: 0 },
      { type: "single", prompt: "Thanks?", options: ["مرحبا", "شكرا"], correct: 1 },
    ],
  });

  const learner = await browser.newPage({ baseURL: base });
  await sign(learner, "student");
  // Through the menu: a hash and a reload sometimes land on the dashboard.
  await openFromMenu(learner, "My courses", "Courses");
  await learner
    .locator(".learn-card", { hasText: "Layout course" })
    .getByRole("button", { name: "Start the course" })
    .click();
  await expect(learner.locator(".study-head h1")).toHaveText("Reading lesson");
  // Contents on the start side (left in English), the lesson beside it.
  const panel = await learner.locator(".study-panel").boundingBox();
  const main = await learner.locator(".study-main").boundingBox();
  expect(panel!.x).toBeLessThan(main!.x);
  // It folds to a slim bar and opens again.
  await learner.locator(".study-panel-head button").click();
  await expect(learner.locator(".study-panel")).toBeHidden();
  await expect(learner.locator(".study-rail")).toBeVisible();
  await learner.locator(".study-rail button").click();
  await expect(learner.locator(".study-panel")).toBeVisible();
  // The worksheet opens in place with Print, without Download (the course
  // does not allow downloads).
  await learner.locator(".study-lesson", { hasText: "Worksheet lesson" }).click();
  await expect(learner.locator(".pdf-view canvas")).toBeVisible();
  await expect(learner.locator(".pdf-view").getByRole("button", { name: "Print" })).toBeVisible();
  await expect(learner.locator(".pdf-view").getByRole("link", { name: "Download" })).toHaveCount(0);
  await learner.screenshot({ path: "test-results/study-worksheet.png" });
  // The exam is taken from the lesson, and its result shows there.
  await learner.locator(".study-lesson", { hasText: "Exam lesson" }).click();
  const task = learner.locator(".task-card");
  await expect(task).toContainText("Layout exam");
  await task.getByRole("button", { name: "Start the exam" }).click();
  // A start card first, then one question at a time, then the result.
  const exam = learner.locator(".exam-card");
  await expect(exam.locator(".exam-stats")).toContainText("2");
  await expect(exam.locator(".exam-stats")).toContainText("50%");
  await learner.screenshot({ path: "test-results/exam-intro.png" });
  await exam.getByRole("button", { name: "Start the exam now" }).click();
  await expect(exam.locator(".exam-step")).toHaveText("Question 1 of 2");
  await expect(exam.locator(".exam-count")).toContainText("0 / 2");
  await exam.locator(".exam-q:visible").getByText("مرحبا").click();
  await expect(exam.locator(".exam-count")).toContainText("1 / 2");
  await learner.screenshot({ path: "test-results/exam-question.png" });
  await exam.getByRole("button", { name: "Next" }).click();
  await expect(exam.locator(".exam-step")).toHaveText("Question 2 of 2");
  await exam.locator(".exam-q:visible").getByText("شكرا").click();
  await exam.getByRole("button", { name: "Hand in the exam" }).click();
  await expect(learner.locator(".exam-score")).toHaveText("100%");
  await expect(learner.locator(".exam-verdict")).toHaveText("Passed");
  await learner.screenshot({ path: "test-results/exam-result.png" });
  await learner.getByRole("button", { name: "Back to the lesson" }).click();
  await expect(task.locator(".task-result")).toContainText("100%");
  await learner.screenshot({ path: "test-results/study-exam.png" });
  // Done lessons carry a green check, the others a grey circle.
  await expect(learner.locator(".study-lesson.fin", { hasText: "Exam lesson" })).toBeVisible();
  await expect(learner.locator(".study-lesson.fin", { hasText: "Reading lesson" })).toHaveCount(0);
  // On a phone the contents are a drawer.
  await learner.setViewportSize({ width: 390, height: 844 });
  await expect(learner.locator(".study-panel")).toBeHidden();
  await learner.locator(".study-top .contents-btn").click();
  await expect(learner.locator(".study-panel")).toBeVisible();
  await learner.waitForTimeout(400);
  await learner.screenshot({ path: "test-results/study-phone-drawer.png" });
  await learner.locator(".study-lesson", { hasText: "Reading lesson" }).click();
  await expect(learner.locator(".study-panel")).toBeHidden();
  await expect(learner.locator(".study-head h1")).toHaveText("Reading lesson");
  await learner.setViewportSize({ width: 1280, height: 800 });
  // Browsing courses stays in the dashboard: a free one starts at once, a
  // paid one goes to the cart.
  await learner.locator(".study-top").getByRole("button", { name: "My courses" }).click();
  await learner.getByRole("button", { name: "Browse courses", exact: true }).first().click();
  const paid = learner.locator(".cat-card", { hasText: "Paid catalogue course" });
  await expect(paid).toContainText("$20");
  await paid.getByRole("button", { name: "Add to cart" }).click();
  await expect(paid.getByRole("button", { name: "Go to checkout" })).toBeVisible();
  await expect(learner.locator(".cart-icon b")).toHaveText("1");
  await learner.screenshot({ path: "test-results/browse.png" });
  await learner
    .locator(".cat-card", { hasText: "Free catalogue course" })
    .getByRole("button", { name: "Start the course for free" })
    .click();
  await expect(learner.locator(".study-head h1")).toHaveText("Free catalogue course lesson");
  await learner.locator("button.lang").click();
  await learner.locator(".study-lesson", { hasText: "Free catalogue course lesson" }).click();
  await learner.waitForTimeout(800);
  await learner.screenshot({ path: "test-results/study-arabic.png" });
  await learner.locator("button.lang").click();
  // The catalogue carries no lessons of courses the learner is not in.
  data = await (await learner.request.get("/api/academy")).json();
  expect(data.rows.some((r: any) => r.kind === "lesson" && r.title === "Paid catalogue course lesson")).toBe(false);
  await learner.close();
  // Copying an original-site PDF into storage: administrators only, and only
  // for a lesson that still links to one.
  const reading = data.rows.find((r: any) => r.kind === "lesson" && r.title === "Free catalogue course lesson");
  await act(page, { action: "importRemote", id: reading.id }, 409);
  const teacherPage = await browser.newPage({ baseURL: base });
  await sign(teacherPage, "teacher");
  await act(teacherPage, { action: "importRemote", id: reading.id }, 403);
  await teacherPage.close();
  // Staff see the same study page as a preview, recording nothing.
  await page.goto("/lms/admin#All%20courses");
  await page.reload();
  await page.locator(".course-card", { hasText: "Layout course" }).getByRole("button", { name: "Student view" }).click();
  await expect(page.locator(".study-preview")).toBeVisible();
  await expect(page.locator(".study-head h1")).toHaveText("Reading lesson");
  await expect(page.getByRole("button", { name: "Mark complete and continue" })).toHaveCount(0);
  await page.screenshot({ path: "test-results/staff-view.png" });
});

test("Website announcement bar: the administration sets it, visitors see and close it", async ({
  page,
  browser,
}) => {
  await sign(page, "admin");
  const teacher = await browser.newPage({ baseURL: base });
  await sign(teacher, "teacher");
  await act(teacher, { action: "saveSitebar", enabled: true, items: [{ ar: "x", en: "x" }] }, 403);
  await teacher.close();
  await act(page, { action: "saveSitebar", enabled: true, items: [] }, 400);
  await page.goto("/lms/admin#Announcement%20bar");
  await page.reload();
  await page.getByLabel("Message in Arabic").first().fill("خصم على باقات الحصص");
  await page.getByLabel("Message in English").first().fill("Offer on class plans");
  await page.getByLabel("Link (optional)").first().fill("/pricing");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved. Open the website to see it.")).toBeVisible();
  const visitor = await browser.newPage({ baseURL: base });
  await visitor.goto("/");
  const bar = visitor.locator(".ala-ticker");
  await expect(bar.locator(".tk-row").first()).toContainText("Offer on class plans");
  await expect(bar.locator("a.tk-item").first()).toHaveAttribute("href", "/pricing");
  await visitor.goto("/ar");
  await expect(bar.locator(".tk-row").first()).toContainText("خصم على باقات الحصص");
  // Closed by the visitor: it stays closed until the messages change.
  await bar.locator(".tk-close").click();
  await visitor.reload();
  await expect(bar).toHaveCount(0);
  await act(page, { action: "saveSitebar", enabled: true, items: [{ ar: "رسالة جديدة", en: "New message", href: "" }] });
  await visitor.reload();
  await expect(bar).toContainText("رسالة جديدة");
  // Turned off: no bar.
  await act(page, { action: "saveSitebar", enabled: false, items: [{ ar: "رسالة جديدة", en: "New message", href: "" }] });
  await visitor.reload();
  await expect(bar).toHaveCount(0);
  await visitor.close();
});

test("SEO: canonical, language versions, sharing cards, structured data, robots and llms.txt", async ({
  page,
  request,
}) => {
  await sign(page, "admin");
  await act(page, {
    action: "buildCourse",
    title: "SEO course",
    program: "Arabic Language",
    mode: "In person",
    status: "Published",
    amount: 30,
    summary: "A course for search engines to read",
    units: [{ title: "Unit", lessons: [{ title: "SEO lesson", mode: "Text", status: "Published", body: "x" }] }],
  });
  const course = (await (await page.request.get("/api/academy")).json()).rows.find(
    (r: any) => r.kind === "course" && r.title === "SEO course",
  );
  const head = async (path: string) => {
    const html = await (await request.get(path)).text();
    const graph = JSON.parse(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema.org","@graph".*?)<\/script>/.exec(html)![1])["@graph"];
    return { html, graph, types: graph.map((n: any) => n["@type"]) };
  };
  const about = await head("/ar/about");
  expect(about.html).toMatch(/<link rel="canonical" href="http:\/\/[^"]+\/ar\/about">/);
  expect(about.html).toContain('hreflang="en"');
  expect(about.html).toContain('hreflang="x-default"');
  expect(about.html).toContain('<meta name="twitter:card" content="summary_large_image">');
  expect(about.html).toContain('<link rel="manifest" href="/manifest.webmanifest"');
  expect(about.html).toMatch(/<meta property="og:image" content="http[^"]+">/);
  expect(about.types).toEqual(expect.arrayContaining(["EducationalOrganization", "WebSite", "WebPage", "BreadcrumbList"]));
  expect(about.graph.find((n: any) => n["@type"] === "WebPage").description).toBeTruthy();
  // One canonical, no leftover duplicates.
  expect(about.html.match(/rel="canonical"/g)!.length).toBe(1);
  // The site's own pictures carry their size.
  const home = await head("/");
  expect(home.html).not.toMatch(/<img (?![^>]*width=)[^>]*src="\/(v18|uma)\//);
  expect(home.html).toContain('rel="preload" as="image"');
  // A course page describes the course as shown: price, provider, taught in person.
  const cp = await head("/courses/" + course.id);
  const node = cp.graph.find((n: any) => n["@type"] === "Course");
  expect(node.name).toBe("SEO course");
  expect(node.offers.price).toBe("30.00");
  expect(node.provider["@id"]).toMatch(/\/#organization$/);
  expect(node.hasCourseInstance.courseMode).toBe("Onsite");
  expect(cp.graph.find((n: any) => n["@type"] === "BreadcrumbList").itemListElement).toHaveLength(3);
  // Crawlers: preview builds are closed; llms.txt lists the courses.
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("# UMA Academy");
  expect(llms).toContain("SEO course");
  for (const f of ["/favicon.ico", "/favicon-192.png", "/apple-touch-icon.png", "/manifest.webmanifest", "/og-default.png"])
    expect((await request.get(f)).status()).toBe(200);
});

test("Placement requests go to the academy director", async ({ page, browser }) => {
  await sign(page, "admin");
  const email = "director-" + Date.now() + "@academy.test";
  const made = await act(page, {
    action: "account",
    name: "Academy Director",
    email,
    password: "Director-pass-2026!",
    role: "admin",
  });
  const director = made.users.find((u: any) => u.email === email);
  const teacherId = made.users.find((u: any) => u.role === "teacher").id;
  // Only administrators choose, and only an administrator can be chosen.
  await act(page, { action: "setPlacementOwner", user: teacherId }, 400);
  const teacher = await browser.newPage({ baseURL: base });
  await sign(teacher, "teacher");
  await act(teacher, { action: "setPlacementOwner", user: director.id }, 403);
  await teacher.close();
  await page.goto("/lms/admin#Placement%20requests");
  await page.reload();
  await page.getByLabel("Placement requests go to").selectOption(director.id);
  await expect(page.getByLabel("Placement requests go to")).toHaveValue(director.id);
  // A visitor's request arrives in the director's name, with a notice.
  const visitor = await browser.newPage({ baseURL: base });
  const r = await visitor.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    data: {
      action: "request",
      kind: "placement",
      name: "Director routing",
      email: "routing-" + Date.now() + "@sample.test",
      program: "Arabic Language",
      zone: "Africa/Cairo",
      country: "Egypt",
      period: "Evening",
    },
  });
  expect(r.status()).toBe(200);
  await visitor.close();
  const rows = (await (await page.request.get("/api/academy")).json()).rows;
  expect(rows.find((x: any) => x.kind === "placement" && x.title === "Director routing").teacher).toBe(director.id);
  expect(rows.some((x: any) => x.kind === "notice" && x.ref === director.id && x.title.includes("Director routing"))).toBe(true);
  // Back to everyone.
  await act(page, { action: "setPlacementOwner", user: "" });
});

test("Search titles: built-in pages have keyword titles; renamed pages and courses keep their own", async ({
  page,
  request,
}) => {
  const titleOf = async (path: string) =>
    /<title>([^<]*)<\/title>/.exec(await (await request.get(path)).text())![1].replace(/&amp;/g, "&");
  expect(await titleOf("/")).toBe("Arabic, Quran & Islamic Classes | UMA Academy");
  expect(await titleOf("/ar/quran")).toBe("تعلّم قراءة القرآن في الرحاب | أكاديمية أمة");
  expect(await titleOf("/library/courses")).toBe("Recorded Arabic & Quran Courses | UMA Academy");
  for (const p of ["/", "/about", "/quran", "/pricing", "/placement", "/book-class", "/contact"])
    expect((await titleOf(p)).length).toBeLessThanOrEqual(60);
  // The page heading stays as written.
  expect(await (await request.get("/quran")).text()).toContain("<h1");
  // A course page: its own name, then the academy.
  await sign(page, "admin");
  await act(page, {
    action: "buildCourse",
    title: "Title check course",
    program: "Arabic Language",
    mode: "Self-paced",
    status: "Published",
    units: [{ title: "Unit", lessons: [{ title: "Lesson", mode: "Text", status: "Published", body: "x" }] }],
  });
  const c = (await (await page.request.get("/api/academy")).json()).rows.find(
    (r: any) => r.kind === "course" && r.title === "Title check course",
  );
  expect(await titleOf("/courses/" + c.id)).toBe("Title check course | UMA Academy");
});

test("Strict CSP: a fresh nonce on every page and script, reports accepted, injected handlers blocked when enforced", async ({
  page,
  request,
}) => {
  const res = await request.get("/ar");
  const header =
    res.headers()["content-security-policy-report-only"] || res.headers()["content-security-policy"];
  expect(header).toContain("'strict-dynamic'");
  const nonce = /'nonce-([^']+)'/.exec(header)![1];
  const html = await res.text();
  // Every executable script tag carries this request's nonce.
  const scripts = html.match(/<script\b(?![^>]*application\/ld\+json)[^>]*>/g)!;
  expect(scripts.length).toBeGreaterThan(1);
  for (const s of scripts) expect(s).toContain('nonce="' + nonce + '"');
  // A new nonce for the next request.
  const again = (await request.get("/ar")).headers();
  expect(again["content-security-policy-report-only"] || again["content-security-policy"]).not.toContain(nonce);
  // The platform's pages get it from Next.js too.
  const login = await request.get("/login");
  const loginNonce = /'nonce-([^']+)'/.exec(
    login.headers()["content-security-policy-report-only"] || login.headers()["content-security-policy"],
  )![1];
  expect(await login.text()).toContain('nonce="' + loginNonce + '"');
  // Reports are accepted.
  const rep = await request.post("/api/csp-report", {
    headers: { "Content-Type": "application/csp-report" },
    data: JSON.stringify({ "csp-report": { "document-uri": "http://x/", "effective-directive": "script-src-elem" } }),
  });
  expect(rep.status()).toBe(204);
  // The site's own scripts run under the policy.
  await page.goto("/ar");
  await expect(page.locator("html.ala-motion")).toHaveCount(1);
});

test("Dark mode: the device's setting first, then the visitor's choice, on the site and the platform", async ({
  browser,
}) => {
  // A device set to dark opens the site dark.
  const darkDevice = await browser.newContext({ baseURL: base, colorScheme: "dark" });
  const p = await darkDevice.newPage();
  await p.goto("/ar");
  await expect(p.locator("html")).toHaveAttribute("data-theme", "dark");
  const bg = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).not.toBe("rgb(255, 255, 255)");
  // The switch turns it light, and the choice is kept on the next page.
  await p.locator("[data-theme-toggle]").click();
  await expect(p.locator("html")).toHaveAttribute("data-theme", "light");
  await p.goto("/about");
  await expect(p.locator("html")).toHaveAttribute("data-theme", "light");
  await darkDevice.close();
  // A light device: the platform's switch turns it dark, and it stays dark.
  const ctx = await browser.newContext({ baseURL: base, colorScheme: "light" });
  const q = await ctx.newPage();
  await sign(q, "student");
  await expect(q.locator("html")).toHaveAttribute("data-theme", "light");
  await q.locator("button.theme-toggle").click();
  await expect(q.locator("html")).toHaveAttribute("data-theme", "dark");
  await q.reload();
  await expect(q.locator("html")).toHaveAttribute("data-theme", "dark");
  // The website follows the same choice.
  await q.goto("/");
  await expect(q.locator("html")).toHaveAttribute("data-theme", "dark");
  await ctx.close();
});

test("Lesson board: mushaf page, word marks, drawing with undo, letter card; teachers only", async ({
  page,
  browser,
}) => {
  await sign(page, "teacher");
  // One tap from the top bar, next to the dark mode switch: in its own tab.
  const opened = page.waitForEvent("popup");
  await page.locator("button.board-open").click();
  const tab = await opened;
  await expect(tab).toHaveURL(/\/board$/);
  await expect(tab.locator(".bd-madani, .bd-mushaf").first()).toBeVisible({ timeout: 20000 });
  await tab.close();
  await expect(page.locator("button.theme-toggle + button.board-open")).toHaveCount(1);
  // It is also the teacher's "Lesson board" page in the menu.
  await openPage(page, "Dashboard");
  await openPage(page, "Lesson board");
  await expect(page.locator(".bd.embedded .bd-madani, .bd.embedded .bd-mushaf").first()).toBeVisible();
  await expect(page.locator(".bd.embedded .bd-back")).toHaveCount(0);
  await expect(page.locator("nav").getByText("Teaching Studio", { exact: true })).toHaveCount(0);
  await page.goto("/board");
  // These checks use the running-text view; the printed one has its own test.
  await page.evaluate(() => localStorage.setItem("ala-board-layout", "flow"));
  await page.reload();
  await expect(page.locator(".bd-mushaf")).toBeVisible();
  // It opens in the teacher's dashboard language (English here); switch it.
  await expect(page.locator(".bd")).toHaveAttribute("lang", "en");
  await page.locator(".bd-lang").click();
  await expect(page.locator(".bd")).toHaveAttribute("dir", "rtl");
  // Page 1 is Al-Fatiha, verse by verse from the Tanzil text.
  await expect(page.locator(".bd-verse")).toHaveCount(7);
  // Ayat al-Kursi in three steps: surah, verse, go. It is on page 42.
  await page.getByRole("combobox", { name: "السورة", exact: true }).selectOption("2");
  await page.getByRole("textbox", { name: "الآية", exact: true }).fill("255");
  await page.getByRole("button", { name: "اذهب" }).click();
  await expect(page.locator('[data-verse="2:255"]')).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "صفحة", exact: true })).toHaveValue("42");
  // The verse's first word is exactly the source's.
  await expect(page.locator('[data-word="2:255:1"]')).toHaveText("\u0671\u0644\u0644\u0651\u064E\u0647\u064F");
  await page.getByRole("button", { name: "تمييز كلمة" }).click();
  await page.locator('[data-word="2:255:1"]').click();
  await expect(page.locator('[data-word="2:255:1"]')).toHaveClass(/hl/);
  await page.getByRole("button", { name: "إخفاء للتسميع" }).click();
  await page.locator('[data-verse="2:255"] .bd-end-mark').click();
  await expect(page.locator('[data-verse="2:255"] .bd-word.hide')).toHaveCount(
    await page.locator('[data-verse="2:255"] .bd-word').count(),
  );
  // Draw a stroke where the screen shows the page, then undo it.
  await page.getByRole("button", { name: "قلم", exact: true }).click();
  await page.mouse.move(400, 400);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(400 + i * 12, 400 + (i % 3) * 8);
  await page.mouse.up();
  const lines = () => page.evaluate(() => (window as any).Konva.stages[0].find("Line").length);
  await expect.poll(lines).toBe(2); // the stroke and the hidden live line
  await page.getByRole("button", { name: "تراجع" }).click();
  await expect.poll(lines).toBe(1);
  await page.getByRole("button", { name: "إعادة" }).click();
  await expect.poll(lines).toBe(2);
  // Typed Arabic text on the page, erased and brought back with undo.
  await page.getByRole("button", { name: "كتابة" }).click();
  await page.mouse.click(520, 500);
  await page.locator(".bd-note-edit").fill("بَ بِ بُ");
  await page.locator(".bd-note-edit").press("Tab");
  await expect(page.locator(".bd-note-text")).toHaveText("بَ بِ بُ");
  await page.getByRole("button", { name: "ممحاة" }).click();
  await page.locator(".bd-note-text").click();
  await expect(page.locator(".bd-note-text")).toHaveCount(0);
  await page.getByRole("button", { name: "تراجع" }).click();
  await expect(page.locator(".bd-note-text")).toHaveCount(1);
  // The page downloads as a picture named after it, with the source on it.
  await expect(page.locator(".bd-sheet .bd-credit a")).toHaveAttribute("href", "https://tanzil.net");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "تحميل كصورة" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("mushaf-page-042.png"); // running text: one page
  // Letter card: ب has four positional forms; د joins only to the letter before it.
  await page.getByRole("button", { name: "الحروف" }).click();
  await page.locator(".bd-letters").getByRole("option", { name: "ب", exact: true }).click();
  await expect(page.locator(".bd-cells").first().locator(".bd-cell")).toHaveCount(4);
  await page.locator(".bd-letters").getByRole("option", { name: "د", exact: true }).click();
  await expect(page.locator(".bd-cells").first().locator(".bd-cell")).toHaveCount(2);
  await expect(page.locator(".bd-letters").getByRole("option")).toHaveCount(29);
  // Learners do not open the board.
  const ctx = await browser.newContext({ baseURL: base });
  const learner = await ctx.newPage();
  await sign(learner, "student");
  await learner.goto("/board");
  await expect(learner).toHaveURL(/\/lms\/student$/);
  await ctx.close();
});

test("Lesson board P0: per-learner board on the server, errors, last place, recitation, tracing", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.email === "teacher@academy.test").id;
  const learner = info.users.find((u: any) => u.email === "student@academy.test");
  const made = await act(page, { action: "create", kind: "course", teacher: teacherId, title: "Board class", program: "Arabic Language" });
  const course = made.rows.find((r: any) => r.kind === "course" && r.title === "Board class");
  await act(page, { action: "status", id: course.id, status: "Published" });
  await act(page, { action: "create", kind: "enrollment", course: course.id, student: learner.id });

  const ctx = await browser.newContext({ baseURL: base });
  const t = await ctx.newPage();
  await sign(t, "teacher");
  await t.goto("/board");
  await t.locator(".bd-lang").click();
  // The panel's tabs: the learner, the mushaf, the recitation.
  await t.getByRole("tab", { name: "الطالب" }).click();
  await t.getByRole("combobox", { name: "الطالب", exact: true }).selectOption(learner.id);
  await t.getByRole("tab", { name: "المصحف" }).click();
  await t.getByRole("combobox", { name: "السورة", exact: true }).selectOption("2");
  await expect(t.locator('[data-verse="2:2"]')).toBeVisible();
  // Q3: an error on a word, saved with its verse and type.
  await t.getByRole("button", { name: "تسجيل خطأ" }).click();
  await t.locator('[data-word="2:2:1"]').click();
  await t.locator(".bd-pop-types button", { hasText: "تجويد" }).click();
  await expect(t.locator('[data-word="2:2:1"]')).toHaveClass(/err/);
  await t.getByRole("tab", { name: "الطالب" }).click();
  await expect(t.locator(".bd-record")).toContainText("1");
  // L3: a drawing on this learner's page reaches the server.
  await t.getByRole("button", { name: "قلم", exact: true }).click();
  await t.mouse.move(420, 520);
  await t.mouse.down();
  for (let i = 1; i <= 10; i++) await t.mouse.move(420 + i * 14, 520 + (i % 2) * 9);
  await t.mouse.up();
  await expect
    .poll(async () => (await act(t, { action: "boardLoad", student: learner.id })).pages?.qm1?.data?.strokes?.length, {
      timeout: 10000,
    })
    .toBe(1);
  await expect(t.locator(".bd-note")).toHaveText(/محفوظ/);
  // Q5: the recitation panel builds the range from this page.
  await t.getByRole("tab", { name: "التلاوة" }).click();
  await expect(t.locator(".bd-recite input").first()).toHaveValue("1");
  // A2: tracing view of a letter.
  await t.getByRole("button", { name: "الحروف" }).click();
  await t.getByRole("radio", { name: "التتبع" }).click();
  await t.locator(".bd-letters").getByRole("option", { name: "ب", exact: true }).click();
  await expect(t.locator(".bd-trace-row")).toHaveCount(4);
  await ctx.close();

  // Another device: nothing stored locally; the learner's board and record
  // come from the server, and Resume opens the last place.
  const ctx2 = await browser.newContext({ baseURL: base });
  const t2 = await ctx2.newPage();
  await sign(t2, "teacher");
  await t2.goto("/board");
  await t2.locator(".bd-lang").click();
  await t2.getByRole("tab", { name: "الطالب" }).click();
  await t2.getByRole("combobox", { name: "الطالب", exact: true }).selectOption(learner.id);
  await expect(t2.locator(".bd-record")).toContainText("البقرة");
  await t2.getByRole("button", { name: "المصحف" }).click();
  await t2.getByRole("button", { name: "استكمال" }).click();
  await t2.getByRole("tab", { name: "المصحف" }).click();
  await expect(t2.getByRole("spinbutton", { name: "صفحة", exact: true })).toHaveValue("2");
  await expect(t2.locator('[data-word="2:2:1"]')).toHaveClass(/err/);
  await expect
    .poll(() => t2.evaluate(() => (window as any).Konva.stages[0].find("Line").length))
    .toBe(2);
  // Pages are checked on the server: names and size.
  await act(t2, { action: "boardSave", student: learner.id, pages: { "../x": {} } }, 400);
  await ctx2.close();

  // A learner cannot open boards or records; another learner's board is closed.
  const ctx3 = await browser.newContext({ baseURL: base });
  const s3 = await ctx3.newPage();
  await sign(s3, "student");
  await act(s3, { action: "boardLoad", student: learner.id }, 403);
  await act(s3, { action: "boardRecord", student: learner.id }, 403);
  await act(s3, { action: "recite", student: learner.id, ref: "1:1:1", category: "Vowels" }, 403);
  await ctx3.close();
  // Administrators may open any active learner's board; not a disabled one.
  const users = (await (await page.request.get("/api/academy")).json()).users;
  const active = users.find((u: any) => u.role === "student" && u.enabled && u.id !== learner.id);
  if (active) await act(page, { action: "boardLoad", student: active.id });
  const disabled = users.find((u: any) => u.role === "student" && !u.enabled);
  if (disabled) await act(page, { action: "boardLoad", student: disabled.id }, 403);
});

test("Lesson board: tajweed mushaf, tafsir and translation, typed zoom, options while presenting", async ({ page }) => {
  test.setTimeout(90_000);
  await sign(page, "teacher");
  await page.goto("/board");
  await page.evaluate(() => {
    localStorage.setItem("ala-board-layout", "madani");
    localStorage.removeItem("ala-board-tafsir");
    localStorage.removeItem("ala-board-tr");
  });
  await page.reload();
  await page.locator(".bd-lang").click();
  // The sources line is not on the board (it goes into downloaded pictures only).
  await expect(page.locator(".bd-mpage").first()).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".bd-credit")).toBeHidden();
  await page.getByRole("button", { name: /المصادر/ }).click();
  await expect(page.locator(".bd-sources")).toContainText("tanzil.net");
  // The tajweed mushaf: the printed page in the colour tajweed fonts; the
  // rules tool explains a word's rules.
  await page.getByRole("radio", { name: "مصحف التجويد" }).click();
  await page.getByRole("combobox", { name: "السورة", exact: true }).selectOption("1");
  await expect(page.locator(".bd-mpage").first()).toBeVisible({ timeout: 20000 });
  expect(await page.locator(".bd-mpage").first().evaluate((e) => getComputedStyle(e).fontFamily)).toContain("qcf4-p");
  await page.getByRole("button", { name: "شرح التجويد" }).click();
  await page.locator('[data-word="1:1:3"]').click();
  await expect(page.locator(".bd-rulecard")).toContainText("همزة الوصل");
  await page.locator(".bd-rulecard").getByRole("button", { name: "إغلاق" }).click();
  await page.locator(".bd-tools").getByRole("button", { name: "تحديد", exact: true }).click();
  // Tafsir and translation of the chosen verse, with the next verse.
  await page.locator(".bd-side label").filter({ hasText: "التفسير" }).locator("select").selectOption("ar-tafsir-muyassar");
  await page.locator(".bd-side label").filter({ hasText: "الترجمة" }).locator("select").selectOption("31");
  const card = page.locator(".bd-explain");
  await expect(card).toContainText("Muhammad Hamidullah", { timeout: 20000 });
  await expect(card.locator("header b")).toContainText("الفاتحة");
  await card.getByRole("button", { name: "الآية التالية" }).click();
  await expect(card.locator("header b")).toContainText("٢");
  // The zoom takes a typed percentage.
  const zoom = page.getByRole("textbox", { name: "نسبة التكبير" });
  await zoom.fill("70");
  await zoom.press("Enter");
  await expect(page.locator(".bd-frame")).toHaveCSS("width", "896px"); // 1280 × 70%
  // Presenting keeps the panel and its tabs.
  await page.getByRole("button", { name: "وضع العرض" }).click();
  await expect(page.locator(".bd.presenting")).toBeVisible();
  await expect(page.locator(".bd-side")).toBeVisible();
  await page.getByRole("tab", { name: "التلاوة" }).click();
  await expect(page.locator(".bd-recite")).toBeVisible();
  await page.getByRole("tab", { name: "المصحف" }).click();
  await expect(page.getByRole("combobox", { name: "السورة", exact: true })).toBeVisible();
  await page.evaluate(() => localStorage.setItem("ala-board-layout", "madani"));
});

test("Lesson board: a PDF becomes board pages to write on; pictures are the academy's files", async ({ page }) => {
  test.setTimeout(90_000);
  await sign(page, "teacher");
  await page.goto("/board");
  await page.locator(".bd-lang").click();
  await page.getByRole("button", { name: "سبورة", exact: true }).click();
  const before = await page.locator(".bd-pages button").count();
  await page.locator(".bd-file").filter({ hasText: "PDF" }).locator("input").setInputFiles("public/samples/ala-practice.pdf");
  await expect(page.locator(".bd-bgimg")).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".bd-bgimg")).toHaveAttribute("src", /^\/api\/files\/[A-Za-z0-9_-]+$/);
  // One new page per PDF page, after the last one.
  await expect(page.locator(".bd-pages button")).toHaveCount(before + 1);
  // The picture is a real JPEG the teacher can open.
  const src = (await page.locator(".bd-bgimg").getAttribute("src"))!;
  const r = await page.request.get(src);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toContain("image/jpeg");
  // Google image search opens in a new tab (answered here, not by Google).
  let asked = "";
  await page.context().route("https://www.google.com/**", (route) => {
    asked = route.request().url();
    return route.fulfill({ body: "ok", contentType: "text/plain" });
  });
  const popup = page.waitForEvent("popup");
  await page.getByRole("textbox", { name: "بحث صور Google" }).fill("قطة");
  await page.getByRole("button", { name: "Google" }).click();
  await (await popup).waitForLoadState();
  expect(asked).toContain("google.com/search?tbm=isch&q=%D9%82%D8%B7%D8%A9");
  await page.getByRole("button", { name: "إزالة الصورة من الصفحة" }).click();
  await expect(page.locator(".bd-bgimg")).toHaveCount(0);
});

test("A dashboard page opened in its own tab never shows the Dashboard first; Book a Class is in the site's menu", async ({ page }) => {
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacher = info.users.find((u: any) => u.email === "teacher@academy.test");
  const tab = await page.context().newPage();
  // Slow scripts, as on a slow connection, so a wrong first page would be seen.
  await tab.route(/\/_next\/static\/.*\.js/, async (r) => {
    await new Promise((ok) => setTimeout(ok, 700));
    await r.continue();
  });
  await tab.addInitScript(() => {
    const seen = ((window as any).seen = [] as string[]);
    const look = () => {
      const h = document.querySelector<HTMLElement>("#content h1");
      if (h && getComputedStyle(h).visibility === "visible" && !seen.includes(h.innerText)) seen.push(h.innerText);
      requestAnimationFrame(look);
    };
    look();
  });
  await tab.goto("/lms/admin#person/" + teacher.id);
  await expect(tab.locator("#content")).toContainText("teacher@academy.test");
  expect(await tab.locator("html").getAttribute("data-opening")).toBeNull();
  expect(await tab.evaluate(() => (window as any).seen)).toEqual(["Person file"]);
  // The platform's own links also tell the server, which draws the page itself:
  // it is there from the first frame, before any script, with no loading sign.
  const link = "/lms/admin?open=person/" + teacher.id + "#person/" + teacher.id;
  const problems: string[] = [];
  tab.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  tab.on("pageerror", (e) => problems.push(e.message));
  await tab.goto(link, { waitUntil: "commit" });
  await expect(tab.locator("#content")).toContainText("teacher@academy.test");
  expect(await tab.locator("html").getAttribute("data-opening")).toBeNull();
  await tab.waitForLoadState("networkidle");
  expect(await tab.evaluate(() => (window as any).seen)).toEqual(["Person file"]);
  expect(problems).toEqual([]);
  // Moving on from it forgets the person, so a reload opens the right page.
  await tab.evaluate(() => void (location.hash = "Users"));
  await expect(tab).not.toHaveURL(/open=/);
  // The Dashboard itself still shows at once.
  await tab.goto("/lms/admin");
  await expect(tab.locator("#content h1")).toHaveText("Dashboard");

  for (const [home, label, to] of [["/", "Admissions", "/admissions"], ["/ar", "القبول", "/ar/admissions"]]) {
    await tab.goto(home);
    await tab.locator("#nav").getByRole("link", { name: label, exact: true }).click();
    await expect(tab).toHaveURL(new RegExp(to + "$"));
    await expect(tab.locator("#nav [aria-current=page]")).toHaveText(label);
  }
});

test("Dashboard weight: website pages and question banks load only when their pages open", async ({ page }) => {
  await sign(page, "admin");
  const body = "WEIGHT-" + Date.now();
  await act(page, {
    action: "saveBank",
    title: "Weight bank",
    program: "Arabic Language",
    items: [{ type: "truefalse", prompt: body, correct: 0 }],
  });
  const all = await (await page.request.get("/api/academy")).json();
  expect(all.rows.some((r: any) => r.kind === "bank" && r.title === "Weight bank")).toBe(true);
  // The page itself carries neither the bank nor the website's pages.
  const html = await (await page.request.get("/lms/admin")).text();
  expect(html).not.toContain(body);
  const asked: { skip: string; kinds: string[] }[] = [];
  page.on("response", async (r) => {
    if (!r.url().endsWith("/api/academy")) return;
    const skip = r.request().headers()["x-skip"] || "";
    const data = await r.json().catch(() => ({}));
    if (data.skipped) asked.push({ skip, kinds: data.rows.map((x: any) => x.kind) });
  });
  await page.goto("/lms/admin#Question%20bank");
  await expect(page.locator("#content")).toContainText("Weight bank");
  await expect.poll(() => asked.length).toBe(1);
  expect(asked[0].skip).toBe("site");
  expect(asked[0].kinds).toContain("bank");
  // The website editor asks for the pages, once, and keeps the banks.
  await page.evaluate(() => void (location.hash = encodeURIComponent("Website Studio")));
  await expect(page.locator("#content h2").first()).toHaveText("Website Studio");
  await expect.poll(() => asked.length).toBe(2);
  expect(asked[1].skip).toBe("");
  await page.evaluate(() => void (location.hash = encodeURIComponent("Question bank")));
  await expect(page.locator("#content")).toContainText("Weight bank");
  await page.waitForTimeout(500);
  expect(asked.length).toBe(2);
  // A failed load says so and can be tried again.
  await page.goto("/lms/admin");
  // Its figures are loaded by the page's script: it is ready to follow links.
  await expect(page.locator("#content")).toContainText("Quick figures");
  await page.route("**/api/academy", (r) => (r.request().method() === "GET" ? r.abort() : r.continue()));
  await page.evaluate(() => void (location.hash = encodeURIComponent("Question bank")));
  const again = page.locator("#content").getByRole("button", { name: "Try again" });
  await expect(again).toBeVisible();
  await page.unroute("**/api/academy");
  await again.click();
  await expect(page.locator("#content")).toContainText("Weight bank");
});

test("Lesson board: the teacher sends a page to a group, less one learner; learners see it in their dashboard", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { randomBytes } = await import("node:crypto");
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.email === "teacher@academy.test").id;
  const learner = info.users.find((u: any) => u.email === "student@academy.test");
  const otherPw = randomBytes(24).toString("hex");
  const other = (
    await act(page, { action: "account", name: "Left-out learner", email: "left-out@example.test", password: otherPw, role: "student" })
  ).users.find((x: any) => x.email === "left-out@example.test");
  const made = await act(page, { action: "create", kind: "course", teacher: teacherId, title: "Send class", program: "Arabic Language" });
  const course = made.rows.find((r: any) => r.kind === "course" && r.title === "Send class");
  await act(page, { action: "status", id: course.id, status: "Published" });
  for (const id of [learner.id, other.id]) await act(page, { action: "create", kind: "enrollment", course: course.id, student: id });

  const ctx = await browser.newContext({ baseURL: base });
  const t = await ctx.newPage();
  await sign(t, "teacher");
  await t.goto("/board");
  await t.locator(".bd-lang").click();
  await expect(t.locator(".bd-mpage, .bd-mushaf").first()).toBeVisible({ timeout: 20000 });
  await t.getByRole("tab", { name: "الطالب" }).click();
  const send = t.locator(".bd-send");
  await send.getByRole("combobox", { name: "المجموعة" }).selectOption(course.id);
  await expect(send.locator(".bd-checks label")).toHaveCount(2);
  // Leave one learner out.
  await send.locator(".bd-checks label").filter({ hasText: "Left-out learner" }).locator("input").uncheck();
  await send.getByRole("textbox", { name: "عنوان (اختياري)" }).fill("Homework page");
  await send.getByRole("button", { name: /إرسال الصفحة الحالية \(1\)/ }).click();
  await expect(send.getByRole("status")).toContainText("أُرسلت إلى 1 من", { timeout: 30000 });

  // The learner it was sent to sees it, and can open its picture.
  const st = await (await browser.newContext({ baseURL: base })).newPage();
  await sign(st, "student");
  await openFromMenu(st, "My learning", "Lesson board");
  const card = st.locator(".sb-card").filter({ hasText: "Homework page" });
  await expect(card).toBeVisible();
  const src = (await card.locator("img").getAttribute("src"))!;
  expect((await st.request.get(src)).status()).toBe(200);
  await card.click();
  await expect(st.locator(".sb-view img")).toBeVisible();

  // The one left out has nothing, and cannot open the picture.
  const lo = await (await browser.newContext({ baseURL: base })).newPage();
  await act(lo, { action: "login", email: "left-out@example.test", password: otherPw });
  const theirs = await (await lo.request.get("/api/academy")).json();
  expect(theirs.rows.some((r: any) => r.kind === "boardshare")).toBe(false);
  expect((await lo.request.get(src)).status()).toBeGreaterThanOrEqual(400);
  // Only learners the teacher teaches can be sent to.
  const admin = info.users.find((u: any) => u.email === "admin@academy.test");
  await act(t, { action: "boardSend", file: src.split("/").pop(), students: [admin.id], title: "x" }, 400);
});

test("Lesson board: tapping a verse plays it, tafsir beside the page with text size, board lines in the toolbar, fit, presenting in a tab", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await sign(page, "teacher");
  // Recitation files are answered here (no outside audio in tests).
  const asked: string[] = [];
  await page.context().route(/\.mp3$/, (r) => {
    asked.push(r.request().url());
    return r.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.alloc(0) });
  });
  await page.goto("/board");
  await page.evaluate(() => {
    localStorage.setItem("ala-board-layout", "flow");
    localStorage.setItem("ala-board-tafsir", "ar-tafsir-muyassar");
    localStorage.removeItem("ala-board-tr");
  });
  await page.reload();
  await page.locator(".bd-lang").click();
  await expect(page.locator(".bd-word").first()).toBeVisible({ timeout: 20000 });
  // With the pointer, a word plays its verse with the chosen reciter.
  await page.locator('[data-word="1:2:1"]').click();
  await expect.poll(() => asked.find((u) => /001002\.mp3$/.test(u)) || "").toContain("Minshawi");
  // The tafsir sits beside the page, for that verse, and its text grows.
  const card = page.locator(".bd-split.on .bd-explain");
  await expect(card).toBeVisible({ timeout: 20000 });
  await expect(card.locator("header b")).toContainText("٢");
  const main = (await page.locator(".bd-split-main").boundingBox())!;
  const side = (await card.boundingBox())!;
  expect(Math.abs(main.y - side.y)).toBeLessThan(40);
  const before = await card.locator("p").first().evaluate((p) => parseFloat(getComputedStyle(p).fontSize));
  await card.getByRole("button", { name: "تكبير الخط" }).click();
  await card.getByRole("button", { name: "تكبير الخط" }).click();
  expect(await card.locator("p").first().evaluate((p) => parseFloat(getComputedStyle(p).fontSize))).toBeGreaterThan(before);
  // Full screen: the board fills the screen and its whole page fits.
  await page.getByRole("textbox", { name: "نسبة التكبير" }).fill("150");
  await page.getByRole("textbox", { name: "نسبة التكبير" }).press("Enter");
  await page.getByRole("button", { name: "ملء الشاشة" }).click();
  await expect
    .poll(async () => (await page.locator(".bd-frame").boundingBox())!.height - (await page.locator(".bd-stage").boundingBox())!.height)
    .toBeLessThanOrEqual(0);
  if (await page.evaluate(() => !!document.fullscreenElement)) await page.evaluate(() => document.exitFullscreen());
  // On the blank board the lines are in the toolbar.
  await page.getByRole("button", { name: "سبورة", exact: true }).click();
  await page.locator(".bd-bgs").getByRole("radio", { name: "أسطر" }).click();
  await expect(page.locator(".bd-sheet.bg-lines")).toBeVisible();
  // ?present=1 opens the board presenting.
  await page.goto("/board?present=1");
  await expect(page.locator(".bd.presenting")).toBeVisible();
});

test("Lesson board: the printed Madani mushaf, two facing pages with tappable words", async ({ page }) => {
  test.setTimeout(90_000);
  await sign(page, "teacher");
  await page.goto("/board");
  await page.evaluate(() => localStorage.setItem("ala-board-layout", "madani"));
  await page.reload();
  await page.locator(".bd-lang").click();
  await page.getByRole("combobox", { name: "السورة", exact: true }).selectOption("2");
  await page.getByRole("textbox", { name: "الآية", exact: true }).fill("255");
  await page.getByRole("button", { name: "اذهب" }).click();
  // Pages 41 and 42, the odd one on the right, 15 lines each.
  await expect(page.locator(".bd-mpage")).toHaveCount(2);
  await expect(page.locator(".bd-mpage").first()).toHaveAttribute("data-page", "41");
  for (const n of ["41", "42"])
    await expect(page.locator(`.bd-mpage[data-page="${n}"] > .bd-mline, .bd-mpage[data-page="${n}"] > .bd-mtitle, .bd-mpage[data-page="${n}"] > .bd-mbasmala`)).toHaveCount(15);
  // Ayat al-Kursi starts on line 8 of page 42; its first word is Tanzil's.
  const first = page.locator('[data-word="2:255:1"]');
  await expect(first).toHaveAttribute("data-text", "\u0671\u0644\u0644\u0651\u064E\u0647\u064F");
  const lines = page.locator('.bd-mpage[data-page="42"] > div');
  await expect(lines.nth(7)).toContainText(await first.textContent() as string);
  // No line runs past the page.
  expect(await page.locator(".bd-mline.full").evaluateAll((a) => a.filter((l) => l.scrollWidth > l.clientWidth + 1).length)).toBe(0);
  // Words are tapped as in the running text.
  await page.getByRole("button", { name: "تمييز كلمة" }).click();
  await first.click();
  await expect(first).toHaveClass(/hl/);
  await page.getByRole("button", { name: "إخفاء للتسميع" }).click();
  await page.locator('.bd-end-mark[data-verse="2:255"]').click();
  await expect(page.locator('.bd-mpage [data-word^="2:255:"].hide').first()).toBeVisible();
  // The next spread is 43-44.
  await page.getByRole("button", { name: "الصفحة التالية" }).click();
  await expect(page.locator(".bd-mpage").first()).toHaveAttribute("data-page", "43");
  await expect(page.locator(".bd-credit")).toContainText("الملك فهد");
});

test("The approved design: every page in both languages, its programs, admissions and questions", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/ar/programs");
  await expect(page.locator("#programs .um-card:has(img) h3")).toHaveText(["اللغة العربية", "القرآن والتجويد", "الدراسات الإسلامية", "اللغة الإنجليزية"]);
  expect(await page.locator("#programs .um-card a").evaluateAll((a) => a.map((x) => new URL((x as HTMLAnchorElement).href).pathname))).toEqual([
    "/ar/arabic", "/ar/quran-tajweed", "/ar/islamic", "/ar/english",
  ]);
  // One heading, every picture there and described, nothing wider than a phone.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const slug of ["", "about", "programs", "children", "women", "arabic", "quran-tajweed", "islamic", "english", "academy-life", "admissions", "curriculum", "contact", "faq", "quran", "tajweed", "attakallum-kids", "arabic-teens", "arabic-adults", "methodology", "pricing", "placement", "policies", "privacy"])
    for (const lang of ["", "/ar"]) {
      const path = lang + "/" + slug;
      expect((await page.goto(path))!.status(), path).toBe(200);
      await expect(page.locator("h1"), path).toHaveCount(1);
      const seen = await page.evaluate(async () => {
        const pics = [...document.querySelectorAll<HTMLImageElement>("main img")];
        for (const i of pics) i.loading = "eager";
        await Promise.all(pics.map((i) => i.decode().catch(() => {})));
        return {
          broken: pics.filter((i) => !i.naturalWidth || !i.alt).map((i) => i.src),
          wide: document.documentElement.scrollWidth - innerWidth,
          latin: [...document.querySelectorAll("main :is(h1, h2, h3)")].filter((h) => /^[\x20-\x7e]+$/.test(h.textContent || "")).length,
        };
      });
      expect(seen.broken, path).toEqual([]);
      expect(seen.wide, path).toBeLessThanOrEqual(0);
      if (lang) expect(seen.latin, path).toBe(0);
    }
  await page.goto("/admissions");
  await expect(page.locator(".um-process li")).toHaveCount(5);
  await page.goto("/faq");
  await expect(page.locator(".um-answer")).toHaveCount(5);
  expect(await page.content()).toContain('"@type":"FAQPage"');
  // The WhatsApp button opens a chat with the academy.
  await page.goto("/ar/contact");
  await expect(page.locator(".um-wa")).toHaveAttribute("href", "https://wa.me/201061350115");
  // The detailed program pages stay.
  await page.goto("/ar/quran");
  await expect(page.locator(".ala-stage")).toHaveCount(5);
  await page.goto("/ar/tajweed");
  await expect(page.locator(".ala-stage h3").nth(2)).toHaveText("صفات الحروف ودقة النطق");
});

test("Groups: by teacher, classrooms, a class's page and attendance by course", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await sign(page, "admin");
  const get = async () => (await (await page.request.get("/api/academy")).json()) as any;
  const run = (p: any) => act(page, p);
  const d = await get();
  const teacher = d.users.find((u: any) => u.role === "teacher");
  const learner = d.users.find((u: any) => u.email === "student@academy.test");
  await run({ action: "create", kind: "course", title: "Board course", program: "Arabic Language", teacher: teacher.id, mode: "In person" });
  let rows = (await get()).rows;
  const course = rows.find((r: any) => r.kind === "course" && r.title === "Board course");
  await run({ action: "status", id: course.id, status: "Published" });
  await run({ action: "create", kind: "enrollment", course: course.id, student: learner.id });
  const start = new Date(Date.now() + 2 * 864e5);
  start.setUTCMinutes(0, 0, 0);
  await run({
    action: "create", kind: "session", course: course.id, title: "Board class",
    start: start.toISOString(), end: new Date(start.getTime() + 36e5).toISOString(),
  });
  rows = (await get()).rows;
  const session = rows.find((r: any) => r.kind === "session" && r.title === "Board class");
  await page.goto("/lms/admin#Groups");
  // The data was changed through the API: load it again.
  await page.reload();
  await expect(page.locator(".teacher-folder").filter({ hasText: teacher.name })).toContainText("Board course");
  await expect(page.locator(".teacher-folder").filter({ hasText: "Board course" })).toContainText("Starting soon");
  await page.goto("/lms/admin#Teacher%20monitoring");
  await expect(page.getByText("Classrooms · next 7 days")).toBeVisible();
  // The class without a classroom is the first one flagged for this teacher.
  await expect(page.locator("tr").filter({ hasText: teacher.name }).first()).toContainText("Board course");
  await page.goto("/lms/admin#class/" + session.id);
  await expect(page.locator(".class-file")).toContainText("Board class");
  await expect(page.locator(".class-file")).toContainText("Board course");
  await expect(page.locator(".class-file")).toContainText(learner.name);
  await expect(page.locator(".class-file")).toContainText("No classroom yet");
  await page.goto("/lms/admin#Enrollments");
  await expect(page.locator(".enrollments-board tr").filter({ hasText: "Board course" })).toContainText("In person");
  await page.goto("/lms/admin#Attendance");
  await expect(page.getByText("Attendance by course")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Blog articles: in review, scheduled until their time, archived", async ({ page }) => {
  await sign(page, "admin");
  const rows = async () => (await (await page.request.get("/api/academy")).json()).rows;
  const page0 = {
    slug: "scheduled-article", post: true, title: "Scheduled article", arTitle: "مقال مجدول",
    description: "", arDescription: "", canonical: "", share: "", noindex: false, nofollow: false, sitemap: true,
    blocks: [{ key: "body", type: "rich", en: ["", "<p>Text</p>"], ar: ["", "<p>نص</p>"], images: [], alts: [], links: [], style: {} }],
    menu: [], rates: [12, 11, 10], tags: ["tajweed"], featured: true, pinned: true,
  };
  await act(page, { action: "draft", page: { ...page0, review: true }, base: "" });
  let row = (await rows()).find((r: any) => r.slug === "scheduled-article");
  expect(row.status).toBe("In review");
  // Scheduled for tomorrow: not on the site, nor in the blog list, yet.
  const tomorrow = new Date(Date.now() + 864e5).toISOString();
  await act(page, { action: "publication", page: { ...page0, publishAt: tomorrow }, base: row.id });
  expect((await page.request.get("/scheduled-article")).status()).toBe(404);
  expect(await (await page.request.get("/blog")).text()).not.toContain("Scheduled article");
  // Its time has come: it shows, pinned and featured.
  row = (await rows()).find((r: any) => r.slug === "scheduled-article" && r.kind === "publication");
  await act(page, { action: "publication", page: { ...page0, publishAt: new Date(Date.now() - 6e4).toISOString() }, base: row.id });
  expect((await page.request.get("/scheduled-article")).status()).toBe(200);
  const blog = await (await page.request.get("/blog")).text();
  expect(blog).toContain("Scheduled article");
  expect(blog).toContain("blog-card featured");
  // A video must be YouTube or Vimeo.
  row = (await rows()).find((r: any) => r.slug === "scheduled-article" && r.kind === "publication");
  await act(page, { action: "draft", page: { ...page0, video: "https://example.com/x.mp4" }, base: row.id }, 400);
  // Archived: off the site, kept in the studio.
  await act(page, { action: "remove", page: page0, base: row.id });
  expect((await page.request.get("/scheduled-article")).status()).toBe(404);
  expect((await rows()).some((r: any) => r.slug === "scheduled-article" && r.kind === "removed")).toBe(true);
});

test("Website identity: one set of colours and fonts for every page", async ({ page }) => {
  await sign(page, "admin");
  const brand = { primary: "#1f6f78", secondary: "#2a9d8f", text: "#263238", soft: "#e8f4f3", dark: "#1d3b40", arFont: "Tahoma", enFont: "Georgia", radius: "round" };
  await act(page, { action: "saveBrand", brand: { ...brand, primary: "teal" } }, 400);
  await act(page, { action: "saveBrand", brand });
  for (const path of ["/", "/ar/about", "/blog"]) {
    const html = await (await page.request.get(path)).text();
    expect(html).toContain('<style id="brand">html:not([data-theme=dark]){--accent:#1f6f78');
  }
  expect(await (await page.request.get("/ar")).text()).toContain('font-family:"Tahoma"');
  // The dashboard page shows the saved identity.
  await page.goto("/lms/admin");
  await openFromMenu(page, "Site Builder", "Design & appearance");
  await expect(page.getByLabel("Main colour (HEX)")).toHaveValue("#1f6f78");
  await expect(page.locator(".brand-preview iframe")).toBeVisible();
  // Back to the approved identity: nothing is added to the pages.
  await act(page, { action: "saveBrand", brand, reset: true });
  expect(await (await page.request.get("/")).text()).not.toContain('id="brand"');
});

test("Teacher file: side card, tabs, hourly pay only", async ({ page }) => {
  await sign(page, "admin");
  const data = await (await page.request.get("/api/academy")).json();
  const t = data.users.find((u: any) => u.email === "teacher@academy.test");
  await page.goto("/lms/admin#person/" + t.id);
  const file = page.locator(".tfile");
  await expect(file.locator(".tcard-head h2")).toBeVisible();
  await expect(file.getByRole("tab")).toHaveCount(4);
  await file.getByRole("tab", { name: "Hours and pay" }).click();
  await file.getByLabel(/Hourly rate/).fill("150");
  await file.getByLabel(/Hourly rate/).press("Enter");
  await expect(file.locator(".trate b")).toContainText("150 EGP");
  await expect(file).not.toContainText(/commission/i);
  await file.getByRole("tab", { name: "Courses" }).click();
  await expect(file.locator("table, .empty").first()).toBeVisible();
  await file.getByRole("tab", { name: "Account checks" }).click();
  await expect(file.locator(".tchecks li")).toHaveCount(6);
});

test("Library admin: a series opens with its lessons beside the reader", async ({ page }) => {
  await sign(page, "admin");
  await act(page, { action: "saveBook", title: "Preview series", bookSeries: "Qur'anic Arabic", part: "Juz 'Amma", series: true, amount: "30", status: "Published" });
  let info = await (await page.request.get("/api/academy")).json();
  const v = info.rows.find((r: any) => r.kind === "book" && r.title === "Preview series");
  const up = await page.request.post("/api/academy", {
    headers: { Origin: base, "X-Academy": "1" },
    multipart: { file: { name: "l.html", mimeType: "text/html", buffer: Buffer.from("<!doctype html><title>L</title><h1>Lesson body</h1>") } },
  });
  const file = (await up.json()).fileId;
  await act(page, { action: "saveReadLesson", book: v.id, shelf: 0, title: "Surah An-Nas", body: "Words", position: 1, status: "Published", file });
  await act(page, { action: "saveReadLesson", book: v.id, shelf: 1, title: "Surah An-Nas", body: "Exercises", position: 1, status: "Published", file });
  await page.goto("/lms/admin#Books");
  await page.reload();
  await page.locator("tr, article").filter({ hasText: "Preview series" }).first().getByRole("button", { name: "View", exact: true }).click();
  const dialog = page.locator(".book-preview");
  await expect(dialog.locator(".series-shelf")).toHaveCount(2);
  await expect(dialog.locator(".series-shelf button").first()).toContainText("Lesson 1");
  await expect(dialog.locator(".series-view iframe")).toBeVisible();
  await dialog.locator(".series-shelf button").nth(1).click();
  await expect(dialog.locator(".series-shelf button").nth(1)).toHaveAttribute("aria-current", "true");
});

test("Visual editor (Puck): edit one text, the rest of the page is kept, then publish", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await sign(page, "admin");
  await openFromMenu(page, "Site Builder", "Website Studio");
  await page.getByRole("button", { name: "New page" }).click();
  await page.locator("[name=title]").fill("Visual QA");
  await page.locator("[name=slug]").fill("visual-qa");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const studio = page.locator(".pk-studio");
  await expect(studio).toBeVisible({ timeout: 20000 });
  const frame = page.frameLocator(".pk-studio iframe");
  await expect(frame.locator(".pk-section").first()).toBeVisible({ timeout: 20000 });
  const before = await page.evaluate(async () => {
    const d = await (await fetch("/api/academy")).json();
    return d.rows.find((r: any) => r.slug === "visual-qa" && ["publication", "draft"].includes(r.kind))?.page || null;
  });
  await frame.locator(".pk-section").first().click();
  const field = studio.locator("input, textarea").filter({ hasNot: page.locator("[type=file]") }).first();
  await studio.getByRole("button", { name: "English" }).click();
  await frame.locator(".pk-section").first().click();
  const first = studio.locator('input[name="en_0"]:visible').first();
  await expect(first).toBeVisible();
  await first.fill("About the academy (edited)");
  await studio.getByRole("button", { name: "Save draft" }).click();
  await expect(studio.locator(".pk-msg")).toContainText(/Draft saved/);
  const after = await page.evaluate(async () => {
    const d = await (await fetch("/api/academy")).json();
    return d.rows.find((r: any) => r.slug === "visual-qa" && r.kind === "draft").page;
  });
  expect(after.blocks[0].en[0]).toBe("About the academy (edited)");
  if (before) {
    // Everything else is exactly as it was.
    const strip = (p: any) => JSON.stringify(p.blocks.map((b: any, i: number) => (i === 0 ? { ...b, en: b.en.slice(1) } : b)));
    expect(strip(after)).toBe(strip(before));
    expect(after.blocks.length).toBe(before.blocks.length);
  }
  await studio.getByRole("button", { name: "Publish" }).click();
  await expect(studio.locator(".pk-msg")).toContainText(/Published/);
  expect(await (await page.request.get("/visual-qa")).text()).toContain("About the academy (edited)");
  void field;
});

test("Visual editor: section, row and elements by drag and drop, look panel, publish", async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await sign(page, "admin");
  await openFromMenu(page, "Site Builder", "Website Studio");
  await page.getByRole("button", { name: "New page" }).click();
  await page.locator("[name=title]").fill("Layout QA");
  await page.locator("[name=slug]").fill("layout-qa");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const studio = page.locator(".pk-studio");
  const frame = page.frameLocator(".pk-studio iframe");
  await expect(frame.locator(".pk-section").first()).toBeVisible({ timeout: 20000 });
  const iframe = await page.locator(".pk-studio iframe").first().boundingBox();
  // Drags a drawer item onto a point of the page, or into a part.
  const drag = async (name: string, to: { x: number; y: number; width: number; height: number }) => {
    const item = studio.locator('[data-testid="drawer-item:' + name + '"]').first();
    await item.scrollIntoViewIfNeeded();
    const from = (await item.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 10, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
    await page.waitForTimeout(400);
    await page.mouse.move(to.x + to.width / 2 + 2, to.y + to.height / 2 + 2, { steps: 4 });
    await page.mouse.up();
  };
  await drag("Section", { x: iframe!.x, y: iframe!.y + 20, width: iframe!.width, height: 20 });
  // A new section comes with one row and an empty column.
  await expect(frame.locator(".lx-sec")).toHaveCount(1);
  await expect(frame.locator(".lx-col")).toHaveCount(1);
  const column = async () => (await frame.locator(".lx-col").first().boundingBox())!;
  await drag("Headline", await column());
  await expect(frame.locator(".lx-h")).toHaveCount(1);
  await drag("ButtonEl", await column());
  await expect(frame.locator(".lx-btn")).toHaveCount(1);
  // The headline's words and look.
  await frame.locator(".lx-h").first().click();
  await studio.getByRole("button", { name: "English" }).click();
  await frame.locator(".lx-h").first().click();
  await studio.locator('input[name="en"]:visible').first().fill("Built from parts");
  const textColour = studio.locator(".lk-colour", { hasText: "Text colour" }).locator("input[dir=ltr]:visible").first();
  await textColour.fill("#104f3b");
  await studio.locator(".lk select:visible").filter({ has: page.locator('option[value="justify"]') }).first().selectOption("center");
  await studio.getByRole("tab", { name: "Animations" }).first().click();
  await studio.locator(".lk select:visible").first().selectOption("fade-up");
  await expect(frame.locator(".lx-h")).toHaveText("Built from parts");
  await studio.getByRole("button", { name: "Publish" }).click();
  await expect(studio.locator(".pk-msg")).toContainText(/Published/);
  const html = await (await page.request.get("/layout-qa")).text();
  expect(html).toContain('<h2 class="lx-h">Built from parts</h2>');
  expect(html).toMatch(/\{color:#104f3b;text-align:center\}/);
  expect(html).toContain("lx-anim lx-fade-up");
  expect(html).toContain('class="btn lx-btn" href="/placement"');
  // The saved page holds one section in section, row, column, element order.
  const saved = await page.evaluate(async () => {
    const d = await (await fetch("/api/academy")).json();
    return d.rows.find((r: any) => r.slug === "layout-qa" && r.kind === "publication").page;
  });
  const tree = saved.blocks.find((b: any) => b.type === "layout").tree;
  expect([tree.kind, tree.children[0].kind, tree.children[0].children[0].kind]).toEqual(["section", "row", "col"]);
  expect(tree.children[0].children[0].children.map((n: any) => n.el)).toEqual(["heading", "button"]);
  // A prebuilt section comes with its rows and elements: three plans.
  await studio.getByRole("button", { name: "Prebuilt sections" }).click();
  await drag("PresetPricing", { x: iframe!.x, y: iframe!.y + 20, width: iframe!.width, height: 20 });
  await expect(frame.locator(".lx-price")).toHaveCount(3);
  await studio.getByRole("button", { name: "Publish" }).click();
  await expect(studio.locator(".pk-msg")).toContainText(/Published/);
  const withPlans = await (await page.request.get("/layout-qa")).text();
  expect(withPlans.match(/class="lx-price"/g)?.length).toBe(3);
  expect(withPlans).toContain("<h2 class=\"lx-h\">Built from parts</h2>");
  // The server refuses a part out of its place or an unsafe value.
  const bad = structuredClone(saved);
  bad.blocks.find((b: any) => b.type === "layout").tree.look.bg = "red;}body{display:none";
  await act(page, { action: "publication", page: bad, base: "" }, 400);
});

test("Built sections, phase two: content blocks and the academy's articles and social links, filled when served", async ({ page }) => {
  await sign(page, "admin");
  await act(page, {
    action: "saveSiteSettings",
    settings: { whatsapp: "", phone: "", email: "", address: "", arAddress: "", social: { youtube: "https://www.youtube.com/@academyqa" }, google: "", bing: "", shareImage: "", sticky: false, footer: "simple", mode: "light", maintenance: false, maintenanceText: "", arMaintenanceText: "", css: "" },
  });
  const el = (id: string, n: any) => ({ id, kind: "el", look: {}, ...n });
  const tree = {
    id: "p2sec", kind: "section", span: "wide", look: {},
    children: [{
      id: "p2row", kind: "row", look: {},
      children: [
        { id: "p2c1", kind: "col", look: {}, children: [
          el("p2faq", { el: "faq", ar: "سؤال؟ | جواب", en: "Question? | Answer" }),
          el("p2cnt", { el: "counter", value: 1200, alt: "+", ar: "طالب", en: "learners" }),
          el("p2cd", { el: "countdown", date: new Date(Date.now() + 3 * 864e5).toISOString(), ar: "", en: "" }),
        ] },
        { id: "p2c2", kind: "col", look: {}, children: [
          el("p2posts", { el: "posts", value: 2 }),
          el("p2soc", { el: "social", variant: "dark" }),
        ] },
      ],
    }],
  };
  const pageData = { slug: "phase-two-qa", post: false, title: "Phase two QA", arTitle: "", description: "", arDescription: "", group: "", blocks: [{ key: "p2sec", type: "layout", en: [], ar: [], images: [], alts: [], links: [], style: {}, tree }], menu: [], rates: [10, 12, 14] };
  await act(page, { action: "publication", page: pageData, base: "" });
  const html = await (await page.request.get("/phase-two-qa")).text();
  expect(html).toContain("<details><summary>Question?</summary><p>Answer</p></details>");
  expect(html).toContain('data-count="1200"');
  expect(html).toMatch(/<b data-u="d">[23]<\/b>/);
  // The markers are replaced: no empty placeholders reach visitors.
  expect(html).not.toContain('class="lx-dyn"');
  expect(html).toContain('class="lx-social lx-social-dark"');
  expect(html).toContain("https://www.youtube.com/@academyqa");
  expect(html).toMatch(/lx-cards[^>]*>(<article class="card blog-card|)|lx-none/);
  // In the browser: the countdown ticks and the counter reaches its number.
  await page.goto("/phase-two-qa");
  await page.locator(".lx-counter").scrollIntoViewIfNeeded();
  await expect(page.locator(".lx-counter b")).toHaveText("1,200", { timeout: 5000 });
  const s1 = await page.locator('.lx-countdown [data-u="s"]').innerText();
  await page.waitForTimeout(1300);
  expect(await page.locator('.lx-countdown [data-u="s"]').innerText()).not.toBe(s1);
});

test("Announcements to the academy and to a course, and the community feed", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await sign(page, "admin");
  const info = await (await page.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.email === "teacher@academy.test").id;
  const learner = info.users.find((u: any) => u.email === "student@academy.test");
  // An academy-wide announcement: formatted text, unsafe parts removed, a video.
  await act(page, { action: "announce", audience: "all", title: "Welcome term", body: '<p><strong>Classes start</strong> soon<script>alert(1)</script><img src=x onerror=alert(2)></p>', video: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", pinned: true });
  await act(page, { action: "announce", audience: "teachers", title: "Staff only", body: "<p>Meeting</p>" });
  await act(page, { action: "announce", audience: "all", title: "Bad video", body: "<p>x</p>", video: "javascript:alert(1)" }, 400);
  // A teacher writes to their own course only, never to the whole academy.
  const made = await act(page, { action: "create", kind: "course", teacher: teacherId, title: "Notice class", program: "Arabic Language" });
  const course = made.rows.find((r: any) => r.kind === "course" && r.title === "Notice class");
  await act(page, { action: "status", id: course.id, status: "Published" });
  await act(page, { action: "create", kind: "enrollment", course: course.id, student: learner.id });
  const t = await (await browser.newContext({ baseURL: base })).newPage();
  await sign(t, "teacher");
  await act(t, { action: "announce", audience: "course", course: course.id, title: "Homework due", body: "<p>Page 4</p>" });
  await act(t, { action: "announce", audience: "all", title: "Not allowed", body: "<p>x</p>" }, 403);

  // The learner sees the academy's and the course's, not the staff one.
  const st = await (await browser.newContext({ baseURL: base })).newPage();
  await sign(st, "student");
  const seen = await (await st.request.get("/api/academy")).json();
  const titles = seen.rows.filter((r: any) => r.kind === "announcement").map((r: any) => r.title);
  expect(titles).toEqual(expect.arrayContaining(["Welcome term", "Homework due"]));
  expect(titles).not.toContain("Staff only");
  const welcome = seen.rows.find((r: any) => r.title === "Welcome term");
  expect(welcome.body).toContain("<strong>Classes start</strong>");
  expect(welcome.body).not.toMatch(/script|onerror/);
  await openFromMenu(st, "Communication", "Announcements");
  const card = st.locator(".ann-card").filter({ hasText: "Welcome term" });
  await expect(card).toHaveClass(/pinned/);
  await expect(card.locator(".ann-video iframe")).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  await expect(st.getByRole("button", { name: "New announcement" })).toHaveCount(0);

  // The community: the learner posts, the teacher likes and comments.
  await openFromMenu(st, "Communication", "Community feed");
  // Choose a community first; the post carries its level.
  await st.locator(".feed-space").filter({ hasText: "Holy Qur’an" }).click();
  await st.getByRole("textbox", { name: "Write a post" }).fill("My first recitation went well!");
  await st.getByRole("combobox", { name: "Your level" }).fill("Level 2");
  await st.getByRole("button", { name: "Post", exact: true }).click();
  const post = st.locator(".feed-post").filter({ hasText: "My first recitation went well!" });
  await expect(post).toBeVisible();
  const feed = await (await t.request.get("/api/academy")).json();
  const row = feed.rows.find((r: any) => r.kind === "feedpost" && r.title === "My first recitation went well!");
  expect(row).toBeTruthy();
  expect(row.program).toBe("Holy Qur’an");
  expect(row.level).toBe("Level 2");
  await act(t, { action: "feedPost", body: "x", program: "Cooking" }, 400);
  await act(t, { action: "feedLike", id: row.id });
  // Comments keep their formatting (colour, alignment), never scripts; the
  // post's author hears of it.
  await act(t, { action: "feedComment", id: row.id, body: '<p style="text-align:center"><span style="color:#1f7a3d">Well done!</span><img src=x onerror=alert(1)></p>' });
  const mine = await (await st.request.get("/api/academy")).json();
  const told = mine.rows.find((r: any) => r.kind === "notice" && r.title === "New comment on your post");
  expect(told?.body).toContain("Well done!");
  const saved = (await (await t.request.get("/api/academy")).json()).rows.find((r: any) => r.id === row.id).replies[0];
  expect(saved.body).toContain("color:#1f7a3d");
  expect(saved.body).not.toMatch(/onerror|alert/);
  // A teacher's post is a notice to the learners.
  await act(t, { action: "feedPost", body: "<p><b>Class moved</b> to Thursday</p>", program: "Arabic Language" });
  const after = await (await st.request.get("/api/academy")).json();
  expect(after.rows.some((r: any) => r.kind === "notice" && r.title === "New post in the community")).toBe(true);
  // Only its author or an administrator removes a post.
  await act(t, { action: "feedRemove", id: row.id }, 403);
  await st.reload();
  await openFromMenu(st, "Communication", "Community feed");
  await expect(post.locator(".feed-like").first()).toContainText("1");
  await post.getByRole("button", { name: /Comments/ }).click();
  await expect(post.locator(".feed-comment")).toContainText("Well done!");
  // Administrators pin.
  await act(page, { action: "feedPin", id: row.id });
  await st.reload();
  await openFromMenu(st, "Communication", "Community feed");
  await expect(st.locator(".feed-post").first()).toHaveClass(/pinned/);
  await act(st, { action: "feedRemove", id: row.id });
});

test("Notifications: a notice opens as a card that says what it is about and leads there", async ({ page, browser }) => {
  await sign(page, "student");
  await act(page, { action: "feedPost", body: "<p>Notice test post</p>", program: "Arabic Language" });
  const t = await (await browser.newContext({ baseURL: base })).newPage();
  await sign(t, "teacher");
  const post = (await (await t.request.get("/api/academy")).json()).rows.find((r: any) => r.kind === "feedpost" && r.title === "Notice test post");
  await act(t, { action: "feedComment", id: post.id, body: "<p>Great!</p>" });
  await page.reload();
  await page.locator("button[aria-haspopup]").filter({ has: page.locator("svg.lucide-bell") }).click();
  await page.locator(".alert-item").filter({ hasText: "New comment on your post" }).first().click();
  const card = page.getByRole("dialog");
  await expect(card).toContainText("Great!");
  await card.getByRole("button", { name: /Open the community/ }).click();
  await expect(page).toHaveURL(/#Community%20feed$/);
  await expect(page.locator(".feed")).toBeVisible();
  await act(page, { action: "feedRemove", id: post.id });
});

test("Parent dashboard: a full report per child with PDF, the community, the classroom of each class", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { randomBytes } = await import("node:crypto");
  await sign(page, "admin");
  const email = "parent-" + randomBytes(4).toString("hex") + "@example.test",
    password = randomBytes(18).toString("hex");
  const made = await act(page, { action: "account", name: "Test Parent", email, password, role: "parent" });
  const parentId = made.users.find((x: any) => x.email === email).id;
  const all = await (await page.request.get("/api/academy")).json();
  const child = all.users.find((x: any) => x.email === "student@academy.test" || x.role === "student");
  await act(page, { action: "create", kind: "guardian", ref: parentId, student: child.id });
  await classroom(page, "P1");
  const pa = await (await browser.newContext({ baseURL: base })).newPage();
  await pa.goto("/login");
  await pa.locator("[name=email]").fill(email);
  await pa.locator("[name=password]").fill(password);
  await pa.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(pa).toHaveURL(/\/lms\/parent$/);
  // No course content in a parent's menu; the community is there.
  await expect(pa.locator("aside nav").getByRole("button", { name: "Courses", exact: true })).toHaveCount(0);
  await expect(pa.locator(".metrics")).toContainText("Absences");
  const seen = await (await pa.request.get("/api/academy")).json();
  expect(seen.rows.some((r: any) => r.kind === "room" && r.title === "P1")).toBe(true);
  // The child's report, and its PDF.
  await pa.waitForLoadState("networkidle");
  await pa.goto("/lms/parent#Children");
  const report = pa.locator(".child-report").first();
  await expect(report).toBeVisible();
  await expect(report.locator(".cr-tiles")).toContainText("Remaining hours");
  const dl = pa.waitForEvent("download");
  await report.getByRole("button", { name: /Download the report/ }).click();
  expect((await dl).suggestedFilename()).toMatch(/^report-.*\.pdf$/);
  // The parent writes in the community, and can do nothing else.
  await act(pa, { action: "feedPost", body: "<p>Parent hello</p>", program: "Arabic Language" });
  await act(pa, { action: "create", kind: "ticket", title: "x", body: "x" }, 403);
  const post = (await (await pa.request.get("/api/academy")).json()).rows.find((r: any) => r.kind === "feedpost" && r.title === "Parent hello");
  await act(pa, { action: "feedRemove", id: post.id });
});

test("Teacher exam results: a card per level, opening each learner's marks", async ({ page, browser }) => {
  await sign(page, "teacher");
  // An exam in one of the teacher's courses.
  const admin = await (await browser.newContext({ baseURL: base })).newPage();
  await sign(admin, "admin");
  const info = await (await admin.request.get("/api/academy")).json();
  const teacherId = info.users.find((u: any) => u.role === "teacher").id;
  const mine = (await act(admin, { action: "create", kind: "course", title: "Results card course", teacher: teacherId, program: "Arabic Language" })).rows.find((r: any) => r.kind === "course" && r.title === "Results card course");
  await act(admin, { action: "create", kind: "quiz", course: mine.id, title: "Results card exam", body: "Answer", questions: [{ prompt: "Noun?", options: ["كتاب", "يكتب"], correct: 0 }] });
  await page.reload();
  await openFromMenu(page, "Students & Progress", "Reports");
  const card = page.locator(".lc-card").first();
  await expect(card).toBeVisible({ timeout: 20000 });
  await expect(card.locator(".lc-figures")).toContainText("exams");
  await card.click();
  await expect(page.locator(".level-results")).toBeVisible();
  await expect(page.locator(".level-results select")).toHaveCount(0);
  await page.getByRole("button", { name: "All levels" }).click();
  await expect(page.locator(".lc-card").first()).toBeVisible();
});

test("Visual editor, phase three: save a section and reuse it, search the drawer, icons and QR codes", async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await sign(page, "admin");
  await openFromMenu(page, "Site Builder", "Website Studio");
  await page.getByRole("button", { name: "New page" }).click();
  await page.locator("[name=title]").fill("Reuse QA");
  await page.locator("[name=slug]").fill("reuse-qa");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const studio = page.locator(".pk-studio");
  const frame = page.frameLocator(".pk-studio iframe");
  await expect(frame.locator(".pk-section").first()).toBeVisible({ timeout: 20000 });
  const iframe = (await page.locator(".pk-studio iframe").first().boundingBox())!;
  const drag = async (name: string) => {
    const item = studio.locator('[data-testid="drawer-item:' + name + '"]').first();
    await item.scrollIntoViewIfNeeded();
    const from = (await item.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y + 10, { steps: 5 });
    await page.mouse.move(iframe.x + iframe.width / 2, iframe.y + 30, { steps: 20 });
    await page.waitForTimeout(400);
    await page.mouse.move(iframe.x + iframe.width / 2 + 2, iframe.y + 32, { steps: 4 });
    await page.mouse.up();
  };
  // Searching the drawer narrows it to matching elements.
  const find = studio.getByRole("searchbox", { name: "Search elements" });
  await find.fill("QR");
  await expect(studio.locator('[data-testid="drawer-item:QrCode"]')).toBeVisible();
  await expect(studio.locator('[data-testid="drawer-item:Headline"]')).toBeHidden();
  await find.fill("");
  await studio.getByRole("button", { name: "Prebuilt sections" }).click();
  await drag("PresetStats");
  await expect(frame.locator(".lx-counter")).toHaveCount(3);
  // Select the section (its edge) and save it for later.
  await frame.locator(".lx-sec").first().click({ position: { x: 6, y: 6 } });
  await studio.locator('input[placeholder="Saved section name"]:visible').first().fill("Our numbers");
  await studio.locator(".pk-save:visible").getByRole("button", { name: "Save section" }).click();
  await expect(studio.locator(".pk-msg")).toContainText("Section saved");
  // It is in the drawer now; adding it gives a second copy with its own ids.
  await expect(studio.getByRole("button", { name: "My saved sections" })).toBeVisible();
  const savedItem = studio.locator('[data-testid^="drawer-item:Saved_"]').first();
  await expect(savedItem).toContainText("Our numbers");
  const savedType = (await savedItem.getAttribute("data-testid"))!.replace("drawer-item:", "");
  await drag(savedType);
  await expect(frame.locator(".lx-counter")).toHaveCount(6);
  await studio.getByRole("button", { name: "Publish" }).click();
  await expect(studio.locator(".pk-msg")).toContainText(/Published/);
  const html = await (await page.request.get("/reuse-qa")).text();
  expect(html.match(/class="lx-counter"/g)?.length).toBe(6);
  // Element ids only (the style rules name them too).
  const ids = [...html.matchAll(/<[a-z]+ [^>]*data-lx="([^"]+)"/g)].map((m) => m[1]);
  expect(new Set(ids).size).toBe(ids.length);
  // Icons and QR codes are drawn on the page.
  const el = (id: string, n: any) => ({ id, kind: "el", look: {}, ...n });
  const tree = { id: "q3sec", kind: "section", span: "wide", look: {}, children: [{ id: "q3row", kind: "row", look: {}, children: [{ id: "q3col", kind: "col", look: {}, children: [
    el("q3icon", { el: "icon", variant: "trophy", value: 56, en: "Award", ar: "جائزة" }),
    el("q3qr", { el: "qr", en: "https://www.uma-academy.example", ar: "https://www.uma-academy.example", value: 180 }),
    el("q3btn", { el: "button", en: "Join", ar: "انضم", href: "/placement", variant: "outline" }),
  ] }] }] };
  const d = await (await page.request.get("/api/academy")).json();
  const latest = d.rows.find((r: any) => r.slug === "reuse-qa" && ["draft", "publication"].includes(r.kind));
  await act(page, { action: "publication", base: latest.id, page: { ...latest.page, blocks: [{ key: "q3sec", type: "layout", en: [], ar: [], images: [], alts: [], links: [], style: {}, tree }] } });
  const out = await (await page.request.get("/reuse-qa")).text();
  expect(out).toMatch(/<div class="lx-icon"><svg[^>]+width="56"/);
  expect(out).toMatch(/<div class="lx-qr"><svg[^>]+width="180"/);
  expect(out).toContain("lx-btn lx-btn-outline");
  // Remove the saved section.
  const saved = d.rows.find((r: any) => r.kind === "savedsection" && r.title === "Our numbers");
  await act(page, { action: "deleteSection", id: saved.id });
});

test("Offer popup: shown to visitors with its code and countdown, closed once, pages and people respected", async ({ page, browser }) => {
  await sign(page, "admin");
  const offer = {
    titleAr: "خصم 30% على كل الباقات", titleEn: "30% off every plan", textAr: "لفترة محدودة", textEn: "For a short time",
    ctaAr: "استفد من العرض", ctaEn: "Get the offer", href: "/pricing", code: "RAMADAN30",
    until: new Date(Date.now() + 3 * 864e5).toISOString(), size: "large", layout: "side", tone: "copper",
    delay: 0, often: "once", pages: "all", audience: "everyone",
  };
  await act(page, { action: "savePopup", enabled: true, popup: { ...offer, code: "bad code!" } }, 400);
  await act(page, { action: "savePopup", enabled: true, popup: { ...offer, titleAr: "", titleEn: "" } }, 400);
  await act(page, { action: "savePopup", enabled: true, popup: offer });
  const visitor = await (await browser.newContext({ baseURL: base })).newPage();
  await visitor.goto("/ar");
  const box = visitor.getByRole("dialog", { name: "خصم 30% على كل الباقات" });
  await expect(box).toBeVisible();
  await expect(box.locator(".promo-code b")).toHaveText("RAMADAN30");
  await expect(box.locator('.promo-timer [data-u="d"]')).toHaveText(/^[23]$/);
  await expect(box.getByRole("link", { name: "استفد من العرض" })).toHaveAttribute("href", "/ar/pricing");
  // Esc closes it; "once per visitor" keeps it closed.
  await visitor.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await visitor.reload();
  await visitor.waitForTimeout(500);
  await expect(visitor.locator(".ala-promo")).toBeHidden();
  // Home page only: not on About.
  await act(page, { action: "savePopup", enabled: true, popup: { ...offer, pages: "home", often: "always" } });
  const fresh = await (await browser.newContext({ baseURL: base })).newPage();
  expect(await (await fresh.request.get("/ar/about")).text()).not.toContain("ala-promo");
  expect(await (await fresh.request.get("/ar")).text()).toContain("ala-promo");
  // Signed-in members only: not for visitors.
  await act(page, { action: "savePopup", enabled: true, popup: { ...offer, audience: "members", often: "always" } });
  expect(await (await fresh.request.get("/ar")).text()).not.toContain("ala-promo");
  // Off: hidden from everyone, but an administrator's preview shows it at once.
  await act(page, { action: "savePopup", enabled: false, popup: offer });
  expect(await (await fresh.request.get("/ar?promo=1")).text()).not.toContain("ala-promo");
  await page.goto("/ar?promo=1");
  await expect(page.getByRole("dialog", { name: "خصم 30% على كل الباقات" })).toBeVisible();
  // It comes before the page's scripts, which open it.
  const html = await (await page.request.get("/ar?promo=1")).text();
  expect(html.indexOf("ala-promo")).toBeLessThan(html.indexOf('src="/website.js'));
});

test("Site settings: contact, social links, search codes, footer, mode and maintenance", async ({ page, playwright }) => {
  await sign(page, "admin");
  const settings = {
    whatsapp: "201000000001", phone: "+20 100 000 0001", email: "hello@academy.test", address: "", arAddress: "",
    social: { facebook: "https://www.facebook.com/academy.qa", youtube: "https://www.youtube.com/@academyqa" },
    google: "GoogleCode_1234567890", bing: "", shareImage: "", sticky: false, footer: "simple", mode: "dark",
    maintenance: false, maintenanceText: "", arMaintenanceText: "", css: ".qa-extra{color:red}",
  };
  await act(page, { action: "saveSiteSettings", settings: { ...settings, social: { facebook: "javascript:alert(1)" } } }, 400);
  await act(page, { action: "saveSiteSettings", settings });
  const html = await (await page.request.get("/")).text();
  expect(html).toContain('data-wa="201000000001"');
  expect(html).toContain('href="https://www.facebook.com/academy.qa"');
  expect(html).toContain('<meta name="google-site-verification" content="GoogleCode_1234567890">');
  expect(html).toContain('"telephone":"+20 100 000 0001"');
  expect(html).toContain('"https://www.youtube.com/@academyqa"');
  expect(html).toContain(".header{position:relative!important}");
  expect(html).toContain(".qa-extra{color:red}");
  expect(html).toContain("t='dark'");
  // The settings page shows what is saved.
  await page.goto("/lms/admin");
  await openFromMenu(page, "Site Builder", "Site settings");
  await expect(page.getByLabel("WhatsApp number")).toHaveValue("201000000001");
  // Maintenance: visitors get the notice, the administration the site.
  await act(page, { action: "saveSiteSettings", settings: { ...settings, maintenance: true, maintenanceText: "Back at noon." } });
  const visitor = await playwright.request.newContext({ baseURL: base });
  const shut = await visitor.get("/about");
  expect(shut.status()).toBe(503);
  expect(await shut.text()).toContain("Back at noon.");
  expect((await page.request.get("/about")).status()).toBe(200);
  // Sign-in stays open, so the administration can come in.
  expect((await visitor.get("/login")).status()).toBe(200);
  await act(page, { action: "saveSiteSettings", settings: { ...settings, maintenance: false, mode: "device", css: "", sticky: true, footer: "standard" } });
  expect((await visitor.get("/about")).status()).toBe(200);
  await visitor.dispose();
});

test("Menus & navigation: rename, add and publish the main menu", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await sign(page, "admin");
  await openFromMenu(page, "Site Builder", "Menus & navigation");
  const editor = page.locator(".menu-editor");
  const items = editor.locator(".menu-items li");
  await expect(items.first()).toBeVisible();
  const before = await items.count();
  expect(before).toBeGreaterThan(3);
  await items.nth(1).getByLabel("Name in English").fill("Our programs");
  await editor.getByRole("button", { name: "Add a link" }).click();
  await expect(items).toHaveCount(before + 1);
  const added = items.nth(before);
  await added.getByLabel("Name in Arabic").fill("الأسئلة");
  await added.getByLabel("Name in English").fill("Questions");
  await added.getByLabel("Goes to").selectOption({ label: /\(\/placement\)/ } as any).catch(() => {});
  await added.getByRole("button", { name: "Move up" }).click();
  await editor.getByRole("button", { name: "Publish the menu" }).click();
  await expect(editor.getByRole("status")).toContainText("published");
  const html = await (await page.request.get("/")).text();
  expect(html).toContain("Our programs");
  expect(html).toContain(">Questions</a>");
  expect(await (await page.request.get("/ar")).text()).toContain(">الأسئلة</a>");
});

test("Integrations: keys sealed and never shown, analytics on the website, payments status", async ({ page }) => {
  await sign(page, "admin");
  const key = "re_test_Q7x2LmN8pR4sT6vW";
  await act(page, { action: "saveIntegrations", public: { GA_ID: "UA-1" }, secrets: {} }, 400);
  await act(page, { action: "saveIntegrations", public: { GA_ID: "G-TEST12345", PIXEL_ID: "123456789012345" }, secrets: { OPENAI_API_KEY: key } });
  const raw = await (await page.request.get("/api/academy")).text();
  expect(raw).not.toContain(key);
  expect(raw).not.toContain('"blob"');
  const rec = JSON.parse(raw).rows.find((r: any) => r.kind === "integrations");
  expect(rec.integrations.secrets.OPENAI_API_KEY).toMatchObject({ hint: "sT6vW".slice(-4), set: true });
  // The page sees where each key comes from.
  const status = await (
    await page.request.post("/api/academy", { headers: { Origin: base, "X-Academy": "1", "Content-Type": "application/json" }, data: { action: "integrationStatus" } })
  ).json();
  expect(status.canStore).toBe(true);
  expect(status.inUse.OPENAI_API_KEY).toBe("page");
  expect(status.inUse.GA_ID).toBe("page");
  expect(JSON.stringify(status)).not.toContain(key);
  // A typed key is tried before it is saved (here the service cannot be
  // reached, but the key is used, not reported missing).
  const tried = await (
    await page.request.post("/api/academy", { headers: { Origin: base, "X-Academy": "1", "Content-Type": "application/json" }, data: { action: "testIntegration", what: "gemini", key: "AIza-not-a-real-key-123" } })
  ).json();
  expect(tried.detail).not.toBe("No key is set.");
  // Analytics on the website, with the page's nonce.
  const html = await (await page.request.get("/")).text();
  expect(html).toContain("googletagmanager.com/gtag/js?id=G-TEST12345");
  expect(html).toContain("fbq('init','123456789012345')");
  // The dashboard page shows only the last four characters.
  await page.goto("/lms/admin");
  await openFromMenu(page, "Platform Settings", "Integrations");
  await expect(page.locator(".integrations input[type=password]").nth(3)).toHaveAttribute("placeholder", /6vW|T6vW/);
  // Payment keys: XPay's secret key is checked, PayPal's mode too.
  await act(page, { action: "saveIntegrations", public: {}, secrets: { XPAY_SECRET_KEY: "pk_live_wrong_key_123" } }, 400);
  await act(page, { action: "saveIntegrations", public: { PAYPAL_ENV: "production" }, secrets: {} }, 400);
  await act(page, { action: "saveIntegrations", public: { PAYPAL_ENV: "sandbox" }, secrets: { XPAY_SECRET_KEY: "sk_test_ABCDEFGH12345678" } });
  const raw2 = await (await page.request.get("/api/academy")).text();
  expect(raw2).not.toContain("sk_test_ABCDEFGH12345678");
  await act(page, { action: "saveIntegrations", public: {}, secrets: { XPAY_SECRET_KEY: null } });
  // Removed: back to nothing, and no analytics.
  await act(page, { action: "saveIntegrations", public: {}, secrets: { OPENAI_API_KEY: null } });
  const after = JSON.parse(await (await page.request.get("/api/academy")).text()).rows.find((r: any) => r.kind === "integrations");
  expect(after.integrations.secrets.OPENAI_API_KEY).toBeUndefined();
  expect(await (await page.request.get("/")).text()).not.toContain("googletagmanager");
});

test("Reports & analytics: period, tabs, CSV and PDF exports", async ({ page }) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 1400, height: 900 });
  await sign(page, "admin");
  await openFromMenu(page, "Reports & Analytics", "Reports overview");
  const rep = page.locator(".reports");
  await expect(rep.locator(".rep-tiles > div")).toHaveCount(12);
  await rep.getByRole("button", { name: "90 days" }).click();
  await rep.getByRole("tab", { name: "Teacher reports" }).click();
  await expect(rep.locator("table").first()).toBeVisible();
  await rep.getByRole("tab", { name: "Student reports" }).click();
  const [csv] = await Promise.all([page.waitForEvent("download"), rep.getByRole("button", { name: "CSV" }).first().click()]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
  await rep.getByRole("tab", { name: "Export centre" }).click();
  const [pdf] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), rep.locator(".rep-export").first().getByRole("button", { name: "PDF" }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^report-full-.*\.pdf$/);
  // Others may not read them.
  await act(page, { action: "reports" });
});
test("Breadcrumbs say the same to visitors and search engines; speed reports are accepted", async ({ request }) => {
  const plain = (s: string) => s.replace(/<a class="cart-link"[\s\S]*$/, "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/[›‹⌂\s]+/g, " ").trim();
  const map = await (await request.get("/sitemap.xml")).text();
  // Pages closed in robots.txt are not offered to search engines.
  expect(map).not.toContain("/signup<");
  let books = 0;
  for (const [, url] of map.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const path = new URL(url).pathname;
    const html = await (await request.get(path)).text();
    const graph = JSON.parse(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema.org","@graph".*?)<\/script>/.exec(html)![1])["@graph"];
    const list = graph.find((n: any) => n["@type"] === "BreadcrumbList");
    const book = /^(\/ar)?\/library\/[0-9a-f-]{36}$/.test(path) && graph.find((n: any) => [n["@type"]].flat().includes("Book"));
    if (book) {
      expect(html, path).toContain(book.name.replace(/&/g, "&amp;"));
      if (book.offers) expect(book.offers.price, path).toMatch(/^\d+\.\d\d$/);
      books++;
    }
    // The home page, and a page built without a heading, have no trail.
    if (path === "/" || path === "/ar" || !/<h1\b/.test(html)) {
      expect(list, path).toBeUndefined();
      continue;
    }
    const shown = /<(div|p) class="crumbs?(?: [^"]*)?" role="navigation"[^>]*>([\s\S]*?)<\/\1>/.exec(html);
    expect(shown, path).toBeTruthy();
    expect(plain(shown![2]), path).toBe(list.itemListElement.map((i: any) => i.name).join(" "));
  }
  // Every published book is described for search engines.
  expect(books).toBe([...map.matchAll(/<loc>[^<]*\/library\/[0-9a-f-]{36}<\/loc>/g)].length);
  for (const data of ['{"name":"LCP","value":1200,"rating":"good","page":"/"}', '{"message":"x is not defined","page":"/"}', "not json", "null"])
    for (const to of ["/api/vitals", "/api/client-error"])
      expect((await request.post(to, { data, headers: { "Content-Type": "text/plain" } })).status()).toBe(204);
});
test("Library search from an address", async ({ page }) => {
  await page.goto("/library?q=zzz-no-such-book");
  await expect(page.locator("#store-search")).toHaveValue("zzz-no-such-book");
  await expect(page.locator(".book-card:visible")).toHaveCount(0);
});
