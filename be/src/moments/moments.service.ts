import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  or,
  sql,
} from 'drizzle-orm';
import type { Database } from '../db/database.js';
import {
  friendships,
  groupMembers,
  momentGroups,
  momentRecipients,
  momentViews,
  moments,
  reactions,
  users,
  type CaptionStyle,
  type MomentEffects,
  type MomentMusic,
  type LyricLine,
} from '../db/schema.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { GroupsService } from '../groups/groups.service.js';
import { FriendsService } from '../friends/friends.service.js';
import { upNow } from '../users/users.repository.js';
import { EmojiSuggester } from './emoji-suggester.js';

const authorColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  avatarUrl: users.avatarUrl,
  /** PicCap Up: their moments get an animated frame (theirs, or gold). */
  up: upNow,
  // Nothing when Up has run out or they turned the frame off.
  upFrame: sql<
    string | null
  >`case when ${upNow} and coalesce(${users.upFrame}, '') <> 'none' then coalesce(${users.upFrame}, 'gold') end`,
  upFrameCustom: sql<unknown>`case when ${upNow} and ${users.upFrame} = 'custom' then ${users.upFrameCustom} end`,
};

export interface ReactionView {
  id: string;
  emoji: string;
  createdAt: Date;
  user: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };
}

@Injectable()
export class MomentsService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly friends: FriendsService,
    private readonly realtime: RealtimeService,
    private readonly groups: GroupsService,
    private readonly emojis: EmojiSuggester,
  ) {}

  /**
   * Who sees a moment: its author, the friends it was sent to, and friends made later
   * whom the author opened their history to (moments sent to everyone, from the
   * date they chose on). Needs the moment_recipients row for the viewer left-joined.
   */
  private visibleTo(meId: string) {
    return or(
      eq(moments.authorId, meId),
      isNotNull(momentRecipients.userId),
      // Posted to one of my groups (also from before I joined it).
      sql`exists (
        select 1 from ${momentGroups} mg
        join ${groupMembers} gm on gm.group_id = mg.group_id
        where mg.moment_id = ${moments.id} and gm.user_id = ${meId}
      )`,
      and(
        eq(moments.audience, 'all'),
        sql`exists (
          select 1 from ${friendships} f
          where f.status = 'accepted' and (
            (f.requester_id = ${moments.authorId} and f.addressee_id = ${meId}
              and ${moments.createdAt} >= f.requester_shares_from)
            or (f.addressee_id = ${moments.authorId} and f.requester_id = ${meId}
              and ${moments.createdAt} >= f.addressee_shares_from)
          )
        )`,
      ),
    );
  }

  /** Posted into this group (among others, maybe). */
  private inGroup(groupId: string) {
    return sql`exists (
      select 1 from ${momentGroups} mg
      where mg.moment_id = ${moments.id} and mg.group_id = ${groupId}
    )`;
  }

  private readonly momentColumns = {
    id: moments.id,
    imageUrl: moments.imageUrl,
    mediaType: moments.mediaType,
    durationMs: moments.durationMs,
    waveform: moments.waveform,
    effects: moments.effects,
    caption: moments.caption,
    captionStyle: moments.captionStyle,
    suggestedEmojis: moments.suggestedEmojis,
    music: moments.music,
    lyrics: moments.lyrics,
    groupId: moments.groupId,
    /** Every group it was posted to. */
    groupIds: sql<string[]>`coalesce((
      select array_agg(mg.group_id) from ${momentGroups} mg
      where mg.moment_id = ${moments.id}
    ), '{}')`,
    createdAt: moments.createdAt,
    author: authorColumns,
  };

  /**
   * Creates one moment for the given groups and friends together, or for every friend
   * when both are empty (Locket's "Everyone"). Someone in several of them gets it once.
   */
  async create(
    meId: string,
    media: {
      url: string;
      kind: 'photo' | 'video' | 'lyrics' | 'voice';
      durationMs?: number;
      effects?: MomentEffects;
      /** Voice recordings: loudness bars. */
      waveform?: number[];
    },
    caption: string | undefined,
    recipientIds: string[],
    captionStyle?: CaptionStyle,
    groupIds: string[] = [],
    music?: MomentMusic,
    lyrics?: LyricLine[] | null,
  ) {
    const friendIds = await this.friends.friendIds(meId);
    groupIds = [...new Set(groupIds)];
    const picked = groupIds.length > 0 || recipientIds.length > 0;
    let audience = friendIds;
    if (picked) {
      const allowed = new Set(friendIds);
      if (recipientIds.some((id) => !allowed.has(id)))
        throw new BadRequestException('Chỉ gửi được cho bạn bè');
      // Into groups: their members now, and through the group anyone who joins later.
      const members: string[] = [];
      for (const groupId of groupIds) {
        await this.groups.requireMember(meId, groupId);
        members.push(...(await this.groups.memberIds(groupId)));
      }
      audience = [...new Set([...members, ...recipientIds])].filter(
        (id) => id !== meId,
      );
    }

    const created = await this.db.transaction(async (tx) => {
      const [moment] = await tx
        .insert(moments)
        .values({
          authorId: meId,
          imageUrl: media.url,
          mediaType: media.kind,
          durationMs:
            media.kind === 'video' || media.kind === 'voice'
              ? (media.durationMs ?? null)
              : null,
          waveform: media.kind === 'voice' ? (media.waveform ?? null) : null,
          effects: media.kind === 'video' ? (media.effects ?? null) : null,
          // Group and hand-picked moments stay out of history sharing.
          audience: picked ? 'selected' : 'all',
          groupId: groupIds[0] ?? null,
          music: music ?? null,
          lyrics: lyrics ?? null,
          caption: caption || null,
          captionStyle: caption ? (captionStyle ?? null) : null,
        })
        .returning({ id: moments.id });
      if (groupIds.length) {
        await tx
          .insert(momentGroups)
          .values(
            groupIds.map((groupId) => ({ momentId: moment.id, groupId })),
          );
      }
      if (audience.length) {
        await tx
          .insert(momentRecipients)
          .values(audience.map((userId) => ({ momentId: moment.id, userId })));
      }
      return moment;
    });

    // The same shape as a feed item, pushed to everyone who can now see it.
    const [view] = await this.db
      .select(this.momentColumns)
      .from(moments)
      .innerJoin(users, eq(users.id, moments.authorId))
      .where(eq(moments.id, created.id));
    const item = { ...view, reactions: [] };
    this.realtime.emit([meId, ...audience], {
      type: 'moment.created',
      moment: item,
    });
    // After the response: the reactions that fit the photo arrive a few seconds later.
    if (media.kind === 'photo')
      void this.suggestEmojis(created.id, media.url, caption ?? null, [
        meId,
        ...audience,
      ]);
    return { ...item, recipientCount: audience.length };
  }

  private async suggestEmojis(
    momentId: string,
    url: string,
    caption: string | null,
    audience: string[],
  ) {
    const emojis = await this.emojis.suggest(url, caption);
    if (!emojis) return;
    try {
      await this.db
        .update(moments)
        .set({ suggestedEmojis: emojis })
        .where(eq(moments.id, momentId));
      this.realtime.emit(audience, {
        type: 'moment.updated',
        momentId,
        changes: { suggestedEmojis: emojis },
      });
    } catch {
      // Deleted meanwhile: nothing to update.
    }
  }

  /** Moments I sent or received, newest first; `before` is the last item's createdAt. */
  async feed(
    meId: string,
    opts: {
      authorId?: string;
      groupId?: string;
      before?: Date;
      since?: Date;
      limit: number;
    },
  ) {
    const rows = await this.db
      .select(this.momentColumns)
      .from(moments)
      .innerJoin(users, eq(users.id, moments.authorId))
      .leftJoin(
        momentRecipients,
        and(
          eq(momentRecipients.momentId, moments.id),
          eq(momentRecipients.userId, meId),
        ),
      )
      .where(
        and(
          this.visibleTo(meId),
          opts.authorId ? eq(moments.authorId, opts.authorId) : undefined,
          opts.groupId ? this.inGroup(opts.groupId) : undefined,
          opts.before ? lt(moments.createdAt, opts.before) : undefined,
          opts.since ? gte(moments.createdAt, opts.since) : undefined,
        ),
      )
      .orderBy(desc(moments.createdAt), desc(moments.id))
      .limit(opts.limit + 1);

    const items = rows.slice(0, opts.limit);
    const reactionsByMoment = await this.reactionsFor(
      meId,
      items.map((m) => ({ id: m.id, mine: m.author.id === meId })),
    );
    return {
      items: items.map((m) => ({
        ...m,
        reactions: reactionsByMoment.get(m.id) ?? [],
      })),
      nextCursor:
        rows.length > opts.limit
          ? items[items.length - 1].createdAt.toISOString()
          : null,
    };
  }

  /**
   * One entry per day that has moments I can see, for the history calendar:
   * the day in the viewer's time zone, how many, and the newest photo as its cover.
   */
  async calendar(
    meId: string,
    opts: {
      authorId?: string;
      groupId?: string;
      since: Date;
      before: Date;
      timeZone: string;
    },
  ) {
    const day = sql<string>`to_char(${moments.createdAt} AT TIME ZONE ${opts.timeZone}, 'YYYY-MM-DD')`;
    const rows = await this.db
      .select({
        date: day,
        count: sql<number>`count(*)::int`,
        coverUrl: sql<string>`(array_agg(${moments.imageUrl} ORDER BY ${moments.createdAt} DESC))[1]`,
        coverType: sql<
          'photo' | 'video'
        >`(array_agg(${moments.mediaType} ORDER BY ${moments.createdAt} DESC))[1]`,
      })
      .from(moments)
      .leftJoin(
        momentRecipients,
        and(
          eq(momentRecipients.momentId, moments.id),
          eq(momentRecipients.userId, meId),
        ),
      )
      .where(
        and(
          this.visibleTo(meId),
          opts.authorId ? eq(moments.authorId, opts.authorId) : undefined,
          opts.groupId ? this.inGroup(opts.groupId) : undefined,
          gte(moments.createdAt, opts.since),
          lt(moments.createdAt, opts.before),
        ),
      )
      // By position: the time zone is a bound parameter, so repeating `day` would be
      // a different expression to PostgreSQL ($1 vs $6) and fail the GROUP BY.
      .groupBy(sql`1`)
      .orderBy(sql`1 desc`);
    return rows;
  }

  /**
   * Like Locket: the author sees everyone's reactions on their moment,
   * everyone else sees only their own.
   */
  private async reactionsFor(
    meId: string,
    list: { id: string; mine: boolean }[],
  ) {
    const result = new Map<string, ReactionView[]>();
    if (list.length === 0) return result;
    const mineIds = list.filter((m) => m.mine).map((m) => m.id);
    const othersIds = list.filter((m) => !m.mine).map((m) => m.id);
    const conditions = [];
    if (mineIds.length) conditions.push(inArray(reactions.momentId, mineIds));
    if (othersIds.length)
      conditions.push(
        and(inArray(reactions.momentId, othersIds), eq(reactions.userId, meId)),
      );

    const rows = await this.db
      .select({
        id: reactions.id,
        momentId: reactions.momentId,
        emoji: reactions.emoji,
        createdAt: reactions.createdAt,
        user: authorColumns,
      })
      .from(reactions)
      .innerJoin(users, eq(users.id, reactions.userId))
      .where(or(...conditions))
      .orderBy(asc(reactions.createdAt));
    for (const { momentId, ...r } of rows) {
      const list = result.get(momentId) ?? [];
      list.push(r);
      result.set(momentId, list);
    }
    return result;
  }

  /** The moment, if I may see it (I sent it or received it). */
  async findVisible(meId: string, momentId: string) {
    const [row] = await this.db
      .select({ id: moments.id, authorId: moments.authorId })
      .from(moments)
      .leftJoin(
        momentRecipients,
        and(
          eq(momentRecipients.momentId, moments.id),
          eq(momentRecipients.userId, meId),
        ),
      )
      .where(and(eq(moments.id, momentId), this.visibleTo(meId)))
      .limit(1);
    return row ?? null;
  }

  async react(meId: string, momentId: string, emoji: string) {
    const moment = await this.findVisible(meId, momentId);
    if (!moment) throw new NotFoundException('Không tìm thấy khoảnh khắc');
    const [row] = await this.db
      .insert(reactions)
      .values({ momentId, userId: meId, emoji })
      .returning({
        id: reactions.id,
        emoji: reactions.emoji,
        createdAt: reactions.createdAt,
      });
    // The author's activity updates live.
    if (moment.authorId !== meId) {
      const [user] = await this.db
        .select(authorColumns)
        .from(users)
        .where(eq(users.id, meId));
      this.realtime.emit([moment.authorId], {
        type: 'reaction.created',
        momentId,
        reaction: { ...row, user },
      });
    }
    return row;
  }

  /**
   * I looked at a moment someone sent me (the first time counts; again changes
   * nothing). Its author, if they have Up, sees me appear in "Ai đã xem" at once.
   */
  async recordView(meId: string, momentId: string) {
    const moment = await this.findVisible(meId, momentId);
    if (!moment) throw new NotFoundException('Không tìm thấy khoảnh khắc');
    if (moment.authorId === meId) return;
    const [added] = await this.db
      .insert(momentViews)
      .values({ momentId, userId: meId })
      .onConflictDoNothing()
      .returning({ viewedAt: momentViews.viewedAt });
    if (!added) return;
    const [author] = await this.db
      .select({ up: upNow })
      .from(users)
      .where(eq(users.id, moment.authorId));
    if (!author?.up) return;
    const [user] = await this.db
      .select(authorColumns)
      .from(users)
      .where(eq(users.id, meId));
    this.realtime.emit([moment.authorId], {
      type: 'moment.viewed',
      momentId,
      viewer: { user, viewedAt: added.viewedAt },
    });
  }

  /**
   * PicCap Up: who has seen my moment, most recent first, with what they reacted.
   * Only its author, and only while they have Up.
   */
  async viewers(meId: string, momentId: string) {
    const [moment] = await this.db
      .select({ authorId: moments.authorId })
      .from(moments)
      .where(eq(moments.id, momentId));
    if (!moment || moment.authorId !== meId)
      throw new NotFoundException('Không tìm thấy khoảnh khắc');
    const [me] = await this.db
      .select({ up: upNow })
      .from(users)
      .where(eq(users.id, meId));
    if (!me?.up)
      throw new ForbiddenException(
        'Xem ai đã xem khoảnh khắc là tính năng của PicCap Up',
      );
    const [rows, reacted] = await Promise.all([
      this.db
        .select({ user: authorColumns, viewedAt: momentViews.viewedAt })
        .from(momentViews)
        .innerJoin(users, eq(users.id, momentViews.userId))
        .where(eq(momentViews.momentId, momentId))
        .orderBy(desc(momentViews.viewedAt)),
      this.db
        .select({ userId: reactions.userId, emoji: reactions.emoji })
        .from(reactions)
        .where(eq(reactions.momentId, momentId))
        .orderBy(asc(reactions.createdAt)),
    ]);
    const emojis = new Map<string, string[]>();
    for (const r of reacted)
      emojis.set(r.userId, [...(emojis.get(r.userId) ?? []), r.emoji]);
    return rows.map((r) => ({ ...r, emojis: emojis.get(r.user.id) ?? [] }));
  }

  async remove(meId: string, momentId: string) {
    const [row] = await this.db
      .delete(moments)
      .where(and(eq(moments.id, momentId), eq(moments.authorId, meId)))
      .returning({ id: moments.id, imageUrl: moments.imageUrl });
    if (!row) throw new NotFoundException('Không tìm thấy khoảnh khắc');
    return row;
  }
}
