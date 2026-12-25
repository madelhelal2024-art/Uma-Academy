// A teacher's monthly pay statement as a PDF. The page is drawn as HTML in
// the browser (so Arabic names and course titles join and run right to
// left), captured as an image, and placed on an A4 PDF page.
import type { Row } from "../lib/domain";
import { PAY_CURRENCY } from "../lib/domain";
import { translate } from "./i18n";

export const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

const W = 794, // A4 at 96 dpi
  H = 1123;

function sheet(slip: Row, teacher: string) {
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString("en-GB", {
      timeZone: "Africa/Cairo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-GB", {
      timeZone: "Africa/Cairo",
      hour: "2-digit",
      minute: "2-digit",
    });
  const rows = (slip.classes || [])
    .map(
      (c, i) =>
        `<tr><td>${i + 1}</td><td dir="ltr">${day(c.start)} · ${time(c.start)}</td><td dir="auto">${esc(c.course || c.title)}</td><td>${c.minutes}</td><td>${c.present}/${c.marked}</td></tr>`,
    )
    .join("");
  // By contract: the basis, then every addition and deduction to the net.
  const ar = (t: string) => {
    const [name, times] = t.split(" × ");
    return translate("ar", name) + (times ? " × " + times : "");
  };
  const lines = slip.contract
    ? `<table style="margin-top:18px"><tbody>
        <tr><td>الأجر الأساسي · Basic pay</td><td dir="ltr">${slip.gross} ${PAY_CURRENCY}</td></tr>
        ${(slip.pay || []).map((l) => `<tr><td>${esc(ar(l.title))} · <span dir="ltr">${esc(l.title)}</span></td><td dir="ltr">${l.type === "bonus" ? "+" : "−"} ${l.amount} ${PAY_CURRENCY}</td></tr>`).join("")}
      </tbody></table>`
    : "";
  const el = a4Sheet();
  el.innerHTML = `
  <style>
    .ps-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #104f3b;padding-bottom:16px;margin-bottom:22px}
    .ps-head h1{margin:0;font-size:24px;color:#104f3b}
    .ps-head p{margin:4px 0 0;color:#626677}
    .ps-meta{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:0 0 20px}
    .ps-meta div{background:#f1f5e5;border-radius:10px;padding:10px 12px}
    .ps-meta small{display:block;color:#626677;font-size:12px}
    .ps-meta b{font-size:17px}
    table{width:100%;border-collapse:collapse;font-size:13px}
    th{background:#f2f1f4;text-align:right;padding:8px}
    td{border-bottom:1px solid #e2dfe3;padding:7px 8px}
    .ps-total{margin-top:18px;display:flex;justify-content:flex-end}
    .ps-total div{background:#104f3b;color:#fff;border-radius:12px;padding:12px 18px;font-size:18px;font-weight:bold}
    .ps-foot{margin-top:26px;color:#626677;font-size:12px;line-height:1.7}
  </style>
  <div class="ps-head">
    <div><h1>كشف مستحقات المعلم</h1><p>Teacher pay statement</p></div>
    <div style="text-align:left"><b>أكاديمية أمة</b><p>UMA Academy</p><p dir="ltr">www.uma-academy.example</p></div>
  </div>
  <div class="ps-meta">
    <div><small>المعلم · Teacher</small><b dir="auto">${esc(teacher)}</b></div>
    <div><small>الشهر · Month</small><b dir="ltr">${esc(slip.month)}</b></div>
    <div><small>الساعات · Hours</small><b dir="ltr">${slip.hours}</b></div>
    <div><small>${slip.contract ? esc(ar(slip.mode!)) + " · " + esc(slip.mode) : "سعر الساعة · Rate"}</small><b dir="ltr">${slip.rate} ${PAY_CURRENCY}</b></div>
  </div>
  <table>
    <thead><tr><th>#</th><th>التاريخ · Date</th><th>الدورة · Course</th><th>دقائق · Min</th><th>حضور · Present</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  ${lines}
  <div class="ps-total"><div>${slip.contract ? "الصافي" : "الإجمالي"} <span dir="ltr">${slip.amount} ${PAY_CURRENCY}</span> · <span dir="ltr">${slip.contract ? "Net" : "Total"}</span></div></div>
  ${slip.body ? `<p class="ps-foot" dir="auto">${esc(slip.body)}</p>` : ""}
  <p class="ps-foot">صدر هذا الكشف بعد مراجعة الإدارة واعتمادها${slip.respondedAt ? " بتاريخ " + day(slip.respondedAt) : ""}. · Issued after the administration's review.</p>`;
  return el;
}

// Any page drawn as HTML (Arabic included) as an A4 PDF: captured as an
// image and placed on as many pages as it needs. Base64 for email, Blob to
// download.
export async function pdfFromElement(el: HTMLElement, title: string) {
  document.body.appendChild(el);
  try {
    const [{ toJpeg }, { PDFDocument }] = await Promise.all([
      import("html-to-image"),
      import("pdf-lib"),
    ]);
    const height = Math.max(H, el.scrollHeight);
    // The sheet waits off screen; the copy that is drawn sits at the origin.
    const opts = {
      width: W,
      height,
      pixelRatio: 2,
      quality: 0.9,
      backgroundColor: "#fff",
      style: { position: "static", left: "0", top: "0", margin: "0" },
    };
    // A first pass makes sure fonts are in; the second is complete.
    await toJpeg(el, opts);
    const url = await toJpeg(el, opts);
    const bytes = Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0));
    const pdf = await PDFDocument.create();
    pdf.setTitle(title);
    const img = await pdf.embedJpg(bytes);
    const pageW = 595.28,
      pageH = 841.89,
      scale = pageW / W,
      total = height * scale;
    // A sliver past a page's end (rounding) does not start another page.
    for (let top = 0; top < total - 4; top += pageH) {
      const page = pdf.addPage([pageW, pageH]);
      page.drawImage(img, { x: 0, y: pageH - total + top, width: pageW, height: total });
    }
    const out = await pdf.save();
    let bin = "";
    for (let i = 0; i < out.length; i += 0x8000)
      bin += String.fromCharCode(...out.subarray(i, i + 0x8000));
    return { base64: btoa(bin), blob: new Blob([out as BlobPart], { type: "application/pdf" }) };
  } finally {
    el.remove();
  }
}
// A blank A4 sheet to draw on, off screen.
export function a4Sheet() {
  const el = document.createElement("div");
  el.dir = "rtl";
  el.style.cssText = `position:fixed;left:-10000px;top:0;width:${W}px;min-height:${H}px;background:#fff;color:#2f3640;font:14px Arial,Tahoma,sans-serif;padding:48px 54px;box-sizing:border-box`;
  return el;
}
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function payslipPdf(slip: Row, teacher: string) {
  return pdfFromElement(sheet(slip, teacher), "Pay statement " + slip.month);
}

export async function downloadPayslip(slip: Row, teacher: string) {
  const { blob } = await payslipPdf(slip, teacher);
  saveBlob(blob, "pay-statement-" + slip.month + ".pdf");
}

// A document of several A4 pages, each drawn on its own (nothing is cut in
// the middle of a row). Every element is one page, W x H.
export async function pdfFromPages(pages: HTMLElement[], title: string) {
  const [{ toJpeg }, { PDFDocument }] = await Promise.all([import("html-to-image"), import("pdf-lib")]);
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  const opts = { width: W, height: H, pixelRatio: 2, quality: 0.92, backgroundColor: "#fff", style: { position: "static", left: "0", top: "0", margin: "0" } };
  for (const el of pages) {
    document.body.appendChild(el);
    try {
      await toJpeg(el, opts);
      const url = await toJpeg(el, opts);
      const img = await pdf.embedJpg(Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0)));
      pdf.addPage([595.28, 841.89]).drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
    } finally {
      el.remove();
    }
  }
  const out = await pdf.save();
  return new Blob([out as BlobPart], { type: "application/pdf" });
}
export const A4 = { W, H };
