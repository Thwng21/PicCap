import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { groupMembers, groups, messages, users } from '../db/schema.js';
import { upNow } from '../users/users.repository.js';
import { FriendsService } from '../friends/friends.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { ImageStorage } from '../common/uploads.js';

export const MAX_GROUP_MEMBERS = 50;
/** With PicCap Up, groups can be bigger. */
export const MAX_GROUP_MEMBERS_UP = 200;

const memberColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  avatarUrl: users.avatarUrl,
  role: groupMembers.role,
};

export interface GroupView {
  id: string;
  name: string;
  emoji: string;
  createdAt: Date;
  myRole: 'admin' | 'member';
  members: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: 'admin' | 'member';
  }[];
}

/**
 * Groups of friends. You can only add people who are your friends; any member can
 * add, admins can remove others, and anyone can leave. The last one out ends it.
 */
@Injectable()
export class GroupsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly friends: FriendsService,
    private readonly realtime: RealtimeService,
    private readonly storage: ImageStorage,
  ) {}

  /** Deletes the group; its chat goes with it, voice recordings included. */
  private async dropGroup(groupId: string) {
    const voices = await this.db
      .select({ url: messages.audioUrl })
      .from(messages)
      .where(and(eq(messages.groupId, groupId), isNotNull(messages.audioUrl)));
    await this.db.delete(groups).where(eq(groups.id, groupId));
    void Promise.all(voices.map((v) => this.storage.remove(v.url)));
  }

  /** Throws unless all of `userIds` are friends of `meId`. */
  private async requireFriends(meId: string, userIds: string[]) {
    const friends = new Set(await this.friends.friendIds(meId));
    if (userIds.some((id) => id !== meId && !friends.has(id)))
      throw new BadRequestException('Chỉ thêm được bạn bè của bạn vào nhóm');
  }

  /** Up to 50 people a group, 200 when the one adding them has PicCap Up. */
  private async requireRoom(meId: string, size: number) {
    if (size <= MAX_GROUP_MEMBERS) return;
    const [me] = await this.db
      .select({ up: upNow })
      .from(users)
      .where(eq(users.id, meId));
    if (me?.up && size <= MAX_GROUP_MEMBERS_UP) return;
    throw new BadRequestException(
      me?.up
        ? `Nhóm tối đa ${MAX_GROUP_MEMBERS_UP} người`
        : `Nhóm tối đa ${MAX_GROUP_MEMBERS} người · nâng cấp PicCap Up để có tới ${MAX_GROUP_MEMBERS_UP} người`,
    );
  }

  async memberIds(groupId: string): Promise<string[]> {
    const rows = await this.db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, groupId));
    return rows.map((r) => r.userId);
  }

  /** The member row, or a 404 when I'm not in this group (same answer as no group). */
  async requireMember(meId: string, groupId: string) {
    const [row] = await this.db
      .select({ role: groupMembers.role })
      .from(groupMembers)
      .where(
        and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, meId)),
      )
      .limit(1);
    if (!row) throw new NotFoundException('Không tìm thấy nhóm');
    return row;
  }

  async create(
    meId: string,
    input: { name: string; emoji?: string; memberIds: string[] },
  ) {
    const others = [...new Set(input.memberIds)].filter((id) => id !== meId);
    await this.requireRoom(meId, others.length + 1);
    await this.requireFriends(meId, others);
    const group = await this.db.transaction(async (tx) => {
      const [g] = await tx
        .insert(groups)
        .values({
          name: input.name,
          emoji: input.emoji ?? '👥',
          createdBy: meId,
        })
        .returning({ id: groups.id });
      await tx.insert(groupMembers).values([
        { groupId: g.id, userId: meId, role: 'admin' as const },
        ...others.map((userId) => ({
          groupId: g.id,
          userId,
          role: 'member' as const,
        })),
      ]);
      return g;
    });
    return this.announce(group.id);
  }

  async list(meId: string): Promise<GroupView[]> {
    const mine = await this.db
      .select({ groupId: groupMembers.groupId, role: groupMembers.role })
      .from(groupMembers)
      .where(eq(groupMembers.userId, meId));
    if (mine.length === 0) return [];
    const ids = mine.map((m) => m.groupId);
    const roleOf = new Map(mine.map((m) => [m.groupId, m.role]));
    const [rows, members] = await Promise.all([
      this.db
        .select()
        .from(groups)
        .where(inArray(groups.id, ids))
        .orderBy(asc(groups.name)),
      this.db
        .select({ ...memberColumns, groupId: groupMembers.groupId })
        .from(groupMembers)
        .innerJoin(users, eq(users.id, groupMembers.userId))
        .where(inArray(groupMembers.groupId, ids))
        .orderBy(asc(groupMembers.joinedAt)),
    ]);
    return rows.map((g) => ({
      id: g.id,
      name: g.name,
      emoji: g.emoji,
      createdAt: g.createdAt,
      myRole: roleOf.get(g.id)!,
      members: members
        .filter((m) => m.groupId === g.id)
        .map((m) => ({
          id: m.id,
          username: m.username,
          displayName: m.displayName,
          avatarUrl: m.avatarUrl,
          role: m.role,
        })),
    }));
  }

  async get(meId: string, groupId: string): Promise<GroupView> {
    await this.requireMember(meId, groupId);
    const group = (await this.list(meId)).find((g) => g.id === groupId);
    if (!group) throw new NotFoundException('Không tìm thấy nhóm');
    return group;
  }

  async update(
    meId: string,
    groupId: string,
    changes: { name?: string; emoji?: string },
  ) {
    await this.requireMember(meId, groupId);
    await this.db.update(groups).set(changes).where(eq(groups.id, groupId));
    return this.announce(groupId);
  }

  async addMembers(meId: string, groupId: string, userIds: string[]) {
    await this.requireMember(meId, groupId);
    const current = new Set(await this.memberIds(groupId));
    const fresh = [...new Set(userIds)].filter((id) => !current.has(id));
    if (fresh.length === 0) return this.get(meId, groupId);
    await this.requireRoom(meId, current.size + fresh.length);
    await this.requireFriends(meId, fresh);
    await this.db
      .insert(groupMembers)
      .values(
        fresh.map((userId) => ({ groupId, userId, role: 'member' as const })),
      )
      .onConflictDoNothing();
    return this.announce(groupId);
  }

  /** Leave (yourself) or remove someone (admins). An empty group is deleted. */
  async removeMember(meId: string, groupId: string, userId: string) {
    const me = await this.requireMember(meId, groupId);
    if (userId !== meId && me.role !== 'admin')
      throw new ForbiddenException('Chỉ quản trị viên mới xoá được thành viên');
    const before = await this.memberIds(groupId);
    const [removed] = await this.db
      .delete(groupMembers)
      .where(
        and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)),
      )
      .returning({ userId: groupMembers.userId });
    if (!removed) throw new NotFoundException('Người này không ở trong nhóm');

    const left = before.filter((id) => id !== userId);
    if (left.length === 0) {
      await this.dropGroup(groupId);
    } else {
      // A group always keeps an admin: the longest-standing member takes over.
      const admins = await this.db
        .select({ userId: groupMembers.userId })
        .from(groupMembers)
        .where(
          and(
            eq(groupMembers.groupId, groupId),
            eq(groupMembers.role, 'admin'),
          ),
        );
      if (admins.length === 0) {
        const [oldest] = await this.db
          .select({ userId: groupMembers.userId })
          .from(groupMembers)
          .where(eq(groupMembers.groupId, groupId))
          .orderBy(asc(groupMembers.joinedAt))
          .limit(1);
        await this.db
          .update(groupMembers)
          .set({ role: 'admin' })
          .where(
            and(
              eq(groupMembers.groupId, groupId),
              eq(groupMembers.userId, oldest.userId),
            ),
          );
      }
      await this.announce(groupId);
    }
    this.realtime.emit([userId], { type: 'group.left', groupId });
  }

  /** Throws unless I'm an admin of this group (a 404 when I'm not in it at all). */
  async requireAdmin(meId: string, groupId: string) {
    const me = await this.requireMember(meId, groupId);
    if (me.role !== 'admin')
      throw new ForbiddenException('Chỉ quản trị viên mới làm được việc này');
  }

  /**
   * Deletes the group for everyone (admins only): its members and its chat go with it.
   * Moments posted into it stay with the people they were sent to.
   */
  async deleteGroup(meId: string, groupId: string) {
    await this.requireAdmin(meId, groupId);
    const members = await this.memberIds(groupId);
    await this.dropGroup(groupId);
    // Every member's app drops it at once.
    this.realtime.emit(members, { type: 'group.left', groupId });
  }

  async markRead(meId: string, groupId: string) {
    await this.db
      .update(groupMembers)
      .set({ lastReadAt: new Date() })
      .where(
        and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, meId)),
      );
  }

  /** Tells every member the group changed, and returns it (as seen by any member). */
  private async announce(groupId: string): Promise<GroupView> {
    const ids = await this.memberIds(groupId);
    const view = await this.get(ids[0], groupId);
    for (const id of ids) {
      this.realtime.emit([id], {
        type: 'group.updated',
        group: {
          ...view,
          myRole: view.members.find((m) => m.id === id)?.role ?? 'member',
        },
      });
    }
    return view;
  }
}
