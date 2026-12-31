// The level certificate: the academy's own frame, with the learner's name,
// level, mark and grade written on it in the browser (so Arabic joins and
// runs right to left), then placed on A4 pages lying on their side.
import type { Row } from "../lib/domain";
import { translate } from "./i18n";
import { esc, saveBlob } from "./payslip";

const W = 1123, H = 794, FRAME = 632;
const ar = (v?: string) => translate("ar", v || "");
const dateAr = (v?: string) => (v ? new Date(v + "T12:00:00Z").toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "long", year: "numeric" }) : "");

function page(c: Row, name: string) {
  const el = document.createElement("div");
  el.dir = "rtl";
  el.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;height:${H}px;background:#fdf8ed;color:#1b1d22;font:21px Tahoma,Arial,sans-serif`;
  const arabic = c.program === "Arabic Language",
    level = c.level?.startsWith("Level ") ? c.level.slice(6) : "التمهيدي",
    program = arabic ? "برنامج تعليم اللغة العربية للناطقين بغيرها" : "برنامج " + ar(c.program);
  // Long names get smaller letters rather than a second line.
  const size = Math.max(20, Math.min(34, Math.floor(1050 / Math.max(name.length, 1))));
  el.innerHTML = `
  <div style="position:absolute;inset:${(H - FRAME) / 2}px 0 auto 0;height:${FRAME}px">
    <img src="/certificate-frame.jpg" alt="" style="position:absolute;inset:0;width:${W}px;height:${FRAME}px;max-width:none">
    <div style="position:absolute;top:283px;left:150px;right:150px;text-align:center;line-height:1.75">
      <div>يسرُّ أكاديمية أُمَّة الدولية أن تمنح هذه الشهادة لـ</div>
      <div style="display:flex;justify-content:center;align-items:baseline;gap:12px;margin:2px 0 6px"><b style="font-size:23px">الطالب/ة:</b><b dir="auto" style="font-size:${size}px;color:#104d3a;border-bottom:2px solid #c9a452;min-width:420px;line-height:1.5">${esc(name)}</b></div>
      <div>بمناسبة اجتياز المستوى (<b>${esc(level)}</b>) من ${esc(program)} بنجاح،</div>
      <div>وإتمام المتطلبات التعليمية المقررة، بنسبة نجاح قدرها (<b dir="ltr">${esc(c.score)}%</b>)، وبتقدير (<b>${esc(ar(c.category))}</b>).</div>
      <div style="font-size:18px;margin-top:4px">وذلك تقديرًا للجهد والمثابرة، وتشجيعًا على مواصلة ${arabic ? "مسيرة تعلُّم اللغة العربية" : "مسيرة التعلُّم"}.</div>
      <div style="font-size:18px">مع خالص الدعوات بدوام التوفيق والسداد.</div>
    </div>
    <div style="position:absolute;top:528px;left:240px;right:240px;display:flex;justify-content:space-between;font-size:17px">
      <span>التوقيع <span style="display:inline-block;width:170px;border-bottom:1.5px solid #c9a452"></span></span>
      <span>التاريخ <b>${esc(dateAr(c.start))}</b></span>
    </div>
    <div dir="ltr" style="position:absolute;top:560px;left:0;right:0;text-align:center;font-size:11px;color:#5b5648">${esc(c.number)}</div>
  </div>`;
  return el;
}
export async function certificatesPdf(list: { c: Row; name: string }[], progress?: (n: number) => void) {
  const [{ toJpeg }, { PDFDocument }] = await Promise.all([import("html-to-image"), import("pdf-lib")]);
  const pdf = await PDFDocument.create();
  pdf.setTitle(list.length === 1 ? list[0].c.number! : "Certificates");
  const opts = { width: W, height: H, pixelRatio: 2, quality: 0.88, backgroundColor: "#fdf8ed", style: { position: "static", left: "0", top: "0", margin: "0" } };
  for (const [i, { c, name }] of list.entries()) {
    const el = page(c, name);
    document.body.appendChild(el);
    try {
      await el.querySelector("img")!.decode();
      // A first pass brings the frame in; later pages find it ready.
      if (!i) await toJpeg(el, opts);
      const url = await toJpeg(el, opts);
      const img = await pdf.embedJpg(Uint8Array.from(atob(url.split(",")[1]), (x) => x.charCodeAt(0)));
      pdf.addPage([841.89, 595.28]).drawImage(img, { x: 0, y: 0, width: 841.89, height: 595.28 });
    } finally {
      el.remove();
    }
    progress?.(i + 1);
  }
  const out = await pdf.save();
  let bin = "";
  for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode(...out.subarray(i, i + 0x8000));
  return { base64: btoa(bin), blob: new Blob([out as BlobPart], { type: "application/pdf" }) };
}
export async function downloadCertificates(list: { c: Row; name: string }[], file?: string, progress?: (n: number) => void) {
  const { blob } = await certificatesPdf(list, progress);
  saveBlob(blob, (file || list[0].c.number) + ".pdf");
}
