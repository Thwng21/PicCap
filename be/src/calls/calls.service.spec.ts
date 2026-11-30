import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import type { FriendsService } from '../friends/friends.service.js';
import type { GroupsService } from '../groups/groups.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { UsersRepository } from '../users/users.repository.js';
import { CallsService, RING_MS } from './calls.service.js';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';
const G = '00000000-0000-4000-8000-0000000000aa';

/** A fake socket that records what was sent to it. */
const socket = () => {
  const sent: Record<string, unknown>[] = [];
  const s = {
    OPEN: 1,
    readyState: 1,
    send: (data: string) =>
      sent.push(JSON.parse(data) as Record<string, unknown>),
  } as unknown as WebSocket;
  return { s, sent };
};

const setup = () => {
  const realtime = new RealtimeService();
  const friends = {
    areFriends: vi.fn().mockResolvedValue(true),
  } as unknown as FriendsService;
  const groups = {
    requireMember: vi.fn().mockResolvedValue({ role: 'member' }),
    memberIds: vi.fn().mockResolvedValue([A, B, C]),
    get: vi.fn().mockResolvedValue({ name: 'Hội bạn' }),
  } as unknown as GroupsService;
  const users = {
    findManyByIds: vi.fn((ids: string[]) =>
      Promise.resolve(ids.map((id) => ({ id, displayName: id.slice(-1) }))),
    ),
  } as unknown as UsersRepository;
  const config = { get: vi.fn() } as unknown as ConfigService;
  const calls = new CallsService(realtime, friends, groups, users, config);
  calls.onModuleInit();
  // Each person's app socket (rings) and call page socket.
  const app: Record<string, ReturnType<typeof socket>> = {
    [A]: socket(),
    [B]: socket(),
    [C]: socket(),
  };
  const page: Record<string, ReturnType<typeof socket>> = {
    [A]: socket(),
    [B]: socket(),
    [C]: socket(),
  };
  for (const id of [A, B, C]) {
    realtime.add(id, app[id].s);
    realtime.add(id, page[id].s);
  }
  const say = (id: string, m: Record<string, unknown>) =>
    realtime.received(id, page[id].s, JSON.stringify(m));
  return { calls, realtime, friends, app, page, say };
};

const flush = () => new Promise((r) => setImmediate(r));

afterEach(() => {
  vi.useRealTimers();
});

describe('CallsService', () => {
  it('rings the friend, and only the friend', async () => {
    const { calls, app } = setup();
    const { id } = await calls.start(A, { kind: 'dm', id: B });
    expect(app[B].sent).toContainEqual(
      expect.objectContaining({
        type: 'call.ringing',
        call: expect.objectContaining({ id }),
      }),
    );
    expect(app[A].sent.some((m) => m.type === 'call.ringing')).toBe(false);
    expect(app[C].sent.some((m) => m.type === 'call.ringing')).toBe(false);
  });

  it('will not call someone who is not a friend', async () => {
    const { calls, friends } = setup();
    vi.mocked(friends.areFriends).mockResolvedValue(false);
    await expect(calls.start(A, { kind: 'dm', id: B })).rejects.toThrow(
      'bạn bè',
    );
  });

  it('introduces a newcomer to everyone in the call and passes signals between them', async () => {
    const { calls, page, say } = setup();
    const { id: callId } = await calls.start(A, { kind: 'group', id: G });
    say(A, { type: 'call.join', callId });
    await flush();
    say(B, { type: 'call.join', callId });
    await flush();

    const peers = page[B].sent.find((m) => m.type === 'call.peers');
    expect((peers!.peers as { id: string }[]).map((p) => p.id)).toEqual([A]);
    expect(page[A].sent).toContainEqual(
      expect.objectContaining({
        type: 'call.joined',
        user: expect.objectContaining({ id: B }),
      }),
    );

    say(B, {
      type: 'call.signal',
      callId,
      to: A,
      data: { description: 'offer' },
    });
    expect(page[A].sent).toContainEqual({
      type: 'call.signal',
      callId,
      from: B,
      data: { description: 'offer' },
    });
    // C is invited but not in the call: nothing goes to or from them.
    say(C, { type: 'call.signal', callId, to: A, data: 'x' });
    say(B, { type: 'call.signal', callId, to: C, data: 'x' });
    expect(page[A].sent.filter((m) => m.type === 'call.signal')).toHaveLength(
      1,
    );
    expect(page[C].sent.some((m) => m.type === 'call.signal')).toBe(false);
  });

  it('ends a one-to-one call when either hangs up', async () => {
    const { calls, page, say } = setup();
    const { id: callId } = await calls.start(A, { kind: 'dm', id: B });
    say(A, { type: 'call.join', callId });
    await flush();
    say(B, { type: 'call.join', callId });
    await flush();
    say(B, { type: 'call.leave', callId });
    expect(page[A].sent).toContainEqual({ type: 'call.ended', callId });
  });

  it('keeps a group call going while people remain', async () => {
    const { calls, page, say } = setup();
    const { id: callId } = await calls.start(A, { kind: 'group', id: G });
    for (const id of [A, B, C]) {
      say(id, { type: 'call.join', callId });
      await flush();
    }
    say(A, { type: 'call.leave', callId });
    expect(page[B].sent).toContainEqual({
      type: 'call.left',
      callId,
      userId: A,
    });
    expect(page[B].sent.some((m) => m.type === 'call.ended')).toBe(false);
  });

  it('a closed call page counts as hanging up', async () => {
    const { calls, realtime, page, say } = setup();
    const { id: callId } = await calls.start(A, { kind: 'dm', id: B });
    say(A, { type: 'call.join', callId });
    await flush();
    say(B, { type: 'call.join', callId });
    await flush();
    realtime.remove(B, page[B].s);
    expect(page[A].sent).toContainEqual({ type: 'call.ended', callId });
  });

  it('stops ringing when nobody answers', async () => {
    vi.useFakeTimers();
    const { calls, app } = setup();
    const { id: callId } = await calls.start(A, { kind: 'dm', id: B });
    vi.advanceTimersByTime(RING_MS);
    expect(app[B].sent).toContainEqual({ type: 'call.ended', callId });
  });

  it('declining a one-to-one call ends it for the caller', async () => {
    const { calls, app } = setup();
    const { id: callId } = await calls.start(A, { kind: 'dm', id: B });
    calls.decline(B, callId);
    expect(app[A].sent).toContainEqual({ type: 'call.ended', callId });
  });
});
