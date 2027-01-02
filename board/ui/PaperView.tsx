"use client";
// Draws a whiteboard page as one SVG: on the board, in the pages list and in
// the picture made from it. Everything is set by attributes, not by a style
// sheet, so the saved picture is the same as the page.
import { memo, type ReactNode, type Ref } from "react";
import { BACKGROUNDS, FLAT, H, PITCH, SOLID, W, boundsOf, isLine, lift, nib, pathOf, sized, wavePath, type Ink, type Item, type Paper } from "./paper";

const ownFile = (u?: string) => (u && /^\/api\/files\/[A-Za-z0-9_-]{1,80}$/.test(u) ? u : "");
const FONT = 'Arial, "Board Naskh", sans-serif';
let pen: CanvasRenderingContext2D | null = null;
export function measure(text: string, fs: number) {
  pen ||= document.createElement("canvas").getContext("2d")!;
  pen.font = fs + "px " + FONT;
  return pen.measureText(text).width;
}
export const textSize = (text: string, fs: number) => {
  const lines = text.split("\n");
  return { w: Math.ceil(Math.max(20, ...lines.map((l) => measure(l, fs)))) + 12, h: Math.ceil(lines.length * fs * 1.5) };
};
function wrap(text: string, width: number, fs: number) {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    let now = "";
    for (const word of line.split(" ")) {
      const next = now ? now + " " + word : word;
      if (now && measure(next, fs) > width) out.push(now), (now = word);
      else now = next;
    }
    out.push(now);
  }
  return out;
}
const rtl = (t: string) => /[\u0590-\u08FF]/.test(t);

function Words({ i }: { i: Item }) {
  if (!i.text) return null;
  const fs = i.fs || 26;
  if (i.type === "text") {
    const right = rtl(i.text);
    return (
      <text fontFamily={FONT} fontSize={fs} fill={i.color} direction={right ? "rtl" : "ltr"}>
        {i.text.split("\n").map((l, n) => (
          <tspan key={n} x={right ? i.x + i.w - 6 : i.x + 6} y={i.y + fs * 1.5 * n + fs * 1.08}>
            {l || " "}
          </tspan>
        ))}
      </text>
    );
  }
  const lines = wrap(i.text, i.w - 20, fs),
    top = i.y + i.h / 2 - ((lines.length - 1) * fs * 1.35) / 2 + fs * 0.34;
  return (
    <text fontFamily={FONT} fontSize={fs} fill={i.type === "note" ? "#27303a" : i.color} textAnchor="middle" direction={rtl(i.text) ? "rtl" : "ltr"}>
      {lines.map((l, n) => (
        <tspan key={n} x={i.x + i.w / 2} y={top + n * fs * 1.35}>
          {l || " "}
        </tspan>
      ))}
    </text>
  );
}

