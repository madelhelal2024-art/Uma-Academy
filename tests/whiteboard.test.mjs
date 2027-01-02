import test from "node:test";
import assert from "node:assert/strict";
import { lift, recognise, rub, caught, inkAfter, itemAfter, still } from "../board/ui/paper.ts";

const ink = (points, id = "a") => ({ id, tool: "pen", color: "#15191e", size: 4, points });
const along = (...corners) =>
  corners.slice(1).flatMap(([x, y], i) => Array.from({ length: 20 }, (_, n) => [corners[i][0] + ((x - corners[i][0]) * n) / 20, corners[i][1] + ((y - corners[i][1]) * n) / 20])).flat();

test("the eraser cuts a line where it touches and leaves others alone", () => {
  const line = ink([0, 0, 100, 0, 200, 0, 300, 0]);
  const parts = rub(line, 150, 0, 10);
  assert.equal(parts.length, 2);
  assert.ok(Math.max(...parts[0].points.filter((_, i) => i % 2 === 0)) <= 141);
  assert.ok(Math.min(...parts[1].points.filter((_, i) => i % 2 === 0)) >= 159);
  const far = rub(line, 150, 200, 10);
  assert.equal(far.length, 1);
  assert.equal(far[0], line);
});

test("rough shapes are recognised; handwriting is not", () => {
  const circle = Array.from({ length: 60 }, (_, i) => [200 + 80 * Math.cos(i / 9.4), 200 + 80 * Math.sin(i / 9.4)]).flat();
  assert.equal(recognise(circle, "#000", 4)?.kind, "circle");
  assert.equal(recognise(along([100, 100], [400, 104], [402, 300], [98, 298], [101, 102]), "#000", 4)?.kind, "rect");
  assert.equal(recognise(along([100, 300], [250, 80], [400, 300], [102, 301]), "#000", 4)?.kind, "triangle");
  const wave = Array.from({ length: 60 }, (_, i) => [i * 8, 200 + 50 * Math.sin(i / 3)]).flat();
  assert.equal(recognise(wave, "#000", 4), null);
});

test("pages from before the whiteboard keep their text and picture", () => {
  const old = { strokes: [], marks: {}, img: "/api/files/x1", notes: [{ id: "n", x: 600, y: 300, text: "بَاب", color: "#c0392b", size: 34, anchor: "start" }] };
  const now = lift(old);
  assert.deepEqual(now.items.map((i) => i.type), ["image", "text"]);
  assert.equal(now.items[1].text, "بَاب");
  // Arabic grew to the left of its point, so its right edge stays there.
  assert.equal(now.items[1].x + now.items[1].w, 600);
  assert.equal(lift(now), now);
});

test("circling chooses what is inside; moving and resizing keep the shape", () => {
  const paper = { marks: {}, strokes: [ink([100, 100, 150, 120]), ink([600, 600, 650, 620], "b")], items: [] };
  assert.deepEqual(caught([50, 50, 250, 50, 250, 250, 50, 250], paper), ["a"]);
  assert.deepEqual(inkAfter(paper.strokes[0], { ...still, dx: 10, dy: -5 }).points, [110, 95, 160, 115]);
  const box = itemAfter({ id: "i", type: "shape", color: "#000", x: 100, y: 100, w: 50, h: 40 }, { ...still, k: 2, ox: 100, oy: 100 });
  assert.deepEqual([box.x, box.y, box.w, box.h], [100, 100, 100, 80]);
});
