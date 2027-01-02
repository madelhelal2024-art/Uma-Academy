"use client";
// The classroom whiteboard: the blank pages of the lesson board, laid out and
// working like the interactive screens in the academy's classrooms. Three dark
// bars at the bottom (file, pens, pages); everything else opens from them.
// Pages, saving, undo and sending stay in Board.tsx, as for the mushaf.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from "react";
import {
  AArrowDown, AArrowUp, Archive, BookOpen, Calculator as CalcIcon, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleHelp, Copy, CopyPlus, Download, Eraser, Eye, FileText, FolderOpen, Gauge, Globe, Goal, Grid2x2, Hourglass, Image as Picture, Info, Languages,
  LassoSelect, Lock, LockOpen, LogOut, Maximize, Menu, PaintBucket, Pin, PinOff, RotateCw, Ruler as RulerIcon, Save, Shapes, Share2, StickyNote, Table, Timer, Trash2, Type, Undo2, Redo2, Video as VideoIcon, Vote, Workflow, X, ZoomIn, Hand, SquareSplitHorizontal, ArrowLeftRight, CaseSensitive, Triangle, Wallpaper,
} from "lucide-react";
import PaperView, { ItemView, paint, sample, textSize } from "./PaperView";
import { Browser, Calculator, Compass, Countdown, RULER, Ruler, Stopwatch, Video, Votes, type CompassAt, type RulerAt } from "./Widgets";
import {
  BACKGROUNDS, FLAT, H, LINES, PITCH, SOLID, W, boundsOf, caught, inkAfter, isLine, itemAfter, lift, lineItem, moved, onInk, onItem, pathOf, recognise, rub, still, thin, uid,
  type Change, type Ink, type Item, type Paper,
} from "./paper";
import "../whiteboard.css";

const BAR = ["#ffffff", "#d8343f", "#2fa84f", "#2f7fd6"];
const ALL = ["#ffffff", "#d8343f", "#2fa84f", "#7c6ae0", "#15191e", "#2f7fd6", "#d9ab2b"];
const NAMES: Record<string, [string, string]> = {
  "#ffffff": ["أبيض", "White"], "#d8343f": ["أحمر", "Red"], "#2fa84f": ["أخضر", "Green"], "#7c6ae0": ["بنفسجي", "Purple"],
  "#15191e": ["أسود", "Black"], "#2f7fd6": ["أزرق", "Blue"], "#d9ab2b": ["أصفر", "Yellow"],
};
type Pen = { tool: Ink["tool"]; color: string; size: number };
type Mode = "draw" | "erase" | "select" | "shape" | "text";
type Side = { color: string; erase: boolean };
type Editing = { item: Item; fresh: boolean };
type Gadget = "stopwatch" | "countdown" | "votes" | "calculator" | "video" | "browser" | "ruler" | "compass";
type Gesture =
  | { kind: "ink"; lines: Map<number, Live> }
  | { kind: "erase"; strokes: Ink[]; done: boolean }
  | { kind: "loop"; points: number[] }
  | { kind: "move"; x: number; y: number; change: Change; hit: string }
  | { kind: "shape"; x: number; y: number; item: Item | null }
  | { kind: "pinch" };
type Live = { points: number[]; pen: Pen; el: SVGPathElement; side?: 0 | 1; snap: boolean };
type Prefs = { pen: Pen; multi: boolean; zoom: boolean; dual: boolean; shapes: boolean; words: boolean; swap: boolean; rub: number };
const FIRST: Prefs = { pen: { tool: "fountain", color: "#15191e", size: 6 }, multi: true, zoom: false, dual: false, shapes: false, words: false, swap: false, rub: 26 };
const PREFS = "ala-whiteboard";

export type WhiteboardProps = {
  lang: "ar" | "en";
  paper: Paper;
  change: (next: (s: any) => any) => void;
  step: (dir: "undo" | "redo") => void;
  canUndo: boolean;
  canRedo: boolean;
  page: number;
  pages: Paper[];
  goPage: (n: number) => void;
  addPage: () => void;
  // A picture into the academy's files; its address and size.
  upload: (b: Blob, name: string) => Promise<{ src: string; w: number; h: number }>;
  openPdf: (f: File) => Promise<void>;
  busy: string;
  notice: string;
  clearNotice: () => void;
  saved: string;
  download: () => void;
  saving: boolean;
  share: ReactNode;
  onMode: (m: "quran" | "letters") => void;
  onLang?: () => void;
  onFull: () => void;
  full: boolean;
  embedded: boolean;
  svg: Ref<SVGSVGElement>;
};

