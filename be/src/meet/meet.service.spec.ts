import { ConflictException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import type { CallsService } from '../calls/calls.service.js';
import type { SupabaseStorage } from '../common/supabase-storage.js';
import type { FriendsService } from '../friends/friends.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import {
  compatible,
  distanceKm,
  MeetService,
  roughKm,
} from './meet.service.js';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';

// Hà Nội (Hoàn Kiếm), ~3 km away (Cầu Giấy), and Hồ Chí Minh.
const HN = { lat: 21.0285, lng: 105.8542 };
const HN2 = { lat: 21.0333, lng: 105.8 };
const HCM = { lat: 10.7769, lng: 106.7009 };

const socket = () => {
  const sent: Record<string, unknown>[] = [];
  const s = {
    OPEN: 1,
    readyState: 1,
    send: (data: string) =>
      sent.push(JSON.parse(data) as Record<string, unknown>),
  } as unknown as WebSocket;
  const last = (type: string) => sent.filter((m) => m.type === type).at(-1);
  return { s, sent, last };
};

const flush = () => new Promise((r) => setImmediate(r));

const setup = (
  friendsOf: Record<string, string[]> = {},
  ownKeywords: Record<string, string[]> = {},
) => {
  const realtime = new RealtimeService();
  const friends = {
    friendIds: vi.fn((id: string) => Promise.resolve(friendsOf[id] ?? [])),
    sendRequest: vi.fn().mockResolvedValue({ status: 'pending' }),
  } as unknown as FriendsService;
  const users = {
    meetKeywords: vi.fn((id: string) => Promise.resolve(ownKeywords[id] ?? [])),
    setMeetKeywords: vi.fn().mockResolvedValue(undefined),
    findManyByIds: vi.fn((ids: string[]) =>
      Promise.resolve(
        ids.map((id) => ({
          id,
          username: `u${id.slice(-1)}`,
          displayName: id.slice(-1),
          avatarUrl: null,
        })),
      ),
    ),
  } as unknown as UsersRepository;
  const calls = { iceServers: () => [] } as unknown as CallsService;
  const storage = {
    signedUrl: (b: string, f: string) => Promise.resolve(`https://s/${b}/${f}`),
  } as unknown as SupabaseStorage;
  const meet = new MeetService(realtime, friends, users, calls, storage);
  meet.onModuleInit();
  const page: Record<string, ReturnType<typeof socket>> = {
    [A]: socket(),
    [B]: socket(),
    [C]: socket(),
  };
  for (const id of [A, B, C]) realtime.add(id, page[id].s);
  const say = async (id: string, m: Record<string, unknown>) => {
    realtime.received(id, page[id].s, JSON.stringify(m));
    await flush();
    await flush();
  };
  return { meet, friends, users, page, say };
};

afterEach(() => {
  vi.useRealTimers();
});

describe('compatible', () => {
  const base = {
    friends: new Set<string>(),
    keywords: new Map<string, string>(),
    radiusKm: null,
    spot: null,
  };
  it('pairs strangers anywhere, and friends in any mode', () => {
    const a = { ...base, userId: A, mode: 'strangers' as const };
    const b = { ...base, userId: B, mode: 'strangers' as const };
    expect(compatible(a, b)).toBe(true);
    const friend = { ...a, friends: new Set([B]) };
    expect(compatible(friend, b)).toBe(true);
    // Friends skip the other mode, the circle and the keywords too.
    expect(compatible(friend, { ...b, mode: 'friends' as const })).toBe(true);
    expect(
      compatible(
        {
          ...friend,
          radiusKm: 5,
          spot: HN,
          keywords: new Map([['dtu', 'DTU']]),
        },
        { ...b, spot: HCM },
      ),
    ).toBe(true);
  });
  it('friends mode pairs friends only', () => {
    const a = { ...base, userId: A, mode: 'friends' as const };
    const b = { ...base, userId: B, mode: 'friends' as const };
    expect(compatible(a, b)).toBe(false);
    expect(compatible({ ...a, friends: new Set([B]) }, b)).toBe(true);
  });
  it('keeps to both circles', () => {
    const a = { ...base, userId: A, mode: 'strangers' as const, spot: HN };
    const near = { ...base, userId: B, mode: 'strangers' as const, spot: HN2 };
    const far = { ...base, userId: C, mode: 'strangers' as const, spot: HCM };
    expect(compatible({ ...a, radiusKm: 10 }, near)).toBe(true);
    expect(compatible({ ...a, radiusKm: 10 }, far)).toBe(false);
    // The other's circle counts too, and a circle needs both locations.
    expect(compatible(a, { ...far, radiusKm: 10 })).toBe(false);
    expect(compatible({ ...a, radiusKm: 10 }, { ...near, spot: null })).toBe(
      false,
    );
  });
});

