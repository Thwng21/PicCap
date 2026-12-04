import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { isUniqueViolation, type Database } from '../db/database.js';
import { users, type UpFrameCustom } from '../db/schema.js';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  /** Has PicCap Up right now (shows a badge). */
  up: boolean;
}

export interface Me extends PublicUser {
  email: string;
  /** False for accounts made with Google / Facebook that never set one. */
  hasPassword: boolean;
  twoFactor: boolean;
  /** When PicCap Up ends (null: never had it). */
  planExpiresAt: Date | null;
  /** The free week of Up is still there to take. */
  trialAvailable: boolean;
  /** The frame picked for their moments (kept even while Up has run out). */
  upFrame: string | null;
  upFrameCustom: UpFrameCustom | null;
}

/** SQL: has PicCap Up at this moment. */
export const upNow = sql<boolean>`(${users.plan} = 'up' and coalesce(${users.planExpiresAt} > now(), false))`;

const publicColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  avatarUrl: users.avatarUrl,
  up: upNow,
};

/** Everything the signed-in user sees about their own account (never secrets). */
const meColumns = {
  ...publicColumns,
  email: users.email,
  hasPassword: sql<boolean>`(${users.passwordHash} is not null)`,
  twoFactor: sql<boolean>`(${users.totpSecret} is not null)`,
  planExpiresAt: users.planExpiresAt,
  trialAvailable: sql<boolean>`(${users.trialUsedAt} is null)`,
  upFrame: users.upFrame,
  upFrameCustom: users.upFrameCustom,
};

/** The only place that sees password hashes: everything else gets users without them. */
@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async create(input: {
    email: string;
    username: string;
    displayName: string;
    passwordHash: string | null;
    avatarUrl?: string | null;
  }): Promise<Me> {
    try {
      const [row] = await this.db
        .insert(users)
        .values(input)
        .returning(meColumns);
      return row;
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException('Email hoặc username đã được sử dụng');
      throw error;
    }
  }

  async findCredentials(identifier: string) {
    const [row] = await this.db
      .select({ ...meColumns, passwordHash: users.passwordHash })
      .from(users)
      .where(or(eq(users.email, identifier), eq(users.username, identifier)))
      .limit(1);
    if (!row) return null;
    const { passwordHash, ...user } = row;
    return { user: user as Me, passwordHash };
  }

  async emailTaken(email: string) {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);
    return !!row;
  }

  async usernameTaken(username: string) {
    return !!(await this.findByUsername(username));
  }

  async updatePasswordHash(id: string, passwordHash: string) {
    await this.db.update(users).set({ passwordHash }).where(eq(users.id, id));
  }

  async findById(id: string): Promise<Me | null> {
    const [row] = await this.db
      .select(meColumns)
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row ?? null;
  }

  async findByUsername(username: string): Promise<PublicUser | null> {
    const [row] = await this.db
      .select(publicColumns)
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    return row ?? null;
  }

  findManyByIds(ids: string[]): Promise<PublicUser[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db
      .select(publicColumns)
      .from(users)
      .where(inArray(users.id, ids));
  }

  search(meId: string, q: string): Promise<PublicUser[]> {
    const pattern = `%${q.replace(/[%_\\]/g, '\\$&')}%`;
    return this.db
      .select(publicColumns)
      .from(users)
      .where(
        and(
          ne(users.id, meId),
          or(ilike(users.username, pattern), ilike(users.displayName, pattern)),
        ),
      )
      .limit(20);
  }

  async update(
    id: string,
    changes: { displayName?: string; avatarUrl?: string },
  ): Promise<Me | null> {
    const [row] = await this.db
      .update(users)
      .set(changes)
      .where(eq(users.id, id))
      .returning(meColumns);
    return row ?? null;
  }

  /** "Gặp gỡ": the keywords they made up. */
  async meetKeywords(id: string): Promise<string[]> {
    const [row] = await this.db
      .select({ k: users.meetKeywords })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row?.k ?? [];
  }

  /** "Gặp gỡ": whether strangers they meet may see their latest photos. */
  async meetShowPhotos(id: string): Promise<boolean> {
    const [row] = await this.db
      .select({ v: users.meetShowPhotos })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row?.v ?? false;
  }

  async setMeetShowPhotos(id: string, value: boolean) {
    await this.db
      .update(users)
      .set({ meetShowPhotos: value })
      .where(eq(users.id, id));
  }

  async setMeetKeywords(id: string, keywords: string[]) {
    await this.db
      .update(users)
      .set({ meetKeywords: keywords })
      .where(eq(users.id, id));
  }

  /** The user and the token version their tokens must carry (for every request). */
  async findForToken(id: string) {
    const [row] = await this.db
      .select({ ...meColumns, tokenVersion: users.tokenVersion })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!row) return null;
    const { tokenVersion, ...user } = row;
    return { user: user as Me, tokenVersion };
  }

  /** The secrets behind the security settings: only the account service reads these. */
  async findSecurity(id: string) {
    const [row] = await this.db
      .select({
        email: users.email,
        passwordHash: users.passwordHash,
        totpSecret: users.totpSecret,
        totpPendingSecret: users.totpPendingSecret,
        recoveryCodes: users.recoveryCodes,
        tokenVersion: users.tokenVersion,
        plan: users.plan,
        planExpiresAt: users.planExpiresAt,
        trialUsedAt: users.trialUsedAt,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return row ?? null;
  }

  async updateSecurity(
    id: string,
    changes: Partial<
      Pick<
        typeof users.$inferInsert,
        | 'passwordHash'
        | 'totpSecret'
        | 'totpPendingSecret'
        | 'recoveryCodes'
        | 'plan'
        | 'planExpiresAt'
        | 'trialUsedAt'
        | 'upFrame'
        | 'upFrameCustom'
      >
    > & { bumpTokenVersion?: boolean },
  ) {
    const { bumpTokenVersion, ...rest } = changes;
    await this.db
      .update(users)
      .set({
        ...rest,
        ...(bumpTokenVersion
          ? { tokenVersion: sql`${users.tokenVersion} + 1` }
          : {}),
      })
      .where(eq(users.id, id));
  }

  async remove(id: string) {
    await this.db.delete(users).where(eq(users.id, id));
  }
}
