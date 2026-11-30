import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { alias } from 'drizzle-orm/pg-core';
import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import type { Database } from '../db/database.js';
import {
  groupMembers,
  groups,
  messageReactions,
  messages,
  moments,
  users,
} from '../db/schema.js';
import { FriendsService } from '../friends/friends.service.js';
import { GroupsService } from '../groups/groups.service.js';
import { MomentsService } from '../moments/moments.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { ImageStorage } from '../common/uploads.js';

const replyTo = alias(messages, 'reply_to');
const replySender = alias(users, 'reply_sender');

/** A message can be edited this long after it was sent. */
export const EDIT_WINDOW_MS = 60_000;

/** Sent within the last minute: its text can still be changed. */
export const stillEditable = (sentAt: Date, now = new Date()) =>
  now.getTime() - sentAt.getTime() <= EDIT_WINDOW_MS;

/** What a voice message says in the chat list and when quoted. */
export const VOICE_BODY = '🎤 Tin nhắn thoại';
/** What a photo or video without a caption says in the chat list and when quoted. */
export const MEDIA_BODY = { photo: '📷 Ảnh', video: '🎬 Video' } as const;

const messageColumns = {
  id: messages.id,
  senderId: messages.senderId,
  receiverId: messages.receiverId,
  groupId: messages.groupId,
  body: messages.body,
  audioUrl: messages.audioUrl,
  durationMs: messages.durationMs,
  waveform: messages.waveform,
  mediaUrl: messages.mediaUrl,
  mediaType: messages.mediaType,
  mediaAspect: messages.mediaAspect,
  editedAt: messages.editedAt,
  readAt: messages.readAt,
  createdAt: messages.createdAt,
  sender: {
    id: users.id,
    username: users.username,
    displayName: users.displayName,
    avatarUrl: users.avatarUrl,
  },
  moment: {
    id: moments.id,
    imageUrl: moments.imageUrl,
    mediaType: moments.mediaType,
    caption: moments.caption,
  },
  replyTo: {
    id: replyTo.id,
    body: replyTo.body,
    senderId: replyTo.senderId,
    senderName: replySender.displayName,
  },
};

type Target =
  { kind: 'dm'; friendId: string } | { kind: 'group'; groupId: string };

const between = (a: string, b: string) =>
  or(
    and(eq(messages.senderId, a), eq(messages.receiverId, b)),
    and(eq(messages.senderId, b), eq(messages.receiverId, a)),
  );

const targetWhere = (meId: string, t: Target) =>
  t.kind === 'dm' ? between(meId, t.friendId) : eq(messages.groupId, t.groupId);

export interface MessageReactionView {
  emoji: string;
  userId: string;
}

/**
 * Direct and group chats. Messages can answer another message (quoted above them)
 * and carry one emoji reaction per person.
 */
