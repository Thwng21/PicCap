import { RealtimeService } from '../realtime/realtime.service.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { isUniqueViolation, type Database } from '../db/database.js';
import { friendships, users } from '../db/schema.js';

export interface FriendUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export type Relation = 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';

/** How much of your past a new friend may see. */
export const SHARE_HISTORY = [
  'none',
  'week',
  'month',
  'three_months',
  'all',
] as const;
export type ShareHistory = (typeof SHARE_HISTORY)[number];

const DAY = 86_400_000;

/** The date from which your older moments open up, or null for none. */
export function sharesFrom(
  choice: ShareHistory,
  now = new Date(),
): Date | null {
  switch (choice) {
    case 'none':
      return null;
    case 'week':
      return new Date(now.getTime() - 7 * DAY);
    case 'month':
      return new Date(now.getTime() - 30 * DAY);
    case 'three_months':
      return new Date(now.getTime() - 90 * DAY);
    case 'all':
      return new Date(0);
  }
}

export const pairKey = (a: string, b: string) => [a, b].sort().join(':');

const userColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  avatarUrl: users.avatarUrl,
};

@Injectable()
export class FriendsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly realtime: RealtimeService,
  ) {}

  /** Both people's friends pages and lists catch up without a refresh. */
  private changed(...userIds: string[]) {
    this.realtime.emit(userIds, { type: 'friends.changed' });
  }

  /** Ids of everyone I'm friends with (accepted both ways). */
  async friendIds(meId: string): Promise<string[]> {
    const rows = await this.db
      .select({
        requesterId: friendships.requesterId,
        addresseeId: friendships.addresseeId,
      })
      .from(friendships)
      .where(
        and(
          eq(friendships.status, 'accepted'),
          or(
            eq(friendships.requesterId, meId),
            eq(friendships.addresseeId, meId),
          ),
        ),
      );
    return rows.map((r) =>
      r.requesterId === meId ? r.addresseeId : r.requesterId,
    );
  }

  async areFriends(a: string, b: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: friendships.id })
      .from(friendships)
      .where(
        and(
          eq(friendships.pairKey, pairKey(a, b)),
          eq(friendships.status, 'accepted'),
        ),
      )
      .limit(1);
    return !!row;
  }

  /** Friends, each with how far back you share with them and they share with you. */
  async listFriends(meId: string) {
    const rows = await this.db
      .select({
        requesterId: friendships.requesterId,
        addresseeId: friendships.addresseeId,
        requesterSharesFrom: friendships.requesterSharesFrom,
        addresseeSharesFrom: friendships.addresseeSharesFrom,
        acceptedAt: friendships.acceptedAt,
      })
      .from(friendships)
      .where(
        and(
          eq(friendships.status, 'accepted'),
          or(
            eq(friendships.requesterId, meId),
            eq(friendships.addresseeId, meId),
          ),
        ),
      );
    if (rows.length === 0) return [];
    const byFriend = new Map(
      rows.map((r) => {
        const iAmRequester = r.requesterId === meId;
        return [
          iAmRequester ? r.addresseeId : r.requesterId,
          {
            mySharesFrom: iAmRequester
              ? r.requesterSharesFrom
              : r.addresseeSharesFrom,
            theirSharesFrom: iAmRequester
              ? r.addresseeSharesFrom
              : r.requesterSharesFrom,
            friendsSince: r.acceptedAt,
          },
        ];
      }),
    );
    const people = await this.db
      .select(userColumns)
      .from(users)
      .where(inArray(users.id, [...byFriend.keys()]))
      .orderBy(users.displayName);
    return people.map((u) => ({ ...u, ...byFriend.get(u.id)! }));
  }

  async requests(meId: string) {
    const rows = await this.db
      .select({
        id: friendships.id,
        requesterId: friendships.requesterId,
        addresseeId: friendships.addresseeId,
        createdAt: friendships.createdAt,
      })
      .from(friendships)
      .where(
        and(
          eq(friendships.status, 'pending'),
          or(
            eq(friendships.requesterId, meId),
            eq(friendships.addresseeId, meId),
          ),
        ),
      )
      .orderBy(desc(friendships.createdAt));

    const otherIds = rows.map((r) =>
      r.requesterId === meId ? r.addresseeId : r.requesterId,
    );
    const others = otherIds.length
      ? await this.db
          .select(userColumns)
          .from(users)
          .where(inArray(users.id, otherIds))
      : [];
    const byId = new Map(others.map((u) => [u.id, u]));

    type Request = { id: string; user: FriendUser; createdAt: Date };
    const incoming: Request[] = [];
    const outgoing: Request[] = [];
    for (const r of rows) {
      const outgoingReq = r.requesterId === meId;
      const user = byId.get(outgoingReq ? r.addresseeId : r.requesterId);
      if (!user) continue;
      (outgoingReq ? outgoing : incoming).push({
        id: r.id,
        user,
        createdAt: r.createdAt,
      });
    }
    return { incoming, outgoing };
  }

  /** Adds `relation` (and the pending request's id) to each user. */
  async withRelation<T extends { id: string }>(meId: string, list: T[]) {
    if (list.length === 0) return [];
    const keys = list.map((u) => pairKey(meId, u.id));
    const rows = await this.db
      .select()
      .from(friendships)
      .where(inArray(friendships.pairKey, keys));
    const byKey = new Map(rows.map((r) => [r.pairKey, r]));
    return list.map((u) => {
      if (u.id === meId)
        return { ...u, relation: 'self' as Relation, requestId: null };
      const f = byKey.get(pairKey(meId, u.id));
      let relation: Relation = 'none';
      if (f?.status === 'accepted') relation = 'friend';
      else if (f) relation = f.requesterId === meId ? 'outgoing' : 'incoming';
      return {
        ...u,
        relation,
        requestId: f?.status === 'pending' ? f.id : null,
      };
    });
  }

  /**
   * Sends a request to `username`. If they had already asked me, this accepts
   * theirs instead, so two people adding each other become friends.
   */
  async sendRequest(
    meId: string,
    username: string,
    share: ShareHistory = 'none',
  ) {
    const [target] = await this.db
      .select(userColumns)
      .from(users)
      .where(eq(users.username, username.replace(/^@/, '').toLowerCase()))
      .limit(1);
    if (!target) throw new NotFoundException('Không tìm thấy người dùng');
    if (target.id === meId)
      throw new BadRequestException('Không thể kết bạn với chính mình');

    const key = pairKey(meId, target.id);
    try {
      const [row] = await this.db
        .insert(friendships)
        .values({
          pairKey: key,
          requesterId: meId,
          addresseeId: target.id,
          requesterSharesFrom: sharesFrom(share),
        })
        .returning({ id: friendships.id });
      this.changed(meId, target.id);
      return { id: row.id, status: 'pending' as const, user: target };
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }

    const [accepted] = await this.db
      .update(friendships)
      .set({
        status: 'accepted',
        acceptedAt: new Date(),
        addresseeSharesFrom: sharesFrom(share),
      })
      .where(
        and(
          eq(friendships.pairKey, key),
          eq(friendships.addresseeId, meId),
          eq(friendships.status, 'pending'),
        ),
      )
      .returning({ id: friendships.id });
    if (accepted) {
      this.changed(meId, target.id);
      return { id: accepted.id, status: 'accepted' as const, user: target };
    }
    throw new ConflictException('Đã gửi lời mời hoặc đã là bạn bè');
  }

  async accept(meId: string, requestId: string, share: ShareHistory = 'none') {
    const [row] = await this.db
      .update(friendships)
      .set({
        status: 'accepted',
        acceptedAt: new Date(),
        addresseeSharesFrom: sharesFrom(share),
      })
      .where(
        and(
          eq(friendships.id, requestId),
          eq(friendships.addresseeId, meId),
          eq(friendships.status, 'pending'),
        ),
      )
      .returning({ requesterId: friendships.requesterId });
    if (!row) throw new NotFoundException('Không tìm thấy lời mời');
    this.changed(meId, row.requesterId);
  }

  /** Declines an incoming request or cancels an outgoing one. */
  async removeRequest(meId: string, requestId: string) {
    const [row] = await this.db
      .delete(friendships)
      .where(
        and(
          eq(friendships.id, requestId),
          eq(friendships.status, 'pending'),
          or(
            eq(friendships.requesterId, meId),
            eq(friendships.addresseeId, meId),
          ),
        ),
      )
      .returning({
        requesterId: friendships.requesterId,
        addresseeId: friendships.addresseeId,
      });
    if (!row) throw new NotFoundException('Không tìm thấy lời mời');
    this.changed(row.requesterId, row.addresseeId);
  }

  /** Changes how far back a friend can see your moments. */
  async setSharing(meId: string, friendId: string, share: ShareHistory) {
    const from = sharesFrom(share);
    const key = pairKey(meId, friendId);
    const accepted = and(
      eq(friendships.pairKey, key),
      eq(friendships.status, 'accepted'),
    );
    // One of these matches: whichever side of the friendship I am.
    const [asRequester] = await this.db
      .update(friendships)
      .set({ requesterSharesFrom: from })
      .where(and(accepted, eq(friendships.requesterId, meId)))
      .returning({ id: friendships.id });
    if (asRequester) return { sharesFrom: from };
    const [asAddressee] = await this.db
      .update(friendships)
      .set({ addresseeSharesFrom: from })
      .where(and(accepted, eq(friendships.addresseeId, meId)))
      .returning({ id: friendships.id });
    if (!asAddressee) throw new NotFoundException('Không phải bạn bè');
    return { sharesFrom: from };
  }

  async unfriend(meId: string, friendId: string) {
    const [row] = await this.db
      .delete(friendships)
      .where(
        and(
          eq(friendships.pairKey, pairKey(meId, friendId)),
          eq(friendships.status, 'accepted'),
        ),
      )
      .returning({ id: friendships.id });
    if (!row) throw new NotFoundException('Không phải bạn bè');
    this.changed(meId, friendId);
  }
}
