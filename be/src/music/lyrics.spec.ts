import { describe, expect, it } from 'vitest';
import { parseLrc } from './lyrics.js';

describe('parseLrc', () => {
  it('reads timestamps in order and skips tags and blank lines', () => {
    const lrc =
      '[ar:Sơn Tùng]\n[00:19.84] Khi bên anh\n\n[00:16.28] Em thấy gì?\n[00:22.5]';
    expect(parseLrc(lrc)).toEqual([
      { timeMs: 16_280, text: 'Em thấy gì?' },
      { timeMs: 19_840, text: 'Khi bên anh' },
    ]);
  });

  it('repeats a line that has several timestamps', () => {
    expect(parseLrc('[00:10.00][01:05.5]Điệp khúc')).toEqual([
      { timeMs: 10_000, text: 'Điệp khúc' },
      { timeMs: 65_500, text: 'Điệp khúc' },
    ]);
  });
});
