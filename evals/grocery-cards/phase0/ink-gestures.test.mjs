import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyStroke, anchorStroke, projectStroke, targetCard, toPath } from "./ink-gestures.mjs";

// A sheet of three stacked cards, the way they sit on a phone.
const CARDS = [
  { id: "a", x: 14, y: 100, w: 360, h: 64 },
  { id: "b", x: 14, y: 172, w: 360, h: 64 },
  { id: "c", x: 14, y: 244, w: 360, h: 64 },
];
const line = (y, x0, x1, n = 12, jitter = 1) =>
  Array.from({ length: n }, (_, i) => [x0 + ((x1 - x0) * i) / (n - 1), y + (i % 2) * jitter]);
const zigzag = (y, x0, x1, sweeps = 6) => {
  const pts = [];
  for (let s = 0; s < sweeps; s++) {
    const [from, to] = s % 2 ? [x1, x0] : [x0, x1];
    for (let i = 0; i < 6; i++) pts.push([from + ((to - from) * i) / 5, y + (s % 2 ? 6 : -6)]);
  }
  return pts;
};
const loop = (cx, cy, rx, ry, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });

test("a flat line across a card reads as a strike", () => {
  const r = classifyStroke(line(132, 30, 350), CARDS);
  assert.equal(r.kind, "strike");
  assert.equal(r.cardId, "a");
});

test("a strike on the second card targets the second card, not the first", () => {
  const r = classifyStroke(line(204, 30, 350), CARDS);
  assert.equal(r.kind, "strike");
  assert.equal(r.cardId, "b");
});

test("dense back-and-forth over a card reads as a scribble", () => {
  const r = classifyStroke(zigzag(204, 60, 320), CARDS);
  assert.equal(r.kind, "scribble");
  assert.equal(r.cardId, "b");
});

test("a closed loop around a card reads as a circle", () => {
  const r = classifyStroke(loop(194, 204, 150, 30), CARDS);
  assert.equal(r.kind, "circle");
  assert.equal(r.cardId, "b");
});

test("a mark in the margin is a doodle, never a card action", () => {
  const r = classifyStroke(line(600, 30, 120), CARDS);
  assert.ok(r.kind === "doodle" || r.kind === "dot");
  assert.notEqual(r.kind, "strike");
});

test("a pen tap is a dot, so the UI can treat it as a tap", () => {
  assert.equal(classifyStroke([[100, 130], [100, 131]], CARDS).kind, "dot");
  assert.equal(classifyStroke([[100, 130], [101, 130], [100, 131], [101, 131]], CARDS).kind, "dot");
});

test("a short scrap across a card is not mistaken for a strike", () => {
  const r = classifyStroke(line(132, 40, 90), CARDS);   // covers ~14% of the card
  assert.notEqual(r.kind, "strike");
});

// ---- the 216px drift, locked out --------------------------------------------

test("a stroke binds to the card it was drawn on", () => {
  const s = anchorStroke(line(204, 30, 350), CARDS);
  assert.equal(s.anchorId, "b");
  assert.equal(s.points[0][1], 204 - 172, "points are stored relative to the card");
});

test("ink follows its card when items are added above it", () => {
  const drawn = line(204, 30, 350);
  const s = anchorStroke(drawn, CARDS);

  // three new cards land above: everything below shifts down 216px
  const shifted = CARDS.map((c) => ({ ...c, y: c.y + 216 }));
  const projected = projectStroke(s, shifted);

  assert.equal(targetCard(projected, shifted).id, "b", "still marks the same item");
  assert.equal(projected[0][1], drawn[0][1] + 216, "and moved with it");

  // the bug this replaces: unanchored ink keeps its old coordinates, so it now
  // marks a different item or nothing at all — either way, not what was meant
  const stale = targetCard(drawn, shifted);
  assert.notEqual(stale && stale.id, "b", "screen-anchored ink would no longer mark the right card");
});

test("ink about a deleted card dies with it instead of pointing at its neighbour", () => {
  const s = anchorStroke(line(204, 30, 350), CARDS);
  const without = CARDS.filter((c) => c.id !== "b").map((c, i) => ({ ...c, y: 100 + i * 72 }));
  assert.equal(projectStroke(s, without), null);
});

test("a margin doodle survives reflow without claiming a card", () => {
  const s = anchorStroke(line(900, 30, 120), CARDS);
  assert.equal(s.anchorId, null);
  assert.deepEqual(projectStroke(s, []), s.points);
});

test("round-tripping a stroke through anchor and projection is lossless", () => {
  const drawn = line(204, 30, 350);
  const back = projectStroke(anchorStroke(drawn, CARDS), CARDS);
  assert.deepEqual(back, drawn);
});

test("the smoothed path starts and ends on the real points", () => {
  const d = toPath(line(132, 30, 350, 6, 0));
  assert.ok(d.startsWith("M 30 132"));
  assert.ok(d.endsWith("L 350 132"));
  assert.ok(d.includes("Q"), "and curves between them");
});
