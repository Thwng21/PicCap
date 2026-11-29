import { describe, expect, it } from 'vitest';
import { sniffAudio } from './uploads.js';
import { waveformField } from './waveform.js';

const ftyp = (brand: string) =>
  Buffer.concat([Buffer.from([0, 0, 0, 0x1c]), Buffer.from(`ftyp${brand}`)]);

describe('sniffAudio', () => {
  it('knows recordings from phones and browsers', () => {
    expect(sniffAudio(ftyp('M4A '))).toBe('m4a');
    expect(sniffAudio(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0]))).toBe('webm');
    expect(sniffAudio(Buffer.from('OggS\0\0'))).toBe('ogg');
    expect(sniffAudio(Buffer.from('RIFF\0\0\0\0WAVEfmt '))).toBe('wav');
    expect(sniffAudio(Buffer.from('ID3\x03\0'))).toBe('mp3');
  });

  it('refuses what is not audio', () => {
    expect(sniffAudio(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).not.toBe('m4a');
    expect(sniffAudio(Buffer.from('hello world!'))).toBeNull();
  });
});

describe('waveformField', () => {
  it('keeps 64 bars at most, between 0 and 1', () => {
    const bars = Array.from({ length: 80 }, (_, i) => (i % 2 ? 2 : -1));
    const out = waveformField.parse(JSON.stringify(bars))!;
    expect(out).toHaveLength(64);
    expect(Math.max(...out)).toBe(1);
    expect(Math.min(...out)).toBe(0);
  });

  it('treats a broken or missing waveform as none', () => {
    expect(waveformField.parse(undefined)).toBeUndefined();
    expect(waveformField.parse('not json')).toBeUndefined();
    expect(waveformField.parse('{"a":1}')).toBeUndefined();
  });
});
