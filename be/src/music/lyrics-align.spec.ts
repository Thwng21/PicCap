import { describe, expect, it } from 'vitest';
import { alignPreview } from './lyrics-align.js';

// "Âm Thầm Bên Em": what Whisper heard in Apple's preview, and the song's lyrics.
const lines = [
  { timeMs: 47_370, text: 'Khi xa anh em nhớ một người' },
  { timeMs: 50_020, text: 'Chắc không phải một người như anh' },
  { timeMs: 56_030, text: 'Người từng làm em khóc' },
  { timeMs: 59_240, text: 'Người từng khiến em buồn' },
  { timeMs: 63_330, text: 'Buông bàn tay, rời xa lặng thinh bước đi' },
  { timeMs: 69_390, text: 'Hạt mưa rơi bủa vây trái tim hiu quạnh' },
  { timeMs: 76_190, text: 'Ngàn yêu thương vụt tan bỗng xa' },
  { timeMs: 83_090, text: 'Người từng nói ở bên cạnh anh mỗi khi anh buồn' },
  { timeMs: 90_760, text: 'Cớ sao giờ lời nói kia như gió bay' },
  { timeMs: 96_560, text: 'Đừng bỏ rơi bàn tay ấy bơ vơ mà' },
];
const heard = [
  {
    startMs: 0,
    endMs: 9_100,
    text: 'Nguyên em buồn buông băng tay rồi sao làm thế bước đi',
  },
  {
    startMs: 9_100,
    endMs: 16_000,
    text: 'Hạt mưa rồi, buông lấy trái tình nhiều lắm',
  },
  { startMs: 16_000, endMs: 22_800, text: 'Và nhiều thương buông tán bão xa' },
  { startMs: 25_900, endMs: 29_900, text: 'Cái đánh môi khi anh môi' },
];

describe('alignPreview', () => {
  it('finds where the preview sits from loosely heard words', () => {
    const found = alignPreview(heard, lines);
    expect(found).not.toBeNull();
    // The heard breaks (9.1 s, 16.0 s) fall on "Hạt mưa rơi…" (69.39) and "Ngàn yêu
    // thương…" (76.19): the preview starts about 60.3 s into the song.
    expect(Math.abs(found!.offsetMs - 60_270)).toBeLessThan(400);
  });

  it('gives up when what was heard is nowhere in the lyrics', () => {
    expect(
      alignPreview(
        [{ startMs: 0, endMs: 30_000, text: 'Hãy subscribe cho kênh' }],
        lines,
      ),
    ).toBeNull();
  });
});
