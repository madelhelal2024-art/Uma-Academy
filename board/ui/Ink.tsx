"use client";
// The drawing layer that lies over the mushaf page, the letter card or a
// blank page. Strokes are kept in page coordinates, so they stay on the same
// word at every zoom (the page and this layer are scaled together).
import { useEffect, useRef } from "react";
import Konva from "konva";
import { Stage, Layer, Line } from "react-konva";

export type Stroke = {
  id: string;
  tool: "pen" | "marker";
  color: string;
  size: number;
  points: number[];
};
export type InkTool = "pen" | "marker" | "eraser" | null;

export default function Ink({
  width,
  height,
  zoom,
  tool,
  color,
  size,
  strokes,
  onAdd,
  onErase,
}: {
  width: number;
  height: number;
  zoom: number;
  tool: InkTool;
  color: string;
  size: number;
  strokes: Stroke[];
  onAdd: (s: Stroke) => void;
  onErase: (ids: string[]) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Konva.Stage>(null);
  const layer = useRef<Konva.Layer>(null);
  const live = useRef<Konva.Line>(null);
  const points = useRef<number[] | null>(null);
  const erased = useRef<Set<string>>(new Set());
  // Once a stylus has been used, a finger scrolls instead of drawing (palm).
  const stylus = useRef(false);

  // Keep the canvas sharp when the page is zoomed in.
  useEffect(() => {
    const r = (window.devicePixelRatio || 1) * Math.max(1, zoom);
    layer.current?.getCanvas().setPixelRatio(r);
    layer.current?.draw();
  }, [zoom, width, height]);

  const at = (e: PointerEvent | React.PointerEvent) => {
    const rect = box.current!.getBoundingClientRect();
    const k = rect.width / width;
    return [(e.clientX - rect.left) / k, (e.clientY - rect.top) / k];
  };
  const eraseAt = (x: number, y: number) => {
    const hit = stage.current?.getIntersection({ x, y });
    const id = hit?.id();
    if (id && !erased.current.has(id)) {
      erased.current.add(id);
      hit!.opacity(0.15);
      layer.current?.batchDraw();
    }
  };

  const down = (e: React.PointerEvent) => {
    if (!tool) return;
    if (e.pointerType === "pen") stylus.current = true;
    if (e.pointerType === "touch" && stylus.current) return;
    if (e.button > 0) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    const [x, y] = at(e);
    if (tool === "eraser") {
      erased.current = new Set();
      points.current = [];
      eraseAt(x, y);
      return;
    }
    points.current = [x, y, x + 0.01, y];
    const l = live.current!;
    l.setAttrs({
      points: points.current,
      stroke: color,
      strokeWidth: tool === "marker" ? size * 4 : size,
      opacity: tool === "marker" ? 0.35 : 1,
      visible: true,
    });
    layer.current?.batchDraw();
  };
  const move = (e: React.PointerEvent) => {
    if (!points.current) return;
    const list =
      typeof e.nativeEvent.getCoalescedEvents === "function"
        ? e.nativeEvent.getCoalescedEvents()
        : [e.nativeEvent];
    for (const ev of list.length ? list : [e.nativeEvent]) {
      const [x, y] = at(ev);
      if (tool === "eraser") eraseAt(x, y);
      else points.current.push(x, y);
    }
    if (tool !== "eraser") {
      live.current!.points(points.current);
      layer.current?.batchDraw();
    }
  };
  const up = () => {
    const p = points.current;
    points.current = null;
    if (!p) return;
    if (tool === "eraser") {
      if (erased.current.size) onErase([...erased.current]);
      erased.current = new Set();
      return;
    }
    live.current!.visible(false);
    layer.current?.batchDraw();
    onAdd({
      id: Math.random().toString(36).slice(2, 10),
      tool: tool === "marker" ? "marker" : "pen",
      color,
      size,
      points: p.map((n) => Math.round(n * 10) / 10),
    });
  };

  return (
    <div
      ref={box}
      className="bd-ink"
      data-tool={tool || "none"}
      style={{ width, height, pointerEvents: tool ? "auto" : "none" }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <Stage ref={stage} width={width} height={height}>
        <Layer ref={layer} listening>
          {strokes.map((s) => (
            <Line
              key={s.id}
              id={s.id}
              points={s.points}
              stroke={s.color}
              strokeWidth={s.tool === "marker" ? s.size * 4 : s.size}
              opacity={s.tool === "marker" ? 0.35 : 1}
              hitStrokeWidth={Math.max(18, s.size * 4)}
              lineCap="round"
              lineJoin="round"
              tension={0.35}
              perfectDrawEnabled={false}
            />
          ))}
          <Line
            ref={live}
            visible={false}
            listening={false}
            lineCap="round"
            lineJoin="round"
            tension={0.35}
            perfectDrawEnabled={false}
          />
        </Layer>
      </Stage>
    </div>
  );
}
