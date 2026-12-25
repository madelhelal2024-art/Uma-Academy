"use client";
// Two facing pages of the printed Madani mushaf (King Fahd Complex font,
// 15 lines), as in an open mushaf: the odd page on the right. Each word is
// HTML text in that page's font, so it can be tapped to highlight, hide or
// mark an error, like the plain-text view.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { MPage, MWord } from "../../lib/mushaf";

type Sura = { n: number; name: string; tname: string; ayas: number };
const FONT_BASE = "https://verses.quran.com/fonts/quran/hafs/v1/woff2/p";
// The colour tajweed mushaf's fonts (COLRv1: the colours are in the font).
const TAJWEED_BASE = "https://verses.quran.com/fonts/quran/hafs/v4/colrv1/woff2/p";
export const fontFamily = (p: number, tajweed = false) => (tajweed ? "qcf4-p" : "qcf-p") + p;
const PAGE_W = 570; // each page's width on the 1280-wide board
const LINE_H = 40;
const digits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[+d]);

// The page's font, declared in a style sheet (so a downloaded picture of the
// board carries it too) and loaded before the page is drawn.
const loaded = new Map<number, Promise<void>>();
export function loadPageFont(p: number, tajweed = false): Promise<void> {
  const id = tajweed ? -p : p;
  if (!loaded.has(id)) {
    const family = fontFamily(p, tajweed);
    if (!document.getElementById(family)) {
      const style = document.createElement("style");
      style.id = family;
      style.textContent = `@font-face{font-family:"${family}";src:url("${tajweed ? TAJWEED_BASE : FONT_BASE}${p}.woff2") format("woff2");font-display:block}`;
      document.head.appendChild(style);
    }
    loaded.set(
      id,
      document.fonts.load(`30px "${family}"`).then((list) => {
        if (!list.length) throw new Error("font");
      }),
    );
  }
  return loaded.get(id)!;
}

export default function Madani({
  pages,
  suras,
  basmala,
  word,
  end,
  tajweed = false,
}: {
  // The colour-coded tajweed mushaf (its own fonts and layout).
  tajweed?: boolean;
  pages: MPage[];
  suras: Sura[];
  // The basmala of a surah, as Tanzil writes it at the head of its verse 1.
  basmala: (surah: number) => string;
  // Draws one word (its keys, text and glyphs) with the board's marks and taps.
  word: (w: MWord, page: number, i: number) => ReactNode;
  end: (w: MWord, page: number, i: number) => ReactNode;
}) {
  return (
    <div className="bd-madani" dir="rtl" lang="ar">
      {pages.map((p) => (
        <Page key={p.page} p={p} suras={suras} basmala={basmala} word={word} end={end} tajweed={tajweed} />
      ))}
    </div>
  );
}

function Page({
  p,
  suras,
  basmala,
  word,
  end,
  tajweed = false,
}: {
  tajweed?: boolean;
  p: MPage;
  suras: Sura[];
  basmala: (surah: number) => string;
  word: (w: MWord, page: number, i: number) => ReactNode;
  end: (w: MWord, page: number, i: number) => ReactNode;
}) {
  // Lines without words carry a surah's title and its basmala.
  const byLine = new Map(p.lines.map((l) => [l.n, l.words]));
  const extra = new Map<number, { kind: "title" | "basmala"; surah: number }>();
  for (const l of p.lines)
    for (const w of l.words) {
      const first = w.k?.[0];
      if (!first || !first.endsWith(":1:1")) continue;
      const s = Number(first.split(":")[0]);
      if (s === 1 || s === 9) extra.set(l.n - 1, { kind: "title", surah: s });
      else {
        extra.set(l.n - 1, { kind: "basmala", surah: s });
        extra.set(l.n - 2, { kind: "title", surah: s });
      }
    }
  // A surah that starts on the next page may have its title and basmala at
  // the foot of this one.
  const last = p.lines[p.lines.length - 1];
  const lastVerse = [...(last?.words || [])].reverse().find((w) => w.end)?.end;
  if (last && last.n < 15 && lastVerse && p.page > 2) {
    const [s, a] = lastVerse.split(":").map(Number);
    if (suras.find((x) => x.n === s)?.ayas === a && s < 114) {
      extra.set(last.n + 1, { kind: "title", surah: s + 1 });
      if (last.n + 2 <= 15 && s + 1 !== 9) extra.set(last.n + 2, { kind: "basmala", surah: s + 1 });
    }
  }
  const first = Math.min(...p.lines.map((l) => l.n), ...extra.keys());
  const lastLine = p.page <= 2 ? Math.max(...p.lines.map((l) => l.n), ...extra.keys()) : 15;
  const numbers = Array.from({ length: lastLine - first + 1 }, (_, i) => first + i);

  // Fit the page's widest line to the page width, once its font is in.
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(26);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    let widest = 0;
    el.querySelectorAll<HTMLElement>(".bd-mline.full").forEach((line) => {
      let w = 0;
      line.querySelectorAll<HTMLElement>(":scope > span").forEach((s) => (w += s.getBoundingClientRect().width));
      widest = Math.max(widest, w / (el.getBoundingClientRect().width / PAGE_W));
    });
    if (widest > 0) setSize((v) => Math.min(LINE_H * 0.78, Math.max(14, (v * (PAGE_W - 8)) / widest)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.page]);

  const centered = p.page <= 2;
  return (
    <div
      ref={box}
      className={"bd-mpage" + (centered ? " centered" : "")}
      style={{ width: PAGE_W, fontFamily: `"${fontFamily(p.page, tajweed)}"`, fontSize: size } as CSSProperties}
      data-page={p.page}
    >
      {numbers.map((n) => {
        const words = byLine.get(n);
        const x = extra.get(n);
        if (words)
          return (
            <div key={n} className={"bd-mline" + (centered ? "" : " full")} style={{ height: LINE_H }}>
              {words.map((w, i) => (w.end ? end(w, p.page, i) : word(w, p.page, i)))}
            </div>
          );
        if (x?.kind === "title") {
          const s = suras.find((y) => y.n === x.surah);
          return (
            <div key={n} className="bd-mtitle" style={{ height: LINE_H }}>
              <span>سورة {s?.name}</span>
            </div>
          );
        }
        if (x?.kind === "basmala")
          return (
            <div key={n} className="bd-mbasmala" style={{ height: LINE_H }}>
              {basmala(x.surah)}
            </div>
          );
        return <div key={n} className="bd-mline" style={{ height: LINE_H }} />;
      })}
      <div className="bd-mnum">{digits(p.page)}</div>
    </div>
  );
}
