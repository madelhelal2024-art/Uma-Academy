// What the classroom whiteboard is made of (see Whiteboard.tsx): ink, shapes,
// pictures, tables and notes in page units, and the geometry they need.
export type Ink = {
  id: string;
  tool: "pen" | "marker" | "fountain";
  color: string;
  size: number;
  points: number[];
  lock?: boolean;
};
export type Item = {
  id: string;
  type: "shape" | "image" | "table" | "note" | "text";
  kind?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  // Degrees, around its middle.
  r?: number;
  color: string;
  size?: number;
  fill?: string;
  text?: string;
  fs?: number;
  src?: string;
  rows?: number;
  cols?: number;
  lock?: boolean;
};
export type Paper = {
  strokes: Ink[];
  items?: Item[];
  marks: Record<string, "hl" | "hide">;
  notes?: { id: string; x: number; y: number; text: string; color: string; size: number; anchor?: "start" }[];
  bg?: string;
  img?: string;
  imgBox?: { x: number; y: number; w: number; h: number };
  t?: number;
};
export const W = 1280,
  H = 720;
export const uid = () => Math.random().toString(36).slice(2, 10);
const r1 = (n: number) => Math.round(n * 10) / 10;

// Backgrounds: [Arabic, English, paper, line, pattern].
export const BACKGROUNDS: Record<string, [string, string, string, string, "" | "lines" | "grid" | "guide"]> = {
  paper: ["ورق مسطّر", "Lined paper", "#f0e7d6", "#b3a690", "lines"],
  kraft: ["ورق سادة", "Plain paper", "#f0e7d6", "", ""],
  plain: ["أبيض", "White", "#ffffff", "", ""],
  lines: ["أبيض مسطّر", "White, lined", "#ffffff", "#c3cedb", "lines"],
  guide: ["كراسة الخط", "Handwriting", "#ffffff", "#9db8d8", "guide"],
  grid: ["مربعات", "Grid", "#ffffff", "#cfd9e4", "grid"],
  green: ["سبورة خضراء", "Green board", "#14532d", "", ""],
  black: ["سبورة سوداء", "Black board", "#1b1f24", "", ""],
  blackgrid: ["سوداء بمربعات", "Black grid", "#1b1f24", "#3b434c", "grid"],
};

// Pages from before the whiteboard kept typed text apart and one picture
// filling the page; here both are items like the rest.
export function lift(s: Paper): Paper {
  if (!s.notes?.length && !s.img) return s;
  const old: Item[] = [];
  if (s.img) old.push({ id: "page-picture", type: "image", color: "", src: s.img, ...(s.imgBox || { x: 0, y: 0, w: W, h: H }), lock: !s.imgBox });
  for (const n of s.notes || []) {
    const lines = n.text.split("\n"),
      w = Math.round(Math.max(...lines.map((l) => [...l.replace(/\p{M}/gu, "")].length)) * n.size * 0.58 + 16),
      h = Math.round(lines.length * n.size * 1.5);
    const rtl = /[\u0590-\u08FF]/.test(n.text);
    old.push({ id: n.id, type: "text", text: n.text, color: n.color, fs: n.size, w, h, x: n.anchor ? (rtl ? n.x - w : n.x) : n.x - w / 2, y: n.y - h / 2 });
  }
  return { ...s, img: undefined, imgBox: undefined, notes: [], items: [...old, ...(s.items || [])] };
}
// A new picture, in the middle and no larger than half the page.
export const placed = (src: string, w: number, h: number): Item => {
  const k = Math.min(1, 620 / w, 400 / h);
  const pw = Math.round(w * k),
    ph = Math.round(h * k);
  return { id: uid(), type: "image", color: "", src, x: Math.round((W - pw) / 2), y: Math.round((H - ph) / 2) - 40, w: pw, h: ph };
};

