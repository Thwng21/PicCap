import type { LyricLine } from '../db/schema.js';

/** A stretch of the preview the speech model heard, with its words. */
export interface HeardSegment {
  startMs: number;
  endMs: number;
  text: string;
}

/** Without accents, punctuation or case: singing is heard with tones wrong often. */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Letter pairs and how often each occurs: forgiving of words heard half right. */
function bigrams(s: string) {
  const p = ` ${plain(s)} `;
  const m = new Map<string, number>();
  for (let i = 0; i < p.length - 1; i++) {
    const g = p.slice(i, i + 2);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

function dice(a: Map<string, number>, b: Map<string, number>) {
  let inter = 0;
  let na = 0;
  let nb = 0;
  for (const v of a.values()) na += v;
  for (const v of b.values()) nb += v;
  for (const [g, v] of a) inter += Math.min(v, b.get(g) ?? 0);
  return na + nb ? (2 * inter) / (na + nb) : 0;
}

/** Below this, what was heard doesn't really match the lyrics anywhere. */
export const MIN_ALIGN_SCORE = 0.32;

/**
 * Where a 30-second preview sits in the song: tries every start (every 250 ms), reads
 * the lyrics that would be sung during each heard segment, and keeps the start where
 * they sound most like what was heard. Null when nothing matches well enough.
 */
export function alignPreview(
  heard: HeardSegment[],
  lines: LyricLine[],
): { offsetMs: number; score: number } | null {
  const segs = heard.filter(
    (s) => plain(s.text).length >= 3 && s.endMs > s.startMs,
  );
  if (segs.length === 0 || lines.length === 0) return null;
  const heardGrams = segs.map((s) => bigrams(s.text));
  const lineGrams = lines.map((l) => bigrams(l.text));
  const total = segs.reduce((a, s) => a + (s.endMs - s.startMs), 0);

  /** The lyrics sung between `from` and `to` (song time), as letter pairs. */
  const sungBetween = (from: number, to: number) => {
    const m = new Map<string, number>();
    for (let i = 0; i < lines.length; i++) {
      const end = lines[i + 1]?.timeMs ?? lines[i].timeMs + 5_000;
      if (end <= from || lines[i].timeMs >= to) continue;
      for (const [g, v] of lineGrams[i]) m.set(g, (m.get(g) ?? 0) + v);
    }
    return m;
  };
  const scoreAt = (offset: number) =>
    segs.reduce(
      (sum, s, i) =>
        sum +
        dice(heardGrams[i], sungBetween(s.startMs + offset, s.endMs + offset)) *
          (s.endMs - s.startMs),
      0,
    ) / total;

  let best = { offsetMs: 0, score: -1 };
  const lastMs = lines[lines.length - 1].timeMs;
  for (let offset = 0; offset <= lastMs; offset += 250) {
    const score = scoreAt(offset);
    // Ties (a chorus sung twice) keep the earlier one.
    if (score > best.score) best = { offsetMs: offset, score };
  }
  if (best.score < MIN_ALIGN_SCORE) return null;

  // Then to the beat of the lines: the model breaks its segments where the singer
  // pauses, which is where lines start. Near the match, slide until those breaks land
  // on line starts (the first segment's start is left out: it's always 0).
  const breaks = segs.slice(1).map((s) => s.startMs);
  const starts = lines.map((l) => l.timeMs);
  const onBeat = (offset: number) => {
    if (breaks.length === 0) return 0;
    let sum = 0;
    for (const b of breaks) {
      let nearest = Infinity;
      for (const t of starts)
        nearest = Math.min(nearest, Math.abs(b + offset - t));
      sum += Math.exp(-((nearest / 600) ** 2));
    }
    return sum / breaks.length;
  };
  const text = best.score;
  let refined = { offsetMs: best.offsetMs, total: -1 };
  for (
    let offset = best.offsetMs - 4_000;
    offset <= best.offsetMs + 4_000;
    offset += 40
  ) {
    if (offset < 0) continue;
    const words = scoreAt(offset);
    // The words must still match about as well; the breaks decide between those.
    if (words < text - 0.06) continue;
    const total = words + 0.3 * onBeat(offset);
    if (total > refined.total) refined = { offsetMs: offset, total };
  }
  return { offsetMs: refined.offsetMs, score: scoreAt(refined.offsetMs) };
}