export default function Whiteboard(p: WhiteboardProps) {
  const { lang, change } = p;
  const ar = lang === "ar";
  const t = useCallback((a: string, e: string) => (ar ? a : e), [ar]);
  const paper = useMemo(() => lift(p.paper), [p.paper]);
  const edit = (next: (s: Paper) => Paper) => change((s: Paper) => next(lift(s)));

  const [prefs, setPrefs] = useState<Prefs>(FIRST);
  useEffect(() => {
    try {
      setPrefs({ ...FIRST, ...JSON.parse(localStorage.getItem(PREFS) || "{}") });
    } catch {}
  }, []);
  const prefer = (v: Partial<Prefs>) =>
    setPrefs((was) => {
      const now = { ...was, ...v };
      try {
        localStorage.setItem(PREFS, JSON.stringify(now));
      } catch {}
      return now;
    });
  const pen = prefs.pen;
  const setPen = (v: Partial<Pen>) => prefer({ pen: { ...pen, ...v } });
  const [mode, setMode] = useState<Mode>("draw");
  const [panel, setPanel] = useState<"" | "menu" | "save" | "share" | "pen" | "erase" | "more" | "shapes" | "table" | "flow" | "tactic" | "library" | "pages" | "bg" | "about" | "fill">("");
  const [pinned, setPinned] = useState(false);
  const [shapeTab, setShapeTab] = useState<"2d" | "3d">("2d");
  const [kind, setKind] = useState("rect");
  const [help, setHelp] = useState("");
  const [gadgets, setGadgets] = useState<Gadget[]>([]);
  const gadget = (g: Gadget) => setGadgets((l) => (l.includes(g) ? l.filter((x) => x !== g) : [...l, g]));
  const shut = (g: Gadget) => () => setGadgets((l) => l.filter((x) => x !== g));
  const [ruler, setRuler] = useState<RulerAt>({ x: W / 2, y: H / 2, r: 0 });
  const [compass, setCompass] = useState<CompassAt>({ x: W / 2, y: H / 2, radius: 130 });
  const [split, setSplit] = useState(false);
  const [sides, setSides] = useState<[Side, Side]>([{ color: "#2f7fd6", erase: false }, { color: "#d8343f", erase: false }]);
  const [sel, setSel] = useState<string[]>([]);
  const [xf, setXf] = useState<Change | null>(null);
  const [draft, setDraft] = useState<Item | null>(null);
  const [rubbing, setRubbing] = useState<Ink[] | null>(null);
  const [loop, setLoop] = useState<number[] | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = (m: string) => {
    setToast(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2400);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  // Another page, or an undo that took the thing away: nothing stays chosen.
  useEffect(() => {
    setSel([]);
    setEditing(null);
  }, [p.page]);
  const picked = useMemo(
    () => ({ inks: paper.strokes.filter((s) => sel.includes(s.id)), items: (paper.items || []).filter((i) => sel.includes(i.id)) }),
    [paper, sel],
  );
  const count = picked.inks.length + picked.items.length;
  const one = picked.items.length === 1 && !picked.inks.length ? picked.items[0] : null;
  const locked = count > 0 && [...picked.inks, ...picked.items].every((x) => x.lock);

  /* The page fits the screen; two fingers or Ctrl + wheel go closer. */
  const stage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const fit = useCallback(() => {
    const el = stage.current;
    if (!el) return;
    const k = Math.min(el.clientWidth / W, el.clientHeight / H) || 1;
    setView({ k, x: (el.clientWidth - W * k) / 2, y: (el.clientHeight - H * k) / 2 });
  }, []);
  useLayoutEffect(() => {
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(stage.current!);
    return () => ro.disconnect();
  }, [fit]);
  const closer = (cx: number, cy: number, by: number, dx = 0, dy = 0) =>
    setView((v) => {
      const el = stage.current!,
        least = Math.min(el.clientWidth / W, el.clientHeight / H) * 0.6;
      const k = Math.max(least, Math.min(6, v.k * by)),
        q = k / v.k;
      return { k, x: cx - (cx - v.x) * q + dx, y: cy - (cy - v.y) * q + dy };
    });
  useEffect(() => {
    const el = stage.current!;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      closer(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY / 400));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = stage.current!.getBoundingClientRect();
    return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k];
  };

  /* ——— Changes to what is chosen ——— */
  const each = (ink: (s: Ink) => Ink, item: (i: Item) => Item) =>
    edit((s) => ({ ...s, strokes: s.strokes.map((k) => (sel.includes(k.id) ? ink(k) : k)), items: (s.items || []).map((i) => (sel.includes(i.id) ? item(i) : i)) }));
  const remove = () => {
    if (!count || locked) return;
    edit((s) => ({ ...s, strokes: s.strokes.filter((k) => !sel.includes(k.id)), items: (s.items || []).filter((i) => !sel.includes(i.id)) }));
    setSel([]);
  };
  const copy = () => {
    const c = { ...still, dx: 28, dy: 28 };
    const inks = picked.inks.map((s) => ({ ...inkAfter(s, c), id: uid(), lock: false })),
      items = picked.items.map((i) => ({ ...itemAfter(i, c), id: uid(), lock: false }));
    edit((s) => ({ ...s, strokes: [...s.strokes, ...inks], items: [...(s.items || []), ...items] }));
    setSel([...inks, ...items].map((x) => x.id));
  };
  const add = (...items: Item[]) => {
    edit((s) => ({ ...s, items: [...(s.items || []), ...items] }));
    setMode("select");
    setSel(items.map((i) => i.id));
  };
  const insert = async (blob: Blob, name: string, where?: { x: number; y: number }) => {
    const { src, w, h } = await p.upload(blob, name);
    const k = Math.min(1, 560 / w, 380 / h),
      [cx, cy] = where ? at({ clientX: where.x, clientY: where.y }) : [W / 2, H / 2 - 50];
    add({ id: uid(), type: "image", color: "", src, w: Math.round(w * k), h: Math.round(h * k), x: Math.round(cx - (w * k) / 2), y: Math.round(cy - (h * k) / 2) });
  };
  const open = (files: FileList | null) => {
    const f = files?.[0];
    setPanel("");
    if (!f) return;
    if (f.type === "application/pdf") void p.openPdf(f);
    else if (/^image\/(jpeg|png|webp|gif)$/.test(f.type)) insert(f, f.name).catch(() => {});
    else say(t("هذا النوع لا يُفتح على السبورة: استخدم صورة أو PDF.", "The board opens pictures and PDF files."));
  };
  // A picture copied elsewhere is pasted here.
  const insertRef = useRef(insert);
  insertRef.current = insert;
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, textarea")) return;
      const f = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"))?.getAsFile();
      if (!f) return;
      e.preventDefault();
      insertRef.current(f, "pasted.jpg").catch(() => {});
    };
    addEventListener("paste", paste);
    return () => removeEventListener("paste", paste);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, textarea, select")) return;
      if (e.key === "Delete" || e.key === "Backspace") remove();
      else if (e.key === "Escape") (setPanel(""), setSel([]));
      else if (count && !locked && e.key.startsWith("Arrow") && !(e.target as HTMLElement)?.closest?.("button")) {
        const d = e.shiftKey ? 20 : 4,
          c = { ...still, dx: e.key === "ArrowLeft" ? -d : e.key === "ArrowRight" ? d : 0, dy: e.key === "ArrowUp" ? -d : e.key === "ArrowDown" ? d : 0 };
        e.preventDefault();
        each((s) => inkAfter(s, c), (i) => itemAfter(i, c));
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  /* ——— Words: typed text, notes and words inside shapes ——— */
  const finish = (value: string) => {
    const now = editing;
    setEditing(null);
    if (!now) return;
    const text = value.replace(/\s+$/, "");
    const item = { ...now.item, text };
    if (item.type === "text") {
      if (!text) {
        if (!now.fresh) edit((s) => ({ ...s, items: (s.items || []).filter((i) => i.id !== item.id) }));
        return;
      }
      const size = textSize(text, item.fs || 34);
      // Arabic keeps its right edge where it began, English its left.
      if (/[\u0590-\u08FF]/.test(text) && !now.fresh) item.x += item.w - size.w;
      else if (/[\u0590-\u08FF]/.test(text)) item.x -= size.w;
      Object.assign(item, size);
    }
    edit((s) => ({ ...s, items: now.fresh ? [...(s.items || []), item] : (s.items || []).map((i) => (i.id === item.id ? item : i)) }));
  };
  const resizeText = (by: number) =>
    each(
      (s) => s,
      (i) => {
        if (!i.text) return i;
        const fs = Math.max(12, Math.min(160, Math.round((i.fs || 26) * by)));
        return { ...i, fs, ...(i.type === "text" ? textSize(i.text, fs) : {}) };
      },
    );

  /* ——— Handwriting to typed words, where the browser can do it ——— */
  const wordsTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const written = useRef<Ink[]>([]);
  useEffect(() => () => clearTimeout(wordsTimer.current), [p.page]);
  const canRead = typeof navigator !== "undefined" && "createHandwritingRecognizer" in navigator;
  const readLater = (s: Ink) => {
    written.current.push(s);
    clearTimeout(wordsTimer.current);
    wordsTimer.current = setTimeout(async () => {
      const list = written.current;
      written.current = [];
      try {
        const reader = await (navigator as any).createHandwritingRecognizer({ languages: [lang] });
        const page = reader.startDrawing({ recognitionType: "text", inputType: "touch", alternatives: 0 });
        for (const k of list) {
          const line = new (window as any).HandwritingStroke();
          for (let i = 0; i < k.points.length; i += 2) line.addPoint({ x: k.points[i], y: k.points[i + 1], t: i * 8 });
          page.addStroke(line);
        }
        const text = (await page.getPrediction())?.[0]?.text?.trim();
        reader.finish();
        const b = boundsOf(list, []);
        if (!text || !b) return;
        const fs = Math.max(24, Math.min(110, Math.round(b.h * 0.7))),
          size = textSize(text, fs),
          ids = list.map((x) => x.id);
        edit((s) => ({
          ...s,
          strokes: s.strokes.filter((x) => !ids.includes(x.id)),
          items: [...(s.items || []), { id: uid(), type: "text", text, fs, color: list[0].color, x: b.x + b.w / 2 - size.w / 2, y: b.y + b.h / 2 - size.h / 2, ...size }],
        }));
      } catch {
        say(t("تعذّر التعرف على الكتابة.", "The writing could not be read."));
      }
    }, 1400);
  };

  /* ——— Fingers, pens and the mouse on the page ——— */
  const live = useRef<SVGGElement>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const act = useRef<Gesture | null>(null);
  const stylus = useRef(0);
  const reach = 14 / view.k;
  const rulerOn = gadgets.includes("ruler");
  const along = (x: number, y: number, size: number): [number, number] => {
    const a = (ruler.r * Math.PI) / 180,
      dx = x - ruler.x,
      dy = y - ruler.y;
    const u = Math.max(-RULER.w / 2, Math.min(RULER.w / 2, dx * Math.cos(a) + dy * Math.sin(a))),
      v = -RULER.h / 2 - size / 2 - 1;
    return [ruler.x + u * Math.cos(a) - v * Math.sin(a), ruler.y + u * Math.sin(a) + v * Math.cos(a)];
  };
  const byRuler = (x: number, y: number) => {
    const a = (ruler.r * Math.PI) / 180,
      dx = x - ruler.x,
      dy = y - ruler.y;
    return Math.abs(dy * Math.cos(a) - dx * Math.sin(a) + RULER.h / 2) < 30 && Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < RULER.w / 2 + 10;
  };
  const beginInk = (e: React.PointerEvent, x: number, y: number) => {
    const side = split ? ((x < W / 2 ? 0 : 1) as 0 | 1) : undefined;
    let use = side === undefined ? pen : { ...pen, color: sides[side].color };
    // Two colours: a thin tip writes in the pen's colour, a wide one in red.
    if (prefs.dual && side === undefined && e.pointerType === "touch" && Math.max(e.width, e.height) > 22) use = { ...pen, color: pen.color === "#d8343f" ? "#2f7fd6" : "#d8343f" };
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("stroke-linecap", "round");
    el.setAttribute("stroke-linejoin", "round");
    const size = use.tool === "marker" ? use.size * 4 : use.size;
    for (const [k, v] of Object.entries(paint(use.tool, use.color, size))) el.setAttribute(k, v);
    live.current!.append(el);
    const line: Live = { points: [], pen: { ...use, size }, el, side, snap: rulerOn && byRuler(x, y) };
    extend(line, x, y);
    return line;
  };
  const extend = (l: Live, x: number, y: number) => {
    if (l.side === 0) x = Math.min(x, W / 2 - l.pen.size);
    if (l.side === 1) x = Math.max(x, W / 2 + l.pen.size);
    if (l.snap) [x, y] = along(x, y, l.pen.size);
    l.points.push(x, y);
  };
  const draw = (l: Live) => l.el.setAttribute("d", pathOf({ id: "", ...l.pen, points: l.points.length < 4 ? [...l.points, l.points[0] + 0.1, l.points[1]] : l.points }));
  const endInk = (l: Live) => {
    l.el.remove();
    let points = l.points;
    // A tap leaves a dot; along the ruler only the two ends matter.
    if (points.length < 4) points = [points[0], points[1], points[0] + 0.5, points[1] + 0.5];
    else if (l.snap) points = [points[0], points[1], points[points.length - 2], points[points.length - 1]];
    const s: Ink = { id: uid(), ...l.pen, points: thin(points) };
    if (s.points.length < 4) s.points.push(s.points[0] + 0.5, s.points[1]);
    const shape = prefs.shapes && !l.snap && l.pen.tool !== "marker" ? recognise(l.points, l.pen.color, l.pen.size) : null;
    if (shape) edit((x) => ({ ...x, items: [...(x.items || []), shape] }));
    else {
      edit((x) => ({ ...x, strokes: [...x.strokes, s] }));
      if (prefs.words && canRead && l.pen.tool !== "marker") readLater(s);
    }
  };
  const dropInk = () => {
    if (act.current?.kind === "ink") for (const l of act.current.lines.values()) l.el.remove();
    act.current = null;
  };
  const eraseAt = (g: Extract<Gesture, { kind: "erase" }>, x: number, y: number, side?: 0 | 1) => {
    if (side !== undefined && (x < W / 2 ? 0 : 1) !== side) return;
    const next = g.strokes.flatMap((s) => (s.lock ? [s] : rub(s, x, y, prefs.rub / 2)));
    if (next.length !== g.strokes.length || next.some((s, i) => s !== g.strokes[i])) {
      g.strokes = next;
      g.done = true;
      setRubbing(next);
    }
  };
  const sideAt = (x: number) => (split ? ((x < W / 2 ? 0 : 1) as 0 | 1) : undefined);

  const down = (e: React.PointerEvent) => {
    if (e.button > 0) return;
    // Tapping the page closes what is open, as on the classroom screen.
    if (panel && !(panel === "more" && pinned)) setPanel("");
    if (editing) return;
    if (e.pointerType === "pen") stylus.current = Date.now();
    // The palm beside a stylus does not write.
    else if (e.pointerType === "touch" && !prefs.dual && Date.now() - stylus.current < 4000) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (prefs.zoom && touches.current.size === 2) {
      dropInk();
      setXf(null);
      setLoop(null);
      setRubbing(null);
      setDraft(null);
      act.current = { kind: "pinch" };
      return;
    }
    const [x, y] = at(e);
    const side = sideAt(x),
      erasing = side === undefined ? mode === "erase" : sides[side].erase;
    const g = act.current;
    if (g) {
      if (g.kind === "ink" && (prefs.multi || split) && !erasing) g.lines.set(e.pointerId, beginInk(e, x, y));
      return;
    }
    if (erasing) {
      const now: Gesture = { kind: "erase", strokes: paper.strokes, done: false };
      act.current = now;
      eraseAt(now, x, y, side);
    } else if (mode === "draw" || split) {
      const l = beginInk(e, x, y);
      draw(l);
      act.current = { kind: "ink", lines: new Map([[e.pointerId, l]]) };
    } else if (mode === "shape") act.current = { kind: "shape", x, y, item: null };
    else if (mode === "text") {
      e.preventDefault();
      setMode("select");
      setEditing({ fresh: true, item: { id: uid(), type: "text", x: Math.round(x), y: Math.round(y - 26), w: 0, h: 51, color: pen.color, fs: 34, text: "" } });
    } else {
      const hit =
        [...paper.strokes].reverse().find((s) => onInk(s, x, y, reach))?.id || [...(paper.items || [])].reverse().find((i) => onItem(i, x, y, isLine(i) ? 0 : 4))?.id || "";
      const over = count > 0 && !!frame && onItem({ ...frame, id: "", type: "shape", color: "" }, x, y, 4);
      if (over && (!hit || sel.includes(hit) || count > 1)) act.current = { kind: "move", x, y, change: still, hit };
      else if (hit) {
        setSel([hit]);
        act.current = { kind: "move", x, y, change: still, hit };
      } else {
        setSel([]);
        act.current = { kind: "loop", points: [x, y] };
      }
    }
  };
  const move = (e: React.PointerEvent) => {
    if (mode === "erase" && !split) setCursor({ x: e.clientX, y: e.clientY });
    const was = touches.current.get(e.pointerId);
    if (!was) return;
    const g = act.current;
    if (g?.kind === "pinch" && touches.current.size >= 2) {
      const other = [...touches.current].find(([id]) => id !== e.pointerId)![1];
      const r = stage.current!.getBoundingClientRect();
      const d0 = Math.hypot(was.x - other.x, was.y - other.y),
        d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      closer((was.x + other.x) / 2 - r.left, (was.y + other.y) / 2 - r.top, d1 / Math.max(20, d0), (e.clientX - was.x) / 2, (e.clientY - was.y) / 2);
    }
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!g) return;
    const many = e.nativeEvent.getCoalescedEvents?.() || [];
    const list = many.length ? many : [e.nativeEvent];
    if (g.kind === "ink") {
      const l = g.lines.get(e.pointerId);
      if (!l) return;
      for (const ev of list) extend(l, ...at(ev));
      draw(l);
    } else if (g.kind === "erase") {
      const side = sideAt(at({ clientX: was.x, clientY: was.y })[0]);
      for (const ev of list) eraseAt(g, ...at(ev), side);
    } else if (g.kind === "loop") {
      g.points.push(...at(e));
      setLoop([...g.points]);
    } else if (g.kind === "move") {
      const [x, y] = at(e);
      if (locked || [...paper.strokes, ...(paper.items || [])].find((k) => k.id === g.hit)?.lock) return;
      if (g.change === still && Math.hypot(x - g.x, y - g.y) < 5) return;
      g.change = { ...still, dx: x - g.x, dy: y - g.y };
      setXf(g.change);
    } else if (g.kind === "shape") {
      const [x, y] = at(e);
      if (Math.hypot(x - g.x, y - g.y) < 8) return;
      g.item = shapeFrom(g.x, g.y, x, y);
      setDraft(g.item);
    }
  };
  const shapeFrom = (x0: number, y0: number, x1: number, y1: number): Item => {
    const size = pen.tool === "marker" ? 4 : pen.size;
    if (LINES.includes(kind)) return lineItem(kind, x0, y0, x1, y1, pen.color, size);
    let w = Math.abs(x1 - x0),
      h = Math.abs(y1 - y0);
    if (EVEN.includes(kind)) w = h = Math.max(w, h);
    return { id: uid(), type: "shape", kind, color: pen.color, size, x: x1 < x0 ? x0 - w : x0, y: y1 < y0 ? y0 - h : y0, w: Math.max(16, w), h: Math.max(16, h) };
  };
  const up = (e: React.PointerEvent) => {
    if (!touches.current.delete(e.pointerId)) return;
    const g = act.current;
    if (!g) return;
    if (g.kind === "ink") {
      const l = g.lines.get(e.pointerId);
      g.lines.delete(e.pointerId);
      if (!g.lines.size) act.current = null;
      if (l) endInk(l);
      return;
    }
    if (touches.current.size) return;
    act.current = null;
    if (g.kind === "erase") {
      if (g.done) edit((s) => ({ ...s, strokes: g.strokes }));
      setRubbing(null);
    } else if (g.kind === "loop") {
      setLoop(null);
      if (g.points.length > 12) setSel(caught(g.points, paper));
    } else if (g.kind === "move") {
      if (g.change !== still) each((s) => inkAfter(s, g.change), (i) => itemAfter(i, g.change));
      setXf(null);
    } else if (g.kind === "shape") {
      setDraft(null);
      add(g.item || (LINES.includes(kind) ? shapeFrom(g.x - 90, g.y, g.x + 90, g.y) : shapeFrom(g.x - 80, g.y - 60, g.x + 80, g.y + 60)));
    }
  };
  const write = (i: Item) => {
    if (i.lock || i.type === "image" || i.type === "table" || isLine(i) || PITCH[i.kind || ""]) return;
    setEditing({ item: i, fresh: false });
  };
  // Drags that do not write: the frame's corners, the ruler, the compass.
  const pull = (e: React.PointerEvent, each_: (x: number, y: number) => void, done?: () => void) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as Element;
    el.setPointerCapture(e.pointerId);
    const go = (ev: Event) => each_(...at(ev as PointerEvent));
    const end = () => {
      el.removeEventListener("pointermove", go);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      done?.();
    };
    each_(...at(e));
    el.addEventListener("pointermove", go);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };

  /* ——— The frame around what is chosen ——— */
  const boxOf = (i: Item) => ({ x: i.x, y: i.y, w: i.w, h: i.h, r: i.r || 0 });
  const frame = one ? boxOf(draft?.id === one.id ? draft : one) : boundsOf(picked.inks, picked.items);
  const shownFrame = frame && xf ? boxOf(itemAfter({ ...frame, id: "", type: "shape", color: "" }, xf)) : frame;
  const commit = (c: Change | null) => {
    if (c) each((s) => inkAfter(s, c), (i) => itemAfter(i, c));
    setXf(null);
  };
  const turn = (e: React.PointerEvent) => {
    const f = frame!,
      ox = f.x + f.w / 2,
      oy = f.y + f.h / 2;
    let from: number | null = null,
      c: Change | null = null;
    pull(
      e,
      (x, y) => {
        const a = (Math.atan2(y - oy, x - ox) * 180) / Math.PI;
        from ??= a;
        let r = a - from;
        const near = Math.round((f.r + r) / 45) * 45 - f.r;
        if (Math.abs(near - r) < 4) r = near;
        c = { ...still, ox, oy, r };
        setXf(c);
      },
      () => commit(c),
    );
  };
  // A corner: the opposite one stays. Shapes, notes and tables take any
  // proportions; pictures, writing and groups keep theirs.
  const stretch = (e: React.PointerEvent, sx: number, sy: number) => {
    const f = frame!,
      mid = { ...still, r: f.r, ox: f.x + f.w / 2, oy: f.y + f.h / 2 };
    const [ox, oy] = moved(mid, sx > 0 ? f.x : f.x + f.w, sy > 0 ? f.y : f.y + f.h);
    const free = one && (one.type === "note" || one.type === "table" || (one.type === "shape" && !isLine(one) && !EVEN.includes(one.kind || ""))) ? one : null;
    const full = Math.hypot(f.w, f.h);
    let c: Change | null = null,
      next: Item | null = null;
    pull(
      e,
      (x, y) => {
        if (free) {
          const a = (f.r * Math.PI) / 180,
            vx = (x - ox) * Math.cos(a) + (y - oy) * Math.sin(a),
            vy = -(x - ox) * Math.sin(a) + (y - oy) * Math.cos(a);
          const w = Math.max(24, vx * sx),
            h = Math.max(24, vy * sy);
          const mx = (sx * w) / 2,
            my = (sy * h) / 2;
          const cx = ox + mx * Math.cos(a) - my * Math.sin(a),
            cy = oy + mx * Math.sin(a) + my * Math.cos(a);
          next = { ...free, w: Math.round(w), h: Math.round(h), x: Math.round(cx - w / 2), y: Math.round(cy - h / 2) };
          setDraft(next);
        } else {
          c = { ...still, ox, oy, k: Math.max(0.08, Math.min(12, Math.hypot(x - ox, y - oy) / full)) };
          setXf(c);
        }
      },
      () => {
        setDraft(null);
        if (next) each((s) => s, () => next!);
        commit(c);
      },
    );
  };

  /* ——— What the bars hold ——— */
  const pick = (m: Mode, keep = false) => {
    setMode(m);
    if (m !== "select") setSel([]);
    if (!keep) setPanel("");
  };
  const toggle = (x: typeof panel) => setPanel(panel === x ? "" : x);
  const after = (run: () => void) => () => {
    run();
    if (!pinned) setPanel("");
  };
  const file = useRef<HTMLInputElement>(null);
  const choose = (accept: string) => {
    file.current!.accept = accept;
    file.current!.click();
  };
  const fresh = (i: Partial<Item> & Pick<Item, "type" | "w" | "h">): Item => ({ id: uid(), color: pen.color === "#ffffff" && !dark ? "#15191e" : pen.color, size: 4, x: Math.round((W - i.w) / 2), y: Math.round((H - i.h) / 2 - 40), ...i });
  const dark = ["green", "black", "blackgrid"].includes(paper.bg || "");
  const flowChart = () => {
    const box = (k: string, text: string, y: number, w = 230, h = 70) => fresh({ type: "shape", kind: k, text, fs: 24, w, h, x: W / 2 - w / 2, y });
    const c = box("rounded", "", 0).color;
    const arrow = (x0: number, y0: number, x1: number, y1: number) => lineItem("point", x0, y0, x1, y1, c, 4);
    const m = W / 2;
    add(
      box("rounded", t("البداية", "Start"), 50), arrow(m, 124, m, 166), box("rect", t("خطوة", "Step"), 170), arrow(m, 244, m, 286),
      box("diamond", t("قرار؟", "Choice?"), 290, 230, 130), arrow(m, 424, m, 466), box("rounded", t("النهاية", "End"), 470),
      arrow(m + 119, 355, m + 212, 355), { ...box("rect", t("خطوة أخرى", "Other step"), 320), x: m + 216 },
    );
  };
  const tactic = (k: string) => {
    const court = fresh({ type: "shape", kind: k, w: 960, h: 560, x: 160, y: 24, color: "#ffffff", fill: k === "football" ? "#3f9a55" : "#c98a4b", size: 3, lock: true });
    const team = (fill: string, x: number) =>
      Array.from({ length: 5 }, (_, n) => fresh({ type: "shape", kind: "circle", fill, color: "#ffffff", size: 3, text: String(n + 1), fs: 24, w: 46, h: 46, x: x + (n % 2) * 110, y: 90 + n * 94 }));
    edit((s) => ({ ...s, items: [...(s.items || []), court, ...team("#c62f3a", 300), ...team("#2563c9", 830)] }));
    pick("select");
  };
  const button = (label: string, icon: ReactNode, run: () => void, o: { on?: boolean; off?: boolean; open?: boolean; cls?: string } = {}) => (
    <button type="button" className={"wb-b" + (o.on ? " on" : "") + (o.cls ? " " + o.cls : "")} title={label} aria-label={label} aria-pressed={o.on} aria-expanded={o.open} disabled={o.off} onClick={run}>
      {icon}
    </button>
  );
  const dot = (c: string, on: boolean, run: () => void) => (
    <button key={c} type="button" className={"wb-dot" + (on ? " on" : "")} aria-label={t(...(NAMES[c] || ["لون", "Colour"]))} title={t(...(NAMES[c] || ["لون", "Colour"]))} aria-pressed={on} onClick={run}>
      <i style={{ background: c }} />
    </button>
  );
  const nibIcon = (tool: Ink["tool"]) => (
    <svg viewBox="0 0 40 44" aria-hidden="true">
      <path d="M11 11q6-7 12-5t-3 8q-3 4 9 0" fill="none" stroke="currentColor" strokeWidth={tool === "marker" ? 5 : tool === "fountain" ? 3.4 : 2.4} opacity={tool === "marker" ? 0.55 : 1} strokeLinecap="round" />
      {tool === "fountain" ? (
        <><path d="M20 19l8 13-3 9H15l-3-9z" fill="#e6eaef" /><path d="M20 22v9" stroke="#39424d" strokeWidth="1.6" /><circle cx="20" cy="32" r="1.8" fill="#39424d" /></>
      ) : tool === "pen" ? (
        <path d="M20 19l3 6 4 17H13l4-17z" fill="#e6eaef" />
      ) : (
        <><rect x="12" y="24" width="16" height="18" rx="2" fill="#e6eaef" /><path d="M14 24l2-5h8l2 5z" fill="#aab3bd" /></>
      )}
    </svg>
  );
  const row = (icon: ReactNode, name: string, run: (() => void) | null, on?: boolean, why?: string) => (
    <li>
      {run && on === undefined ? (
        <button type="button" className="wb-row" onClick={run}>{icon}<span>{name}</span></button>
      ) : (
        <div className="wb-row">
          {icon}<span>{name}</span>
          {why && (
            <button type="button" className="wb-why" aria-label={t("شرح: ", "About: ") + name} aria-expanded={help === name} onClick={() => setHelp(help === name ? "" : name)}><CircleHelp aria-hidden="true" /></button>
          )}
          <button type="button" role="switch" className="wb-switch" aria-checked={on} aria-label={name} onClick={run!} />
        </div>
      )}
      {why && help === name && <p className="wb-help">{why}</p>}
    </li>
  );
  const tool = (icon: ReactNode, ar_: string, en: string, run: () => void) => (
    <button type="button" className="wb-tool" onClick={after(run)}>{icon}<span>{t(ar_, en)}</span></button>
  );
  const sub = (x: typeof panel) => () => setTimeout(() => setPanel(x));
  const shapeButton = (k: string, s: readonly [string, string, ...unknown[]], run: () => void) => (
    <button key={k} type="button" className="wb-shape" title={t(s[0], s[1])} aria-label={t(s[0], s[1])} onClick={run}>
      <svg viewBox="-6 -6 62 62" aria-hidden="true">
        <ItemView i={{ id: k, type: "shape", kind: k, x: 0, y: k === "ellipse" || k === "rect" ? 8 : LINES.includes(k) ? 13 : 0, w: 50, h: k === "ellipse" || k === "rect" ? 34 : LINES.includes(k) ? 24 : 50, r: LINES.includes(k) ? -45 : 0, color: "#4ea3f0", size: 3 }} />
      </svg>
    </button>
  );
  const shape = (k: string) => () => {
    setKind(k);
    pick("shape");
    say(t("اسحب على السبورة لرسم الشكل", "Drag on the board to draw the shape"));
  };
  const addPage = () => {
    p.addPage();
    say(t("تم إنشاء سبورة جديدة", "A new board has been created"));
  };
  const panelDir = ar ? "rtl" : "ltr";
  const shown: Paper = rubbing || draft ? { ...paper, strokes: rubbing || paper.strokes, items: (paper.items || []).map((i) => (draft?.id === i.id ? draft : i)) } : paper;
  const empty = !paper.strokes.length && !paper.items?.length;
  const h = 1 / view.k;
  const message = p.busy || p.notice || toast;

  return (
    <>
      <div
        ref={stage}
        className={"wb-stage is-" + (split ? "split" : mode)}
        style={{ background: (BACKGROUNDS[paper.bg || "paper"] || BACKGROUNDS.paper)[2] }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={() => setCursor(null)}
        onDoubleClick={() => mode === "select" && one && write(one)}
      >
        <div className="wb-view" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <PaperView
            paper={shown}
            selected={sel}
            tf={xf ? `translate(${xf.ox + xf.dx} ${xf.oy + xf.dy}) rotate(${xf.r}) scale(${xf.k}) translate(${-xf.ox} ${-xf.oy})` : undefined}
            svg={p.svg}
            className="wb-page"
            title={t("سبورة ", "Board ") + p.page}
          >
            <g ref={live} className="wb-ui" />
            {draft && !(paper.items || []).some((i) => i.id === draft.id) && <g className="wb-ui"><ItemView i={draft} /></g>}
            {split && <path className="wb-ui" d={`M${W / 2} -720V1500`} stroke="#3b7dd8" strokeWidth={3 * h} />}
            {loop && <polyline className="wb-ui" points={loop.join(" ")} fill="#2f7fd61a" stroke="#2f7fd6" strokeWidth={2.5 * h} strokeDasharray={`${8 * h} ${7 * h}`} />}
            {mode === "select" && shownFrame && !editing && (
              <g className="wb-ui" transform={`rotate(${shownFrame.r} ${shownFrame.x + shownFrame.w / 2} ${shownFrame.y + shownFrame.h / 2})`}>
                <rect x={shownFrame.x} y={shownFrame.y} width={shownFrame.w} height={shownFrame.h} fill="#8fa0b326" stroke="#46525f" strokeWidth={1.8 * h} strokeDasharray={`${2 * h} ${4 * h}`} pointerEvents="none" />
                {!locked && (
                  <>
                    <path d={`M${shownFrame.x + shownFrame.w / 2} ${shownFrame.y}v${-40 * h}`} stroke="#46525f" strokeWidth={2.5 * h} />
                    <g className="wb-grab" onPointerDown={turn} role="img" aria-label={t("لفّ", "Turn")} transform={`translate(${shownFrame.x + shownFrame.w / 2} ${shownFrame.y - 48 * h}) scale(${h})`}>
                      <circle r={24} fill="transparent" /><circle r={15} fill="#4b5563" />
                      <RotateCw x={-9} y={-9} width={18} height={18} color="#fff" />
                    </g>
                    {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => (
                      <g key={sx + "," + sy} className="wb-grab wb-corner" onPointerDown={(e) => stretch(e, sx, sy)} transform={`translate(${shownFrame.x + (sx > 0 ? shownFrame.w : 0)} ${shownFrame.y + (sy > 0 ? shownFrame.h : 0)}) scale(${h})`}>
                        <circle r={24} fill="transparent" /><circle r={12} fill="#fff" stroke="#00000030" /><circle r={4.5} fill="#333c46" />
                      </g>
                    ))}
                  </>
                )}
              </g>
            )}
            {rulerOn && <Ruler at={ruler} set={setRuler} drag={pull} t={t} />}
            {gadgets.includes("compass") && <Compass at={compass} set={setCompass} drag={pull} />}
          </PaperView>
        </div>
        {cursor && mode === "erase" && !split && (
          <i className="wb-rubber" style={{ width: prefs.rub * view.k, height: prefs.rub * view.k, left: cursor.x - (stage.current?.getBoundingClientRect().left || 0), top: cursor.y - (stage.current?.getBoundingClientRect().top || 0) }} />
        )}
        {editing && (
          <textarea
            key={editing.item.id}
            className={"wb-edit " + editing.item.type}
            dir="auto"
            // oxlint-disable-next-line jsx-a11y/no-autofocus
            autoFocus
            aria-label={t("نص", "Text")}
            placeholder={t("اكتب هنا…", "Type here…")}
            defaultValue={editing.item.text}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
            onBlur={(e) => finish(e.currentTarget.value)}
            style={{
              left: view.x + editing.item.x * view.k - (editing.item.w ? 0 : ar ? 300 : 0),
              top: view.y + editing.item.y * view.k,
              width: editing.item.w ? Math.max(180, editing.item.w * view.k) : 300,
              height: Math.max(56, editing.item.h * view.k),
              fontSize: Math.max(14, (editing.item.fs || 26) * view.k),
              color: editing.item.type === "note" ? "#27303a" : editing.item.color,
            }}
          />
        )}
      </div>

      {/* The small bar under what is chosen. */}
      {mode === "select" && shownFrame && !xf && !editing && count > 0 && (
        <div className="wb-mini" dir="ltr" role="toolbar" aria-label={t("أدوات المحدد", "Selection tools")} style={miniAt(shownFrame, view, stage.current)}>
          {!locked && !(one && one.type === "image") && button(t("اللون والتعبئة", "Colour and fill"), <PaintBucket />, () => toggle("fill"), { open: panel === "fill" })}
          {!locked && one && ["note", "text", "shape"].includes(one.type) && !isLine(one) && button(t("كتابة نص", "Write text"), <Type />, () => write(one))}
          {!locked && one?.text && button(t("تكبير الخط", "Larger text"), <AArrowUp />, () => resizeText(1.15))}
          {!locked && one?.text && button(t("تصغير الخط", "Smaller text"), <AArrowDown />, () => resizeText(1 / 1.15))}
          {button(t("نسخ", "Copy"), <Copy />, copy)}
          {button(locked ? t("فك القفل", "Unlock") : t("قفل", "Lock"), locked ? <LockOpen /> : <Lock />, () => each((s) => ({ ...s, lock: !locked }), (i) => ({ ...i, lock: !locked })), { on: locked })}
          <span className="wb-line" />
          {button(t("حذف", "Delete"), <Trash2 />, remove, { off: locked })}
          {panel === "fill" && (
            <div className="wb-panel wb-fill" dir={panelDir}>
              <p>{t("لون الخط", "Line colour")}</p>
              <div className="wb-dots">{ALL.map((c) => dot(c, false, () => each((s) => ({ ...s, color: c }), (i) => (i.type === "image" ? i : { ...i, color: c }))))}</div>
              {picked.items.some((i) => ["shape", "note", "table"].includes(i.type) && !isLine(i)) && (
                <>
                  <p>{t("التعبئة", "Fill")}</p>
                  <div className="wb-dots">
                    {["#fde68a", "#fbcfe8", "#bbf7d0", "#bfdbfe", ...ALL.slice(1, 4)].map((c) => dot(c, false, () => each((s) => s, (i) => (isLine(i) || i.type === "image" || i.type === "text" ? i : { ...i, fill: c }))))}
                    <button type="button" className="wb-dot none" aria-label={t("بدون تعبئة", "No fill")} title={t("بدون تعبئة", "No fill")} onClick={() => each((s) => s, (i) => ({ ...i, fill: undefined }))}><i /></button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {gadgets.includes("compass") && (
        <div className="wb-hint" dir={panelDir}>
          <span>{t("حرّك الدبوس، واسحب النقطة الزرقاء لتغيير الاتساع.", "Move the pin; drag the blue point to set the width.")}</span>
          <button type="button" onClick={() => add(fresh({ type: "shape", kind: "circle", w: compass.radius * 2, h: compass.radius * 2, x: compass.x - compass.radius, y: compass.y - compass.radius, size: pen.size }))}>{t("ارسم الدائرة", "Draw the circle")}</button>
          <button type="button" onClick={shut("compass")}>{t("إغلاق", "Close")}</button>
        </div>
      )}
      {rulerOn && !gadgets.includes("compass") && (
        <div className="wb-hint" dir={panelDir}>
          <span>{t("اكتب بجانب الحافة العليا ليخرج الخط مستقيمًا.", "Draw beside the top edge for a straight line.")}</span>
          <button type="button" onClick={shut("ruler")}>{t("إغلاق", "Close")}</button>
        </div>
      )}
      {gadgets.includes("stopwatch") && <Stopwatch t={t} close={shut("stopwatch")} />}
      {gadgets.includes("countdown") && <Countdown t={t} close={shut("countdown")} />}
      {gadgets.includes("votes") && <Votes t={t} close={shut("votes")} />}
      {gadgets.includes("calculator") && <Calculator t={t} close={shut("calculator")} />}
      {gadgets.includes("video") && <Video t={t} close={shut("video")} />}
      {gadgets.includes("browser") && <div dir={panelDir}><Browser t={t} close={shut("browser")} insert={insert} /></div>}

      <input ref={file} type="file" hidden aria-label={t("ملف", "File")} onChange={(e) => (open(e.target.files), (e.target.value = ""))} />

      <div className={"wb-bars" + (prefs.swap ? " swap" : "")} dir="ltr">
        {/* Left: the file */}
        <div className="wb-bar wb-left" role="toolbar" aria-label={t("السبورة", "Board")}>
          {!p.embedded && <a className="wb-b" href="/lms" title={t("خروج", "Exit")} aria-label={t("خروج", "Exit")}><LogOut aria-hidden="true" /></a>}
          {button(t("القائمة", "Menu"), <Menu />, () => toggle("menu"), { on: panel === "menu", open: panel === "menu" })}
          {button(t("حفظ", "Save"), <Save />, () => toggle("save"), { open: panel === "save", off: empty })}
          {button(t("مشاركة", "Share"), <Share2 />, () => toggle("share"), { open: panel === "share", off: empty })}
          <span className="wb-line" />
          {button(t("راحة العين", "Eye comfort"), <Eye />, () => edit((s) => ({ ...s, bg: ["plain", "lines"].includes(s.bg || "") ? (s.bg === "lines" ? "paper" : "kraft") : s.bg === "kraft" ? "plain" : "lines" })), { on: ["paper", "kraft", "green", "black", "blackgrid"].includes(paper.bg || "paper") })}
          {panel === "menu" && (
            <div className="wb-panel wb-menu" dir={panelDir}>
              <ul>
                {row(<SquareSplitHorizontal className="duo" />, t("تقسيم السبورة لاثنين", "Split-Screen Writing"), () => (setSplit(!split), setSel([]), setPanel("")), split || undefined)}
                {row(<PenPair />, t("الكتابة بلونين", "Dual-color Writing"), () => prefer({ dual: !prefs.dual }), prefs.dual, t("الطرف الرفيع يكتب بلون القلم، والطرف العريض أو الإصبع بالأحمر.", "The thin tip writes in the pen's colour; the wide tip or a finger writes in red."))}
                {row(<ZoomIn className="duo" />, t("التكبير بإصبعين", "2 Fingers Zooming"), () => prefer({ zoom: !prefs.zoom, multi: prefs.zoom }), prefs.zoom, t("ضع إصبعين وباعد بينهما للتكبير. يتوقف معه تعدد الكتابة.", "Spread two fingers to zoom in. Multi-touch writing stops meanwhile."))}
                {row(<Hand className="duo" />, t("كتابة أكثر من شخص معًا", "Multi-touch Writing"), () => prefer({ multi: !prefs.multi, zoom: !prefs.multi ? false : prefs.zoom }), prefs.multi)}
                <li className="sep" />
                {row(<CaseSensitive className="duo" />, t("تحويل الخط إلى نص", "Text Recognition"), () => (canRead ? prefer({ words: !prefs.words }) : say(t("متصفح هذا الجهاز لا يدعم تحويل الخط إلى نص.", "This device's browser cannot turn handwriting into text."))), prefs.words && canRead)}
                {row(<Triangle className="duo" />, t("ضبط الأشكال المرسومة", "Shape Recognition"), () => prefer({ shapes: !prefs.shapes }), prefs.shapes)}
                <li className="sep" />
                {row(<ArrowLeftRight className="duo" />, t("تبديل مكان القوائم", "Menu Position"), () => prefer({ swap: !prefs.swap }), prefs.swap)}
                {row(<Wallpaper className="duo" />, t("الخلفية", "Background"), () => setPanel("bg"))}
                {row(<FolderOpen className="duo" />, t("فتح صورة أو PDF", "Open"), () => choose("image/jpeg,image/png,image/webp,image/gif,application/pdf"))}
                <li className="sep" />
                {row(<BookOpen className="duo" />, t("المصحف", "Mushaf"), () => p.onMode("quran"))}
                {row(<Languages className="duo" />, t("الحروف", "Letters"), () => p.onMode("letters"))}
                {row(<Maximize className="duo" />, p.full ? t("الخروج من ملء الشاشة", "Exit full screen") : t("ملء الشاشة", "Full screen"), () => (setPanel(""), p.onFull()))}
                {p.onLang && row(<Globe className="duo" />, t("English", "العربية"), p.onLang)}
                {row(<Info className="duo" />, t("عن السبورة", "About"), () => setPanel("about"))}
              </ul>
            </div>
          )}
          {panel === "bg" && (
            <div className="wb-panel wb-bgs" dir={panelDir} role="radiogroup" aria-label={t("الخلفية", "Background")}>
              {Object.entries(BACKGROUNDS).map(([k, b]) => (
                <button key={k} type="button" role="radio" aria-checked={(paper.bg || "paper") === k} onClick={() => edit((s) => ({ ...s, bg: k }))}>
                  <PaperView paper={{ strokes: [], marks: {}, bg: k }} /> {t(b[0], b[1])}
                </button>
              ))}
            </div>
          )}
          {panel === "about" && (
            <div className="wb-panel wb-text" dir={panelDir}>
              <b>{t("سبورة أكاديمية أمة", "UMA Academy board")}</b>
              <p>{t("كل صفحة تُحفظ وحدها أثناء الكتابة، وتجدها على أي جهاز تدخل منه بحسابك.", "Every page is saved as you write and opens on any device you sign in from.")}</p>
              <p>{t("للتعديل على ما كتبت: اختر أداة التحديد ثم ارسم حوله.", "To change something you wrote, take the selection tool and circle it.")}</p>
            </div>
          )}
          {panel === "save" && (
            <div className="wb-panel wb-text" dir={panelDir}>
              <p role="status">{p.saved}</p>
              <button type="button" className="wb-go" disabled={p.saving} onClick={() => (setSel([]), p.download())}><Download aria-hidden="true" /> {p.saving ? t("جارٍ التجهيز…", "Preparing…") : t("تنزيل الصفحة كصورة", "Download the page as a picture")}</button>
            </div>
          )}
          {panel === "share" && <div className="wb-panel wb-share" dir={panelDir}>{p.share}</div>}
        </div>

        {/* Middle: pens */}
        <div className="wb-bar wb-mid" role="toolbar" aria-label={t("أدوات الكتابة", "Writing tools")}>
          {!split && (
            <>
              <button type="button" className={"wb-b wb-nib" + (mode === "draw" ? " on" : "")} style={{ color: pen.color }} aria-label={t("القلم", "Pen")} title={t("القلم", "Pen")} aria-pressed={mode === "draw"} onClick={() => (mode === "draw" ? toggle("pen") : pick("draw"))}>{nibIcon(pen.tool)}</button>
              {BAR.map((c) => dot(c, mode === "draw" && pen.color === c, () => (setPen({ color: pen.color === c && mode === "draw" ? "#15191e" : c }), pick("draw"))))}
              {button(t("خيارات القلم", "Pen options"), panel === "pen" ? <ChevronDown /> : <ChevronUp />, () => (pick("draw", true), toggle("pen")), { open: panel === "pen", cls: "thin" })}
              <span className="wb-line" />
              {button(t("ممحاة", "Eraser"), <Eraser className="duo" />, () => (mode === "erase" ? toggle("erase") : pick("erase")), { on: mode === "erase", open: panel === "erase" })}
              {button(t("تحديد", "Select"), <LassoSelect className="duo" />, () => pick("select"), { on: mode === "select" })}
            </>
          )}
          {split && <button type="button" className="wb-b wide" onClick={() => setSplit(false)}>{t("إنهاء التقسيم", "End split screen")}</button>}
          {button(t("أدوات أكثر", "More tools"), <span className="wb-more-dots"><i /><i /><i /></span>, () => toggle("more"), { on: panel === "more", open: panel === "more" })}
          <span className="wb-line" />
          {button(t("تراجع", "Undo"), <Undo2 />, () => (setSel([]), p.step("undo")), { off: !p.canUndo })}
          {button(t("إعادة", "Redo"), <Redo2 />, () => (setSel([]), p.step("redo")), { off: !p.canRedo })}
          <span className="wb-line" />
          {button(t("مسح السبورة", "Clear the board"), <Trash2 />, () => (setSel([]), edit((s) => ({ ...s, strokes: [], items: [] })), say(t("تم المسح. «تراجع» يعيدها.", "Cleared. Undo brings it back."))), { off: empty })}

          {panel === "pen" && (
            <div className="wb-panel wb-pen" dir="ltr">
              <div className="wb-pen-size">
                <svg viewBox="0 0 200 80" aria-hidden="true">
                  {(() => {
                    const { "stroke-width": strokeWidth, ...rest } = paint(pen.tool, pen.color, pen.tool === "marker" ? pen.size * 4 : pen.size);
                    return <path d={sample(pen.tool, pen.tool === "marker" ? pen.size * 4 : pen.size)} {...rest} strokeWidth={strokeWidth} strokeLinecap="round" />;
                  })()}
                </svg>
                <output>{pen.size}px</output>
                <input type="range" min={2} max={28} value={pen.size} dir="ltr" aria-label={t("السُّمك", "Thickness")} onChange={(e) => setPen({ size: +e.target.value })} />
              </div>
              <div className="wb-pen-look">
                <b>{t("القلم أو الإصبع", "Standard Pen/Finger")}</b>
                <div className="wb-dots eight">
                  {ALL.map((c) => dot(c, pen.color === c, () => setPen({ color: c })))}
                  <label className={"wb-dot any" + (ALL.includes(pen.color) ? "" : " on")} title={t("لون آخر", "Another colour")}>
                    <i /><input type="color" value={pen.color} aria-label={t("لون آخر", "Another colour")} onChange={(e) => setPen({ color: e.target.value })} />
                  </label>
                </div>
                <div className="wb-nibs">
                  {(["pen", "fountain", "marker"] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={pen.tool === k} aria-label={k === "pen" ? t("قلم عادي", "Ballpoint") : k === "fountain" ? t("قلم حبر", "Fountain pen") : t("قلم تحديد", "Highlighter")} title={k === "pen" ? t("قلم عادي", "Ballpoint") : k === "fountain" ? t("قلم حبر", "Fountain pen") : t("قلم تحديد", "Highlighter")} onClick={() => setPen({ tool: k })}>{nibIcon(k)}</button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {panel === "erase" && (
            <div className="wb-panel wb-rub" dir={panelDir}>
              {[16, 26, 46, 80].map((n) => (
                <button key={n} type="button" aria-pressed={prefs.rub === n} aria-label={t("مقاس الممحاة ", "Eraser size ") + n} onClick={() => prefer({ rub: n })}><i style={{ width: 8 + n / 2, height: 8 + n / 2 }} /></button>
              ))}
            </div>
          )}
          {panel === "more" && (
            <div className="wb-panel wb-more" dir={panelDir}>
              <header>
                <b>{t("أدوات أكثر", "More Tools")}</b>
                <button type="button" className={"wb-pin" + (pinned ? " on" : "")} aria-pressed={pinned} aria-label={t("تثبيت القائمة مفتوحة", "Keep this open")} title={t("تثبيت القائمة مفتوحة", "Keep this open")} onClick={() => setPinned(!pinned)}>{pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}</button>
              </header>
              <div className="wb-cols">
                <div>
                  {tool(<Picture />, "إضافة صورة", "Insert Picture", () => choose("image/jpeg,image/png,image/webp,image/gif"))}
                  {tool(<VideoIcon />, "فتح فيديو", "Open Video", () => gadget("video"))}
                  {tool(<FileText />, "فتح مستند PDF", "Open Document", () => choose("application/pdf"))}
                  {tool(<Archive />, "مكتبة المصادر", "Resource Library", sub("library"))}
                  {tool(<Globe />, "البحث عن صور", "Browser", () => gadget("browser"))}
                </div>
                <div>
                  {tool(<Shapes />, "أشكال", "Shape", sub("shapes"))}
                  {tool(<RulerIcon />, "مسطرة", "Ruler", () => gadget("ruler"))}
                  {tool(<Gauge />, "فرجار", "Compass", () => gadget("compass"))}
                  {tool(<Table />, "جدول", "Table", sub("table"))}
                  {tool(<Type />, "كتابة نص", "Text", () => (pick("text", pinned), say(t("المس مكان الكتابة على السبورة", "Tap where the text goes"))))}
                </div>
                <div>
                  {tool(<Workflow />, "مخطط انسيابي", "Flow Chart", sub("flow"))}
                  {tool(<Goal />, "لوحة الخطط", "Tactic Board", sub("tactic"))}
                  {tool(<StickyNote />, "ملاحظة", "Note", () => {
                    const n = fresh({ type: "note", w: 230, h: 170, fill: "#fde68a", fs: 26, text: "" });
                    add(n);
                    setEditing({ item: n, fresh: false });
                  })}
                </div>
                <div>
                  {tool(<Timer />, "ساعة إيقاف", "Stopwatch", () => gadget("stopwatch"))}
                  {tool(<Hourglass />, "عد تنازلي", "Countdown", () => gadget("countdown"))}
                  {tool(<Vote />, "التصويت", "Voting Machine", () => gadget("votes"))}
                  {tool(<CalcIcon />, "آلة حاسبة", "Calculator", () => gadget("calculator"))}
                </div>
              </div>
            </div>
          )}
          {panel === "shapes" && (
            <div className="wb-panel wb-shapes" dir={panelDir}>
              <div role="tablist" aria-label={t("أشكال", "Shapes")}>
                {(["2d", "3d"] as const).map((k) => <button key={k} type="button" role="tab" aria-selected={shapeTab === k} onClick={() => setShapeTab(k)}>{k}</button>)}
              </div>
              <div className="wb-shape-grid">{Object.entries(shapeTab === "2d" ? FLAT : SOLID).map(([k, s]) => shapeButton(k, s, shape(k)))}</div>
            </div>
          )}
          {panel === "flow" && (
            <div className="wb-panel wb-flow" dir={panelDir}>
              <div className="wb-shape-grid">{["rounded", "rect", "diamond", "parallelogram", "document", "point"].map((k) => shapeButton(k, FLAT[k], shape(k)))}</div>
              <button type="button" className="wb-go" onClick={() => (flowChart(), setPanel(""))}>{t("أضف مخططًا جاهزًا", "Add a ready flow chart")}</button>
            </div>
          )}
          {panel === "tactic" && (
            <div className="wb-panel wb-flow" dir={panelDir}>
              {Object.entries(PITCH).map(([k, s]) => <button key={k} type="button" className="wb-go" onClick={() => (tactic(k), setPanel(""))}>{t(s[0], s[1])}</button>)}
            </div>
          )}
          {panel === "table" && <TablePick t={t} dir={panelDir} done={(rows, cols) => (add(fresh({ type: "table", rows, cols, w: cols * 130, h: rows * 62, size: 3 })), setPanel(""))} />}
          {panel === "library" && (
            <div className="wb-panel wb-library" dir={panelDir}>
              <b>{t("مكتبة المصادر", "Resource library")}</b>
              <div>
                <button type="button" onClick={() => p.onMode("quran")}><BookOpen aria-hidden="true" /> {t("المصحف", "Mushaf")}</button>
                <button type="button" onClick={() => p.onMode("letters")}><Languages aria-hidden="true" /> {t("بطاقات الحروف", "Letter cards")}</button>
              </div>
              <p>{t("صور استخدمتها على هذه السبورة", "Pictures used on this board")}</p>
              <div className="wb-used">
                {[...new Map(p.pages.flatMap((s) => (lift(s || NONE).items || []).filter((i) => i.type === "image" && i.src)).map((i) => [i.src!, i])).values()].map((i) => (
                  <button key={i.src} type="button" aria-label={t("أضف الصورة", "Add the picture")} onClick={() => (add({ ...i, id: uid(), lock: false, r: 0, ...fitted(i) }), setPanel(""))}><img src={i.src} alt="" /></button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: pages */}
        <div className="wb-bar wb-right" role="toolbar" aria-label={t("الصفحات", "Pages")}>
          {button(t("سبورة جديدة", "New board"), <CopyPlus />, addPage)}
          {button(t("السابقة", "Previous"), <ChevronLeft />, () => p.goPage(p.page - 1), { off: p.page <= 1 })}
          <button type="button" className="wb-b wb-count" aria-expanded={panel === "pages"} aria-label={t(`صفحة ${p.page} من ${p.pages.length}، كل الصفحات`, `Page ${p.page} of ${p.pages.length}, all pages`)} onClick={() => toggle("pages")}>{p.page}/{p.pages.length}</button>
          {button(t("التالية", "Next"), <ChevronRight />, () => p.goPage(p.page + 1), { off: p.page >= p.pages.length })}
          {panel === "pages" && (
            <div className="wb-panel wb-thumbs">
              {p.pages.map((s, i) => (
                <button key={i} type="button" aria-current={p.page === i + 1 ? "page" : undefined} aria-label={t("صفحة ", "Page ") + (i + 1)} onClick={() => (p.goPage(i + 1), setPanel(""))}>
                  <PaperView paper={s || NONE} /><span>{i + 1}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {split &&
        ([0, 1] as const).map((n) => (
          <div key={n} className={"wb-bar wb-side s" + n} dir="ltr" role="toolbar" aria-label={n ? t("أدوات الجهة اليمنى", "Right side tools") : t("أدوات الجهة اليسرى", "Left side tools")}>
            {[BAR[0], "#15191e", ...BAR.slice(1)].map((c) => dot(c, !sides[n].erase && sides[n].color === c, () => setSides((s) => s.map((x, i) => (i === n ? { color: c, erase: false } : x)) as [Side, Side])))}
            {button(t("ممحاة", "Eraser"), <Eraser className="duo" />, () => setSides((s) => s.map((x, i) => (i === n ? { ...x, erase: !x.erase } : x)) as [Side, Side]), { on: sides[n].erase })}
          </div>
        ))}

      <div className="wb-toast" role="status" data-on={!!message} dir={panelDir}>
        {message}
        {!p.busy && p.notice && <button type="button" onClick={p.clearNotice} aria-label={t("إغلاق", "Close")}><X aria-hidden="true" /></button>}
      </div>
    </>
  );
}

const NONE: Paper = { strokes: [], marks: {} };
const EVEN = ["circle", "square", "cube", "sphere", "star", "khatam", "spark", "smile"];
const fitted = (i: Item) => {
  const k = Math.min(1, 560 / i.w, 380 / i.h);
  return { w: i.w * k, h: i.h * k, x: (W - i.w * k) / 2, y: (H - i.h * k) / 2 - 40 };
};
// Under the frame; above it when there is no room below.
function miniAt(f: { x: number; y: number; w: number; h: number; r: number }, v: { k: number; x: number; y: number }, el: HTMLElement | null): React.CSSProperties {
  const a = (Math.abs(f.r) * Math.PI) / 180,
    half = (Math.abs(f.w * Math.sin(a)) + Math.abs(f.h * Math.cos(a))) / 2;
  const cx = v.x + (f.x + f.w / 2) * v.k,
    cy = v.y + (f.y + f.h / 2) * v.k;
  const w = el?.clientWidth || 1280,
    h = el?.clientHeight || 720;
  let top = cy + half * v.k + 20;
  if (top > h - 140) top = cy - half * v.k - 130;
  return { left: Math.max(150, Math.min(w - 150, cx)), top: Math.max(12, Math.min(h - 140, top)) };
}
const PenPair = () => (
  <svg viewBox="0 0 24 24" className="duo" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 21l3-9 3 9zM14 21v-7a3 3 0 016 0v7z" /><path d="M5 7q4-5 4-1" stroke="#2f7fd6" /><path d="M15 7q4-5 4-1" stroke="#d8343f" />
  </svg>
);
function TablePick({ t, dir, done }: { t: (a: string, e: string) => string; dir: string; done: (rows: number, cols: number) => void }) {
  const [at, setAt] = useState([3, 4]);
  return (
    <div className="wb-panel wb-table" dir={dir}>
      <b><Grid2x2 aria-hidden="true" /> {at[0]} × {at[1]}</b>
      <div dir="ltr">
        {Array.from({ length: 48 }, (_, i) => {
          const r = Math.floor(i / 8) + 1,
            c = (i % 8) + 1;
          return <button key={i} type="button" className={r <= at[0] && c <= at[1] ? "on" : ""} aria-label={t(`${r} صفوف × ${c} أعمدة`, `${r} rows × ${c} columns`)} onPointerEnter={() => setAt([r, c])} onFocus={() => setAt([r, c])} onClick={() => done(r, c)} />;
        })}
      </div>
    </div>
  );
}
