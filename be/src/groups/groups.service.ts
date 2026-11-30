import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, inArray, isNotNull, or } from 'drizzle-orm';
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
  lastReadAt: groupMembers.lastReadAt,
};

export type GroupRole = 'admin' | 'deputy' | 'member';
/** Admins and deputies run the members and the chat. */
const canManage = (role: GroupRole) => role === 'admin' || role === 'deputy';

export interface GroupView {
  id: string;
  name: string;
  emoji: string;
  createdAt: Date;
  myRole: GroupRole;
  /** Turned off: the chat shows what was sent, and nobody can send more. */
  chatLocked: boolean;
  members: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: GroupRole;
    /** Up to when they've read the group's chat (their "seen" avatars show there). */
    lastReadAt: Date | null;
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

  /** Deletes the group; its chat goes with it, voice recordings, photos and videos included. */
  private async dropGroup(groupId: string) {
    const files = await this.db
      .select({ audio: messages.audioUrl, media: messages.mediaUrl })
      .from(messages)
      .where(
        and(
          eq(messages.groupId, groupId),
          or(isNotNull(messages.audioUrl), isNotNull(messages.mediaUrl)),
        ),
      );
    await this.db.delete(groups).where(eq(groups.id, groupId));
    void Promise.all(
      files.flatMap((f) => [
        this.storage.remove(f.audio),
        this.storage.remove(f.media),
      ]),
    );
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
    return this.announce(group.id, meId);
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
      chatLocked: g.chatLocked,
      members: members
        .filter((m) => m.groupId === g.id)
        .map((m) => ({
          id: m.id,
          username: m.username,
          displayName: m.displayName,
          avatarUrl: m.avatarUrl,
          role: m.role,
          lastReadAt: m.lastReadAt,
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
    return this.announce(groupId, meId);
  }

  /** Admins and deputies only. */
  async addMembers(meId: string, groupId: string, userIds: string[]) {
    const me = await this.requireMember(meId, groupId);
    if (!canManage(me.role))
      throw new ForbiddenException(
        'Chỉ quản trị viên hoặc phó nhóm mới thêm được thành viên',
      );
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
    return this.announce(groupId, meId);
  }

  /**
   * Leave (yourself) or remove someone: admins remove anyone, deputies remove ordinary
   * members. An empty group is deleted.
   */
  async removeMember(meId: string, groupId: string, userId: string) {
    const me = await this.requireMember(meId, groupId);
    if (userId !== meId) {
      if (!canManage(me.role))
        throw new ForbiddenException(
          'Chỉ quản trị viên hoặc phó nhóm mới xoá được thành viên',
        );
      if (me.role === 'deputy') {
        const them = await this.requireMember(userId, groupId).catch(
          () => null,
        );
        if (them && them.role !== 'member')
          throw new ForbiddenException(
            'Phó nhóm chỉ xoá được thành viên thường',
          );
      }
    }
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
      await this.announce(groupId, meId);
    }
    this.realtime.emit([userId], { type: 'group.left', groupId });
  }

  /** The admin makes a member a deputy (phó nhóm), or a deputy a member again. */
  async setRole(
    meId: string,
    groupId: string,
    userId: string,
    role: 'deputy' | 'member',
  ) {
    await this.requireAdmin(meId, groupId);
    if (userId === meId)
      throw new BadRequestException('Không thể đổi vai trò của chính mình');
    const them = await this.requireMember(userId, groupId).catch(() => {
      throw new NotFoundException('Người này không ở trong nhóm');
    });
    if (them.role === 'admin')
      throw new BadRequestException('Không thể đổi vai trò của quản trị viên');
    await this.db
      .update(groupMembers)
      .set({ role })
      .where(
        and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)),
      );
    return this.announce(groupId, meId);
  }

  /** Admins and deputies turn the chat off (nobody can send) or back on. */
  async setChatLocked(meId: string, groupId: string, locked: boolean) {
    const me = await this.requireMember(meId, groupId);
    if (!canManage(me.role))
      throw new ForbiddenException(
        'Chỉ quản trị viên hoặc phó nhóm mới tắt được cuộc trò chuyện',
      );
    await this.db
      .update(groups)
      .set({ chatLocked: locked })
      .where(eq(groups.id, groupId));
    return this.announce(groupId, meId);
  }

  /** Throws when the group's chat is turned off (the admin can always still send). */
  async requireChatOpen(meId: string, groupId: string) {
    const [g] = await this.db
      .select({ locked: groups.chatLocked })
      .from(groups)
      .where(eq(groups.id, groupId))
      .limit(1);
    if (!g?.locked) return;
    const me = await this.requireMember(meId, groupId);
    if (me.role !== 'admin')
      throw new ForbiddenException(
        'Cuộc trò chuyện nhóm đã bị tắt, không gửi được tin nhắn',
      );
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
  private async announce(groupId: string, meId?: string): Promise<GroupView> {
    const ids = await this.memberIds(groupId);
    const view = await this.get(ids[0], groupId);
    // Each member's copy carries their own role.
    const asSeenBy = (id: string): GroupView => ({
      ...view,
      myRole: view.members.find((m) => m.id === id)?.role ?? 'member',
    });
    for (const id of ids)
      this.realtime.emit([id], { type: 'group.updated', group: asSeenBy(id) });
    // The answer to whoever made the change is as they see it, with their own role.
    return asSeenBy(meId ?? ids[0]);
  }
}
