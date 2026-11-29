import { describe, expect, it } from 'vitest';
import { isAppleMediaUrl } from './music.service.js';

describe('isAppleMediaUrl', () => {
  it('accepts Apple preview and artwork hosts over HTTPS', () => {
    expect(
      isAppleMediaUrl(
        'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview/x.m4a',
      ),
    ).toBe(true);
    expect(
      isAppleMediaUrl(
        'https://is1-ssl.mzstatic.com/image/thumb/a/300x300bb.jpg',
      ),
    ).toBe(true);
  });

  it('refuses other hosts, look-alikes and plain HTTP', () => {
    expect(isAppleMediaUrl('https://evil.example/a.m4a')).toBe(false);
    expect(isAppleMediaUrl('https://apple.com.evil.example/a.m4a')).toBe(false);
    expect(isAppleMediaUrl('http://audio-ssl.itunes.apple.com/a.m4a')).toBe(
      false,
    );
    expect(isAppleMediaUrl('not a url')).toBe(false);
  });
});
