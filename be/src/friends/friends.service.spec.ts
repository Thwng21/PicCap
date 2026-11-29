import { pairKey, sharesFrom } from './friends.service.js';

describe('sharesFrom', () => {
  const now = new Date('2026-11-29T12:00:00Z');

  it('opens the chosen stretch of the past, or nothing', () => {
    expect(sharesFrom('none', now)).toBeNull();
    expect(sharesFrom('week', now)?.toISOString()).toBe(
      '2026-11-22T12:00:00.000Z',
    );
    expect(sharesFrom('month', now)?.toISOString()).toBe(
      '2026-10-30T12:00:00.000Z',
    );
    expect(sharesFrom('three_months', now)?.toISOString()).toBe(
      '2026-08-31T12:00:00.000Z',
    );
    expect(sharesFrom('all', now)?.getTime()).toBe(0);
  });
});

describe('pairKey', () => {
  it('is the same whichever way round', () => {
    expect(pairKey('b', 'a')).toBe(pairKey('a', 'b'));
  });
});
