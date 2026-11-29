import { describe, expect, it } from 'vitest';
import { stillEditable } from './messages.service.js';

describe('stillEditable', () => {
  const sent = new Date('2026-11-29T12:00:00Z');
  const after = (ms: number) => new Date(sent.getTime() + ms);

  it('allows changes within a minute of sending', () => {
    expect(stillEditable(sent, after(0))).toBe(true);
    expect(stillEditable(sent, after(59_000))).toBe(true);
    expect(stillEditable(sent, after(60_000))).toBe(true);
  });

  it('refuses them after that', () => {
    expect(stillEditable(sent, after(60_001))).toBe(false);
    expect(stillEditable(sent, after(3_600_000))).toBe(false);
  });
});