describe('distance', () => {
  it('measures and coarsens', () => {
    expect(distanceKm(HN, HCM)).toBeGreaterThan(1100);
    expect(distanceKm(HN, HCM)).toBeLessThan(1200);
    expect(roughKm(0.3)).toBe(1);
    expect(roughKm(6.4)).toBe(6);
    expect(roughKm(23)).toBe(25);
  });
});

describe('MeetService', () => {
  it('pairs two strangers; the newcomer offers', async () => {
    const { page, say } = setup();
    await say(A, { type: 'meet.join', mode: 'strangers' });
    expect(page[A].last('meet.waiting')).toBeDefined();
    await say(B, { type: 'meet.join', mode: 'strangers' });
    const b = page[B].last('meet.matched')!;
    const a = page[A].last('meet.matched')!;
    expect(b.initiator).toBe(true);
    expect(a.initiator).toBe(false);
    expect(a.matchId).toBe(b.matchId);
    // A stranger's username stays hidden.
    expect((a.peer as { username: unknown }).username).toBeNull();
  });

  it('passes signals only to the partner, for the current match', async () => {
    const { page, say } = setup();
    await say(A, { type: 'meet.join' });
    await say(B, { type: 'meet.join' });
    const matchId = page[A].last('meet.matched')!.matchId;
    await say(B, { type: 'meet.signal', matchId, data: { x: 1 } });
    await say(B, { type: 'meet.signal', matchId: 'old', data: { x: 2 } });
    const got = page[A].sent.filter((m) => m.type === 'meet.signal');
    expect(got).toEqual([{ type: 'meet.signal', matchId, data: { x: 1 } }]);
  });

  it('after "Tiếp", the two are not paired again but meet others', async () => {
    const { page, say } = setup();
    await say(A, { type: 'meet.join' });
    await say(B, { type: 'meet.join' });
    await say(A, { type: 'meet.next' });
    expect(page[B].last('meet.partnerLeft')).toBeDefined();
    expect(page[A].sent.filter((m) => m.type === 'meet.matched')).toHaveLength(
      1,
    );
    await say(C, { type: 'meet.join' });
    const c = page[C].last('meet.matched')!;
    expect([A, B]).toContain((c.peer as { id: string }).id);
  });

  it('nearby mode needs a location and keeps to the circle', async () => {
    const { page, say } = setup();
    await say(A, { type: 'meet.join', radiusKm: 10 });
    expect(page[A].last('meet.error')).toBeDefined();
    await say(A, { type: 'meet.join', radiusKm: 10, ...HN });
    await say(B, { type: 'meet.join', ...HCM });
    expect(page[A].last('meet.matched')).toBeUndefined();
    await say(C, { type: 'meet.join', ...HN2 });
    expect(page[A].last('meet.matched')).toBeDefined();
    expect(
      (page[C].last('meet.matched')!.peer as { distanceKm: number }).distanceKm,
    ).toBe(6);
  });

  it('friends mode pairs friends and shows the username', async () => {
    const { page, say } = setup({ [A]: [B], [B]: [A] });
    await say(A, { type: 'meet.join', mode: 'friends' });
    await say(C, { type: 'meet.join', mode: 'friends' });
    expect(page[C].last('meet.matched')).toBeUndefined();
    await say(B, { type: 'meet.join', mode: 'friends' });
    const peer = page[A].last('meet.matched')!.peer as Record<string, unknown>;
    expect(peer).toMatchObject({ id: B, friend: true, username: 'ub' });
  });

  it('like sends a request; liking back makes them friends', async () => {
    const { page, say, friends } = setup();
    await say(A, { type: 'meet.join' });
    await say(B, { type: 'meet.join' });
    await say(A, { type: 'meet.like' });
    expect(friends.sendRequest).toHaveBeenCalledWith(A, 'ub');
    expect(page[A].last('meet.likeSent')).toBeDefined();
    expect(page[B].last('meet.liked')).toBeDefined();
    vi.mocked(friends.sendRequest).mockResolvedValueOnce({
      status: 'accepted',
    } as never);
    await say(B, { type: 'meet.like' });
    expect(page[A].last('meet.friends')).toBeDefined();
    expect(page[B].last('meet.friends')).toBeDefined();
  });

  it('liking twice is not an error', async () => {
    const { page, say, friends } = setup();
    await say(A, { type: 'meet.join' });
    await say(B, { type: 'meet.join' });
    vi.mocked(friends.sendRequest).mockRejectedValueOnce(
      new ConflictException(),
    );
    await say(A, { type: 'meet.like' });
    expect(page[A].last('meet.likeSent')).toBeDefined();
    expect(page[A].last('meet.error')).toBeUndefined();
  });

  it('leaving puts the partner back in the room', async () => {
    const { meet, page, say } = setup();
    await say(A, { type: 'meet.join' });
    await say(B, { type: 'meet.join' });
    await say(A, { type: 'meet.leave' });
    expect(page[B].last('meet.partnerLeft')).toBeDefined();
    expect(meet.online).toBe(1);
    await say(C, { type: 'meet.join' });
    expect(
      (
        page[B].sent.filter((m) => m.type === 'meet.matched').at(-1)!.peer as {
          id: string;
        }
      ).id,
    ).toBe(C);
  });

  it('with keywords, pairs only people sharing one ("DTU" = "dtu")', async () => {
    const { page, say } = setup({}, { [A]: ['DTU'], [C]: ['dtu'] });
    await say(A, { type: 'meet.join', keywords: ['DTU', 'Game'] });
    await say(B, { type: 'meet.join' }); // No keywords: not paired with A.
    expect(page[A].last('meet.matched')).toBeUndefined();
    await say(C, { type: 'meet.join', keywords: ['dtu'] });
    const peer = page[A].last('meet.matched')!.peer as { shared: string[] };
    expect(peer.shared).toEqual(['DTU']);
  });

  it("a keyword they didn't make up is ignored", async () => {
    const { page, say } = setup({}, { [A]: ['DTU'] });
    await say(A, { type: 'meet.join', keywords: ['DTU'] });
    // B never made DTU: it is dropped, so B (no keywords) waits for others.
    await say(B, { type: 'meet.join', keywords: ['DTU'] });
    expect(page[B].last('meet.matched')).toBeUndefined();
  });

  it('own keywords: at most 2, presets take no slot', async () => {
    const { meet, users } = setup();
    await expect(
      meet.setOwnKeywords(A, [' #DTU ', 'Game', 'Đà Nẵng']),
    ).resolves.toEqual(['DTU', 'Đà Nẵng']);
    expect(users.setMeetKeywords).toHaveBeenCalledWith(A, ['DTU', 'Đà Nẵng']);
    await expect(meet.setOwnKeywords(A, ['a1', 'b2', 'c3'])).rejects.toThrow();
    await expect(meet.setOwnKeywords(A, ['<script>'])).rejects.toThrow();
  });

  it('trending counts made-up keywords in the room', async () => {
    const { meet, say } = setup({}, { [A]: ['DTU'], [B]: ['dtu', 'FPT'] });
    await say(A, {
      type: 'meet.join',
      keywords: ['DTU'],
      radiusKm: 1,
      lat: 0,
      lng: 0,
    });
    await say(B, {
      type: 'meet.join',
      keywords: ['dtu', 'FPT'],
      radiusKm: 1,
      lat: 50,
      lng: 50,
    });
    expect(meet.trending()).toEqual([
      { label: 'DTU', count: 2 },
      { label: 'FPT', count: 1 },
    ]);
  });

  it('tells the waiting why the others are no match', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'Date'] });
    const { page, say } = setup({}, { [B]: ['DTU'] });
    await say(A, { type: 'meet.join' });
    await say(B, { type: 'meet.join', keywords: ['DTU'] });
    // No keyword in common; the sweep says so.
    vi.advanceTimersByTime(5_000);
    expect(page[A].last('meet.matched')).toBeUndefined();
    expect(page[A].last('meet.waiting')).toMatchObject({
      online: 2,
      reasons: { keywords: 1 },
    });
  });

  it('with nobody else, the two skipped meet again after a short pause', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'Date'] });
    const { page, say } = setup();
    await say(A, { type: 'meet.join' });
    await say(B, { type: 'meet.join' });
    await say(A, { type: 'meet.next' });
    const matches = () =>
      page[A].sent.filter((m) => m.type === 'meet.matched').length;
    expect(matches()).toBe(1); // Not straight back.
    vi.advanceTimersByTime(10_000);
    await flush();
    await flush();
    expect(matches()).toBe(2);
  });
});
