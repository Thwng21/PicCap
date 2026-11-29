import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  hashRecoveryCode,
  matchTotp,
  newRecoveryCodes,
  SecretBox,
  stepAt,
  totpAt,
} from './totp.js';

// RFC 6238 appendix B, SHA-1 secret "12345678901234567890", 8 digits.
const rfcSecret = Buffer.from('12345678901234567890');

describe('totp', () => {
  it('matches the RFC 6238 test vectors', () => {
    expect(totpAt(rfcSecret, stepAt(59_000), 8)).toBe('94287082');
    expect(totpAt(rfcSecret, stepAt(1_111_111_109_000), 8)).toBe('07081804');
    expect(totpAt(rfcSecret, stepAt(1_234_567_890_000), 8)).toBe('89005924');
    expect(totpAt(rfcSecret, stepAt(20_000_000_000_000), 8)).toBe('65353130');
  });

  it('accepts the code of now and of one step either side, nothing else', () => {
    const now = 1_700_000_000_000;
    const code = (dt: number) => totpAt(rfcSecret, stepAt(now + dt));
    expect(matchTotp(rfcSecret, code(0), now)).not.toBeNull();
    expect(matchTotp(rfcSecret, code(-30_000), now)).not.toBeNull();
    expect(matchTotp(rfcSecret, code(90_000), now)).toBeNull();
    expect(matchTotp(rfcSecret, '12345', now)).toBeNull();
  });

  it('round-trips base32 and sealed secrets', () => {
    expect(base32Decode(base32Encode(rfcSecret)).equals(rfcSecret)).toBe(true);
    const box = new SecretBox('server-key');
    expect(box.open(box.seal(rfcSecret)).equals(rfcSecret)).toBe(true);
    expect(() =>
      new SecretBox('other-key').open(box.seal(rfcSecret)),
    ).toThrow();
  });

  it('hashes recovery codes however they are typed', () => {
    const { codes, hashes } = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(hashRecoveryCode(codes[0].toUpperCase().replace('-', ' '))).toBe(
      hashes[0],
    );
  });
});
