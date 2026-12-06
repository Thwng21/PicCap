import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { emailCodes } from '../db/schema.js';
import { Mailer } from './mailer.js';
import { CODE_TTL_MINUTES, type CodeEmailKind } from './templates.js';

/** Wrong guesses before a code is dropped (a new one must be asked for). */
export const MAX_ATTEMPTS = 5;
/** Between two codes to the same address. */
export const RESEND_AFTER_MS = 60_000;

type Signup = NonNullable<typeof emailCodes.$inferSelect.signup>;

/**
 * Codes mailed to confirm an email address. Kept in the database (not memory), so a
 * restart of the API between sending and typing the code loses nothing.
 */
@Injectable()
export class EmailCodes {
  private readonly key: string;

  constructor(
    config: ConfigService,
    @InjectDrizzle() private readonly db: Database,
    private readonly mailer: Mailer,
  ) {
    this.key = `${config.getOrThrow<string>('JWT_SECRET')}:email-code`;
  }

  private hash(email: string, purpose: CodeEmailKind, code: string) {
    return createHmac('sha256', this.key)
      .update(`${purpose}:${email}:${code}`)
      .digest('base64url');
  }

  /**
   * Makes a new code for this address and purpose (replacing any earlier one) and
   * mails it. `signup` travels with a `register` code until it's confirmed.
   */
  async send(email: string, purpose: CodeEmailKind, signup?: Signup) {
    const [last] = await this.db
      .select({ createdAt: emailCodes.createdAt })
      .from(emailCodes)
      .where(and(eq(emailCodes.email, email), eq(emailCodes.purpose, purpose)))
      .limit(1);
    const wait = last
      ? Math.ceil(
          (last.createdAt.getTime() + RESEND_AFTER_MS - Date.now()) / 1000,
        )
      : 0;
    if (wait > 0)
      throw new HttpException(
        `Vui lòng đợi ${wait} giây rồi gửi lại mã`,
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const row = {
      codeHash: this.hash(email, purpose, code),
      signup: signup ?? null,
      attempts: 0,
      expiresAt: new Date(Date.now() + CODE_TTL_MINUTES * 60_000),
      createdAt: new Date(),
    };
    await this.db
      .insert(emailCodes)
      .values({ email, purpose, ...row })
      .onConflictDoUpdate({
        target: [emailCodes.email, emailCodes.purpose],
        set: row,
      });
    await this.mailer.sendCode(email, code, purpose);
  }

  /**
   * Checks a code and uses it up. Returns what was stored with it (the sign-up for
   * `register`); throws a message to show when it's wrong, old or used too often.
   */
  async consume(email: string, purpose: CodeEmailKind, code: string) {
    const clean = code.replace(/\s/g, '');
    const where = and(
      eq(emailCodes.email, email),
      eq(emailCodes.purpose, purpose),
    );
    const [row] = await this.db.select().from(emailCodes).where(where).limit(1);
    if (!row || row.expiresAt.getTime() < Date.now()) {
      if (row) await this.db.delete(emailCodes).where(where);
      throw new BadRequestException('Mã đã hết hạn, hãy gửi lại mã mới');
    }
    if (row.attempts >= MAX_ATTEMPTS)
      throw new BadRequestException(
        'Nhập sai quá nhiều lần, hãy gửi lại mã mới',
      );

    const expected = Buffer.from(row.codeHash);
    const given = Buffer.from(this.hash(email, purpose, clean));
    if (
      !/^\d{6}$/.test(clean) ||
      expected.length !== given.length ||
      !timingSafeEqual(expected, given)
    ) {
      // Counted in the database, so parallel guesses can't each see the old count.
      await this.db
        .update(emailCodes)
        .set({ attempts: sql`${emailCodes.attempts} + 1` })
        .where(where);
      throw new BadRequestException('Mã xác nhận không đúng');
    }

    // Only one request gets to use it: the delete is the claim.
    const [used] = await this.db
      .delete(emailCodes)
      .where(and(where, eq(emailCodes.codeHash, row.codeHash)))
      .returning({ signup: emailCodes.signup });
    if (!used)
      throw new BadRequestException('Mã đã được sử dụng, hãy gửi lại mã mới');
    return { signup: used.signup };
  }
}
