// Wide logos and the sharing picture, drawn with the local browser. Run from the repository root.
import { createRequire } from "node:module"; import fs from "node:fs";
const { chromium } = createRequire(import.meta.url)("@playwright/test");
const logo = "data:image/png;base64," + fs.readFileSync("public/brand/mark-color.png", "base64");
const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const css = `<style>@import url("https://fonts.googleapis.com/css2?family=Cairo:wght@600;800&family=Marcellus&display=block");*{margin:0;box-sizing:border-box}body{background:transparent}
.w{display:flex;align-items:center}.e{font-family:Marcellus,serif;letter-spacing:.06em;line-height:1}.a{font-family:Cairo;font-weight:800;line-height:1.35}</style>`;
async function draw(file, w, h, html, clear = true) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(css + html, { waitUntil: "networkidle" }); await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: file, omitBackground: clear }); await p.close();
}
const wide = (h, c, g) => `<div class="w" style="height:${h}px;gap:${h * 0.1}px"><img src="${logo}" style="height:${h}px;margin:0 -${h * 0.13}px"><div style="color:${c};padding-left:${h * 0.12}px"><div class="e" style="font-size:${h * 0.36}px;white-space:nowrap">UMA ACADEMY</div><div class="a" style="font-size:${h * 0.3}px;color:${g}" dir="rtl">أكاديمية أمة</div></div></div>`;
await draw("public/v18/logo.png", 452, 100, wide(100, "#0b3d2e", "#7d6114"));
await draw("public/brand/logo-white-wide.png", 1786, 400, wide(400, "#ffffff", "#e1cc7f"));
await draw("public/og-default.png", 1200, 630, `<div class="w" style="width:1200px;height:630px;background:linear-gradient(135deg,#0b3d2e,#14553f);justify-content:center;gap:40px"><img src="${logo}" style="height:430px"><div style="color:#fff"><div class="e" style="font-size:84px">UMA ACADEMY</div><div class="a" style="font-size:84px;color:#e1cc7f">أكاديمية أمة</div></div></div>`, false);
await b.close();
