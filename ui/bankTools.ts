// Question bank helpers with no interface code: conversion to and from the
// quiz editor, CSV import and export, and printable exam papers.
import type { BankItem } from "../lib/bank.ts";
import type { EditableQuestion } from "./Quiz.tsx";

// Plain text as formatted text, for passages written before formatting.
const asHtml = (text: string) =>
  text
    ? "<p>" +
      text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br>") +
      "</p>"
    : "";

export function toEditable(q: BankItem): EditableQuestion {
  const base = {
    type: q.type,
    prompt: q.prompt,
    points: q.points,
    html: q.html,
  };
  if (q.type === "single" || q.type === "multiple")
    return {
      ...base,
      options: q.options || [],
      correct: q.correct ?? (q.type === "multiple" ? [] : -1),
    };
  if (q.type === "truefalse")
    return { ...base, options: [], correct: (q.correct as number) ?? -1 };
  if (q.type === "short")
    return {
      ...base,
      options: [],
      correct: -1,
      accepted: (q.accepted as string[]) || [],
    };
  if (q.type === "fill")
    return {
      ...base,
      options: [],
      correct: -1,
      blanks: (q.accepted as string[][]) || [],
    };
  if (q.type === "wordbank")
    return { ...base, options: [], correct: -1, answers: q.answers || [], distractors: q.distractors || [] };
  if (q.type === "matching")
    return { ...base, options: [], correct: -1, pairs: q.pairs || [] };
  if (q.type === "ordering")
    return { ...base, options: [], correct: -1, items: q.items || [] };
  return { ...base, options: [], correct: -1 };
}
const clean = (v: string[] = []) => v.map((x) => x.trim()).filter(Boolean);
// The bank stores what the server's quiz rules take as input.
export function fromEditable(
  q: EditableQuestion,
  meta: Omit<BankItem, "type" | "prompt" | "points">,
): BankItem {
  const type = q.type ?? "single";
  const out: BankItem = {
    ...meta,
    type,
    prompt: q.prompt,
    points: q.points ?? 1,
    html: q.html,
  };
  if (type === "single" || type === "multiple") {
    out.options = q.options;
    out.correct = q.correct;
  } else if (type === "truefalse") out.correct = q.correct;
  else if (type === "short") out.accepted = clean(q.accepted);
  else if (type === "fill")
    out.accepted = (q.blanks || []).map((b) => clean(b));
  else if (type === "matching") out.pairs = q.pairs;
  else if (type === "ordering") out.items = q.items;
  else if (type === "wordbank") {
    out.answers = (q.answers || []).map((x) => x.trim());
    out.distractors = clean(q.distractors);
  }
  return out;
}
// What the quiz create action takes.
export function quizPayload(q: BankItem) {
  const { type, prompt, points } = q;
  // Formatting, the reading passage, the recording and the picture go with
  // the question into the quiz.
  const base = {
    type,
    prompt,
    points,
    html: q.html,
    passage: q.passageHtml || asHtml(q.passage || ""),
    audio: q.audio,
    image: q.image,
  };
  if (type === "single" || type === "multiple")
    return { ...base, options: q.options, correct: q.correct };
  if (type === "truefalse") return { ...base, correct: q.correct };
  if (type === "short" || type === "fill")
    return { ...base, accepted: q.accepted };
  if (type === "matching") return { ...base, pairs: q.pairs };
  if (type === "ordering") return { ...base, items: q.items };
  if (type === "wordbank") return { ...base, answers: q.answers, distractors: q.distractors };
  return base;
}