export const ItemView = memo(function ItemView({ i, tf }: { i: Item; tf?: string }) {
  const at = "translate(" + i.x + " " + i.y + ")",
    size = i.size || 4;
  const line = { fill: "none", stroke: i.color, strokeWidth: size, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  let body: ReactNode = null;
  if (i.type === "image") body = ownFile(i.src) ? <image href={ownFile(i.src)} x={i.x} y={i.y} width={i.w} height={i.h} preserveAspectRatio="xMidYMid meet" /> : null;
  else if (i.type === "note") body = <rect x={i.x} y={i.y} width={i.w} height={i.h} rx={6} fill={i.fill || "#fde68a"} stroke="#00000022" />;
  else if (i.type === "table") {
    const rows = i.rows || 1,
      cols = i.cols || 1;
    let d = "M0 0H" + i.w + "V" + i.h + "H0Z";
    for (let n = 1; n < rows; n++) d += "M0 " + (i.h * n) / rows + "H" + i.w;
    for (let n = 1; n < cols; n++) d += "M" + (i.w * n) / cols + " 0V" + i.h;
    body = <path transform={at} d={d} {...line} fill={i.fill || "none"} />;
  } else if (i.type === "shape" && isLine(i)) {
    const k = i.kind!,
      m = i.h / 2,
      tip = 8 + size * 2;
    const dots = k === "dots" || k === "wavedots" ? "1 " + size * 2.6 : undefined;
    body = (
      <path
        transform={at}
        d={
          (k.startsWith("wave") ? wavePath(i.w, i.h) : "M0 " + m + "H" + i.w) +
          (k === "point" || k === "both" ? `M${i.w - tip} ${m - tip * 0.7}L${i.w} ${m}L${i.w - tip} ${m + tip * 0.7}` : "") +
          (k === "both" ? `M${tip} ${m - tip * 0.7}L0 ${m}L${tip} ${m + tip * 0.7}` : "")
        }
        {...line}
        strokeDasharray={dots}
      />
    );
  } else if (i.type === "shape") {
    const s = FLAT[i.kind!] || SOLID[i.kind!] || PITCH[i.kind!];
    if (s)
      body = (
        <g transform={at}>
          {PITCH[i.kind!] && <rect width={i.w} height={i.h} fill={i.fill || "none"} />}
          <path d={sized(s[2], i.w, i.h)} {...line} fill={(!PITCH[i.kind!] && i.fill) || "none"} fillRule="evenodd" />
          {s[3] && <path d={sized(s[3], i.w, i.h)} {...line} strokeWidth={Math.max(1, size * 0.7)} strokeDasharray="7 7" />}
        </g>
      );
  }
  return (
    <g transform={tf}>
      <g transform={i.r ? `rotate(${i.r} ${i.x + i.w / 2} ${i.y + i.h / 2})` : undefined}>
        {body}
        <Words i={i} />
      </g>
    </g>
  );
});
// How a stroke of each pen is painted.
export const paint = (tool: Ink["tool"], color: string, size: number) =>
  tool === "fountain"
    ? { fill: color, stroke: color, "stroke-width": "0.6", opacity: "1" }
    : { fill: "none", stroke: color, "stroke-width": String(size), opacity: tool === "marker" ? "0.38" : "1" };
export const InkView = memo(function InkView({ s, tf }: { s: Ink; tf?: string }) {
  const { "stroke-width": strokeWidth, ...rest } = paint(s.tool, s.color, s.size);
  return <path className="wb-stroke" transform={tf} d={pathOf(s)} {...rest} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />;
});

// The paper goes on past the page, so the screen around it looks the same.
const Ground = memo(function Ground({ bg }: { bg?: string }) {
  const [, , paper, line, kind] = BACKGROUNDS[bg || "paper"] || BACKGROUNDS.paper;
  let d = "";
  if (kind === "lines") for (let y = -720; y < 1500; y += 40) d += "M-1300 " + y + "H2600";
  if (kind === "grid") {
    for (let y = -720; y < 1500; y += 40) d += "M-1300 " + y + "H2600";
    for (let x = -1280; x < 2600; x += 40) d += "M" + x + " -720V1500";
  }
  if (kind === "guide") for (let y = -640; y < 1500; y += 160) d += "M-1300 " + y + "H2600M-1300 " + (y + 90) + "H2600";
  return (
    <g>
      <rect x={-1300} y={-720} width={3900} height={2220} fill={paper} />
      {d && <path d={d} stroke={line} strokeWidth={1.2} fill="none" />}
      {kind === "guide" && <path d={Array.from({ length: 13 }, (_, n) => "M-1300 " + (-595 + n * 160) + "H2600").join("")} stroke={line} strokeWidth={1} strokeDasharray="8 8" fill="none" />}
    </g>
  );
});

export default function PaperView({
  paper,
  selected,
  tf,
  children,
  svg,
  className,
  title,
}: {
  paper: Paper;
  selected?: string[];
  tf?: string;
  children?: ReactNode;
  svg?: Ref<SVGSVGElement>;
  className?: string;
  title?: string;
}) {
  const s = lift(paper);
  const on = (id: string) => (tf && selected?.includes(id) ? tf : undefined);
  return (
    <svg ref={svg} className={className} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={title}>
      <Ground bg={s.bg} />
      {(s.items || []).map((i) => (
        <ItemView key={i.id} i={i} tf={on(i.id)} />
      ))}
      {s.strokes.map((k) => (
        <InkView key={k.id} s={k} tf={on(k.id)} />
      ))}
      {children}
    </svg>
  );
}

// The page as a picture. Anything written past its edges is taken in too.
export async function pagePicture(svg: SVGSVGElement, paper: Paper, scale: number): Promise<Blob> {
  const s = lift(paper),
    b = boundsOf(s.strokes, s.items || []);
  const x0 = Math.max(-600, Math.min(0, b ? b.x - 16 : 0)),
    y0 = Math.max(-600, Math.min(0, b ? b.y - 16 : 0)),
    x1 = Math.min(W + 600, Math.max(W, b ? b.x + b.w + 16 : W)),
    y1 = Math.min(H + 600, Math.max(H, b ? b.y + b.h + 16 : H));
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll(".wb-ui").forEach((n) => n.remove());
  copy.removeAttribute("style");
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("viewBox", [x0, y0, x1 - x0, y1 - y0].join(" "));
  copy.setAttribute("width", String((x1 - x0) * scale));
  copy.setAttribute("height", String((y1 - y0) * scale));
  // A picture inside a picture must carry its own data.
  await Promise.all(
    [...copy.querySelectorAll("image")].map(async (n) => {
      const r = await fetch(n.getAttribute("href")!);
      if (!r.ok) throw new Error("picture");
      const blob = await r.blob();
      n.setAttribute(
        "href",
        await new Promise<string>((ok, no) => {
          const f = new FileReader();
          f.onload = () => ok(String(f.result));
          f.onerror = no;
          f.readAsDataURL(blob);
        }),
      );
    }),
  );
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await img.decode();
  const c = document.createElement("canvas");
  c.width = Math.round((x1 - x0) * scale);
  c.height = Math.round((y1 - y0) * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("empty"))), "image/png"));
}
// For the pen panel's sample.
export const sample = (tool: Ink["tool"], size: number) => {
  const p: number[] = [];
  for (let i = 0; i <= 40; i++) p.push(10 + i * 4.5, 40 - Math.sin((i / 40) * Math.PI * 2) * 22);
  return tool === "fountain" ? nib(p, size) : pathOf({ id: "", tool, color: "", size, points: p });
};
