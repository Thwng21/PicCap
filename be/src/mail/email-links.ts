import { createHmac, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { emailLinks } from '../db/schema.js';
import { Mailer } from './mailer.js';
import { LINK_TTL_MINUTES, type EmailKind } from './templates.js';

/** Between two emails to the same address for the same thing. */
export const RESEND_AFTER_MS = 60_000;

/** The web page each link opens (on WEB_URL), which sends the token back. */
const PAGE: Record<EmailKind, string> = {
  register: '/verify-email',
  password: '/reset-password',
};

type Signup = NonNullable<typeof emailLinks.$inferSelect.signup>;

/**
 * Links mailed to confirm an email address. The token is random (not guessable, so
 * no limit on tries is needed), kept only as a hash, and works once. Stored in the
 * database, so a restart of the API between sending and clicking loses nothing.
 */
@Injectable()
export class EmailLinks {
  private readonly key: string;
  private readonly web: string;

  constructor(
    config: ConfigService,
    @InjectDrizzle() private readonly db: Database,
    private readonly mailer: Mailer,
  ) {
    this.key = `${config.getOrThrow<string>('JWT_SECRET')}:email-link`;
    this.web = (
      config.get<string>('WEB_URL')?.trim() || 'http://localhost:8081'
    ).replace(/\/$/, '');
  }

  private hash(token: string) {
    return createHmac('sha256', this.key).update(token).digest('base64url');
  }

  /**
   * Makes a new link for this address and purpose (the earlier one stops working)
   * and mails it. `signup` waits with a `register` link until it's clicked.
   */
  async send(email: string, purpose: EmailKind, signup?: Signup) {
    const [last] = await this.db
      .select({ createdAt: emailLinks.createdAt })
      .from(emailLinks)
      .where(and(eq(emailLinks.email, email), eq(emailLinks.purpose, purpose)))
      .limit(1);
    const wait = last
      ? Math.ceil(
          (last.createdAt.getTime() + RESEND_AFTER_MS - Date.now()) / 1000,
        )
      : 0;
    if (wait > 0)
      throw new HttpException(
        `Vui lòng đợi ${wait} giây rồi gửi lại email`,
        HttpStatus.TOO_MANY_REQUESTS,
      );

    const token = randomBytes(32).toString('base64url');
    const row = {
      tokenHash: this.hash(token),
      signup: signup ?? null,
      expiresAt: new Date(Date.now() + LINK_TTL_MINUTES[purpose] * 60_000),
      createdAt: new Date(),
    };
    await this.db
      .insert(emailLinks)
      .values({ email, purpose, ...row })
      .onConflictDoUpdate({
        target: [emailLinks.email, emailLinks.purpose],
        set: row,
      });
    const link = `${this.web}${PAGE[purpose]}?token=${token}`;
    await this.mailer.sendLink(email, link, purpose);
  }

  /**
   * Uses up a link's token: the email it was sent to and what waited with it. Throws
   * a message to show when it's unknown, already used or too old.
   */
  async consume(token: string, purpose: EmailKind) {
    // Deleting is the claim: two clicks at once can't both get it.
    const [row] = await this.db
      .delete(emailLinks)
      .where(
        and(
          eq(emailLinks.tokenHash, this.hash(token)),
          eq(emailLinks.purpose, purpose),
        ),
      )
      .returning();
    if (!row)
      throw new BadRequestException(
        'Liên kết không hợp lệ hoặc đã được dùng, hãy yêu cầu email mới',
      );
    if (row.expiresAt.getTime() < Date.now())
      throw new BadRequestException(
        'Liên kết đã hết hạn, hãy yêu cầu email mới',
      );
    return { email: row.email, signup: row.signup };
  }
}