/* ——— Ink ——— */
export function smooth(p: number[]) {
  if (p.length < 4) return "";
  let d = "M" + p[0] + " " + p[1];
  for (let i = 2; i < p.length - 2; i += 2) d += "Q" + p[i] + " " + p[i + 1] + " " + r1((p[i] + p[i + 2]) / 2) + " " + r1((p[i + 1] + p[i + 3]) / 2);
  return d + "L" + p[p.length - 2] + " " + p[p.length - 1];
}
// The fountain pen: thick where the hand is slow, thin where it is fast, as
// one filled outline.
export function nib(p: number[], size: number) {
  const n = p.length / 2;
  if (n < 2) return "";
  const a: string[] = [],
    b: string[] = [];
  let width = size * 0.6;
  for (let i = 0; i < n; i++) {
    const x = p[i * 2],
      y = p[i * 2 + 1],
      j = Math.max(0, i - 1),
      k = Math.min(n - 1, i + 1);
    const dx = p[k * 2] - p[j * 2],
      dy = p[k * 2 + 1] - p[j * 2 + 1],
      len = Math.hypot(dx, dy) || 1;
    const fast = Math.min(1, len / (k - j || 1) / 26);
    const end = Math.min(1, 0.35 + (Math.min(i, n - 1 - i) / 5) * 0.65);
    width += (size * (1.25 - 0.8 * fast) * end - width) * 0.4;
    const ox = (-dy / len) * (width / 2),
      oy = (dx / len) * (width / 2);
    a.push(r1(x + ox) + " " + r1(y + oy));
    b.push(r1(x - ox) + " " + r1(y - oy));
  }
  return "M" + a.join("L") + "L" + b.reverse().join("L") + "Z";
}
export const pathOf = (s: Ink) => (s.tool === "fountain" ? nib(s.points, s.size) : smooth(s.points));
// Points closer than a pixel or so add weight, not shape.
export function thin(p: number[], gap = 1.3) {
  const out = [r1(p[0]), r1(p[1])];
  for (let i = 2; i < p.length; i += 2)
    if (i === p.length - 2 || Math.hypot(p[i] - out[out.length - 2], p[i + 1] - out[out.length - 1]) >= gap) out.push(r1(p[i]), r1(p[i + 1]));
  return out;
}
// The eraser takes only what it touches: a stroke can become two.
export function rub(s: Ink, x: number, y: number, radius: number): Ink[] {
  const reach = radius + s.size / 2;
  const p = s.points;
  let near = false;
  for (let i = 0; i < p.length - 2 && !near; i += 2) near = toSegment(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) < reach;
  if (!near) return [s];
  // Long gaps are filled first, so a fast stroke is cut where it was touched.
  const q: number[] = [p[0], p[1]];
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2],
      ay = p[i - 1],
      steps = Math.max(1, Math.ceil(Math.hypot(p[i] - ax, p[i + 1] - ay) / 6));
    for (let k = 1; k <= steps; k++) q.push(r1(ax + ((p[i] - ax) * k) / steps), r1(ay + ((p[i + 1] - ay) * k) / steps));
  }
  const parts: number[][] = [[]];
  for (let i = 0; i < q.length; i += 2)
    if (Math.hypot(q[i] - x, q[i + 1] - y) < reach) parts.push([]);
    else parts[parts.length - 1].push(q[i], q[i + 1]);
  return parts.filter((a) => a.length >= 4).map((points, i) => ({ ...s, id: i ? uid() : s.id, points: thin(points, 3) }));
}
function toSegment(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax,
    dy = by - ay,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/* ——— Moving, turning and sizing ——— */
export type Box = { x: number; y: number; w: number; h: number; r: number };
// A move, a turn (degrees) and a size change around one point.
export type Change = { dx: number; dy: number; k: number; r: number; ox: number; oy: number };
export const still: Change = { dx: 0, dy: 0, k: 1, r: 0, ox: 0, oy: 0 };
export function moved(c: Change, x: number, y: number): [number, number] {
  const a = (c.r * Math.PI) / 180,
    px = (x - c.ox) * c.k,
    py = (y - c.oy) * c.k;
  return [c.ox + c.dx + px * Math.cos(a) - py * Math.sin(a), c.oy + c.dy + px * Math.sin(a) + py * Math.cos(a)];
}
export const inkAfter = (s: Ink, c: Change): Ink => {
  const points: number[] = [];
  for (let i = 0; i < s.points.length; i += 2) points.push(...moved(c, s.points[i], s.points[i + 1]).map(r1));
  return { ...s, points, size: r1(s.size * c.k) };
};
export const itemAfter = (i: Item, c: Change): Item => {
  const [cx, cy] = moved(c, i.x + i.w / 2, i.y + i.h / 2),
    w = i.w * c.k,
    h = i.h * c.k;
  return { ...i, x: r1(cx - w / 2), y: r1(cy - h / 2), w: r1(w), h: r1(h), r: r1(((i.r || 0) + c.r) % 360), fs: i.fs && r1(i.fs * c.k) };
};
const cornersOf = (i: Item) => {
  const c: Change = { ...still, r: i.r || 0, ox: i.x + i.w / 2, oy: i.y + i.h / 2 };
  return [[i.x, i.y], [i.x + i.w, i.y], [i.x + i.w, i.y + i.h], [i.x, i.y + i.h]].map(([x, y]) => moved(c, x, y));
};
export function boundsOf(inks: Ink[], items: Item[]): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number, m = 0) => {
    x0 = Math.min(x0, x - m);
    y0 = Math.min(y0, y - m);
    x1 = Math.max(x1, x + m);
    y1 = Math.max(y1, y + m);
  };
  for (const s of inks) for (let i = 0; i < s.points.length; i += 2) add(s.points[i], s.points[i + 1], s.size / 2);
  for (const i of items) for (const [x, y] of cornersOf(i)) add(x, y);
  return x1 < x0 ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0, r: 0 };
}
// Whether a tap is on it (reach: how near counts, for thin lines).
export const onInk = (s: Ink, x: number, y: number, reach: number) => {
  for (let i = 0; i < s.points.length - 2; i += 2)
    if (toSegment(x, y, s.points[i], s.points[i + 1], s.points[i + 2], s.points[i + 3]) < reach + s.size / 2) return true;
  return false;
};
export const onItem = (i: Item, x: number, y: number, reach: number) => {
  const cx = i.x + i.w / 2,
    cy = i.y + i.h / 2,
    [px, py] = moved({ ...still, r: -(i.r || 0), ox: cx, oy: cy }, x, y);
  return Math.abs(px - cx) <= i.w / 2 + reach && Math.abs(py - cy) <= i.h / 2 + reach;
};
export function inside(loop: number[], x: number, y: number) {
  let on = false;
  for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2)
    if (loop[i + 1] > y !== loop[j + 1] > y && x < ((loop[j] - loop[i]) * (y - loop[i + 1])) / (loop[j + 1] - loop[i + 1]) + loop[i]) on = !on;
  return on;
}
// What a loop drawn by hand takes in: most of a stroke, or an item's middle.
export const caught = (loop: number[], s: Paper) => [
  ...s.strokes.filter((k) => {
    let n = 0;
    for (let i = 0; i < k.points.length; i += 2) if (inside(loop, k.points[i], k.points[i + 1])) n++;
    return n > k.points.length / 4 && !k.lock;
  }),
  ...(s.items || []).filter((i) => !i.lock && inside(loop, i.x + i.w / 2, i.y + i.h / 2)),
].map((x) => x.id);

