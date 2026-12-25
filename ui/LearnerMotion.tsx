"use client";
// The learner's four movements: the exam's result fills and a pass is
// celebrated, points roll to their new value, a reading is followed word by
// word, and a mistake is written then corrected. Each says something about
// the learner's work; people who prefer less motion get the final state.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play, RotateCcw, Star } from "lucide-react";
import { tx } from "./i18n";
import { wordSpans, wordTime } from "../lib/reading";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function ScoreRing({ score, passed }: { score: number; passed?: boolean }) {
  // The circle's length is 100, so a percentage is its own length.
  return (
    <div className={"score-ring" + (passed === false ? " fail" : "")}>
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="15.9155" />
        {score > 0 && <circle className="fill" cx="18" cy="18" r="15.9155" pathLength="100" style={{ strokeDasharray: Math.min(100, score) + " 100" }} />}
      </svg>
      <p className="exam-score">{score}%</p>
    </div>
  );
}
export function Celebrate() {
  useEffect(() => {
    if (calm()) return;
    let on = true;
    // Loaded only when there is something to celebrate.
    const wait = setTimeout(() => {
      void import("canvas-confetti").then(({ default: confetti }) => {
        const card = document.querySelector(".exam-result")?.getBoundingClientRect();
        if (on)
          void confetti({
            particleCount: 110, spread: 80, startVelocity: 38, colors: ["#0b3d2e", "#c89b3c", "#e1cc7f"], disableForReducedMotion: true,
            origin: card ? { x: (card.left + card.width / 2) / innerWidth, y: Math.min(0.8, (card.top + 150) / innerHeight) } : undefined,
          });
      }).catch(() => {});
    }, 700);
    return () => {
      on = false;
      clearTimeout(wait);
    };
  }, []);
  return null;
}

