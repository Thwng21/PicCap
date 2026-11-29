/**
 * The main colours of an image from its RGBA bytes: pixels are grouped into buckets of
 * similar colour, then the most common buckets are taken, skipping any too close to
 * one already picked, so the palette shows distinct colours.
 */
export function paletteFromRgba(rgba: ArrayLike<number>, count = 5, minDistance = 56): string[] {
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    // 5 bits per channel: 32 levels each.
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.n++;
    } else buckets.set(key, { r, g, b, n: 1 });
  }

  const ranked = [...buckets.values()]
    .map(({ r, g, b, n }) => ({ r: r / n, g: g / n, b: b / n, n }))
    .sort((a, b) => b.n - a.n);

  const picked: { r: number; g: number; b: number }[] = [];
  for (const c of ranked) {
    if (picked.length >= count) break;
    const far = picked.every((p) => Math.hypot(p.r - c.r, p.g - c.g, p.b - c.b) >= minDistance);
    if (far) picked.push(c);
  }
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return picked.map((c) => `#${hex(c.r)}${hex(c.g)}${hex(c.b)}`);
}
