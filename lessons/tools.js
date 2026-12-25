// Helpers for surah lessons (Node with Playwright):
//
//   node lessons/tools.js picture <surah-folder>
//       out/surah.jpg: the surah's name in Mushaf script, for the book's list.
//   node lessons/tools.js check <surah-folder>
//       Opens each built lesson, answers every exercise with its own key and
//       reports scores and page errors (all should be full marks, no errors).
//   node lessons/tools.js upload <surah-folder> <site> <admin-email>
//       Puts the four lessons in the series volume named in surah.json, in
//       place of the surah's "Coming soon" entry, with its picture and any
//       out/pages-<book>.pdf for Book view. The password is read from the
//       ADMIN_PASSWORD environment variable; SHARE may hold a preview share
//       token.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const BOOKS = [
  ["student", "Student Book"],
  ["workbook", "Workbook"],
  ["grammar", "Grammar Book"],
  ["irab", "I'rab Book"],
];
const [cmd, dir, site, email] = process.argv.slice(2);
if (!cmd || !dir) {
  console.log(fs.readFileSync(__filename, "utf8").split("\n").slice(0, 15).join("\n"));
  process.exit(1);
}
const folder = path.resolve(dir);
const meta = JSON.parse(fs.readFileSync(path.join(folder, "surah.json"), "utf8"));
const out = (f) => path.join(folder, "out", f);

async function picture(b) {
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  const q = new URLSearchParams({
    name: meta.seal_ar || meta.name_ar,
    number: String(meta.number),
    verses: String(meta.verses.length),
  });
  await p.goto("file://" + path.join(__dirname, "template", "surah-img.html") + "?" + q);
  await p.waitForTimeout(700);
  await p.screenshot({ path: out("surah.jpg"), type: "jpeg", quality: 90 });
  console.log("Picture:", out("surah.jpg"));
}

async function check(b) {
  let ok = true;
  for (const [book] of BOOKS) {
    if (!fs.existsSync(out(book + ".html"))) continue;
    const p = await b.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("file://" + out(book + ".html"));
    const r = await p.evaluate(() => {
      const $$ = (s, el = document) => [...el.querySelectorAll(s)];
      $$(".mcq").forEach((m) => {
        m.closest("section").classList.add("on");
        m.querySelectorAll(".opt")[+m.dataset.answer].click();
      });
      const scores = $$(".quiz .score").map((x) => x.querySelector(".got").textContent + "/" + x.querySelector(".of").textContent);
      const cls = $$(".classify").map((c) => {
        c.querySelectorAll(".cls-row").forEach((r) => (r.querySelector("select").value = r.dataset.key));
        c.querySelector(".check").click();
        return c.querySelector(".cls-score").textContent.replace(/\s/g, "");
      });
      const fill = $$(".fill").map((f) => {
        f.querySelectorAll("input").forEach((i) => (i.value = i.dataset.key));
        f.querySelector(".check-fill").click();
        return [...f.querySelectorAll(".mark")].filter((m) => m.textContent === "✓").length + "/" + f.querySelectorAll("input").length;
      });
      return { sections: $$("main section").length, scores, cls, fill };
    });
    const full = [...r.scores, ...r.cls, ...r.fill].every((x) => {
      const [a, b] = x.split("/");
      return a === b;
    });
    ok = ok && full && !errors.length;
    console.log(book.padEnd(9), JSON.stringify(r), errors.length ? "ERRORS " + errors.join(" | ") : "", full ? "" : "NOT FULL MARKS");
    await p.close();
  }
  if (!ok) process.exitCode = 1;
}

async function upload(b) {
  const password = process.env.ADMIN_PASSWORD;
  if (!site || !email || !password) throw new Error("Give the site, the admin email and ADMIN_PASSWORD");
  const ctx = await b.newContext({ baseURL: site });
  const p = await ctx.newPage();
  if (process.env.SHARE) await p.goto("/?_vercel_share=" + process.env.SHARE);
  await p.goto("/login");
  await p.locator("[name=email]").fill(email);
  await p.locator("[name=password]").fill(password);
  await p.getByRole("button", { name: "Sign in", exact: true }).click();
  await p.waitForURL(/\/lms\/admin/, { timeout: 30000 });
  const H = { Origin: new URL(site).origin, "X-Academy": "1" };
  const act = async (d) => {
    const r = await p.request.post("/api/academy", { headers: H, data: d });
    const j = await r.json();
    if (r.status() !== 200) throw new Error(d.action + ": " + JSON.stringify(j));
    return j;
  };
  const send = async (file, type) => {
    const r = await p.request.post("/api/academy", {
      headers: H,
      multipart: { file: { name: path.basename(file), mimeType: type, buffer: fs.readFileSync(file) } },
    });
    if (r.status() !== 200) throw new Error("upload " + file + ": " + r.status() + " " + (await r.text()));
    return (await r.json()).fileId;
  };
  const rows = async () => (await (await p.request.get("/api/academy")).json()).rows;
  const series = meta.series || "Qur'anic Arabic";
  const part = meta.volume_part || "Juz 'Amma";
  const vol = (await rows()).find(
    (r) => r.kind === "book" && r.format === "series" && r.bookSeries === series && r.part === part,
  );
  if (!vol) throw new Error("No series volume " + series + " · " + part + " (create it in Library first)");
  const position = Number(meta.lesson);
  const picture = fs.existsSync(out("surah.jpg")) ? await send(out("surah.jpg"), "image/jpeg") : undefined;
  const have = (await rows()).filter((r) => r.kind === "readlesson" && r.ref === vol.id);
  for (const [book, name] of BOOKS) {
    if (!fs.existsSync(out(book + ".html"))) continue;
    const shelf = (vol.shelves || []).findIndex((s) => s.en.toLowerCase() === name.toLowerCase());
    if (shelf < 0) throw new Error("The volume has no book named " + name);
    const old = have.find((r) => r.unitIndex === shelf && r.position === position);
    const file = await send(out(book + ".html"), "text/html");
    const pdf = fs.existsSync(out("pages-" + book + ".pdf")) ? await send(out("pages-" + book + ".pdf"), "application/pdf") : undefined;
    await act({
      action: "saveReadLesson",
      ...(old ? { id: old.id } : {}),
      book: vol.id,
      shelf,
      title: meta.title_en,
      titleAr: meta.title_ar,
      position,
      preview: !!meta.free,
      status: meta.status || "Published",
      file,
      cover: picture || old?.cover,
      pdf: pdf || old?.pdf,
    });
    console.log(name.padEnd(13), old ? "replaced lesson " + position : "added lesson " + position);
  }
  console.log("Volume:", site.replace(/\/$/, "") + "/library/" + vol.id);
}

(async () => {
  const b = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  try {
    if (cmd === "picture") await picture(b);
    else if (cmd === "check") await check(b);
    else if (cmd === "upload") await upload(b);
    else throw new Error("Unknown command " + cmd);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
