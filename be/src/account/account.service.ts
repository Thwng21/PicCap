import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { PasswordHasher } from '@nestjs/authentication';
import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { groupMembers, groups, messages, moments } from '../db/schema.js';
import { FriendsService } from '../friends/friends.service.js';
import { ImageStorage } from '../common/uploads.js';
import { AuthTokens } from '../users/auth-tokens.js';
import { UsersRepository } from '../users/users.repository.js';
import type { FrameChoice } from './up-frames.js';
import type { UpFrameCustom } from '../db/schema.js';
import {
  base32Encode,
  hashRecoveryCode,
  matchTotp,
  newRecoveryCodes,
  newSecret,
  otpauthUrl,
  SecretBox,
} from './totp.js';
import { EmailCodes } from '../mail/email-codes.js';

/** How long the free week of PicCap Up lasts. */
const TRIAL_DAYS = 7;

/**
 * The signed-in user's own account: password, two-step verification, sessions,
 * PicCap Up and deleting it all.
 */
@Injectable()
export class AccountService {
  private readonly box: SecretBox;
  /** The last code step used per user: a code can't be used twice. */
  private readonly lastStep = new Map<string, number>();

  constructor(
    config: ConfigService,
    @InjectDrizzle() private readonly db: Database,
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: AuthTokens,
    private readonly friends: FriendsService,
    private readonly storage: ImageStorage,
    private readonly codes: EmailCodes,
  ) {
    this.box = new SecretBox(config.getOrThrow<string>('JWT_SECRET'));
  }

  private async security(userId: string) {
    const s = await this.users.findSecurity(userId);
    if (!s) throw new NotFoundException();
    return s;
  }

  /**
   * A code from the authenticator app, or one of the recovery codes (used up). False
   * when wrong; true when the account has no two-step verification at all.
   */
  async checkSecondFactor(userId: string, code: string) {
    const s = await this.security(userId);
    if (!s.totpSecret) return true;
    const clean = code.trim();
    if (/^\d{6}$/.test(clean.replace(/\s/g, ''))) {
      const step = matchTotp(this.box.open(s.totpSecret), clean);
      if (step === null || step <= (this.lastStep.get(userId) ?? -1))
        return false;
      this.lastStep.set(userId, step);
      return true;
    }
    const hash = hashRecoveryCode(clean);
    const left = s.recoveryCodes ?? [];
    if (!left.includes(hash)) return false;
    await this.users.updateSecurity(userId, {
      recoveryCodes: left.filter((h) => h !== hash),
    });
    return true;
  }

  private async requirePassword(userId: string, password: string | undefined) {
    const s = await this.security(userId);
    if (!s.passwordHash) return;
    if (!password || !(await this.hasher.verify(password, s.passwordHash)))
      throw new ForbiddenException('Mật khẩu hiện tại không đúng');
  }

  private async requireSecondFactor(userId: string, code: string | undefined) {
    const s = await this.security(userId);
    if (!s.totpSecret) return;
    if (!code) throw new ForbiddenException('Cần mã xác thực 2 lớp');
    if (!(await this.checkSecondFactor(userId, code)))
      throw new ForbiddenException('Mã xác thực không đúng');
  }

  /**
   * Changes (or, for a Google / Facebook account, sets) the password. Every other
   * device is signed out; this one gets a fresh token.
   */
  async changePassword(
    userId: string,
    current: string | undefined,
    next: string,
    emailCode: string,
  ) {
    await this.requirePassword(userId, current);
    // The code mailed by sendPasswordCode: proves the change comes from the
    // address's owner, not just whoever holds this signed-in device.
    const { email } = await this.security(userId);
    await this.codes.consume(email, 'password', emailCode);
    await this.users.updateSecurity(userId, {
      passwordHash: await this.hasher.hash(next),
      bumpTokenVersion: true,
    });
    return this.tokens.issue(userId, 'password');
  }

  /** Mails a code for changing the password; says where it went (partly hidden). */
  async sendPasswordCode(userId: string) {
    const { email } = await this.security(userId);
    await this.codes.send(email, 'password');
    return { email: maskEmail(email) };
  }

  /** Signs every device out but this one (which gets a fresh token). */
  async signOutOthers(userId: string) {
    await this.users.updateSecurity(userId, { bumpTokenVersion: true });
    return this.tokens.issue(userId, 'renew');
  }

  /** Step 1 of turning two-step on: a new secret for the authenticator app. */
  async startTwoFactor(userId: string) {
    const s = await this.security(userId);
    if (s.totpSecret) throw new BadRequestException('Xác thực 2 lớp đã bật');
    const secret = newSecret();
    await this.users.updateSecurity(userId, {
      totpPendingSecret: this.box.seal(secret),
    });
    return {
      secret: base32Encode(secret),
      otpauthUrl: otpauthUrl(secret, s.email),
    };
  }

