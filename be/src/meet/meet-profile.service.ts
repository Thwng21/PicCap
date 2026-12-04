import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { moments } from '../db/schema.js';
import { SupabaseStorage } from '../common/supabase-storage.js';
import { FriendsService } from '../friends/friends.service.js';
import { directMedia } from './direct-media.js';
import { UsersRepository } from '../users/users.repository.js';
import { MeetService } from './meet.service.js';

/** How many of their photos the profile sheet shows. */
export const PROFILE_PHOTOS = 3;

/**
 * The profile sheet on the meet page: someone's latest photos, for the person they are
 * matched with right now (or a friend). Only photos sent to all their friends, never
 * hand-picked or group ones; strangers see them only if the owner allowed it.
 */
@Injectable()
export class MeetProfileService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly meet: MeetService,
    private readonly friends: FriendsService,
    private readonly users: UsersRepository,
    private readonly storage: SupabaseStorage,
  ) {}

  async profile(meId: string, userId: string) {
    const friend = await this.friends.areFriends(meId, userId);
    if (!friend && !this.meet.isPartner(meId, userId))
      throw new ForbiddenException('Chỉ xem được người đang gặp');
    const allowed = friend || (await this.users.meetShowPhotos(userId));
    const stored = allowed ? await this.latestPhotos(userId) : [];
    // Direct links: the page may be behind a tunnel that blocks its own images.
    const photos = await Promise.all(
      stored.map(async (u) => (await directMedia(this.storage, u)) ?? u),
    );
    return { photos, hidden: !allowed };
  }

  private async latestPhotos(authorId: string) {
    const rows = await this.db
      .select({ url: moments.imageUrl })
      .from(moments)
      .where(
        and(
          eq(moments.authorId, authorId),
          eq(moments.mediaType, 'photo'),
          eq(moments.audience, 'all'),
          isNull(moments.groupId),
        ),
      )
      .orderBy(desc(moments.createdAt))
      .limit(PROFILE_PHOTOS);
    return rows.map((r) => r.url);
  }
}