@Injectable()
export class MessagesService implements OnModuleInit {
  /** "<me>:<chat>" → until when typing there is allowed without asking the database again. */
  private readonly typingAccess = new Map<string, number>();

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly friends: FriendsService,
    private readonly groups: GroupsService,
    private readonly moments: MomentsService,
    private readonly realtime: RealtimeService,
    private readonly storage: ImageStorage,
  ) {}

  /** "Đang nhập…": the app sends `{ type: 'typing', chat, typing }` up its socket. */
  onModuleInit() {
    this.realtime.onClientMessage((userId, _socket, m) => {
      if (m.type !== 'typing') return;
      const chat = m.chat as { kind?: unknown; id?: unknown } | undefined;
      if (
        !chat ||
        typeof chat.id !== 'string' ||
        !/^[0-9a-f-]{36}$/i.test(chat.id)
      )
        return;
      const t: Target | null =
        chat.kind === 'dm'
          ? { kind: 'dm', friendId: chat.id }
          : chat.kind === 'group'
            ? { kind: 'group', groupId: chat.id }
            : null;
      if (t) void this.typing(userId, t, m.typing !== false).catch(() => {});
    });
  }

  /** Tells the others in the chat that I'm typing (or stopped). */
  private async typing(meId: string, t: Target, typing: boolean) {
    const key = `${meId}:${t.kind}:${t.kind === 'dm' ? t.friendId : t.groupId}`;
    // The access check is cached for a minute: typing sends one of these every few seconds.
    if ((this.typingAccess.get(key) ?? 0) < Date.now()) {
      await this.requireAccess(meId, t);
      this.typingAccess.set(key, Date.now() + 60_000);
      if (this.typingAccess.size > 10_000) this.typingAccess.clear();
    }
    const others = (await this.audience(meId, t)).filter((id) => id !== meId);
    this.realtime.emit(others, {
      type: 'typing',
      // A direct chat is named by the other person: for my friend, that's me.
      chat:
        t.kind === 'dm'
          ? { kind: 'dm', id: meId }
          : { kind: 'group', id: t.groupId },
      userId: meId,
      typing,
    });
  }

  /** Selects messages with their sender, moment, quoted message, and (after) reactions. */
  private async load(where: ReturnType<typeof and>, limit: number) {
    const rows = await this.db
      .select(messageColumns)
      .from(messages)
      .innerJoin(users, eq(users.id, messages.senderId))
      .leftJoin(moments, eq(moments.id, messages.momentId))
      .leftJoin(replyTo, eq(replyTo.id, messages.replyToId))
      .leftJoin(replySender, eq(replySender.id, replyTo.senderId))
      .where(where)
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit);
    const reactions = await this.reactionsFor(rows.map((r) => r.id));
    return rows.map((r) => ({
      ...r,
      // A left join with no match gives an object of nulls: make it null.
      moment: r.moment?.id ? r.moment : null,
      replyTo: r.replyTo?.id ? r.replyTo : null,
      reactions: reactions.get(r.id) ?? [],
    }));
  }

  private async reactionsFor(ids: string[]) {
    const map = new Map<string, MessageReactionView[]>();
    if (ids.length === 0) return map;
    const rows = await this.db
      .select({
        messageId: messageReactions.messageId,
        emoji: messageReactions.emoji,
        userId: messageReactions.userId,
      })
      .from(messageReactions)
      .where(inArray(messageReactions.messageId, ids))
      .orderBy(asc(messageReactions.createdAt));
    for (const { messageId, ...r } of rows) {
      const list = map.get(messageId) ?? [];
      list.push(r);
      map.set(messageId, list);
    }
    return map;
  }

  /** Who gets realtime events for a chat. */
  private async audience(meId: string, t: Target) {
    return t.kind === 'dm'
      ? [meId, t.friendId]
      : this.groups.memberIds(t.groupId);
  }

  private async requireAccess(meId: string, t: Target) {
    if (t.kind === 'group') await this.groups.requireMember(meId, t.groupId);
    else if (!(await this.friends.areFriends(meId, t.friendId)))
      throw new ForbiddenException('Chỉ nhắn tin được với bạn bè');
  }

  /**
   * Every chat I'm in, most recent first: friends I've talked to and my groups
   * (even before anyone has written), with the last message and how many I haven't read.
   */
  async conversations(meId: string) {
    // Direct messages.
    const recent = await this.db
      .select({
        senderId: messages.senderId,
        receiverId: messages.receiverId,
        body: messages.body,
        readAt: messages.readAt,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(
        and(
          isNotNull(messages.receiverId),
          or(eq(messages.senderId, meId), eq(messages.receiverId, meId)),
        ),
      )
      .orderBy(desc(messages.createdAt))
      .limit(1000);
    const byFriend = new Map<
      string,
      { last: (typeof recent)[number]; unread: number }
    >();
    for (const m of recent) {
      const other = m.senderId === meId ? m.receiverId! : m.senderId;
      const entry = byFriend.get(other) ?? { last: m, unread: 0 };
      if (m.receiverId === meId && !m.readAt) entry.unread++;
      byFriend.set(other, entry);
    }
    const people = byFriend.size
      ? await this.db
          .select({
            id: users.id,
            username: users.username,
            displayName: users.displayName,
            avatarUrl: users.avatarUrl,
          })
          .from(users)
          .where(inArray(users.id, [...byFriend.keys()]))
      : [];
    const byId = new Map(people.map((p) => [p.id, p]));
    const direct = [...byFriend.entries()]
      .filter(([id]) => byId.has(id))
      .map(([id, { last, unread }]) => ({
        kind: 'dm' as const,
        friend: byId.get(id)!,
        lastMessage: {
          body: last.body,
          createdAt: last.createdAt,
          fromMe: last.senderId === meId,
          senderName: null as string | null,
        },
        unread,
      }));

    // Groups: the last message (if any) and messages since I last read.
    const myGroups = await this.groups.list(meId);
    const groupChats = await Promise.all(
      myGroups.map(async (g) => {
        const [last] = await this.db
          .select({
            body: messages.body,
            createdAt: messages.createdAt,
            senderId: messages.senderId,
            senderName: users.displayName,
          })
          .from(messages)
          .innerJoin(users, eq(users.id, messages.senderId))
          .where(eq(messages.groupId, g.id))
          .orderBy(desc(messages.createdAt))
          .limit(1);
        const [read] = await this.db
          .select({ at: groupMembers.lastReadAt })
          .from(groupMembers)
          .where(
            and(eq(groupMembers.groupId, g.id), eq(groupMembers.userId, meId)),
          );
        const [{ n }] = await this.db
          .select({ n: sql<number>`count(*)::int` })
          .from(messages)
          .where(
            and(
              eq(messages.groupId, g.id),
              ne(messages.senderId, meId),
              read?.at ? gt(messages.createdAt, read.at) : undefined,
            ),
          );
        return {
          kind: 'group' as const,
          group: {
            id: g.id,
            name: g.name,
            emoji: g.emoji,
            memberCount: g.members.length,
          },
          lastMessage: last
            ? {
                body: last.body,
                createdAt: last.createdAt,
                fromMe: last.senderId === meId,
                senderName: last.senderName,
              }
            : null,
          unread: n,
          sortAt: last?.createdAt ?? g.createdAt,
        };
      }),
    );

    const time = (c: (typeof direct)[number] | (typeof groupChats)[number]) =>
      c.kind === 'dm' ? c.lastMessage.createdAt.getTime() : c.sortAt.getTime();
    return [...direct, ...groupChats].sort((a, b) => time(b) - time(a));
  }

  /** Newest first; reading marks the chat as read. */
  async thread(
    meId: string,
    t: Target,
    opts: { before?: Date; limit: number },
  ) {
    await this.requireAccess(meId, t);
    // Reading and marking read at once: one round trip to the database less to wait for.
    const [items] = await Promise.all([
      this.load(
        and(
          targetWhere(meId, t),
          opts.before ? lt(messages.createdAt, opts.before) : undefined,
        ),
        opts.limit + 1,
      ),
      opts.before ? undefined : this.markReadUnchecked(meId, t),
    ]);
    const page = items.slice(0, opts.limit);
    return {
      items: page,
      nextCursor:
        items.length > opts.limit
          ? page[page.length - 1].createdAt.toISOString()
          : null,
    };
  }

  /** A moment can be answered in this chat: its author's DM, or any group chat. */
  private async requireReplyableMoment(
    meId: string,
    t: Target,
    momentId: string,
  ) {
    const moment = await this.moments.findVisible(meId, momentId);
    // A reply goes to the moment's author, or from the author to someone who reacted.
    const ok =
      moment &&
      (t.kind === 'group' ||
        moment.authorId === t.friendId ||
        moment.authorId === meId);
    if (!ok) throw new NotFoundException('Không tìm thấy khoảnh khắc');
  }

  /** Only a message from the same chat can be answered. */
  private async requireQuotable(meId: string, t: Target, replyToId: string) {
    const [quoted] = await this.db
      .select({ id: messages.id })
      .from(messages)
      .where(and(eq(messages.id, replyToId), targetWhere(meId, t)))
      .limit(1);
    if (!quoted)
      throw new BadRequestException(
        'Tin nhắn được trả lời không thuộc cuộc trò chuyện này',
      );
  }

  /** Deletes every message of a group's chat (admins only); the group stays. */
  async clearGroupChat(meId: string, groupId: string) {
    await this.groups.requireAdmin(meId, groupId);
    const removed = await this.db
      .delete(messages)
      .where(eq(messages.groupId, groupId))
      .returning({ audioUrl: messages.audioUrl, mediaUrl: messages.mediaUrl });
    // Voice recordings, photos and videos go too.
    void Promise.all(
      removed.flatMap((m) => [
        this.storage.remove(m.audioUrl),
        this.storage.remove(m.mediaUrl),
      ]),
    );
    this.realtime.emit(await this.groups.memberIds(groupId), {
      type: 'chat.cleared',
      chat: { kind: 'group', id: groupId },
    });
  }

  /** Marks a chat read (e.g. a message arrived while it was open). */
  async markRead(meId: string, t: Target) {
    await this.requireAccess(meId, t);
    await this.markReadUnchecked(meId, t);
  }

  /**
   * Everything in the chat up to now is read by me. My other screens clear their
   * unread badge at once; in a direct chat, the friend sees "Đã xem".
   */
  private async markReadUnchecked(meId: string, t: Target) {
    const at = new Date();
    if (t.kind === 'group') {
      await this.groups.markRead(meId, t.groupId);
      // Every member: my other screens clear the badge, the others move my "seen" avatar.
      this.realtime.emit(await this.groups.memberIds(t.groupId), {
        type: 'chat.read',
        chat: { kind: 'group', id: t.groupId },
        by: meId,
        at: at.toISOString(),
      });
      return;
    }
    const updated = await this.db
      .update(messages)
      .set({ readAt: at })
      .where(
        and(
          eq(messages.senderId, t.friendId),
          eq(messages.receiverId, meId),
          isNull(messages.readAt),
        ),
      )
      .returning({ id: messages.id });
    // Each side gets the chat named from its own point of view.
    this.realtime.emit([meId], {
      type: 'chat.read',
      chat: { kind: 'dm', id: t.friendId },
      by: meId,
      at: at.toISOString(),
    });
    if (updated.length)
      this.realtime.emit([t.friendId], {
        type: 'chat.read',
        chat: { kind: 'dm', id: meId },
        by: meId,
        at: at.toISOString(),
      });
  }

  async send(
    meId: string,
    t: Target,
    input: {
      body: string;
      momentId?: string;
      replyToId?: string;
      /** A voice message, already stored. */
      voice?: { audioUrl: string; durationMs: number; waveform?: number[] };
      /** A photo or video, already stored. */
      media?: {
        url: string;
        kind: 'photo' | 'video';
        aspect?: number;
        durationMs?: number;
      };
    },
  ) {
    // The checks don't depend on each other: run them together.
    await Promise.all([
      this.requireAccess(meId, t),
      // A group whose chat an admin or deputy turned off takes no new messages.
      t.kind === 'group'
        ? this.groups.requireChatOpen(meId, t.groupId)
        : undefined,
      input.momentId
        ? this.requireReplyableMoment(meId, t, input.momentId)
        : undefined,
      input.replyToId
        ? this.requireQuotable(meId, t, input.replyToId)
        : undefined,
    ]);
    const [row] = await this.db
      .insert(messages)
      .values({
        senderId: meId,
        receiverId: t.kind === 'dm' ? t.friendId : null,
        groupId: t.kind === 'group' ? t.groupId : null,
        body: input.body,
        momentId: input.momentId ?? null,
        replyToId: input.replyToId ?? null,
        audioUrl: input.voice?.audioUrl ?? null,
        durationMs: input.voice?.durationMs ?? null,
        waveform: input.voice?.waveform ?? null,
        mediaUrl: input.media?.url ?? null,
        mediaType: input.media?.kind ?? null,
        mediaAspect: input.media?.aspect ?? null,
        ...(input.media?.durationMs !== undefined && {
          durationMs: input.media.durationMs,
        }),
      })
      .returning({ id: messages.id });
    // After the insert, the rest runs side by side.
    const [[full], audience] = await Promise.all([
      this.load(eq(messages.id, row.id), 1),
      this.audience(meId, t),
      t.kind === 'group' ? this.groups.markRead(meId, t.groupId) : undefined,
    ]);
    this.realtime.emit(audience, { type: 'message.created', message: full });
    return full;
  }

  /**
   * A voice message: checked first, then the recording is stored, then sent like any
   * message (its text is what the chat list shows).
   */
  async sendVoice(
    meId: string,
    t: Target,
    file: Express.Multer.File | undefined,
    input: { durationMs: number; waveform?: number[]; replyToId?: string },
  ) {
    await this.requireAccess(meId, t);
    const audioUrl = await this.storage.saveAudio(file, 'messages');
    try {
      return await this.send(meId, t, {
        body: VOICE_BODY,
        replyToId: input.replyToId,
        voice: {
          audioUrl,
          durationMs: input.durationMs,
          waveform: input.waveform,
        },
      });
    } catch (error) {
      void this.storage.remove(audioUrl);
      throw error;
    }
  }

  /**
   * A photo or video, with an optional caption: checked first, then stored, then sent
   * like any message.
   */
  async sendMedia(
    meId: string,
    t: Target,
    file: Express.Multer.File | undefined,
    input: {
      caption?: string;
      replyToId?: string;
      aspect?: number;
      durationMs?: number;
    },
  ) {
    await this.requireAccess(meId, t);
    const media = await this.storage.saveMedia(file, 'messages', [
      'photo',
      'video',
    ]);
    try {
      return await this.send(meId, t, {
        body: input.caption?.trim() || MEDIA_BODY[media.kind],
        replyToId: input.replyToId,
        media: {
          url: media.url,
          kind: media.kind,
          aspect: input.aspect,
          durationMs: media.kind === 'video' ? input.durationMs : undefined,
        },
      });
    } catch (error) {
      void this.storage.remove(media.url);
      throw error;
    }
  }

  /**
   * One emoji per person per message: a new one replaces mine, the same one again
   * takes it back. Everyone in the chat sees the change live.
   */
  /** A message I can see, and the chat it's in (404 otherwise). */
  private async findVisible(meId: string, messageId: string) {
    const [m] = await this.db
      .select({
        senderId: messages.senderId,
        receiverId: messages.receiverId,
        groupId: messages.groupId,
        audioUrl: messages.audioUrl,
        mediaUrl: messages.mediaUrl,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);
    if (!m) throw new NotFoundException('Không tìm thấy tin nhắn');
    let t: Target;
    if (m.groupId) {
      t = { kind: 'group', groupId: m.groupId };
      await this.groups.requireMember(meId, m.groupId);
    } else {
      if (m.senderId !== meId && m.receiverId !== meId)
        throw new NotFoundException('Không tìm thấy tin nhắn');
      t = {
        kind: 'dm',
        friendId: m.senderId === meId ? m.receiverId! : m.senderId,
      };
    }
    return { ...m, target: t };
  }

  /** Mine only: someone else's message can't be changed or taken back. */
  private async findMine(meId: string, messageId: string) {
    const m = await this.findVisible(meId, messageId);
    if (m.senderId !== meId)
      throw new ForbiddenException(
        'Chỉ người gửi mới sửa hoặc xoá được tin nhắn',
      );
    return m;
  }

  /** The sender changes a text message; everyone in the chat sees the new text. */
  async edit(meId: string, messageId: string, body: string) {
    const m = await this.findMine(meId, messageId);
    if (m.audioUrl)
      throw new BadRequestException(
        'Tin nhắn thoại không sửa được, chỉ xoá được',
      );
    if (m.mediaUrl)
      throw new BadRequestException(
        'Ảnh và video không sửa được, chỉ xoá được',
      );
    if (!stillEditable(m.createdAt))
      throw new ForbiddenException(
        'Chỉ sửa được tin nhắn trong 1 phút sau khi gửi',
      );
    await this.db
      .update(messages)
      .set({ body, editedAt: new Date() })
      .where(eq(messages.id, messageId));
    const [[full], audience] = await Promise.all([
      this.load(eq(messages.id, messageId), 1),
      this.audience(meId, m.target),
    ]);
    this.realtime.emit(audience, { type: 'message.updated', message: full });
    return full;
  }

  /**
   * The sender deletes a message for everyone (a voice message's recording too).
   * Answers that quoted it keep their own text and lose the quote.
   */
  async remove(meId: string, messageId: string) {
    const m = await this.findMine(meId, messageId);
    await this.db.delete(messages).where(eq(messages.id, messageId));
    void this.storage.remove(m.audioUrl);
    void this.storage.remove(m.mediaUrl);
    this.realtime.emit(await this.audience(meId, m.target), {
      type: 'message.deleted',
      messageId,
    });
  }

  async react(meId: string, messageId: string, emoji: string) {
    const { target: t } = await this.findVisible(meId, messageId);

    const [mine] = await this.db
      .select({ emoji: messageReactions.emoji })
      .from(messageReactions)
      .where(
        and(
          eq(messageReactions.messageId, messageId),
          eq(messageReactions.userId, meId),
        ),
      );
    if (mine?.emoji === emoji) {
      await this.db
        .delete(messageReactions)
        .where(
          and(
            eq(messageReactions.messageId, messageId),
            eq(messageReactions.userId, meId),
          ),
        );
    } else {
      await this.db
        .insert(messageReactions)
        .values({ messageId, userId: meId, emoji })
        .onConflictDoUpdate({
          target: [messageReactions.messageId, messageReactions.userId],
          set: { emoji, createdAt: new Date() },
        });
    }
    const reactions =
      (await this.reactionsFor([messageId])).get(messageId) ?? [];
    this.realtime.emit(await this.audience(meId, t), {
      type: 'message.reactions',
      messageId,
      reactions,
    });
    return { messageId, reactions };
  }

  /** Group names for the moment / chat lists. */
  groupsById(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db
      .select({ id: groups.id, name: groups.name, emoji: groups.emoji })
      .from(groups)
      .where(inArray(groups.id, ids));
  }
}