  /** Step 2: the app's first code proves it's set up. Returns the recovery codes, once. */
  async confirmTwoFactor(userId: string, code: string) {
    const s = await this.security(userId);
    if (!s.totpPendingSecret)
      throw new BadRequestException('Hãy bắt đầu lại việc bật xác thực');
    const step = matchTotp(this.box.open(s.totpPendingSecret), code);
    if (step === null)
      throw new BadRequestException('Mã không đúng, hãy thử mã mới nhất');
    this.lastStep.set(userId, step);
    const { codes, hashes } = newRecoveryCodes();
    await this.users.updateSecurity(userId, {
      totpSecret: s.totpPendingSecret,
      totpPendingSecret: null,
      recoveryCodes: hashes,
    });
    return { recoveryCodes: codes };
  }

  async disableTwoFactor(userId: string, code: string) {
    await this.requireSecondFactor(userId, code);
    await this.users.updateSecurity(userId, {
      totpSecret: null,
      totpPendingSecret: null,
      recoveryCodes: null,
    });
  }

  /** A fresh set of recovery codes (the old ones stop working). */
  async renewRecoveryCodes(userId: string, code: string) {
    await this.requireSecondFactor(userId, code);
    const { codes, hashes } = newRecoveryCodes();
    await this.users.updateSecurity(userId, { recoveryCodes: hashes });
    return { recoveryCodes: codes };
  }

  /** The animated frame around their moments: for PicCap Up members. */
  async setUpFrame(userId: string, frame: FrameChoice, custom?: UpFrameCustom) {
    const me = await this.users.findById(userId);
    if (!me?.up)
      throw new ForbiddenException('Viền chạy là tính năng của PicCap Up');
    if (frame === 'custom' && !custom && !me.upFrameCustom)
      throw new BadRequestException('Hãy nhập nội dung cho viền của bạn');
    await this.users.updateSecurity(userId, {
      upFrame: frame,
      ...(custom ? { upFrameCustom: custom } : {}),
    });
    return this.users.findById(userId);
  }

  /** PicCap Up free for a week, once per account. */
  async startTrial(userId: string) {
    const s = await this.security(userId);
    if (s.trialUsedAt)
      throw new BadRequestException('Bạn đã dùng thử PicCap Up rồi');
    const now = new Date();
    const base =
      s.planExpiresAt && s.planExpiresAt > now ? s.planExpiresAt : now;
    await this.users.updateSecurity(userId, {
      plan: 'up',
      planExpiresAt: new Date(base.getTime() + TRIAL_DAYS * 86_400_000),
      trialUsedAt: now,
    });
    return this.users.findById(userId);
  }

  async stats(userId: string) {
    const [[{ momentCount }], friendIds, [{ groupCount }]] = await Promise.all([
      this.db
        .select({ momentCount: sql<number>`count(*)::int` })
        .from(moments)
        .where(eq(moments.authorId, userId)),
      this.friends.friendIds(userId),
      this.db
        .select({ groupCount: sql<number>`count(*)::int` })
        .from(groupMembers)
        .where(eq(groupMembers.userId, userId)),
    ]);
    return {
      moments: momentCount,
      friends: friendIds.length,
      groups: groupCount,
    };
  }

  /**
   * Deletes the account and everything that's only theirs (moments, messages,
   * friendships go with it). Needs the password and, if on, a two-step code.
   */
  async deleteAccount(
    userId: string,
    password: string | undefined,
    code: string | undefined,
  ) {
    await this.requirePassword(userId, password);
    await this.requireSecondFactor(userId, code);
    // Their files, before the rows that point at them are gone.
    const [mine, voices, me] = await Promise.all([
      this.db
        .select({ url: moments.imageUrl })
        .from(moments)
        .where(eq(moments.authorId, userId)),
      this.db
        .select({ audio: messages.audioUrl, media: messages.mediaUrl })
        .from(messages)
        .where(
          and(
            eq(messages.senderId, userId),
            or(isNotNull(messages.audioUrl), isNotNull(messages.mediaUrl)),
          ),
        ),
      this.users.findById(userId),
    ]);
    await this.users.remove(userId);
    await Promise.all(
      [
        ...mine.map((m) => m.url),
        ...voices.flatMap((v) => [v.audio, v.media]),
        me?.avatarUrl,
      ].map((u) => this.storage.remove(u)),
    );
    // Groups left with nobody in them.
    await this.db
      .delete(groups)
      .where(
        and(
          isNull(groups.createdBy),
          sql`not exists (select 1 from ${groupMembers} gm where gm.group_id = ${groups.id})`,
        ),
      );
  }
}

/** an.nguyen@gmail.com -> an•••••n@gmail.com: enough to recognise, not to read off. */
export function maskEmail(email: string) {
  const [name, domain] = email.split('@');
  if (!domain) return email;
  const shown =
    name.length <= 2
      ? `${name[0]}•`
      : `${name.slice(0, 2)}${'•'.repeat(Math.min(5, name.length - 3))}${name.slice(-1)}`;
  return `${shown}@${domain}`;
}
