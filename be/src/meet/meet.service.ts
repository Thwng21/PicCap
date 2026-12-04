import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { CallsService } from '../calls/calls.service.js';
import { SupabaseStorage } from '../common/supabase-storage.js';
import { directMedia } from './direct-media.js';
import { FriendsService, pairKey } from '../friends/friends.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import {
  cleanKeyword,
  isPreset,
  isValidKeyword,
  keywordKey,
  MAX_OWN_KEYWORDS,
  MAX_PICKED_KEYWORDS,
} from './keywords.js';
import { UsersRepository, type PublicUser } from '../users/users.repository.js';

export type MeetMode = 'strangers' | 'friends';
export interface Spot {
  lat: number;
  lng: number;
}

/**
 * After "Tiếp", the same two people are paired again only when nobody else fits: right
 * away is never (SKIP_SOFT_MS), and with others around not for SKIP_MS.
 */
export const SKIP_MS = 15 * 60_000;
/** Friends come round again sooner (few are online at once). */
export const SKIP_FRIENDS_MS = 60_000;
/** Even with nobody else, not straight back to the one just skipped. */
export const SKIP_SOFT_MS = 10_000;
/** How often the waiting room is matched again (people whose skips ran out). */
export const SWEEP_MS = 1_000;
/** The widest "nearby" circle someone can ask for. */
export const MAX_RADIUS_KM = 1_000;

/** Someone on the meet page: waiting for a match, or talking to one. */
export interface Seeker {
  userId: string;
  socket: WebSocket;
  mode: MeetMode;
  /** Only people this close (null: anywhere). */
  radiusKm: number | null;
  /** Roughly where they are (null: they didn't share it). */
  spot: Spot | null;
  /** Their friends' ids, read when they joined. */
  friends: Set<string>;
  /** Their profile, read once when they joined (so pairing waits on nothing). */
  me: PublicUser;
  /** Strangers mode: the keywords they want to meet by (key -> as they wrote it). */
  keywords: Map<string, string>;
  /** When they started waiting (the longest waiting go first). */
  since: number;
  partner: string | null;
  matchId: string | null;
  /** The partner as shown to them (for "Kết bạn"). */
  peer: PublicUser | null;
  /** The last waiting-screen summary sent (to send only changes). */
  hint: string;
}

/** Great-circle distance in km. */
export function distanceKm(a: Spot, b: Spot) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Shown to the other person: coarse, so nobody can be pinpointed. */
export function roughKm(km: number) {
  if (km < 1) return 1;
  if (km < 10) return Math.round(km);
  return Math.round(km / 5) * 5;
}

type Profile = Pick<
  Seeker,
  'userId' | 'mode' | 'radiusKm' | 'spot' | 'friends' | 'keywords'
>;

/** The keywords two people share, as `a` wrote them. */
export const sharedKeywords = (a: Profile, b: Profile) =>
  [...a.keywords].filter(([k]) => b.keywords.has(k)).map(([, label]) => label);

/**
 * Whether two people may be paired. Friends always may, in either mode. Strangers mode
 * also pairs people who aren't friends, inside both their circles and sharing a keyword
 * if either picked any; friends mode pairs friends only.
 */
export function compatible(a: Profile, b: Profile) {
  return a.userId !== b.userId && mismatch(a, b) === null;
}

/** Why two people can't be paired (null: they can). Shown on the waiting screen. */
export type Mismatch =
  'mode' | 'notFriends' | 'noLocation' | 'tooFar' | 'keywords';

export function mismatch(a: Profile, b: Profile): Mismatch | null {
  // Friends always meet, whatever mode, circle or keywords either picked.
  if (a.friends.has(b.userId) || b.friends.has(a.userId)) return null;
  if (a.mode === 'friends' || b.mode === 'friends') return 'notFriends';
  if (a.mode !== b.mode) return 'mode';
  const d = a.spot && b.spot ? distanceKm(a.spot, b.spot) : null;
  for (const s of [a, b])
    if (s.radiusKm !== null) {
      if (d === null) return 'noLocation';
      if (d > s.radiusKm) return 'tooFar';
    }
  // With keywords, only people who picked one of them too; without, only people
  // who picked none (they want anyone).
  if ((a.keywords.size || b.keywords.size) && !sharedKeywords(a, b).length)
    return 'keywords';
  return null;
}