/* ——— Shapes: paths in a box of 100 × 100 ——— */
const poly = (n: number, turn = -90, inner = 0) =>
  "M" +
  Array.from({ length: inner ? n * 2 : n }, (_, i) => {
    const a = ((turn + (i * 360) / (inner ? n * 2 : n)) * Math.PI) / 180,
      r = inner && i % 2 ? inner : 50;
    return r1(50 + r * Math.cos(a)) + " " + r1(50 + r * Math.sin(a));
  }).join("L") +
  "Z";
const ROUND = "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z";
// [Arabic, English, path, dashed (hidden) edges]
type Shape = [string, string, string, string?];
export const FLAT: Record<string, Shape> = {
  circle: ["دائرة", "Circle", ROUND],
  ellipse: ["بيضاوي", "Ellipse", ROUND],
  triangle: ["مثلث", "Triangle", "M50 0L100 100L0 100Z"],
  right: ["مثلث قائم", "Right triangle", "M0 0L100 100L0 100Z"],
  square: ["مربع", "Square", "M0 0H100V100H0Z"],
  diamond: ["معيّن", "Diamond", "M50 0L100 50L50 100L0 50Z"],
  parallelogram: ["متوازي أضلاع", "Parallelogram", "M25 0H100L75 100H0Z"],
  rect: ["مستطيل", "Rectangle", "M0 0H100V100H0Z"],
  trapezoid: ["شبه منحرف", "Trapezoid", "M22 0H78L100 100H0Z"],
  pentagon: ["خماسي", "Pentagon", poly(5)],
  hexagon: ["سداسي", "Hexagon", poly(6, 0)],
  rounded: ["مستطيل دائري", "Rounded rectangle", "M14 0H86Q100 0 100 18V82Q100 100 86 100H14Q0 100 0 82V18Q0 0 14 0Z"],
  sector: ["قطاع", "Sector", "M50 100L0 28Q50 -24 100 28Z"],
  delay: ["نصف دائري", "Half round", "M0 0H55A45 50 0 0 1 55 100H0Z"],
  document: ["مستند", "Document", "M0 0H100V86Q75 70 50 86T0 86Z"],
  stored: ["بيانات", "Stored data", "M14 0H100Q86 50 100 100H14Q0 50 14 0Z"],
  tag: ["بطاقة", "Tag", "M25 0H100V100H25L0 50Z"],
  film: ["إطار", "Frame", "M0 0H100V100H0ZM18 0V100M82 0V100"],
  speech: ["فقاعة كلام", "Speech bubble", "M28 82C-10 66 -6 0 50 0S110 82 50 84L24 100Z"],
  say: ["مربع كلام", "Speech box", "M10 0H90Q100 0 100 12V68Q100 80 90 80H42L24 100V80H10Q0 80 0 68V12Q0 0 10 0Z"],
  bend: ["سهم منحنٍ", "Bent arrow", "M0 100Q4 30 60 28V4L100 44L60 84V60Q24 58 0 100Z"],
  arrow: ["سهم عريض", "Block arrow", "M0 30H60V4L100 50L60 96V70H0Z"],
  spark: ["نجمة رباعية", "Four-point star", poly(4, -90, 16)],
  star: ["نجمة", "Star", poly(5, -90, 21)],
  khatam: ["نجمة ثمانية", "Eight-point star", poly(8, -90, 38)],
  chevron: ["شارة", "Chevron", "M100 0H40L0 50L40 100H100L60 50Z"],
  flag: ["علم", "Flag", "M10 100V0L95 28L10 56"],
  smile: ["وجه مبتسم", "Smile", ROUND + "M28 60Q50 88 72 60M34 34V42M66 34V42"],
  heart: ["قلب", "Heart", "M50 96C-34 42 14 -24 50 20C86 -24 134 42 50 96Z"],
  moon: ["هلال", "Crescent", "M62 2A50 50 0 1 0 98 68A42 42 0 0 1 62 2Z"],
  bookmark: ["علامة كتاب", "Bookmark", "M12 0H88V100L50 70L12 100Z"],
  book: ["كتاب", "Book", "M50 18L4 2V82L50 98L96 82V2ZM50 18V98"],
  line: ["خط", "Line", "M0 50H100"],
  both: ["سهم مزدوج", "Double arrow", "M0 50H100"],
  point: ["سهم", "Arrow", "M0 50H100"],
  dots: ["خط منقّط", "Dotted line", "M0 50H100"],
  wave: ["خط متموّج", "Wavy line", ""],
  wavedots: ["متموّج منقّط", "Dotted wave", ""],
};
export const SOLID: Record<string, Shape> = {
  cube: ["مكعب", "Cube", "M0 28H72V100H0ZM0 28L28 0H100L72 28M100 0V72L72 100", "M28 0V72L0 100M28 72H100"],
  cuboid: ["متوازي مستطيلات", "Cuboid", "M0 40H80V100H0ZM0 40L20 0H100L80 40M100 0V60L80 100", "M20 0V60L0 100M20 60H100"],
  cylinder: ["أسطوانة", "Cylinder", "M0 14A50 14 0 0 1 100 14A50 14 0 0 1 0 14V86A50 14 0 0 0 100 86V14", "M0 86A50 14 0 0 1 100 86"],
  cone: ["مخروط", "Cone", "M0 86L50 0L100 86A50 14 0 0 1 0 86", "M0 86A50 14 0 0 1 100 86"],
  pyramid: ["هرم", "Pyramid", "M0 78L50 0L100 78L62 100L0 78M50 0L62 100", "M0 78L38 62L100 78M38 62L50 0"],
  prism: ["منشور", "Prism", "M0 100L28 22L56 100ZM28 22L72 0L100 78L56 100", "M0 100L44 78H100M44 78L72 0"],
  sphere: ["كرة", "Sphere", ROUND + "M0 50A50 16 0 0 0 100 50", "M0 50A50 16 0 0 1 100 50"],
  dome: ["نصف كرة", "Hemisphere", "M0 72A50 72 0 0 1 100 72A50 28 0 0 1 0 72", "M0 72A50 28 0 0 1 100 72"],
};
// Sports boards, drawn in their own colours.
export const PITCH: Record<string, Shape> = {
  football: ["ملعب كرة قدم", "Football pitch", "M0 0H100V100H0ZM50 0V100M50 34A9 16 0 1 1 50 66A9 16 0 1 1 50 34M0 22H16V78H0M100 22H84V78H100M0 38H6V62H0M100 38H94V62H100"],
  basketball: ["ملعب كرة سلة", "Basketball court", "M0 0H100V100H0ZM50 0V100M50 38A7 12 0 1 1 50 62A7 12 0 1 1 50 38M0 36H19V64H0M100 36H81V64H100M0 8H10A24 42 0 0 1 10 92H0M100 8H90A24 42 0 0 0 90 92H100"],
};
export const LINES = ["line", "both", "point", "dots", "wave", "wavedots"];
export const isLine = (i: Item) => i.type === "shape" && LINES.includes(i.kind || "");
// Lines keep a flat box (their length × a little height) and turn by r.
export function lineItem(kind: string, x0: number, y0: number, x1: number, y1: number, color: string, size: number): Item {
  const w = Math.max(12, Math.hypot(x1 - x0, y1 - y0)),
    h = 24;
  return {
    id: uid(), type: "shape", kind, color, size, w: r1(w), h,
    x: r1((x0 + x1) / 2 - w / 2), y: r1((y0 + y1) / 2 - h / 2), r: r1((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI),
  };
}
export function wavePath(w: number, h: number) {
  const n = Math.max(2, Math.round(w / 34)) * 2,
    s = w / n;
  let d = "M0 " + h / 2;
  for (let i = 0; i < n; i++) d += "q" + r1(s / 2) + " " + (i % 2 ? h * 0.8 : -h * 0.8) + " " + r1(s) + " 0";
  return d;
}

/* ——— Shape recognition: a rough drawing becomes the shape meant ——— */
export function recognise(p: number[], color: string, size: number): Item | null {
  const n = p.length / 2;
  if (n < 6) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]);
    x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]);
    y1 = Math.max(y1, p[i + 1]);
    if (i) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  }
  const w = x1 - x0,
    h = y1 - y0,
    diag = Math.hypot(w, h);
  // Letters and dots are left as written.
  if (diag < 70) return null;
  const gap = Math.hypot(p[0] - p[p.length - 2], p[1] - p[p.length - 1]);
  if (gap / len > 0.95) return lineItem("line", p[0], p[1], p[p.length - 2], p[p.length - 1], color, size);
  if (gap > diag * 0.25 || w < 30 || h < 30 || len > diag * 4) return null;
  const made = (kind: string, sq = false): Item => {
    const s = (w + h) / 2;
    return sq
      ? { id: uid(), type: "shape", kind, color, size, x: r1(x0 + (w - s) / 2), y: r1(y0 + (h - s) / 2), w: r1(s), h: r1(s) }
      : { id: uid(), type: "shape", kind, color, size, x: r1(x0), y: r1(y0), w: r1(w), h: r1(h) };
  };
  const even = w / h > 0.82 && w / h < 1.22;
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  let off = 0, area = 0, far = 0, best = -1;
  for (let i = 0; i < p.length; i += 2) {
    off += Math.abs(Math.hypot((p[i] - cx) / (w / 2), (p[i + 1] - cy) / (h / 2)) - 1);
    const j = (i + 2) % p.length;
    area += p[i] * p[j + 1] - p[j] * p[i + 1];
    const d = Math.hypot(p[i] - cx, p[i + 1] - cy);
    if (d > best) (best = d), (far = i);
  }
  if (off / n < 0.085) return made(even ? "circle" : "ellipse", even);
  // Its corners, counted from the farthest point.
  const q = [...p.slice(far), ...p.slice(0, far), p[far], p[far + 1]];
  const keep = (a: number, b: number): number => {
    let m = 0, at = -1;
    for (let i = a + 2; i < b; i += 2) {
      const d = toSegment(q[i], q[i + 1], q[a], q[a + 1], q[b], q[b + 1]);
      if (d > m) (m = d), (at = i);
    }
    return m > diag * 0.07 ? keep(a, at) + 1 + keep(at, b) : 0;
  };
  // The closed loop is split at the point farthest from its first corner.
  let mid = 0, md = 0;
  for (let i = 2; i < q.length - 2; i += 2) {
    const d = Math.hypot(q[i] - q[0], q[i + 1] - q[1]);
    if (d > md) (md = d), (mid = i);
  }
  const corners = 2 + keep(0, mid) + keep(mid, q.length - 2),
    full = Math.abs(area) / 2 / (w * h);
  if (corners === 3) return made("triangle");
  if (corners === 4) return full > 0.76 ? made(even ? "square" : "rect", even) : full < 0.62 ? made("diamond") : null;
  return null;
}

// A path drawn in 100 × 100, at its real size (so its line keeps its width).
export function sized(d: string, w: number, h: number) {
  const sx = w / 100,
    sy = h / 100;
  return d.replace(/([A-Za-z])([^A-Za-z]*)/g, (_, c: string, rest: string) => {
    const n = (rest.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (c === "A" || c === "a") for (let i = 0; i < n.length; i += 7) (n[i] *= sx), (n[i + 1] *= sy), (n[i + 5] *= sx), (n[i + 6] *= sy);
    else n.forEach((v, i) => (n[i] = v * (c === "H" || c === "h" ? sx : c === "V" || c === "v" ? sy : i % 2 ? sy : sx)));
    return c + n.map((v) => Math.round(v * 100) / 100).join(" ");
  });
}
