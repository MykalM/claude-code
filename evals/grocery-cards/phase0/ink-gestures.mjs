// ink-gestures — the wow feature's engine, with no DOM in it.
//
// Functional ink is the evaluation's chosen wow: strike a card to check it,
// scribble it out to delete, circle it to nudge. Two things decide whether it
// lands or embarrasses you, and both live here:
//
//   1. CLASSIFICATION — a stroke has to mean the right thing on the first try.
//   2. ANCHORING — a stroke belongs to a CARD, not to a screen position. The
//      evaluation measured a doodle drifting 216px onto the wrong card after
//      three items were added above it. Between two partners, ink pointing at
//      the wrong item is worse than no ink at all: "not THAT one" becomes a
//      lie the app is telling.
//
// Points are plain [x, y] pairs in sheet space and card rects are plain
// objects, so this runs identically under Skia/Reanimated in React Native and
// under SVG on the web.

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Geometry every rule below reads from. */
export function strokeMetrics(points) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  let length = 0;
  for (let i = 1; i < points.length; i++) length += dist(points[i], points[i - 1]);
  // Direction reversals along x: the signal that separates a scribble (many)
  // from a strike (none) without needing stroke speed or pressure.
  // Tracked as a running sign with a deadband, because a real hand decelerates
  // to almost nothing at each turn — comparing only adjacent segments misses
  // the reversal exactly where it happens.
  let flips = 0, dir = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - points[i - 1][0];
    if (Math.abs(dx) < 2) continue;
    const sign = dx > 0 ? 1 : -1;
    if (dir && sign !== dir) flips++;
    dir = sign;
  }
  return {
    minX, maxX, minY, maxY,
    w: maxX - minX, h: maxY - minY,
    cx: (minX + maxX) / 2, cy: (minY + maxY) / 2,
    length, flips,
    closed: dist(points[0], points[points.length - 1]) < Math.max(46, length * 0.18),
  };
}

const contains = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** The card a stroke is about: the one under its centre, else the nearest by
 *  vertical distance within a card's height. Null means the margin. */
export function targetCard(points, cardRects = []) {
  if (!points.length || !cardRects.length) return null;
  const m = strokeMetrics(points);
  const hit = cardRects.find((r) => contains(r, m.cx, m.cy));
  if (hit) return hit;
  let best = null, bestD = Infinity;
  for (const r of cardRects) {
    const d = Math.abs(r.y + r.h / 2 - m.cy);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best && bestD <= (best.h || 64) ? best : null;
}

/**
 * What did the person mean?
 *   strike   — a flat line across a card        → check / uncheck it
 *   scribble — dense back-and-forth over a card → offer to delete it
 *   circle   — a closed loop around a card      → nudge the other person
 *   doodle   — anything else                    → keep it as a mark
 *   dot      — a tap with the pen down          → treat as a tap
 */
export function classifyStroke(points, cardRects = []) {
  if (!points || points.length < 4) return { kind: "dot", cardId: null, confidence: 1 };
  const m = strokeMetrics(points);
  if (m.w < 8 && m.h < 8) return { kind: "dot", cardId: null, confidence: 1 };
  const card = targetCard(points, cardRects);
  if (card) {
    if (m.h < 44 && m.w > card.w * 0.5 && m.flips <= 2) {
      return { kind: "strike", cardId: card.id, confidence: Math.min(1, m.w / card.w) };
    }
    if (m.flips >= 5 && m.length > m.w * 2.2) {
      return { kind: "scribble", cardId: card.id, confidence: Math.min(1, m.flips / 8) };
    }
    if (m.closed && m.w > card.w * 0.35 && m.h > card.h * 0.6 && m.flips <= 4) {
      return { kind: "circle", cardId: card.id, confidence: 0.8 };
    }
  }
  return { kind: "doodle", cardId: card ? card.id : null, confidence: 0.5 };
}

/**
 * Bind a finished stroke to the card it was drawn on, storing its points
 * RELATIVE to that card. This is what stops ink from drifting: the sheet can
 * reflow all it likes, the mark stays on its item.
 */
export function anchorStroke(points, cardRects = []) {
  const card = targetCard(points, cardRects);
  const ox = card ? card.x : 0, oy = card ? card.y : 0;
  return {
    anchorId: card ? card.id : null,
    points: points.map(([x, y]) => [x - ox, y - oy]),
  };
}

/**
 * Absolute points for rendering. Returns null when the anchor card is gone —
 * ink about a deleted item dies with it rather than pointing at its neighbour.
 */
export function projectStroke(stroke, cardRects = []) {
  if (!stroke.anchorId) return stroke.points;
  const card = cardRects.find((r) => r.id === stroke.anchorId);
  if (!card) return null;
  return stroke.points.map(([x, y]) => [x + card.x, y + card.y]);
}

/** Quadratic midpoint smoothing — the same curve the reference draws. */
export function toPath(points) {
  if (!points || !points.length) return "";
  if (points.length < 2) return `M ${points[0][0]} ${points[0][1]} l 0.1 0`;
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    d += ` Q ${points[i][0]} ${points[i][1]} ${Math.round(mx)} ${Math.round(my)}`;
  }
  const last = points[points.length - 1];
  return d + ` L ${last[0]} ${last[1]}`;
}