// Each digit is a strip from 0 to 9 that slides to its place.
export function RollNumber({ value, from }: { value: number; from?: number }) {
  const [shown, show] = useState(from ?? value);
  useEffect(() => {
    const id = setTimeout(() => show(value), shown === from ? 500 : 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const digits = [...String(shown)];
  return (
    <span className="roll">
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" dir="ltr">
        {digits.map((d, i) => (
          <span className="roll-digit" key={digits.length - i}>
            <span style={{ transform: `translateY(-${Number(d) * 10}%)` }}>{"0123456789".split("").map((n) => <b key={n}>{n}</b>)}</span>
          </span>
        ))}
      </span>
    </span>
  );
}
export function Points({ value, from }: { value: number; from?: number }) {
  return (
    <span className="points-chip" title={tx("10 points for each finished lesson, and up to 20 for each exam by its best result.")}>
      <Star aria-hidden="true" /> <RollNumber value={value} from={from} /> {tx("points earned")}
    </span>
  );
}

const MARK = "read-along";
const SPEEDS: [string, number][] = [["Slow", 1.7], ["Normal", 1], ["Fast", 0.6]];
// The text itself is never cut or changed: the browser paints the current
// word (CSS Custom Highlight), so Arabic letters stay joined.
function wordsIn(box: HTMLElement) {
  const text = [...box.querySelectorAll<HTMLElement>(".lesson-read > .rich-view, .lesson-read > .pre")].pop();
  const out: { range: Range; time: number }[] = [];
  if (!text) return out;
  // Blocks are read whole, so a verse or a word in several styles stays one.
  const blocks = new Map<Element, Text[]>();
  const walk = document.createTreeWalker(text, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
    const at = n.parentElement!;
    if (at.closest("del, ins, pre, code, blockquote, button")) continue;
    const block = at.closest("p, li, h2, h3, h4, td, th, blockquote, div") || text;
    blocks.set(block, [...(blocks.get(block) || []), n]);
  }
  for (const nodes of blocks.values()) {
    const all = nodes.map((n) => n.data).join("");
    const place = (at: number, end: boolean): [Text, number] => {
      let i = 0;
      while (i < nodes.length - 1 && (end ? at > nodes[i].length : at >= nodes[i].length)) at -= nodes[i++].length;
      return [nodes[i], at];
    };
    for (const w of wordSpans(all)) {
      const range = document.createRange();
      range.setStart(...place(w.from, false));
      range.setEnd(...place(w.to, true));
      out.push({ range, time: wordTime(all.slice(w.from, w.to)) });
    }
  }
  return out;
}
function keepInView(range: Range) {
  const r = range.getBoundingClientRect();
  if (r.top > innerHeight * 0.18 && r.bottom < innerHeight * 0.72) return;
  let box = range.startContainer.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  (box || window).scrollBy({ top: r.top - innerHeight * 0.35, behavior: calm() ? "auto" : "smooth" });
}
export function ReadAlong({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const at = useRef(0);
  const [on, setOn] = useState(false);
  const [started, setStarted] = useState(false);
  const [speed, setSpeed] = useState("Normal");
  const [can, setCan] = useState(false);
  useEffect(() => {
    setCan(typeof Highlight === "function" && !!CSS.highlights && wordsIn(box.current!).length > 2);
    return () => void (typeof Highlight === "function" && CSS.highlights?.delete(MARK));
  }, []);
  useEffect(() => {
    if (!on) return;
    const words = wordsIn(box.current!);
    const pace = SPEEDS.find(([k]) => k === speed)![1];
    let id: ReturnType<typeof setTimeout>;
    const step = () => {
      const w = words[at.current];
      if (!w) {
        CSS.highlights.delete(MARK);
        at.current = 0;
        setOn(false);
        setStarted(false);
        return;
      }
      CSS.highlights.set(MARK, new Highlight(w.range));
      keepInView(w.range);
      id = setTimeout(() => {
        at.current++;
        step();
      }, w.time * pace);
    };
    step();
    return () => clearTimeout(id);
  }, [on, speed]);
  return (
    <div ref={box}>
      {can && (
        <div className="read-bar" role="group" aria-label={tx("Read with me")}>
          <button type="button" className="primary" onClick={() => { setOn(!on); setStarted(true); }}>
            {on ? <Pause /> : <Play />} {tx(on ? "Pause" : started ? "Go on reading" : "Read with me")}
          </button>
          {started && (
            <button type="button" onClick={() => { at.current = 0; setOn(false); setStarted(false); CSS.highlights.delete(MARK); }}>
              <RotateCcw /> {tx("From the start")}
            </button>
          )}
          <label>
            {tx("Speed")}
            <select value={speed} onChange={(e) => setSpeed(e.target.value)}>
              {SPEEDS.map(([k]) => <option key={k} value={k}>{tx(k)}</option>)}
            </select>
          </label>
        </div>
      )}
      {children}
    </div>
  );
}

// Corrections are written in the editor as <del>wrong</del> <ins>right</ins>
// and read well without any script; here they play once when they come into
// view, and again on request.
export function Corrections({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (calm()) return;
    const undo: (() => void)[] = [];
    const seen = new IntersectionObserver((list) => {
      for (const e of list)
        if (e.isIntersecting) {
          play(e.target as HTMLElement);
          seen.unobserve(e.target);
        }
    }, { threshold: 0.8 });
    const play = (p: HTMLElement) => {
      p.classList.remove("correcting");
      void p.offsetWidth; // starts the animation again
      p.classList.add("correcting");
    };
    for (const ins of box.current!.querySelectorAll(".rich-view del + ins")) {
      const p = ins.parentElement!;
      if (p.querySelector(":scope > .correct-again")) continue;
      const again = document.createElement("button");
      again.type = "button";
      again.className = "correct-again";
      again.textContent = tx("Show the correction again");
      again.onclick = () => play(p);
      p.append(again);
      seen.observe(p);
      undo.push(() => {
        again.remove();
        p.classList.remove("correcting");
      });
    }
    return () => {
      seen.disconnect();
      undo.forEach((f) => f());
    };
  }, []);
  return <div ref={box}>{children}</div>;
}
