/**
 * Geometry of a rounded-square frame's outline, for things that run around it. Every
 * function here is a worklet: it runs on the UI thread, each frame of the animation.
 */

/**
 * The point `d` along the frame's outline (clockwise from the top-left corner's end),
 * and the direction of travel there in degrees (0: right, 90: down).
 */
export function pointAt(d: number, side: number, r: number, inset: number) {
  'worklet';
  const straight = side - 2 * r;
  const arc = (Math.PI * r) / 2;
  const lap = 4 * straight + 4 * arc;
  let t = ((d % lap) + lap) % lap;
  // Straight edges, then the corner arc after each: top, right, bottom, left.
  const edges = [
    { x: r, y: 0, dx: 1, dy: 0, cx: side - r, cy: r, a0: -90 },
    { x: side, y: r, dx: 0, dy: 1, cx: side - r, cy: side - r, a0: 0 },
    { x: side - r, y: side, dx: -1, dy: 0, cx: r, cy: side - r, a0: 90 },
    { x: 0, y: side - r, dx: 0, dy: -1, cx: r, cy: r, a0: 180 },
  ];
  for (const e of edges) {
    if (t <= straight)
      return {
        x: inset + e.x + e.dx * t,
        y: inset + e.y + e.dy * t,
        angle: Math.atan2(e.dy, e.dx) * (180 / Math.PI),
      };
    t -= straight;
    if (t <= arc) {
      const a = e.a0 + (r > 0 ? (t / r) * (180 / Math.PI) : 90);
      const rad = (a * Math.PI) / 180;
      return {
        x: inset + e.cx + r * Math.cos(rad),
        y: inset + e.cy + r * Math.sin(rad),
        angle: a + 90,
      };
    }
    t -= arc;
  }
  return { x: inset + r, y: inset, angle: 0 };
}

/** The outline's length. */
export function outlineLength(side: number, r: number) {
  'worklet';
  return 4 * (side - 2 * r) + 2 * Math.PI * r;
}

/**
 * `n` points going back from `head` along the outline for `length`, each with the unit
 * vector pointing into the frame (for things drawn beside the line) and its share of
 * the way to the tail (0 at the head, 1 at the tail).
 */
export function trailPoints(
  head: number,
  length: number,
  n: number,
  side: number,
  r: number,
  inset: number,
) {
  'worklet';
  const out: { x: number; y: number; nx: number; ny: number; tx: number; ty: number; u: number }[] =
    [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const p = pointAt(head - u * length, side, r, inset);
    const a = (p.angle * Math.PI) / 180;
    const tx = Math.cos(a);
    const ty = Math.sin(a);
    // Clockwise travel: the inside of the frame is on the right-hand side.
    out.push({ x: p.x, y: p.y, nx: -ty, ny: tx, tx, ty, u });
  }
  return out;
}

/** "M x y L x y …" through the points. */
export function polyline(points: { x: number; y: number }[]) {
  'worklet';
  let d = '';
  for (let i = 0; i < points.length; i++)
    d += `${i ? 'L' : 'M'}${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}`;
  return d;
}
