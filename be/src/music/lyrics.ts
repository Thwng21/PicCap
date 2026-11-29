import type { LyricLine } from '../db/schema.js';

const STAMP = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

/**
 * Parses LRC ("[01:02.50] words"), one line per timestamp (a line can carry several),
 * in time order. Tags like [ar:…] and empty lines are dropped.
 */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(STAMP)];
    if (stamps.length === 0) continue;
    const text = raw.replace(STAMP, '').trim();
    if (!text) continue;
    for (const [, m, s, frac = '0'] of stamps) {
      const ms = Number(frac.padEnd(3, '0').slice(0, 3));
      lines.push({ timeMs: (Number(m) * 60 + Number(s)) * 1000 + ms, text });
    }
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}