const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/**
 * "Gặp gỡ": random video chats, like Omegle. People on the meet page wait in one room;
 * the server pairs two who fit (strangers near each other, or two friends), passes
 * their WebRTC signalling, and pairs them again when either swipes to the next.
 * Liking the other sends a friend request; liking each other makes them friends.
 * Everything lives in memory: a restart empties the room.
 *
 * Up: `meet.join`, `meet.next`, `meet.like`, `meet.signal`, `meet.leave`.
 * Down: `meet.waiting`, `meet.matched`, `meet.partnerLeft`, `meet.signal`,
 * `meet.liked`, `meet.likeSent`, `meet.friends`, `meet.error`.
 */
@Injectable()
export class MeetService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MeetService.name);
  private readonly seekers = new Map<string, Seeker>();
  /** pairKey -> until when that pair is kept apart. */
  private readonly skipped = new Map<string, { at: number; until: number }>();
  /** A join still reading friends from the database (a newer one wins). */
  private readonly joining = new Map<string, number>();
  private joins = 0;
  private sweep: NodeJS.Timeout | null = null;

  constructor(
    private readonly realtime: RealtimeService,
    private readonly friends: FriendsService,
    private readonly users: UsersRepository,
    private readonly calls: CallsService,
    private readonly storage: SupabaseStorage,
  ) {}

  onModuleInit() {
    this.realtime.onClientMessage((userId, socket, message) =>
      this.onMessage(userId, socket, message),
    );
    this.realtime.onDisconnect((userId, socket) => {
      const s = this.seekers.get(userId);
      if (s?.socket === socket) this.leave(s);
      else if (!s) this.joining.delete(userId);
    });
    this.sweep = setInterval(() => this.matchAll(), SWEEP_MS);
    this.sweep.unref?.();
  }

  onModuleDestroy() {
    if (this.sweep) clearInterval(this.sweep);
  }

  private onMessage(
    userId: string,
    socket: WebSocket,
    m: Record<string, unknown>,
  ) {
    if (typeof m.type !== 'string' || !m.type.startsWith('meet.')) return;
    if (m.type === 'meet.join') {
      void this.join(userId, socket, m).catch((error: Error) => {
        this.logger.warn(`meet.join failed: ${error.message}`);
        this.send(socket, { type: 'meet.error', message: 'Lỗi máy chủ' });
      });
      return;
    }
    const s = this.seekers.get(userId);
    if (!s || s.socket !== socket) return;
    switch (m.type) {
      case 'meet.next':
        this.next(s);
        break;
      case 'meet.leave':
        this.leave(s);
        break;
      case 'meet.like':
        void this.like(s);
        break;
      case 'meet.signal': {
        // Only to the current partner, and only for this match.
        const p = s.partner ? this.seekers.get(s.partner) : undefined;
        if (!p || m.matchId !== s.matchId) return;
        this.send(p.socket, {
          type: 'meet.signal',
          matchId: s.matchId,
          data: m.data,
        });
        break;
      }
    }
  }

  /** Enters the room (or changes mode or circle, which also ends the current chat). */
  async join(userId: string, socket: WebSocket, m: Record<string, unknown>) {
    const mode: MeetMode = m.mode === 'friends' ? 'friends' : 'strangers';
    const radiusKm =
      mode === 'strangers' && isNum(m.radiusKm) && m.radiusKm > 0
        ? Math.min(m.radiusKm, MAX_RADIUS_KM)
        : null;
    const spot =
      isNum(m.lat) &&
      isNum(m.lng) &&
      Math.abs(m.lat) <= 90 &&
      Math.abs(m.lng) <= 180
        ? { lat: m.lat, lng: m.lng }
        : null;
    if (radiusKm !== null && !spot) {
      this.send(socket, {
        type: 'meet.error',
        message: 'Cần bật vị trí để gặp người xung quanh',
      });
      return;
    }

    const old = this.seekers.get(userId);
    if (old) this.leave(old);
    const ticket = ++this.joins;
    this.joining.set(userId, ticket);
    const [friendIds, own, [me]] = await Promise.all([
      this.friends.friendIds(userId),
      mode === 'strangers'
        ? this.users.meetKeywords(userId)
        : Promise.resolve([]),
      this.users.findManyByIds([userId]),
    ]);
    if (!me) return;
    // Their avatar as a direct link (see directMedia), for both halves of the page.
    const profile = {
      ...me,
      avatarUrl: await directMedia(this.storage, me.avatarUrl),
    };
    const friends = new Set(friendIds);
    // Presets, and their own (so nobody uses more than they made up).
    const ownKeys = new Set(own.map(keywordKey));
    const keywords = new Map<string, string>();
    if (mode === 'strangers' && Array.isArray(m.keywords))
      for (const raw of m.keywords) {
        if (typeof raw !== 'string' || keywords.size >= MAX_PICKED_KEYWORDS)
          continue;
        const label = cleanKeyword(raw);
        const key = keywordKey(label);
        if (key && (isPreset(label) || ownKeys.has(key)))
          keywords.set(key, label);
      }
    // Left, or joined again, while the friends were loading.
    if (
      this.joining.get(userId) !== ticket ||
      socket.readyState !== socket.OPEN
    )
      return;
    this.joining.delete(userId);

    const s: Seeker = {
      userId,
      socket,
      mode,
      radiusKm,
      spot,
      friends,
      me: profile,
      keywords,
      since: Date.now(),
      partner: null,
      matchId: null,
      peer: null,
      hint: '',
    };
    this.seekers.set(userId, s);
    // My own card, for my half of the page.
    this.send(socket, {
      type: 'meet.me',
      me: { displayName: profile.displayName, avatarUrl: profile.avatarUrl },
    });
    this.wait(s);
    this.match(s);
  }

  /** "Tiếp": ends this chat; both go back to the room, kept apart for a while. */
  next(s: Seeker) {
    const p = this.unpair(s);
    if (p) {
      const friends = s.friends.has(p.userId) || p.friends.has(s.userId);
      const now = Date.now();
      this.skipped.set(pairKey(s.userId, p.userId), {
        at: now,
        until: now + (friends ? SKIP_FRIENDS_MS : SKIP_MS),
      });
      this.send(p.socket, { type: 'meet.partnerLeft' });
      this.wait(p);
      this.match(p);
    }
    this.wait(s);
    this.match(s);
    // The moment the short pause is over, in case nobody else came.
    setTimeout(() => this.matchAll(), SKIP_SOFT_MS + 20).unref?.();
  }

  leave(s: Seeker) {
    if (this.seekers.get(s.userId) !== s) return;
    this.seekers.delete(s.userId);
    const p = this.unpair(s);
    if (p) {
      this.send(p.socket, { type: 'meet.partnerLeft' });
      this.wait(p);
      this.match(p);
    }
  }

  /** "Kết bạn": a friend request to the partner; if they asked too, now friends. */
  async like(s: Seeker) {
    const peer = s.peer;
    const matchId = s.matchId;
    if (!peer || !s.partner) return;
    let status: 'pending' | 'accepted';
    try {
      status = (await this.friends.sendRequest(s.userId, peer.username)).status;
    } catch (error) {
      if (!(error instanceof ConflictException)) {
        this.logger.warn(`meet.like failed: ${(error as Error).message}`);
        this.send(s.socket, {
          type: 'meet.error',
          message: 'Chưa kết bạn được',
        });
        return;
      }
      status = 'pending'; // Asked before.
    }
    const p = this.seekers.get(peer.id);
    const together = p && p.partner === s.userId && p.matchId === matchId;
    if (status === 'accepted') {
      this.send(s.socket, { type: 'meet.friends', matchId });
      if (together) this.send(p.socket, { type: 'meet.friends', matchId });
      s.friends.add(peer.id);
      p?.friends.add(s.userId);
    } else {
      this.send(s.socket, { type: 'meet.likeSent', matchId });
      if (together) this.send(p.socket, { type: 'meet.liked', matchId });
    }
  }

  /** Makes up to MAX_OWN_KEYWORDS keywords of their own (replacing the old ones). */
  async setOwnKeywords(userId: string, raw: string[]) {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const r of raw) {
      const label = cleanKeyword(r);
      const key = keywordKey(label);
      if (!isValidKeyword(label))
        throw new BadRequestException(
          `Từ khóa "${label}" không hợp lệ (2–24 ký tự, chữ và số)`,
        );
      if (seen.has(key) || isPreset(label)) continue; // A preset needs no slot.
      seen.add(key);
      list.push(label);
    }
    if (list.length > MAX_OWN_KEYWORDS)
      throw new BadRequestException(
        `Mỗi người chỉ tạo được ${MAX_OWN_KEYWORDS} từ khóa`,
      );
    await this.users.setMeetKeywords(userId, list);
    return list;
  }

  /** Made-up keywords people on the page are using now, the most used first. */
  trending(limit = 8) {
    const counts = new Map<string, { label: string; count: number }>();
    for (const s of this.seekers.values()) {
      if (s.mode !== 'strangers') continue;
      for (const [key, label] of s.keywords) {
        if (isPreset(label)) continue;
        const c = counts.get(key) ?? { label, count: 0 };
        c.count++;
        counts.set(key, c);
      }
    }
    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  /** Whether `userId` is the person `meId` is talking to right now. */
  isPartner(meId: string, userId: string) {
    const s = this.seekers.get(meId);
    return !!s && s.partner === userId && s.peer?.id === userId;
  }

  /** How many people are on the meet page now. */
  get online() {
    return this.seekers.size;
  }

  private wait(s: Seeker) {
    s.since = Date.now();
    s.hint = '';
    this.tellWaiting(s);
  }

  /**
   * The waiting screen: how many are on the page, and why the others aren't a match
   * (busy, already friends, too far…), counted by reason. Sent again when it changes.
   */
  private tellWaiting(s: Seeker) {
    const now = Date.now();
    const reasons: Record<string, number> = {};
    for (const o of this.seekers.values()) {
      if (o === s) continue;
      const why = o.partner
        ? 'busy'
        : (mismatch(s, o) ??
          (this.isSkipped(s.userId, o.userId, now) ? 'skipped' : null));
      if (why) reasons[why] = (reasons[why] ?? 0) + 1;
    }
    const hint = JSON.stringify([this.online, reasons]);
    if (hint === s.hint) return;
    s.hint = hint;
    this.send(s.socket, { type: 'meet.waiting', online: this.online, reasons });
  }

  private unpair(s: Seeker) {
    const p = s.partner ? this.seekers.get(s.partner) : undefined;
    s.partner = s.matchId = null;
    s.peer = null;
    if (!p || p.partner !== s.userId) return undefined;
    p.partner = p.matchId = null;
    p.peer = null;
    return p;
  }

  /** 'hard': not now; 'soft': only if nobody else fits; null: free to pair. */
  private skipState(a: string, b: string, now: number) {
    const k = this.skipped.get(pairKey(a, b));
    if (!k || k.until <= now) return null;
    return now - k.at < SKIP_SOFT_MS ? ('hard' as const) : ('soft' as const);
  }

  private isSkipped(a: string, b: string, now: number) {
    return this.skipState(a, b, now) === 'hard';
  }

  /** Pairs `s` with the best one waiting: nearest first, then longest waiting. */
  private match(s: Seeker) {
    if (s.partner || this.seekers.get(s.userId) !== s) return;
    const now = Date.now();
    // Someone not skipped lately first; else someone skipped a while ago.
    for (const allowSoft of [false, true]) {
      let best: Seeker | null = null;
      let bestKm = Infinity;
      for (const o of this.seekers.values()) {
        if (o.partner || !compatible(s, o)) continue;
        const skip = this.skipState(s.userId, o.userId, now);
        if (skip === 'hard' || (skip === 'soft' && !allowSoft)) continue;
        const km = s.spot && o.spot ? distanceKm(s.spot, o.spot) : Infinity;
        if (!best || km < bestKm || (km === bestKm && o.since < best.since)) {
          best = o;
          bestKm = km;
        }
      }
      if (best) return this.pair(s, best);
    }
  }

  private matchAll() {
    const now = Date.now();
    for (const [key, k] of this.skipped)
      if (k.until <= now) this.skipped.delete(key);
    const waiting = [...this.seekers.values()]
      .filter((s) => !s.partner)
      .sort((a, b) => a.since - b.since);
    for (const s of waiting) this.match(s);
    for (const s of waiting) if (!s.partner) this.tellWaiting(s);
  }

  /** `a` (the newcomer) makes the WebRTC offer; `b` answers it. Nothing to wait for. */
  private pair(a: Seeker, b: Seeker) {
    const matchId = randomUUID();
    a.partner = b.userId;
    b.partner = a.userId;
    a.matchId = b.matchId = matchId;
    const ua = a.me;
    const ub = b.me;
    a.peer = ub;
    b.peer = ua;
    const d = a.spot && b.spot ? roughKm(distanceKm(a.spot, b.spot)) : null;
    const iceServers = this.calls.iceServers();
    const view = (u: PublicUser, friend: boolean, shared: string[]) => ({
      id: u.id,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      // A stranger's username stays hidden until they become friends.
      username: friend ? u.username : null,
      distanceKm: d,
      friend,
      /** The keywords they both picked, as the receiver wrote them. */
      shared,
    });
    const friend = a.friends.has(b.userId);
    this.send(a.socket, {
      type: 'meet.matched',
      matchId,
      initiator: true,
      peer: view(ub, friend, sharedKeywords(a, b)),
      iceServers,
    });
    this.send(b.socket, {
      type: 'meet.matched',
      matchId,
      initiator: false,
      peer: view(ua, friend, sharedKeywords(b, a)),
      iceServers,
    });
  }

  private send(socket: WebSocket, event: Record<string, unknown>) {
    if (socket.readyState !== socket.OPEN) return;
    socket.send(JSON.stringify(event));
  }
}