// ——— CSV ———
export const csvColumns = [
  "type",
  "prompt",
  "option1",
  "option2",
  "option3",
  "option4",
  "option5",
  "option6",
  "correct",
  "accepted",
  "points",
  "difficulty",
  "bloom",
  "tags",
  "explanation",
  "hint",
  "passage",
  "audio",
  "image",
];
const cell = (v: unknown) => {
  const s = String(v ?? "");
  // A leading = + - @ would run as a formula in a spreadsheet.
  const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
  return /[",\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
};
export function toCsv(items: BankItem[]) {
  const rows = items.map((q) => {
    let options: string[] = [],
      correct = "",
      accepted = "";
    if (q.type === "single" || q.type === "multiple") {
      options = q.options || [];
      correct = (Array.isArray(q.correct) ? q.correct : [q.correct])
        .map((n) => Number(n) + 1)
        .join("|");
    } else if (q.type === "truefalse")
      correct = q.correct === 0 ? "true" : "false";
    else if (q.type === "short") accepted = (q.accepted as string[]).join("|");
    else if (q.type === "fill")
      accepted = (q.accepted as string[][]).map((b) => b.join("|")).join(";");
    else if (q.type === "matching")
      options = (q.pairs || []).map((p) => p.left + " = " + p.right);
    else if (q.type === "ordering") options = q.items || [];
    else if (q.type === "wordbank") {
      accepted = (q.answers || []).join(";");
      options = q.distractors || [];
    }
    return [
      q.type,
      q.prompt,
      ...Array.from({ length: 6 }, (_, i) => options[i] ?? ""),
      correct,
      accepted,
      q.points,
      q.difficulty,
      q.bloom,
      q.tags.join(", "),
      q.explanation,
      q.hint,
      q.passage,
      q.audio || "",
      q.image || "",
    ]
      .map(cell)
      .join(",");
  });
  return "\uFEFF" + [csvColumns.join(","), ...rows].join("\r\n") + "\r\n";
}
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
const truthy = (v: string) => /^(true|t|1|صح|صحيح|yes)$/i.test(v.trim());
const unformula = (v: string) => (/^'[=+\-@]/.test(v) ? v.slice(1) : v);
// Questions as the bank editor would send them; the server checks each one.
export function fromCsv(text: string): any[] {
  const [head, ...rows] = parseCsv(text);
  if (!head) return [];
  const at = (name: string) =>
    head.findIndex((h) => h.trim().toLowerCase() === name);
  const get = (r: string[], name: string) =>
    unformula((r[at(name)] ?? "").trim());
  return rows.map((r) => {
    const type = get(r, "type") || "single";
    const options = [1, 2, 3, 4, 5, 6]
      .map((n) => get(r, "option" + n))
      .filter(Boolean);
    const q: any = {
      type,
      prompt: get(r, "prompt"),
      points: get(r, "points") || 1,
      difficulty: get(r, "difficulty"),
      bloom: get(r, "bloom"),
      tags: get(r, "tags"),
      explanation: get(r, "explanation"),
      hint: get(r, "hint"),
      passage: get(r, "passage"),
      audio: get(r, "audio"),
      image: get(r, "image"),
    };
    const correct = get(r, "correct"),
      accepted = get(r, "accepted");
    if (type === "single") {
      q.options = options;
      q.correct = Number(correct) - 1;
    } else if (type === "multiple") {
      q.options = options;
      q.correct = correct
        .split("|")
        .filter(Boolean)
        .map((n) => Number(n) - 1);
    } else if (type === "truefalse") q.correct = truthy(correct) ? 0 : 1;
    else if (type === "short") q.accepted = accepted.split("|");
    else if (type === "fill")
      q.accepted = accepted.split(";").map((b) => b.split("|"));
    else if (type === "matching")
      q.pairs = options.map((o) => {
        const [left, ...right] = o.split("=");
        return { left: left.trim(), right: right.join("=").trim() };
      });
    else if (type === "ordering") q.items = options;
    else if (type === "wordbank") {
      q.answers = accepted.split(";").map((w) => w.trim());
      q.distractors = options;
    }
    return q;
  });
}

// ——— Exam papers ———
export type PaperSettings = {
  title: string;
  school: string;
  subject: string;
  grade: string;
  date: string;
  duration: string;
  total: number;
  versions: number;
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
  answerKey: boolean;
  bubbleSheet: boolean;
  hints: boolean;
  template: "formal" | "modern" | "quick";
  accent: string;
  dir: "rtl" | "ltr";
  labels: Record<string, string>;
};
const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
// A seeded shuffle, so each version is stable while the page is open.
function seeded(seed: number) {
  let x = seed || 1;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}
function shuffle<T>(list: T[], rand: () => number) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const letters = {
  rtl: ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"],
  ltr: ["A", "B", "C", "D", "E", "F", "G", "H"],
};
// Marks scaled to the paper's total, in halves.
export function scaleMarks(points: number[], total: number) {
  const sum = points.reduce((a, b) => a + b, 0) || 1;
  return points.map((p) => Math.round(((p * total) / sum) * 2) / 2);
}
export function examPaper(items: BankItem[], s: PaperSettings, seed: number) {
  const L = s.labels,
    abc = letters[s.dir];
  const versions = Array.from({ length: s.versions }, (_, v) => {
    const rand = seeded(seed + v * 7919);
    const order = s.shuffleQuestions ? shuffle(items, rand) : items;
    return order.map((q) => {
      let options = q.options || [];
      let correct = q.correct;
      if ((q.type === "single" || q.type === "multiple") && s.shuffleAnswers) {
        const idx = shuffle(
          options.map((_, i) => i),
          rand,
        );
        options = idx.map((i) => q.options![i]);
        correct = Array.isArray(q.correct)
          ? q.correct.map((c) => idx.indexOf(c)).sort()
          : idx.indexOf(q.correct as number);
      }
      const right =
        q.type === "matching"
          ? shuffle(
              (q.pairs || []).map((p) => p.right),
              rand,
            )
          : [];
      const ordering =
        q.type === "ordering" ? shuffle(q.items || [], rand) : [];
      return { q, options, correct, right, ordering };
    });
  });
  const marks = scaleMarks(
    items.map((q) => q.points),
    s.total,
  );
  const markOf = new Map(items.map((q, i) => [q.id, marks[i]]));
  const header = (v: number) =>
    '<header class="paper-head"><div><b>' +
    esc(s.school) +
    "</b><span>" +
    esc(s.subject) +
    (s.grade ? " · " + esc(s.grade) : "") +
    "</span></div><h1>" +
    esc(s.title) +
    (s.versions > 1 ? " — " + esc(L.version) + " (" + abc[v] + ")" : "") +
    "</h1><div><span>" +
    esc(L.date) +
    ": " +
    esc(s.date) +
    "</span><span>" +
    esc(L.duration) +
    ": " +
    esc(s.duration) +
    "</span><span>" +
    esc(L.total) +
    ": " +
    s.total +
    "</span></div></header><div class='student'><span>" +
    esc(L.name) +
    ": ..............................</span><span>" +
    esc(L.cls) +
    ": ..............</span><span>" +
    esc(L.score) +
    ": ........ / " +
    s.total +
    "</span></div>";
  const body = (list: (typeof versions)[number]) => {
    const shown = new Set<string>();
    return list
      .map(({ q, options, right, ordering }, n) => {
        let html = "";
        if (q.passage && !shown.has(q.passage)) {
          shown.add(q.passage);
          html +=
            '<div class="passage" dir="auto">' +
            esc(q.passage).replace(/\n/g, "<br>") +
            "</div>";
        }
        html +=
          '<section class="q"><div class="qh"><b>' +
          (n + 1) +
          '.</b> <span dir="auto">' +
          esc(q.prompt).replace(/___/g, "<u>&emsp;&emsp;&emsp;&emsp;</u>") +
          "</span><em>(" +
          markOf.get(q.id) +
          " " +
          esc(L.marks) +
          ")</em></div>" +
          (q.image && /^https:\/\//.test(q.image)
            ? '<img class="qimg" src="' + esc(q.image) + '" alt="">'
            : "");
        if (q.type === "single" || q.type === "multiple")
          html +=
            '<ol class="opts">' +
            options
              .map(
                (o, i) =>
                  "<li><i>" +
                  abc[i] +
                  '</i> <span dir="auto">' +
                  esc(o) +
                  "</span></li>",
              )
              .join("") +
            "</ol>";
        else if (q.type === "truefalse")
          html +=
            '<p class="tf">( &nbsp; ) ' +
            esc(L.true) +
            " &emsp; ( &nbsp; ) " +
            esc(L.false) +
            "</p>";
        else if (q.type === "matching")
          html +=
            '<table class="match"><tr><td><ol>' +
            (q.pairs || [])
              .map((p) => '<li dir="auto">' + esc(p.left) + " ( &nbsp; )</li>")
              .join("") +
            '</ol></td><td><ol type="a">' +
            right
              .map(
                (r, i) =>
                  '<li dir="auto"><i>' + abc[i] + "</i> " + esc(r) + "</li>",
              )
              .join("") +
            "</ol></td></tr></table>";
        else if (q.type === "ordering")
          html +=
            '<ul class="order">' +
            ordering
              .map((o) => '<li dir="auto">( &nbsp; ) ' + esc(o) + "</li>")
              .join("") +
            "</ul>";
        else if (q.type === "wordbank")
          // The words in a box above the sentence; the learner writes each
          // in its blank on paper.
          html +=
            '<p class="bank">' +
            [...(q.answers || []), ...(q.distractors || [])]
              .map((w) => '<span dir="auto">' + esc(w) + "</span>")
              .sort()
              .join(" ") +
            "</p>";
        else if (q.type === "short") html += '<div class="lines one"></div>';
        else if (q.type === "essay") html += '<div class="lines"></div>';
        if (s.hints && q.hint)
          html +=
            '<p class="hint" dir="auto">' +
            esc(L.hint) +
            ": " +
            esc(q.hint) +
            "</p>";
        return html + "</section>";
      })
      .join("");
  };
  const keyText = (x: (typeof versions)[number][number]) => {
    const { q, correct, right, ordering } = x;
    if (q.type === "single") return abc[correct as number];
    if (q.type === "multiple")
      return (correct as number[]).map((c) => abc[c]).join("، ");
    if (q.type === "truefalse") return q.correct === 0 ? L.true : L.false;
    if (q.type === "short") return (q.accepted as string[]).join(" / ");
    if (q.type === "fill")
      return (q.accepted as string[][]).map((b) => b.join(" / ")).join(" · ");
    if (q.type === "wordbank") return (q.answers || []).join(" · ");
    if (q.type === "matching")
      return (q.pairs || [])
        .map((p, i) => i + 1 + "→" + abc[right.indexOf(p.right)])
        .join("  ");
    if (q.type === "ordering")
      return (q.items || []).map((it) => ordering.indexOf(it) + 1).join(" → ");
    return L.teacher;
  };
  const sheet = (list: (typeof versions)[number], v: number) =>
    '<div class="page bubbles">' +
    header(v) +
    "<h2>" +
    esc(L.sheet) +
    "</h2><table>" +
    list
      .map(({ q, options }, n) =>
        q.type === "single" || q.type === "multiple" || q.type === "truefalse"
          ? "<tr><th>" +
            (n + 1) +
            "</th><td>" +
            (q.type === "truefalse"
              ? [L.true, L.false]
              : options.map((_, i) => abc[i])
            )
              .map((x) => '<span class="bubble">' + esc(x) + "</span>")
              .join("") +
            "</td></tr>"
          : "",
      )
      .join("") +
    "</table></div>";
  const key = (list: (typeof versions)[number], v: number) =>
    '<div class="page key"><h2>' +
    esc(L.key) +
    (s.versions > 1 ? " — " + esc(L.version) + " (" + abc[v] + ")" : "") +
    "</h2><table>" +
    list
      .map(
        (x, n) =>
          "<tr><th>" +
          (n + 1) +
          '</th><td dir="auto">' +
          esc(keyText(x)) +
          (x.q.explanation
            ? '<small dir="auto">' + esc(x.q.explanation) + "</small>"
            : "") +
          "</td><td>" +
          markOf.get(x.q.id) +
          "</td></tr>",
      )
      .join("") +
    "</table></div>";
  const pages = versions
    .map(
      (list, v) =>
        '<div class="page">' +
        header(v) +
        body(list) +
        "</div>" +
        (s.bubbleSheet ? sheet(list, v) : "") +
        (s.answerKey ? key(list, v) : ""),
    )
    .join("");
  const accent = /^#[0-9a-f]{6}$/i.test(s.accent) ? s.accent : "#104f3b";
  return (
    '<!doctype html><html dir="' +
    s.dir +
    '" lang="' +
    (s.dir === "rtl" ? "ar" : "en") +
    '"><head><meta charset="utf-8"><title>' +
    esc(s.title) +
    "</title><style>" +
    paperCss(accent, s.template) +
    '</style></head><body class="' +
    s.template +
    '"><div class="tools"><button onclick="print()">' +
    esc(L.print) +
    "</button></div>" +
    pages +
    "</body></html>"
  );
}
function paperCss(accent: string, template: string) {
  return `
@page{size:A4;margin:14mm}
*{box-sizing:border-box}
body{font:15px/1.7 Arial,Tahoma,sans-serif;color:#1f2933;margin:0;background:#eef0f3}
.tools{position:sticky;top:0;padding:10px;text-align:center;background:#fff;border-bottom:1px solid #ddd}
.tools button{font:inherit;font-weight:700;padding:8px 22px;border:0;border-radius:8px;background:${accent};color:#fff;cursor:pointer}
.page{background:#fff;width:210mm;min-height:297mm;margin:16px auto;padding:14mm;page-break-after:always;box-shadow:0 3px 14px #0001}
.paper-head{display:grid;grid-template-columns:1fr 2fr 1fr;gap:10px;align-items:center;border:2px solid ${accent};border-radius:${template === "formal" ? "0" : "12px"};padding:10px 14px}
.paper-head div{display:flex;flex-direction:column;font-size:13px}
.paper-head h1{margin:0;text-align:center;font-size:20px;color:${accent}}
.student{display:flex;justify-content:space-between;margin:12px 0 18px;font-size:14px}
.q{break-inside:avoid;margin:0 0 16px;${template === "modern" ? `border-inline-start:4px solid ${accent};padding-inline-start:10px;` : ""}}
.qh{display:flex;gap:6px;align-items:baseline}.qh span{flex:1}.qh em{font-style:normal;font-size:12px;color:#555;white-space:nowrap}
.opts{list-style:none;padding:0;margin:6px 0;display:grid;grid-template-columns:1fr 1fr;gap:4px 20px}
.opts i,.match i{font-style:normal;font-weight:700;color:${accent};margin-inline-end:6px}
.tf{margin:6px 0}.bank{border:1.5px dashed #999;border-radius:8px;padding:8px 10px;display:flex;flex-wrap:wrap;gap:8px 14px}.bank span{font-weight:bold}.order{list-style:none;padding:0}
.match{width:100%}.match td{vertical-align:top;width:50%}
.lines{height:110px;background:repeating-linear-gradient(transparent 0 26px,#c9ced6 26px 27px)}.lines.one{height:54px}
.passage{border:1px dashed ${accent};border-radius:8px;padding:10px 12px;margin:0 0 12px;background:#fafcf6}
.hint{font-size:12px;color:#666;margin:4px 0}
.qimg{display:block;max-width:60%;max-height:180px;margin:6px auto;border-radius:6px}
h2{color:${accent};font-size:18px}
.key table,.bubbles table{width:100%;border-collapse:collapse}
.key th,.key td,.bubbles th,.bubbles td{border:1px solid #d5d9df;padding:6px 8px;text-align:start;vertical-align:top}
.key small{display:block;color:#555;margin-top:3px}
.bubble{display:inline-grid;place-items:center;min-width:28px;height:28px;border:1.5px solid #333;border-radius:50%;margin:2px 6px;font-size:12px;padding:0 4px}
body.quick .page{min-height:auto}body.quick .q{margin-bottom:10px}
@media print{body{background:#fff}.tools{display:none}.page{margin:0;box-shadow:none;width:auto;min-height:auto;padding:0}}
`;
}
